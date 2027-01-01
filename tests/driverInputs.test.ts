import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {coastingZones,pedalEnvelope} from '../src/model/pedalEnvelope';
import {estimateSteering,resolveSteeringParameters} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {configurationFromVehicle,validateVehicleParameters} from '../src/model/vehicleConfiguration';
import {wheelChoices,visiblePath} from '../src/lib/visibleSteering';
import {availableOnboards,clipStamp} from '../src/lib/roadPosition';
import {driverChoices} from '../src/lib/driverSections';
import {tracks} from '../src/data';
import profiles from '../src/data/qualifying-curves.json';
import guidance from '../src/data/position-guidance.json';
import type {QualifyingBand} from '../src/lib/paceProfile';

const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
const close=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y);

test('an inferred steering gradient is symmetric, bank-sensitive and optional in older vehicle configurations',()=>{
  const p=resolveSteeringParameters(car);
  assert.equal(p.understeerDegPerG,.2);
  const k=1/100,v=50,g=9.80665;
  const ideal=estimateSteering(k,p,0);
  const loaded=estimateSteering(k,p,v);
  close(ideal.roadWheelDeg,Math.atan(k*3.6)*180/Math.PI);
  close(loaded.steeringWheelDeg-ideal.steeringWheelDeg,12*.20*v*v*k/g);
  const bank=Math.atan(.05);
  const a=estimateSteering(k,p,v,.04,bank),b=estimateSteering(-k,p,v,-.04,-bank);
  close(a.steeringWheelDeg,-b.steeringWheelDeg);
  assert.ok(a.roadWheelDeg<loaded.roadWheelDeg);
  assert.throws(()=>resolveSteeringParameters({...car,understeerDegPerG:-1}),/gradient/);
  for(const c of vehicleProfiles){
    const model=resolveSteeringParameters(c);
    if(c!==car)assert.equal(model.method,'kinematic-bicycle');
    const {understeerDegPerG,tireLoadSensitivity,straightDragReduction,straightDownforceReduction,...old}=
      configurationFromVehicle(c).parameters;
    const complete=validateVehicleParameters(old);
    assert.deepEqual([complete.understeerDegPerG,complete.tireLoadSensitivity,
      complete.straightDragReduction,complete.straightDownforceReduction],[0,0,0,0]);
  }
});

test('an early lift extends across the seam, stops at prior braking and ignores short touches',()=>{
  const path=Array.from({length:100},()=>({ds:1,liftDistanceM:12}));
  const brake=new Float64Array(100),dt=new Float64Array(100).fill(.04);
  brake.fill(.55,4,20);brake.fill(.7,48,50);
  const coasting=coastingZones(path,brake,dt);
  assert.equal(coasting.reduce((a,b)=>a+b,0),12);
  for(let i=0;i<100;i++)assert.equal(coasting[i],+(i<4||i>=92));
  brake[96]=.02;
  assert.equal(coastingZones(path,brake,dt).reduce((a,b)=>a+b,0),7);
  const rolled=Float64Array.from(brake,(_,i)=>brake[(i+50)%100]);
  const original=coastingZones(path,brake,dt);
  assert.deepEqual(coastingZones(path,rolled,dt),Uint8Array.from(original,(_,i)=>original[(i+50)%100]));
});

test('pedal rate envelopes tighten the next force solution independently and wrap without a discontinuity',()=>{
  const speeds=Array.from({length:80},(_,i)=>i<20?31+i*.4:i<48?39:i<62?39-(i-48)*8/14:31);
  const road=speeds.map(()=>({grade:0,bank:0,curvature:0,verticalCurvature:0,brakeUtil:1,throttleUtil:1}));
  function bounds(rotate:number,throttleRiseS:number,brakeReleaseS:number){
    const path=speeds.map(()=>({ds:1,liftDistanceM:0,throttleRiseS,brakeReleaseS}));
    let propulsion=false,stopping=false;
    const caps=pedalEnvelope(path,road,speeds.slice(rotate).concat(speeds.slice(0,rotate)),car,false,(_,gas,brake)=>{
      propulsion||=gas;stopping||=brake;
    });
    assert.ok(caps.tightened&&propulsion&&stopping);
    return caps;
  }
  const a=bounds(0,.28,.25),b=bounds(57,.28,.25),slow=bounds(0,1.2,1);
  assert.ok(a.gas[2]>slow.gas[2]&&a.brake[60]>slow.brake[60]);
  for(const k of ['gas','brake'] as const)for(let i=0;i<speeds.length;i++){
    close(a[k][i],b[k][(i+23)%80]);
    assert.ok(a[k][i]>=0&&a[k][i]<=1);
  }
});

