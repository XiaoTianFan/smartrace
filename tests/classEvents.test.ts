import assert from 'node:assert/strict';
import test from 'node:test';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {renderToStaticMarkup} from 'react-dom/server';
import {tracks} from '../src/data';
import archive from '../src/data/gulf-archive.json';
import samples from '../src/data/class-events.json';
import classifications from '../src/data/classification-years.json';
import q3 from '../src/data/q3-gates.json';
import bands from '../src/data/qualifying-curves.json';
import {eventSectors} from '../src/lib/sectors';
import {QualifyingProfile} from '../src/components/QualifyingProfile';
import {QualifyingContext} from '../src/components/QualifyingContext';
import {readReplayLink} from '../src/lib/replayLink';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';

test('same-lap timing tables separate classes, years, pro entries and missing sensor values',()=>{
  const list=Object.values(samples).flat();
  assert.equal(list.filter(s=>!s.pro).reduce((total,s)=>total+s.n,0),417);
  assert.deepEqual(list.filter(s=>s.pro).map(s=>s.n),[28,18,15]);
  for(const item of list){
    assert.equal(item.splits.length,Object.keys(item.gates).filter(k=>k!=='trap').length);
    assert.ok(Math.abs(item.splits.reduce((sum,s)=>sum+s,0)-item.lapS[2])<.5);
    assert.ok(item.sources.every(s=>s.startsWith('https://')));
    for(const [n,median,peak] of Object.values(item.speeds)){
      assert.ok(n>0&&n<=item.n&&median>=150&&peak<=285&&median<=peak);
    }
  }
  const yas=samples['yas-marina-gp/touringRWD'];
  assert.ok(yas.filter(s=>s.year==='2025').every(e=>!('finish' in e.speeds)));
  assert.equal(yas.find(s=>s.year==='2023'&&s.pro)?.lapS[2],111.675);
  assert.ok(samples['red-bull-ring-gp/momentumFWD'].every(s=>!('int2' in s.speeds)));
  const partial=samples['red-bull-ring-gp/momentumFWD'].find(s=>s.year==='2025')!;
  assert.ok(partial.topCount>0&&partial.topCount<partial.n);
});

function events(trackId:string,vehicleId:string){
  const layout=tracks.find(t=>t.id===trackId)!;
  const car=vehicleProfiles.find(v=>v.id===vehicleId)!;
  const setup=optimizationRecordFor(layout,car,'forward')!.setup;
  return {lap:simulateLap(layout,car,setup),length:layout.lengthM,vehicle:car,progress:0,onSeek:()=>{}};
}

test('Cup sessions at Spa use the same finish for splits and seeking without inventing a speed sensor',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  const props=events('spa-francorchamps-gp','momentumFWD'),seeks:number[]=[];
  const laps=samples['spa-francorchamps-gp/momentumFWD'];
  assert.deepEqual(laps.map(l=>l.group),['Cup Q1','Cup Q2']);
  assert.deepEqual(laps.map(l=>l.lapS[2]),[168.56,168.293]);
  assert.deepEqual(laps.map(l=>l.reportedKph[2]),[203.8,204.35]);
  assert.ok(laps.every(l=>Object.keys(l.speeds).length===0));
  const chart=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(chart,/speed sensor location is unknown/);
  assert.doesNotMatch(chart,/Speed at timing points|Jump to Speed trap/);
  const [one,two,three]=eventSectors(laps[0],props.lap,props.length);
  assert.ok(one.startProgress>one.endProgress);
  assert.equal(two.startProgress,one.endProgress);
  assert.equal(three.endProgress,one.startProgress);
  let ui:ReactTestRenderer|undefined;
  try{
    await act(async()=>{
      ui=create(createElement(QualifyingContext,{...props,onSeek:m=>seeks.push(m)}));
    });
    const select=ui!.root.findByProps({'aria-label':'Qualifying field'});
    await act(async()=>select.props.onChange({target:{value:'1'}}));
    const fields=ui!.root.findAllByType('td').map(c=>c.children[0]);
    assert.ok(fields.includes('2:48.293')&&fields.includes('75.527'));
    for(const [i,start] of [6857,2097,4966].entries()){
      await act(async()=>ui!.root.findByProps({'aria-label':'Jump to start of Sector '+(i+1)+' at '+start+' m'}).props.onClick());
    }
    assert.deepEqual(seeks,[one.startProgress,two.startProgress,three.startProgress]);
  }finally{
    if(ui)await act(async()=>ui!.unmount());
  }
});

