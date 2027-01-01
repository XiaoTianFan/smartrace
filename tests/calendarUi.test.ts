import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {TurnReference,type CornerStudy} from '../src/components/TurnReference';
import turnReferences from '../src/data/turn-references.json';
import {studyData} from '../src/lib/studyData';
import {driverChoices} from '../src/lib/driverSections';
import type {TravelDirection} from '../src/model/schema';
import {tracks} from '../src/data';
import {TrackSearch} from '../src/components/TrackSearch';
import {turnName} from '../src/lib/turnName';
import {translate} from '../src/i18n';

test('shared names still identify each specific turn in English and Chinese',()=>{
  for(const lang of ['en','zh-CN'] as const){
    for(const track of tracks){
      const names=track.corners.map(c=>turnName(c.id,c.label,s=>translate(lang,s)));
      assert.equal(new Set(names).size,names.length,lang+' '+track.id);
      if(track.id==='montreal-gp'){
        assert.match(names[0],/^T1 · /);
        assert.match(names[1],/^T2 · /);
      }
    }
  }
});

test('driver data at kilometre zero wraps to the opening reading only once',()=>{
  const get=(trackId:string,year:number)=>driverChoices({trackId,vehicleId:'aeroFormula',direction:'forward'},year===2026)
    .find(c=>c.year===year)!;
  assert.deepEqual(get('madrid-gp',2026).speed.slice(0,2),[222,241]);
  assert.equal(get('montreal-gp',2025).gear[0],8);
});

test('season choices work with pointer, keyboard, IME and subsequent unrestricted searches',async()=>{
  const installed=Object.getOwnPropertyDescriptor(globalThis,'document');
  const acting=Object.getOwnPropertyDescriptor(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  const events=new Map<string,(e:unknown)=>void>();
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    addEventListener:(k:string,f:(e:unknown)=>void)=>events.set(k,f),
    removeEventListener:(k:string)=>events.delete(k),
  }});
  Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{configurable:true,value:true});
  let app:ReactTestRenderer|undefined;
  const chosen:string[]=[];
  try{
    await act(()=>{app=create(createElement(TrackSearch,{tracks,track:tracks[0],onTrack:id=>chosen.push(id)}));});
    const input=()=>app!.root.findByProps({role:'combobox'}).props;
    const key=(key:string,isComposing=false)=>act(()=>{input().onKeyDown({key,nativeEvent:{isComposing},preventDefault(){}});});
    const entries=()=>app!.root.findAllByProps({role:'option'});
    const selectYear=(year:string)=>act(()=>{app!.root.findByProps({role:'group'}).findAllByType('button').find(b=>b.props.children===year)!.props.onClick();});
    await act(()=>input().onFocus());
    assert.equal(entries().length,37);
    const outlines=app!.root.findAllByProps({className:'circuit-outline'});
    assert.equal(outlines.length,37);
    assert.ok(outlines.every(icon=>icon.props['aria-hidden']==='true'));
    assert.deepEqual(outlines.map(icon=>icon.findByType('use').props.href.split('#')[1]),tracks.map(t=>t.id));
    await selectYear('2026');
    assert.equal(entries().length,23);
    assert.match(entries()[0].props.id,/albert-park-gp$/);
    await key('ArrowUp');
    assert.match(input()['aria-activedescendant'],/yas-marina-gp$/);
    await key('Enter',true);
    assert.equal(chosen.length,0);
    await key('Enter');
    assert.deepEqual(chosen,['yas-marina-gp']);
    assert.equal(input()['aria-expanded'],false);
    await key('I');
    await act(()=>input().onChange({target:{value:'铃鹿'}}));
    assert.equal(entries().length,1);
    assert.match(entries()[0].props.id,/suzuka-gp$/);
    await act(()=>input().onChange({target:{value:'Imola'}}));
    assert.equal(entries().length,1);
    await act(()=>entries()[0].props.onClick());
    assert.equal(chosen.at(-1),'imola-gp');
    await key('ArrowDown');
    const chip=app!.root.findByProps({role:'group'}).findAllByType('button').find(b=>b.props.children==='2027')!;
    let keptFocus=false;
    await act(()=>chip.props.onPointerDown({pointerType:'touch',preventDefault(){keptFocus=true;}}));
    assert.equal(keptFocus,true);
    await selectYear('2027');
    assert.equal(entries().length,24);
    assert.match(entries()[8].props.id,/portimao-gp$/);
    const previous=input()['aria-activedescendant'];
    await act(()=>entries()[8].props.onPointerMove({pointerType:'touch'}));
    assert.equal(input()['aria-activedescendant'],previous);
    await key('Escape');
    await act(()=>input().onClick());
    assert.equal(entries().length,37);
    await act(()=>events.get('pointerdown')!({target:null}));
    assert.equal(input()['aria-expanded'],false);
  }finally{
    await act(()=>app?.unmount());
    for(const [name,descriptor] of [['document',installed],['IS_REACT_ACT_ENVIRONMENT',acting]] as const){
      if(descriptor)Object.defineProperty(globalThis,name,descriptor);
      else Reflect.deleteProperty(globalThis,name);
    }
  }
  assert.equal(events.size,0);
});

