import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {searchTracks,seasonLayouts,roundNumber,turnCount} from '../src/lib/trackSearch';
import {inConditions} from '../src/model/conditions';
import {vehicleProfiles} from '../src/model/vehicles';
import {trackOptimizationFingerprint} from '../src/model/optimizationCatalog';
import calendar from '../src/data/grand-prix-calendar.json';
import films from '../src/data/visual-laps.json';
import guidance from '../src/data/position-guidance.json';
import fields from '../src/data/qualifying.json';
import gates from '../src/data/q3-gates.json';
import classes from '../src/data/class-reference.json';

// Published length, numbered turns. Kinks with an extra anchor do not
// change the FIA count. Negative length denotes an anticlockwise course.
const additions:Record<string,[number,number]>={
  'albert-park':[5278,14],shanghai:[5451,16],suzuka:[5807,18],bahrain:[5412,15],
  jeddah:[-6174,27],miami:[-5412,19],imola:[-4909,19],monaco:[3337,19],
  barcelona:[4657,14],montreal:[4361,14],hungaroring:[4381,14],zandvoort:[4259,14],
  monza:[5793,11],madrid:[5414,22],baku:[-6003,20],singapore:[-4927,19],
  'mexico-city':[4304,17],interlagos:[-4309,15],'las-vegas':[-6201,17],lusail:[5419,16],
};
const catalog=Object.keys(additions).map(name=>tracks.find(t=>t.id===name+'-gp')!);

test('the calendar dropdown covers both completed seasons and the announced 2027 venues',()=>{
  assert.equal(tracks.length,37);
  for(const y of ['2025','2026','2027'] as const){
    const season=seasonLayouts(tracks,y);
    assert.equal(season.length,y==='2026'?23:24);
    assert.deepEqual(season.map(t=>t.id),calendar[y]);
    assert.equal(new Set(season).size,season.length);
    assert.ok(season.every(t=>!t.id.includes('2009')));
    assert.equal(roundNumber(y,'yas-marina-gp'),season.length);
  }
  assert.deepEqual(seasonLayouts(tracks,'all'),tracks);
  assert.equal(roundNumber('2025','imola-gp'),7);
  assert.equal(roundNumber('2026','sepang-gp'),16);
  assert.equal(roundNumber('2026','bahrain-gp'),undefined);
  assert.equal(roundNumber('2027','istanbul-gp'),17);
  assert.equal(roundNumber('2027','portimao-gp'),9);
  const completed=new Set([...calendar[2025],...calendar[2026]]);
  assert.equal(completed.size,26);
  assert.ok(catalog.every(track=>completed.has(track.id)));
  for(const [query,id] of [['Montréal','montreal'],['2026 MADRING','madrid'],['2025 Catalunya','barcelona'],
    ['蒙特卡洛','monaco'],['鈴鹿','suzuka'],['阿尔伯特公园','albert-park'],['São Paulo','interlagos'],
    ['2026 马德里','madrid'],['2027 Türkiye','istanbul'],['Interlagos','interlagos']]){
    assert.equal(searchTracks(tracks,query)[0]?.id,id+'-gp',query);
  }
});

test('new layouts retain physical stations, estimated elevations, real splits and unique controls',()=>{
  assert.equal(catalog.reduce((s,t)=>s+t.lengthM,0),101808);
  assert.equal(catalog.reduce((s,t)=>s+turnCount(t),0),340);
  for(const track of catalog){
    const {id,lengthM,centerline,corners,georeference,elevationProfile,timingSectors,sources}=track;
    const [metres,count]=additions[id.slice(0,-3)];
    assert.equal(lengthM,Math.abs(metres),id);
    assert.equal(track.canonicalDirection,metres<0?'counterclockwise':'clockwise',id);
    assert.equal(turnCount(track),count,id);
    assert.equal(new Set(corners.map(c=>c.id)).size,corners.length,id);
    assert.deepEqual(corners.filter(c=>/^T\d+$/.test(c.id)).map(c=>c.id),Array.from({length:count},(_,i)=>'T'+(i+1)),id);
    assert.ok(centerline.length>=lengthM/4&&centerline[0].u===0,id);
    assert.ok(centerline.every((p,i)=>p.u<1&&(!i||p.u>centerline[i-1].u)&&
      // The timing datum can be offset from the centre of an apron.
      p.widthLeftM+p.widthRightM>=7.5&&Math.min(p.widthLeftM,p.widthRightM)>2.2&&Math.abs(p.bankDeg)<=18.05),id);
    assert.ok(Math.max(...centerline.map(v=>v.elevationM))-Math.min(...centerline.map(v=>v.elevationM))>1,id);
    assert.ok(georeference?.horizontalCrs.startsWith('EPSG:')&&elevationProfile?.trackId===id,id);
    assert.ok(sources.some(s=>s.url.includes('fia.com/'))&&sources.some(s=>s.url.includes('bacinger/f1-circuits')),id);
    const timing=gates[(id==='madrid-gp'?id+'-2026':id) as keyof typeof gates];
    assert.equal(timingSectors?.length,3,id);
    assert.deepEqual(timingSectors!.map(s=>Math.round(lengthM*s.startU)),[0,timing.gates.int1,timing.gates.int2],id);
  }
  const crossing=catalog.find(t=>t.id==='suzuka-gp')!;
  const by=(s:number)=>crossing.centerline.filter(v=>Math.abs(v.u*crossing.lengthM-s)<38);
  const pair=by(2559).flatMap(a=>by(4932).map(b=>({d:Math.hypot(a.x-b.x,a.y-b.y),z:b.elevationM-a.elevationM})))
    .sort((a,b)=>a.d-b.d)[0];
  assert.ok(pair.d<3.5&&pair.z>6&&pair.z<7.4,'Suzuka grade separation');
});

