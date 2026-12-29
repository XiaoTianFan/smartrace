import test from 'node:test';
import assert from 'node:assert/strict';
import { applyVehicleConfiguration, configurationFromVehicle, validateVehicleConfiguration, vehicleParameterDefinitions, vehicleProfiles } from '../src/model';

test('vehicle configuration snapshots are complete, immutable to apply and portable',()=>{
  for(const base of vehicleProfiles){
    const before=structuredClone(base),config=configurationFromVehicle(base,'Setup 测试');
    const restored=validateVehicleConfiguration(JSON.parse(JSON.stringify(config)),vehicleProfiles);
    assert.deepEqual(restored,config);
    config.parameters.massKg+=25;
    const applied=applyVehicleConfiguration(base,config);
    assert.equal(applied.massKg,base.massKg+25);
    assert.equal(applied.id,base.id);
    assert.deepEqual(base,before);
  }
});

test('every editable parameter rejects non-finite, missing and out-of-bound input',()=>{
  const config=configurationFromVehicle(vehicleProfiles[0]);
  for(const spec of vehicleParameterDefinitions){
    for(const value of [undefined,NaN,Infinity,-Infinity,spec.min-Math.max(.001,spec.step),spec.max+Math.max(.001,spec.step)]){
      assert.throws(()=>validateVehicleConfiguration({...config,parameters:{...config.parameters,[spec.key]:value}}),/must be between/,spec.key);
    }
  }
  assert.throws(()=>validateVehicleConfiguration({...config,parameters:{...config.parameters,drivetrain:'4WD'}}),/Drivetrain/);
  assert.throws(()=>validateVehicleConfiguration({...config,baseVehicleId:'missing'},vehicleProfiles),/not installed/);
  assert.throws(()=>validateVehicleConfiguration({...config,id:'__proto__'}),/ID/);
  assert.throws(()=>validateVehicleConfiguration({...config,updatedAt:'yesterday'}),/date/);
  assert.throws(()=>validateVehicleConfiguration({...config,schemaVersion:8}),/version/);
  assert.throws(()=>applyVehicleConfiguration(vehicleProfiles[1],config),/not installed/);
});
