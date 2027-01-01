import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {sampleLapAtTime,vehicleProfiles,type LapFrame} from '../src/model';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {Microphones,type ReplayInput,type SoundFrame} from '../src/audio/signal';
import {Surface,Contact} from '../src/audio/surface';
import {RevCounter} from '../src/audio/powertrain';
import {Kernel} from '../src/audio/kernel';
import {defaultMix} from '../src/audio/mix';

function bytes(path:string){return Uint8Array.from(readFileSync(path)).buffer}
const module=new WebAssembly.Module(bytes('src/audio/engine.wasm'));
const bank=bytes('public/drive/sound/paddock.srb');
const track=tracks.find(t=>t.id==='indy-sport-historic')!;
const surface=new Surface(bytes('public/drive/acoustics/'+track.id+'.srf'),track.lengthM);
const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const row=optimizationRecordFor(track,vehicle,'forward')!;
const {lap}=unpackReplay(Uint8Array.from(gunzipSync(bytes('public'+replayPath(row)))).buffer,track,vehicle,row);
const start=sampleLapAtTime(lap,0);
const input:ReplayInput={track,vehicle,lap,frame:start,baseline:start,showBaseline:true,view:'driver',rate:1};
function point(changes:Partial<ReplayInput>={}){
  return new Microphones(vehicle).sample({...input,...changes},defaultMix,surface);
}

test('gear and angular velocity depend on the current speed and final drive, including direct seeks',()=>{
  for(const car of vehicleProfiles){
    const c=new RevCounter(car);
    const {redline,idle,limits}=c.box;
    const count=car.id==='aeroFormula'?8:car.id==='touringRWD'?6:5;
    assert.equal(limits.length,count);
    assert.equal(c.sample({speedKph:car.maxSpeedKph}).gear,count);
    assert.equal(c.rpm,redline);
    assert.equal(c.sample({speedKph:0}).rpm,idle);
    assert.equal(c.gear,1);
    const short=new RevCounter({...car,maxSpeedKph:.8*car.maxSpeedKph});
    for(let i=0;i<100;i++){
      const speedKph=((i*37)%97+.019)*car.maxSpeedKph*.01;
      c.sample({speedKph});short.sample({speedKph:.8*speedKph});
      assert.equal(short.gear,c.gear);
      assert.ok(Math.abs(short.rpm-c.rpm)<1e-6);
      assert.ok(c.gear>=1&&c.gear<=count&&c.rpm>=idle&&c.rpm<=redline);
    }
  }
});

test('load, scrub, brake, revs, crowds, wall reflections and replay discontinuities follow the lap',()=>{
  const mic=new Microphones(vehicle);
  const at=(t:number)=>({...mic.sample({...input,frame:sampleLapAtTime(lap,t)},defaultMix,surface)});
  const pit=at(0);
  assert.ok(pit.snap&&pit.speed>68&&pit.gas>.95&&pit.brake<.05);
  assert.ok(pit.wallL!==pit.wallR&&pit.crowdL+pit.crowdR>.1);
  assert.ok(!at(.1).snap);
  // Locate the first stop on the actual lap. T1 on this layout is now
  // taken at full power. The former timestamps no longer reach the stop.
  const first=lap.samples.find(s=>s.brakePct>80)!;
  const slow=lap.samples.find(s=>s.timeS>first.timeS&&s.speedKph<155)!;
  assert.ok(first&&slow&&slow.timeS-first.timeS<3);
  const brake=at(first.timeS),turn=at(slow.timeS);
  assert.ok(brake.snap&&brake.brake>.5&&brake.gas===0);
  assert.ok(turn.gear<pit.gear&&turn.speed<pit.speed&&turn.scrub>.83);
  assert.ok(Math.abs(turn.weight)>.8&&turn.scrub>pit.scrub+.5);
  assert.notEqual(turn.bounceR+turn.bounceL,pit.bounceR+pit.bounceL);
  assert.ok(at(3).snap);
  assert.ok(at(lap.lapTimeS-.06).snap);
  assert.equal(at(.02).snap,false);
});

