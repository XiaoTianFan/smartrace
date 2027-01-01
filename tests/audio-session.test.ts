import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AudioSession,type AudioStatus} from '../src/audio/session';
import {monitorOutput} from '../src/audio/meter';
import type {SoundEngine} from '../src/audio/engine';
import type {ReplayInput} from '../src/audio/signal';
import {defaultMix as mix} from '../src/audio/mix';

const input={} as ReplayInput;
const off={...mix,muted:true};
const turns=()=>new Promise<void>(resolve=>setImmediate(resolve));

function harness(){
  const events:AudioStatus[]=[];
  const deliveries:ReplayInput[]=[];
  const actions:string[]=[];
  const controllers:AbortSignal[]=[];
  let context!:Fake;
  let block=false;
  class Fake {
    state:AudioContextState='suspended';
    onstatechange?:()=>void;
    constructor(){actions.push('open');context=this}
    async resume(){
      actions.push('resume');
      if(block)throw new Error('NotAllowedError');
      this.state='running';this.onstatechange?.();
    }
    async suspend(){actions.push('suspend');this.state='suspended';this.onstatechange?.()}
    async close(){actions.push('close');this.state='closed'}
  }
  Object.assign(globalThis,{window:{AudioContext:Fake}});
  const voice:SoundEngine={
    watchLevels(callback){actions.push('observe');callback(.72,.38);return ()=>{actions.push('unobserve')}},
    update(frame){deliveries.push(frame)},
    pause(){actions.push('fade')},
    dispose(){actions.push('dispose')},
  };
  let fail=()=>{};
  let build:()=>Promise<SoundEngine>=async()=>voice;
  const session=new AudioSession(v=>events.push(v),(_c,signal,error)=>{
    controllers.push(signal);fail=error;
    return build();
  });
  return {session,events,deliveries,actions,voice,controllers,
    get context(){return context},set block(value:boolean){block=value},get fail(){return fail},
    set build(value:()=>Promise<SoundEngine>){build=value},
  };
}

test('a graphics switch fades frozen sound and resumes on the displayed pose without unlocking twice',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {session,events,deliveries,actions}=harness();
  const after:ReplayInput={...input,view:'onboard'};
  session.unlock();session.update(input,mix,true);await turns();
  assert.equal(events.at(-1),'active');
  session.update(input,mix,true,true);
  session.update(after,mix,true,true);
  t.mock.timers.tick(3000);
  assert.equal(events.at(-1),'loading');
  assert.deepEqual(deliveries,[input]);
  assert.deepEqual(actions,['open','resume','fade']);
  session.update(after,mix,true,false);
  assert.equal(events.at(-1),'active');
  assert.deepEqual(deliveries,[input,after]);
  assert.deepEqual(actions,['open','resume','fade']);
  session.dispose();
});

test('Play while loading is silent through audio initialization and can still be cancelled',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {session,events,deliveries,actions}=harness();
  session.update(input,mix,false,true);
  session.unlock();
  session.update(input,mix,true,true);
  await turns();
  assert.deepEqual(deliveries,[]);
  assert.deepEqual(actions,['open','resume']);
  session.update(input,mix,true,false);
  assert.deepEqual(deliveries,[input]);
  assert.equal(events.at(-1),'active');
  session.update(input,mix,true,true);
  session.update(input,mix,false,true);
  t.mock.timers.tick(100);
  session.update(input,mix,false,false);
  assert.deepEqual(deliveries,[input]);
  assert.equal(actions.at(-1),'suspend');
  assert.equal(events.at(-1),'idle');
  session.dispose();
});

test('stereo levels follow the post-fader peak and unmount without disturbing the session',async t=>{
  t.mock.timers.enable({apis:['setInterval']});
  const {session,actions}=harness();
  assert.equal(session.watchLevels(()=>{}),undefined);
  assert.deepEqual(actions,[]);
  session.unlock();session.update(input,mix,true);await turns();
  let levels:number[]=[];
  const display=(l:number,r:number)=>{levels=[l,r]};
  const stop=session.watchLevels(display);
  assert.deepEqual(levels,[.72,.38]);
  stop?.();
  assert.equal(actions.at(-1),'unobserve');
  session.dispose();

  let sample=1,splits=0,channels=0,connected=false;
  const split={
    connect(_node:unknown,index:number){assert.equal(index,splits++)},
    disconnect(){connected=false},
  };
  const context={sampleRate:48000,
    createChannelSplitter:(n:number)=>{assert.equal(n,2);return split},
    createAnalyser(){
      const channel=channels++;
      return {fftSize:0,getFloatTimeDomainData(buffer:Float32Array){
        assert.equal(buffer.length,4096);
        buffer.fill(0);buffer[319]=channel===0?sample:sample*.1;
      }};
    }};
  const gain={connect(s:unknown){assert.equal(s,split);connected=true},
    disconnect(s:unknown){assert.equal(s,split)}};
  const disconnect=monitorOutput(context as unknown as AudioContext,gain as unknown as GainNode,display);
  t.mock.timers.tick(50);
  assert.equal(connected,true);assert.equal(splits,2);
  assert.equal(levels[0],1);assert.ok(Math.abs(levels[1]-28/48)<1e-5);
  sample=0;
  t.mock.timers.tick(50);
  assert.equal(levels[0],.975);
  disconnect();
  assert.equal(connected,false);
  t.mock.timers.tick(150);
  assert.equal(levels[0],.975);
});

