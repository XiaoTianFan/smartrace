import {inspectionView} from '../../src/three/inspection.ts';
import { circuitVisibility } from '../../src/three/visibility';
import { driveCamera } from '../../src/three/camera';
// Native ANGLE renderer for glTF mesh and shader inspection, no browser required.
import {createWebGLRenderingContext} from 'node-gles-webgl2';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import * as T from 'three';
import fs from 'node:fs';
import {loadVehicle, stockPaint} from '../../src/three/vehicleAsset.ts';
import {loadCircuit} from '../../src/three/venues.ts';
import {createTrackScene} from '../../src/three/trackScene.ts';
import {daylight} from '../../src/three/daylight.ts';
import {poseAtFrame} from '../../src/three/driveMath.ts';
import {tracks} from '../../src/data/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {replayPath,unpackReplay} from '../../src/lib/replayFile.ts';
import {gunzipSync} from 'node:zlib';
import {sampleLapAtProgress,sampleLapAtTime,vehicleProfiles} from '../../src/model/index.ts';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
HDRLoader.prototype.load=function(url,refresh){
 const buf=fs.readFileSync('public'+url);
 const {width,height,data,type}=this.parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
 const t=new T.DataTexture(data,width,height,T.RGBAFormat,type);
 t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;t.flipY=true;
 return t;
};
const width=Number(process.env.W??1056),height=Number(process.env.H??594);
const angle=createWebGLRenderingContext({width,height,majorVersion:3,minorVersion:0});
// GLES uses integer object handles. Three.js expects framebuffer references as WeakMap keys.
const gl=new Proxy({},{get(_,key){const obj=angle;
 const value=obj[key];
 if(key==='createFramebuffer')return ()=>({id:obj.createFramebuffer()});
 if(key==='bindFramebuffer')return (type,x)=>obj.bindFramebuffer(type,x?.id??x);
 if(key==='deleteFramebuffer')return x=>obj.deleteFramebuffer(x.id);
 return typeof value==='function'?value.bind(obj):value;
}});
const fake={addEventListener(){},removeEventListener(){},style:{},width,height,getContext:()=>gl,setAttribute(){}};
let pending=[];
T.TextureLoader.prototype.load=function(url,refresh){
  const t=new T.DataTexture();t.flipY=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
  pending.push((async()=>{
    const img=await loadImage(fs.readFileSync('./public'+url));
    const c=createCanvas(img.width,img.height),ctx=c.getContext('2d');
    if(t.flipY){ctx.translate(0,img.height);ctx.scale(1,-1);t.flipY=false;}
    ctx.drawImage(img,0,0);
    t.image={data:new Uint8Array(ctx.getImageData(0,0,c.width,c.height).data),width:c.width,height:c.height};
    t.needsUpdate=true;
  })());
  return t;
};
globalThis.document={createElement:(k)=>createCanvas(1,1),createElementNS:()=>fake} as any;
globalThis.self={requestAnimationFrame:()=>0,cancelAnimationFrame(){}} as any;
const renderer=new T.WebGLRenderer({context:gl,canvas:fake,antialias:false});
renderer.setSize(width,height,false);
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.AgXToneMapping;
renderer.toneMappingExposure=1.29;renderer.shadowMap.enabled=process.env.SHADOW!=='0';renderer.shadowMap.type=T.PCFShadowMap;
const track=tracks.find(t=>t.id===process.argv[2])!;
const vehicle=vehicleProfiles.find(v=>v.id===process.argv[3])!;
const [road,car]=await Promise.all([loadCircuit(track,()=>{},fs.readFileSync('public/drive/circuits/'+track.id+'.glb').buffer),loadVehicle(vehicle,fs.readFileSync('public/drive/models/'+vehicle.id+'.glb').buffer)]);
car.setPaint?.(process.env.PAINT?.split(',') || stockPaint[vehicle.id],process.env.PATTERN || 'Sweep');
if(process.env.HALO==='0')car.setHalo?.(false);
const record=optimizationRecordFor(track,vehicle,process.env.REVERSE?'reverse':'forward')!;
const stock=gunzipSync(fs.readFileSync('public'+replayPath(record)));
const {lap}=unpackReplay(Uint8Array.from(stock).buffer,track,vehicle,record);
const scene=new T.Scene();
const environment=createTrackScene(track,lap,road);
environment.setGuides(!!process.env.GUIDES);
if(!process.env.DISABLE_TILES)scene.onBeforeRender=circuitVisibility(environment.group);
const camera=new T.PerspectiveCamera(59,width/height,.075,1200);
const sun=new T.DirectionalLight('#fff0d7',2.65);
scene.add(sun,new T.HemisphereLight('#d6e8ff','#b8aba3',1.5),car.group,environment.group);
const sky=daylight(scene,sun,()=>{});sky.setTrack(track.id);await Promise.all(pending);
const adjust=driveCamera(camera);
const specs=process.argv.slice(4);
const lenses = {
  orbit:{}, profile:{azimuth:Math.PI/2, elevation:.116}, high:{azimuth:Math.PI+1.6,elevation:1.535},
  low:{azimuth:2.78,elevation:.055}, back:{azimuth:-.53,elevation:.23},
  zoom:{azimuth:-2.5,elevation:.33,zoom:2.28}, top:{azimuth:.01,elevation:1.535,zoom:.8},
};
fs.mkdirSync('qa',{recursive:true});
console.log('started',gl.getParameter(gl.VERSION),track.id,vehicle.id);
for(const spec of specs){
 const [m,mode]=spec.split('_');
 const time=sampleLapAtProgress(lap,Number(m)/track.lengthM).timeS;
 const f=sampleLapAtTime(lap,time),pose=poseAtFrame(lap,f);
 const isDriver=(!mode||mode==='pov');
 car.group.position.copy(pose.position);car.group.quaternion.copy(pose.quaternion);
 car.setPose(f.roadWheelDeg*Math.PI/180,f.steeringWheelDeg*Math.PI/180,f.sM/car.wheelRadiusM,isDriver);
 car.updateInstruments?.(f);
 car.group.traverse(o=>{
  if(o instanceof T.Mesh&&o.name==='lap-display'){
    const source=o.userData.canvas??=o.material.map.image;
    const c=createCanvas(source.width,source.height),ctx=c.getContext('2d');
    ctx.translate(0,c.height);ctx.scale(1,-1);ctx.drawImage(source,0,0);
    const m=new T.DataTexture(new Uint8Array(ctx.getImageData(0,0,c.width,c.height).data),c.width,c.height);
    m.colorSpace=T.SRGBColorSpace;m.magFilter=m.minFilter=T.LinearFilter;m.needsUpdate=true;
    o.material.map.dispose();o.material.map=m;
  }
 });
 sky.follow(pose.position,pose.forward);
 if(mode && !isDriver && mode!=='chase' && !Object.hasOwn(lenses,mode))throw new Error('Unknown camera '+mode);
 const orbit = mode in lenses?{...inspectionView(),...lenses[mode]}:undefined;
 adjust(pose,car,f,isDriver,+(process.env.FOV||59),!process.env.STILL,false,orbit);
 const start=performance.now();
 if(isDriver)car.mirrors?.render(renderer,scene,false);
 renderer.render(scene,camera);
 const data=new Uint8Array(width*height*4);
 gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
 const buffer=createCanvas(width,height),ctx=buffer.getContext('2d'),out=ctx.createImageData(width,height);
 for(let y=0;y<height;y++)out.data.set(data.subarray((height-y-1)*width*4,(height-y)*width*4),y*width*4);
 ctx.putImageData(out,0,0);
 const target='qa/'+(process.env.STAMP||'shot')+'-'+track.id+'-'+vehicle.id+'-'+spec+'.jpg';
 const scale=Number(process.env.SSAA || 1);
 const result=scale>1?createCanvas(Math.round(width/scale),Math.round(height/scale)):buffer;
 if(result!==buffer){
   const outCtx=result.getContext('2d');
   outCtx.imageSmoothingQuality='high';
   outCtx.drawImage(buffer,0,0,result.width,result.height);
 }
 fs.writeFileSync(target,result.toBuffer('image/jpeg',95));
 const err=gl.getError();
 console.log(target,Math.round(performance.now()-start),err,renderer.info.render.calls,renderer.info.render.triangles);
 if (err || renderer.info.programs?.some(p=>p.diagnostics?.runnable===false)) throw new Error('GLES draw failed');
}
renderer.dispose();gl.destroy();
