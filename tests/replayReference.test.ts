import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {qualifyingYears} from '../src/lib/qualifyingYears';
import {QualifyingProfile,type ProfileProps} from '../src/components/QualifyingProfile';
import {ReplayReference,traceReading,traceStation,type ReplayTrace} from '../src/components/ReplayReference';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';

test('steering rounds symmetrically around centre and keeps missing observations separate',()=>{
  assert.deepEqual([-.5,-.49,-0,0,.49,.5,null].map(v=>traceReading('wheel',v)),['-1','0','0','0','0','1','—']);
  assert.deepEqual([-.05,-.049,0,.049,.05].map(v=>traceReading('turning',v)),['-0.1','0.0','0.0','0.0','0.1']);
});

test('the displayed station is centred on the same bin as the chart on both sides of the finish',()=>{
  const n=264;
  for(let i=0;i<n;i++){
    assert.equal(traceStation((i-.48)/n,n),i);
    assert.equal(traceStation((i+.48)/n,n),i);
    assert.equal(traceStation((i+.52)/n,n),(i+1)%n);
  }
  assert.equal(traceStation(1,n),0);
});

test('a replay pin retains the chart values, real wheel gaps, source and sampled year without editing the lap',async()=>{
  const track=tracks.find(t=>t.id==='yas-marina-gp')!;
  const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const stock=optimizationRecordFor(track,vehicle,'forward')!.setup;
  const lap=simulateLap(track,vehicle,stock);
  const snapshots:{trace:ReplayTrace;progress:number}[]=[];
  const seasons=await qualifyingYears(track.id);
  const props:ProfileProps={lap,vehicle,stock,length:track.lengthM,year:'2023–25',
    paceTarget:{year:2024,channel:'wheel'},paceSection:'T6',progress:2395/track.lengthM,
    seasons,onSeek:()=>assert.fail(),onApplyDriver:()=>assert.fail(),
    onWatch:(trace,progress)=>snapshots.push({trace,progress})};
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  let ui:ReactTestRenderer|undefined,hud:ReactTestRenderer|undefined;
  const show=async(p:Partial<ProfileProps>)=>act(async()=>{
    const el=createElement(QualifyingProfile,{...props,...p});
    if(ui)ui.update(el);else ui=create(el);
  });
  const watch=async()=>act(async()=>ui!.root.findByProps({className:'pace-jump pace-watch'}).props.onClick());
  const change=async(name:string,value:string)=>act(async()=>{
    ui!.root.findByProps({'aria-label':name}).props.onChange({target:{value}});
  });
  let open=0,removed=0;
  const render=async(trace:ReplayTrace,bin:number)=>act(async()=>{
    const el=createElement(ReplayReference,{trace,bin,inspect:()=>{open++;},remove:()=>{removed++;}});
    if(hud)hud.update(el);else hud=create(el);
  });
  try{
    await show({pending:true});await watch();
    assert.equal(snapshots.length,0);
    await show({});await watch();
    const {trace,progress}=snapshots[0];
    assert.equal(trace.lap,lap);
    assert.equal(trace.channel,'wheel');
    assert.equal(trace.source,'NOR 2024');
    assert.equal(trace.model.length,trace.observed.length);
    assert.ok(Math.abs(progress*track.lengthM-2395)<12);
    const chart=ui!.root.findAllByProps({className:'pace-readings'})[0].findAllByType('strong')[0].children.join('');
    await render(trace,traceStation(progress,trace.model.length));
    const cockpit=hud!.root.findByProps({className:'trace-simulated'}).findByType('b').children.join('');
    assert.equal(cockpit,'0');
    assert.equal(chart,cockpit+'°');
    const missing=trace.observed.indexOf(null);
    const visible=trace.observed.findIndex(v=>v!=null&&Math.abs(v)>10);
    assert.ok(missing>=0&&visible>=0);
    await render(trace,missing);
    const reading=()=>hud!.root.findByProps({className:'trace-source'}).findByType('b').children.join('');
    assert.equal(reading(),'—');
    await render(trace,visible);
    assert.equal(reading(),trace.observed[visible]!.toFixed(0));
    await act(async()=>hud!.root.findByProps({className:'trace-examine'}).props.onClick());
    await act(async()=>hud!.root.findByProps({className:'trace-close'}).props.onClick());
    assert.equal(open,1);assert.equal(removed,1);
    await change('Qualifying lap','field-2025');
    await change('Telemetry channel','braking');
    await watch();
    const later=snapshots[1].trace;
    assert.equal(later.source,'Q3 2025');
    assert.equal(later.target.yearField,true);
    assert.equal(later.observed,seasons![2025].profile.braking[1]);
    assert.ok(later.model.every(v=>v>=0&&v<=100));
    for(const i of [0,1,Math.floor(later.model.length/2),later.model.length-1]){
      await render(later,i);
      assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(hud!.toJSON())));
    }
  }finally{
    await act(async()=>{ui?.unmount();hud?.unmount();});
  }
});
