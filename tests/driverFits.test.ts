import test from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {tracks} from '../src/data';
import {QualifyingProfile,type ProfileProps} from '../src/components/QualifyingProfile';
import {studyWindow,initialCursor,roadPosition} from '../src/lib/roadPosition';
import {readReplayLink} from '../src/lib/replayLink';
import {fitForReference,matchedFits} from '../src/lib/driverFits';
import {driverChoices} from '../src/lib/driverSections';
import {lapBraking} from '../src/lib/paceStops';
import {lineSetupsMatch,optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {effectiveParameters,parameterRanges,simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import type {LineSetup,LineParameters} from '../src/model/schema';

const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const yas=tracks.find(t=>t.id==='yas-marina-gp')!;
const stock=()=>optimizationRecordFor(yas,car,'forward')!.setup;

test('all driver setups are bounded stock-car edits with independent half-metre replays',()=>{
  let count=0;
  for(const track of tracks){
    const standard=optimizationRecordFor(track,car,'forward')!.setup;
    const options=matchedFits(standard);
    for(const other of vehicleProfiles.filter(v=>v!==car)){
      assert.deepEqual(matchedFits(optimizationRecordFor(track,other,'forward')!.setup),[]);
    }
    const lap={trackId:track.id,direction:'forward' as const,vehicleId:car.id};
    const clips=driverChoices(lap).filter(d=>d.role==='guide');
    assert.equal(options.length,clips.length);
    assert.deepEqual(matchedFits(optimizationRecordFor(track,car,'reverse')!.setup),[]);
    assert.deepEqual(matchedFits(optimizationRecordFor(track,{...car,wheelPowerKw:629},'forward')?.setup),[]);
    assert.deepEqual(matchedFits({...standard,gripScale:1.01}),[]);
    for(const fit of options){
      count++;
      const {setup}=fit;
      assert.ok(clips.some(c=>c.year===fit.year&&c.driver===fit.driver));
      assert.ok(!lineSetupsMatch(standard,setup));
      assert.ok(lineSetupsMatch(standard,{...setup,corners:standard.corners}));
      const edits=Object.values(setup.corners).flatMap(row=>Object.keys(row)).length;
      assert.ok(edits>0&&edits===fit.edits);
      for(const [id,delta] of Object.entries(setup.corners)){
        assert.ok(track.corners.some(c=>c.id===id));
        const actual=effectiveParameters(setup,id);
        for(const key of Object.keys(delta) as (keyof LineParameters)[]){
          const {min,max,step}=parameterRanges[key];
          const value=setup.global[key]+delta[key]!;
          assert.ok(value>=min-1e-9&&value<=max+1e-9);
          assert.ok(Math.abs(actual[key]-value)<1e-9);
          assert.ok(Math.abs(value/step-Math.round(value/step))<1e-9);
        }
      }
      const [fine,dense]=[1,.5].map(spacingM=>{
        const trial=simulateLap(track,car,setup,{spacingM});
        assert.ok(optimizationLapIsFeasible(trial));
        const audit=auditTrajectory(track,car,trial,{spacingM});
        assert.ok(audit.passed&&audit.minimumClearanceM>=.25);
        return trial.lapTimeS;
      });
      assert.ok(Math.abs(fine-fit.seconds)<.00051&&optimizationResolutionIsStable(fine,dense));
      for(const zone of fit.turns){
        assert.ok(zone.before-zone.observed>=14.9);
        assert.ok(Math.abs(zone.after-zone.observed)<Math.abs(zone.before-zone.observed)*.68);
        assert.ok(zone.delay<=1.2&&zone.seconds>0);
        assert.ok(track.corners.some(c=>c.id===zone.turn));
        assert.deepEqual(zone.setup,{...standard,corners:{...standard.corners,[zone.turn]:zone.change}});
        for(const k of Object.keys(zone.change) as (keyof LineParameters)[]){
          const v=zone.setup.global[k]+zone.change[k]!;
          const {min,max,step}=parameterRanges[k];
          assert.ok(v>=min-1e-8&&v<=max+1e-8&&Math.abs(v/step-Math.round(v/step))<1e-7);
        }
        const [normal,check]=[1,.5].map(spacingM=>{
          const lap=simulateLap(track,car,zone.setup,{spacingM});
          assert.ok(optimizationLapIsFeasible(lap));
          const audit=auditTrajectory(track,car,lap,{spacingM});
          assert.ok(audit.passed&&audit.minimumClearanceM>=.25);
          return lap.lapTimeS;
        });
        assert.ok(Math.abs(normal-zone.seconds)<.00051&&optimizationResolutionIsStable(normal,check));
      }
    }
  }
  assert.equal(count,29);
});

test('coast, slower throttle and brake release affect pace on the same line, and small apex edits retain the dense margin',()=>{
  const standard=stock();
  const base=simulateLap(yas,car,standard);
  const stop=lapBraking(base,yas.lengthM).get('T6')!;
  function change(key:keyof LineParameters,delta:number,all=false){
    const setup=structuredClone(standard);
    if(all)setup.global[key]+=delta;
    else setup.corners.T6={[key]:delta};
    const lap=simulateLap(yas,car,setup);
    assert.equal(lap.pathLengthM,base.pathLengthM);
    assert.ok(lap.lapTimeS>base.lapTimeS+.001);
    assert.ok(optimizationLapIsFeasible(lap));
    assert.ok(lap.samples.every((p,i)=>p.x===base.samples[i].x&&p.y===base.samples[i].y));
    return lap;
  }
  const early=change('liftDistanceM',50);
  const approach=early.samples.filter(s=>s.trackSM>2300&&s.trackSM<stop.onset);
  assert.ok(approach.filter(s=>s.throttlePct<1&&s.brakePct<1).length>40);
  assert.ok(approach.at(-1)!.speedKph<base.samples[approach.at(-1)!.index].speedKph);
  const slow=change('throttleRiseS',1.22);
  assert.ok(slow.samples.some((s,i)=>s.trackSM>2500&&s.trackSM<2620&&base.samples[i].throttlePct-s.throttlePct>5));
  const release=change('brakeReleaseS',.75,true);
  assert.ok(release.samples.some((s,i)=>Math.abs(base.samples[i].brakePct-s.brakePct)>5));
  for(const [id,key] of [['T6','apexShift'],['T12','exitShift']] as const){
    const setup=structuredClone(standard);
    setup.corners[id]={[key]:.07};
    for(const spacingM of [1,.5]){
      const lap=simulateLap(yas,car,setup,{spacingM});
      const audit=auditTrajectory(yas,car,lap,{spacingM});
      assert.ok(optimizationLapIsFeasible(lap)&&audit.passed&&audit.minimumClearanceM>=.25);
    }
  }
});

test('a named onboard opens at Turn 6 and allows a reversible candidate change only on the approved car',async()=>{
  const prefix='?view=driver&track=yas-marina-gp&car=aeroFormula&panel=pace&turn=T6&at=2395';
  const link=(suffix:string)=>readReplayLink(tracks,{search:prefix+suffix,hash:''})!;
  const target=link('&channel=wheel&year=2024');
  assert.deepEqual(target.paceTarget,{year:2024,channel:'wheel'});
  assert.equal(link('&dir=reverse&year=2024').paceTarget,undefined);
  assert.deepEqual(link('&year=2048&channel=bad').paceTarget,{year:undefined,channel:undefined});
  const standard=stock();
  const scratch=structuredClone(standard);
  scratch.corners.T1={throttleRiseS:.3};
  const before=simulateLap(yas,car,scratch);
  const applied:LineSetup[]=[];
  const jumped:number[]=[];
  const props:ProfileProps={lap:before,stock:standard,vehicle:car,length:yas.lengthM,year:'2023–25',
    paceSection:target.paceSection,paceTarget:target.paceTarget,progress:target.progress,eraChanged:false,
    onApplyDriver:s=>applied.push(s),onSeek:s=>jumped.push(s)};
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  let ui:ReactTestRenderer|undefined;
  const render=async (override:Partial<ProfileProps>={})=>act(async()=>{
    const chart=createElement(QualifyingProfile,{...props,...override});
    if(ui)ui.update(chart);else ui=create(chart);
  });
  const find=(label:string)=>ui!.root.findByProps({'aria-label':label});
  const buttons=()=>ui!.root.findAllByType('button').map(b=>b.children.join(''));
  const click=async(text:string)=>act(async()=>{
    const btn=ui!.root.findAllByType('button').find(b=>b.children.join('').startsWith(text));
    assert.ok(btn,text);
    btn.props.onClick();
  });
  const select=async(year:number)=>act(async()=>find('Qualifying lap').props.onChange({target:{value:String(year)}}));
  try{
    await render();
    assert.equal(find('Telemetry channel').props.value,'wheel-2024');
    assert.equal(find('Qualifying lap').props.value,2024);
    assert.equal(find('Replay section').props.value,'T6');
    await click('Try NOR 2024 fit');
    const fitted=matchedFits(standard).find(f=>f.year===2024)!;
    assert.equal(applied.length,1);
    assert.ok(lineSetupsMatch(fitted.setup,applied[0]));
    await render({pending:true});
    assert.ok(ui!.root.findAllByType('button').every(b=>b.props.disabled));
    await click('Updating lap');
    assert.equal(applied.length,1);
    const active=simulateLap(yas,car,applied[0]);
    await render({lap:active});
    await select(2025);
    assert.equal(find('Telemetry channel').props.value,'wheel-2025');
    assert.ok(buttons().includes('Restore previous candidate'));
    assert.match(JSON.stringify(ui!.toJSON()),/controls come from NOR in 2024/);
    assert.ok(!buttons().some(t=>t.includes('fit')));
    await select(2024);
    await click('Go to brake point');
    assert.equal(jumped[0],lapBraking(active,yas.lengthM).get('T6')!.onset/yas.lengthM);
    await click('Restore previous candidate');
    assert.ok(lineSetupsMatch(scratch,applied[1]));
    await render({stock:undefined});
    assert.ok(!buttons().some(t=>t.includes('fit')));
    await render({eraChanged:true,year:'2026'});
    assert.equal(find('Qualifying lap').props.value,0);
    assert.equal(find('Telemetry channel').props.value,'speed');
    await select(2026);
    assert.ok(!buttons().some(t=>t.includes('fit')));
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(ui!.toJSON())));
  }finally{
    if(ui)await act(async()=>ui!.unmount());
  }
});

