import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement,useState} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {DriveOptions, loadViewSettings} from '../src/components/DriveOptions';
import {ReplayControls} from '../src/components/ReplayControls';
import {readViewPreference} from '../src/components/ViewModeControls';
import {stockPaint} from '../src/three/vehicleAsset';
import {SoundControls} from '../src/components/SoundControls';
import {audioKey,readMix,saveMix,defaultMix} from '../src/audio/mix';
import {rememberInspection,startingInspection,setInspectionPitch} from '../src/three/inspection';
import type {DrivingCamera} from '../src/components/ViewModeControls';
import {mapPose,mapChanges} from '../src/lib/cameraSettings';
import {photoPreferences} from '../src/components/PhotoPanel';
import {replayClock} from '../src/lib/replayClock';

test('timestamps from before Play never rewind the lap or count pre-play time twice',()=>{
  const sample=replayClock(110586);
  assert.deepEqual([110047,110112,110586,110590,110592,110592,110591,110594].map(sample),
    [0,0,0,.004,.002,0,0,.002]);
});

test('playback limits a stalled frame and a new speed starts with a fresh clock',()=>{
  const sample=replayClock(452);
  assert.equal(sample(452.5),.0005);
  assert.equal(sample(8000),.1);
  assert.equal(sample(8016),.016);
  const faster=replayClock(8020);
  assert.equal(faster(8019)*4,0);
  assert.equal(faster(8028)*4,.032);
});

function mockDocument(){
  const states=new Set<string>();
  const doc=Object.assign(new EventTarget(),{
    fullscreenElement:null as unknown,
    body:{style:{overflow:''}},
    async exitFullscreen(){this.fullscreenElement=null;doc.dispatchEvent(new Event('fullscreenchange'))}
  });
  const scene={
    classList:{add:(c:string)=>states.add(c),remove:(c:string)=>states.delete(c)},
    async requestFullscreen(){doc.fullscreenElement=scene;doc.dispatchEvent(new Event('fullscreenchange'))}
  };
  const node={closest:()=>scene,focus(){},contains:()=>false};
  const values=new Map<string,string>();
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true,document:doc,window:{location:{search:''}}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>values.set(key,value),
  }});
  return {doc,scene,states,node};
}

test('fullscreen transport and expanded fallback support seeking, restart, speed, exit and Escape',async()=>{
  const {doc,scene,states,node}=mockDocument();
  let app!:ReactTestRenderer;
  let playing=false,rate=1,time=15;
  await act(async()=>{app=create(createElement(ReplayControls,{playing,rate,time,duration:90,
    onPlay:()=>{playing=!playing},onScrub:v=>{time=v},onRestart:()=>{time=0},onRate:v=>{rate=v}}),
    {createNodeMock:()=>node})});
  const click=async(name:string)=>act(async()=>{await app.root.findByProps({'aria-label':name}).props.onClick()});
  await click('Fullscreen');
  assert.equal(doc.fullscreenElement,scene);
  await click('Play lap');assert.equal(playing,true);
  app.root.findByType('input').props.onChange({target:{value:56.37}});assert.equal(time,56.37);
  app.root.findByType('select').props.onChange({target:{value:'0.5'}});assert.equal(rate,.5);
  await click('Restart lap');assert.equal(time,0);
  await click('Exit fullscreen');assert.equal(doc.fullscreenElement,null);
  scene.requestFullscreen=()=>Promise.reject(new Error('unsupported'));
  await click('Fullscreen');assert.ok(states.has('expanded-drive'));
  await act(async()=>{doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}))});
  assert.ok(!states.size);assert.equal(doc.body.style.overflow,'');
  await act(async()=>app.unmount());
});

