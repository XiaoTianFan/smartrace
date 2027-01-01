import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {surfaceHeight} from '../../src/model/crossfall';
import {fitBoard} from '../../src/three/boardFit';
import {Mesh,Vector3} from 'three';
import {tracks} from '../../src/data';
import {buildTrackGeometry} from '../../src/model';
import {loadModel,disposeGroup} from '../../src/three/assets';
import {activationBoards,type ActivationBoard} from '../../src/lib/activationMarks';
import {buildDistanceBoards,type DistanceBoard} from '../../src/lib/distanceBoards';

// Test a cross-section at the real sign station. Work in a frame with
// x measured outward from the asphalt, y up from the banked road and z
// along the tangent. Clipping the triangle against a short slab handles
// faces whose vertices are several metres away on either side.
function clip(poly:Vector3[],axis:'x'|'y'|'z',limit:number,keepHigh:boolean){
  const out:Vector3[]=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length];
    const da=a[axis]-limit,db=b[axis]-limit;
    if(keepHigh?da>=0:da<=0)out.push(a);
    if(da*db<0)out.push(a.clone().lerp(b,da/(da-db)));
  }
  return out;
}

function probe(marker:DistanceBoard|ActivationBoard){
  const {road:r}=marker;
  const sign=marker.side==='left'?1:-1;
  const width=sign===1?r.widthLeftM:r.widthRightM;
  const x=r.x+r.normalX*width*sign,z=-r.y-r.normalY*width*sign;
  const originY=surfaceHeight(r,width*sign);
  const nx=r.normalX*sign,nz=-r.normalY*sign;
  const hits:{name:string;lo:number;hi:number;base:number;top:number}[]=[];
  function frame(p:Vector3){
    const dx=p.x-x,dz=p.z-z;
    const lateral=dx*nx+dz*nz;
    return new Vector3(lateral,p.y-surfaceHeight(r,(width+lateral)*sign),dx*r.tangentX-dz*r.tangentY);
  }
  return {x,z,y:originY,marker,hits,add(a:Vector3,b:Vector3,c:Vector3,name:string){
    let poly=[frame(a),frame(b),frame(c)];
    poly=clip(clip(poly,'z',-.17,true),'z',.17,false);
    poly=clip(clip(poly,'y',.04,true),'y',5.95,false);
    poly=clip(clip(poly,'x',-.1,true),'x',5.5,false);
    if(!poly.length)return;
    const u=poly.map(p=>p.x),v=poly.map(p=>p.y);
    hits.push({name,lo:Math.min(...u),hi:Math.max(...u),base:Math.min(...v),top:Math.max(...v)});
  }};
}