test('the straight after Turn 5 can be inspected, adjusted and restored independently',async()=>{
  const url='?view=driver&track=yas-marina-gp&car=aeroFormula&panel=pace&after=T5&at=1880&year=2024';
  const target=readReplayLink(tracks,{search:url,hash:''})!;
  assert.equal(target.paceSection,'after-T5');
  const standard=stock();
  const lap=simulateLap(yas,car,standard);
  const focus=studyWindow(lap,yas.lengthM,lap.samples.length,target.paceSection);
  assert.equal(focus.exit?.id,'T5');
  assert.equal(focus.next?.id,'T6');
  assert.ok(focus.span>700&&focus.start<1880&&focus.start+focus.span>1880);
  const whole=studyWindow(lap,yas.lengthM,lap.samples.length,'after-unknown');
  assert.equal(whole.span,lap.samples.length);
  const last='after-'+lap.corners.at(-1)!.id;
  const wrap=studyWindow(lap,yas.lengthM,lap.samples.length,last);
  if(wrap.gap&&wrap.start+wrap.span>lap.samples.length){
    assert.equal(initialCursor(lap,yas.lengthM,lap.samples.length,0,last),lap.samples.length);
    assert.equal(wrap.next?.id,lap.corners[0].id);
  }
  const applied:LineSetup[]=[],jumped:number[]=[];
  const props:ProfileProps={lap,stock:standard,vehicle:car,length:yas.lengthM,year:'2023–25',
    paceSection:target.paceSection,paceTarget:target.paceTarget,progress:target.progress,
    onApplyDriver:s=>applied.push(s),onSeek:s=>jumped.push(s)};
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  let ui:ReactTestRenderer|undefined;
  const render=async (override:Partial<ProfileProps>={})=>act(async()=>{
    const chart=createElement(QualifyingProfile,{...props,...override});
    if(ui)ui.update(chart);else ui=create(chart);
  });
  const find=(label:string)=>ui!.root.findByProps({'aria-label':label});
  const button=(text:string)=>ui!.root.findAllByType('button').find(b=>b.children.join('').startsWith(text));
  try{
    await render();
    assert.equal(find('Replay section').props.value,'after-T5');
    assert.equal(ui!.root.findAllByProps({className:'camera-mark'}).length,14);
    await act(async()=>button('Jump to')!.props.onClick());
    assert.ok(Math.abs(jumped[0]*yas.lengthM-1880)<11);
    assert.ok(button('Apply straight bias')?.props.disabled);
    await act(async()=>find('Straight bias').props.onChange({target:{value:'-20'}}));
    assert.equal(find('Straight bias').props.value,-20);
    await act(async()=>button('Apply straight bias')!.props.onClick());
    assert.equal(applied.length,1);
    assert.equal(effectiveParameters(applied[0],'T5').straightBias,-.20);
    assert.ok(lineSetupsMatch(standard,{...applied[0],corners:standard.corners}));
    await render({pending:true});
    assert.ok(find('Straight bias').props.disabled);
    const next=simulateLap(yas,car,applied[0]);
    assert.ok(roadPosition(next)!.at(target.progress).offset<roadPosition(lap)!.at(target.progress).offset-.25);
    await render({lap:next});
    assert.ok(button('Restore straight bias'));
    const amended=structuredClone(applied[0]);
    amended.corners.T6={throttleRiseS:.2};
    await render({lap:simulateLap(yas,car,amended)});
    assert.equal(button('Restore straight bias'),undefined);
    await render({lap:next});
    await act(async()=>button('Restore straight bias')!.props.onClick());
    assert.ok(lineSetupsMatch(standard,applied[1]));
    await act(async()=>find('Replay section').props.onChange({target:{value:'T1'}}));
    assert.equal(ui!.root.findAllByProps({className:'camera-mark'}).length,0);
    assert.equal(button('Apply straight bias'),undefined);
    assert.equal(find('Replay section').props.value,'T1');
  }finally{await act(async()=>ui?.unmount());}
});

