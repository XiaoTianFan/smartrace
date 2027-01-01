import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import profiles from '../src/data/qualifying-curves.json';
import index from '../src/data/qualifying-year-index.json';
import {qualifyingYears} from '../src/lib/qualifyingYears';
import {QualifyingProfile,type ProfileProps} from '../src/components/QualifyingProfile';
import {readReplayLink} from '../src/lib/replayLink';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';

test('multi-season layouts separate the main reference field and earlier controls by season',async()=>{
  assert.equal(await qualifyingYears('../onboards'),undefined);
  assert.equal(await qualifyingYears('istanbul-gp'),undefined);
  assert.equal(index.length,26);
  let count=0,independent=0;
  for(const id of index){
    const reference=profiles[id as keyof typeof profiles];
    const fields=await qualifyingYears(id);
    assert.ok(fields);
    assert.equal(Object.values(fields).filter(v=>!v.separate).reduce((n,v)=>n+v.profile.count,0),reference.count);
    for(const [year,v] of Object.entries(fields)){
      count++;
      if(v.separate){
        if(tracks.find(t=>t.id===id)?.conditions)assert.equal(year,'2023');
        else assert.ok((id==='spa-francorchamps-gp'&&year==='2020')||(id==='silverstone-gp'&&year==='2024'));
        assert.equal(v.profile.count,6);
        independent+=v.profile.count;
      }
      assert.ok(Number(year)<2026&&v.profile.count>=4);
      assert.equal(v.profile.wing?.[0].length,reference.speed[0].length);
      assert.equal(v.profile.peerGap?.throttle?.length,reference.speed[0].length);
      assert.equal(!!v.profile.turning, Number(year)>=2020);
      assert.ok(Object.values(v.stops).every(r=>r.n<=v.profile.count&&r.n>=3));
      assert.ok(v.lapS[0]<=v.lapS[1]&&v.lapS[1]<=v.lapS[2]);
      assert.ok(v.peakKph[0]<=v.peakKph[1]&&v.peakKph[1]<=v.peakKph[2]);
    }
    if(id==='portimao-gp')assert.deepEqual([fields[2020].activations,fields[2021].activations],[1,2]);
    if(id==='hockenheim-gp')assert.deepEqual([fields[2018].activations,fields[2019].activations],[3,2]);
  }
  assert.equal(count,67);
  assert.equal(independent,108);
});

test('a field link selects that year alone, can switch to a driver and does not reconfigure the car',async()=>{
  const track=tracks.find(t=>t.id==='yas-marina-gp')!;
  const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const stock=optimizationRecordFor(track,vehicle,'forward')!.setup;
  const lap=simulateLap(track,vehicle,stock);
  const search='?track=yas-marina-gp&car=aeroFormula&panel=pace&turn=T6&field=q3&year=2024&channel=wing';
  const target=readReplayLink(tracks,{search,hash:''})!;
  assert.deepEqual(target.paceTarget,{channel:'wing',year:2024,yearField:true});
  assert.equal(readReplayLink(tracks,{search:search+'&dir=reverse',hash:''})?.paceTarget,undefined);
  assert.equal(readReplayLink(tracks,{search:search.replace('2024','2026'),hash:''})?.paceTarget?.yearField,true);
  const madrid='?track=madrid-gp&car=aeroFormula&panel=pace&year=2026&turn=T5a';
  assert.equal(readReplayLink(tracks,{search:madrid+'&field=q3',hash:''})?.paceTarget?.yearField,true);
  assert.equal(readReplayLink(tracks,{search:madrid,hash:''})?.paceTarget?.yearField,undefined);
  const props:ProfileProps={lap,vehicle,stock,length:track.lengthM,year:'2023–25',eraChanged:false,
    paceTarget:target.paceTarget,paceSection:target.paceSection,progress:0,
    seasons:await qualifyingYears(track.id),onSeek:()=>assert.fail(),onApplyDriver:()=>assert.fail()};
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  let ui:ReactTestRenderer|undefined;
  const find=(s:string)=>ui!.root.findByProps({'aria-label':s});
  const change=async(value:string)=>act(async()=>find('Qualifying lap').props.onChange({target:{value}}));
  const read=()=>ui!.root.findByProps({className:'pace-season'}).findByType('strong').children.join('');
  try{
    await act(async()=>{ui=create(createElement(QualifyingProfile,props));});
    assert.equal(find('Qualifying lap').props.value,'field-2024');
    assert.equal(find('Telemetry channel').props.value,'wing');
    assert.match(read(),/2024.*6 laps/);
    await change('field-2025');
    assert.match(read(),/2025.*6 laps/);
    assert.equal(find('Replay section').props.value,'T6');
    await change('2024');
    assert.equal(find('Qualifying lap').props.value,2024);
    assert.equal(ui!.root.findAllByProps({className:'pace-season'}).length,0);
    await change('0');
    assert.equal(find('Qualifying lap').props.value,0);
    assert.equal(find('Telemetry channel').props.value,'wing');
  }finally{
    await act(async()=>{ui?.unmount();});
  }
});
