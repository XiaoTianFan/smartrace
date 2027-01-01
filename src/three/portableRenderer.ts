import * as T from 'three';
import type {Mirrors} from './mirrors';
import {driverIndexRange} from './cockpitCull';
import {Commands,type Presented} from './portableCommands';

/** Optional depth-buffered path for machines with Canvas2D and no WebGL 2.
 * Keep the same scene, camera, lighting controls and tyre poses as Three.
 * Only this dynamic chunk references the small freestanding Wasm module. */
export interface Raster {
  memory:WebAssembly.Memory;
  start():number;
  bytes(n:number):number;
  vertexBytes():number;
  materialBytes():number;
  lightBytes():number;
  imageBytes(width:number,height:number):number;
  imageData(address:number):number;
  updateImage(address:number,width:number,height:number,wrap:number,srgb:number,levels:number):void;
  begin(w:number,h:number,depth:number,output:number,light:number,sky:number):void;
  background():void;
  bind(cache:number,material:number,vertices:number,map:number,ao:number,flags:number,stamp:number):void;
  boundBytes(length:number):number;
  bounds(address:number,points:number,indices:number,length:number):void;
  draw(indices:number,start:number,length:number,bounds:number):number;
  shadowMap(size:number,buffer:number,settings:number,field:number):void;
  cast(points:number,index:number,length:number,objectToShadow:number):void;
}
const BASIC=1,MASK=2,FLAT=4,FRONT=8,BACK=16,GLASS=32,BODY=64,HIDE=128,NO_DEPTH=256,FOG=512,ROAD=1024;
const WRAP_U=1,WRAP_V=2,FLIP=4,GREEN=8;
interface Block {at:number;size:number}
class Arena {
  top:number;
  peak:number;
  free:Block[]=[];
  constructor(readonly raster:Raster,readonly commands?:Commands){this.top=this.peak=raster.start()}
  allocate(n:number):Block{
    if(!Number.isSafeInteger(n)||n<0||n>268435456)throw Error('Invalid scene allocation');
    if(n===0)return empty;
    const size=Math.ceil(n/32)*32;
    const ix=this.free.findIndex(b=>b.size>=size);
    if(ix!==-1){
      const block=this.free[ix],at=block.at;
      block.at+=size;block.size-=size;
      if(!block.size)this.free.splice(ix,1);
      return {at,size};
    }
    const at=this.top,need=at+size-this.buffer.byteLength;
    // Growing memory invalidates JS views. All stored handles are byte
    // offsets. Rebind a typed view after the last possible allocation.
    if(at+size>268435456)throw Error('Replay exceeds software memory budget');
    if(!this.commands&&need>0)this.raster.memory.grow(Math.ceil(need/65536));
    this.top+=size;
    this.peak=Math.max(this.top,this.peak);
    return {at,size};
  }
  release(item:Block){
    if(!item.size)return;
    this.free.push({...item});this.free.sort((a,b)=>a.at-b.at);
    for(let i=this.free.length-1;i>0;i--){
      const a=this.free[i-1],b=this.free[i];
      if(a.at+a.size===b.at){a.size+=b.size;this.free.splice(i,1)}
    }
    const last=this.free.at(-1);
    if(last&&last.at+last.size===this.top){this.top=last.at;this.free.pop()}
  }
  get buffer(){return this.raster.memory.buffer}
  floats(block:Block){
    return this.commands?new Float32Array(block.size/4):new Float32Array(this.buffer,block.at,block.size/4);
  }
  clear(block:Block){
    if(this.commands)this.commands.zero(block.at,block.size);
    else new Uint8Array(this.buffer,block.at,block.size).fill(0);
  }
}
type Vertices={
  points:Block;indices?:Block;bounds:Block;revision:number;grip:number;length:number;
  position:T.BufferAttribute|T.InterleavedBufferAttribute;
  index:T.BufferAttribute|null;indexVersion:number;
  dispose:()=>void;
};
type StoredImage={block:Block;revision:number;width:number;height:number};
type Item={mesh:T.Mesh;material:T.Material;start:number;count:number;order:number;distance:number};
type Palette={stripe:{value:T.Color};pin:{value:T.Color};layout:{value:number};formula:boolean};
type Surface=T.Material&Partial<Pick<T.MeshStandardMaterial,
  'map'|'color'|'roughness'|'metalness'|'emissive'|'emissiveIntensity'|'alphaMap'|'aoMap'|'fog'>>;
