import type {LapFrame,TrackDefinition,TravelDirection} from '../model';
import {driveUrl} from '../lib/driveUrl';
import type {Transmission} from './powertrain';

export const unit=(value:number)=>Math.min(1,Math.max(0,value));
const mix=(a:number,b:number,u:number)=>a+(b-a)*u;
const columns=48,rows=32,header=20+columns*rows,stride=34;

export class Contact {
  paint=0;
  rubber=0;
  rib=0;
  loose=0;
  gravel=0;
  distance=42;
  audience=0;
  reflection=.1;
  margin=Infinity;
  clear(){
    this.paint=this.rib=this.loose=this.gravel=this.rubber=0;
    this.margin=Infinity;
    this.distance=42;this.reflection=.1;this.audience=0;
  }
}

/** Read only two adjacent sections per axle. All coordinates are metres,
 * quantised against the forward Blender mesh including local road widening.
 * See tools/circuits/acoustics.py for the binary layout. */
export class Surface {
  private readonly view:DataView;
  private readonly steps:number;
  private readonly count:number;
  private readonly scale:number;
  private readonly repeats:number;
  constructor(buffer:ArrayBuffer,lengthM:number) {
    const view=this.view=new DataView(buffer);
    if(buffer.byteLength<header||view.getUint32(0)!==0x53524632)throw new Error('Invalid surface signature');
    this.count=view.getUint32(4,true);
    this.steps=view.getUint32(8,true);
    this.repeats=view.getUint32(16,true);
    if(!this.repeats||this.count<3||this.count!==Math.ceil(this.steps/2)||buffer.byteLength!==header+this.count*stride||
      !(Math.abs(view.getFloat32(12,true)-lengthM)<.01))throw new Error('Wrong surface grid');
    this.scale=this.steps/lengthM;
  }

  /** Same clamped transverse and repeating longitudinal texture axes as
   * the Drive material. Bilinear sampling avoids ticks at a row boundary. */
  private deposit(x:number,v:number){
    const u=Math.min(columns-1,Math.max(0,(x/12+.5)*columns-.5));
    const row=Math.floor(v),column=Math.floor(u);
    const i=20+(row&(rows-1))*columns+column,j=20+((row+1)&(rows-1))*columns+column;
    const dx=column<columns-1?1:0,t=u-column,d=this.view;
    return mix(mix(d.getUint8(i),d.getUint8(i+dx),t),mix(d.getUint8(j),d.getUint8(j+dx),t),v-row)/255;
  }

  private wheel(contact:Contact, a:number,b:number,t:number,offset:number,reach:number,width:number,front:boolean){
    const data=this.view;
    const edge=.01*mix(data.getUint16(a,true),data.getUint16(b,true),t);
    const kerb=.01*mix(data.getUint8(a+2),data.getUint8(b+2),t);
    const other=edge-offset-reach-width*.5;
    contact.margin=Math.min(contact.margin,other);
    if(front){
      const wall=.01*mix(data.getUint16(a+6,true),data.getUint16(b+6,true),t);
      contact.distance=Math.max(1.1,wall-offset);
      contact.audience=mix(data.getUint8(a+8),data.getUint8(b+8),t)/255;
      contact.reflection=mix(data.getUint8(a+9),data.getUint8(b+9),t)/255;
    }
    // The 15 cm band is 105–255 mm inboard of the physical road edge.
    if(other>=.255)return;
    const paint=Math.min(other+width,.255)-Math.max(other,.105);
    contact.paint=Math.max(contact.paint,unit(paint/.15));
    if(other>=0)return;
    const overlap=Math.max(0,Math.min(-other,kerb)-Math.max(0,-other-width));
    if(overlap>0){
      const crest=Math.abs(mix(data.getUint8(a+5),data.getUint8(b+5),t)-128);
      contact.rib=Math.max(contact.rib,unit(overlap/width)*(.27+.73*unit(crest/55)));
    }
    const loose=-other-kerb-.2*mix(data.getUint8(a+3),data.getUint8(b+3),t);
    if(loose>0){
      contact.loose=Math.max(contact.loose,unit(loose/width));
      const trap=.2*mix(data.getUint8(a+4),data.getUint8(b+4),t);
      contact.gravel=Math.max(contact.gravel,unit((Math.min(loose,trap)-Math.max(0,loose-width))/width));
    }
  }

  sample(frame:LapFrame,box:Transmission,direction:TravelDirection,left:Contact,right:Contact){
    left.clear();right.clear();
    const sign=direction==='reverse'?-1:1;
    const cos=Math.cos(frame.headingRad),sin=Math.sin(frame.headingRad),data=this.view;
    for(let i=0;i<2;i++){
      const axle=i===0?box.halfBase:-box.halfBase;
      let grid=(frame.canonicalSM+axle*sign)*this.scale;
      if(grid<0)grid+=this.steps;
      else if(grid>=this.steps)grid-=this.steps;
      const k=Math.floor(grid*.5);
      const a=header+stride*k,b=k===this.count-1?header:a+stride;
      const t=(grid-2*k)/(b===header?this.steps-2*k:2);
      const dx=frame.x+axle*cos-mix(data.getFloat32(a,true),data.getFloat32(b,true),t);
      const dy=frame.y+axle*sin-mix(data.getFloat32(a+4,true),data.getFloat32(b+4,true),t);
      const nx=sign*mix(data.getInt16(a+8,true),data.getInt16(b+8,true),t)/32767;
      const ny=sign*mix(data.getInt16(a+10,true),data.getInt16(b+10,true),t)/32767;
      const reach=(i===0?box.front:box.rear)*Math.abs(ny*cos-nx*sin);
      const width=i===0?box.frontTyre:box.rearTyre;
      const offset=nx*dx+ny*dy;
      const groove=.001*mix(data.getInt16(a+32,true),data.getInt16(b+32,true),t);
      const v=grid/this.steps*this.repeats*rows-.5;
      left.rubber+=.5*this.deposit((offset+reach)*sign-groove,v);
      right.rubber+=.5*this.deposit((offset-reach)*sign-groove,v);
      const l=sign>0?12:22,r=34-l;
      this.wheel(left,a+l,b+l,t,offset,reach,width,!i);
      this.wheel(right,a+r,b+r,t,-offset,reach,width,!i);
    }
  }
}

const maps=new Map<string,Promise<Surface>>();
/** The grid includes the reduced tread map so map-only playback
 * never requests the WebGL surface textures. */
export function loadSurface(track:Pick<TrackDefinition,'id'|'lengthM'>){
  const id=track.id;
  let promise=maps.get(id);
  if(!promise){
    promise=fetch(driveUrl('/drive/acoustics/'+id+'.srf')).then(async r=>{
      if(!r.ok)throw new Error('Unavailable road sections');
      return new Surface(await r.arrayBuffer(),track.lengthM);
    });
    if(maps.size>=3)maps.delete(maps.keys().next().value!);
    maps.set(id,promise);
    promise.catch(()=>{if(maps.get(id)===promise)maps.delete(id)});
  }
  return promise;
}
