/** Render only the original Smartplay geometry. The source photographs
 * are for measurement, and are never requested or bundled by the site. */
import fs from 'node:fs';
import * as T from 'three';
import {register,poseNames,type PoseName} from './registration';
import {loadVehicle,stockPaint} from '../../src/three/vehicleAsset';
import {daylight} from '../../src/three/daylight';
import {vehicleProfiles} from '../../src/model';

const key=process.argv[2] as PoseName;
if(!poseNames.includes(key))throw Error('Choose one of '+poseNames.join(', '));
const shot=register(key);
const maximum=Math.floor(4096/Math.max(shot.width,shot.height));
const factor=Math.max(1,Math.min(maximum,Math.round(Number(process.env.SSAA||2))||2));
process.env.W=String(shot.width*factor);
process.env.H=String(shot.height*factor);
const {width,height,gl,surface,createCanvas,pending}=await import('./context.mts');
globalThis.document={createElement:()=>createCanvas(1,1),createElementNS:()=>surface} as any;
globalThis.self={requestAnimationFrame:()=>0,cancelAnimationFrame(){}} as any;
const renderer=new T.WebGLRenderer({context:gl,canvas:surface,antialias:false});
renderer.setSize(width,height,false);
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.AgXToneMapping;
renderer.toneMappingExposure=1.72;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFShadowMap;
const scene=new T.Scene(),sun=new T.DirectionalLight();
scene.add(new T.HemisphereLight(0xf2f4ff,0xb0aca4,2.36),sun);
const sky=daylight(scene,sun,()=>{});
sky.setTrack('cota-gp');
scene.background=new T.Color(0xf1f3f4);
scene.getObjectByName('trackside-sky')!.visible=false;
const vehicle=vehicleProfiles.find(m=>m.id===shot.car)!;
const base=process.env.MODEL_FOLDER||'public/drive/models';
const bytes=Uint8Array.from(fs.readFileSync(base+'/'+vehicle.id+'.glb'));
const car=await loadVehicle(vehicle,bytes.buffer,()=>{});
try{
  car.setPaint?.(stockPaint[vehicle.id],'Sweep');
  car.setPose(0,0,0,false);
  car.group.getObjectByName('contact')!.visible=false;
  scene.add(car.group);
  sky.follow(new T.Vector3(),new T.Vector3(0,0,-1),'orbit');
  await Promise.all(pending);
  renderer.render(scene,shot.camera);
  const pixels=new Uint8Array(width*height*4);
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  if(gl.getError())throw Error('Readback failed for '+key);
  const source=createCanvas(width,height),ctx=source.getContext('2d');
  const bitmap=ctx.createImageData(width,height);
  for(let y=0;y<height;y++){
    const row=(height-y-1)*width*4;
    bitmap.data.set(pixels.subarray(row,row+width*4),y*width*4);
  }
  ctx.putImageData(bitmap,0,0);
  const output=createCanvas(shot.width,shot.height),g=output.getContext('2d');
  g.imageSmoothingQuality='high';
  g.drawImage(source,0,0,shot.width,shot.height);
  const folder=process.env.OUT||'qa/registration';
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(folder+'/'+key+'.jpg',output.toBuffer('image/jpeg',96));
  console.log(key,shot.width,shot.height,renderer.info.render.triangles);
}finally{
  car.dispose();
  sky.dispose();
  renderer.dispose();
  gl.destroy();
}
