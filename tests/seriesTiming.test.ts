import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import samples from '../src/data/class-reference.json';
import {QualifyingContext} from '../src/components/QualifyingContext';
import {tracks} from '../src/data';
import {vehicleProfiles,sampleLapAtProgress} from '../src/model';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {eventSectors} from '../src/lib/sectors';

function stock(id:string,vehicleId:string){
  const track=tracks.find(t=>t.id===id)!;
  const vehicle=vehicleProfiles.find(c=>c.id===vehicleId)!;
  const record=optimizationRecordFor(track,vehicle,'forward')!;
  const buffer=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
  return {lap:unpackReplay(buffer,track,vehicle,record).lap,vehicle,length:track.lengthM,progress:0,onSeek:()=>{}};
}

test('the comparison uses exactly the lap the officials classified, including its own sectors',()=>{
  const read=(name:string)=>JSON.parse(readFileSync('data-sources/season26/'+name+'.json','utf8'));
  const records=['americas','asia','europe'].flatMap(n=>read('class-'+n));
  const events=read('series-timing');
  let n=0,matched=0,measured=0,estimated=0;
  for(const r of events){
    const key=r.layout+'/'+r.vehicle;
    const reference=samples[key as keyof typeof samples];
    assert.ok(reference,key);
    const source=records.find(e=>e.layout===r.layout&&e.vehicle===r.vehicle);
    const paired=r.pairedWith==='primary';
    const entry=paired?reference:('other' in reference?reference.other:undefined);
    assert.ok(entry&&'analysis' in entry);
    assert.equal(entry.n,r.laps.length);
    assert.equal(entry.analysis,r.url);
    if(paired)assert.deepEqual(r.laps.map(([num,s]:[string,number])=>[num,s]),source.laps);
    else assert.equal(entry.url,r.classificationUrl);
    n+=entry.n;
    for(const [,s,a,b,c,kph] of r.laps){
      assert.ok(Math.abs(a+b+c-s)<1e-6);
      assert.ok(kph>120&&kph<325);
    }
    if(r.finishM===null){
      assert.ok('unlocated' in entry&&!('timing' in entry)&&!('splits' in entry));
      continue;
    }
    assert.equal(entry,reference);
    assert.ok('timing' in reference&&'splits' in reference);
    matched+=entry.n;
    const {gates,speeds,estimated:diagram}=reference.timing;
    assert.deepEqual([gates.finish,gates.int1,gates.int2],[0,...r.stationsM]);
    assert.equal(gates.trap,r.trapM??r.diagramTrapM);
    assert.equal(diagram,!!r.diagramTrapM);
    if(r.trapM)measured++;else estimated++;
    assert.equal(speeds.trap[0],r.laps.length);
  }
  assert.deepEqual([events.length,n,matched,measured,estimated],[11,260,112,2,4]);
});

test('a forward lap is sampled at its own class timing points and report rows agree with the replay',()=>{
  const csv=readFileSync('docs/pace/season26/class-splits.csv','utf8').trim();
  assert.equal(readFileSync('public/optimization/Grand-Prix-class-splits.csv','utf8').trim(),csv);
  assert.ok(!csv.includes('"'));
  const [header,...lines]=csv.split(/\r?\n/);
  assert.equal(lines.length,11);
  for(const line of lines){
    const values=line.split(',');
    const r=Object.fromEntries(header.split(',').map((key,i)=>[key,values[i]]));
    const field=samples[(r.layout+'/'+r.vehicle) as keyof typeof samples];
    if(!r.finishM){
      assert.equal(r.s1DeltaS+r.s2DeltaS+r.s3DeltaS+r.speedDeltaKph,'');
      continue;
    }
    assert.ok('timing' in field&&'splits' in field);
    const props=stock(r.layout,r.vehicle);
    const {lap,length}=props;
    assert.ok(Math.abs(lap.lapTimeS-Number(r.timeS))<.0001);
    const splits=eventSectors(field.timing,lap,length);
    assert.equal(splits.length,3);
    for(const [i,s] of splits.entries()){
      assert.equal(Math.round(s.startProgress*length),Number(r['s'+(i+1)+'StartM']));
      assert.ok(Math.abs(s.timeS-Number(r['s'+(i+1)+'ModelS']))<.0001);
      assert.ok(Math.abs(s.timeS-field.splits[i]-Number(r['s'+(i+1)+'DeltaS']))<.0001);
    }
    const speed=sampleLapAtProgress(lap,field.timing.gates.trap/length).speedKph;
    assert.ok(Math.abs(speed-Number(r.speedModelKph))<.001);
    const ui=renderToStaticMarkup(createElement(QualifyingContext,props));
    assert.ok(ui.includes('Speed at timing points')&&ui.includes('Timing diagram'));
    assert.equal(ui.includes('estimated from the event diagram'),r.speedBasis==='diagram');
    assert.ok(ui.includes(field.timing.gates.trap+' m'));
  }
});

test('Imola keeps its GT sessions separate and never substitutes Formula gate locations',()=>{
  const primary=samples['imola-gp/touringRWD'];
  const props=stock('imola-gp','touringRWD');
  for(const year of [2022,2025]){
    const ui=renderToStaticMarkup(createElement(QualifyingContext,{...props,paceTarget:{year}}));
    const other=year===2025;
    assert.ok(ui.includes(other?primary.other.event:primary.event));
    assert.equal(ui.includes('Published intervals'),other);
    assert.equal(ui.includes('about 200 m'),other);
    assert.doesNotMatch(ui,/pace-split|Speed at timing points|Jump to start of Sector/);
  }
});
