import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {buildTrackGeometry} from '../src/model/engine';
import gates from '../src/data/q3-gates.json';
import q2Cards from '../src/data/q2-checks.json';

type Row=Record<string,string>;

// These evidence tables contain only numbers, categorical codes and IDs.
function table(name:string):Row[]{
  const raw=readFileSync('docs/pace/season26/'+name+'.csv','utf8').trim();
  assert.ok(!raw.includes('"'),name+' has quoted text and needs a CSV parser');
  const [header,...lines]=raw.split(/\r?\n/);
  const keys=header.split(',');
  return lines.map(line=>{
    const values=line.split(',');
    assert.equal(values.length,keys.length,name);
    return Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
  });
}
const sum=(rows:Row[],field:string)=>rows.reduce((n,r)=>n+Number(r[field]),0);
const key=(r:Row)=>[r.session,r.number,r.lap].join('/');
const venues=tracks.filter(t=>t.conditions);

test('the simulator, reverse lap and pavement audit use the same physical edges',()=>{
  const sections=table('road-fit');
  assert.equal(sections.length,364);
  const observed=new Set<string>();
  for(const track of venues){
    const {id,lengthM:n}=track;
    const rows=sections.filter(row=>row.layout===id);
    const [whole,...corners]=rows;
    assert.equal(whole.section,'lap',id);
    assert.equal(+whole.stations,n,id);
    assert.deepEqual(corners.map(v=>v.section),track.corners.map(c=>c.id),id);
    corners.forEach((r,j)=>assert.equal(+r.apexM,Math.round(track.corners[j].apexU*n),id));
    for(const r of rows){
      assert.ok(+r.minEdgeProgressM>0&&+r.widthMinM>=7.5&&+r.widthMaxM>=+r.widthMinM,id);
      assert.ok(+r.mapP50M<=+r.mapP90M&&+r.mapP90M<=+r.mapP99M&&+r.mapP99M<=+r.mapPeakM,id);
      assert.ok(+r.atM>=0&&+r.atM<n,id);
    }
    const forward=buildTrackGeometry(track,'forward').samples;
    const reverse=buildTrackGeometry(track,'reverse').samples;
    let lo=Infinity,hi=0,shift=0,progress=Infinity;
    for(let i=0;i<n;i++){
      const p=forward[i],q=forward[(i+1)%n],r=reverse[(n-i)%n];
      assert.ok(Math.abs(p.widthLeftM-r.widthRightM)<1e-6&&Math.abs(p.widthRightM-r.widthLeftM)<1e-6,id);
      const w=p.widthLeftM+p.widthRightM;
      lo=Math.min(lo,w);hi=Math.max(hi,w);
      shift=Math.max(shift,.5*Math.abs(p.widthLeftM-p.widthRightM));
      const x=q.x-p.x,y=q.y-p.y;
      for(const side of [1,-1]){
        const a=side>0?p.widthLeftM:-p.widthRightM,b=side>0?q.widthLeftM:-q.widthRightM;
        const vx=x+b*q.normalX-a*p.normalX,vy=y+b*q.normalY-a*p.normalY;
        progress=Math.min(progress,(x*vx+y*vy)/Math.hypot(x,y));
      }
    }
    assert.ok(progress>0,id);
    for(const [value,field] of [[lo,'widthMinM'],[hi,'widthMaxM'],[shift,'maxPaintShiftM'],[progress,'minEdgeProgressM']] as const){
      assert.ok(Math.abs(value-Number(whole[field]))<.00051,id+' '+field);
    }
    if(shift>0)observed.add(id);
  }
  assert.deepEqual([...observed].sort(),['albert-park-gp','bahrain-gp','baku-gp','barcelona-gp','monaco-gp','shanghai-gp','suzuka-gp']);
});

