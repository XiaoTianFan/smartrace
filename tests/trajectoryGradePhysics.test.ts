import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {auditTrajectory,defaultLineSetup,simulateLap,vehicleProfiles,type TrackDefinition} from '../src/model';
import {PeriodicPath} from '../src/model/periodicCurve';
import {trajectoryGradeAt,trajectoryGradeBounds} from '../src/model/trajectoryGeometry';

test('analytic tangent-grade bounds include extrema inside a cubic, not just endpoint or average grades',()=>{
  const points=[[0,0,0],[45,0,9],[70,15,-5],[55,45,13],[15,65,1],[-15,30,-7]]
    .map(([x,y,elevationM])=>({x,y,elevationM}));
  const curve=new PeriodicPath(points);
  let interiorExtremum=false;
  for(let i=0;i<points.length;i++){
    const bounds=trajectoryGradeBounds(curve,i);
    const ends=[trajectoryGradeAt(curve,i,0),trajectoryGradeAt(curve,i,1)];
    interiorExtremum ||= bounds.minimum<Math.min(...ends)-1e-6||bounds.maximum>Math.max(...ends)+1e-6;
    let sampledMinimum=Infinity,sampledMaximum=-Infinity;
    for(let j=0;j<=2048;j++){
      const grade=trajectoryGradeAt(curve,i,j/2048);
      assert.ok(grade>=bounds.minimum-1e-10&&grade<=bounds.maximum+1e-10,`${i}/${j}: grade outside analytic bounds`);
      sampledMinimum=Math.min(sampledMinimum,grade);sampledMaximum=Math.max(sampledMaximum,grade);
    }
    assert.ok(sampledMinimum-bounds.minimum<1e-6&&bounds.maximum-sampledMaximum<1e-6);
  }
  assert.ok(interiorExtremum,'Fixture must expose a grade extremum between station endpoints.');
  const flat=new PeriodicPath(points.map(p=>({...p,elevationM:0})));
  for(let i=0;i<points.length;i++)assert.deepEqual(trajectoryGradeBounds(flat,i),{minimum:0,maximum:0});
});

test('elevation force bounds keep the original failing imported laps inside actual axle friction circles',()=>{
  const cases=[['brands-hatch-gp','touringRWD','forward'],['istanbul-gp','momentumFWD','reverse'],['cota-gp','touringRWD','forward']] as const;
  for(const [trackId,vehicleId,direction] of cases){
    const track=tracks.find(t=>t.id===trackId)!,car=vehicleProfiles.find(v=>v.id===vehicleId)!;
    assert.ok(track&&car,`${trackId}/${vehicleId} fixture missing`);
    const lap=simulateLap(track,car,defaultLineSetup(direction),{spacingM:.5});
    const audit=auditTrajectory(track,car,lap);
    assert.ok(audit.passed,`${trackId}/${vehicleId}/${direction}: ${JSON.stringify(audit)}`);
    assert.ok(audit.maximumGripUsage<=1.00001,'Actual instantaneous axle demand must remain inside the circle, not merely inside a relaxed validation tolerance.');
    assert.ok(audit.maximumForceViolationMps2<1e-5);
    const gravityWorkPerG=lap.samples.reduce((sum,p)=>sum+Math.sin(p.gradeRad)*p.segmentLengthM,0);
    assert.ok(Math.abs(gravityWorkPerG)<1e-8,'Force bounds must not replace the work-conserving segment-average grade.');
  }
});

test('changing grade and banking remain feasible between stations in both driving directions',()=>{
  const n=160,radius=120,lengthM=2*Math.PI*radius;
  const track:TrackDefinition={schemaVersion:1,id:'synthetic-grade-bank',name:'Synthetic grade and bank regression',shortName:'Test',country:'Test',
    description:'Analytic fixture, not surveyed track data.',canonicalDirection:'counterclockwise',lengthM,
    centerline:Array.from({length:n},(_,i)=>{
      const a=2*Math.PI*i/n;
      return {u:i/n,x:radius*Math.cos(a),y:radius*Math.sin(a),elevationM:6*Math.sin(2*a)+2*Math.sin(5*a),
        widthLeftM:7,widthRightM:7,bankDeg:4*Math.sin(3*a)};
    }),corners:[],sources:[],quality:{geometry:'estimated',width:'estimated',elevation:'estimated',banking:'estimated'},modelNotes:[]};
  const car=vehicleProfiles.find(v=>v.id==='touringRWD')!;
  for(const direction of ['forward','reverse'] as const){
    const lap=simulateLap(track,car,defaultLineSetup(direction),{spacingM:2});
    const audit=auditTrajectory(track,car,lap);
    assert.ok(audit.passed,`${direction}: ${JSON.stringify(audit)}`);
    assert.ok(audit.maximumGripUsage<=1.00001);
    assert.ok(audit.maximumForceViolationMps2<1e-5);
  }
});