test('Spa keeps 24H Superpole separate from the three 12H sessions and their finish speeds',()=>{
  const samplesGT=samples['spa-francorchamps-gp/touringRWD'];
  assert.deepEqual(samplesGT.map(r=>r.speeds.finish),[[17,163.6,165.6],[17,163.4,165.9],[17,161.9,165.4]]);
  assert.ok(samplesGT.every(r=>!('trap' in r.speeds)&&!('reportedKph' in r)));
  const props=events('spa-francorchamps-gp','touringRWD');
  const reference=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(reference,/All 19 classified/);
  assert.doesNotMatch(reference,/Top ten qualifying|Jump to Finish|44 m later/);
  const search='?track=spa-francorchamps-gp&car=touringRWD&panel=pace&timing=1&year=2026&session=2';
  const target=readReplayLink(tracks,{search,hash:''})!.paceTarget;
  const report=renderToStaticMarkup(createElement(QualifyingContext,{...props,paceTarget:target}));
  assert.match(report,/2:16\.429/);
  assert.match(report,/Jump to Finish line at 6857 m/);
  assert.match(report,/44 m later/);
  assert.doesNotMatch(report,/Jump to Speed trap|Your peak/);
});

test('Sepang uses TSL distances and keeps the speed trap distinct from a sector or a lap peak',()=>{
  const props=events('sepang-gp','touringRWD');
  const chart=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(chart,/Jump to Speed trap at 350 m/);
  assert.match(chart,/107 m/);
  assert.doesNotMatch(chart,/Your peak|Grand Prix markers|Sector 4/);
  const q=samples['sepang-gp/touringRWD'];
  assert.deepEqual(q.map(f=>f.year),['2026','2025','2024']);
  assert.deepEqual(q.map(f=>f.speeds.trap[1]),[240,239.15,238.9]);
  for(const field of q){
    const {finish,int1,int2,trap}=field.gates;
    assert.deepEqual([int1,int2,trap].map(g=>(g-finish+props.length)%props.length),[2465,4020,363]);
    assert.equal('reportedKph' in field,false);
    assert.deepEqual(Object.keys(field.speeds),['trap']);
    const t=eventSectors(field,props.lap,props.length);
    assert.equal(t.length,3);
    assert.ok(Math.abs(t.reduce((sum,s)=>sum+s.timeS,0)-props.lap.lapTimeS)<1e-8);
  }
});

test('Brands Hatch keeps GTWC Q1 and British GT Q2 separate even in the same season',()=>{
  const props=events('brands-hatch-gp','touringRWD');
  const original=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(original,/GT World Challenge Q1/);
  assert.doesNotMatch(original,/Jump to Finish line|Speed at timing points/);
  const field=samples['brands-hatch-gp/touringRWD'];
  assert.deepEqual(field.map(s=>s.lapS[2]),[82.938,82.647,83.403]);
  const chart=renderToStaticMarkup(createElement(QualifyingContext,{...props,paceTarget:{year:2025,timing:true}}));
  assert.match(chart,/British GT Q2/);
  assert.match(chart,/Jump to Finish line at 0 m/);
  assert.match(chart,/Jump to Sector 2 at 2928 m/);
  assert.match(chart,/226\.0/);
  assert.doesNotMatch(chart,/Grand Prix markers|National pits|NaN|undefined/);
});

test('Indianapolis qualifying formats are selectable without synthesizing controls',()=>{
  const seasons=classifications['indy-f1-2000/aeroFormula'];
  assert.deepEqual(seasons.map(s=>s.year),Array.from({length:8},(_,i)=>String(2007-i)));
  assert.deepEqual(seasons.map(s=>s.lapS[0]),[72.331,70.832,70.625,70.223,71.67,70.79,71.708,74.266]);
  const props=events('indy-f1-2000','aeroFormula');
  const path='?track=indy-f1-2000&car=aeroFormula&panel=pace&year=2004';
  const {paceTarget}=readReplayLink(tracks,{search:path,hash:''})!;
  assert.equal(paceTarget?.year,2004);
  const shown=renderToStaticMarkup(createElement(QualifyingContext,{...props,paceTarget}));
  assert.match(shown,/1:10\.223/);
  assert.match(shown,/1:11\.084/);
  assert.match(shown,/results\/2004\/races/);
  assert.doesNotMatch(shown,/Peak km|Speed at timing points|Full throttle/);
  assert.deepEqual(classifications['sepang-gp/aeroFormula'].map(s=>s.n),[20,10,10]);
});