test('measured islands and post-realignment bends survive the spline and metre resampling',()=>{
  const at=(name:string)=>buildTrackGeometry(venues.find(t=>t.id===name+'-gp')!,'forward').samples;
  const melbourne=at('albert-park');
  assert.ok(melbourne[3441].widthLeftM>8&&melbourne[3441].widthRightM>4);
  assert.ok(melbourne.slice(3316,3442).every(p=>p.widthRightM+p.widthLeftM>12.2));
  const baku=at('baku');
  for(const [i,lo,hi] of [[661,11.65,12.1],[1533,11,11.5],[3770,10.4,10.7]]){
    const {widthLeftM:l,widthRightM:r}=baku[i];
    assert.ok(l+r>=lo&&l+r<=hi&&r-l>1.6,'Baku street limits at '+i+' m');
  }
  const bahrain=at('bahrain');
  assert.ok(bahrain[740].widthRightM<7.1&&bahrain[740].widthLeftM>12);
  assert.ok(bahrain[1546].widthRightM>11.8&&bahrain[1546].widthRightM<12.7);
  const suzuka=at('suzuka');
  assert.ok(suzuka.slice(5310,5500).every(p=>p.widthRightM+p.widthLeftM<10.7));
  const shanghai=at('shanghai');
  assert.ok(shanghai[4813].widthLeftM>11&&shanghai[4813].widthRightM<5.75);
  const sections=table('road-fit');
  for(const [layout,turns] of Object.entries({
    'albert-park':['T9','T10','T11'],baku:['T2','T3','T15'],monaco:['T9'],singapore:['T1','T5'], 'las-vegas':['T5','T9','T12','T14','T15','T17'],
  })){
    for(const turn of turns){
      const row=sections.find(r=>r.layout===layout+'-gp'&&r.section===turn)!;
      assert.ok(+row.mapPeakM<3,layout+' '+turn);
    }
  }
});

test('qualifying sensors share the exact accepted lap, including the separate trap check',()=>{
  const accepted=table('laps'),sensors=table('sensors');
  const byKey=new Map(sensors.map(r=>[key(r),r]));
  const clocks=new Map(table('clock-sensors').map(r=>[r.session,r]));
  const exceptions=new Map(table('clock-boundaries').map(r=>[key(r),Number(r.correctionS)]));
  assert.equal(clocks.size,68);
  assert.equal(exceptions.size,389);
  assert.equal(accepted.length,395);
  assert.equal(byKey.size,accepted.length);
  for(const lap of accepted){
    const r=byKey.get(key(lap))!;
    assert.equal(r.layout,lap.layout);
    assert.equal(r.driver,lap.driver);
    assert.equal(Number(r.lapS),Number(lap.lapS));
    const common=Number(clocks.get(lap.session)!.fittedS);
    assert.equal(exceptions.has(key(lap)),lap.layout!=='sepang-gp');
    assert.ok(Math.abs(common+(exceptions.get(key(lap))??0)-Number(lap.clockOffsetS))<.00001,key(lap));
    if(lap.trapKph)assert.equal(Number(r.trap),Number(lap.trapKph));
    else if(r.trap)assert.equal(r.sameLap,'1');
    byKey.delete(key(lap));
  }
  assert.equal(byKey.size,0);
  const audit=table('trap-checks');
  assert.equal(audit.length,venues.length+1);
  const total=audit.find(r=>r.layout==='ALL')!;
  assert.equal(Number(total.laps),sum(audit.filter(r=>r!==total),'laps'));
  assert.ok(Number(total.alignedMAE)<Number(total.rawMAE));
  for(const {id} of venues){
    const row=audit.find(r=>r.layout===id)!;
    assert.equal(Number(row.laps),sensors.filter(r=>r.layout===id&&r.trap).length);
    for(const pair of row.trapMByYear.split('|')){
      const [year,station]=pair.split('=');
      const name=year==='2026'?id+'-2026':id;
      const g=gates[name as keyof typeof gates].gates;
      assert.equal(g.trap,Number(station),name);
      assert.ok(![g.int1,g.int2,g.finish].includes(g.trap),name);
    }
  }
});