const matrix=new T.Matrix4(),model=new T.Matrix4(),eye=new T.Matrix4(),normal=new T.Matrix3(),nm=new T.Matrix4();
const tint=new T.Color(),local=new T.Vector3(),p=new T.Vector3();
const tempColor=new T.Color(),identity=new T.Color(1,1,1);
const version=(a:T.BufferAttribute|T.InterleavedBufferAttribute)=>'version' in a?a.version:a.data.version;
const empty:Block={at:0,size:0};

function resources(arena:Arena){
  const raster=arena.raster;
  const meshes=new WeakMap<T.BufferGeometry,Vertices>();
  const images=new WeakMap<T.Texture,StoredImage>();
  const scratch=document.createElement('canvas');
  const source=scratch.getContext('2d',{willReadFrequently:true})!;
  let workspace=empty;
  function project(mesh:T.Mesh){
    const g=mesh.geometry;
    const {position:point,normal:n,color:rgb,uv,uv1,paintPosition:paint}=g.attributes;
    const count=point.count;
    const grip=mesh.morphTargetInfluences?.[0]??0;
    const revision=version(point);
    let stored=meshes.get(g);
    // Racing line edits may replace attributes on a live geometry. A
    // replacement's version can start at zero even when its size changed.
    if(stored&&(stored.position!==point||stored.index!==g.index||stored.indexVersion!==(g.index?.version??0))){
      stored.dispose();stored=undefined;
    }
    if(stored&&stored.revision===revision&&stored.grip===grip)return stored;
    if(!stored){
      if(g.index){
        const input=g.index.array;
        for(let i=0;i<input.length;i++)if(!Number.isInteger(input[i])||input[i]<0||input[i]>=count)
          throw Error('Vertex outside geometry');
      }
      const points=arena.allocate(count*raster.vertexBytes());
      const indices=g.index?arena.allocate(g.index.count*4):undefined;
      const length=g.index?.count??count,bounds=arena.allocate(raster.boundBytes(length));
      if(indices&&g.index){
        if(arena.commands)arena.commands.copy(indices.at,new Uint32Array(g.index.array));
        else new Uint32Array(arena.buffer,indices.at,g.index.count).set(g.index.array);
      }
      if(raster.bytes(count)>workspace.size){
        arena.release(workspace);workspace=arena.allocate(raster.bytes(count));
        arena.clear(workspace);
      }
      const dispose=()=>{
        g.removeEventListener('dispose',dispose);meshes.delete(g);
        arena.release(points);arena.release(bounds);if(indices)arena.release(indices);
      };
      stored={points,indices,bounds,revision,grip,length,position:point,
        index:g.index,indexVersion:g.index?.version??0,dispose};
      meshes.set(g,stored);
      g.addEventListener('dispose',dispose);
    }
    const buffer=arena.floats(stored.points);
    const map=Number(mesh.userData.surfaceMetres);
    const panel=map>0&&!!g.attributes.panelUV;
    const morph=g.morphAttributes.position?.[0],mn=g.morphAttributes.normal?.[0];
    const amount=morph?grip:0;
    const base=g.morphTargetsRelative?1:1-amount;
    for(let i=0,j=0;i<count;i++,j+=16){
      let x=point.getX(i),y=point.getY(i),z=point.getZ(i);
      if(amount&&morph){
        x=x*base+morph.getX(i)*amount;y=y*base+morph.getY(i)*amount;z=z*base+morph.getZ(i)*amount;
      }
      buffer[j]=x;buffer[j+1]=y;buffer[j+2]=z;
      buffer[j+3]=n?n.getX(i):0;buffer[j+4]=n?n.getY(i):1;buffer[j+5]=n?n.getZ(i):0;
      if(amount&&mn){
        buffer[j+3]=buffer[j+3]*base+mn.getX(i)*amount;
        buffer[j+4]=buffer[j+4]*base+mn.getY(i)*amount;
        buffer[j+5]=buffer[j+5]*base+mn.getZ(i)*amount;
      }
      buffer[j+6]=rgb?rgb.getX(i):1;buffer[j+7]=rgb?rgb.getY(i):1;buffer[j+8]=rgb?rgb.getZ(i):1;
      let repeats=map;
      if(panel)repeats=uv1.getX(i)<.1?Math.round((1-uv1.getY(i))*100)*.1:3.1;
      buffer[j+9]=repeats>0?x/repeats:uv?uv.getX(i):0;
      buffer[j+10]=repeats>0?1+z/repeats:uv?uv.getY(i):0;
      buffer[j+11]=uv1?uv1.getX(i):0;buffer[j+12]=uv1?uv1.getY(i):0;
      if(paint){
        buffer[j+13]=paint.getX(i)*3.2767;buffer[j+14]=paint.getY(i)*3.2767;buffer[j+15]=paint.getZ(i)*3.2767;
      }
    }
    arena.commands?.copy(stored.points.at,buffer);
    if(stored.bounds.size)raster.bounds(stored.bounds.at,stored.points.at,stored.indices?.at??0,stored.length);
    stored.revision=revision;stored.grip=grip;
    return stored;
  }
  function image(texture?:T.Texture|null,alpha=false){
    if(!texture||texture.isRenderTargetTexture)return 0;
    const src=texture.image as (CanvasImageSource&{width:number;height:number;data?:Uint8Array});
    if(!src||!src.width||!src.height)return 0;
    let old=images.get(texture);
    if(old?.revision===texture.version)return old.block.at;
    const raw=ArrayBuffer.isView(src.data)?src.data:undefined;
    // A loader can expose a 1 × 1 DataTexture placeholder while the
    // next car's assets are pending. It is not drawable on a canvas.
    if(texture instanceof T.DataTexture&&!raw)return 0;
    const scale=raw?1:Math.min(1,2048/Math.max(src.width,src.height));
    const w=Math.ceil(src.width*scale),h=Math.ceil(src.height*scale);
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>4096||h>4096||
        (raw&&raw.length!==4*w*h))return 0;
    if(!old){
      old={block:arena.allocate(raster.imageBytes(w,h)),width:w,height:h,revision:-1};
      images.set(texture,old);
      const holder=old,dispose=()=>{
        texture.removeEventListener('dispose',dispose);images.delete(texture);
        arena.release(holder.block);
      };
      texture.addEventListener('dispose',dispose);
    }else if(old.width!==w||old.height!==h){
      arena.release(old.block);
      old.block=arena.allocate(raster.imageBytes(w,h));old.width=w;old.height=h;
    }
    const at=old.block.at;
    const bytes=arena.commands?new Uint8Array(4*w*h):new Uint8Array(arena.buffer,raster.imageData(at),4*w*h);
    if(raw)bytes.set(raw);
    else{
      if(scratch.width!==w||scratch.height!==h){scratch.width=w;scratch.height=h}
      source.clearRect(0,0,w,h);
      source.drawImage(src,0,0,w,h);
      bytes.set(source.getImageData(0,0,w,h).data);
    }
    const wrap=(texture.wrapS===T.RepeatWrapping?WRAP_U:0)|(texture.wrapT===T.RepeatWrapping?WRAP_V:0)|
      (texture.flipY?FLIP:0)|(alpha?GREEN:0);
    arena.commands?.copy(raster.imageData(at),bytes);
    raster.updateImage(at,w,h,wrap,Number(texture.colorSpace===T.SRGBColorSpace),texture.generateMipmaps?12:1);
    old.revision=texture.version;
    return at;
  }
  return {project,image,cache:()=>workspace.at};
}

