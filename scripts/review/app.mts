/** Mount the replay and all controls. The host simulates fullscreen
 * notifications and scheduling. This test cannot certify browser layout. */
import {gl,host,doc,reads,scene,flush,signature} from './host.mts';
import {act,createElement,Suspense} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import App from '../../src/App.tsx';
import {TelemetryDock} from '../../src/components/TelemetryDock.tsx';
import {TurnInspector} from '../../src/components/TurnInspector.tsx';
import {I18nProvider} from '../../src/i18n/index.tsx';
import {liveQueue} from '../../src/lib/liveReplay.ts';
import {Thread} from '../../tests/worker-client.ts';
import {tracks} from '../../src/data/index.ts';
import {lineSamples} from '../../src/model/lineSeries.ts';

test('study link, seek, transport, edit, baseline comparison and camera survive one mounted session',async()=>{
  const audio=process.env.AUDIO_DIST?(await import('./audioHost.mts')).attachAudio(process.env.AUDIO_DIST):undefined;
  const workers:Thread[]=[];
  Object.assign(globalThis,{Worker:class extends Thread{constructor(){super();workers.push(this)}}});
  window.location.search='?view=driver&track=cota-gp&car=aeroFormula&at=680&lens=42';
  Object.assign(globalThis,{location:window.location});
  let component:ReactTestRenderer|undefined;
  const find=(name:string)=>component!.root.findByProps({className:name});
  const viewport=()=>find('drive-viewport');
  const control=(label:string)=>find('drive-transport').findByProps({'aria-label':label});
  const press=async(label:string)=>act(async()=>{await component!.root.findByProps({'aria-label':label}).props.onClick()});
  const setInput=async(el:{props:any},value:number)=>act(async()=>el.props.onChange({target:{value:String(value)}}));
  try{
    const levels:{style:{transform?:string}}[]=[];
    await act(async()=>{
      const app=createElement(I18nProvider,null,createElement(Suspense,{fallback:'starting'},createElement(App)));
      component=create(app,{createNodeMock:el=>(el.props as {className?:string}).className==='drive-transport'
        ?{getBoundingClientRect:()=>({height:48})}:el.type==='b'&&(el.props as any).ref
          ?levels[levels.length]={style:{}}:host});
    });
    for(let i=0;i<600;i++){
      if(component!.root.findAllByProps({'data-render-status':'ready'}).length)break;
      if(i===100)console.log('Waiting for draw',reads,component!.root.findAllByProps({role:'status'}).map(el=>el.props.children).filter(x=>typeof x==='string'));
      await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20))});
    }
    await flush();
    assert.equal(viewport().props['data-render-status'],'ready');
    const entry=signature(),track=tracks.find(t=>t.id==='cota-gp')!;
    assert.equal(viewport().props['data-renderer'],'webgl');
    assert.equal(viewport().props['data-camera'],'driver');
    assert.equal(viewport().props['data-progress'],(680/track.lengthM).toFixed(6));
    assert.equal(workers.length,0);
    assert.equal(reads.filter(url=>url.endsWith('.slp')).length,1);
    function assertCompactLap(){
      const {baseline,candidate}=component!.root.findByType(TelemetryDock).props;
      for(const lap of new Set([baseline,candidate])){
        const trace=lineSamples(lap);
        assert.equal(trace.length,Math.ceil(track.lengthM));
        assert.ok(!('friction' in trace[0]),'the view expanded an entire lap of axle diagnostics');
      }
    }
    assertCompactLap();
    console.log('Study entry',entry);
    const toggleOptions=async()=>act(async()=>{find('options-toggle').props.onClick()});
    const lens=()=>find('lens-range').findByType('input');
    await toggleOptions();
    assert.equal(lens().props.value,42);
    const graphics=()=>component!.root.findByProps({'aria-label':'Graphics'});
    assert.equal(graphics().props.value,'auto');
    await act(async()=>graphics().props.onChange({target:{value:'webgl'}}));
    assert.equal(graphics().props.value,'webgl');
    await flush();
    assert.equal(viewport().props['data-render-status'],'ready');
    assert.equal(signature(),entry);
    assert.equal(reads.filter(url=>url.endsWith('.glb')).length,2);
    const pitch=()=>find('pitch-range').findByType('input');
    const halo=()=>component!.root.findByProps({'aria-label':'Halo'});
    await setInput(pitch(),-7);await flush();
    const tilted=signature();
    assert.notEqual(tilted,entry);
    await act(async()=>halo().props.onChange({target:{checked:false}}));await flush();
    assert.notEqual(signature(),tilted);
    assert.equal(halo().props.checked,false);
    await act(async()=>halo().props.onChange({target:{checked:true}}));
    await setInput(pitch(),0);await flush();
    assert.equal(signature(),entry);
    await setInput(lens(),59);await flush();
    assert.notEqual(signature(),entry);
    await setInput(lens(),42);await flush();
    assert.equal(lens().props.value,42);
    assert.equal(viewport().props['data-progress'],(680/track.lengthM).toFixed(6));
    await toggleOptions();
    await press('Fullscreen');assert.equal(doc.fullscreenElement,scene);
    await flush();
    assert.notEqual(signature(),entry);
    const at=viewport().props['data-progress'];
    await press('Onboard camera');await flush();
    assert.equal(viewport().props['data-camera'],'onboard');
    assert.equal(doc.fullscreenElement,scene);
    assert.equal(at,viewport().props['data-progress']);
    assert.notEqual(signature(),entry);
    await press('Driver camera, first person');await flush();
    assert.equal(viewport().props['data-camera'],'driver');
    assert.equal(at,viewport().props['data-progress']);
    assert.equal(reads.filter(url=>url.endsWith('.glb')).length,2);
    const dock=()=>component!.root.findByType(TelemetryDock).props.frame;
    const inspector=()=>component!.root.findByType(TurnInspector).props.frame;
    const hidden=dock();
    assert.equal(inspector(),hidden);
    const seek=control('Seek replay');
    await setInput(seek,seek.props.max*.42);await flush();
    const sought=signature();
    assert.notEqual(sought,entry);
    await setInput(control('Playback speed'),2);
    assert.equal(reads.filter(s=>s.endsWith('.srb')).length,0);
    if(audio)assert.equal(audio.context,undefined);
    await act(async()=>control('Play lap').props.onClick());
    if(audio){
      // The host holds animation callbacks until flush(). While the real
      // audio thread is running, advance the driver as well. Freezing the
      // controls would legitimately trigger the stale-input fade.
      const waitForAudio=async(label:string,ready:()=>boolean)=>{
        const until=performance.now()+5000;
        let last=performance.now();
        while(!ready()){
          const now=performance.now();
          assert.ok(now<until,`Timed out waiting for ${label} (state ${audio.context?.state})`);
          if(now-last>=200){await flush();last=performance.now()}
          await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20))});
        }
      };
      // Assert the same audio window that satisfied the wait. Diagnostics
      // and React tree inspection can outlast the 171 ms analyser buffer.
      let peak=0;
      const audible=()=>{peak=audio.level();return peak>.005};
      await waitForAudio('playback',audible);
      console.log('Audio',audio.context?.state,find('sound-controls').props['data-sound'],audio.modules,audio.nodes,peak);
      assert.equal(audio.context?.state,'running');
      assert.equal(find('sound-controls').props['data-sound'],'active');
      assert.equal(audio.modules,1);assert.equal(audio.nodes,1);
      assert.equal(reads.filter(s=>s.endsWith('.srb')).length,1);
      assert.equal(reads.filter(s=>s.endsWith('.srf')).length,1);
      assert.ok(peak>.005);
      await press('Sound mixer');
      await waitForAudio('stereo output meters',()=>levels.length>=2&&
        levels.slice(-2).every(m=>m.style.transform&&m.style.transform!=='scaleX(0)'));
      assert.ok(levels.length>=2);
      for(const channel of levels.slice(-2))assert.ok(Number(channel.style.transform?.slice(7,-1))>0);
      console.log('Output meter',...levels.slice(-2).map(m=>m.style.transform));
      await press('Sound mixer');
      assert.ok(levels.slice(-2).every(m=>!m.style.transform));
      await press('Mute replay');
      await waitForAudio('suspend after mute',()=>audio.context?.state==='suspended');
      assert.equal(audio.context?.state,'suspended');
      assert.equal(find('sound-controls').props['data-sound'],'idle');
      // Require a fresh analyser window, not samples buffered before mute.
      const resumeAt=audio.context.currentTime+8192/audio.context.sampleRate;
      await press('Enable sound');
      await waitForAudio('fresh samples after unmute',()=>audio.context?.state==='running'&&
        audio.context.currentTime>=resumeAt&&audible());
      assert.equal(find('sound-controls').props['data-sound'],'active');
      assert.equal(audio.context?.state,'running');
      assert.equal(audio.modules,1);assert.equal(audio.nodes,1);
      assert.ok(peak>.005);
    }
    await flush();
    const playing=signature();assert.notEqual(playing,sought);
    await act(async()=>control('Pause playback').props.onClick());
    const progress=viewport().props['data-progress'];
    assert.equal(dock(),hidden);assert.equal(inspector(),hidden);
    await press('Exit fullscreen');
    assert.equal(doc.fullscreenElement,null);
    assert.equal(viewport().props['data-progress'],progress);
    assert.notEqual(dock(),hidden);
    assert.equal(dock().progress.toFixed(6),progress);
    assert.equal(inspector(),dock());
    assert.equal(component!.root.findAllByProps({className:'drive-transport'}).length,0);
    console.log('Transport',sought,playing,progress);
    // The inspector controls and SVG grid stay mounted. Their cursor,
    // grip use and path markers must still change within the same turn.
    const showGrip=()=>act(async()=>find('inspector-mode-toggle').props.onClick());
    const friction=()=>component!.root.findByProps({'data-scope':'total'});
    await showGrip();
    assert.equal(friction().props['data-progress'],progress);
    const chartX=find('trace-cursor').props.x1;
    const original=+progress;
    await act(async()=>component!.root.findByType(TelemetryDock).props.onSeek(original+.0003));
    assert.equal(friction().props['data-progress'],dock().progress.toFixed(6));
    assert.notEqual(friction().props['data-progress'],progress);
    assert.notEqual(find('trace-cursor').props.x1,chartX);
    await act(async()=>component!.root.findByType(TelemetryDock).props.onSeek(original));
    await showGrip();
    assertCompactLap();
    const slider=()=>find('parameter-controls').findAllByType('input')[0];
    const next=Math.abs(slider().props.value-.12)<.01?-.14:.12;
    await setInput(slider(),next);
    assert.equal(slider().props.value,next);
    assert.ok(find('scene-viewport').props['aria-busy'] || workers.length>0);
    await act(async()=>{
      await new Promise(resolve=>setTimeout(resolve,120));
      await liveQueue.idle();
    });
    await flush();
    assert.equal(workers.length,1);
    assert.ok(workers[0].replies[0]>10000);
    assert.equal(find('scene-viewport').props['aria-busy'],false);
    assert.equal(component!.root.findAllByProps({className:'trace-baseline'}).length,4);
    assert.equal(reads.filter(url=>url.endsWith('.glb')).length,2);
    console.log('Edited lap in bytes',workers[0].replies[0],signature());
    assertCompactLap();
    await press('Fullscreen');
    await act(async()=>control('Restart lap').props.onClick());
    await flush();
    assert.equal(viewport().props['data-progress'],'0.000000');
    await press('Exit fullscreen');
  }finally{
    if(component)await act(async()=>component!.unmount());
    audio?.close();
    liveQueue.close();
    gl.destroy();
  }
});