test('British GT uses four distinct timing gates, including the National finish line',()=>{
  const props=events('silverstone-gp','touringRWD');
  const chart=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(chart,/Sector 4/);
  assert.match(chart,/Jump to Finish line at 2538 m/);
  assert.match(chart,/Jump to Sector 3 at 1562 m/);
  assert.match(chart,/35\.412/);
  assert.ok(!/NaN|undefined|Infinity/.test(chart));
  assert.equal(renderToStaticMarkup(createElement(QualifyingContext,{...props,lap:{...props.lap,direction:'reverse'}})),'');
});

test('Yas GT3 year and class affect the measured field and leave the candidate unchanged',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  const search='?track=yas-marina-gp&car=touringRWD&panel=pace&field=pro&timing=1&year=2023';
  const target=readReplayLink(tracks,{search,hash:''})!.paceTarget;
  assert.equal(target?.year,2023);
  assert.ok(target?.pro&&target.timing);
  const props=events('yas-marina-gp','touringRWD');
  const seeks:number[]=[];
  let ui:ReactTestRenderer|undefined;
  const select=()=>ui!.root.findByProps({'aria-label':'Qualifying field'});
  const move=(i:number)=>act(async()=>select().props.onChange({target:{value:String(i)}}));
  const values=()=>ui!.root.findAllByType('td').map(cell=>cell.children[0]);
  try{
    await act(async()=>{
      ui=create(createElement(QualifyingContext,{...props,paceTarget:target,onSeek:progress=>seeks.push(progress)}));
    });
    assert.equal(select().props.value,5);
    const prior=values();
    assert.ok(prior.includes('1:51.675'));
    await move(0);
    assert.ok(values().includes('1:53.944'));
    assert.equal(values()[0],prior[0]);
    assert.ok(!ui!.root.findAllByType('button').some(b=>b.props['aria-label']?.includes('Finish line')));
    await act(async()=>ui!.root.findByProps({'aria-label':'Jump to Sector 2 at 3417 m'}).props.onClick());
    assert.deepEqual(seeks,[3417/props.length]);
  }finally{
    if(ui)await act(async()=>ui!.unmount());
  }
});

test('old Yas separates earlier GT3 entries and leaves unknown Gulf loop locations off the map',()=>{
  const rows=archive['yas-marina-gp-2009/touringRWD'];
  assert.deepEqual(rows.filter(r=>!r.pro).map(r=>r.n),[48,54,27,30]);
  assert.equal(rows.filter(r=>!r.pro).reduce((n,r)=>n+r.n,0),159);
  for(const r of rows){
    assert.equal(r.sources.length,3);
    assert.ok(r.sources.every(s=>s.includes('/'+r.year+'/')));
    assert.ok(r.intervals.length===3&&r.firstKph[2]>250);
    assert.ok(r.lapS[0]<r.lapS[2]&&r.lapS[2]<r.lapS[4]);
  }
  const props=events('yas-marina-gp-2009','touringRWD');
  const chart=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(chart,/2:11.057/);
  assert.match(chart,/Published intervals/);
  assert.doesNotMatch(chart,/Jump to|3417 m|four qualifying sessions|NaN|undefined/);
  const path='?track=yas-marina-gp-2009&car=touringRWD&panel=pace&field=pro&year=2016';
  const {paceTarget}=readReplayLink(tracks,{search:path,hash:''})!;
  assert.equal(paceTarget?.year,2016);
  const pro=renderToStaticMarkup(createElement(QualifyingContext,{...props,paceTarget}));
  assert.match(pro,/2:09.374/);
  assert.match(pro,/Renault RS01/);
});

test('the same 411 classified laps underpin each mapped comparison and missing point speeds stay missing',()=>{
  const all=Object.entries(q3);
  assert.equal(all.length,50);
  assert.equal(all.reduce((sum,[,f])=>sum+f.n,0),411);
  for(const [key,f] of all){
    const track=tracks.find(t=>t.id===key.replace(/-2026$/,''))!;
    assert.equal(bands[key as keyof typeof bands].count,f.n);
    const {finish,int1,int2}=f.gates;
    const ds=(s:number)=>(s-finish+track.lengthM)%track.lengthM;
    assert.ok(ds(int1)>0&&ds(int1)<ds(int2));
    for(const point of Object.values(f.gates))assert.ok(point>=0&&point<track.lengthM);
    for(const [count,median,highest] of Object.values(f.speeds)){
      assert.ok(count<=f.n&&count>0&&median<=highest&&median>80);
    }
    assert.ok(f.sources.at(-1)!.startsWith('https://www.fia.com/'));
  }
  assert.deepEqual(q3['sepang-gp-2026'].gates,{finish:5527,int1:1419,int2:3258,trap:4894});
  assert.equal(q3['las-vegas-gp-2026'].gates.int2-q3['las-vegas-gp'].gates.int2,30);
  assert.equal(q3['cota-gp'].speeds.finish[0],6);
  assert.equal(q3['silverstone-gp-2026'].speeds.int1[0],3);
  assert.ok(q3['cota-gp-2026'].gates.int2-q3['cota-gp-2026'].gates.trap>300);
  assert.equal(bands['yas-marina-gp-2009'].turningCount,6);
  assert.equal('turning' in bands['hockenheim-gp'],false);
});

