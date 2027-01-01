import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {hasDeployment,wingStatus} from '../src/lib/wingStatus';
import {driverChoices} from '../src/lib/driverSections';
import {paceProfile,profileErrors,type Channel,type QualifyingBand} from '../src/lib/paceProfile';
import {roadPosition} from '../src/lib/roadPosition';
import {QualifyingProfile} from '../src/components/QualifyingProfile';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {simulateLap} from '../src/model/engine';
import profiles from '../src/data/qualifying-curves.json';

test('interval errors respect the lap seam, masked wheel readings and the scale of each channel',()=>{
  const c=[4,1,2,3],observed=[1,0,2,3],peers=[10,20,30,40];
  assert.deepEqual(profileErrors(c,observed,0,4,'speed',peers),
    {count:4,mean:1,maximum:3,where:0,peer:2.5});
  assert.deepEqual(profileErrors(c,observed,3,2,'gear',peers),
    {count:3,mean:4/3,maximum:3,where:4,peer:(.4+.1+.2)/3});
  assert.deepEqual(profileErrors(c,[null,-1,null,2],-1,2,'turning'),
    {count:2,mean:1.5,maximum:2,where:1,peer:undefined});
  assert.equal(profileErrors(c,[null,null,null,null],-1,2,'speed'),undefined);
});

test('every visible field chart has independent lap comparisons at the same stations',()=>{
  for(const ref of Object.values(profiles) as QualifyingBand[]){
    for(const channel of ['speed','throttle','gear','turning','braking','wing'] as Channel[]){
      const other=ref.peerGap?.[channel];
      if(!ref[channel]){assert.equal(other,undefined);continue;}
      assert.equal(other?.length,ref[channel]![0].length);
      assert.ok(other!.every(x=>Number.isSafeInteger(x)&&x>=0)&&other!.some(x=>x>0));
    }
  }
});

test('Yas study counts the real lane observations once, including across the start, and updates the driver view',()=>{
  const t=tracks.find(t=>t.id==='yas-marina-gp')!;
  const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const stock=optimizationRecordFor(t,car,'forward')!.setup;
  const lap=simulateLap(t,car,stock);
  const r=roadPosition(lap,2025)!;
  const all=r.usage(0,264,264,2),a=r.usage(-20,75,264,2),b=r.usage(55,189,264,2);
  assert.equal(all.observations,148);
  assert.equal(all.hits,133);
  assert.equal(a.observations+b.observations,all.observations);
  assert.equal(a.hits+b.hits,all.hits);
  assert.ok(all.nearPct>10&&all.nearPct<90);
  const props={lap,stock,vehicle:car,year:'2023–25',length:t.lengthM,progress:0,onSeek:()=>{}};
  const full=renderToStaticMarkup(createElement(QualifyingProfile,props));
  assert.ok(full.includes('Among drivers')&&full.includes('Largest gap')&&full.includes('Lane matches'));
  const wheel=renderToStaticMarkup(createElement(QualifyingProfile,{
    ...props,paceTarget:{year:2024,channel:'wheel'},paceSection:'T6'}));
  assert.ok(!wheel.includes('Among drivers')&&wheel.includes('Visible wheel'));
});

test('DRS uses actual pre-2026 switch data and the candidate deployment ramps',()=>{
  let total=0,drivers=0;
  for(const [layout,ref] of Object.entries(profiles) as [string,QualifyingBand][]){
    const newer=layout.endsWith('-2026');
    assert.equal(Boolean(ref.wing),!newer);
    const lap={trackId:layout.replace(/-2026$/,''),vehicleId:'aeroFormula',direction:'forward' as const};
    for(const driver of driverChoices(lap,newer)){
      assert.equal(!!driver.wing,!newer);
      if(!newer){
        drivers++;
        assert.equal(driver.wing!.length,ref.speed[0].length);
        assert.ok(driver.wing!.some(v=>v===100)&&driver.wing!.some(v=>v===0));
      }
    }
    if(!newer){
      total+=ref.count;
      assert.ok(ref.wing!.every(series=>series.length===ref.speed[0].length&&series.every(v=>v>=0&&v<=100)));
    }
  }
  assert.equal(total,289);
  // The 19 additions with DRS-era racing each have a guide and a check.
  // Madrid's sole reference is from 2026, after DRS was retired.
  assert.equal(drivers,18+2*19);
  const t=tracks.find(t=>t.id==='yas-marina-gp')!;
  const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const stock=optimizationRecordFor(t,car,'forward')!.setup;
  const lap=simulateLap(t,car,stock);
  assert.ok(hasDeployment(lap,car));
  assert.equal(wingStatus(lap,car,1880,t.lengthM),1);
  assert.equal(wingStatus(lap,car,2550,t.lengthM),0);
  assert.equal(wingStatus(lap,car,2400,t.lengthM),.5);
  const closed={...car,straightDownforceReduction:0,straightDragReduction:0};
  assert.ok(!hasDeployment(lap,closed));
  const n=profiles['yas-marina-gp'].speed[0].length;
  const line=paceProfile(lap,car,t.lengthM,'wing',n);
  assert.equal(line[Math.round(1880/t.lengthM*n)],100);
  assert.ok(paceProfile(lap,closed,t.lengthM,'wing',n).every(v=>v===0));
  const props={lap,stock,vehicle:car,year:'2023–25',length:t.lengthM,progress:.35,onSeek:()=>{}};
  const render=(year:number)=>renderToStaticMarkup(createElement(QualifyingProfile,{
    ...props,paceTarget:{year,channel:'wing'},paceSection:'T6'}));
  assert.ok(render(2024).includes('DRS open shows'));
  assert.ok(!render(2026).includes('DRS open'));
});