test('official qualifying classifications and lap clocks agree within one millisecond',()=>{
  const meetings=table('classification-audit');
  assert.equal(meetings.length,68);
  const actual=table('laps');
  assert.equal(sum(meetings,'q3Accepted'),actual.length);
  assert.equal(sum(meetings,'q2Selected'),391);
  assert.equal(sum(meetings,'q2Exact'),391);
  for(const r of meetings){
    const accepted=actual.filter(a=>a.layout===r.layout && a.year===r.year);
    assert.equal(Number(r.q3Accepted),accepted.length);
    const milliseconds=r.layout==='sepang-gp'?1:0;
    assert.equal(Number(r.largestDifferenceMs),milliseconds);
    assert.equal(Number(r.q3Exact),accepted.length-milliseconds);
    assert.match(r.classificationSha256,/^[a-f0-9]{64}$/);
    assert.ok(r.officialClassification.startsWith('https://www.formula1.com/en/results/'+r.year+'/races/'));
  }
});

test('competing split locations use the same laps at every candidate station',()=>{
  const rows=table('disputed-gates-laps'), summary=table('disputed-gates');
  const sensors=new Map(table('sensors').map(r=>[key(r),r]));
  assert.equal(new Set(rows.map(key)).size,93);
  for(const r of rows){
    const sensor=sensors.get(key(r))!;
    const timing=r.gate==='S1'?'int1':'int2';
    assert.equal(r.speedKph,sensor[timing]);
    assert.equal(r.status==='ok',!!r.errorS&&!!r.speedErrorKph);
    if(r.candidate==='model'){
      const id=r.layout+(r.year==='2026'?'-2026':'');
      assert.equal(Number(r.markM),gates[id as keyof typeof gates].gates[timing],id);
    }
  }
  for(const s of summary){
    const group=rows.filter(r=>r.layout===s.layout&&r.gate===s.gate&&r.fit===s.fit
      &&(s.year==='all'||r.year===s.year));
    const paired=(name:string)=>group.filter(r=>r.candidate===name&&r.status==='ok');
    const cases=paired(s.candidate);
    assert.deepEqual(cases.map(key),paired('model').map(key));
    assert.equal(cases.length,Number(s.accepted));
    for(const [value,field] of [['errorS','timeMAES'],['speedErrorKph','speedMAEKph']]){
      const mean=cases.reduce((acc,r)=>acc+Math.abs(Number(r[value])),0)/cases.length;
      assert.ok(Math.abs(Number(s[field])-mean)<.0011);
    }
  }
});

test('the measured Miami S2 estimate is independent of the detection stripe and both time fits favor it',()=>{
  const evidence=table('disputed-gates');
  const split=evidence.filter(r=>r.layout==='miami-gp'&&r.year==='all'&&r.gate==='S2');
  for(const fit of ['time','lateral']){
    const options=split.filter(r=>r.fit===fit);
    assert.equal(options.length,3);
    assert.deepEqual(new Set(options.map(r=>r.accepted)),new Set(['19']));
    const choice=options.find(r=>r.candidate==='model')!;
    assert.equal(Number(choice.markM),gates['miami-gp'].gates.int2);
    assert.ok(Math.abs(Number(choice.markM)-Number(choice.medianM))<3);
    assert.ok(Number(choice.timeMAES)<.06);
    assert.ok(options.every(r=>r===choice||Number(r.timeMAES)>.4));
  }
  for(const r of evidence.filter(r=>r.candidate==='model')){
    const base=r.layout+(r.year==='2026'?'-2026':'');
    const g=gates[base as keyof typeof gates].gates;
    assert.equal(Number(r.markM),r.gate==='S1'?g.int1:g.int2,base+' '+r.gate);
  }
});

