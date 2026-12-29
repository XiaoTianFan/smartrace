/** A frame contains new model or texture bytes plus a linear draw list.
 * Static data lives in the worker between frames. One frame in flight
 * keeps seeking and camera changes from building a backlog. */
import type {Raster} from './portableRenderer';

const enum Op {Copy,Upload,Zero,Image,Begin,Sky,Bind,Bounds,Draw,Shadow,Cast}
export type Packet={
  words:Uint32Array;
  uploads:Uint8Array<ArrayBuffer>[];
  heap:number;output:number;width:number;height:number;
};
export type Job=WebAssembly.Module|Packet;
export type Presented={pixels:Uint8ClampedArray<ArrayBuffer>;width:number;height:number};

export class Commands{
  private words=new Uint32Array(16384);
  private uploads:Packet['uploads']=[];
  private at=0;
  readonly api:Raster;
  constructor(module:Raster){
    // Layout queries are pure arithmetic and run locally. All calls
    // that access memory are executed on the other side of the channel.
    this.api={
      ...module,
      bounds:(...p)=>this.emit(Op.Bounds,...p),
      updateImage:(...p)=>this.emit(Op.Image,...p),
      begin:(...p)=>this.emit(Op.Begin,...p),
      background:()=>this.emit(Op.Sky),
      bind:(...p)=>this.emit(Op.Bind,...p),
      draw:(...p)=>{this.emit(Op.Draw,...p);return 0},
      shadowMap:(...p)=>this.emit(Op.Shadow,...p),
      cast:(...p)=>this.emit(Op.Cast,...p),
    };
  }
  private reserve(count:number){
    if(this.at+count>this.words.length){
      const next=new Uint32Array(Math.max(this.words.length*2,this.at+count));
      next.set(this.words);this.words=next;
    }
  }
  private emit(...params:number[]){
    this.reserve(params.length);
    this.words.set(params,this.at);
    this.at+=params.length;
  }
  zero(offset:number,length:number){this.emit(Op.Zero,offset,length)}
  copy(offset:number,view:ArrayBufferView<ArrayBuffer>){
    if(view.byteLength>8192){
      // The upload is always a fresh staging buffer owned by this frame.
      this.emit(Op.Upload,offset,this.uploads.length);
      this.uploads.push(new Uint8Array(view.buffer,view.byteOffset,view.byteLength));
    }else{
      const count=view.byteLength/4;
      this.emit(Op.Copy,offset,count);
      this.reserve(count);
      this.words.set(new Uint32Array(view.buffer,view.byteOffset,count),this.at);
      this.at+=count;
    }
  }
  finish(heap:number,output:number,width:number,height:number):Packet{
    const packet={words:this.words.slice(0,this.at),uploads:this.uploads,heap,output,width,height};
    this.at=0;this.uploads=[];
    return packet;
  }
}

export function runFrame(api:Raster,{words:w,uploads,heap,output,width,height}:Packet):Presented{
  const more=heap-api.memory.buffer.byteLength;
  if(more>0)api.memory.grow(Math.ceil(more/65536));
  const buffer=api.memory.buffer;
  const bytes=new Uint8Array(buffer),ints=new Uint32Array(buffer);
  let i=0;
  while(i<w.length){
    switch(w[i++]){
      case Op.Copy:{
        const dst=w[i++],count=w[i++];
        ints.set(w.subarray(i,i+count),dst/4);
        i+=count;break;
      }
      case Op.Upload:{
        const dst=w[i++],block=uploads[w[i++]];
        bytes.set(block,dst);break;
      }
      case Op.Zero:{
        const dst=w[i++];bytes.fill(0,dst,dst+w[i++]);break;
      }
      case Op.Bounds:api.bounds(w[i++],w[i++],w[i++],w[i++]);break;
      case Op.Image:api.updateImage(w[i++],w[i++],w[i++],w[i++],w[i++],w[i++]);break;
      case Op.Begin:api.begin(w[i++],w[i++],w[i++],w[i++],w[i++],w[i++]);break;
      case Op.Sky:api.background();break;
      case Op.Bind:api.bind(w[i++],w[i++],w[i++],w[i++],w[i++],w[i++],w[i++]);break;
      case Op.Draw:api.draw(w[i++],w[i++],w[i++],w[i++]);break;
      case Op.Shadow:api.shadowMap(w[i++],w[i++],w[i++],w[i++]);break;
      case Op.Cast:api.cast(w[i++],w[i++],w[i++],w[i++]);break;
      default:throw Error('Invalid frame command');
    }
  }
  return {pixels:new Uint8ClampedArray(buffer.slice(output,output+width*height*4)),width,height};
}