test('each qualifying shortcut selects the named driver at this turn, including Madrid and historical guides',async()=>{
  const acting=Object.getOwnPropertyDescriptor(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{configurable:true,value:true});
  const choices:CornerStudy[]=[];
  const onInspect=(study:CornerStudy)=>choices.push(study);
  let app:ReactTestRenderer|undefined;
  async function render(trackId:string,vehicleId='aeroFormula',direction:TravelDirection='forward',turn='T9'){
    const node=createElement(TurnReference,{lap:{trackId,vehicleId,direction},turn,onInspect});
    await act(()=>{if(app)app.update(node);else app=create(node);});
    return app!.root.findAllByType('button');
  }
  try{
    assert.equal(Object.keys(turnReferences).length,29);
    for(const track of tracks){
      const id=track.id as keyof typeof turnReferences;
      const ref=turnReferences[id];
      const turn=(track.corners.find(c=>c.id==='T9')??track.corners[0]).id;
      const buttons=await render(id,'aeroFormula','forward',turn);
      if(!ref){
        assert.equal(buttons.length,0,id);
        continue;
      }
      const {year,driver}=ref;
      assert.equal(buttons.length,1,id);
      const rows=app!.root.findByProps({className:'turn-samples'}).findByType('tbody').findAllByType('tr');
      assert.equal(rows.length,3,id);
      const readings=(ref.turns as Record<string,(number|null)[][]>)[turn];
      rows.forEach((row,j)=>{
        const [speed,gear,gas,brake]=readings[j];
        assert.deepEqual(row.findAllByType('td').slice(1).map(c=>c.children.join('')),
          [String(speed),String(gear),gas+'%',brake+'%'],id);
      });
      assert.equal(buttons[0].props['aria-label'],`Inspect ${driver} ${year} qualifying telemetry at ${turn}`);
      await act(()=>{buttons[0].props.onClick();});
      assert.deepEqual(choices.at(-1),{turn,year});
      const guide=driverChoices({trackId:id,vehicleId:'aeroFormula',direction:'forward'},year===2026).find(d=>d.year===year);
      assert.equal(guide?.driver,driver,id);
      assert.equal(guide?.role,'guide',id);
      assert.ok(studyData.onboards[id].some(d=>d.driver===driver&&d.year===year&&d.role==='guide'),id);
      const key=(id+(year===2026?'-2026':'')) as keyof typeof studyData.curves;
      const samples=studyData.curves[key].speed[1].length;
      assert.ok(samples>100);
      for(const channel of ['speed','throttle','braking','gear'] as const)
        assert.equal(guide?.[channel].length,samples,id+' '+channel);
    }
    assert.equal(choices.length,29);
    assert.equal(turnReferences['madrid-gp'].year,2026);
    assert.equal((await render('albert-park-gp','aeroFormula','reverse')).length,0);
    assert.equal((await render('albert-park-gp','touringRWD')).length,0);
    assert.equal((await render('albert-park-gp','aeroFormula','forward','')).length,0);
  }finally{
    await act(()=>app?.unmount());
    if(acting)Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',acting);
    else Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});

test('the three turn readings use the chart stations and never invent a lane outside an onboard window',()=>{
  let count=0,unobserved=0,hasBrake=0;
  for(const track of tracks){
    const id=track.id as keyof typeof turnReferences;
    const reference=turnReferences[id];
    if(!reference)continue;
    const {driver,year,turns}=reference;
    const rows:Record<string,(number|null)[][]>=turns;
    const film=studyData.onboards[id].find(f=>f.driver===driver&&f.year===year)!;
    const lap=driverChoices({trackId:id,vehicleId:'aeroFormula',direction:'forward'},year===2026).find(d=>d.year===year)!;
    const n=lap.speed.length;
    assert.deepEqual(Object.keys(rows),track.corners.map(c=>c.id));
    for(const corner of track.corners){
      const stations=[corner.startU,corner.apexU,corner.endU];
      assert.equal(rows[corner.id].length,3);
      for(const [i,u] of stations.entries()){
        const row=rows[corner.id][i];
        const j=Math.round(u*n)%n;
        const label=id+' '+corner.id+' '+i;
        assert.deepEqual(row.slice(0,4),[lap.speed[j],lap.gear[j],lap.throttle[j],lap.braking[j]],label);
        const dist=j*track.lengthM/n;
        const nearest=film.points.map(([s,side])=>{
          const d=Math.abs(s-dist);
          return {gap:Math.min(d,track.lengthM-d),side};
        }).sort((a,b)=>a.gap-b.gap)[0];
        assert.equal(row[4],nearest.gap>18?null:nearest.side,label);
        if(row[4]===null)unobserved++;
        if(row[3])hasBrake++;
        count++;
      }
    }
  }
  assert.equal(count,3*494);
  assert.ok(unobserved>0&&hasBrake>0);
});
