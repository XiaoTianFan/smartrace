import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QualifyingProfile} from '../src/components/QualifyingProfile';
import {QualifyingContext} from '../src/components/QualifyingContext';
import {PositionProfile} from '../src/components/TrackPosition';
import {readReplayLink} from '../src/lib/replayLink';
import {lapBraking} from '../src/lib/paceStops';
import stopTable from '../src/data/qualifying-stops.json';
import {roadPosition,initialCursor} from '../src/lib/roadPosition';
import {tracks} from '../src/data';
import raw from '../src/data/optimized-setups.json';
import fields from '../src/data/qualifying.json';
import profiles from '../src/data/qualifying-curves.json';
import timing from '../src/data/timing-points.json';
import {freshOptimizedStudy,lineSetupsMatch,optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {paceProfile,type Channel,type QualifyingBand} from '../src/lib/paceProfile';
import {sessionFromHash,sessionToHash,validateSession} from '../src/lib/persistence';
import {buildTrackGeometry,simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {auditTrajectory} from '../src/model/optimizationValidation';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import {verifySpatial} from '../scripts/verify-spatial';

const catalog=raw as unknown as OptimizationCatalog;
const yas=tracks.find(t=>t.id==='yas-marina-gp')!;
const formula=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const record=()=>optimizationRecordFor(yas,formula,'forward',catalog)!;

test('each spatial proof identifies a valid two-resolution solution, including alternatives',()=>{
  let alt=0;
  for(const r of catalog.records){
    const t=tracks.find(t=>t.id===r.trackId)!;
    verifySpatial(r,t.lengthM,reason=>assert.fail(r.id+' '+reason));
    const alternative=r.search.spatial!.fastest;
    if(!alternative)continue;
    alt++;
    const car=vehicleProfiles.find(v=>v.id===r.vehicleId)!;
    for(const spacingM of [1,.5]){
      const lap=simulateLap(t,car,alternative.setup,{spacingM});
      assert.ok(Math.abs(lap.lapTimeS-(spacingM===1?alternative.lapTimeS:alternative.validationTimeS))<1e-7);
      const audit=auditTrajectory(t,car,lap,{spacingM});
      assert.equal(audit.passed,true);
      assert.ok(audit.minimumClearanceM>=.25);
    }
  }
  assert.ok(alt>0);
  const broken=structuredClone(record());
  broken.setup.spline!.direction='reverse';
  const errors:string[]=[];
  verifySpatial(broken,yas.lengthM,s=>errors.push(s));
  assert.ok(errors.some(s=>s.includes('layout and direction')));
});

test('Yas racecraft stays in a modern qualifying envelope without hitting a limiter or cutting the road',()=>{
  const line=record().setup;
  const lap=simulateLap(yas,formula,line),p=lap.samples;
  const rolled=(a:number)=>((a%p.length)+p.length)%p.length;
  assert.ok(lap.lapTimeS>80&&lap.lapTimeS<86);
  assert.ok(lap.maxSpeedKph>323&&lap.maxSpeedKph<340);
  assert.ok(lap.maxSpeedKph<formula.maxSpeedKph-10);
  assert.ok(lap.diagnostics.minimumBoundaryClearanceM>=.25);
  let starts=0,brake=0,full=0;
  for(const s of p){
    if(s.throttlePct>=98)full+=s.segmentTimeS;
    if(s.brakePct>1)brake+=s.segmentTimeS;
    if(s.brakePct>=50&&p[rolled(s.index-1)].brakePct<50)starts++;
    assert.ok(!s.throttlePct||!s.brakePct);
  }
  assert.ok(starts>=6);
  assert.ok(full/lap.lapTimeS>.58&&full/lap.lapTimeS<.72);
  assert.ok(brake/lap.lapTimeS>.115&&brake/lap.lapTimeS<.165);
  const t6=p.slice(2320,2565);
  const onset=t6.find(s=>s.brakePct>1)!.trackSM;
  const minimum=Math.min(...t6.map(s=>s.speedKph));
  assert.ok(onset>=2370&&onset<=2430 && minimum>=60 && minimum<=82);
  assert.ok(Math.min(...t6.map(s=>s.longitudinalAccelMps2))<-40);
  const guide=profiles['yas-marina-gp'];
  const speed=paceProfile(lap,formula,yas.lengthM,'speed',guide.speed[1].length);
  const mae=speed.reduce((sum,v,i)=>sum+Math.abs(v-guide.speed[1][i]),0)/speed.length;
  assert.ok(mae<9,'excessive matched-station speed error '+mae);
});

test('the new controls change a spatial line locally, keep pedal and geometric edits separate, and share both directions',()=>{
  const study=freshOptimizedStudy(yas,formula,undefined,catalog);
  const base=study.setupsByDirection.forward.base,edited=study.setupsByDirection.forward.candidate;
  assert.ok(base.spline&&edited.spline);
  assert.ok(lineSetupsMatch(base,edited));
  const baseline=simulateLap(yas,formula,base);
  const trial=(delta:Partial<typeof base.global>)=>{
    edited.corners.T5=delta;
    const lap=simulateLap(yas,formula,edited);
    assert.ok(lap.diagnostics.converged&&lap.diagnostics.minimumBoundaryClearanceM>=.249999);
    assert.ok(!lineSetupsMatch(base,edited));
    return lap;
  };
  const half=trial({throttleUtilization:-.25});
  assert.ok(half.lapTimeS>baseline.lapTimeS+.2);
  assert.equal(half.pathLengthM,baseline.pathLengthM);
  const apex=trial({apexWidth:-.25});
  assert.ok(apex.samples[1325].lineOffsetM<baseline.samples[1325].lineOffsetM-1);
  const earlier=trial({turnInShift:-.1,exitShift:-.1});
  assert.ok(Math.abs(earlier.samples[1300].lineOffsetM-baseline.samples[1300].lineOffsetM)>.25);
  const l=trial({straightBias:1}),r=trial({straightBias:-1});
  assert.ok(l.samples[1940].lineOffsetM-r.samples[1940].lineOffsetM>7);
  assert.ok(Math.abs(l.samples[4500].lineOffsetM-r.samples[4500].lineOffsetM)<1e-6);
  const hash=sessionToHash(study);
  const restored=sessionFromHash(hash,tracks,vehicleProfiles)!;
  for(const direction of ['forward','reverse'] as const){
    const pair=restored.setupsByDirection[direction];
    assert.ok(lineSetupsMatch(pair.candidate,study.setupsByDirection[direction].candidate));
    assert.equal(pair.candidate.spline?.direction,direction);
  }
  const invalid=structuredClone(study);
  invalid.setupsByDirection.reverse.candidate.spline=base.spline;
  assert.throws(()=>validateSession(invalid,tracks,vehicleProfiles),/mismatch/);
});

test('only matching routes display qualifying samples, and every chart has valid ordered quartiles',()=>{
  for(const [key,value] of Object.entries(profiles)){
    const layout=key.replace(/-2026$/,'');
    const track=tracks.find(t=>t.id===layout)!;
    assert.ok(track);
    const ref=value as QualifyingBand;
    assert.ok(ref.count>=4);
    const n=ref.speed[0].length;
    assert.ok(Math.abs(track.lengthM/n-20)<.1);
    for(const channel of ['speed','gear','braking','throttle','turning'] as Channel[]){
      if(channel==='turning'&&!ref.turning){
        assert.equal(layout,'hockenheim-gp');
        assert.equal(ref.turningCount,0);
        continue;
      }
      const [a,b,c]=ref[channel]!;
      assert.equal(a.length,n);assert.equal(b.length,n);assert.equal(c.length,n);
      for(let i=0;i<n;i++)assert.ok(Number.isFinite(b[i])&&a[i]<=b[i]&&b[i]<=c[i]);
    }
  }
  assert.equal(Object.keys(fields).length,47);
  for(const [id,zones] of Object.entries(stopTable)){
    const profile=(profiles as Record<string,QualifyingBand>)[id];
    assert.ok(profile);
    const layout=tracks.find(t=>t.id===id.replace(/-2026$/,''))!;
    for(const [name,event] of Object.entries(zones)){
      assert.ok(layout.corners.some(c=>c.id===name));
      assert.ok(event.n>=Math.max(3,Math.ceil(2*profile.count/3)) && event.n<=profile.count);
      assert.ok(event.brakeSeconds>=.24&&event.onset>=0&&event.onset<layout.lengthM);
      assert.ok(event.lead>0&&event.approachKph>event.minKph);
      for(const [metric,[q1,q3]] of Object.entries(event.bands)){
        const mid=(event as unknown as Record<string,number>)[metric];
        assert.ok(q1<=mid&&mid<=q3);
      }
      if('returns' in event)assert.ok(event.returns*2>event.n&&event.returns<=event.n);
    }
  }
  const lap=simulateLap(yas,formula,record().setup);
  const props={lap,vehicle:formula,length:yas.lengthM,progress:.46,onSeek:()=>{}};
  const chart=renderToStaticMarkup(createElement(QualifyingProfile,{...props,year:'2023–25'}));
  assert.match(chart,/2026/);
  assert.match(chart,/Comparison distance/);
  assert.match(chart,/Track position source/);
  assert.match(chart,/Onboard · 2025 VER/);
  assert.match(chart,/Official F1 onboard/);
  const era=renderToStaticMarkup(createElement(QualifyingProfile,{...props,year:'2026',eraChanged:true,paceSection:'T6'}));
  assert.match(era,/2026 sample only changes/);
  assert.match(era,/6 laps/);
  assert.doesNotMatch(era,/NaN|Infinity/);
  assert.doesNotMatch(chart,/NaN|Infinity/);
  const context=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(context,/Compare by distance/);
  assert.match(context,/Speed at timing points/);
  assert.match(context,/329\.1/);
  assert.match(context,/332\.4/);
  assert.match(context,/Jump to Speed trap at 2362 m/);
  assert.match(context,/330\.3/);
  const newer=renderToStaticMarkup(createElement(QualifyingContext,{...props,paceTarget:{year:2026}}));
  assert.match(newer,/321\.4/);
  assert.doesNotMatch(newer,/332\.4/);
  assert.equal(renderToStaticMarkup(createElement(QualifyingContext,{...props,lap:{...lap,direction:'reverse'}})),'');
});

test('session rankings keep their individual denominators and retain the same GT3 laps',()=>{
  const {sessions:s,station,links}=timing;
  assert.equal(s.yas2026R.finish[0],21);
  assert.equal(s.yas2026R.trap[0],22);
  assert.equal(s.yas2024R.finish[0],19);
  assert.equal(s.yas2025R.trap[2],345.4);
  assert.equal(s.yas2025Q.trap[1],329.1);
  assert.equal(s.GT3.int1[0],69);
  assert.equal(s.GT3.int2[0],69);
  assert.ok(!('trap' in s.GT3));
  assert.equal(Object.keys(links).length,8);
  for(const url of Object.values(links))assert.ok(url.startsWith('https://www.fia.com/'));
  for(const value of Object.values(station))assert.ok(value>=0&&value<yas.lengthM);
  for(const entry of Object.values(s))for(const [,median,fast] of Object.values(entry)){
    assert.ok(median>200&&median<=fast&&fast<360);
  }
});

test('Yas study links address T6 and the two field eras never change the simulated position',()=>{
  const query='?track=yas-marina-gp&car=aeroFormula&at=2395';
  const link=readReplayLink(tracks,{search:query+'&panel=pace&turn=T6',hash:''})!;
  assert.equal(link.paceSection,'T6');
  assert.equal(link.progress*yas.lengthM,2395);
  assert.equal(readReplayLink(tracks,{search:query,hash:''})?.paceSection,undefined);
  assert.equal(readReplayLink(tracks,{search:query+'&panel=pace&turn=invalid',hash:''})?.paceSection,'');
  assert.equal(readReplayLink(tracks,{search:query+'&panel=pace&turn=T6',hash:'#study=abc'}),undefined);
  const lap=simulateLap(yas,formula,link.session.setupsByDirection.forward.candidate);
  const zones=lapBraking(lap,yas.lengthM);
  const measured=stopTable['yas-marina-gp'].T6;
  assert.equal(measured.n,18);
  assert.ok(measured.onset>2405&&measured.onset<2425&&measured.minKph===68);
  const zone=zones.get('T6')!;
  assert.ok(zone.onset>=2390&&zone.onset<=2402&&zone.minKph>65&&zone.minKph<71);
  assert.ok(zone.brakeSeconds>2.47&&zone.brakeSeconds<2.6);
  assert.ok(zone.releaseBeforeMin>.4&&zone.releaseBeforeMin<.6);
  assert.ok(zone.recovery!>3.1&&zone.recovery!<3.5);
  const detail=renderToStaticMarkup(createElement(QualifyingProfile,{
    lap,vehicle:formula,length:yas.lengthM,progress:link.progress,
    year:'2023–25',paceSection:link.paceSection,onSeek:()=>{},
  }));
  assert.ok(detail.includes('Go to brake point · '+Math.round(zone.onset)+' m'));
  assert.match(detail,/2414 m/);
  assert.match(detail,/3\.52 s/);
  const cursor=initialCursor(lap,yas.lengthM,264,link.progress,link.paceSection);
  assert.ok(Math.abs(cursor*yas.lengthM/264-2395)<10);
  const training=roadPosition(lap)!,next=roadPosition(lap,2026)!;
  assert.equal(training.preference.laps,2);
  assert.equal(next.preference.laps,1);
  assert.notDeepEqual(training.preference.zones,next.preference.zones);
  for(let r=-.02;r<=1.02;r+=.002){
    const a=training.at(r),b=next.at(r);
    assert.deepEqual([a.left,a.right,a.offset],[b.left,b.right,b.offset]);
    assert.ok(Math.min(a.left-a.offset,a.right+a.offset)-formula.widthM/2>=.24999);
  }
  // Negative / over-length cursors keep a crossing section continuous.
  const wrapped={...lap,corners:[{...lap.corners[0],apexM:12}]};
  assert.equal(initialCursor(wrapped,yas.lengthM,1000,.996,wrapped.corners[0].id),-4);
  const end={...lap,corners:[{...lap.corners[0],apexM:yas.lengthM-12}]};
  assert.equal(initialCursor(end,yas.lengthM,1000,.004,end.corners[0].id),1004);
});

test('the track-use strip samples physical widths across the seam and reverses the sides',()=>{
  for(const direction of ['forward','reverse'] as const){
    const setup=optimizationRecordFor(yas,formula,direction,catalog)!.setup;
    const lap=simulateLap(yas,formula,setup);
    const strip=roadPosition(lap)!;
    const road=buildTrackGeometry(yas,direction);
    assert.deepEqual(strip.at(1),strip.at(0));
    for(const p of road.samples){
      const a=strip.at(p.progress);
      assert.ok(Math.abs(a.left-p.widthLeftM)<1e-9&&Math.abs(a.right-p.widthRightM)<1e-9);
      assert.equal(a.offset,lap.samples[p.index].lineOffsetM);
    }
    if(direction==='reverse'){
      assert.equal(roadPosition(lap,2026)!.preference.kind,'inferred');
      const html=renderToStaticMarkup(createElement(PositionProfile,{
        lap,vehicle:formula,length:yas.lengthM,progress:0,onSeek:()=>{},year:'',paceSection:'T1',
      }));
      assert.match(html,/Predicted preference/);
      assert.doesNotMatch(html,/Official F1 onboard|undefined|NaN|Infinity/);
    }
  }
});
