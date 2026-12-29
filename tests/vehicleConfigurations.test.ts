import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationFromVehicle, defaultLineSetup, vehicleProfiles, type CircuitStudySession } from '../src/model';
import { exportPreset, importPreset, sessionFromHash, sessionToHash, validateSession } from '../src/lib/persistence';
import {
  deleteVehicleConfiguration, exportVehicleConfiguration, importVehicleConfiguration,
  loadPreferredVehicleConfiguration, loadVehicleConfigurations, rememberVehicleConfiguration, saveVehicleConfiguration,
} from '../src/lib/vehicleConfigurations';

function study(): CircuitStudySession {
  return { schemaVersion:1,trackId:'indy-test',vehicleId:vehicleProfiles[0].id,activeDirection:'forward',
    setupsByDirection:{forward:{base:defaultLineSetup('forward'),candidate:defaultLineSetup('forward')},reverse:{base:defaultLineSetup('reverse'),candidate:defaultLineSetup('reverse')}} };
}

test('vehicle snapshot survives standalone JSON, study JSON and shared study links',()=>{
  const configuration=configurationFromVehicle(vehicleProfiles[0],'Track day touring');
  configuration.parameters.massKg=1275;
  configuration.parameters.wheelPowerKw=301;
  const session={...study(),vehicleConfiguration:configuration};
  assert.deepEqual(importVehicleConfiguration(exportVehicleConfiguration(configuration)),configuration);
  const exported=exportPreset({id:'vehicle-roundtrip',name:'Test study',updatedAt:'2026-11-16T00:00:00Z',session});
  assert.deepEqual(importPreset(exported).session.vehicleConfiguration,configuration);
  assert.deepEqual(importVehicleConfiguration(exported),configuration);
  assert.deepEqual(sessionFromHash(sessionToHash(session))?.vehicleConfiguration,configuration);
});

test('study extraction uses embedded car values and legacy files retain base defaults',()=>{
  const session=study();
  const extracted=importVehicleConfiguration(JSON.stringify({format:'smartrace-study',session}));
  assert.equal(extracted.parameters.massKg,vehicleProfiles[0].massKg);
  assert.equal(extracted.baseVehicleId,vehicleProfiles[0].id);
  const configuration=configurationFromVehicle(vehicleProfiles[1]);
  assert.throws(()=>validateSession({...session,vehicleConfiguration:configuration}),/do not match/);
  assert.throws(()=>importVehicleConfiguration(JSON.stringify({format:'smartrace-study',session:{...session,vehicleConfiguration:configuration}})),/do not match/);
  assert.throws(()=>importVehicleConfiguration(JSON.stringify({format:'smartrace-study',session:{...session,schemaVersion:8}})),/Unsupported study/);
});

test('rebranding accepts v1 studies, preferences and vehicle files without changing the user name',async()=>{
  const prior=['smart','play'].join('');
  const model=configurationFromVehicle(vehicleProfiles[0],prior+' 04');
  const file=exportPreset({id:'day',name:'Day',updatedAt:'2026-01-01T00:00:00Z',session:{...study(),vehicleConfiguration:model}});
  const original=file.replaceAll('smartrace-',prior+'-');
  assert.deepEqual(importVehicleConfiguration(original),model);
  assert.deepEqual(importPreset(original).session.vehicleConfiguration,model);
  assert.equal(JSON.parse(exportPreset(importPreset(original))).format,'smartrace-study');
  assert.equal(JSON.parse(exportVehicleConfiguration(model)).format,'smartrace-vehicle');
  assert.deepEqual(importVehicleConfiguration(JSON.stringify({...model,format:prior+'-vehicle'})),model);
  assert.throws(()=>importVehicleConfiguration(original.replace(prior+'-study','example-study')));
  const {readPreference}=await import('../src/lib/interchange');
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory=new Map([[prior+'.session.v1','legacy']]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>memory.get(k)??null}});
  try{
    assert.equal(readPreference('smartrace.session.v1'),'legacy');
    memory.set('smartrace.session.v1','');
    assert.equal(readPreference('smartrace.session.v1'),'');
    assert.equal(memory.get(prior+'.session.v1'),'legacy');
  }finally{
    if(before)Object.defineProperty(globalThis,'localStorage',before);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
});

test('vehicle import rejects unsupported files and bounds file size',()=>{
  assert.throws(()=>importVehicleConfiguration('not json'),/valid JSON/);
  assert.throws(()=>importVehicleConfiguration(' '.repeat(250001)),/too large/);
  assert.throws(()=>importVehicleConfiguration(JSON.stringify({format:'other',session:study()})),/Expected/);
  const configuration=configurationFromVehicle(vehicleProfiles[0]);
  configuration.parameters.massKg=Infinity;
  assert.throws(()=>importVehicleConfiguration(JSON.stringify(configuration)));
});

test('named configurations and remembered configurations stay separate and reset independently',()=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),storage=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>storage.get(key)||null,setItem:(key:string,value:string)=>storage.set(key,value)}});
  try{
    const first=saveVehicleConfiguration(configurationFromVehicle(vehicleProfiles[0],'Touring custom'));
    const second=saveVehicleConfiguration(configurationFromVehicle(vehicleProfiles[1],'Momentum custom'));
    rememberVehicleConfiguration(first.baseVehicleId,first);
    rememberVehicleConfiguration(second.baseVehicleId,second);
    assert.equal(loadVehicleConfigurations().length,2);
    assert.deepEqual(loadPreferredVehicleConfiguration(first.baseVehicleId)?.parameters,first.parameters);
    deleteVehicleConfiguration(first.id);
    assert.equal(loadVehicleConfigurations().length,1);
    assert.equal(loadPreferredVehicleConfiguration(first.baseVehicleId)?.id,first.id,'removing a saved copy must not alter the applied snapshot');
    rememberVehicleConfiguration(first.baseVehicleId,null);
    assert.equal(loadPreferredVehicleConfiguration(first.baseVehicleId),undefined);
    assert.equal(loadPreferredVehicleConfiguration(second.baseVehicleId)?.id,second.id);
    assert.throws(()=>rememberVehicleConfiguration(second.baseVehicleId,first),/does not match/);
  }finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('damaged saved neighbors are skipped and browser quota failures are reported',()=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),configuration=configurationFromVehicle(vehicleProfiles[0]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify([null,configuration,{...configuration,baseVehicleId:'missing'}]),setItem:()=>{throw new Error('QuotaExceeded');}}});
  try{
    assert.equal(loadVehicleConfigurations().length,1);
    assert.throws(()=>saveVehicleConfiguration(configuration),/could not save/);
    assert.throws(()=>rememberVehicleConfiguration(configuration.baseVehicleId,configuration),/could not save/);
  }finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage');}
});