const report:Record<string,Record<string,number>>={};
const forward=['layout,turn,numberM,stationM,side,basis,face,mount,widthM,centreHeightM,offsetFromWhiteLineM'];
const activations=['layout,mark,stationM,side,mount,widthM,centreHeightM,offsetFromWhiteLineM'];
let count=0,obstructed=0,moved=0,compact=0,high=0;
const selected=new Set(['Guard','TyreWall','Cushion','Wire','Concrete','Facade','Steel','Bridge','Tower','Glass','Roof','Seats']);
for(const track of tracks){
  const root=await loadModel(Uint8Array.from(readFileSync('public/drive/circuits/'+track.id+'.glb')).buffer);
  root.updateMatrixWorld(true);
  const stations=(['forward','reverse'] as const).flatMap(d=>{
    const geometry=buildTrackGeometry(track,d);
    return [...buildDistanceBoards(track,geometry),...activationBoards(track,geometry)].map(probe);
  });
  // Index signs into a 20 m grid first. Most property triangles do not
  // come close enough to require a plane intersection.
  const grid=new Map<number,typeof stations>();
  for(const station of stations){
    const key=Math.floor(station.x/20)*8192+Math.floor(station.z/20);
    let list=grid.get(key);
    if(!list)grid.set(key,list=[]);
    list.push(station);
  }
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  root.traverse(node=>{
    const obj=node as Mesh;
    if(!obj.isMesh)return;
    const name=obj.name.split('-')[0];
    if(!selected.has(name))return;
    const g=obj.geometry,ix=g.index,p=g.attributes.position;
    const read=(v:Vector3,i:number)=>v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(obj.matrixWorld);
    for(let i=0;i<(ix?.count??p.count);i+=3){
      read(a,i);read(b,i+1);read(c,i+2);
      const x0=Math.min(a.x,b.x,c.x)-6,x1=Math.max(a.x,b.x,c.x)+6;
      const z0=Math.min(a.z,b.z,c.z)-6,z1=Math.max(a.z,b.z,c.z)+6;
      const y0=Math.min(a.y,b.y,c.y)-7,y1=Math.max(a.y,b.y,c.y)+3;
      for(let u=Math.floor(x0/20);u<=Math.floor(x1/20);u++)for(let v=Math.floor(z0/20);v<=Math.floor(z1/20);v++){
        const list=grid.get(u*8192+v);
        if(list)for(const q of list){
          if(q.x<x0||q.x>x1||q.z<z0||q.z>z1||q.y<y0||q.y>y1)continue;
          q.add(a,b,c,name);
        }
      }
    }
  });
  const keys=stations.map(s=>s.marker.id);
  if(new Set(keys).size!==keys.length)throw Error('Distance board id collision');
  const space:Record<string,number>={};
  for(const s of stations){
    const {id}=s.marker;
    count++;
    if(s.hits.some(h=>h.lo<4.325&&h.hi>2.675&&h.base<1.57&&h.top>.63))obstructed++;
    // Sloping catch fences lean toward the track above the rail. Size
    // the post at ground level and test the raised plate independently.
    const apron=Math.min(6,...s.hits.filter(h=>h.base<3).map(h=>h.lo));
    // A support in front of a bridge pier may need to move farther
    // inward than the nearest part of the guardrail.
    const limit=apron<1.08?Math.min(apron,...s.hits.filter(h=>h.name!=='Wire'&&h.name!=='Steel'&&h.top>3).map(h=>h.lo)):apron;
    const cm=Math.floor(100*limit);
    if(cm<445){space[id]=cm;moved++}
    const {width,offset,height,cantilever}=fitBoard(space[id],s.marker.upright);
    if(width<1.65)compact++;
    if('legend' in s.marker){
      const {legend,progress,side,upright}=s.marker;
      activations.push([track.id,legend,Math.round(progress*track.lengthM),side,
        cantilever?'arm':upright?'upright':'low',width.toFixed(2),height.toFixed(2),offset.toFixed(2)].join(','));
    }else if(track.conditions&&id.startsWith('forward-')){
      const {cornerId,distanceM,progress,side,placement,tone,upright}=s.marker;
      forward.push([track.id,cornerId,distanceM,Math.round(progress*track.lengthM),side,
        placement??'study',tone??'white',cantilever?'arm':upright?'upright':'low',
        width.toFixed(2),height.toFixed(2),offset.toFixed(2)].join(','));
    }
    const station=track.id+' '+id;
    assert(width>=(s.marker.upright ? .55-1e-9 : .8)&&offset+width/2<limit-.119,station);
    if(cantilever){
      high++;
      const mast=offset+.90*width/1.65;
      const clear=Math.min(6,...s.hits.filter(h=>h.top>height-.57&&h.base<height+.57).map(h=>h.lo));
      assert(offset+width/2<clear-.05,station+' overhead '+clear);
      assert(mast-.046>=.15&&mast+.046<limit-.05&&height-.47>=4.4,station);
    }else assert(offset-width/2>=.15&&height+(s.marker.upright ? .875 : .47)<3,station);
  }
  if(Object.keys(space).length)report[track.id]=space;
  disposeGroup(root);
}
const path='src/three/boardSpace.json';
const aeroFile='docs/reference/activation-boards.csv',aeroCSV=activations.join('\n')+'\n';
const boardFile='docs/reference/boards.csv',csv=forward.join('\n')+'\n';
if(process.argv.includes('--write')){
  writeFileSync(path,JSON.stringify(report,null,2)+'\n');
  writeFileSync(boardFile,csv);
  writeFileSync(aeroFile,aeroCSV);
}else{
  assert.equal(readFileSync(aeroFile,'utf8').replaceAll('\r\n','\n'),aeroCSV,'rebuild wing signs with --write');
  assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),report,'rebuild board clearances with --write');
  assert.equal(readFileSync(boardFile,'utf8').replaceAll('\r\n','\n'),csv,'rebuild board listing with --write');
}
console.log({count,obstructed,moved,compact,high,forward:forward.length-1,activationSigns:activations.length-1});
