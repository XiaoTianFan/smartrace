// Compare two built distributions. New circuits can be added freely.
// Use only for releases that promise to preserve the earlier baseline laps.
import {readFileSync, readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import {rawMagic,restoreColumns} from '../src/lib/replayCodec';
import {replayStride} from '../src/lib/replayFile';

function release(root:string) {
  const {records}:OptimizationCatalog=JSON.parse(readFileSync(join(root,'optimization/results.json'),'utf8'));
  const laps=new Map<string,string>();
  for(const file of readdirSync(join(root,'assets'),{recursive:true,withFileTypes:true})){
    if(!file.isFile()||!file.name.endsWith('.slp'))continue;
    const id=basename(file.name,'.slp').replaceAll('.','/');
    assert(!laps.has(id),'Duplicate '+id);
    laps.set(id,join(file.parentPath,file.name));
  }
  assert.deepEqual(new Set(laps.keys()),new Set(records.map(r=>r.id)));
  assert.equal(laps.size,records.length);
  return {records,laps};
}

function read(path:string) {
  const bytes=readFileSync(path);
  const raw=gunzipSync(bytes);
  const end=8+raw.readUInt32LE(4);
  const header=JSON.parse(raw.toString('utf8',8,end));
  const start=Math.ceil(end/8)*8;
  assert.equal(raw.length-start,header.count*replayStride);
  const planes=raw.subarray(start,start+header.count*(replayStride-1));
  planes.set(new Uint8Array(restoreColumns(planes,raw.readUInt32BE(0)).buffer));
  raw.writeUInt32BE(rawMagic);
  return {raw,count:header.count as number,size:bytes.length};
}

// Import only the two trusted local Vite builds. The compiled page tables
// have separate identities from the optimization download and replay files.
type ChartModule={
  arcs:Record<string,unknown[]>;
  fits:Record<string,unknown[]>;
  prepare:(id:string,positionOnly:boolean)=>Promise<void>;
};
async function choices(root:string,layouts:Set<string>){
  const path=join(root,'assets');
  const files=readdirSync(path);
  const charts=files.find(s=>/^charts-[\w-]+\.js$/.test(s));
  assert.ok(charts,'Missing chart module');
  const outputs=await import(pathToFileURL(join(path,charts)).href);
  const data=Object.values(outputs).find((v:any)=>v?.arcs&&v?.prepare) as ChartModule;
  assert.ok(data);
  for(const id of layouts){
    const signals=files.some(name=>name.slice(0,-12)==='chart-signals-'+id);
    await data.prepare(id,!signals);
  }
  return data;
}

const [before,after]=process.argv.slice(2);
assert.ok(before&&after,'Supply the earlier and current dist directories');
const a=release(before),b=release(after);
let stations=0,beforeBytes=0,afterBytes=0;
assert.ok(a.records.length);
for(const baseline of a.records) {
  const id=baseline.id;
  const current=b.records.find(r=>r.id===id);
  assert.ok(current,'Lost '+id);
  for(const key of ['setup','globalSetup','optimizedTimeS','referenceTimeS','globalTimeS','validation',
    'vehicleFingerprint','trackFingerprint'] as const)assert.deepEqual(current[key],baseline[key],id+' '+key);
  assert.deepEqual(current.search.spatial?.fastest,baseline.search.spatial?.fastest,id+' alternative');
  const prev=read(a.laps.get(id)!);
  const next=read(b.laps.get(id)!);
  assert.ok(prev.raw.equals(next.raw),id+' decoded header or station bytes changed');
  stations+=prev.count;
  beforeBytes+=prev.size;
  afterBytes+=next.size;
}
console.log('Preserved cases, including every decoded replay byte',
  JSON.stringify({earlier:a.records.length,current:b.records.length,stations,beforeBytes,afterBytes}));
const earlier=new Set(a.records.map(r=>r.trackId));
const previous=await choices(before,earlier),current=await choices(after,earlier);
for(const key of ['arcs','fits'] as const){
  const count=Object.values(previous[key]).reduce((n:number,options)=>n+options.length,0);
  assert.ok(count,'No previous '+key+' to compare');
  for(const [id,options] of Object.entries(previous[key])){
    assert.deepEqual(current[key][id],options,id+' changed '+key);
  }
  console.log('Preserved '+count+' '+key+' on the original layouts');
}
