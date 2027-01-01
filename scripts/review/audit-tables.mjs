/** Turn the full, successful audioLaps and visibility runs into review tables.
 * Use the two JSON-line logs described in scripts/review/README.md. */
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const [soundLog,visibilityLog]=process.argv.slice(2);
assert.ok(soundLog&&visibilityLog,'Pass an audio log followed by a vehicle visibility log.');
const lines=path=>readFileSync(path,'utf8').trim().split(/\r?\n/);
const read=ls=>ls.filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
const sound=lines(soundLog);
const audio=read(sound),visibility=read(lines(visibilityLog));
const {records}=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8'));
const laps=new Map(records.map(r=>[r.id,r.optimizedTimeS]));
const cars=new Set(records.map(r=>r.vehicleId));
const modes=['driver','onboard','tilt-driver','tilt-onboard','chase','quarter','front','side','rear','top'];

let samples=0,shifts=0;
for(const a of audio){
  const id=[a.track,a.car,a.direction].join('/');
  assert.ok(Math.abs(laps.get(id)-a.seconds)<1e-5,'Unknown, duplicate or stale replay '+id);
  laps.delete(id);
  assert.ok([a.l,a.r,a.peak,a.floor].every(Number.isFinite)&&a.peak<0&&a.floor>-54);
  samples+=128*Math.ceil((a.seconds+.5)*48000/128);
  shifts+=a.shifts;
}
assert.equal(laps.size,0,'Missing replay');
assert.ok(sound.at(-1).startsWith('Catalogue '),'Missing audio summary');
const totals=JSON.parse(sound.at(-1).slice('Catalogue '.length));
assert.deepEqual(totals,{laps:records.length,hz:48000,channels:samples*2,seconds:totals.seconds,
  peak:Math.max(...audio.map(a=>a.peak)),min200ms:Math.min(...audio.map(a=>a.floor)),shifts});
assert.ok(Math.abs(totals.seconds-samples/48000)<1e-6);

const pairs=new Set([...cars].flatMap(car=>modes.map(mode=>car+'/'+mode)));
for(const row of visibility){
  assert.ok(pairs.delete(row.car+'/'+row.mode),'Unknown or duplicate camera');
  assert.ok(row.failures===0&&row.rays>0&&row.hubRays>=0&&row.kept>0&&row.omitted>0);
}
assert.equal(pairs.size,0,'Missing camera');

function publish(file,rows,columns){
  const out=[Object.keys(columns).join(',')];
  for(const row of rows){
    const values=Object.values(columns).map(key=>row[key]);
    assert.ok(values.every(v=>typeof v==='string'?/^[\w-]+$/.test(v):Number.isFinite(v)));
    out.push(values.join(','));
  }
  writeFileSync('docs/reference/'+file+'.csv',out.join('\n')+'\n');
}
publish('replay-audio',audio,{layout:'track',car:'car',direction:'direction',lapS:'seconds',
  shifts:'shifts',peakDbFS:'peak',leftRmsDbFS:'l',rightRmsDbFS:'r',quietest200msRmsDbFS:'floor'});
publish('vehicle-visibility',visibility,{car:'car',mode:'mode',kept:'kept',omitted:'omitted',
  rays:'rays',hubRays:'hubRays',failures:'failures'});
console.log(totals);
console.log('Total rays',visibility.reduce((n,r)=>n+r.rays+r.hubRays,0));