test('the between-gate map uses other drivers, including when this car misses a gate',()=>{
  const rows=table('position-validation');
  const accepted=table('laps').filter(r=>r.layout!=='sepang-gp');
  assert.deepEqual(rows.map(key).sort(),accepted.map(key).sort());
  const complete=rows.filter(r=>r.position==='ok');
  assert.equal(complete.length,368);
  assert.equal(sum(complete,'count'),187323);
  let improved=0;
  for(const r of rows){
    const peers=complete.filter(other=>r.session===other.session&&other.number!==r.number);
    assert.equal(Number(r.peers),peers.length,key(r));
    assert.ok(peers.length>=2);
    assert.equal(r.corrected,'1');
    assert.ok(Number(r.meanShiftM)>=0 && Number(r.meanShiftM)<=Number(r.peakShiftM));
    if(r.position==='ok'){
      assert.ok(Number(r.coverage)>=.93);
      assert.ok(Number(r.count)>300);
      if(Number(r.mappedMAE)<Number(r.originalMAE))improved++;
    }else{
      assert.equal(r.position,'missing gate');
      assert.deepEqual([r.originalMAE,r.mappedMAE,r.count],['','','0']);
    }
  }
  assert.ok(improved>=.9*complete.length);
  const average=(field:string)=>complete.reduce((s,r)=>s+Number(r.count)*Number(r[field]),0)/sum(complete,'count');
  assert.ok(average('mappedMAE')<.8*average('originalMAE'));
  const check=table('trap-checks').find(r=>r.layout==='ALL')!;
  assert.equal(Number(check.laps),rows.length);
  assert.ok(Number(check.alignedMAE)<Number(check.integratedMAE));
});

test('the independent drawing check retains every adopted timing location and missing bar',()=>{
  const rows=table('gate-audit');
  assert.deepEqual(rows.map(r=>r.layout).sort(),venues.map(v=>v.id).sort());
  for(const r of rows){
    const id=r.layout+(r.year==='2026'?'-2026':'');
    const g=gates[id as keyof typeof gates].gates;
    for(const [label,station] of [['S1',g.int1],['S2',g.int2],['T',g.trap]] as const){
      assert.equal(Number(r[label+'_adopted']),station,id+' '+label);
      if(!r[label+'_bar']){
        assert.equal(r.layout,'baku-gp');
        assert.notEqual(label,'T');
        continue;
      }
      const shift=Number(r[label+'_bar'])-station;
      assert.ok(Math.abs(shift-Number(r[label+'_shift']))<.0011);
      assert.ok(Math.abs(shift-Number(r.controlM)-Number(r[label+'_relativeShift']))<.002);
      assert.ok(Number(r[label+'_totalSpread'])<.5);
    }
  }
});

test('drawing measurements and changed gates agree with the viewer by year',()=>{
  const plans=table('gate-vectors');
  assert.equal(plans.length,20);
  assert.equal(new Set(plans.map(p=>p.layout)).size,plans.length);
  for(const row of plans){
    const name=row.layout+(row.planYear==='2026'?'-2026':'');
    const g=gates[name as keyof typeof gates].gates;
    assert.deepEqual([g.int1,g.int2,g.trap],[row.adoptedS1M,row.adoptedS2M,row.adoptedTrapM].map(Number),name);
    if(row.projectedTrapM&&row.modelLengthM===row.planLengthM){
      assert.ok(Math.abs(Number(row.projectedTrapM)-g.trap)<=.51,name);
    }
    if(row.maxStripSpreadM)assert.ok(Number(row.maxStripSpreadM)<1,name);
  }
  // Interlagos has a different published split in 2026, but no dry
  // sample in the accepted cohort for that year.
  const interlagos=JSON.parse(readFileSync('data-sources/season26/interlagos-gp.json','utf8'));
  assert.equal(interlagos.eventSectors['2026'][0]-interlagos.sectors[0],-2);
  assert.ok(!('interlagos-gp-2026' in gates));
  for(const [id,field,delta] of [
    ['las-vegas','int2',30],
    ['mexico-city','trap',4],['monaco','trap',-2],['monza','trap',22],['lusail','trap',-5],
  ] as const){
    const read=(suffix:string)=>gates[(id+'-gp'+suffix) as keyof typeof gates].gates[field];
    assert.equal(read('-2026')-read(''),delta,id);
  }
});

