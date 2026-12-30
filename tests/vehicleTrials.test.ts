import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {applyVehicleConfiguration,configurationFromVehicle,simulateLap,vehicleProfiles} from '../src/model';
import {trialOnLine,vehicleTrials} from '../src/lib/vehicleTrials';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {tracks} from '../src/data';

const yas=tracks.find(t=>t.id==='yas-marina-gp')!;
test('driver can isolate wing deployment on the actual baked candidate without changing a saved car or line',async()=>{
  const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
  const record=optimizationRecordFor(yas,car,'forward')!;
  const {lap}=unpackReplay(Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer,yas,car,record);
  const copy=structuredClone(lap.setup);
  const config=configurationFromVehicle(car);
  const closed=applyVehicleConfiguration(car,{...config,parameters:{...config.parameters,...vehicleTrials.aeroFormula[0].parameters}});
  const result=await trialOnLine(yas,closed,lap);
  assert.ok(Math.abs(result.delta-1.187)<.01);
  assert.ok(Math.abs(result.peak-297.65)<.1);
  assert.ok(Math.abs(result.change+32.97)<.1);
  assert.deepEqual(lap.setup,copy);
  assert.equal(car.straightDragReduction,.31);
  await assert.rejects(trialOnLine(yas,vehicleProfiles.find(c=>c.id==='momentumFWD')!,lap),/original vehicle/);
  await assert.rejects(trialOnLine(yas,closed,{...lap,pathLengthM:lap.pathLengthM+1}),/feasible/);
});

test('each field experiment is editable, uses validated ordinary controls, and can be reversed',async()=>{
  for(const car of vehicleProfiles){
    const initial=configurationFromVehicle(car);
    const stock=optimizationRecordFor(yas,car,'forward')!;
    const lap=simulateLap(yas,car,stock.setup);
    for(const option of vehicleTrials[car.id]){
      const trial=applyVehicleConfiguration(car,{...initial,parameters:{...initial.parameters,...option.parameters}});
      const result=await trialOnLine(yas,trial,lap);
      assert.ok(Number.isFinite(result.delta)&&Math.abs(result.delta)>.0001,option.label);
    }
    const base=await trialOnLine(yas,applyVehicleConfiguration(car,initial),lap);
    assert.ok(Math.abs(base.delta)<1e-7);
  }
});

test('the 2023–25 Formula trial reproduces the selected nine-parameter calibration on a fresh or closed-wing draft',()=>{
  const [header,...rows]=readFileSync('docs/pace/formula-study.csv','utf8').trim().split('\n');
  const trial=vehicleTrials.aeroFormula.find(p=>p.label.includes('622 kW'))!;
  const fields=header.split(',');
  const record=rows.find(r=>r.startsWith('296,'))!.split(',').map(Number);
  const profile=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const reference=configurationFromVehicle(profile).parameters;
  for(const start of [reference,{...reference,...vehicleTrials.aeroFormula[0].parameters}]){
    const params={...start,...trial.parameters};
    const variables=fields.slice(2,11);
    assert.equal(variables.length,9);
    for(const key of variables)assert.equal(params[key as keyof typeof params],record[fields.indexOf(key)],key);
    assert.equal(params.straightDownforceReduction,reference.straightDownforceReduction);
    assert.equal(params.massKg,reference.massKg);
  }
});
