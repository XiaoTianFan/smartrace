import type {SoundFrame} from './signal';

interface Engine {
  memory:WebAssembly.Memory;
  data():number;
  capacity():number;
  left():number;
  right():number;
  init(size:number,hz:number):number;
  drive(profile:number,gear:number,rpm:number,speed:number,gas:number,brake:number,
    scrub:number,weight:number,spin:number,snap:number):void;
  road(left:number,right:number,ribL:number,ribR:number,gritL:number,gritR:number,
    rubberL:number,rubberR:number,frontJoint:number,rearJoint:number):void;
  venue(standL:number,standR:number,wallL:number,wallR:number,echoL:number,echoR:number):void;
  nearby(level:number,rpm:number,pan:number,gas:number):void;
  listener(cabin:number,wind:number,exhaust:number,distance:number,orientation:number,across:number):void;
  mix(motor:number,tyres:number,air:number,opponent:number):void;
  render(frames:number):void;
}

export interface Program {module:WebAssembly.Module;bank:ArrayBuffer}

/** The worklet, compatibility node and offline audio checks all use the
 * same compiled kernel. The two output buffers never grow or move. */
export class Kernel {
  private readonly dsp:Engine;
  private readonly left:Float32Array;
  private readonly right:Float32Array;
  private readonly workletL:Float32Array;
  private readonly workletR:Float32Array;
  private readonly fallbackL:Float32Array;
  private readonly fallbackR:Float32Array;
  constructor(program:Program,hz:number){
    const {module,bank}=program;
    const dsp=this.dsp=new WebAssembly.Instance(module).exports as unknown as Engine;
    if(bank.byteLength>dsp.capacity())throw new Error('Oversized effects bank');
    new Uint8Array(dsp.memory.buffer,dsp.data(),bank.byteLength).set(new Uint8Array(bank));
    if(!dsp.init(bank.byteLength,hz))throw new Error('Invalid effects bank or sample rate');
    this.left=new Float32Array(dsp.memory.buffer,dsp.left(),2048);
    this.right=new Float32Array(dsp.memory.buffer,dsp.right(),2048);
    this.workletL=this.left.subarray(0,128);
    this.workletR=this.right.subarray(0,128);
    this.fallbackL=this.left.subarray(0,1024);
    this.fallbackR=this.right.subarray(0,1024);
  }
  update(p:SoundFrame){
    const e=this.dsp;
    e.drive(p.profile,p.gear,p.rpm,p.speed,p.gas,p.brake,p.scrub,p.weight,p.spin,+p.snap);
    e.road(p.paintL,p.paintR,p.kerbL,p.kerbR,p.looseL,p.looseR,p.rubberL,p.rubberR,p.frontJoint,p.rearJoint);
    e.venue(p.crowdL,p.crowdR,p.wallL,p.wallR,p.bounceL,p.bounceR);
    e.nearby(p.rivalLevel,p.rivalRpm,p.rivalPan,p.rivalLoad);
    e.listener(p.cabin,p.wind,p.exhaust,p.distance,p.orientation,p.across);
    e.mix(p.mix.motor*.01,p.mix.contact*.01,p.mix.air*.01,p.mix.opponent*.01);
  }
  process(left:Float32Array,right:Float32Array){
    const n=left.length;
    if(n===128||n===1024){
      this.dsp.render(n);
      left.set(n===128?this.workletL:this.fallbackL);
      right.set(n===128?this.workletR:this.fallbackR);
      return;
    }
    for(let start=0;start<n;start+=2048){
      const take=Math.min(n-start,2048);
      this.dsp.render(take);
      for(let j=0;j<take;j++){
        left[start+j]=this.left[j];
        right[start+j]=this.right[j];
      }
    }
  }
}
