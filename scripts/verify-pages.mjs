/** Verify Vite's actual import map in addition to checking the source codec.
 * The setup directory and all data pages have no browser dependencies.
 */
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {tsImport} from 'tsx/esm/api';

const root=process.argv[2]??'dist';
const path=join(root,'assets');
const files=readdirSync(path);
const html=readFileSync(join(root,'index.html'),'utf8');
const source=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8'));
const layouts=new Set(source.records.map(r=>r.trackId));
const size=file=>gzipSync(readFileSync(join(path,file))).length;
const outlines=files.find(s=>/^circuit-outlines-[\w-]+\.svg$/.test(s));
assert.ok(outlines&&!html.includes(outlines),'Only the expanded circuit picker uses the outline sprite.');
assert.ok(size(outlines)<8192,'Keep the picker independent of detailed track data.');
const symbols=readFileSync(join(path,outlines),'utf8').matchAll(/<symbol id="([^"]+)"/g);
assert.deepEqual(new Set([...symbols].map(m=>m[1])),layouts,'Every circuit has its own preview.');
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
for(const [prefix,file] of [['indianapolis-','tracks'],['grand-prix-','tracks-grandprix'],['world-calendar-','tracks-season26']]){
  const chunk=files.find(name=>name.startsWith(prefix)&&name.endsWith('.js'));
  assert.ok(chunk&&html.includes(chunk),prefix);
  assert.ok(size(chunk)<6000,'The circuit directory must not include inactive calibration and evidence.');
  const exports=await import(pathToFileURL(join(path,chunk)).href);
  const cards=Object.values(exports).find(Array.isArray);
  const original=JSON.parse(readFileSync('src/data/'+file+'.json','utf8'));
  assert.deepEqual(cards.map(c=>c.id),original.map(c=>c.id));
  for(const [i,card] of cards.entries()){
    const {id,name,shortName,country,lengthM,canonicalDirection,corners}=original[i];
    const expected={id,name,shortName,country,lengthM,canonicalDirection,
      corners:corners.map(({id,label})=>({id,label}))};
    assert.throws(()=>card.centerline,/Load the road/);
    assert.deepEqual({...card},expected);
    directory.set(card.id,[card,original[i]]);
  }
}
assert.equal(directory.size,layouts.size);
const words=files.find(name=>/^circuit-text-[\w-]+\.js$/.test(name));
assert.ok(words&&html.includes(words),'Missing picker translations');
const locale=await import(pathToFileURL(join(path,words)).href);
const copy=Object.values(locale).find(v=>v?.messages&&v?.references&&v?.guides);
assert.deepEqual(copy?.references,{});
assert.deepEqual(copy?.guides,{});
const [{chineseMessages},{TURN_GUIDES}]=await Promise.all([
  tsImport('../src/i18n/messages.ts',import.meta.url),
  tsImport('../src/data/guides.ts',import.meta.url),
]);
const references=JSON.parse(readFileSync('src/data/turn-references.json','utf8'));
const cold=new Set(Object.keys(copy.messages));
assert.ok(cold.size<Object.keys(chineseMessages).length);
for(const [,road] of directory.values()){
  const names=[road.name,road.country,road.shortName,...road.corners.map(c=>c.label)];
  for(const name of names)assert.equal(copy.messages[name],chineseMessages[name],name);
  assert.ok(!copy.references[road.id]);
}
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
  assert.deepEqual(copy.references[id],references[id],id+' qualifying summaries');
  assert.deepEqual(copy.guides[id],TURN_GUIDES[id],id+' technique guide');
  for(const description of [road.description,...road.sources.flatMap(s=>[s.title,s.notes])])
    if(description)assert.equal(copy.messages[description],chineseMessages[description],id);
  const expected=source.records.filter(r=>r.trackId===id);
  assert.equal(expected.length,6);
  assert.deepEqual(catalog.records.filter(r=>r.trackId===id),expected);
  const total=size(page)+size(entry);
  bytes.push(total);
  console.log(id,total,'compressed bytes');
}
assert.equal(catalog.records.length,source.records.length);
assert.deepEqual(copy.messages,chineseMessages,'Translations must be identical after hydration');
assert.deepEqual(copy.references,references);
assert.deepEqual(copy.guides,TURN_GUIDES);
console.log('Verified',cold.size,'shared translations and',Object.keys(copy.messages).length-cold.size,'course-specific messages.');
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
// Sepang has a 2026 field, though no individual driver film in this release.
const signalIds=new Set(Object.keys(originals.curves).map(id=>id.replace(/-2026$/,'')));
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
  for(const key of [id,id+'-2026'])assert.deepEqual(live[key],originals.curves[key]);
}
for(const key of Object.keys(names))assert.deepEqual(study[key],originals[key]);
await assert.rejects(()=>study.prepare('not-a-real-track',true));
console.log('Verified',Object.keys(names).length,'chart tables in',layouts.size,'road pages and',signalIds.size,'telemetry pages.');
console.log('Road data, gzip',Math.min(...chartBytes),'to',Math.max(...chartBytes),'bytes.');

// One layout can have both an elapsed-time page and a qualifying-year page.
// Compare the two separately and check the complete set of emitted filenames.
const readIndex=name=>JSON.parse(readFileSync('src/data/'+name+'.json','utf8'));
async function verifyDeferred(directory,ids,count){
  const prefix='chart-'+directory+'-';
  const pages=files.filter(name=>name.startsWith(prefix)&&/-[\w-]{8}\.js$/.test(name));
  const sources=readdirSync('src/data/'+directory).filter(name=>name.endsWith('.json'));
  assert.deepEqual(sources.sort(),ids.map(id=>id+'.json').sort(),directory+' index');
  assert.deepEqual(pages.map(name=>name.slice(prefix.length,-12)).sort(),[...ids].sort(),directory+' chunks');
  let n=0;
  for(const id of ids){
    const chunk=pages.find(name=>name.slice(0,-12)===prefix+id);
    assert.ok(chunk&&!html.includes(chunk),'Expected deferred '+directory+' for '+id);
    const payload=await import(pathToFileURL(join(path,chunk)).href);
    const raw=readFileSync('src/data/'+directory+'/'+id+'.json','utf8');
    assert.deepEqual(payload.default,parseReadings(raw),directory+' data mismatch for '+id);
    n+=count(payload.default);
  }
  return n;
}
const seasonIndex=readIndex('qualifying-year-index');
const numberOfFields=await verifyDeferred('qualifying-years',seasonIndex,p=>Object.keys(p).length);
console.log('Verified',numberOfFields,'single-season fields on',seasonIndex.length,'layouts.');
const clocks=[...readIndex('elapsed-index'),...readIndex('elapsed-earlier')];
assert.deepEqual(new Set(clocks),signalIds,'Each telemetry page needs a matching elapsed-time table');
const laps=await verifyDeferred('elapsed',clocks,p=>p.laps.length);
console.log('Verified',laps,'lap clocks on',clocks.length,'layouts.');