test('only the nominated earlier seasons train the speed envelope, with pooled settings for Madrid',()=>{
  const grid=table('setup-grid'),choices=table('setup-selection'),transfer=table('setup-transfer');
  assert.equal(choices.length,20);
  assert.equal(grid.length,19*81);
  for(const {id,conditions} of venues){
    const selected=choices.find(r=>r.layout===id)!;
    const cases=grid.filter(r=>r.layout===id);
    const runs=transfer.filter(r=>r.layout===id&&r.method==='venue');
    assert.ok(runs.length>0,id);
    for(const key of ['airDensityKgM3','formulaGrip','formulaAero'] as const){
      assert.equal(conditions![key],Number(selected[key]),id);
    }
    for(const r of runs){
      assert.equal(r.role,r.year==='2026'?'new-rules':r.year===selected.fitYear?'training':'comparison',id);
    }
    if(id==='madrid-gp'){
      assert.equal(selected.fitYear,'');
      assert.equal(cases.length,0);
      assert.deepEqual(runs.map(r=>r.role),['new-rules']);
      continue;
    }
    assert.ok(['2024','2025'].includes(selected.fitYear));
    assert.equal(new Set(cases.map(r=>[r.grip,r.aero].join('/'))).size,81,id);
    assert.ok(cases.every(r=>r.year===selected.fitYear),id);
    const win=cases.find(r=>r.grip===selected.formulaGrip&&r.aero===selected.formulaAero)!;
    assert.equal(Number(win.simS),Number(selected.selectedS),id);
  }
});

test('line checks pair the same frames across solvers and hold out all footage of the destination',()=>{
  const observations=table('line-observations');
  const selected=observations.filter(r=>r.scenario==='selected');
  const heldOut=selected.filter(r=>r.role==='check');
  assert.equal(selected.length,39);
  assert.equal(heldOut.length,19);
  assert.equal(sum(heldOut,'labels'),3095);
  const times=observations.filter(r=>r.scenario==='time'&&r.role==='check');
  assert.equal(sum(times,'labels'),sum(heldOut,'labels'));
  assert.ok(sum(heldOut,'matches')>sum(times,'matches'));
  const transfer=table('line-transfer');
  const wheels=table('wheel-checks');
  assert.equal(transfer.length,selected.length*4);
  for(const r of selected){
    const film=wheels.find(w=>w.layout===r.track&&w.driver===r.driver&&w.role===r.role&&w.subset==='visible')!;
    const trials=transfer.filter(t=>t.clip===film.clip);
    assert.equal(new Set(trials.map(t=>[t.trainingVenues,t.margin].join('/'))).size,4);
    assert.ok(trials.every(t=>t.role===r.role&&Number(t.labelledSides)===Number(r.sides)));
    for(const t of trials){
      assert.ok(Number(t.matched)<=Number(t.eligible));
      if(Number(t.margin)===0)assert.equal(t.eligible,t.labelledSides);
    }
  }
});

test('control lines and telemetry registration stay tied to independent physical readings',()=>{
  const axes=table('control-checks');
  assert.deepEqual(axes.map(r=>r.layout).sort(),venues.map(r=>r.id).sort());
  assert.ok(axes.every(r=>Math.abs(Number(r.offsetAlongM))<7));
  assert.ok(Math.abs(Number(axes.find(r=>r.layout==='las-vegas-gp')!.offsetAlongM))<.1);
  const offsets=table('clock-crossings');
  assert.equal(offsets.length,67);
  const accepted=table('clock-sensors');
  for(const r of offsets){
    assert.equal(Number(r.fittedS),Number(accepted.find(a=>a.session===r.session)!.fittedS));
    if(r.adjusted==='0'){
      assert.equal(Number(r.fittedS),Number(r.sensorOnlyS));
      continue;
    }
    assert.equal(r.layout,'montreal-gp');
    assert.ok(Number(r.traces)>=4 && Math.abs(Number(r.offsetM))>20);
    assert.ok(Number(r.madM)<=10 && Number(r.sensorCostKph)<=.25);
    assert.equal(Number(r.fittedS),Number(r.midpointS));
  }
  assert.equal(sum(offsets,'adjusted'),2);
});

