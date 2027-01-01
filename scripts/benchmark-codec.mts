// Offline, paired transfer and decode comparison. Use identical SLAP bytes
// and gzip settings for both formats, even when reading a previous build.
// node --import tsx scripts/benchmark-codec.mts > docs/pace/season26/replay-bytes.csv
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { rawMagic, legacyMagic, packedMagic, restoreColumns } from '../src/lib/replayCodec';
import { replayStride } from '../src/lib/replayFile';
import { encodeStockFile } from './encode-stock';

const path = 'public/drive/laps/';
const trials=Number(process.env.TRIALS || 9);
assert(Number.isInteger(trials)&&trials>0);
const median=(a:number[])=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
const current=process.threadCpuUsage?.bind(process);
const timer=()=>{
  if(!current)return performance.now()*1000;
  const t=current();
  return t.user+t.system;
};
function decode(gz:Buffer){
  const source=Uint8Array.from(gunzipSync(gz)).buffer;
  const header=new DataView(source);
  const start=8+Math.ceil(header.getUint32(4,true)/8)*8;
  const words=(source.byteLength-start)/replayStride*(replayStride-1);
  const planes=new Uint8Array(source,start,words);
  const result=restoreColumns(planes,header.getUint32(0));
  planes.set(new Uint8Array(result.buffer));
  header.setUint32(0,rawMagic);
  return source;
}
const all:{bytes:number[],time:number[],name:string}[]=[];
for(const name of readdirSync(path).filter(p=>p.endsWith('.slp')).sort()){
  const input=readFileSync(path+name);
  const raw=decode(input);
  const files=([legacyMagic,packedMagic] as const).map(magic=>
    gzipSync(new Uint8Array(encodeStockFile(raw,magic)),{level:9}));
  for(const f of files)assert.deepEqual(decode(f),raw,name+' column mismatch');
  assert(files.some(f=>gunzipSync(f).equals(gunzipSync(input))),name+' packing mismatch');
  const times:[number[],number[]]=[[],[]];
  for(let i=0;i<trials;i++){
    for(let j=0;j<2;j++){
      const index=(i+j)%2;
      const t0=timer();
      const output=decode(files[index]);
      times[index].push(timer()-t0);
      assert.equal(output.byteLength,raw.byteLength);
    }
  }
  all.push({name,bytes:files.map(b=>b.length),time:times.map(median)});
}
assert(all.length);
console.log('layout,car,direction,SLD2Bytes,SLD3Bytes,savedPercent,SLD2us,SLD3us');
for(const {name,bytes:[a,b],time:[t1,t2]} of all){
  const id=name.slice(0,-4).split('.').join(',');
  console.log([id,a,b,(100-100*b/a).toFixed(2),t1.toFixed(0),t2.toFixed(0)].join(','));
}
console.error(process.version,process.versions.zlib,current?'thread CPU':'wall time',trials,'trials,',all.length,'laps');
const [bytesA,bytesB]=[0,1].map(i=>all.reduce((sum,row)=>sum+row.bytes[i],0));
console.error(bytesA,bytesB,'bytes,',((1-bytesB/bytesA)*100).toFixed(2)+'% saved');
console.error([0,1].map(i=>median(all.map(r=>r.time[i]))),'us median including gunzip and copying');
console.error(median(all.map(r=>r.time[1]-r.time[0])),'us median paired difference');
