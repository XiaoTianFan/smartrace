/** Project each sidewall's raised ink from the Blender mesh onto a polar
 * grid. Store the integral around each circumference so two samples can
 * average the rotating print over any shutter interval, even across zero.
 * Input is in wheel coordinates. +X is right, +Y is up and -Z is forward.
 */
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {Matrix4,Vector3} from 'three';
import sharp from 'sharp';
const car=process.argv[2],texels=800,padding=112,width=1024,rows=64,ss=4;
const pixels=new Uint8Array(width*rows*4*3);
const doc=await new NodeIO().registerExtensions(ALL_EXTENSIONS).read('qa/'+car+'.glb');
const node=name=>doc.getRoot().listNodes().find(n=>n.getName()===name);
const frame=node('Frame').getExtras();
const steps=texels*ss,depth=rows*ss,turn=2*Math.PI;
const cos=Array.from({length:steps},(_,j)=>Math.cos(turn*(j+.5)/steps));
const sin=Array.from({length:steps},(_,j)=>Math.sin(turn*(j+.5)/steps));
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

for(const [layer,axle] of ['front-left','front-right','rear-left','rear-right'].entries()){
  const radius=layer<2?frame.radius:frame.rearRadius??frame.radius;
  const seen=new Uint8Array(steps*depth);
  const wheel=node(axle+'-wheel');
  const part=wheel.listChildren().find(n=>n.getName().endsWith('-Sidewall'));
  const transform=new Matrix4().fromArray(part.getMatrix());
  const tri=part.getMesh().listPrimitives()[0];
  const pos=tri.getAttribute('POSITION').getArray(),index=tri.getIndices().getArray();
  const p=new Vector3(),projected=[];
  for(let i=0;i<pos.length;i+=3){
    p.fromArray(pos,i).applyMatrix4(transform);
    if((layer%2?p.x:-p.x)<=0)throw new Error('Inward print '+axle);
    projected.push({x:-p.z,y:p.y,angle:Math.atan2(p.y,-p.z)});
  }
  const crossings=[];
  for(let i=0;i<index.length;i+=3){
    const v=[projected[index[i]],projected[index[i+1]],projected[index[i+2]]];
    const angles=v.map(p=>p.angle);
    if(Math.max(...angles)-Math.min(...angles)>Math.PI)
      for(let n=0;n<3;n++)if(angles[n]<0)angles[n]+=turn;
    const start=Math.floor(steps*Math.min(...angles)/turn),end=Math.ceil(steps*Math.max(...angles)/turn);
    for(let j=start;j<end;j++){
      const k=(j+steps)%steps;
      crossings.length=0;
      for(let e=0;e<3;e++){
        const a=v[e],b=v[(e+1)%3];
        const u=a.y*cos[k]-a.x*sin[k],w=b.y*cos[k]-b.x*sin[k];
        if((u>0)===(w>0))continue;
        const t=u/(u-w);
        const r=(a.x+t*(b.x-a.x))*cos[k]+(a.y+t*(b.y-a.y))*sin[k];
        crossings.push(clamp(Math.round((radius-r)*depth/.128),0,depth));
      }
      if(crossings.length!==2)continue;
      for(let y=Math.min(...crossings);y<Math.max(...crossings);y++)seen[y*steps+k]=1;
    }
  }
  let covered=0;
  for(let row=0;row<rows;row++){
    let area=0;
    for(let column=0;column<width;column++){
      const offset=((layer*rows+row)*width+column)*3;
      const value=Math.round(area*255*256/(ss*steps));
      if(value>65535)throw new Error('Exposure integral overflow');
      pixels[offset]=value>>>8;pixels[offset+1]=value&255;
      const j=(column-padding+texels)%texels;
      for(let dy=0;dy<ss;dy++)for(let dx=0;dx<ss;dx++)area+=seen[(row*ss+dy)*steps+j*ss+dx];
    }
    covered+=area;
  }
  if(covered<1000)throw new Error('Missing sidewall lettering '+axle);
}
const target=(process.env.PACK_TARGET??'public/drive/models')+'/'+car+'-ink.webp';
const result=await sharp(Buffer.from(pixels),{raw:{width,height:4*rows,channels:3}})
  .webp({lossless:true,effort:6}).toFile(target);
console.log(target,result.size);
