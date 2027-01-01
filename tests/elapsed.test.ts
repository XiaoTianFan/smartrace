import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import summaries from '../src/data/qualifying.json';
import earlier from '../src/data/elapsed-earlier.json';
import eligible from '../src/data/elapsed-index.json';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap,sampleLapAtProgress} from '../src/model/engine';
import {readReplayLink} from '../src/lib/replayLink';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {qualifyingYears} from '../src/lib/qualifyingYears';
import {studyData} from '../src/lib/studyData';
import {driverChoices} from '../src/lib/driverSections';
import {compareClocks,intervalSensitivity,modelClock,readClocks,selectClocks,type LapClock} from '../src/lib/elapsed';
import {traceStation,signedSeconds,watchSection,type ReplayTrace} from '../src/components/ReplayReference';

function rows(file:string,base='docs/pace/season26/'){
  const [keys,...lines]=readFileSync(base+file+'.csv','utf8').trim().split('\n').map(line=>line.split(','));
  return lines.map(line=>Object.fromEntries(keys.map((k,i)=>[k,line[i]])));
}
const lapKey=(layout:string,year:number|string,driver:string)=>[layout,year,driver].join('/');
const curves=studyData.curves as Record<string,{count:number;speed:number[][]}>;

test('all 389 clocks close at the selected lap time, match both sector checks and preserve every qualifying cohort',async()=>{
  const records=rows('laps').filter(r=>eligible.includes(r.layout));
  const source=new Map(records.map(r=>[lapKey(r.layout,r.year,r.driver),r]));
  const positions=new Map(rows('position-validation').map(r=>[lapKey(r.layout,r.year,r.driver),r]));
  const checks=new Map(rows('elapsed-checks').map(r=>[lapKey(r.track,r.year,r.driver),r]));
  assert.equal(eligible.length,20);
  assert.equal(source.size,389);
  assert.equal(checks.size,source.size);
  let videos=0;
  for(const layout of eligible){
    const p=await readClocks(layout);
    const n=p.laps[0].dt.length;
    assert.equal(p.length,tracks.find(t=>t.id===layout)!.lengthM);
    for(const clock of p.laps){
      const id=lapKey(layout,clock.year,clock.driver);
      const row=source.get(id)!;
      const audit=checks.get(id)!;
      assert.ok(row&&audit,id);
      const pos=positions.get(id)!;
      assert.equal(clock.positionMAEM,pos.mappedMAE?Number(pos.mappedMAE):null,id);
      positions.delete(id);
      assert.equal(clock.dt.length,n);
      assert.ok(clock.dt.every(t=>Number.isInteger(t)&&t>0));
      assert.equal(clock.dt.reduce((a,b)=>a+b,0),Math.round(1000*Number(row.lapS)),id);
      let time=0;
      for(const k of [1,2]){
        time+=Number(row['s'+k])*1000;
        const pos=Number(audit['int'+k+'M'])*n/p.length;
        const i=Math.floor(pos);
        const passed=clock.dt.slice(0,i).reduce((a,b)=>a+b,0)+(pos-i)*clock.dt[i];
        assert.ok(Math.abs(time-passed)<=.50001,id);
        assert.ok(Math.abs(passed-time-Number(audit['int'+k+'ErrorMs']))<.00052,id);
      }
      source.delete(id);
    }
    for(const next of [false,true]){
      const field=curves[layout+(next?'-2026':'')];
      const selected=selectClocks(p,{year:next?2026:undefined});
      assert.equal(selected.length,field?.count??0);
      if(field){
        assert.equal(n,field.speed[1].length);
        const study=(summaries as Record<string,{lapS:number[];newGeneration?:boolean;era2026?:{lapS:number[]}}>)[layout+'/aeroFormula'];
        const report=next&&!study.newGeneration?study.era2026!:study;
        const trace=compareClocks(Array(n+1).fill(0),selected,0,n)!;
        assert.equal(trace.observed[n],report.lapS[2],layout);
      }
      for(const lap of driverChoices({trackId:layout,direction:'forward',vehicleId:'aeroFormula'},next)){
        const match=selectClocks(p,lap);
        assert.equal(match.length,1,lapKey(layout,lap.year,lap.driver));
        assert.equal(match[0].dt.reduce((a,b)=>a+b)/1000,lap.seconds);
        videos++;
      }
    }
    const years=await qualifyingYears(layout);
    for(const [year,field] of Object.entries(years??{})){
      const selected=selectClocks(p,{year:Number(year)});
      assert.equal(selected.length,field.profile.count);
      const times=selected.map(l=>l.dt.reduce((a,b)=>a+b)/1000).sort((a,b)=>a-b);
      const i=(times.length-1)/2;
      assert.ok(Math.abs((times[Math.floor(i)]+times[Math.ceil(i)])/2-field.lapS[1])<1e-10);
    }
  }
  assert.equal(videos,39);
  assert.equal(source.size,0);
  assert.equal(positions.size,0);
});