test('the focused 3D scene handles shortcuts and temporarily hides idle transport during playback',async t=>{
  const {doc,scene,node}=mockDocument();
  t.mock.timers.enable({apis:['setTimeout']});
  let app!:ReactTestRenderer;
  const events:boolean[]=[];
  const heights:number[]=[];
  let plays=0;
  const props={playing:true,time:40,duration:98,rate:1,onPlay(){plays++},onRestart(){},onRate(){},
    onScrub(){},onFullscreen(value:boolean,height:number){events.push(value);heights.push(height)}};
  const bar={getBoundingClientRect(){return {height:69}}};
  await act(async()=>{app=create(createElement(ReplayControls,props),{
    createNodeMock:el=>(el.props as {className?:string}).className==='drive-transport'?bar:node,
  })});
  let inField=false;
  Object.assign(doc,{closest(selector:string){
    if(selector==='.scene-viewport')return scene;
    if(selector==='.drive-canvas-host')return node;
    return inField?node:null;
  }});
  const key=async(key:string)=>act(async()=>{doc.dispatchEvent(Object.assign(new Event('keydown'),{key}))});
  await key('f');
  assert.deepEqual(events,[true]);
  const idle=()=>app.root.findByProps({className:'drive-transport'}).props['data-idle'];
  assert.equal(idle(),false);
  await act(async()=>{t.mock.timers.tick(2650)});
  assert.equal(idle(),true);
  await act(async()=>{doc.dispatchEvent(new Event('pointerdown'))});
  assert.equal(idle(),false);
  await key(' ');assert.equal(plays,1);
  inField=true;
  await key(' ');await key('f');
  assert.equal(plays,1);
  assert.equal(doc.fullscreenElement,scene);
  inField=false;
  await act(async()=>{doc.dispatchEvent(new Event('dblclick'))});
  assert.equal(doc.fullscreenElement,null);
  assert.deepEqual(events,[true,false]);
  await key('f');
  await act(async()=>{app.update(createElement(ReplayControls,{...props,playing:false}))});
  await act(async()=>{t.mock.timers.tick(3100)});
  assert.equal(idle(),false);
  await act(async()=>app.unmount());
  assert.equal(doc.fullscreenElement,null);
  assert.deepEqual(events,[true,false,true,false]);
  assert.deepEqual(heights,[69,0,69,0]);
});

test('camera preference links and paint changes are retained independently per car',async()=>{
  const {doc,node}=mockDocument();
  window.location.search='?view=driver';
  assert.deepEqual(readViewPreference(),{view:'drive',camera:'driver'});
  window.location.search='?view=orbit';
  assert.deepEqual(readViewPreference(),{view:'drive',camera:'orbit'});
  window.location.search='?view=chase';
  assert.equal(readViewPreference().camera,'chase');
  window.location.search='?view=onboard';
  assert.deepEqual(readViewPreference(),{view:'drive',camera:'onboard'});
  window.location.search='';
  localStorage.setItem('smartrace.view.v1','{"view":"drive","camera":"onboard"}');
  assert.deepEqual(readViewPreference(),{view:'drive',camera:'onboard'});
  window.location.search='?view=map';
  assert.deepEqual(readViewPreference(),{view:'map',camera:'onboard'});
  window.location.search='?view=chase';
  assert.deepEqual(readViewPreference(),{view:'drive',camera:'chase'});
  window.location.search='';
  localStorage.setItem('smartrace.cockpit.v2','{"paint":{"aeroFormula":["stray","#101010","#fff"]},"fov":250}');
  assert.deepEqual(loadViewSettings().paint,{});
  assert.equal(loadViewSettings().fov,59);
  let app!:ReactTestRenderer;
  function Panel({model}:{model:string}){
    const [settings,change]=useState(loadViewSettings);
    return createElement(DriveOptions,{model,change,settings,mode:'driver',orbitPitch:-12,onOrbitPitch:()=>{}});
  }
  await act(async()=>{app=create(createElement(Panel,{model:'aeroFormula'}),{createNodeMock:()=>node})});
  const click=async(name:string)=>act(async()=>{app.root.findByProps({'aria-label':name}).props.onClick()});
  await click('View and livery');await click('Palette 4');
  const graphics=app.root.findByProps({'aria-label':'Graphics'});
  assert.equal(graphics.props.value,'auto');
  for(const value of ['cpu','webgl','auto']){
    await act(async()=>graphics.props.onChange({target:{value}}));
    assert.equal(loadViewSettings().graphics,value);
    const option=graphics.findAllByType('option')[0].children.join('');
    assert.equal(option,value==='auto'?'Auto · WebGL':'Auto');
  }
  const pattern=async(label:string)=>act(async()=>{
    app.root.findByProps({'aria-label':'Paint pattern'}).findByProps({children:label}).props.onClick();
  });
  await pattern('Twin stripes');
  const finish=async(label:string)=>act(async()=>{
    app.root.findByProps({'aria-label':'Paint finish'}).findByProps({children:label}).props.onClick();
  });
  await finish('Satin');
  await act(async()=>{app.root.findByProps({children:'Reset camera'}).props.onClick()});
  assert.equal(loadViewSettings().finishes.aeroFormula,'Satin');
  assert.equal(loadViewSettings().patterns.aeroFormula,'Twin stripes');
  assert.equal(loadViewSettings().paint.aeroFormula[0],'#c1c7ca');
  await act(async()=>{app.root.findAllByProps({type:'color'})[1].props.onChange({target:{value:'#f9714d'}})});
  assert.equal(loadViewSettings().paint.aeroFormula[1],'#f9714d');
  await act(async()=>{app.root.findByProps({'aria-label':'Lens'}).props.onChange({target:{value:'66'}})});
  assert.equal(loadViewSettings().fov,66);
  const lens=app.root.findByProps({'aria-label':'Lens'});
  assert.equal(lens.props.min,'42');
  assert.equal(lens.props.max,'73');
  await act(async()=>{lens.props.onChange({target:{value:'42'}})});
  assert.equal(loadViewSettings().fov,42);
  assert.equal(app.root.findAllByProps({type:'checkbox'}).length,4);
  await act(async()=>{app.root.findByProps({'aria-label':'Halo'}).props.onChange({target:{checked:false}})});
  assert.equal(loadViewSettings().halo,false);
  await act(async()=>app.update(createElement(Panel,{model:'touringRWD'})));
  assert.equal(app.root.findAllByProps({type:'checkbox'}).length,3);
  assert.equal(app.root.findAllByProps({type:'color'})[0].props.value,stockPaint.touringRWD[0]);
  await click('Palette 3');
  await pattern('Two-tone');
  await finish('Race-worn');
  assert.equal(loadViewSettings().finishes.touringRWD,'Race-worn');
  assert.equal(loadViewSettings().patterns.touringRWD,'Two-tone');
  await act(async()=>{app.root.findByProps({children:'Factory colors'}).props.onClick()});
  assert.equal(loadViewSettings().finishes.touringRWD,'Gloss');
  assert.equal(loadViewSettings().finishes.aeroFormula,'Satin');
  assert.equal(loadViewSettings().patterns.touringRWD,'Sweep');
  assert.deepEqual(loadViewSettings().paint.touringRWD,stockPaint.touringRWD);
  assert.equal(loadViewSettings().patterns.aeroFormula,'Twin stripes');
  assert.equal(loadViewSettings().paint.aeroFormula[1],'#f9714d');
  await act(async()=>{doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}))});
  assert.equal(app.root.findAllByProps({type:'color'}).length,0);
  await act(async()=>app.unmount());
});

