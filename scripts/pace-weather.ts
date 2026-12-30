/** Sensitivity to ambient conditions for a naturally aspirated GT3.
 * Estimates only. Never used to select a line, or supplied to the client.
 * Source keys in docs/pace/sources.json: wmkk25, airfield, buck, density,
 * sroSep25, sepBook25. TSL Q2 ran 10:52–11:07 MYT on 12 April 2025.
 */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import events from '../src/data/class-events.json';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {eventSectors} from '../src/lib/sectors';
import {sampleLapAtProgress,simulateLap} from '../src/model/engine';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {vehicleProfiles} from '../src/model/vehicles';
import {AIR_DENSITY} from '../src/model/vehicleDynamics';

const source=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const track=tracks.find(t=>t.id==='sepang-gp')!;
const car=vehicleProfiles.find(c=>c.id==='touringRWD')!;
const record=optimizationRecordFor(track,car,'forward',source)!;
const field=events['sepang-gp/touringRWD'].find(e=>e.year==='2025')!;
const rows=['case,densityKgM3,netKw,driveN,mu,timeS,trapKph,s1,s2,s3,deltaMedianS,deltaTrapKph,deltaS1,deltaS2,deltaS3'];

// WMKK 120300Z VRB05KT 9999 FEW017CB 30/23 Q1011 NOSIG (nearby
// airport, not a pit-lane sensor). Invert QNH at airfield height.
const airK=303.15,dew=23,qnh=1011,altitude=21;
const pressurePa=qnh*100*(1-2.25577e-5*altitude)**5.25588;
const vaporPa=611.21*Math.exp((18.678-dew/234.5)*dew/(257.14+dew));
const dryDensity=(pressurePa-vaporPa)/(287.05*airK);
const density=dryDensity+vaporPa/(461.5*airK);
const aero=density/AIR_DENSITY;
const intake=dryDensity/AIR_DENSITY;

// Scale area because the equations depend only on density times area.
// The latter cases assume cylinder filling tracks dry-air mass. This
// brackets a possible loss, not a measured dyno curve or a BoP penalty.
const scenarios:[string,number,number,number][]=[
  ['reference',1,1,1],
  ['aero only',aero,1,1],
  ['aero and intake',aero,intake,1],
  ['plus 3% lower friction',aero,intake,.97],
  ['plus 3% higher friction',aero,intake,1.03],
];
let length=0;
for(const [name,rho,output,grip] of scenarios){
  const profile={...car,dragCoefficientAreaM2:car.dragCoefficientAreaM2*rho,
    downforceCoefficientAreaM2:car.downforceCoefficientAreaM2*rho,
    wheelPowerKw:car.wheelPowerKw*output,maxDriveForceN:car.maxDriveForceN*output,
    frictionCoefficient:car.frictionCoefficient*grip};
  const lap=simulateLap(track,profile,record.setup);
  if(!length){
    assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<1e-7);
    length=lap.pathLengthM;
  }
  assert.ok(optimizationLapIsFeasible(lap)&&Math.abs(length-lap.pathLengthM)<1e-6);
  const trap=sampleLapAtProgress(lap,field.gates.trap/track.lengthM).speedKph;
  const times=eventSectors(field,lap,track.lengthM).map(s=>s.timeS);
  const values=[rho*AIR_DENSITY,profile.wheelPowerKw,profile.maxDriveForceN,profile.frictionCoefficient,
    lap.lapTimeS,trap,...times,lap.lapTimeS-field.lapS[2],trap-field.speeds.trap[1],
    ...times.map((t,i)=>t-field.splits[i])];
  assert.ok(values.every(Number.isFinite));
  rows.push([name,...values.map(v=>v.toFixed(4))].join(','));
}
writeFileSync('docs/pace/sepang-weather.csv',rows.join('\n')+'\n');
