import {inspectionView} from '../../src/three/inspection.ts';
import {photograph} from '../../src/three/photograph';
import {focalLength,type Aperture} from '../../src/three/lens';
import {finishes} from '../../src/three/surfaceFinish';
import {createGhost} from '../../src/three/ghost';
import {visibilityComparison} from './visibility.mts';
import {measureDraws} from './draws.mts';
import {regripFor} from '../../src/three/driverHands';
import { circuitVisibility } from '../../src/three/visibility';
import { driveCamera, frameViewport } from '../../src/three/camera';
import * as T from 'three';
import fs from 'node:fs';
import {width,height,gl,surface as fake,pending,createCanvas,textureFiles} from './context.mts';
import {loadVehicle, stockPaint} from '../../src/three/vehicleAsset.ts';
import {loadCircuit} from '../../src/three/venues.ts';
import {roadHeight} from '../../src/three/roadHeight.ts';
import {wingStatus} from '../../src/lib/wingStatus';
import {createTrackScene} from '../../src/three/trackScene.ts';
import {daylight,replayExposure} from '../../src/three/daylight.ts';
import {poseAtFrame} from '../../src/three/driveMath.ts';
import {tracks} from '../../src/data/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {replayPath,unpackReplay} from '../../src/lib/replayFile.ts';
import {gunzipSync} from 'node:zlib';
import {sampleLapAtProgress,sampleLapAtTime,vehicleProfiles} from '../../src/model/index.ts';
globalThis.document={createElement:(k)=>createCanvas(1,1),createElementNS:()=>fake} as any;
globalThis.self={requestAnimationFrame:()=>0,cancelAnimationFrame(){}} as any;
const renderer=new T.WebGLRenderer({context:gl,canvas:fake,antialias:false});
renderer.setSize(width,height,false);
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.AgXToneMapping;
renderer.toneMappingExposure=replayExposure;renderer.shadowMap.enabled=process.env.SHADOW!=='0';renderer.shadowMap.type=T.PCFShadowMap;
const track=tracks.find(t=>t.id===process.argv[2])!;
const vehicle=vehicleProfiles.find(v=>v.id===process.argv[3])!;
const vehicleFolder=process.env.MODEL_FOLDER||'public/drive/models';
const [road,car]=await Promise.all([loadCircuit(track,()=>{},fs.readFileSync('public/drive/circuits/'+track.id+'.glb').buffer),loadVehicle(vehicle,fs.readFileSync(vehicleFolder+'/'+vehicle.id+'.glb').buffer)]);
car.setPaint?.(process.env.PAINT?.split(',') || stockPaint[vehicle.id],process.env.PATTERN || 'Sweep',process.env.FINISH || 'Gloss');
if(process.env.HALO==='0')car.setHalo?.(false);
const record=optimizationRecordFor(track,vehicle,process.env.REVERSE?'reverse':'forward')!;
const stock=gunzipSync(fs.readFileSync('public'+replayPath(record)));
const {lap}=unpackReplay(Uint8Array.from(stock).buffer,track,vehicle,record);
const scene=new T.Scene();
const environment=createTrackScene(track,lap,road);
const surface=roadHeight(environment.group);
environment.setGuides(!!process.env.GUIDES);
if(!process.env.DISABLE_TILES)circuitVisibility(environment.group);
const compare=process.env.CHECK_VISIBILITY?visibilityComparison(environment.group,car.group):null;
const camera=new T.PerspectiveCamera(59,width/height,.075,1200);
const sun=new T.DirectionalLight('#fff0d7',2.65);
scene.add(sun,new T.HemisphereLight('#d6e8ff','#b8aba3',1.5),car.group,environment.group);
const ghost=process.env.GHOST_M?createGhost(car):undefined;
if(ghost)scene.add(ghost.group);
const sky=daylight(scene,sun,()=>{});sky.setTrack(track.id);await Promise.all(pending);
if(process.env.TRACE_RESOURCES){
 const files=[...textureFiles,replayPath(record),'/drive/circuits/'+track.id+'.glb','/drive/models/'+vehicle.id+'.glb'];
 console.log('Requests',JSON.stringify({track:track.id,vehicle:vehicle.id,files:files.sort()}));
}
const adjust=driveCamera(camera);
const measure=process.env.PROFILE_DRAWS?measureDraws(renderer,camera,car.group,environment.group):undefined;
const specs=process.argv.slice(4);
const lenses = {
  orbit:{}, side:inspectionView('side'),front:inspectionView('front'),rear:inspectionView('rear'),over:inspectionView('top'),
  profile:{azimuth:Math.PI/2, elevation:.116}, high:{azimuth:Math.PI+1.6,elevation:1.535},
  low:{azimuth:2.78,elevation:.055}, back:{azimuth:-.53,elevation:.23},
  zoom:{azimuth:-2.5,elevation:.33,zoom:2.28}, top:{azimuth:.01,elevation:1.535,zoom:.8},
};
// Fixed inspection cameras for the Blender detailing checks, in local metres.
const details={
 bracket:[[.454,1.025,2.14],[2.15,1.55,.91],17],
 duct:[[0,.49,1.89],[-.27,1.26,5.11],23],
 sidepod:[[.14,.598,1.047],[2.79,1.22,1.7],24.2],
 lamp:[[.655,.542,-1.93],[1.675,.86,-3.33],18],
};
for(const k in details)lenses[k]={};
fs.mkdirSync('qa',{recursive:true});
console.log('started',gl.getParameter(gl.VERSION),track.id,vehicle.id);
// Benchmark moving frames on a fixed virtual clock. Keep shader compilation,
// I/O, JPEG encoding and readback out of the timed portion. The explicit
// fence measures completed work rather than just enqueuing a draw.
const targetClip=process.env.CLIP;
if(targetClip&&(specs.length!==1||process.env.BENCH_FRAMES))
  throw new Error('Use a single view and CLIP_FRAMES when recording a clip');
