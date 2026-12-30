import test from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';
import {unpackGuide} from '../src/model/racingSpline';
import {steeringLimit,maxSlew} from '../src/model/steeringLimits';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {freshOptimizedStudy} from '../src/lib/optimizedDefaults';
import {roadPosition} from '../src/lib/roadPosition';
import {placeLine,placementLimits,suggestedReach} from '../src/lib/placeLine';
import {liveQueue} from '../src/lib/liveReplay';
import {sessionFromHash,sessionToHash} from '../src/lib/persistence';
import {TrackPosition} from '../src/components/TrackPosition';
import type {LineSetup} from '../src/model/schema';

const track=tracks.find(t=>t.id==='jarama-gp')!;
const gt=vehicleProfiles.find(v=>v.id==='touringRWD')!;
const defaultSetup=freshOptimizedStudy(track,gt).setupsByDirection.forward.base;

test('a periodic edit across the finish line preserves all remote controls, pedals and shared setups',()=>{
  const study=freshOptimizedStudy(track,gt);
  const {base}=study.setupsByDirection.forward;
  const source={...base,gripScale:.975,corners:{T1:{throttleUtilization:-.05}}};
  const before=simulateLap(track,gt,source);
  const road=roadPosition(before)!;
  const target=road.at(0).offset>0?-1.8:1.8;
  const place=(u:number)=>placeLine(source,road,gt.widthM,u,target,180);
  const changed=place(0);
  assert.deepEqual(changed,place(1));
  assert.deepEqual(place(1),place(-1));
  assert.equal(changed.gripScale,source.gripScale);
  assert.deepEqual(changed.corners,source.corners);
  const a=unpackGuide(source.spline!),b=unpackGuide(changed.spline!);
  assert.notEqual(a[0],b[0]);
  assert.notEqual(a.at(-1),b.at(-1));
  for(let i=0;i<a.length;i++)if(Math.min(i,a.length-i)*road.length/a.length>=180)assert.equal(a[i],b[i]);
  const lap=simulateLap(track,gt,changed);
  assert.ok(Math.abs(lap.samples[0].lineOffsetM-target)<.25);
  assert.ok(optimizationLapIsFeasible(lap)&&auditTrajectory(track,gt,lap).passed);
  assert.ok(maxSlew(lap)<=steeringLimit(before));
  study.setupsByDirection.forward.candidate=changed;
  const roundtrip=sessionFromHash(sessionToHash(study),tracks,vehicleProfiles)!;
  assert.deepEqual(roundtrip.setupsByDirection.forward.candidate.spline,changed.spline);
  assert.deepEqual(study.setupsByDirection.forward.base,defaultSetup);
});

test('right and left are driver-relative in both directions and repeated edits keep the first point',()=>{
  const study=freshOptimizedStudy(track,gt);
  for(const dir of ['forward','reverse'] as const){
    const base=study.setupsByDirection[dir].base;
    const before=simulateLap(track,gt,base);
    const road=roadPosition(before)!;
    const u=dir==='forward'?285/road.length:1-285/road.length;
    const {right,left}=placementLimits(road.at(u),gt.widthM);
    const target=dir==='forward'?-right:left;
    const changed=placeLine(base,road,gt.widthM,u,Math.sign(target)*100,140);
    const lap=simulateLap(track,gt,changed);
    const second=roadPosition(lap)!;
    assert.ok(Math.abs(second.at(u).offset-target)<.3);
    assert.ok(optimizationLapIsFeasible(lap));
    const extra=placeLine(changed,second,gt.widthM,.5,0,130);
    const dense=simulateLap(track,gt,extra,{spacingM:.5});
    assert.ok(optimizationLapIsFeasible(dense)&&auditTrajectory(track,gt,dense,{spacingM:.5}).passed);
    assert.ok(Math.abs(roadPosition(dense)!.at(u).offset-second.at(u).offset)<.05);
  }
});

test('invalid placement requests do not change the live guide',()=>{
  const road=roadPosition(simulateLap(track,gt,defaultSetup))!;
  const place=(m:number,r:number)=>placeLine(defaultSetup,road,gt.widthM,.2,m,r);
  assert.equal(place(road.at(.2).offset,150),defaultSetup);
  assert.throws(()=>place(NaN,180),/Invalid/);
  assert.throws(()=>place(2,0),/Invalid/);
  assert.throws(()=>place(2,321),/Invalid/);
  assert.throws(()=>placeLine({...defaultSetup,spline:undefined},road,gt.widthM,.2,1,140),/Invalid/);
  assert.deepEqual([0,70,250].map(suggestedReach),[60,140,220]);
});

test('the inspector cancels stale edits, applies the tested line once and allows undo',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  const lap=simulateLap(track,gt,defaultSetup);
  const count=lap.samples.length;
  const applied:LineSetup[]=[];
  const props={lap,carWidth:gt.widthM,start:0,span:count,count,cursor:285,vehicle:gt,move:()=>{},
    onApplyDriver:(s:LineSetup)=>applied.push(s)};
  let ui:ReactTestRenderer|undefined;
  const draw=async (p:Partial<typeof props>)=>act(async()=>{
    const e=createElement(TrackPosition,{...props,...p});
    if(ui)ui.update(e);else ui=create(e);
  });
  const button=(key:string)=>ui!.root.findAllByType('button').find(b=>b.children.join('').startsWith(key));
  const click=async (key:string)=>act(async()=>button(key)!.props.onClick());
  try{
    await draw({onApplyDriver:undefined});
    assert.equal(button('Adjust line'),undefined);
    await draw({});
    await click('Adjust line');
    await click('Right edge');
    assert.ok(button('Apply tested line')!.props.disabled);
    await draw({cursor:401});
    assert.equal(button('Apply tested line'),undefined);
    await draw({});
    await click('Left edge');
    await click('Cancel');
    assert.equal(button('Apply tested line'),undefined);
    await click('Right edge');
    await act(async()=>{
      await new Promise(resolve=>setTimeout(resolve,300));
      await liveQueue.idle();
    });
    assert.equal(applied.length,0);
    assert.ok(!button('Apply tested line')!.props.disabled);
    assert.ok(ui!.root.findAllByType('polyline').some(p=>p.props.strokeDasharray==='5 3'));
    await click('Apply tested line');
    assert.equal(applied.length,1);
    const changed=await liveQueue.forStudy(track,gt).get(applied[0]);
    assert.ok(changed.samples[285].lineOffsetM < -2.7);
    await draw({lap:changed});
    await click('Undo line edit');
    assert.deepEqual(applied[1],lap.setup);
  }finally{
    if(ui)await act(async()=>ui!.unmount());
  }
});
