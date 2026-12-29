/** Mount the studio, not only the WebGL canvas. The host simulates fullscreen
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
    await act(async()=>{
      const app=createElement(I18nProvider,null,createElement(Suspense,{fallback:'starting'},createElement(App)));
      component=create(app,{createNodeMock:el=>(el.props as {className?:string}).className==='drive-transport'
        ?{getBoundingClientRect:()=>({height:48})}:host});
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
    await act(async()=>control('Play lap').props.onClick());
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
    liveQueue.close();
    gl.destroy();
  }
});