test('clocks are rotated before taking medians and each stretch uses paired times',()=>{
  const rows=[[50,30,20],[30,20,80],[60,10,40]].map((dt,i)=>({driver:'D'+i,year:2025,dt}));
  const clock=compareClocks([0,.03,.07,.1],rows,-1,2)!;
  assert.equal(clock.origin,2);
  assert.deepEqual(clock.observed,[0,.04,.1,.11]);
  assert.deepEqual(clock.model,[0,.03,.07,.1]);
  assert.equal(clock.gain?.end,2);
  assert.ok(Math.abs(clock.gain!.seconds+.03)<1e-8);
  assert.equal(clock.loss,undefined);
  assert.equal(compareClocks([0,.1],rows,0,1),undefined);
  const all=Array.from({length:12},()=>100);
  const paired=[all.slice(),all.slice(),all.slice()];
  for(const [i,first,last] of [[0,70,140],[1,90,120],[2,150,80]]){
    paired[i][0]=first;
    paired[i][10]=last;
  }
  const gap=compareClocks(Array.from({length:13},(_,i)=>i*.1),
    paired.map((dt,i)=>({driver:'D'+i,year:2025,dt})),0,12)!;
  assert.equal(gap.gain!.start,1);
  assert.ok(Math.abs(gap.gain!.seconds+.02)<1e-8);
});

test('the shift check moves the recorded interval, preserves candidate time and skips out-of-range bins',()=>{
  const samples=[{time:.2,median:.27},{time:.33,median:.34},{time:.43,median:.4}];
  const check=intervalSensitivity(samples,1)!;
  assert.deepEqual(check.offsets.map(t=>Number(t!.toFixed(2))),[.06,-.01,-.07]);
  assert.ok(check.changes&&check.both);
  assert.deepEqual(intervalSensitivity(samples,0)?.offsets.map(v=>v===null?null:Number(v.toFixed(2))),[null,-.07,-.14]);
  assert.equal(intervalSensitivity(samples,0)?.changes,false);
  assert.equal(intervalSensitivity(samples,2)?.offsets[2],null);
  assert.equal(intervalSensitivity(samples,3),undefined);
  const valid={dt:[120,110],year:2025,driver:'ABC',positionMAEM:3.2};
  const missing={...valid,driver:'XYZ',positionMAEM:null};
  const read=(rows:LapClock[])=>compareClocks([0,.1,.2],rows,0,2)!.positions;
  assert.deepEqual(read([valid,missing]),{total:2,checked:1,mean:3.2});
  assert.deepEqual(read([missing]),{total:1,checked:0,mean:null});
  assert.equal(compareClocks([0,.1,.2],[{driver:'A',dt:[120,110],year:2024}],0,2)?.positions,undefined);
});

