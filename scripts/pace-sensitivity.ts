/** One change at a time. Retain the accepted path, re-solve the force and
 * speed equations, and report the full-lap consequences. These are examples
 * of sensitivity, not predictions of team upgrades or confidence intervals. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import fields from '../src/data/qualifying.json';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import samples from '../src/data/class-events.json';
import formula from '../src/data/q3-gates.json';
import {buildTimingSectors,eventSectors} from '../src/lib/sectors';
import {simulateLap} from '../src/model/engine';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {vehicleProfiles} from '../src/model/vehicles';
import type {LineParameters,VehicleProfile} from '../src/model/schema';

const source=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const header='track,car,scenario,lapS,effectS,peakKph,peakChangeKph,deltaMedianS,deltaFastestS,s1,s2,s3,s4,deltaS1,deltaS2,deltaS3,deltaS4';
const rows=[header];
for(const [key,field] of Object.entries(fields)){
  const [trackId,vehicleId]=key.split('/');
  const track=tracks.find(t=>t.id===trackId)!;
  const car=vehicleProfiles.find(c=>c.id===vehicleId)!;
  const record=optimizationRecordFor(track,car,'forward',source);
  assert.ok(record,'Missing solution for '+key);
  const cases:[string,Partial<VehicleProfile>,Partial<LineParameters>][]=[
    ['stock',{},{}],
    ['massPlus20kg',{massKg:car.massKg+20},{}],
    ['massMinus20kg',{massKg:car.massKg-20},{}],
    ['powerPlus3pct',{wheelPowerKw:1.03*car.wheelPowerKw},{}],
    ['powerMinus3pct',{wheelPowerKw:.97*car.wheelPowerKw},{}],
    ['dragPlus5pct',{dragCoefficientAreaM2:1.05*car.dragCoefficientAreaM2},{}],
    ['dragMinus5pct',{dragCoefficientAreaM2:.95*car.dragCoefficientAreaM2},{}],
    ['downforcePlus5pct',{downforceCoefficientAreaM2:1.05*car.downforceCoefficientAreaM2},{}],
    ['downforceMinus5pct',{downforceCoefficientAreaM2:.95*car.downforceCoefficientAreaM2},{}],
    ['frictionPlus3pct',{frictionCoefficient:1.03*car.frictionCoefficient},{}],
    ['frictionMinus3pct',{frictionCoefficient:.97*car.frictionCoefficient},{}],
    ['brake95pct',{},{brakeUtilization:.95}],
    ['throttle95pct',{},{throttleUtilization:.95}],
  ];
  let path=0,top=0;
  const selected=samples[key as keyof typeof samples]?.find(e=>e.year===field.year&&e.group===field.group&&!e.pro);
  const meeting=selected??(vehicleId==='aeroFormula'?formula[trackId as keyof typeof formula]:undefined);
  const reference=selected?.splits??('splits' in field?field.splits:undefined);
  for(const [name,params,sliders] of cases){
    const trial={...record.setup,global:{...record.setup.global,...sliders}};
    const lap=simulateLap(track,{...car,...params},trial);
    assert.ok(optimizationLapIsFeasible(lap),key+' '+name);
    if(name==='stock'){
      assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<1e-7);
      path=lap.pathLengthM;top=lap.maxSpeedKph;
    }
    assert.ok(Math.abs(lap.pathLengthM-path)<1e-6,'Changed geometry at '+key);
    const time=lap.lapTimeS;
    const splits=meeting?eventSectors(meeting,lap,track.lengthM).map(s=>s.timeS):reference?buildTimingSectors(track,lap).sort((a,b)=>a.id.localeCompare(b.id)).map(s=>s.timeS):[];
    if(reference)assert.ok(splits.length===reference.length&&Math.abs(splits.reduce((a,b)=>a+b,0)-time)<1e-6);
    const delta=splits.map((t,i)=>t-reference![i]);
    const values=[time,time-record.optimizedTimeS,lap.maxSpeedKph,lap.maxSpeedKph-top,time-field.lapS[2],time-field.lapS[0]];
    const group=(v:number[])=>[...v.map(t=>t.toFixed(4)),...Array(4-v.length).fill('')];
    rows.push([trackId,vehicleId,name,...values.map(t=>t.toFixed(4)),...group(splits),...group(delta)].join(','));
  }
  console.log(key,'ok');
}
writeFileSync(process.argv[2]??'docs/pace/sensitivity.csv',rows.join('\n')+'\n');