test('stereo baseline separates from the study, pans and shifts pitch with relative velocity',()=>{
  const f={...start,x:0,y:0,elevationM:0,headingRad:0};
  const baseline={...f,x:4,y:-3};
  const full=point({frame:f,baseline});
  assert.ok(full.rivalLevel>.3&&full.rivalPan>.4);
  assert.equal(full.rivalRpm,full.rpm);
  assert.equal(point({frame:f,baseline,showBaseline:false}).rivalLevel,0);
  assert.equal(point({frame:f,baseline:f}).rivalLevel,0);
  assert.equal(point({frame:f,baseline:{...f,y:160}}).rivalLevel,0);
  const over=point({frame:f,baseline:{...baseline,elevationM:20}});
  assert.ok(over.rivalLevel<full.rivalLevel);
  assert.ok(point({frame:f,baseline:{...baseline,headingRad:Math.PI}}).rivalRpm>full.rivalRpm);
  const nose=point({frame:f,baseline,view:'orbit',orbit:{azimuth:Math.PI,elevation:.4,zoom:1}});
  const tail=point({frame:f,baseline,view:'orbit',orbit:{azimuth:0,elevation:.4,zoom:1}});
  assert.ok(nose.rivalPan<0&&tail.rivalPan>0&&nose.exhaust<tail.exhaust);
  assert.ok(point({view:'chase'}).cabin<point({view:'driver'}).cabin);
  assert.ok(point({view:'onboard'}).wind>point({view:'map'}).wind);
});

test('tunnels and bridge decks add reflections on the correct stretch in both directions',()=>{
  const box=new RevCounter(vehicle).box;
  const segments=[
    ['monaco-gp',[1525,1650,1755,1875]],
    ['madrid-gp',[1630,1660,4090,4130,4175]],
    ['miami-gp',[3535,3571]],
    ['monza-gp',[3627]],
    ['suzuka-gp',[2559]],
  ] as const;
  for(const [id,stations] of segments){
    const road=tracks.find(t=>t.id===id)!;
    const field=new Surface(bytes('public/drive/acoustics/'+id+'.srf'),road.lengthM);
    function reflections(front:number,reverse=false){
      const left=new Contact(),right=new Contact();
      // These coefficients depend on the front axle's longitudinal
      // station only. Hold it fixed as the chassis flips.
      const frame={...start,canonicalSM:front+(reverse?1:-1)*box.halfBase};
      field.sample(frame,box,reverse?'reverse':'forward',left,right);
      return [left.reflection,right.reflection];
    }
    for(const station of stations){
      const f=reflections(station),r=reflections(station,true);
      assert.ok(Math.min(...f)>=.44,id+' at '+station+' m '+f);
      assert.ok(Math.abs(f[0]-r[1])+Math.abs(f[1]-r[0])<1e-6);
    }
    if(id==='suzuka-gp'){
      // The same X/Y at 130R is open to the sky.
      assert.ok(Math.min(...reflections(4932))<.3);
    }
  }
});

