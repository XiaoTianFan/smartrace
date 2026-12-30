// Exercise the mounted view, real Three.js asset loader and WebGL shaders with a
// native drawing surface. Deliberately supply only the host interfaces in use.
import {gl,host,reads,signature,flush} from './host.mts';
import {resolveObjectURL} from 'node:buffer';
import {loadImage} from '@napi-rs/canvas';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {DriveViewport} from '../../src/components/DriveViewport.tsx';
import {tracks} from '../../src/data/index.ts';
import {vehicleProfiles,sampleLapAtProgress} from '../../src/model/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {getStockLap} from '../../src/lib/replayLaps.ts';
import {hasDeployment,wingStatus} from '../../src/lib/wingStatus.ts';
import {lineSamples} from '../../src/model/lineSeries.ts';

test('mounted driving view loads, seeks, changes camera, repaints and replaces the car and circuit',async()=>{
  let component:ReactTestRenderer|undefined;
  const view=()=>component!.root.findByProps({className:'drive-viewport'});
  async function draw(id:string,car:string,station:number|'full-lock',cameraMode:'driver'|'onboard'|'chase'|'orbit',playing=false,transportHeight=0){
    const track=tracks.find(t=>t.id===id)!,vehicle=vehicleProfiles.find(v=>v.id===car)!;
    const record=optimizationRecordFor(track,vehicle,'forward')!;
    if(!laps.has(record))laps.set(record,await getStockLap(track,vehicle,record));
    const lap=laps.get(record);assert.ok(lap);
    let fraction=typeof station==='number'?station/track.lengthM:0;
    if(station==='full-lock'){
      const samples=lineSamples(lap);
      let max=0;
      for(let i=0;i<samples.length;i++){
        const turn=Math.abs(samples[i].steeringWheelDeg);
        if(turn>max){max=turn;fraction=i/samples.length}
      }
      assert.ok(max>45);
    }
    const frame=sampleLapAtProgress(lap,fraction);
    const element=createElement(DriveViewport,{track,vehicle,lap,frame,cameraMode,playing,transportHeight,
      baseline:lap,baselineFrame:frame,showBaseline:true,onBaselineVisibility(){}});
    await act(async()=>{
      if(component)component.update(element);
      else component=create(element,{createNodeMock:()=>host});
    });
    for(let i=0;i<60&&view().props['data-render-status']==='loading';i++)
      await act(async()=>{await new Promise(resolve=>setImmediate(resolve))});
    await flush();
    assert.equal(view().props['data-renderer'],process.env.SOFTWARE==='1'?'canvas':'webgl');
    assert.equal(view().props['data-render-status'],'ready');
    assert.equal(view().props['data-camera'],cameraMode);
    assert.equal(view().props['data-progress'],frame.progress.toFixed(6));
    const meters=component!.root.findAllByProps({role:'meter'});
    const expected:Record<string,number>={Brake:Math.round(frame.brakePct),Throttle:Math.round(frame.throttlePct)};
    if(hasDeployment(lap,vehicle)){
      const open=wingStatus(lap,vehicle,frame.trackSM,track.lengthM);
      expected['Rear wing deployment']=Math.round(open*100);
      assert.equal(view().findByProps({className:'drive-wing'}).props['data-open'],open>.5);
    }
    assert.equal(meters.length,Object.keys(expected).length);
    assert.deepEqual(Object.fromEntries(meters.map(m=>[m.props['aria-label'],m.props['aria-valuenow']])),expected);
    const reading=(className:string)=>view().findByProps({className}).children;
    assert.equal(reading('map-speed')[0],frame.speedKph.toFixed(0));
    const steer=frame.steeringWheelDeg;
    const arrow=Math.abs(steer)<.5?'·':steer>0?'L':'R';
    assert.equal(reading('steering-reading').join(''),arrow+' '+Math.abs(steer).toFixed(0)+'°');
    if(station==='full-lock')console.log('Steering angle',car,steer.toFixed(1));
    const pixelHash=signature();
    if(process.env.SOFTWARE==='1'&&process.env.SAVE_FRAMES){
      const {display}=await import('./host.mts');
      const {writeFileSync,mkdirSync}=await import('node:fs');
      mkdirSync('qa',{recursive:true});
      writeFileSync('qa/mounted-'+id+'-'+car+'-'+station+'-'+cameraMode+'.png',display!.toBuffer('image/png'));
    }
    console.log(id,car,station,cameraMode,pixelHash,transportHeight);
    return pixelHash;
  }
  const laps=new Map();
  try{
    const a=await draw('cota-gp','aeroFormula',680,'driver');
    const wing=()=>view().findByProps({'aria-label':'Rear wing deployment'}).props['aria-valuenow'];
    assert.equal(wing(),0);
    await draw('cota-gp','aeroFormula',3400,'driver');
    assert.equal(wing(),100);
    assert.notEqual(await draw('cota-gp','aeroFormula',680,'driver',false,69),a);
    assert.equal(await draw('cota-gp','aeroFormula',680,'driver'),a);
    await draw('cota-gp','aeroFormula','full-lock','driver');
    const b=await draw('cota-gp','aeroFormula',817,'driver',true);
    const onboard=await draw('cota-gp','aeroFormula',817,'onboard',true);
    const control=async(children:string)=>act(async()=>{component!.root.findByProps({children}).props.onClick()});
    const button=async(label:string)=>act(async()=>{component!.root.find(node=>node.type==='button'&&node.props['aria-label']===label).props.onClick()});
    await button('View and livery');
    await control('Track focus');await flush();
    assert.notEqual(signature(),onboard);
    await control('Wide');await flush();
    assert.equal(signature(),onboard);
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,2);
    await button('View and livery');
    const c=await draw('cota-gp','aeroFormula',817,'chase');
    const d=await draw('cota-gp','aeroFormula',817,'orbit');
    assert.equal(new Set([a,b,c,d,onboard]).size,5);
    await act(async()=>{host.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowLeft'}))});
    await flush();assert.notEqual(signature(),d);
    const cuts=new Set([d]);
    const selector=()=>component!.root.findByProps({'aria-label':'Inspection angle'});
    assert.equal(selector().props.value,'custom');
    for (const value of ['side','rear','top','front']){
      await act(async()=>selector().props.onChange({currentTarget:{value}}));
      await flush();
      assert.equal(selector().props.value,value);
      cuts.add(signature());
    }
    assert.equal(cuts.size,5);
    await button('Reset orbit camera');await flush();assert.equal(signature(),d);
    assert.equal(selector().props.value,'quarter');
    await button('View and livery');await button('Palette 4');
    await act(async()=>{component!.root.findByProps({children:'Twin stripes'}).props.onClick()});
    await flush();assert.notEqual(signature(),d);
    const glossy=signature();
    const surface=async(label:string)=>{
      await act(async()=>component!.root.findByProps({children:label}).props.onClick());
      await flush();
      return signature();
    };
    const satin=await surface('Satin'),used=await surface('Race-worn');
    assert.equal(new Set([glossy,satin,used]).size,3);
    assert.equal(await surface('Gloss'),glossy);
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,2);
    await button('View and livery');
    if(process.env.CHECK_PHOTO){
      const action=async(label:string)=>act(async()=>component!.root.findByProps({children:label}).props.onClick());
      await button('Photo mode');
      await flush();
      const clean=signature();
      assert.equal(component!.root.findAllByProps({role:'meter'}).length,0);
      await act(async()=>component!.root.findByProps({'aria-label':'Aperture'}).props.onChange({currentTarget:{value:'11'}}));
      await act(async()=>component!.root.findByProps({'aria-label':'Focus on'}).props.onChange({currentTarget:{value:'Nose'}}));
      await action('Capture');
      await action('Cancel');
      await flush();
      assert.equal(signature(),clean);
      await action('Capture');
      for(let frame=0;frame<16;frame++)await flush();
      const save=()=>component!.root.findAllByProps({children:'Save PNG'});
      for(let i=0;!save().length&&i<200;i++){
        await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30))});
      }
      assert.equal(save().length,1);
      const link=save()[0].props;
      assert.match(link.download,/cota-gp-aeroFormula-forward-817m\.png/);
      const blob=resolveObjectURL(link.href);
      assert.ok(blob);assert.equal(blob.type,'image/png');
      const image=await loadImage(Buffer.from(await blob.arrayBuffer()));
      const size=image.width*image.height;
      assert.ok(Math.max(image.width,image.height)<=1920&&size>800000&&size<=2080000);
      console.log('PNG',image.width,image.height,blob.size);
      assert.equal(signature(),clean);
      await button('Exit photo mode');
      await flush();
      assert.equal(signature(),glossy);
      assert.equal(component!.root.findAllByProps({role:'meter'}).length,2);
      assert.equal(resolveObjectURL(link.href),undefined);
      assert.equal(reads.filter(path=>path.endsWith('.glb')).length,2);
    }
    await draw('cota-gp','touringRWD',681,'driver');
    assert.equal(view().findAllByProps({'aria-label':'Rear wing deployment'}).length,0);
    await draw('cota-gp','touringRWD','full-lock','driver');
    await draw('cota-gp','touringRWD',681,'onboard');
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,3);
    await draw('yas-marina-gp','touringRWD',4415,'driver');
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,4);
    await draw('yas-marina-gp','momentumFWD',4415,'orbit');
    assert.equal(view().findAllByProps({'aria-label':'Rear wing deployment'}).length,0);
    await draw('yas-marina-gp','momentumFWD','full-lock','driver');
    await draw('yas-marina-gp','momentumFWD',4415,'onboard');
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,5);
  }finally{
    if(component)await act(async()=>component!.unmount());
    gl.destroy();
  }
});