test('Yas offers same-lap speed samples separately from FIA session maxima',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  const search='?track=yas-marina-gp&car=aeroFormula&panel=pace&timing=q3';
  const target=readReplayLink(tracks,{search,hash:''})!.paceTarget;
  assert.equal(target?.timing,'q3');
  const props=events('yas-marina-gp','aeroFormula');
  const sample=q3['yas-marina-gp'];
  const times=eventSectors(sample,props.lap,props.length);
  assert.equal(times.length,3);
  assert.ok(Math.abs(times.reduce((sum,x)=>sum+x.timeS,0)-props.lap.lapTimeS)<1e-8);
  let ui:ReactTestRenderer|undefined;
  try{
    await act(async()=>{ui=create(createElement(QualifyingContext,{...props,paceTarget:target}));});
    const sheet=()=>ui!.root.findByProps({'aria-label':'Speed sheet'});
    const readings=()=>ui!.root.findAllByType('td').map(t=>t.children[0]);
    assert.equal(sheet().props.value,'laps');
    assert.ok(readings().includes('326.0')&&!readings().includes('329.1'));
    await act(async()=>sheet().props.onChange({target:{value:'yas2025Q'}}));
    assert.ok(readings().includes('329.1'));
    await act(async()=>sheet().props.onChange({target:{value:'yas2025R'}}));
    assert.ok(readings().includes('345.4'));
    assert.ok(readings().includes(times[0].timeS.toFixed(3)));
  }finally{await act(async()=>ui?.unmount());}
});

test('Hockenheim has timed sector comparisons and a pedal trace without an invented angle',()=>{
  const props=events('hockenheim-gp','aeroFormula');
  const table=renderToStaticMarkup(createElement(QualifyingContext,props));
  assert.match(table,/Jump to Sector 2 at 3234 m/);
  assert.match(table,/FIA circuit map/);
  const view=renderToStaticMarkup(createElement(QualifyingProfile,
    {...props,year:'2018–19',historical:true,paceTarget:{channel:'turning'}}));
  assert.doesNotMatch(view,/Front angle · map|NaN|Infinity/);
  assert.match(view,/2019 HAM/);
  assert.match(view,/12 laps/);
});

test('alternative timing locations repartition a lap and seek without replacing the qualifying field',async()=>{
  const sets=(await import('../src/data/sector-sensitivity.json')).default;
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  for(const [layout,alternatives] of Object.entries(sets)){
    assert.equal(alternatives.length,3);
    for(const car of ['momentumFWD','touringRWD']){
      const props=events(layout,car);
      for(const entry of alternatives){
        const sum=eventSectors(entry,props.lap,props.length).reduce((t,s)=>t+s.timeS,0);
        assert.ok(Math.abs(sum-props.lap.lapTimeS)<1e-8);
        assert.ok(entry.url.startsWith('https://'));
      }
    }
  }
  const props=events('red-bull-ring-gp','momentumFWD');
  const seeks:number[]=[];
  let ui:ReactTestRenderer|undefined;
  try{
    await act(async()=>{
      ui=create(createElement(QualifyingContext,{...props,onSeek:u=>seeks.push(u)}));
    });
    const controls=ui!.root.findByProps({className:'qualifying-comparison split-locations'}).findAllByType('button');
    assert.equal(controls.length,9);
    await act(async()=>controls[5].props.onClick());
    assert.deepEqual(seeks,[2833/props.length]);
    assert.ok(ui!.root.findByProps({'aria-label':'Jump to start of Sector 3 at 2790 m'}));
  }finally{if(ui)await act(async()=>ui!.unmount());}
  const f1=events('red-bull-ring-gp','aeroFormula');
  assert.doesNotMatch(renderToStaticMarkup(createElement(QualifyingContext,f1)),/Other timing lines/);
});