test('finish, first corner and replay pin preserve a full elapsed lap through the control line',()=>{
  const track=tracks.find(t=>t.id==='shanghai-gp')!;
  const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const lap=simulateLap(track,car,optimizationRecordFor(track,car,'forward')!.setup);
  const n=273;
  const model=modelClock(lap,n,-4);
  assert.equal(model[0],0);
  assert.equal(model[n],lap.lapTimeS);
  assert.ok(model.every((v,i)=>!i||model[i-1]<v));
  assert.ok(Math.abs(model[4]+sampleLapAtProgress(lap,(n-4)/n).timeS-lap.lapTimeS)<1e-7);
  assert.equal(traceStation(0,n+1,0),0);
  assert.equal(traceStation(.999999,n+1,0),n);
  assert.equal(traceStation((n-4)/n-1e-12,n+1,n-4),0);
  assert.equal(traceStation(0,n+1,n-4),4);
  const trace:ReplayTrace={lap,source:'Q3',model,observed:model,units:'s',channel:'delta',title:'Time gap',
    target:{channel:'delta'},clock:{origin:n-4,fromM:5371,span:24,section:'T1'}};
  assert.equal(watchSection(trace,.02),'T1');
  assert.equal(watchSection(trace,.5),'');
  assert.deepEqual([-.002,-.0001,.012].map(signedSeconds),['-0.002 s','0.000 s','+0.012 s']);
  const link=readReplayLink(tracks,{search:'?panel=pace&track=shanghai-gp&car=aeroFormula&channel=delta&year=2025&field=q3',hash:''});
  assert.equal(link?.paceTarget?.channel,'delta');
  assert.equal(link?.paceTarget?.yearField,true);
});

test('the earlier Formula fields preserve separate seasons, control-line offsets and both Yas Marina layouts',async()=>{
  const audit=new Map(rows('clock-stations','docs/pace/').map(r=>[lapKey(r.track,r.year,r.driver),r]));
  assert.equal(audit.size,132);
  assert.equal(new Set([...earlier,...eligible]).size,30);
  const fields=Object.keys(curves).map(k=>k.replace(/-2026$/,''));
  assert.deepEqual(new Set(fields),new Set([...earlier,...eligible]));
  for(const layout of earlier){
    const p=await readClocks(layout);
    assert.equal(p.length,tracks.find(t=>t.id===layout)!.lengthM);
    for(const clock of p.laps){
      const key=lapKey(layout,clock.year,clock.driver);
      const entry=audit.get(key)!;
      assert.equal(clock.dt.reduce((a,b)=>a+b),Math.round(Number(entry.lapS)*1000));
      assert.equal(p.pooledYears!.includes(clock.year),entry.field==='True');
      const at=(s:number)=>{
        const i=s*clock.dt.length/p.length;
        return clock.dt.slice(0,Math.floor(i)).reduce((a,b)=>a+b,0)+(i-Math.floor(i))*clock.dt[Math.floor(i)];
      };
      const start=at(Number(entry.finishM));
      let sum=0;
      for(const t of [1,2]){
        sum+=Number(entry['s'+t])*1000;
        let dt=at(Number(entry['int'+t+'M']))-start;
        if(dt<0)dt+=Number(entry.lapS)*1000;
        assert.ok(Math.abs(dt-sum)<10,key);
        assert.ok(Math.abs(dt-sum-Number(entry['int'+t+'ErrorMs']))<.00052,key);
      }
      audit.delete(key);
    }
    const seasons=await qualifyingYears(layout);
    for(const [year,field] of Object.entries(seasons??{}))
      assert.equal(selectClocks(p,{year:Number(year)}).length,field.profile.count);
    for(const next of [false,true]){
      const pool=selectClocks(p,{year:next?2026:undefined});
      const data=curves[layout+(next?'-2026':'')];
      assert.equal(pool.length,data?.count??0);
      if(pool.length)assert.equal(pool[0].dt.length,data.speed[1].length);
      for(const lap of driverChoices({trackId:layout,direction:'forward',vehicleId:'aeroFormula'},next)){
        const match=selectClocks(p,lap);
        assert.equal(match.length,1,lapKey(layout,lap.year,lap.driver));
        assert.equal(match[0].dt.reduce((a,b)=>a+b)/1000,lap.seconds);
      }
    }
  }
  assert.equal(audit.size,0);
});