test('guide comparisons choose by calendar order and never fit a later lap on itself',()=>{
  const guides=matchedFits(stock()).reverse();
  assert.equal(fitForReference(guides,2021),undefined);
  assert.equal(fitForReference(guides,2023),undefined);
  assert.equal(fitForReference(guides,2023,'VER')?.driver,'VER');
  assert.equal(fitForReference(guides,2024)?.driver,'VER');
  assert.equal(fitForReference(guides,2024,'NOR')?.driver,'NOR');
  assert.equal(fitForReference(guides,2025,'VER')?.driver,'NOR');
  assert.equal(fitForReference(guides,2026,'VER'),undefined);
  assert.equal(fitForReference([],2025),undefined);
  assert.equal(fitForReference(guides),undefined);
});

test('Albert Park T9 brakes on the default line and the editable Norris trial closes over three quarters of the speed gap',async()=>{
  const ap=tracks.find(t=>t.id==='albert-park-gp')!;
  const standard=optimizationRecordFor(ap,car,'forward')!.setup;
  const fit=matchedFits(standard).find(r=>r.driver==='NOR'&&r.year===2025)!;
  const zone=fit.turns.find(r=>r.turn==='T9')!;
  assert.equal(zone.observed,254);
  // Whole-window minima for the current approved line and single-zone
  // fit, rounded like the replay (see season26/braking-trials.csv).
  assert.equal(zone.before,269.8);
  assert.equal(zone.after,257.3);
  assert.ok(Math.abs(zone.after-zone.observed)<.25*Math.abs(zone.before-zone.observed));
  const link=readReplayLink(tracks,{search:'?view=map&car=aeroFormula&track=albert-park-gp&panel=pace&year=2025&turn=T9&at=3331',hash:''})!;
  assert.equal(link.paceSection,'T9');
  assert.equal(link.paceTarget?.year,2025);
  const adjusted=structuredClone(standard);
  adjusted.corners.T1={throttleRiseS:.25};
  const prior=simulateLap(ap,car,adjusted);
  const applied:LineSetup[]=[];
  const props:ProfileProps={lap:prior,stock:standard,vehicle:car,length:ap.lengthM,year:'2023–25',
    paceSection:link.paceSection,paceTarget:link.paceTarget,progress:link.progress,eraChanged:false,
    onApplyDriver:s=>applied.push(s),onSeek:()=>{}};
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  let ui:ReactTestRenderer|undefined;
  const render=async(override:Partial<ProfileProps>={})=>act(async()=>{
    const chart=createElement(QualifyingProfile,{...props,...override});
    if(ui)ui.update(chart);else ui=create(chart);
  });
  const button=()=>ui!.root.findByProps({className:'braking-trial'}).findByType('button');
  try{
    await render();
    assert.match(button().children.join(''),/Try T9 braking zone/);
    const replay=()=>ui!.root.findByProps({'aria-label':'Replay section'});
    const jump=()=>ui!.root.findByProps({'aria-label':'Inspect T9 braking zone'});
    await act(async()=>replay().props.onChange({target:{value:''}}));
    assert.equal(jump().props['aria-pressed'],false);
    assert.equal(ui!.root.findAllByProps({className:'braking-trial'}).length,0);
    await act(async()=>jump().props.onClick());
    assert.equal(replay().props.value,'T9');
    assert.equal(jump().props['aria-pressed'],true);
    assert.equal(applied.length,0);
    assert.ok(ui!.root.findAllByType('button').some(x=>x.children.join('').startsWith('Try NOR 2025 fit')));
    await render({pending:true});
    assert.equal(button().props.disabled,true);
    await act(async()=>button().props.onClick());
    assert.equal(applied.length,0);
    await render();
    await act(async()=>button().props.onClick());
    assert.ok(lineSetupsMatch(applied[0],zone.setup));
    const active=simulateLap(ap,car,applied[0]);
    const at=(s:{trackSM:number})=>s.trackSM>3230&&s.trackSM<3474;
    for(const [lap,minimum] of [[prior,zone.before],[active,zone.after]] as const){
      const segment=lap.samples.filter(at);
      assert.ok(segment.some(p=>p.brakePct>1));
      assert.ok(Math.abs(Math.min(...segment.map(p=>p.speedKph))-minimum)<.5);
    }
    await render({lap:active});
    assert.equal(button().children.join(''),'Restore previous candidate');
    await act(async()=>button().props.onClick());
    assert.ok(lineSetupsMatch(adjusted,applied[1]));
    await render();
    const year=ui!.root.findByProps({'aria-label':'Qualifying lap'});
    await act(async()=>year.props.onChange({target:{value:'2024'}}));
    assert.equal(ui!.root.findAllByProps({className:'braking-trial'}).length,0);
    await render({stock:undefined});
    assert.equal(ui!.root.findAllByProps({className:'driver-trial'}).length,0);
  }finally{await act(async()=>ui?.unmount());}
});
