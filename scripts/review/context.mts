// Native ANGLE renderer for glTF mesh and shader inspection, no browser required.
import {createWebGLRenderingContext} from 'node-gles-webgl2';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import * as T from 'three';
import fs from 'node:fs';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
export const textureFiles=new Set<string>();
HDRLoader.prototype.load=function(url,refresh){
 textureFiles.add(url);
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
 if(key==='texImage2D'||key==='texSubImage2D')return (...args)=>{
  const source=args[args.length-1];
  if(source && typeof source.getContext==='function'){
    const w=source.width,h=source.height;
    // ANGLE's WebGL binding honours UNPACK_FLIP_Y_WEBGL on byte arrays.
    const ctx=source.getContext('2d');
    const pixels=new Uint8Array(ctx.getImageData(0,0,w,h).data);
    if(args.length===6)args.splice(3,0,w,h,0);
    if(args.length===7)args.splice(4,0,w,h);
    args[args.length-1]=pixels;
  }
  return value.apply(obj,args);
 };
 if(key==='createFramebuffer')return ()=>({id:obj.createFramebuffer()});
 if(key==='bindFramebuffer')return (type,x)=>obj.bindFramebuffer(type,x?.id??x);
 if(key==='deleteFramebuffer')return x=>obj.deleteFramebuffer(x.id);
 return typeof value==='function'?value.bind(obj):value;
}});
const attr=new Map<string,string>();
const surface=Object.assign(new EventTarget(),{
  style:{},width,height,getContext:()=>gl,remove(){},
  setAttribute(name:string,value:string){attr.set(name,value)},
  getAttribute(name:string){return attr.get(name)??null},
});
let pending=[];
T.TextureLoader.prototype.load=function(url,refresh){
  textureFiles.add(url);
  const t=new T.DataTexture();t.flipY=true;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
  pending.push((async()=>{
    const img=await loadImage(fs.readFileSync('./public'+url));
    const c=createCanvas(img.width,img.height),ctx=c.getContext('2d');
    if(t.flipY){ctx.translate(0,img.height);ctx.scale(1,-1);t.flipY=false;}
    ctx.drawImage(img,0,0);
    t.image={data:new Uint8Array(ctx.getImageData(0,0,c.width,c.height).data),width:c.width,height:c.height};
    t.needsUpdate=true;refresh?.(t);
  })());
  return t;
};
export {width,height,gl,surface,pending,createCanvas};