test('a driver lens link overrides the stored field of view only for a valid driver link',()=>{
  mockDocument();
  localStorage.setItem('smartrace.cockpit.v2','{"fov":64}');
  const old=Object.getOwnPropertyDescriptor(globalThis,'location');
  const address={search:'?view=driver&track=cota-gp&car=aeroFormula&at=680&lens=42',hash:''};
  try{
    Object.defineProperty(globalThis,'location',{value:address,configurable:true});
    assert.equal(loadViewSettings().fov,42);
    address.hash='#study';
    assert.equal(loadViewSettings().fov,64);
    address.hash='';
    for(const query of ['driver&lens=41','driver&lens=74','driver&lens=42.5','driver&lens=oops',
      'driver','orbit&lens=42','onboard&lens=42']){
      address.search='?view='+query;
      assert.equal(loadViewSettings().fov,64,query);
    }
  }finally{
    if(old)Object.defineProperty(globalThis,'location',old);
    else Reflect.deleteProperty(globalThis,'location');
  }
});

test('the mixer stores each fader, mute, keyboard shortcuts and reset in device preferences',async()=>{
  const {doc,node}=mockDocument();
  localStorage.setItem(audioKey,'{"master":234,"motor":68,"opponent":"high","muted":2}');
  assert.deepEqual(readMix(),{...defaultMix,motor:68});
  function Mixer(){
    const [mix,set]=useState(readMix);
    return createElement(SoundControls,{status:'idle',mix,change:v=>{set(v);saveMix(v)}});
  }
  let app!:ReactTestRenderer;
  await act(async()=>{app=create(createElement(Mixer),{createNodeMock:()=>node})});
  const find=(s:string)=>app.root.findByProps({'aria-label':s});
  const click=(label:string)=>act(async()=>{find(label).props.onClick()});
  await click('Sound mixer');
  assert.equal(find('Sound mixer').props['aria-expanded'],true);
  for(const [name,value] of [['Master',42],['Engine',72],['Tyres & brakes',90],['Wind & crowd',30],['Baseline car',0]]){
    await act(async()=>find(String(name)).props.onChange({currentTarget:{value:String(value)}}));
  }
  assert.deepEqual(readMix(),{master:42,motor:72,contact:90,air:30,opponent:0,muted:false});
  await act(async()=>{doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'m'}))});
  assert.equal(readMix().muted,true);
  await act(async()=>{doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'m',metaKey:true}))});
  assert.equal(readMix().muted,true);
  await click('Enable sound');
  assert.equal(readMix().muted,false);
  await act(async()=>{app.root.findByProps({children:'Reset mix'}).props.onClick()});
  assert.deepEqual(readMix(),defaultMix);
  await act(async()=>{doc.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}))});
  assert.equal(find('Sound mixer').props['aria-expanded'],false);
  await act(async()=>app.unmount());
});