test('apply a lap clock exception only when the next crossing and the spatial phase agree',()=>{
  const archive=new Map(table('archive-starts').map(r=>[key(r),Number(r.relativeStartS)]));
  const affected=[];
  for(const r of table('clock-boundaries')){
    const t=Number(r.dateSlipS),x=Number(r.phaseSlipM);
    const eligible=Number(r.peers)>=3&&r.nextErrorS!==''&&Math.abs(t)>.35&&Math.abs(x)>20&&t*x>0;
    assert.equal(Number(r.correctionS),eligible?t:0,key(r));
    if(!eligible){
      assert.equal(r.commonMAE,r.correctedMAE);
      continue;
    }
    assert.ok(Number(r.correctedMAE)<Number(r.commonMAE));
    assert.ok(Math.abs(archive.get(key(r))!-t)<.03,key(r));
    affected.push(key(r));
  }
  assert.deepEqual(affected.sort(),['9304/44/20','9602/4/15']);
});

test('the Esplanade alignment improves local and whole-circuit residuals against both plans',()=>{
  const readings=table('esplanade');
  for(const year of ['2025','2026']){
    for(const section of ['lap','bridge']){
      const results=readings.filter(r=>r.section===section&&r.planYear===year);
      assert.equal(results.length,2);
      const before=results.find(r=>r.stage==='original')!;
      const after=results.find(r=>r.stage==='published')!;
      for(const k of ['medianM','p90M'])assert.ok(Number(after[k])<Number(before[k]));
      if(section==='bridge')assert.ok(Number(after.p90M)<3);
    }
  }
});

test('the sensitivity sweep uses the recorded grid and the published setup uses inverse speed to power 1.5',()=>{
  const sensitivity=table('speed-weights');
  const choices=table('speed-choices');
  const published=table('setup-selection');
  const grid=table('setup-grid');
  for(const power of [0,.5,1,1.5,2]){
    const rows=sensitivity.filter(r=>Number(r.power)===power);
    assert.equal(rows.length,2);
    assert.equal(Number(rows.find(r=>r.role==='comparison')!.meetings),32);
    assert.equal(Number(rows.find(r=>r.role==='training')!.meetings),19);
    const cases=choices.filter(r=>Number(r.power)===power);
    assert.equal(new Set(cases.map(r=>r.layout)).size,19);
    for(const r of cases){
      assert.ok(grid.some(g=>g.layout===r.layout&&g.grip===r.grip&&g.aero===r.aero));
    }
    if(power!==1.5)continue;
    for(const s of published){
      const r=cases.find(c=>c.layout===s.layout);
      if(!r)assert.equal(s.layout,'madrid-gp');
      assert.deepEqual([s.formulaGrip,s.formulaAero].map(Number),
        (r?[r.grip,r.aero]:[cases[0].commonGrip,cases[0].commonAero]).map(Number),s.layout);
    }
  }
});

