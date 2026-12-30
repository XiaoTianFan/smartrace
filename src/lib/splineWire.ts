import {prepareRoad,type RoadPage} from './trackWire';
import type {TrackDefinition} from '../model/schema';
import {vehicleProfiles} from '../model/vehicles';
import type {OptimizationCatalog} from '../model/optimizationCatalog';

/** Lossless wire codec for spatial controls. The portable file format remains
 * signed little-endian int24, one value per road section. On smooth paths the
 * fourth differences are small. Give each eight-control block just enough
 * bits for its largest difference. Blocks end on a byte boundary. */
const order = 4;
const block = 8;
const maxValue = 1_300_000;

export function compressKnots(knots:string):string {
  const raw=atob(knots),n=raw.length/3;
  if (!Number.isInteger(n)||n<8||n>4096) throw new Error('Invalid spline length.');
  const values=new Int32Array(n);
  for (let i=0;i<n;i++){
    const k=i*3;
    values[i]=(raw.charCodeAt(k)<<8 | raw.charCodeAt(k+1)<<16 | raw.charCodeAt(k+2)<<24)>>8;
    if(Math.abs(values[i])>maxValue) throw new Error('Invalid spline value.');
  }
  for(let pass=0;pass<order;pass++){
    for(let i=n-1;i>0;i--)values[i]-=values[i-1];
  }
  const bytes=[n&255,n>>8];
  for(let i=0;i<n;i+=block){
    const end=Math.min(n,i+block);
    let max=0;
    for(let j=i;j<end;j++){
      const v=values[j];
      values[j]=v<0?-2*v-1:2*v;
      max=Math.max(max,values[j]);
    }
    const width=32-Math.clz32(max);
    bytes.push(width);
    let buffer=0,bits=0;
    for(let j=i;j<end;j++){
      // A 26-bit integer with 7 residual bits can exceed a JS bitwise word.
      buffer+=values[j]*2**bits;
      bits+=width;
      while(bits>=8){
        bytes.push(buffer&255);
        buffer=Math.floor(buffer/256);
        bits-=8;
      }
    }
    if(bits)bytes.push(buffer);
  }
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

export function expandKnots(encoded:string):string {
  const error=()=>{throw new Error('Invalid packed spline.');};
  if(typeof encoded!=='string'||encoded.length>19_000||!/^[0-9a-zA-Z_-]+$/.test(encoded))error();
  const bytes=atob(encoded.replace(/-/g,'+').replace(/_/g,'/'));
  const n=bytes.charCodeAt(0)|(bytes.charCodeAt(1)<<8);
  if(n<8||n>4096)error();
  const values=new Int32Array(n);
  let cursor=2;
  for(let i=0;i<n;i+=block){
    const end=Math.min(n,i+block);
    const width=bytes.charCodeAt(cursor++);
    if(!(width<=26)||cursor+Math.ceil(width*(end-i)/8)>bytes.length)error();
    const base=2**width;
    let buffer=0,bits=0;
    for(let j=i;j<end;j++){
      while(bits<width){
        buffer+=bytes.charCodeAt(cursor++)*2**bits;
        bits+=8;
      }
      const v=buffer%base;
      values[j]=(v&1)?-(v+1)/2:v/2;
      buffer=Math.floor(buffer/base);
      bits-=width;
    }
    if(buffer!==0)error();
  }
  if(cursor!==bytes.length)error();
  for(let pass=order-1;pass>=0;pass--){
    let sum=0;
    const cap=maxValue*2**pass;
    for(let i=0;i<n;i++){
      sum+=values[i];
      if(Math.abs(sum)>cap)error();
      values[i]=sum;
    }
  }
  let raw='';
  for(const v of values)raw+=String.fromCharCode(v&255,(v>>8)&255,(v>>16)&255);
  return btoa(raw);
}

/** The active record and its reverse open synchronously, including on the
 * very first frame. No need to expand other cars, circuits or alternatives
 * until the user selects one. JSON downloads include ordinary int24 knots. */
export function lazyCatalog(catalog:OptimizationCatalog):OptimizationCatalog {
  for(const r of catalog.records){
    for(const guide of [r.setup.spline,r.search.spatial?.fastest?.setup.spline]){
      if(!guide)continue;
      const packed=guide.knots;
      Object.defineProperty(guide,'knots',{
        enumerable:true, configurable:true,
        get(){
          const value=expandKnots(packed);
          Object.defineProperty(guide,'knots',{value,enumerable:true,writable:true,configurable:true});
          return value;
        },
      });
    }
  }
  return catalog;
}

export type TrackPage = OptimizationCatalog['records'];
export type RoutedCatalog = OptimizationCatalog & {
  prepare?:(id:string,retry?:boolean)=>Promise<boolean>|undefined;
  ready?:(id:string)=>boolean;
};

/** Build output supplies one immutable page per layout. Keep both travel
 * directions and every stock car together so switching car, reversing,
 * applying a preset and undo remain synchronous after entering the venue.
 * React can retry a suspended render, so requests must have stable identity.
 * A network error must never be mistaken for an unsearched custom study. */
export function catalogByTrack(header:Omit<OptimizationCatalog,'records'>,
  pages:Record<string,()=>Promise<{default:TrackPage;road?:RoadPage}>>,directory?:TrackDefinition[]):RoutedCatalog {
  const ready=new Set<string>(),failed=new Set<string>(),pending=new Map<string,Promise<boolean>>();
  const expected=vehicleProfiles.flatMap(v=>[v.id+'/forward',v.id+'/reverse']);
  const records:TrackPage=[];
  const catalog:RoutedCatalog={...header,records};
  function prepare(id:string,retry=false){
    if(ready.has(id))return;
    // Only an explicit switch can reset a failed request. A suspended
    // initial render must keep seeing the same settled promise.
    if(retry&&failed.delete(id))pending.delete(id);
    const prior=pending.get(id);
    if(prior)return prior;
    const request=Promise.resolve().then(async()=>{
      if(!Object.hasOwn(pages,id))return false;
      const {default:page,road}=await pages[id]();
      const directions=new Set(page.map(r=>r.vehicleId+'/'+r.direction));
      if(page.length!==expected.length||expected.some(key=>!directions.has(key))||
        page.some(r=>r.trackId!==id||
        r.id!==[id,r.vehicleId,r.direction].join('/')||r.setup.direction!==r.direction))return false;
      const install=directory?prepareRoad(directory,id,road):undefined;
      const decoded=lazyCatalog({...header,records:page});
      install?.();
      records.push(...decoded.records);
      ready.add(id);
      pending.delete(id);
      return true;
    }).catch(()=>false).then(ok=>{if(!ok)failed.add(id);return ok;});
    pending.set(id,request);
    return request;
  }
  Object.defineProperties(catalog,{
    prepare:{value:prepare},
    ready:{value:(id:string)=>ready.has(id)},
  });
  return catalog;
}