test('all venues carry matching sections, real tyre footprints distinguish paint, rib, gravel, and opposite travel',()=>{
  for(const t of tracks){
    const buf=bytes('public/drive/acoustics/'+t.id+'.srf');
    new Surface(buf,t.lengthM);
    assert.throws(()=>new Surface(buf,t.lengthM+1));
    assert.throws(()=>new Surface(buf.slice(0,-1),t.lengthM));
  }
  // Straight section. A five metre half-width with a raised one metre
  // kerb on the circuit left, 1.4 m painted apron and 2 m gravel trap.
  const header=20+48*32;
  const grid=new ArrayBuffer(header+34*8);
  const view=new DataView(grid);
  view.setUint32(0,0x53524632);view.setUint32(4,8,true);
  view.setUint32(8,16,true);view.setFloat32(12,16,true);
  view.setUint32(16,1,true);
  // Deposit increases leftwards across the test surface.
  for(let i=0;i<48*32;i++)view.setUint8(20+i,(i%48)*5);
  for(let i=0;i<8;i++){
    const p=header+i*34;
    view.setFloat32(p,i*2,true);view.setInt16(p+10,32767,true);
    for(const offset of [p+12,p+22]){
      view.setUint16(offset,500,true);
      view.setUint16(offset+6,1300,true);
      view.setUint8(offset+5,128);
    }
    view.setUint8(p+14,100);view.setUint8(p+15,7);view.setUint8(p+16,10);
    view.setUint8(p+17,183);view.setUint8(p+20,255);
  }
  const s=new Surface(grid,16);
  const {box}=new RevCounter(vehicle);
  const left=new Contact(),right=new Contact();
  function read(y:number,reverse=false){
    const f={x:8,y,canonicalSM:8,headingRad:reverse?Math.PI:0} as LapFrame;
    s.sample(f,box,reverse?'reverse':'forward',left,right);
  }
  read(0);assert.equal(left.rib+right.rib+left.paint+right.paint,0);
  assert.ok(left.rubber>right.rubber);
  const forward=left.rubber;
  read(0,true);assert.ok(Math.abs(right.rubber-forward)<1e-5);
  read(3.92);assert.ok(left.paint>.8&&left.rib===0);
  read(4.62);assert.ok(left.rib>.99&&left.loose===0&&right.rib===0);
  read(4.62,true);assert.ok(right.rib>.99&&left.rib===0&&right.audience===1);
  read(5.71);assert.equal(left.loose+left.rib,0);
  read(7.55);assert.ok(left.gravel>.99&&left.loose>.99);
  read(0);assert.equal(left.gravel+left.loose,0);
});

function capture(frame:SoundFrame,hz=48000,n=Math.round(.24*hz)){
  const kernel=new Kernel({module,bank},hz);
  kernel.update(frame);
  const left=new Float32Array(n),right=new Float32Array(n);
  kernel.process(left,right);
  return {left,right,kernel};
}
function rms(x:Float32Array){
  let power=0;for(const v of x)power+=v*v;
  return Math.sqrt(power/x.length);
}
const mute={...defaultMix,motor:0,contact:0,air:0,opponent:0};

test('the yard of bricks reaches each axle on the audio clock between updates, forward and reverse',()=>{
  const f={...start,canonicalSM:track.lengthM-5,speedMps:50};
  const p=point({frame:f});
  assert.ok(p.frontJoint>0);
  assert.ok(Math.abs(p.rearJoint-p.frontJoint-3.6/50)<1e-6);
  const back=point({frame:{...f,canonicalSM:5+7*.1306},lap:{...lap,direction:'reverse'}});
  assert.ok(Math.abs(back.frontJoint-p.frontJoint)<1e-6);
  const quick=point({frame:f,rate:2});
  assert.equal(quick.frontJoint,p.frontJoint*.5);
  const generic=point({frame:f,track:tracks.find(t=>t.id==='cota-gp')!});
  assert.equal(generic.frontJoint,1);
  assert.equal(generic.rearJoint,1);
  const mix={...mute,contact:85};
  const {left}=capture({...p,mix});
  const plain=capture({...p,frontJoint:1,rearJoint:1,mix}).left;
  const gap=left.map((x,i)=>x-plain[i]);
  const impact=(at:number)=>rms(gap.subarray(Math.round(at*48000),Math.round((at+.018)*48000)));
  assert.equal(impact(0),0);
  assert.ok(impact(p.frontJoint)>.014&&impact(p.rearJoint)>.014);
  assert.ok(impact(.207)<.006);
  assert.ok(p.rubberL>0&&p.rubberR>0);
  const smooth=capture({...p,mix,frontJoint:1,rearJoint:1,rubberL:.46,rubberR:.46}).left;
  const rough=capture({...p,mix,frontJoint:1,rearJoint:1,rubberL:.05,rubberR:.05}).left;
  assert.ok(rms(rough)>rms(smooth)*1.15);
});

