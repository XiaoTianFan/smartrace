/** Keep the accepted geometric line constant, change the physical car,
 * and solve the speed envelope afresh on the entire catalogue. These are
 * controlled comparisons, including directions with no historical event.
 * The current, wider body defines a common road corridor. Using each
 * generation's width here can move the rendered spline near a boundary. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import oldCars from '../tests/fixtures/old-cars.json';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {wingStatus} from '../src/lib/wingStatus';
import {simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import type {VehicleProfile} from '../src/model/schema';

const source=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const report=['track,vehicle,scenario,wheelKw,limitKph,lapS,peakKph,minimumKph,fullThrottlePct,brakingPct,pathM,direction,wingOpenS,iterations,spacingM,peakGrip,forceErrorMps2'];
const directions=['forward','reverse'] as const;
for(const track of tracks)for(const vehicle of vehicleProfiles)for(const direction of directions){
  const layout=track.id,name=vehicle.id,id=[layout,name,direction].join('/');
  const record=optimizationRecordFor(track,vehicle,direction,source);
  if(!record&&source)continue;
  assert.ok(record,'missing line for '+id);
  const original=oldCars.find(v=>v.id===name)!;
  assert.ok(original.widthM<=vehicle.widthM);
  const old={...original,widthM:vehicle.widthM,name,assumptions:[],description:''} as VehicleProfile;
  const cases:{[key:string]:VehicleProfile}={
    priorCar:old,
    priorCarNewLimiter:{...old,maxSpeedKph:vehicle.maxSpeedKph},
    currentPowerOnly:{...old,maxSpeedKph:vehicle.maxSpeedKph,wheelPowerKw:vehicle.wheelPowerKw},
  };
  if(vehicle.straightDragReduction)cases.fixedWing={...vehicle,straightDragReduction:0,straightDownforceReduction:0};
  cases.current=vehicle;
  // A sharp grade can leave incompatible pedal targets over a full metre.
  // If any variant needs half-metre stations, rerun the entire group there
  // so ALL rows still describe exactly the same physical trajectory.
  for(const spacingM of [1,.5]){
    const group:string[]=[];
    let distance=0;
    let offsets:number[]|undefined;
    for(const [label,car] of Object.entries(cases)){
      const lap=simulateLap(track,car,record.setup,{spacingM});
      assert.equal(record.setup.direction,direction);
      distance||=lap.pathLengthM;
      offsets??=lap.samples.map(p=>p.lineOffsetM);
      assert.ok(lap.samples.every((p,i)=>p.lineOffsetM===offsets![i]),'line changed at '+id);
      assert.ok(Math.abs(lap.pathLengthM-distance)<1e-6,'physical line changed for '+id);
      const d=lap.diagnostics;
      if(!d.converged||d.maximumGripUsage>1.0005||d.maximumConstraintViolationMps2>1e-4){
        assert.ok(label!=='current'&&spacingM===1,'Failed '+id+' '+label+' '+JSON.stringify(d));
        console.log('Repeating all variants at 0.5 m',id,label,d);
        break;
      }
      if(label==='current'){
        const target=spacingM===1?record.optimizedTimeS:record.validation.optimizedTimeS;
        assert.ok(Math.abs(lap.lapTimeS-target)<1e-7,'Unexpected stock result at '+id);
      }
      const share=(key:'throttlePct'|'brakePct',threshold:number)=>100*lap.samples.reduce(
        (a,s)=>a+(s[key]>=threshold?s.segmentTimeS:0),0)/lap.lapTimeS;
      group.push([layout,name,label,car.wheelPowerKw,car.maxSpeedKph,lap.lapTimeS,lap.maxSpeedKph,
        Math.min(...lap.samples.map(s=>s.speedKph)),share('throttlePct',98),share('brakePct',1),distance,direction,
        lap.samples.reduce((a,s)=>a+(wingStatus(lap,car,s.trackSM,track.lengthM)>.5?s.segmentTimeS:0),0),
        String(d.iterations),String(spacingM),d.maximumGripUsage.toFixed(6),d.maximumConstraintViolationMps2.toFixed(8)]
        .map(x=>typeof x==='number'?x.toFixed(3):x).join(','));
    }
    if(group.length===Object.keys(cases).length){report.push(...group);break;}
  }
  if(direction==='reverse')console.log('Fixed-line comparisons',layout,name,report.length-1);
}
if(!source)assert.equal(report.length-1,tracks.length*directions.length*vehicleProfiles.reduce(
  (n,v)=>n+(v.straightDragReduction?5:4),0));
writeFileSync(process.argv[2]||'docs/pace/ablation.csv',report.join('\n')+'\n');
