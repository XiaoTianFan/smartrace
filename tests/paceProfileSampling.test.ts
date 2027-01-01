import test from 'node:test';
import assert from 'node:assert/strict';
import {paceProfile,profileErrors} from '../src/lib/paceProfile';
import type {LapResult} from '../src/model/schema';
import {vehicleProfiles} from '../src/model/vehicles';
import fields from '../src/data/qualifying-curves.json';

const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;

// Only the uniformly sampled presentation channels are read by paceProfile.
function ramp(trackId:string,count:number){
  const samples=Array.from({length:count},(_,i)=>{
    const progress=i/count;
    return {progress,speedKph:100+200*progress,throttlePct:100*progress,
      steeringWheelDeg:90-180*progress,brakePct:1};
  });
  return {trackId,direction:'forward',vehicleId:car.id,samples} as LapResult;
}

test('Singapore uses symmetric windows across the timing seam in both Formula eras',()=>{
  const length=4927,count=Math.round(length/20)*20,lap=ramp('singapore-gp',count);
  for(let s=-30;s<=30;s++){
    const sample=lap.samples[(s+count)%count];
    sample.speedKph=200+s;
    sample.throttlePct=50+s;
    sample.steeringWheelDeg=-s;
  }
  // One active brake reading on a shared boundary. Half its distance
  // contributes to each adjacent bin, regardless of pedal pressure.
  lap.samples[count-10].brakePct=75;
  for(const field of [fields['singapore-gp'],fields['singapore-gp-2026']]){
    const n=field.speed[1].length;
    assert.equal(n,246);
    const speed=paceProfile(lap,car,length,'speed',n);
    assert.deepEqual([speed[n-1],speed[0],speed[1]],[180,200,220]);
    assert.equal(paceProfile(lap,car,length,'throttle',n)[0],50);
    assert.equal(paceProfile(lap,car,length,'wheel',n)[0],0);
    const brake=paceProfile(lap,car,length,'braking',n);
    assert.equal(brake[0],2.5);
    assert.equal(brake[n-1],2.5);
    assert.ok(brake.slice(1,-1).every(v=>v===0));
    const source=speed.slice();
    source[n-1]+=9;
    source[0]-=3;
    assert.deepEqual(profileErrors(speed,source,-1,2,'speed'),
      {count:3,mean:4,maximum:9,where:-1,peer:undefined});
  }
});

test('a chart station is independent of the replay spacing and exact metres per bin',()=>{
  for(const [id,length,field] of [
    ['yas-marina-gp',5281,fields['yas-marina-gp']],
    ['madrid-gp',5414,fields['madrid-gp-2026']],
    ['singapore-gp',4927,fields['singapore-gp']],
    ['singapore-gp',4927,fields['singapore-gp-2026']],
  ] as const){
    const count=field.speed[1].length;
    for(const size of [Math.ceil(length/2),length,2*length]){
      const lap=ramp(id,size);
      const speed=paceProfile(lap,car,length,'speed',count);
      assert.equal(speed.length,count);
      // Away from the seam, a linear ramp averages to its exact centre value.
      for(let i=1;i<count;i++)assert.ok(Math.abs(speed[i]-(100+200*i/count))<1e-9,id);
      const gear=paceProfile(lap,car,length,'gear',count);
      assert.ok(gear.every(v=>Number.isInteger(v)&&v>=1&&v<=8));
    }
  }
});