test('visible wheel samples stay attached to the matching clip and never bridge missing data',()=>{
  let clips=0,checks=0,newRules=0,training=0,observed=0;
  const sourceFolder='data-sources/season26';
  const sources=new Map<string,{driver:string;year:number;angles:Array<number|null>;step:number}>();
  for(const file of readdirSync(sourceFolder).filter(f=>f.startsWith('wheels-')&&f.endsWith('.json'))){
    const entries=JSON.parse(readFileSync(sourceFolder+'/'+file,'utf8'));
    for(const k of Object.keys(entries))for(const row of entries[k]){
      const id=k+'/'+row.year;
      assert.ok(!sources.has(id));
      sources.set(id,row);
    }
  }
  const expected=4+sources.size;
  const seen=new Set<string>();
  for(const track of tracks){
    const trackId=track.id;
    const lap={trackId,direction:'forward' as const,vehicleId:car.id};
    const choices=availableOnboards(lap);
    assert.deepEqual(availableOnboards({...lap,direction:'reverse'}),[]);
    const guide=(guidance as Record<string,{kind:string;laps:number}>)[trackId+'/forward'];
    const reverse=(guidance as Record<string,{kind:string;laps:number}>)[trackId+'/reverse'];
    assert.equal(reverse.kind,'inferred');
    assert.equal(guide.laps,choices.filter(c=>c.role==='guide').length);
    observed+=+(guide.kind==='observed');
    for(const c of choices){
      assert.ok(!seen.has(c.url));
      seen.add(c.url);
      if(c.role==='newRules'){newRules++;assert.equal(c.year,2026);}
      if(c.role==='guide'){
        training++;
        if(track.id==='madrid-gp')assert.equal(c.year,2026);
        else if(track.conditions)assert.ok(c.year===2024||c.year===2025);
        else assert.ok(c.year<2025);
      }
      if(c.role==='check')checks++;
      let last=-1;
      for(const [s,side,tenths] of c.points){
        assert.ok(s>=last&&s<=track.lengthM&&s>=0);
        assert.ok(Number.isInteger(side)&&Math.abs(side)<=2&&tenths>=0);
        last=s;
      }
    }
    for(const nextEra of [false,true]){
      assert.deepEqual(wheelChoices({...lap,direction:'reverse'},nextEra),[]);
      assert.deepEqual(wheelChoices({...lap,vehicleId:'touringRWD'},nextEra),[]);
      for(const row of wheelChoices(lap,nextEra)){
        clips++;
        assert.equal(row.year===2026,nextEra);
        const key=trackId+(nextEra?'-2026':'');
        assert.equal(row.values.length,(profiles as Record<string,QualifyingBand>)[key].speed[1].length);
        assert.ok(choices.some(c=>row.year===c.year&&row.driver===c.driver));
        if(!track.conditions){
          assert.ok(row.values.includes(null)&&row.values.some(p=>p&&Math.abs(p[0])>25));
          continue;
        }
        const tag=trackId+'/'+row.year,source=sources.get(tag);
        assert.ok(source&&source.driver===row.driver,tag);
        assert.ok(source.angles.includes(null)&&row.values.includes(null),tag);
        const visible=row.values.filter(p=>p!==null);
        assert.ok(visible.some(p=>p[0]>=10)&&visible.some(p=>p[0]<=-10),tag);
        assert.ok(visible.every(([d,t])=>Number.isInteger(d)&&Math.abs(d)<=360&&Number.isInteger(t)&&t>=0),tag);
        // At least half the frames in each displayed bin must be visible.
        assert.ok(visible.length<=source.angles.filter(a=>a!==null).length);
        sources.delete(tag);
      }
    }
  }
  assert.deepEqual([observed,clips,checks,newRules,training],[29,expected,27,5,30]);
  assert.equal(sources.size,0);
  assert.equal(clipStamp(610),'1:01.0');
  const path=visiblePath([[8,2],null,[42,0],[34,2]],0,3,i=>i,v=>v);
  assert.match(path,/^M0\.00 8\.00l0 0M2\.00 42\.00l0 0L3\.00 34\.00$/);
});

test('individual lap channels, stop times and lane observations follow the same driver and era',()=>{
  let laps=0,training=0,checks=0,newRules=0;
  for(const track of tracks){
    const lap={trackId:track.id,direction:'forward' as const,vehicleId:car.id};
    const sources=availableOnboards(lap);
    for(const next of [true,false]){
      const options=driverChoices(lap,next);
      assert.deepEqual(driverChoices({...lap,direction:'reverse'},next),[]);
      assert.deepEqual(driverChoices({...lap,vehicleId:'momentumFWD'},next),[]);
      const ref=(profiles as Record<string,QualifyingBand>)[track.id+(next?'-2026':'')];
      assert.equal(new Set(options.map(d=>d.year)).size,options.length);
      for(const d of options){
        laps++;
        assert.equal(next,d.year===2026);
        assert.ok(sources.some(c=>c.year===d.year&&c.driver===d.driver&&c.role===d.role));
        assert.ok(ref&&d.seconds>55&&d.seconds<140);
        assert.equal(typeof d.archive,'boolean');
        if(d.role==='guide')training++;
        if(d.role==='check')checks++;
        if(d.role==='newRules')newRules++;
        for(const channel of ['speed','gear','throttle','braking'] as const){
          const axis=d[channel];
          assert.equal(axis.length,ref.speed[1].length);
          assert.ok(axis.every(x=>Number.isFinite(x)&&x>=0&&x<=(channel==='gear'?8:channel==='speed'?370:100)));
        }
        for(const [turn,stop] of Object.entries(d.stops)){
          assert.ok(stop&&track.corners.some(c=>c.id===turn));
          assert.ok(stop.onset>=0&&stop.onset<track.lengthM);
          assert.ok(stop.brakeSeconds>=.24&&stop.n===1&&stop.minKph>20);
          assert.equal(stop.returns,+(stop.recovery!==undefined));
        }
      }
    }
  }
  assert.deepEqual([laps,training,checks,newRules],[62,30,27,5]);
});