test('sample rates, stereo headroom, invalid banks, fixed memory and stalled render protection',()=>{
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  assert.throws(()=>new Kernel({module,bank:bank.slice(0,-1)},48000));
  assert.throws(()=>new Kernel({module,bank:new ArrayBuffer(1048577)},48000));
  assert.throws(()=>new Kernel({module,bank},1200));
  const bad=bank.slice(0);
  new DataView(bad).setUint32(20,0xffffffff,true);
  assert.throws(()=>new Kernel({module,bank:bad},48000));
  const loud={...point(),mix:{master:100,motor:100,contact:100,air:100,opponent:100,muted:false},
    brake:1,scrub:1,looseL:1.62,kerbR:1,rivalLevel:1,rivalRpm:9542,rivalLoad:1,weight:1};
  for(const hz of [8000,32000,44100,48000,96000,192000]){
    const {left,right,kernel}=capture(loud,hz);
    for(const out of [left,right]){
      assert.ok(rms(out)>.05&&out.every(x=>Math.abs(x)<.97));
    }
    assert.notDeepEqual(left,right);
    const x=new Float32Array(Math.ceil(.46*hz)),y=new Float32Array(x.length);
    kernel.process(x,y);
    assert.ok(rms(x.subarray(-150))<.00001&&rms(y.subarray(-150))<.00001);
  }
});

test('long rendering frames keep the engine audible, while a stalled replay still fades out',()=>{
  const hz=48000;
  const kernel=new Kernel({module,bank},hz);
  const packet=point();
  function render(duration:number){
    const left=new Float32Array(Math.round(hz*duration));
    kernel.process(left,new Float32Array(left.length));
    return rms(left.subarray(-1200));
  }
  // A cold scene can take several slow frames to settle after a camera change.
  for(const gap of [.29,.47,.59,.51,.62,.38]){
    kernel.update(packet);
    assert.ok(render(gap)>.015,'heard a dropout with '+gap+' seconds between frames');
    packet.snap=false;
  }
  assert.ok(render(1.15)<.00001);
  for(let i=0;i<90;i++){
    kernel.update(packet);
    render(1/60);
  }
  // Once scheduling recovers, the short safety timeout is back.
  assert.ok(render(.57)<.00001);
});

test('isolated throttle, pads, lateral scrub, wind, stands, road teeth and the rival have independent outputs',()=>{
  const p=point();
  const measure=(edits:Partial<SoundFrame>,mix:Partial<typeof mute>)=>
    rms(capture({...p,...edits,mix:{...mute,...mix}}).left);
  assert.equal(measure({},{}),0);
  assert.equal(measure({},{opponent:100}),0);
  assert.ok(measure({rivalLevel:.8,rivalLoad:.6,rivalRpm:9750},{opponent:100})>.03);
  assert.ok(measure({gas:1},{motor:100})>measure({gas:0},{motor:100})*1.5);
  const base={speed:26,brake:0,scrub:0,spin:0};
  const road=measure(base,{contact:100});
  assert.ok(road>.005);
  for(const variant of [{scrub:1},{spin:1},{brake:1},{kerbL:1},{looseL:1.62}]){
    assert.ok(measure({...base,...variant},{contact:100})>road*1.14,JSON.stringify(variant));
  }
  assert.ok(measure({wind:0,crowdL:1},{air:100})>.01);
  assert.ok(measure({wind:1,crowdL:0,crowdR:0},{air:100})>.01);
  assert.equal(measure({speed:0,wind:0,crowdL:0,crowdR:0},{air:100}),0);
  const signatures=vehicleProfiles.map(car=>capture({...p,profile:new RevCounter(car).box.index,
    mix:{...mute,motor:95}}).left.slice(128,256));
  assert.notDeepEqual(signatures[0],signatures[1]);
  assert.notDeepEqual(signatures[1],signatures[2]);
});
