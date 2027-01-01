import type {ReplayInput} from './signal';
import type {SoundEngine} from './engine';
import type {WatchLevels} from './meter';
import {audible,type Mix} from './mix';

export type AudioStatus='idle'|'loading'|'active'|'blocked'|'error';

async function start(context:AudioContext,signal:AbortSignal,failed:()=>void){
  const mod=await import('./engine');
  if(signal.aborted)throw new Error('Playback was closed');
  return mod.createSoundEngine(context,signal,failed);
}

/** Only an explicit play or unmute gesture calls unlock. Switching views
 * keeps the same graph and playback clock. Do not allocate a context on
 * mount, during a silent session, on a seek, or while navigating a link. */
export class AudioSession {
  private context?:AudioContext;
  private engine?:SoundEngine;
  private controller?:AbortController;
  private timer?:ReturnType<typeof setTimeout>;
  private blocked?:ReturnType<typeof setTimeout>;
  private running=false;
  private hidden=false;
  private buffering=false;
  private input?:ReplayInput;
  private settings?:Mix;
  private enabled=false;
  private status:AudioStatus='idle';

  constructor(private readonly notify:(s:AudioStatus)=>void,private readonly build=start){}

  watchLevels:WatchLevels=display=>{
    if(this.status!=='active')return;
    // A host with partial Web Audio support can still play sound.
    try{return this.engine?.watchLevels(display)}catch{return}
  };

  private publish(next:AudioStatus){
    if(this.status!==next){this.status=next;this.notify(next)}
  }
  private push(){
    const context=this.context;
    if(this.buffering||!this.running||!this.enabled||!this.input||!this.settings||context?.state!=='running'||!this.engine)return;
    try{
      this.engine.update(this.input,this.settings);
      this.publish('active');
    }catch{this.failed(context)}
  }
  private failed=(context:AudioContext)=>{
    if(this.context!==context)return;
    this.dispose();
    this.publish('error');
  };
  unlock(){
    if(this.hidden)return;
    if(this.context?.state==='closed')this.release();
    clearTimeout(this.timer);
    this.running=true;
    if(!this.context){
      try{
        const Audio=window.AudioContext??(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
        if(!Audio)throw new Error('Web Audio unavailable');
        const context=this.context=new Audio({latencyHint:'interactive'});
        const source=this.controller=new AbortController();
        this.publish('loading');
        const fail=()=>this.failed(context);
        this.build(context,source.signal,fail).then(engine=>{
          if(this.context!==context){engine.dispose();return}
          this.engine=engine;
          this.push();
        },fail);
        context.onstatechange=()=>{
          if(context!==this.context)return;
          if(!this.running){
            if(context.state==='running'&&!this.timer)this.suspend(context);
            return;
          }
          if(context.state==='running'){
            if(this.status!=='active')this.push();
          }
          else this.publish('blocked');
        };
      }catch{
        this.release();this.publish('error');return;
      }
    }
    const context=this.context;
    // Safari requires resume() on the original event stack. Never wait
    // for dynamic import, audio assets, or a React render before calling it.
    if(context.state!=='running'){
      this.publish('loading');
      clearTimeout(this.blocked);
      const check=()=>{
        if(this.context===context&&this.running&&context.state!=='running')this.publish('blocked');
      };
      this.blocked=setTimeout(check,1400);
      try{context.resume().then(()=>{
        if(context!==this.context)return;
        if(!this.running&&!this.timer)this.suspend(context);
        else if(this.status!=='active')this.push();
      },check)}
      catch{check()}
    }
  }
  update(input:ReplayInput,settings:Mix,playing:boolean,buffering=false){
    const holding=this.buffering;
    this.enabled=playing&&audible(settings);
    this.buffering=buffering;
    this.input=input;this.settings=settings;
    if(!this.enabled||this.hidden)this.pause();
    else if(!buffering)this.push();
    else if(!holding&&this.running){
      // Mute the frozen car but keep the context unlocked by the Play
      // gesture. The first fresh pose restores gain and resets the mixer.
      this.engine?.pause();
      if(this.status==='active')this.publish('loading');
    }
  }
  private suspend(context:AudioContext){
    if(context.state!=='running')return;
    void context.suspend().then(()=>{
      // A second play may arrive between calling suspend() and the
      // browser actually changing state, particularly on iOS.
      if(this.running&&this.context===context&&context.state==='suspended')this.unlock();
    },()=>{});
  }
  private pause(){
    const context=this.context;
    if(!this.running||!context){
      if(!this.enabled)this.publish('idle');
      return;
    }
    this.running=false;
    this.engine?.pause();
    clearTimeout(this.blocked);
    // Let the master ramp close before stopping the audio clock completely.
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>{
      this.timer=undefined;
      if(!this.running&&context===this.context)this.suspend(context);
    },95);
    this.publish('idle');
  }
  visibility(hidden:boolean){
    if(this.hidden===hidden)return;
    this.hidden=hidden;
    if(hidden)this.pause();
    else if(this.enabled&&this.context){
      this.unlock();
      if(this.status!=='active')this.push();
    }
  }
  private release(){
    clearTimeout(this.timer);clearTimeout(this.blocked);
    this.timer=this.blocked=undefined;
    this.controller?.abort();
    this.controller=undefined;
    this.engine?.dispose();this.engine=undefined;
    const context=this.context;
    this.running=false;
    this.context=undefined;
    if(context){
      context.onstatechange=null;
      if(context.state!=='closed')void context.close().catch(()=>{});
    }
  }
  dispose(){
    this.release();
    this.buffering=false;
    this.enabled=false;
    this.input=undefined;
    this.settings=undefined;
  }
}
