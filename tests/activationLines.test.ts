import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {activationSurvey,activationBoards,transversePaint,type ActivationBoard} from '../src/lib/activationMarks';
import {placeBoards} from '../src/three/boardSigns';
import {disposeGroup} from '../src/three/assets';
import {wingOpening,straightWindows} from '../src/model/straightMode';
import {buildTrackGeometry} from '../src/model/engine';
import {tracks} from '../src/data';
import readings from '../src/data/activation-readings.json';

const values=readings as Record<string, Record<string,number[]>[]>;
function rows(file:string){
  const [keys,...data]=readFileSync('docs/pace/season26/'+file+'.csv','utf8').trim().split(/\r?\n/);
  return data.map(line=>{
    const cells=line.split(',');
    return Object.fromEntries(keys.split(',').map((key,i)=>[key,cells[i]]));
  });
}

test('all dry activation lines are distinct from switches, detection gates and reverse study zones',()=>{
  const lines=rows('activation-lines'),events=rows('activation-events');
  assert.equal(lines.length,45);
  assert.equal(events.length,670);
  const dropped=events.filter(e=>e.included==='0');
  assert.deepEqual(dropped.map(e=>[e.layout,e.year,e.driver,e.startM]),[['baku-gp','2023','ALO','5810']]);
  assert.equal(lines.reduce((n,l)=>n+Number(l.samples),0),247);
  const openings=lines.filter(l=>l.system==='DRS');
  // Compare against the guide season, including its differences from
  // the two-season opening fit. SM zones have no DRS observations.
  const differences=openings.map(l=>Math.abs(Number(l.simHalfOffsetM)-Number(l.medianOffsetM)));
  assert.equal(openings.length,43);
  assert.ok(differences.reduce((sum,v)=>sum+v,0)/openings.length<5);
  assert.ok(openings.every(l=>Number(l.windowStartM)>=Number(l.projectedM)));
  let circuits=0,signs=0,paint=0,sm=0,stations=0;
  for(const track of tracks){
    const id=track.id;
    assert.equal(activationSurvey(id,'reverse'),undefined);
    const s=activationSurvey(id,'forward');
    if(!s)continue;
    circuits++;
    const zones=straightWindows(id,'forward');
    assert.equal(s.marks.length,zones.length);
    const active=lines.filter(l=>l.layout===id);
    assert.equal(active.length,zones.length);
    for(const [i,m] of s.marks.entries()){
      const row=active[i],at=Number(row.projectedM);
      assert.equal(m.at,Math.round(at));
      assert.equal(row.system,s.plan===2025?'DRS':'SM');
      assert.ok(zones[i][0]>=m.at && zones[i][0]<m.at+65);
      if(m.stripe)paint++;
      if(m.left||m.right)stations++;
      if('half' in m && typeof m.half==='number'){
        assert.ok(Math.abs(at+m.half-zones[i][0]-7.5)<.52);
        assert.equal(wingOpening(id,'forward',zones[i][0]+7.5,track.lengthM),.5);
        const [median,n]:number[]=values[id][i][String(s.guide)];
        assert.ok(Math.abs(median-Number(row.medianOffsetM))<.51);
        assert.ok(Math.abs(Number(row.simHalfOffsetM)-Number(row.medianOffsetM))<20);
        assert.equal(n,Number(row.samples));
        const eligible=events.filter(e=>e.layout===id&&Number(e.nearestLineM)===at&&e.included==='1');
        for(const [key,[offset,count]] of Object.entries(values[id][i])){
          const subset=eligible.filter(e=>key==='pooled'?['2024','2025'].includes(e.year):
            key===e.year || key===e.year+e.driver);
          assert.equal(subset.length,count,id+' '+m.at+' '+key);
          const samples=subset.map(r=>Number(r.offsetM)).sort((a,b)=>a-b);
          const mid=(samples[Math.floor(count/2)]+samples[Math.floor((count-1)/2)])/2;
          assert.ok(Math.abs(mid-offset)<.51,id+' '+m.at+' '+key);
        }
      }else{
        assert.equal(id,'madrid-gp');
        assert.ok(Math.abs(at-zones[i][0])<1);
        assert.equal(row.simHalfOffsetM,'');
        assert.equal(values[id],undefined);
        sm++;
      }
    }
    const g=buildTrackGeometry(track,'forward');
    const boards=activationBoards(track,g);
    assert.equal(activationBoards(track,{...g,direction:'reverse'}).length,0);
    const group=new T.Group();
    placeBoards(group,track.id,[],boards);
    const ids=new Set<string>();
    for(const obj of group.children){
      assert.ok(obj instanceof T.InstancedMesh);
      const matrix=new T.Matrix4();
      for(let j=0;j<obj.count;j++){
        const panel:ActivationBoard=boards.find(b=>b.id===obj.userData.ids[j])!;
        assert.ok(!ids.has(panel.id));
        ids.add(panel.id);
        assert.ok(obj.name.startsWith('activation-'+panel.legend));
        const r=panel.road;
        obj.getMatrixAt(j,matrix);
        const pos=new T.Vector3().setFromMatrixPosition(matrix);
        const normal=new T.Vector3(0,0,1).transformDirection(matrix);
        assert.ok(Math.abs((pos.x-r.x)*r.tangentX-(pos.z+r.y)*r.tangentY)<.001);
        assert.ok(normal.x*r.tangentX-normal.z*r.tangentY<-.9999);
        assert.equal((pos.x-r.x)*r.normalX-(pos.z+r.y)*r.normalY>0,panel.side==='left');
        signs++;
      }
    }
    assert.equal(ids.size,boards.length);
    disposeGroup(group);
  }
  assert.deepEqual([circuits,signs,paint,sm,stations],[20,53,39,2,38]);
});

test('Miami separates the painted detection line, sector split and following DRS activation',()=>{
  const id='miami-gp';
  const track=tracks.find(t=>t.id===id)!;
  assert.ok(Math.abs(track.timingSectors![1].endU*track.lengthM-3720)<.01);
  assert.deepEqual(transversePaint(id,'reverse'),[]);
  assert.deepEqual(transversePaint(id,'forward').sort((a,b)=>a-b),[2264,3690,4140,5310]);
  assert.ok(activationSurvey(id,'forward')!.marks.every(m=>m.at!==3690&&m.at!==3720));
  assert.equal(tracks.reduce((s,t)=>s+transversePaint(t.id,'forward').length,0),40);
});

test('a moved zone changes the simulation without changing the historical readings',()=>{
  assert.equal(straightWindows('miami-gp','forward')[0][0],2290);
  assert.equal(straightWindows('shanghai-gp','forward')[0][0],3990);
  assert.equal(readings['shanghai-gp'][0]['2024'][0]-readings['shanghai-gp'][0]['2025'][0],73);
  assert.ok(!values['singapore-gp'][2]['2023']);
  assert.deepEqual(values['singapore-gp'][2]['2024'].slice(1),[6]);
  assert.deepEqual(activationSurvey('madrid-gp','forward')!.marks.map(m=>m.at),[730,5384]);
});