test('each pitch, orbit pose, framing, motion and the Formula halo survive changing modes and reloads',async()=>{
  const {node}=mockDocument();
  localStorage.setItem('smartrace.cockpit.v2','{"pillar":false,"pitch":{"driver":123,"onboard":"0","chase":-9}}');
  assert.equal(loadViewSettings().halo,false);
  assert.deepEqual(loadViewSettings().pitch,{driver:0,onboard:0,chase:-9});
  const orbit=startingInspection();
  orbit.azimuth=-1.55;orbit.zoom=1.92;
  function Panel({mode,model='aeroFormula'}:{mode:DrivingCamera;model?:string}){
    const [settings,change]=useState(()=>loadViewSettings());
    return createElement(DriveOptions,{model,mode,settings,change,
      orbitPitch:Math.round(-orbit.elevation*180/Math.PI),
      onOrbitPitch:p=>{setInspectionPitch(orbit,p??-12);rememberInspection(orbit)}});
  }
  let app!:ReactTestRenderer;
  await act(async()=>{app=create(createElement(Panel,{mode:'driver'}),{createNodeMock:()=>node})});
  const find=(s:string)=>app.root.findByProps({'aria-label':s});
  await act(async()=>{find('View and livery').props.onClick()});
  for(const [mode,value] of [['driver',-7],['onboard',8],['chase',15],['orbit',-44]] as const){
    await act(async()=>{app.update(createElement(Panel,{mode}))});
    assert.equal(app.root.findAllByProps({'aria-label':'Halo'}).length,+(mode==='driver'||mode==='onboard'));
    if(mode==='driver'){
      await act(async()=>find('Camera motion').props.onChange({target:{checked:false}}));
      await act(async()=>find('Halo').props.onChange({target:{checked:true}}));
    }
    if(mode==='onboard'){
      assert.equal(find('Halo').props.checked,true);
      await act(async()=>find('Halo').props.onChange({target:{checked:false}}));
      await act(async()=>app.root.findByProps({children:'Track focus'}).props.onClick());
    }
    await act(async()=>find('Pitch').props.onChange({target:{value:String(value)}}));
  }
  await act(async()=>app.unmount());
  const cached=loadViewSettings();
  assert.deepEqual(cached.pitch,{driver:-7,onboard:8,chase:15});
  assert.equal(cached.motion,false);
  assert.equal(cached.halo,false);
  assert.equal(cached.framing.aeroFormula,'track');
  await act(async()=>{app=create(createElement(Panel,{mode:'onboard',model:'touringRWD'}),{createNodeMock:()=>node})});
  await act(async()=>{find('View and livery').props.onClick()});
  assert.equal(app.root.findAllByProps({'aria-label':'Halo'}).length,0);
  await act(async()=>{app.root.findByProps({children:'Reset camera'}).props.onClick()});
  assert.equal(loadViewSettings().halo,false);
  assert.equal(loadViewSettings().framing.aeroFormula,'track');
  assert.deepEqual(loadViewSettings().pitch,{driver:-7,onboard:0,chase:15});
  await act(async()=>app.unmount());
  assert.deepEqual(startingInspection(),orbit);
  assert.ok(Math.abs(orbit.elevation-44*Math.PI/180)<1e-7);
  window.location.search='?view=orbit&angle=front';
  assert.equal(startingInspection().azimuth,Math.PI);
  assert.deepEqual(startingInspection(false),orbit);
  localStorage.setItem('smartrace.orbit.v1','{"elevation":1,"zoom": -2, "azimuth":13}');
  assert.equal(startingInspection(false).zoom,1);
});

test('manual map poses persist per circuit, fit clears the pose, and the photo lens recovers from invalid storage',t=>{
  mockDocument();
  t.mock.timers.enable({apis:['setTimeout']});
  const edit=mapChanges();
  const a={x:34,y:-78,zoom:1.7,rotationRad:-.84},b={...a,x:99};
  edit.set('a',b);edit.set('a',a);
  assert.equal(mapPose('a'),undefined);
  t.mock.timers.tick(190);
  assert.deepEqual(mapPose('a'),a);
  edit.set('b',b);
  edit.set('a',null);
  assert.deepEqual(mapPose('b'),b);
  edit.flush();
  assert.equal(mapPose('a'),undefined);
  edit.set('b',{...b,zoom:100});edit.flush();
  assert.equal(mapPose('b'),undefined);
  localStorage.setItem('smartrace.photo.v1','{"plane":"Nose","aperture":2.8}');
  assert.deepEqual(photoPreferences(),{plane:'Nose',aperture:2.8});
  localStorage.setItem('smartrace.photo.v1','{"plane":"horizon","aperture":-2}');
  assert.deepEqual(photoPreferences(),{plane:'Centre',aperture:5.6});
});
