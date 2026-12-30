import test from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {tracks} from '../src/data';
import raw from '../src/data/corner-arcs.json';
import {PositionProfile} from '../src/components/TrackPosition';
import {QualifyingProfile,type ProfileProps} from '../src/components/QualifyingProfile';
import {applyArc,cornerMinimum,validatedArc,type ArcCatalog} from '../src/lib/cornerArc';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {setupFingerprint} from '../src/model/optimizationCatalog';
import {simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import type {LineSetup} from '../src/model/schema';

const track=tracks.find(t=>t.id==='yas-marina-gp')!;
const formula=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const stock=()=>optimizationRecordFor(track,formula,'forward')!.setup;
const arcs:ArcCatalog=raw;
const turnOne=()=>arcs[setupFingerprint(stock())].find(o=>o.turn==='T1')!;

test('packed local lines preserve all other controls, even across the lap seam',()=>{
  const a=stock(),knots=a.spline!.knots;
  const changed=applyArc(a,{start:knots.length/4-1,patch:'ABCD1234'});
  assert.equal(changed.spline!.knots,'1234'+knots.slice(4,-4)+'ABCD');
  assert.equal(a.spline!.knots,knots);
  for(const p of [{start:0,patch:'abc'},{start:1.5,patch:'abcd'},{start:knots.length/4,patch:'1234'},{start:0,patch:'===='}])
    assert.throws(()=>applyArc(a,p),/Invalid/);
  assert.equal(validatedArc({...a,gripScale:.8},turnOne()),undefined);
});

test('every optional arc corresponds to one present stock line and a distinct, valid corner',()=>{
  const remaining=new Set(Object.keys(arcs));
  const layouts=new Set(),classes=new Set(),directions=new Set();
  for(const layout of tracks)for(const car of vehicleProfiles)for(const direction of ['forward','reverse'] as const){
    const r=optimizationRecordFor(layout,car,direction)!;
    const base=setupFingerprint(r.setup),options=arcs[base];
    if(!options)continue;
    assert.ok(remaining.delete(base));
    const ids=new Set();
    for(const option of options){
      assert.ok(!ids.has(option.turn));
      ids.add(option.turn);
      assert.ok(layout.corners.some(c=>c.id===option.turn));
      assert.ok(validatedArc(r.setup,option));
      assert.ok(option.fit!==base&&option.after-option.before>=1.99999&&Math.abs(option.delta)<=Math.min(1,r.optimizedTimeS*.0075)+1e-5);
      layouts.add(layout.id);classes.add(car.id);directions.add(direction);
    }
  }
  assert.equal(remaining.size,0);
  assert.equal(layouts.size,tracks.length);
  assert.equal(classes.size,vehicleProfiles.length);
  assert.equal(directions.size,2);
});

test('the radius trial lets Formula carry more speed through Yas T1 without changing the vehicle',()=>{
  const a=stock();
  const arc=turnOne();
  const trial=validatedArc(a,arc)!;
  for(const spacingM of [1,.5]){
    const base=simulateLap(track,formula,a,{spacingM});
    const lap=simulateLap(track,formula,trial,{spacingM});
    const audit=auditTrajectory(track,formula,lap,{spacingM});
    assert.ok(audit.passed&&audit.minimumClearanceM>=.25&&optimizationLapIsFeasible(lap));
    const v=cornerMinimum(lap,'T1',track.lengthM);
    assert.ok(v>=164&&v<=169&&v-cornerMinimum(base,'T1',track.lengthM)>9);
    assert.ok(arc.delta>0&&Math.abs(lap.lapTimeS-base.lapTimeS-arc.delta)<(spacingM===1?.00001:.01));
    assert.ok(Math.abs(v-arc.after)<(spacingM===1?.00001:.1));
  }
});

test('both distance charts allow a reversible arc trial and never enable it during a solve',async()=>{
  const scratch=structuredClone(stock());
  scratch.corners.T1={throttleRiseS:.3};
  const lap=simulateLap(track,formula,scratch);
  const changed=simulateLap(track,formula,validatedArc(stock(),turnOne())!);
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  for(const Chart of [QualifyingProfile,PositionProfile]){
    const applied:LineSetup[]=[];
    let ui:ReactTestRenderer|undefined;
    const props:ProfileProps={vehicle:formula,lap,year:'2023–25',length:track.lengthM,progress:0,paceSection:'T1',
      stock:stock(),onSeek:()=>{},onApplyDriver:s=>applied.push(s)};
    const draw=async(p:Partial<ProfileProps>)=>act(async()=>{
      const next=createElement(Chart,{...props,...p});
      if(ui)ui.update(next);else ui=create(next);
    });
    const buttons=()=>ui!.root.findAllByType('button');
    const find=(s:string)=>buttons().find(b=>b.children.join('').startsWith(s))!;
    try{
      await draw({stock:undefined});
      assert.equal(find('Try rounder line'),undefined);
      await draw({pending:true});
      assert.ok(buttons().every(b=>b.props.disabled));
      await act(async()=>find('Updating lap').props.onClick());
      assert.equal(applied.length,0);
      await draw({});
      await act(async()=>find('Try rounder line').props.onClick());
      assert.equal(setupFingerprint(applied[0]),turnOne().fit);
      await draw({lap:changed});
      await act(async()=>find('Restore previous candidate').props.onClick());
      assert.deepEqual(applied[1],scratch);
    }finally{
      if(ui)await act(async()=>ui!.unmount());
    }
  }
});