const sequence=Number(targetClip?process.env.CLIP_FRAMES||120:process.env.BENCH_FRAMES||0);
const cadence=targetClip?2:4;
if(!Number.isInteger(sequence)||sequence<0||sequence>0&&sequence%cadence!==0)
 throw new Error('Use a multiple of '+cadence+' frames for the 15 Hz rear feed');
const clip=targetClip?(await import('./clip.mts')).captureClip(targetClip,sequence,specs[0],track,vehicle,lap,width,height):undefined;
const elapsed:number[]=[],cpu:number[]=[];
for(const spec of specs)for(let step=sequence?-4:0;step<(sequence||1);step++){
 const [m,mode]=spec.split('_');
 const time=sampleLapAtProgress(lap,Number(m)/track.lengthM).timeS+Math.max(0,step)/(cadence*15);
 const before=sequence?process.cpuUsage():undefined;
 const began=sequence?performance.now():0;
 const f=sampleLapAtTime(lap,time),pose=poseAtFrame(lap,f);
 const onboard=mode==='onboard',isDriver=(!mode||mode==='pov'||onboard);
 if(process.env.TRANSPORT_PX)frameViewport(camera,width,height,isDriver
   ?Number(process.env.TRANSPORT_PX)*Number(process.env.SSAA||1):0,onboard);
 car.group.position.copy(pose.position);car.group.quaternion.copy(pose.quaternion);
 car.setPose(f.roadWheelDeg*Math.PI/180,f.steeringWheelDeg*Math.PI/180,f.sM/car.wheelRadiusM,isDriver,
   isDriver&&regripFor(lap,f),onboard);
 if(surface&&!process.env.NO_RIDE)car.suspension?.update(pose,lap,f,surface,vehicle,!process.env.STILL);
 const moving=(sequence>0||spec.endsWith('_move')||!!process.env.PLAYING)&&!process.env.STILL;
 environment.expose?.(pose,f,moving);
 environment.ground?.(pose,isDriver||process.env.NO_CONTACT?undefined:car.underside,f.roadWheelDeg*Math.PI/180);
 car.updateInstruments?.(f,moving,!process.env.STILL,wingStatus(lap,vehicle,f.trackSM,track.lengthM));
 car.setReflections?.(process.env.NO_BAND?undefined:sky.band,f.canonicalSM/track.lengthM,process.env.NO_SKY_COAT?undefined:sky.reflection);
 sky.follow(pose.position,pose.forward,isDriver?'driver':mode==='chase'?'chase':'orbit');
 if(mode && !isDriver && mode!=='chase' && !Object.hasOwn(lenses,mode))throw new Error('Unknown camera '+mode);
 const orbit = mode in lenses?{...inspectionView(),...lenses[mode]}:undefined;
 if(orbit&&process.env.ELEVATION)orbit.elevation=T.MathUtils.degToRad(Number(process.env.ELEVATION));
 adjust(pose,car,f,isDriver,+(process.env.FOV||59),!process.env.STILL,false,orbit,lap,onboard,process.env.FRAMING==='track',Number(process.env.PITCH||0));
 if(details[mode]){
   const [center,eye,fov]=details[mode];
   const rig=car.suspension?.body||car.group;
   rig.updateWorldMatrix(true,false);
   camera.position.copy(rig.localToWorld(new T.Vector3(...eye)));
   camera.lookAt(rig.localToWorld(new T.Vector3(...center)));
   camera.near=.025;camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 }
 if(ghost){
   const fraction=(Number(m)+Number(process.env.GHOST_M))/track.lengthM;
   const lead=sampleLapAtProgress(lap,fraction-Math.floor(fraction));
   ghost.update(lap,lead,true,process.env.FULL_GHOST?undefined:camera,surface,vehicle,!process.env.STILL,
     wingStatus(lap,vehicle,lead.trackSM,track.lengthM));
   let triangles=0,draws=0,parts=0;
   ghost.group.traverseVisible(o=>{
     if(o instanceof T.Mesh){
       triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
       draws++;
       if(o.name.startsWith('Distant-'))parts++;
     }
   });
   console.log('Comparison',JSON.stringify({spec,parts,triangles,draws}));
 }
 if(before){
   if(isDriver&&step%cadence===0)car.mirrors?.render(renderer,scene,false,camera);
   renderer.render(scene,camera);
   gl.finish();
   const duration=performance.now()-began,used=process.cpuUsage(before);
   if(gl.getError()||renderer.info.programs?.some(p=>p.diagnostics?.runnable===false))
     throw new Error('GLES draw failed');
   if(clip){
     if(step>=0)await clip.add(gl,f);
     continue;
   }
   if(step>=0){
     elapsed.push(+duration.toFixed(3));
     cpu.push((used.system+used.user)/1000);
   }
   if(step===sequence-1){
     console.log('Frames',JSON.stringify({track:track.id,car:vehicle.id,spec,width,height,
       device:gl.getParameter(gl.RENDERER),elapsed,cpu}));
     elapsed.length=cpu.length=0;
   }
   continue;
 }
 function capture(fullMirrors=false){
   const mirrored=isDriver&&car.mirrors?.render(renderer,scene,false,fullMirrors?undefined:camera);
   const rear=mirrored?renderer.info.render.triangles:0;
   // Ensure a correctly drawn reference texture cannot hide an erroneous
   // rejection of one of the mirror panes in the optimized pass.
   const suppressed=!!compare&&isDriver&&!mirrored&&!fullMirrors;
   if(suppressed)car.mirrors?.setDriver(false);
   renderer.render(scene,camera);
   if(suppressed)car.mirrors?.setDriver(true);
   const data=new Uint8Array(width*height*4);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
   return {data,rear,main:renderer.info.render.triangles};
 }
 if(compare){
   compare(false);
   renderer.render(scene,camera);
 }
 // The first environment lookup generates the PMREM through nested render
 // calls. This resets renderer.info halfway through the first frame.
 if((process.env.CHECK_CONTACT||process.env.CHECK_FINISH) && spec===specs[0]&&!compare){
   const warmup=capture();
   const frame=capture();
   if(!warmup.data.every((byte,k)=>byte===frame.data[k]))throw new Error('First frame changed during PMREM warmup');
   console.log('Warmup',warmup.main,frame.main);
 }
 const reference=compare?capture(true):undefined;
 compare?.(true);
 if(measure&&spec===specs[0])capture();
 measure?.start();
 const start=performance.now();
 const {data,rear,main}=capture();
 measure?.end(spec);
 if(process.env.CHECK_FINISH&&!isDriver){
   const programs=renderer.info.programs?.length,draws=renderer.info.render.calls;
   const paint=process.env.PAINT?.split(',') || stockPaint[vehicle.id];
   const pattern=process.env.PATTERN || 'Sweep',first=process.env.FINISH || 'Gloss';
   for(const finish of [...finishes.filter(name=>name!==first),first]){
     car.setPaint!(paint,pattern,finish);
     const after=capture();
     let pixels=0;
     for(let j=0;j<data.length;j+=4){
       if(data[j]!==after.data[j]||data[j+1]!==after.data[j+1]||data[j+2]!==after.data[j+2])pixels++;
     }
     if((finish===first)!==(pixels===0)||programs!==renderer.info.programs?.length||draws!==renderer.info.render.calls||main!==after.main)
       throw new Error('Check material reuse or lost colour settings');
     console.log('Finish',JSON.stringify({spec,finish,pixels,programs,draws,triangles:main}));
     if(finish!==first)save(after.data,'-'+finish);
   }
 }
 if(process.env.CHECK_CONTACT&&!isDriver){
   // Compare only the projected occlusion. Sun shadows, mirrors, colour
   // management, suspension and the submitted meshes must stay identical.
   const calls=renderer.info.render.calls;
   environment.ground?.(pose,undefined,0);
   const open=capture();
   environment.ground?.(pose,car.underside,f.roadWheelDeg*Math.PI/180);
   let changed=0,brightened=0,peak=0,sum=0;
   for(let j=0;j<data.length;j+=4){
     const d=[0,1,2].map(k=>open.data[j+k]-data[j+k]);
     if(Math.min(...d)<-1)brightened++;
     const dark=Math.max(...d);
     if(dark>0){changed++;peak=Math.max(peak,dark);sum+=dark}
   }
   const triangles=main-open.main,extraDraws=calls-renderer.info.render.calls;
   console.log('Contact',JSON.stringify({track:track.id,car:vehicle.id,spec,changed,brightened,
     peak,mean:changed?+(sum/changed).toFixed(2):0,triangles,extraDraws}));
   if(!changed||brightened||!peak||triangles||extraDraws)throw new Error('Inspect tyre/underbody contact');
 }
 if(process.env.CHECK_GLASS&&isDriver){
   const screen=car.group.getObjectByName('Windscreen');
   if(!screen)throw new Error('The active car has no windscreen');
   screen.visible=false;
   const open=capture();
   screen.visible=true;
   let changed=0,sum=0,peak=0;
   for(let j=0;j<data.length;j+=4){
     const d=Math.max(Math.abs(open.data[j]-data[j]),Math.abs(open.data[j+1]-data[j+1]),Math.abs(open.data[j+2]-data[j+2]));
     if(d){changed++;sum+=d;peak=Math.max(d,peak)}
   }
   console.log('Glass',JSON.stringify({spec,changed,mean:+(sum/changed).toFixed(2),peak,triangles:main-open.main}));
   if(!changed||peak>48||main-open.main>3000)throw new Error('Check window reflection strength or coverage');
 }
 if(reference){
   let different=0,worst=0;
   for(let i=0;i<data.length;i++){
     const d=Math.abs(data[i]-reference.data[i]);
     if(d>0){different++;worst=Math.max(d,worst)}
   }
   console.log('Visibility',JSON.stringify({track:track.id,car:vehicle.id,spec,different,worst,
     before:[reference.main,reference.rear],after:[main,rear]}));
   if(different)process.exitCode=1;
 }
 function save(data:Uint8Array,suffix:string){
   const buffer=createCanvas(width,height),ctx=buffer.getContext('2d'),out=ctx.createImageData(width,height);
   for(let y=0;y<height;y++)out.data.set(data.subarray((height-y-1)*width*4,(height-y)*width*4),y*width*4);
   ctx.putImageData(out,0,0);
   const target='qa/'+(process.env.STAMP||'shot')+'-'+track.id+'-'+vehicle.id+'-'+spec+suffix+'.jpg';
   const scale=Number(process.env.SSAA || 1);
   const result=scale>1?createCanvas(Math.round(width/scale),Math.round(height/scale)):buffer;
   if(result!==buffer){
     const outCtx=result.getContext('2d');
     outCtx.imageSmoothingQuality='high';
     outCtx.drawImage(buffer,0,0,result.width,result.height);
   }
   fs.writeFileSync(target,result.toBuffer('image/jpeg',95));
   return target;
 }
 const target=save(data,'');
 if(process.env.APERTURE&&orbit){
   const aperture=Number(process.env.APERTURE) as Aperture;
   const plate=photograph(renderer,scene,camera,aperture,camera.focus,Math.max(width,height));
   const before=renderer.getRenderTarget(),src=camera.projectionMatrix.clone(),pos=camera.position.clone();
   try{
     console.log('Photograph',plate.width,plate.height,aperture,plate.n,focalLength(camera),camera.focus);
     for(let t=0;t<plate.n;t++){
       plate.step();
       if(t===0)console.log('First sample',gl.getError(),Math.round(performance.now()-start));
     }
     if(!src.equals(camera.projectionMatrix)||!pos.equals(camera.position)||before!==renderer.getRenderTarget())
       throw new Error('Photo changed the live view');
     const frame=plate.pixels();
     const c=createCanvas(plate.width,plate.height),ctx=c.getContext('2d');
     const output=ctx.createImageData(plate.width,plate.height);
     output.data.set(frame);
     ctx.putImageData(output,0,0);
     fs.writeFileSync(target.replace('.jpg','-f'+aperture+'.png'),c.toBuffer('image/png'));
   }finally{plate.dispose()}
 }
 const err=gl.getError();
 console.log(target,Math.round(performance.now()-start),err,renderer.info.render.calls,renderer.info.render.triangles);
 if (err || renderer.info.programs?.some(p=>p.diagnostics?.runnable===false)) throw new Error('GLES draw failed');
}
await clip?.finish();
ghost?.dispose();
renderer.dispose();gl.destroy();