/** A software instrument reuses the same four integer channels as the
 * shader display. It is updated only when one value changes. */
function cluster(){
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=194;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const previous=new T.Vector4(-1,-1,-1,-1);
  let priorGear=-1,priorLevel=-1,priorWing=false;
  return (v:T.Vector4,shift:T.Vector3)=>{
    const wing=shift.z>.5;
    const level=Math.max(0,Math.round((shift.y-.68)*47.55));
    if(previous.equals(v)&&priorGear===shift.x&&priorLevel===level&&priorWing===wing)return texture;
    priorGear=shift.x;priorLevel=level;priorWing=wing;
    previous.copy(v);
    ctx.fillStyle='#061218';ctx.fillRect(0,0,320,194);
    const label=(value:string,x:number,y:number,sz:number,ink='#f2fef3')=>{
      ctx.font='bold '+sz+'px monospace';
      ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,x,y);
    };
    for(let i=0;i<15;i++){
      ctx.fillStyle=i>=level?'#233441':i<6?'#41ff94':i<11?'#ff5020':'#7ba9ff';
      ctx.fillRect(4+i*20.8,3,18,11);
    }
    label(String(v.x),105,56,v.x>=1000?80:92);label('KM/H',33,109,20,'#b4dedd');
    label(Math.abs(v.y)+'°',171,109,23);
    label(v.y===0?'CTR':v.y>0?'LEFT':'RIGHT',103,109,18,'#afd2d6');
    ctx.fillStyle=level>13?'#ffb857':'#def877';
    ctx.fillRect(211,19,105,wing?69:101);
    label(String(shift.x),264,wing?54:69,wing?84:110,'#081219');
    if(wing){
      ctx.fillStyle='#50efff';ctx.fillRect(211,91,105,29);
      label('DRS',264,106,27,'#081219');
    }
    for(let row=0;row<2;row++){
      const y=142+row*32,n=row?v.w:v.z,color=row?'#56ffbf':'#ff5e36';
      label(row?'THR':'BRK',29,y+1,22,color);
      ctx.fillStyle='#223039';ctx.fillRect(59,y-10,200,20);
      ctx.fillStyle=color;ctx.fillRect(59,y-10,n*2,20);
      label(String(n),289,y,21,color);
    }
    texture.needsUpdate=true;
    return texture;
  };
}