test('only a gesture creates audio, muted playback is cold and switching views reuses the graph',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {session,actions,deliveries,events}=harness();
  session.update(input,mix,false);
  session.update(input,off,true);
  session.update(input,mix,true);
  assert.deepEqual(actions,[]);
  session.unlock();
  assert.deepEqual(actions,['open','resume']);
  await turns();
  assert.equal(events.at(-1),'active');
  assert.deepEqual(deliveries,[input]);
  const chase:ReplayInput={...input,view:'chase'};
  session.update(chase,mix,true);
  assert.equal(deliveries.at(-1),chase);
  session.update(input,off,true);
  t.mock.timers.tick(44);
  session.unlock();
  session.update(input,mix,true);
  t.mock.timers.tick(120);
  assert.deepEqual(actions,['open','resume','fade']);
  session.visibility(true);
  session.update(chase,mix,true);
  assert.equal(deliveries.at(-1),input);
  t.mock.timers.tick(100);
  assert.equal(actions.at(-1),'suspend');
  session.visibility(false);
  await turns();
  assert.equal(deliveries.at(-1),chase);
  assert.equal(events.at(-1),'active');
  session.update(chase,mix,false);
  t.mock.timers.tick(100);
  session.visibility(true);session.visibility(false);
  assert.equal(actions.at(-1),'suspend');
  assert.equal(actions.filter(s=>s==='open').length,1);
  session.dispose();
  assert.deepEqual(actions.slice(-2),['dispose','close']);
});

test('a resume denied by the browser is recoverable. A mixer error never stops lap playback',async()=>{
  const h=harness(),s=h.session;
  h.block=true;
  s.unlock();s.update(input,mix,true);await turns();
  assert.equal(h.events.at(-1),'blocked');
  assert.equal(h.deliveries.length,0);
  h.block=false;
  s.unlock();s.update(input,mix,true);await turns();
  assert.equal(h.events.at(-1),'active');
  const old=h.fail;
  old();
  assert.equal(h.events.at(-1),'error');
  assert.ok(h.controllers[0].aborted);
  s.unlock();s.update(input,mix,true);await turns();
  old();
  assert.equal(h.events.at(-1),'active');
  assert.equal(h.actions.filter(a=>a==='open').length,2);
  h.voice.update=()=>{throw new Error('lost port')};
  assert.doesNotThrow(()=>s.update(input,mix,true));
  assert.equal(h.events.at(-1),'error');
  s.update(input,off,true);
  assert.equal(h.events.at(-1),'idle');
  s.dispose();
});

test('closing or pausing during a slow bank download cannot start a stale voice',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const close of [true,false]){
    const h=harness(),s=h.session;
    let done!:(voice:SoundEngine)=>void;
    h.build=()=>new Promise(resolve=>done=resolve);
    s.unlock();s.update(input,mix,true);
    if(close)s.dispose();
    else s.update(input,mix,false);
    done(h.voice);
    await turns();
    t.mock.timers.tick(110);
    assert.deepEqual(h.deliveries,[]);
    assert.ok(!h.events.includes('active'));
    if(close){
      assert.ok(h.controllers[0].aborted);
      assert.deepEqual(h.actions.slice(-2),['close','dispose']);
    }else{
      assert.equal(h.context.state,'suspended');
      s.unlock();s.update(input,mix,true);
      await turns();
      assert.equal(h.events.at(-1),'active');
      s.dispose();
    }
  }
});

test('a second Play recovers when the preceding asynchronous suspend completes late',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const h=harness(),s=h.session;
  s.unlock();s.update(input,mix,true);await turns();
  let finish!:()=>void;
  h.context.suspend=()=>new Promise(resolve=>{finish=()=>{
    h.context.state='suspended';h.context.onstatechange?.();resolve();
  }});
  s.update(input,mix,false);t.mock.timers.tick(115);
  s.unlock();s.update(input,mix,true);
  finish();await turns();
  assert.equal(h.context.state,'running');
  assert.equal(h.events.at(-1),'active');
  s.dispose();
});

test('unsupported audio and failed bank requests leave the scene usable and allow a clean retry',async()=>{
  const h=harness(),s=h.session;
  const win=globalThis.window;
  Object.assign(globalThis,{window:{}});
  s.unlock();s.update(input,mix,true);
  assert.equal(h.events.at(-1),'error');
  Object.assign(globalThis,{window:win});
  h.build=async()=>{throw new Error('offline')};
  s.unlock();s.update(input,mix,true);await turns();
  assert.equal(h.events.at(-1),'error');
  assert.equal(h.context.state,'closed');
  h.build=async()=>h.voice;
  s.unlock();s.update(input,mix,true);await turns();
  assert.equal(h.events.at(-1),'active');
  s.dispose();
});