test('Q2 checks contain no selected Q3 lap, share only meeting clocks and keep rule eras separate',()=>{
  const known=new Set(table('laps').map(key));
  const clocks=new Map(table('clock-sensors').map(r=>[r.session,r.fittedS]));
  const q2=table('q2-laps'),scores=table('q2-check');
  const sampled=new Set(table('laps').map(r=>r.session+'/'+r.number));
  const stages=table('q2-stages');
  const transfer=table('setup-transfer');
  assert.equal(Object.values(q2Cards).flat().length,scores.length);
  assert.equal(stages.length,5*scores.length);
  const annual=new Map(table('annual-checks').map(r=>[r.track+'/'+r.year,r]));
  assert.equal(new Set(q2.map(key)).size,q2.length);
  assert.equal(new Set(q2.map(r=>r.session+'/'+r.number)).size,q2.length);
  assert.equal(new Set(q2.map(r=>r.layout)).size,20);
  assert.equal(new Set(scores.map(r=>r.session)).size,scores.length);
  for(const r of q2){
    assert.ok(!known.has(key(r)),key(r));
    assert.equal(+r.alsoQ3,Number(sampled.has(r.session+'/'+r.number)));
    assert.equal(Number(r.clockOffsetS),Number(clocks.get(r.session)));
    assert.ok(Number(r.dryOrder)<=6 && Number(r.dryOrder)>0);
    assert.equal(r.status==='accepted',!!r.peakKph);
  }
  for(const session of new Set(q2.map(r=>r.session))){
    const laps=q2.filter(r=>r.session===session&&r.status==='accepted');
    const scored=scores.find(s=>s.session===session);
    if(laps.length<4){
      assert.equal(scored,undefined,session);
      continue;
    }
    assert.ok(scored);
    assert.equal(Number(scored.n),laps.length);
    const card=q2Cards[scored.layout as keyof typeof q2Cards]?.find(e=>e.year===+scored.year);
    assert.deepEqual(card,{year:+scored.year,n:laps.length,time:+scored.medianS,peak:+scored.medianPeakKph});
    const group=stages.filter(s=>s.session===session);
    assert.deepEqual(group.map(r=>r.method),['standard','weather','pooled','venue','resolved']);
    for(const r of group){
      const reference=r.method==='resolved'?scored:transfer.find(t=>t.layout===r.layout&&t.year===r.year&&t.method===r.method);
      assert.ok(reference);
      assert.equal(r.medianS,scored.medianS);
      assert.ok(Math.abs(+reference.simS-Number(r.simS))<.0011);
      assert.ok(Math.abs(Number(r.simS)-Number(scored.medianS)-Number(r.deltaS))<.0011);
    }
    assert.equal(group[0].speedMAE,scored.neutralSpeedMAE);
    assert.equal(group[4].speedMAE,scored.speedMAE);
    const same=annual.get(scored.layout+'/'+scored.year);
    assert.ok(same,scored.session);
    assert.ok(Math.abs(Number(same.selectedS)-Number(scored.simS))<.0011,scored.layout);
    assert.ok(Math.abs(Number(same.initialS)-Number(scored.neutralS))<.0011,scored.layout);
    assert.equal(scored.era,Number(scored.year)===2026?'new-rules':'reference');
    const times=laps.map(r=>Number(r.lapS)).sort((a,b)=>a-b);
    const median=(times[(times.length-1)>>1]+times[times.length>>1])/2;
    assert.ok(Math.abs(median-Number(scored.medianS))<.0006);
    assert.ok(Math.abs(Number(scored.simS)-median-Number(scored.deltaS))<.0011);
  }
  const comparison=scores.filter(r=>r.era==='reference');
  assert.equal(new Set(comparison.map(r=>r.layout)).size,19);
  for(const r of table('q2-paired')){
    assert.equal(Number(r.events),comparison.length);
    assert.equal(Number(r.venues),19);
    assert.ok(Number(r.low)<Number(r.reduction)&&Number(r.reduction)<Number(r.high));
    assert.ok(Math.abs(Number(r.initial)-Number(r.final)-Number(r.reduction))<.0011);
  }
});

test('camera sensitivity keeps the same labelled frames and publishes the unshifted scores',()=>{
  const points=table('lane-sensitivity');
  const observations=table('line-observations');
  const filtered=observations.filter(r=>r.role==='check'&&['time','light-guidance','strong-guidance','selected'].includes(r.scenario));
  assert.equal(filtered.length,19*4);
  assert.equal(points.length,5*filtered.length);
  for(const o of filtered){
    const group=points.filter(r=>r.track===o.track&&r.stage===o.scenario);
    assert.deepEqual(group.map(g=>Number(g.shiftM)),[-30,-10,0,10,30]);
    assert.equal(group[2].matches,o.matches);
    const guide=observations.find(r=>r.track===o.track&&r.role==='guide')!;
    for(const g of group){
      assert.equal(g.labels,o.labels);
      assert.equal(g.driver,o.driver);
      assert.equal(+g.sameDriver,Number(guide.driver===g.driver));
      assert.ok(+g.bins>=0&&+g.bins<=+g.matches&&+g.matches<=+g.labels);
    }
  }
});