test('one onboard guides each GP line, with independent checks and no imagined reverse telemetry',()=>{
  let guides=0,checks=0,samples=0;
  for(const {id,lengthM} of catalog){
    const clips=films[id as keyof typeof films];
    assert.equal(clips.filter(c=>c.role==='guide').length,1,id);
    assert.equal(clips.filter(c=>c.role==='check').length,id==='madrid-gp'?0:1,id);
    assert.equal(new Set(clips.map(c=>c.year)).size,clips.length,id);
    for(const clip of clips){
      if(clip.role==='guide')guides+=clip.points.length;
      else checks+=clip.points.length;
      assert.ok(clip.points.length>110&&clip.url.startsWith('https://www.formula1.com/en/video/'),id);
      assert.ok(clip.points.every(([s,lane])=>s>=0&&s<lengthM&&Math.abs(lane)<=2),id);
    }
    const forward=guidance[(id+'/forward') as keyof typeof guidance];
    const reverse=guidance[(id+'/reverse') as keyof typeof guidance];
    assert.equal(forward.kind,'observed',id);
    assert.equal(forward.laps,1,id);
    assert.equal(reverse.kind,'inferred',id);
    const ref=fields[(id+'/aeroFormula') as keyof typeof fields];
    samples+=ref.n+('era2026' in ref?ref.era2026.n:0);
    assert.ok(ref.n>=4&&ref.lapS.length===5&&ref.lapS[0]<=ref.lapS[2]&&ref.lapS[2]<=ref.lapS[4],id);
  }
  assert.deepEqual([guides,checks,samples],[3236,3095,293]);
  const series=Object.entries(classes);
  assert.equal(series.length,17);
  assert.equal(series.reduce((s,[,v])=>s+v.n,0),551);
  assert.ok(series.every(([key,v])=>!key.includes('aeroFormula')&&v.url.startsWith('https://')&&v.n>=3&&v.lapS.length===5));
});

test('weather applies to all cars once and Formula circuit trim stays separate from the garage',()=>{
  const venue=catalog.find(t=>t.id==='mexico-city-gp')!;
  const weather=venue.conditions!;
  assert.equal(weather.airDensityKgM3,.9135);
  const clean={...venue,conditions:undefined};
  assert.notEqual(trackOptimizationFingerprint(venue),trackOptimizationFingerprint(clean));
  for(const base of vehicleProfiles){
    const copy=structuredClone(base);
    const v=inConditions(base,weather);
    const factor:number=weather.airDensityKgM3/1.225*(v.id==='aeroFormula'?weather.formulaAero:1);
    assert.equal(v.dragCoefficientAreaM2,base.dragCoefficientAreaM2*factor);
    assert.equal(v.downforceCoefficientAreaM2,base.downforceCoefficientAreaM2*factor);
    assert.equal(v.frictionCoefficient,base.frictionCoefficient*(v.id==='aeroFormula'?weather.formulaGrip:1));
    assert.equal(v.wheelPowerKw,base.wheelPowerKw);
    assert.deepEqual(base,copy);
    assert.equal(inConditions(base),base);
    assert.throws(()=>inConditions(base,{...weather,airDensityKgM3:0}),/Invalid circuit conditions/);
  }
  assert.ok(catalog.every(t=>t.conditions&&t.conditions.airDensityKgM3>=.9&&t.conditions.airDensityKgM3<1.3));
});

test('track and source downloads include every layout in the same order as the selector',()=>{
  const download=(file:string)=>JSON.parse(readFileSync('public/circuits/'+file+'.json','utf8'));
  const source=download('source-manifests').circuits;
  const geometry=download('tracks');
  assert.equal(source.length,tracks.length);
  assert.equal(geometry.length,tracks.length);
  for(const [index,track] of tracks.entries()){
    assert.equal(source[index].trackId,track.id);
    assert.ok(source[index].manifest.sources.length>0);
    assert.deepEqual(geometry[index],track,track.id);
    if(!track.conditions)continue;
    const {manifest,elevationSource}=source[index];
    assert.match(manifest.geometryRevision,/^[0-9a-f]{40}$/);
    assert.equal(manifest.license.name,'MIT');
    assert.deepEqual(manifest.sources,track.sources);
    assert.deepEqual(elevationSource,track.elevationProfile?.metadata);
    assert.ok(manifest.coordinates.length>40);
  }
});