// Small paused views can afford additional edge samples. The canvas is
// presented at its CSS size. Leave the playback budget unchanged.
export function rasterScale(pixels:number,playing:boolean,smooth:boolean){
  if(playing)return Math.min(1,Math.sqrt(315_000/pixels));
  if(smooth&&pixels<576_000)return Math.min(2,Math.sqrt(576_000/pixels));
  return Math.min(1,Math.sqrt(1_440_000/pixels));
}

export function makeRasterizer(canvas:HTMLCanvasElement,api:WebAssembly.Exports,worker?:Worker,wake?:()=>void,smooth=false){
  const layout=api as unknown as Raster;
  const commands=worker?new Commands(layout):undefined;
  const raster=commands?.api??layout,arena=new Arena(raster,commands);
  if(raster.vertexBytes()!==64||raster.materialBytes()!==288||raster.lightBytes()!==128)
    throw Error('Unexpected software renderer layout');
  const ctx=canvas.getContext('2d',{alpha:false})!;
  const vault=resources(arena);
  const light=arena.allocate(raster.lightBytes()),material=arena.allocate(raster.materialBytes());
  const shadowSize=512,shadow=arena.allocate(shadowSize*shadowSize*4);
  const projection=arena.allocate(36*4);
  const frustum=new T.Frustum(),pv=new T.Matrix4();
  const drawLCD=cluster();
  const rearW=280,rearH=80;
  const rear=arena.allocate(raster.imageBytes(rearW,rearH));
  let target=empty,zTarget=empty,w=1,h=1,generation=0;
  let readback:ImageData|undefined;
  let onNext:(()=>void)|undefined,onDisplayed:(()=>void)|undefined;
  let busy=false,redraw=false,failed=false,submitted=0;
  function pending(){
    if(!busy||failed)return false;
    redraw=true;return true;
  }
  function present({pixels,width,height}:Presented){
    if(!readback||readback.width!==width||readback.height!==height){
      canvas.width=width;canvas.height=height;readback=ctx.createImageData(width,height);
    }
    readback.data.set(pixels);
    ctx.putImageData(readback,0,0);
    canvas.setAttribute?.('data-raster-ms',(performance.now()-submitted).toFixed(1));
    const done=onDisplayed;
    onDisplayed=undefined;
    done?.();
  }
  if(worker){
    const fail=()=>{
      if(failed)return;
      busy=false;failed=true;
      onNext=onDisplayed=undefined;
      wake?.();
    };
    worker.onmessage=(event:MessageEvent<Presented>)=>{
      if(failed)return;
      busy=false;
      try{present(event.data)}catch{fail();return}
      if(redraw){redraw=false;wake?.()}
    };
    worker.onerror=worker.onmessageerror=fail;
  }
  let rearReady=false;
  const opaque:Item[]=[],blended:Item[]=[];
  const sunAxis=new T.Vector3(),column=new T.Vector3();
  const rayBasis=new T.Matrix4();
  function prepare(scene:T.Scene,camera:T.PerspectiveCamera,w:number,h:number,out:number){
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    const sun=scene.children.find(o=>o instanceof T.DirectionalLight) as T.DirectionalLight;
    const hemi=scene.children.find(o=>o instanceof T.HemisphereLight) as T.HemisphereLight;
    const panorama=scene.children.find(o=>o instanceof T.Mesh&&o.material?.name==='panorama') as T.Mesh|undefined;
    const shader=panorama?.material as T.ShaderMaterial|undefined,u=shader?.uniforms;
    const sky=vault.image(u?.sky.value);
    const data=arena.floats(light);
    camera.position.toArray(data,0);
    sunAxis.subVectors(sun.position,sun.target.position).normalize().toArray(data,3);
    tempColor.copy(sun.color).multiplyScalar(sun.intensity/Math.PI).toArray(data,6);
    tempColor.copy(hemi.color).multiplyScalar(hemi.intensity*.33).toArray(data,9);
    (scene.fog?.color??identity).toArray(data,12);
    data[15]=scene.fog instanceof T.FogExp2?scene.fog.density:.0014;
    data[16]=camera.near;data[17]=camera.far;
    const clip=camera.projectionMatrix.elements;
    data[18]=clip[0];data[19]=clip[5];
    // Pixel rays in the rasterizer start at the canvas centre. Undo the
    // film offset for the sky, shadow lookup and contact shading.
    const m=rayBasis.copy(camera.matrixWorld).elements;
    for(let i=0;i<3;i++)m[8+i]-=m[i]*(clip[8]/clip[0])+m[4+i]*(clip[9]/clip[5]);
    for(let i=0;i<3;i++)column.setFromMatrixColumn(rayBasis,i).toArray(data,20+i*3);
    data[29]=u?.skyOffset.value.x??0;data[30]=u?.skyOffset.value.y??0;data[31]=u?.gain.value??1;
    commands?.copy(light.at,data);
    raster.begin(w,h,zTarget.at,out,light.at,sky);
    opaque.length=0;blended.length=0;
    scene.traverseVisible(obj=>{
      if(!(obj instanceof T.Mesh)||!obj.layers.test(camera.layers)||obj===panorama)return;
      if(obj.frustumCulled&&!(obj.intersectsFrustum?.(frustum)??frustum.intersectsObject(obj)))return;
      const g:T.BufferGeometry=obj.geometry;
      const depth=column.setFromMatrixPosition(obj.matrixWorld).distanceToSquared(camera.position);
      const range=driverIndexRange(obj,camera);
      const start=Math.max(range.start,g.drawRange.start);
      const end=Math.min(g.drawRange.start+g.drawRange.count,g.index?.count??g.attributes.position.count,range.end);
      function push(mat:T.Material,a:number,b:number){
        if(!mat||!mat.visible||!Number.isInteger(a)||!Number.isInteger(b)||b<=a||
            mat.name==='Inner glass'||mat.name==='Occluder')return;
        (mat.transparent?blended:opaque).push({mesh:obj as T.Mesh,material:mat,start:a,count:b-a,order:obj.renderOrder,distance:depth});
      }
      if(Array.isArray(obj.material)){
        for(const part of g.groups)push(obj.material[part.materialIndex??0],Math.max(part.start,start),Math.min(part.start+part.count,end));
      }else push(obj.material,start,end);
    });
    opaque.sort((a,b)=>a.order-b.order||a.distance-b.distance);
    blended.sort((a,b)=>a.order-b.order||b.distance-a.distance);
  }

  function draw(item:Item,camera:T.PerspectiveCamera){
    const mesh=item.mesh,m=item.material as Surface,g=mesh.geometry;
    const tree=mesh.name==='tree-lines',display=mesh.name==='lap-display';
    const instances=mesh instanceof T.InstancedMesh?mesh:undefined;
    const materialName=m.name;
    const attr=m.userData.palette as Palette|undefined;
    const map=display?drawLCD(mesh.userData.values,mesh.userData.shift):m.map??m.alphaMap;
    const rearView=map?.isRenderTargetTexture;
    const tex=rearView&&rearReady?rear.at:vault.image(map,!!m.alphaMap);
    if(tree&&!tex)return;
    const ao=vault.image(m.aoMap);
    const geo=vault.project(mesh);
    const data=arena.floats(material);
    const sided=m.side===T.FrontSide?FRONT:m.side===T.BackSide?BACK:0;
    const options=(m instanceof T.MeshBasicMaterial?BASIC:0) |(m.alphaTest?MASK:0)|
      ((!g.attributes.normal||materialName==='Relief')?FLAT:0)|
      (materialName==='Window'?GLASS:0)|(materialName==='Lacquer'?BODY:0)|
      (m.colorWrite?0:HIDE)|(m.depthWrite?0:NO_DEPTH)|(m.fog===false?0:FOG)|
      (mesh.userData.surfaceMetres?ROAD:0);
    tempColor.copy(m.emissive??identity).multiplyScalar(m.emissiveIntensity??0).toArray(data,51);
    data[54]=m.roughness??.9;data[55]=m.metalness??0;data[56]=.94;
    const condition:T.Vector2|undefined=m.userData.finish;
    if(condition){
      data[54]+=condition.x*.205+condition.y*.115;
      data[55]*=1-.4*condition.y;
    }
    data[57]=m.alphaTest;data[58]=m.opacity;
    data[59]=m.polygonOffset?-.000012*m.polygonOffsetUnits:0;
    if(attr){
      attr.stripe.value.toArray(data,60);
      attr.pin.value.toArray(data,63);
    }
    data[66]=attr?.layout.value??0;data[67]=Number(!!attr?.formula);
    data[68]=map?.repeat.x??1;data[69]=map?.repeat.y??1;
    data[70]=map?.offset.x??0;data[71]=map?.offset.y??0;
    const count=instances?instances.count:1;
    const clip=camera.projectionMatrix.elements;
    for(let n=0;n<count;n++){
      if(instances){
        instances.getMatrixAt(n,matrix);
        model.multiplyMatrices(mesh.matrixWorld,matrix);
        if(instances.instanceColor)instances.getColorAt(n,tint);else tint.setRGB(1,1,1);
        if(tree){
          local.setFromMatrixPosition(model);
          p.subVectors(camera.position,local);p.y=0;p.normalize();
          const scale=matrix.elements;
          const w=Math.hypot(scale[0],scale[2]),h=scale[5],kind=Math.hypot(scale[8],scale[10]);
          if(!frustum.containsPoint(local)&&frustum.planes.some(pl=>pl.distanceToPoint(local)<-Math.max(w,h)))continue;
          const yaw=Math.atan2((p.x*scale[0]+p.z*scale[2])/w,(p.x*scale[8]+p.z*scale[10])/kind);
          const view=(Math.round(yaw*4/Math.PI)+8)%8+(Math.round(kind)-1)*8;
          const atlas=map!.image as {width:number;height:number};
          const cols=atlas.width/atlas.height>2.45?8:4,rows=cols===4?2:3;
          data[68]=1/cols;data[69]=1/rows;data[70]=(view%cols)/cols;data[71]=(rows-1-Math.floor(view/cols))/rows;
          model.set(p.z*w,0,p.x,local.x,0,h,0,local.y,-p.x*w,0,p.z,local.z,0,0,0,1);
        }
      }else{
        model.copy(mesh.matrixWorld);tint.setRGB(1,1,1);
      }
      tint.multiply(m.color??identity);
      if(condition?.y)tint.lerp(tempColor.setRGB(.128,.093,.062),.21*condition.y);
      tint.toArray(data,48);
      eye.multiplyMatrices(camera.matrixWorldInverse,model);
      // Rows 0 and 1 project into homogeneous coordinates, row 2 is
      // positive view distance. Do the large world subtraction in JS doubles.
      for(let j=0;j<16;j+=4){
        data[j]=eye.elements[j]*clip[0]+eye.elements[j+2]*clip[8];
        data[j+1]=eye.elements[j+1]*clip[5]+eye.elements[j+2]*clip[9];
        data[j+2]=-eye.elements[j+2];
      }
      model.toArray(data,16);
      normal.getNormalMatrix(model);nm.setFromMatrix3(normal).toArray(data,32);
      const front=sided&&model.determinant()<0?sided===FRONT?BACK:FRONT:sided;
      commands?.copy(material.at,data);
      raster.bind(vault.cache(),material.at,geo.points.at,tex,ao,options|front,++generation);
      raster.draw(geo.indices?.at??0,item.start,item.count,item.start%3?0:geo.bounds.at);
    }
  }
  function sunlight(scene:T.Scene,camera:T.Camera,enabled:boolean){
    if(!enabled){raster.shadowMap(0,0,0,0);return}
    const sun=scene.children.find(o=>o instanceof T.DirectionalLight) as T.DirectionalLight;
    sun.shadow.updateMatrices(sun);
    const projectionMatrix=sun.shadow.matrix;
    const receiver=opaque.find(item=>item.material.userData.underbody);
    const under=receiver?.material.userData.underbody;
    const field=vault.image(under?.atlas.value);
    const data=arena.floats(projection);
    eye.multiplyMatrices(projectionMatrix,rayBasis).toArray(data);
    if(field){
      eye.multiplyMatrices(under.worldToCar,rayBasis).toArray(data,16);
      under.pivots.toArray(data,32);
    }
    commands?.copy(projection.at,data);
    raster.shadowMap(shadowSize,shadow.at,projection.at,field);
    scene.traverseVisible(mesh=>{
      if(!(mesh instanceof T.Mesh)||!mesh.layers.isEnabled(1)||!mesh.castShadow)return;
      const geo=vault.project(mesh);
      const cast=arena.floats(material);
      eye.multiplyMatrices(projectionMatrix,mesh.matrixWorld).toArray(cast);
      commands?.copy(material.at,cast.subarray(0,16));
      raster.cast(geo.points.at,geo.indices?.at??0,geo.length,material.at);
    });
  }
  function pass(scene:T.Scene,camera:T.PerspectiveCamera,w:number,h:number,out:number){
    prepare(scene,camera,w,h,out);
    sunlight(scene,camera,out===target.at);
    for(const item of opaque)draw(item,camera);
    raster.background();
    for(const item of blended)draw(item,camera);
  }
  return {
    pending,
    // A completed frame may still belong to the preceding track. Bind the
    // callback only when the request is accepted for drawing.
    onNextFrame(callback:()=>void){onNext=callback},
    setSize(width:number,height:number){
      w=Math.max(1,Math.round(width));h=Math.max(1,Math.round(height));
    },
    render(scene:T.Scene,camera:T.Camera,playing?:boolean,mirrors?:Mirrors){
      if(failed)throw Error('Software worker failed');
      if(pending())return;
      onDisplayed=onNext;
      onNext=undefined;
      submitted=performance.now();
      const factor=rasterScale(w*h,!!playing,smooth);
      const width=Math.max(1,Math.round(w*factor)),height=Math.max(1,Math.round(h*factor));
      const bytes=width*height*4;
      if(target.size<bytes){
        arena.release(target);arena.release(zTarget);
        target=arena.allocate(bytes);zTarget=arena.allocate(Math.max(bytes,rearW*rearH*4));
      }
      scene.updateMatrixWorld(true);
      const mirror=mirrors?.view(!!playing,115,camera);
      if(mirror){
        const {body,camera}=mirror;
        const previous=body.visible;body.visible=false;
        try{
          pass(scene,camera,rearW,rearH,raster.imageData(rear.at));
          raster.updateImage(rear.at,rearW,rearH,FLIP,1,6);
          rearReady=true;
        }finally{body.visible=previous}
      }
      pass(scene,camera as T.PerspectiveCamera,width,height,target.at);
      if(commands&&worker){
        busy=true;
        const packet=commands.finish(arena.peak,target.at,width,height);
        worker.postMessage(packet,[packet.words.buffer,...packet.uploads.map(data=>data.buffer)]);
      }else present({pixels:new Uint8ClampedArray(arena.buffer,target.at,bytes),width,height});
    },
    memory:()=>commands?arena.peak:arena.buffer.byteLength,
    dispose(){
      onNext=onDisplayed=undefined;
      if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate()}
    }
  };
}

export async function portableRenderer(canvas:HTMLCanvasElement,wake?:()=>void){
  const url=new URL('./portable.wasm',import.meta.url);
  const response=await fetch(url);
  if(!response.ok)throw Error('Software renderer unavailable');
  const result=await WebAssembly.instantiate(await response.arrayBuffer());
  if(wake&&typeof Worker==='function'){
    let worker:Worker|undefined;
    try{
      worker=new Worker(new URL('./portable.worker.ts',import.meta.url),{type:'module'});
      worker.postMessage(result.module);
      return makeRasterizer(canvas,result.instance.exports,worker,wake,true);
    }catch{worker?.terminate()}
  }
  return makeRasterizer(canvas,result.instance.exports,undefined,undefined,true);
}
