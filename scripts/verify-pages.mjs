/** Verify Vite's actual import map in addition to checking the source codec.
 * The setup directory and all data pages have no browser dependencies.
 */
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';

const root=process.argv[2]??'dist';
const path=join(root,'assets');
const files=readdirSync(path);
const html=readFileSync(join(root,'index.html'),'utf8');
const source=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8'));
const layouts=new Set(source.records.map(r=>r.trackId));
const size=file=>gzipSync(readFileSync(join(path,file))).length;
const entry=files.find(s=>/^setups-[\w-]+\.js$/.test(s));
assert.ok(entry&&html.includes(entry),'The setup directory must be preloaded.');
assert.equal(/\/assets\/lines-/.test(html),false,'Initial HTML must not preload every circuit.');
const pages=files.filter(f=>/^lines-.*\.js$/.test(f));
assert.equal(pages.length,layouts.size);
const bindings=await import(pathToFileURL(join(path,entry)).href);
const catalog=Object.values(bindings).find(v=>v?.format===source.format);
assert.ok(catalog?.prepare);
assert.deepEqual(catalog.records,[]);
// The selector holds lightweight entries. Each page must hydrate the
// same object rather than a second copy invisible to the app.
const directory=new Map();
for(const [prefix,file] of [['indianapolis-','tracks'],['grand-prix-','tracks-grandprix']]){
  const chunk=files.find(name=>name.startsWith(prefix)&&name.endsWith('.js'));
  assert.ok(chunk&&html.includes(chunk),prefix);
  const exports=await import(pathToFileURL(join(path,chunk)).href);
  const cards=Object.values(exports).find(Array.isArray);
  const original=JSON.parse(readFileSync('src/data/'+file+'.json','utf8'));
  assert.deepEqual(cards.map(c=>c.id),original.map(c=>c.id));
  for(const [i,card] of cards.entries()){
    const {centerline,elevationProfile,...expected}=original[i];
    assert.throws(()=>card.centerline,/Load the road/);
    assert.deepEqual({...card},expected);
    directory.set(card.id,[card,original[i]]);
  }
}
assert.equal(directory.size,layouts.size);
const bytes=[];
for(const id of layouts){
  const page=pages.find(f=>f.startsWith('lines-'+id+'-')&&
    f.slice(id.length+7).length===11);
  assert.ok(page,'Missing circuit '+id);
  const [card,road]=directory.get(id);
  assert.throws(()=>card.centerline,/Load the road/);
  const request=catalog.prepare(id);
  assert.equal(request,catalog.prepare(id));
  assert.equal(await request,true,id);
  assert.equal(catalog.ready(id),true,id);
  assert.deepEqual(card,road,'Circuit geometry differs for '+id);
  const expected=source.records.filter(r=>r.trackId===id);
  assert.equal(expected.length,6);
  assert.deepEqual(catalog.records.filter(r=>r.trackId===id),expected);
  const total=size(page)+size(entry);
  bytes.push(total);
  console.log(id,total,'compressed bytes');
}
assert.equal(catalog.records.length,source.records.length);
console.log('Verified',layouts.size,'circuit downloads,',source.records.length,'records,',
  'including',source.records.filter(r=>r.search.spatial?.fastest).length,'fastest alternatives.');
console.log('Setup directory and one complete road with its six setups, gzip',Math.min(...bytes),'to',Math.max(...bytes),'bytes.');

const charts=files.find(s=>/^charts-[\w-]+\.js$/.test(s));
assert.ok(charts&&!html.includes(charts)&&!html.includes('chart-road-'));
const chartModule=await import(pathToFileURL(join(path,charts)).href);
const study=Object.values(chartModule).find(v=>v?.arcs&&v?.prepare);
assert.ok(study,'Missing chart directory');
const names={arcs:'corner-arcs',onboards:'visual-laps',schedule:'position-guidance',
  stops:'qualifying-stops',curves:'qualifying-curves',stats:'onboard-sections',readings:'visible-steering',fits:'driver-fits'};
// JSON.stringify canonicalizes a rounded negative zero to zero. These
// readings have no direction at zero. Preserve every nonzero digit.
const parseReadings=raw=>JSON.parse(raw,(_,v)=>Object.is(v,-0)?0:v);
const originals=Object.fromEntries(Object.entries(names).map(([key,file])=>[key,
    parseReadings(readFileSync('src/data/'+file+'.json','utf8'))]));
const signalIds=new Set(Object.keys(originals.stats));
const chartsById=(id,kind)=>files.find(s=>s.startsWith('chart-'+kind+'-'+id+'-')&&s.length===id.length+kind.length+19);
const chartBytes=[];
for(const key of Object.keys(names))assert.deepEqual(study[key],{});
for(const id of layouts){
  await study.prepare(id,true);
  assert.deepEqual(study.schedule[id+'/forward'],originals.schedule[id+'/forward']);
  assert.deepEqual(study.onboards[id],originals.onboards[id]);
  assert.deepEqual(study.curves,{});
  const road=chartsById(id,'road');
  assert.ok(road,id);
  assert.equal(!!chartsById(id,'signals'),signalIds.has(id));
  chartBytes.push(size(road));
}
const live=study.curves;
for(const id of signalIds){
  await Promise.all([study.prepare(id,false),study.prepare(id,false)]);
  assert.equal(live,study.curves);
  assert.deepEqual(live[id],originals.curves[id]);
}
for(const key of Object.keys(names))assert.deepEqual(study[key],originals[key]);
await assert.rejects(()=>study.prepare('not-a-real-track',true));
console.log('Verified',Object.keys(names).length,'chart tables in',layouts.size,'road pages and',signalIds.size,'telemetry pages.');
console.log('Road data, gzip',Math.min(...chartBytes),'to',Math.max(...chartBytes),'bytes.');

const seasonIndex=JSON.parse(readFileSync('src/data/qualifying-year-index.json','utf8'));
let numberOfFields=0;
for(const id of seasonIndex){
  const chunk=files.find(name=>name.startsWith(id+'-')&&name.length===id.length+12&&name.endsWith('.js'));
  assert.ok(chunk&&!html.includes(chunk),'Expected deferred single-year fields for '+id);
  const payload=await import(pathToFileURL(join(path,chunk)).href);
  const raw=readFileSync('src/data/qualifying-years/'+id+'.json','utf8');
  assert.deepEqual(payload.default,parseReadings(raw));
  numberOfFields+=Object.keys(payload.default).length;
}
console.log('Verified',numberOfFields,'single-season fields on',seasonIndex.length,'layouts.');
