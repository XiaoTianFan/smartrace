/** Independent check of the stock, time and alternative corner paths.
 * Run from the repository root after generating the catalogue and again
 * after changing the reviewed time options. No dynamics solve or line search.
 * Set PACE_REPORT when passing a subset of track ids on the command line.
 *
 * The margin here is measured at the car centre, less half its width. See
 * the separate swept-body audit for nose, tail and vehicle yaw. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {validatedArc,type ArcCatalog} from '../src/lib/cornerArc';
import {reviewedTimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import {buildTrackGeometry,guideSetup} from '../src/model/engine';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import {PeriodicPath} from '../src/model/periodicCurve';
import {racingOffsets} from '../src/model/racingSpline';
import type {LineSetup,OrientedTrackGeometry,TrackDefinition} from '../src/model/schema';
import {vehicleProfiles} from '../src/model/vehicles';

const margin=.25;
const safety=1e-9; // metres, subtracted from the bound before the comparison
type Width={s:number;left:number;right:number};
type Spot=Width&{dx:number;dy:number;dx1:number;dy1:number;
  vx:number;vy:number;ax:number;ay:number;clearance:number;side:string};

// Cut at every source width change and at every Cartesian spline knot.
// Width is linear and each Cartesian coordinate is cubic on each piece.
// Derivatives below use normalized lap progress. s counts solver intervals.
function vertices(track:TrackDefinition,road:OrientedTrackGeometry):Width[]{
  const reverse=road.direction==='reverse',n=road.samples.length;
  const points=track.centerline.map(w=>({
    s:n*(reverse&&w.u!==0?1-w.u:w.u),
    left:reverse?w.widthRightM:w.widthLeftM,
    right:reverse?w.widthLeftM:w.widthRightM,
  })).sort((a,b)=>a.s-b.s);
  assert.equal(points[0].s,0);
  points.push({...points[0],s:n});
  return points;
}

function between(a:Width,b:Width,s:number):Width{
  const t=(s-a.s)/(b.s-a.s);
  return {s,left:a.left+t*(b.left-a.left),right:a.right+t*(b.right-a.right)};
}

/** A bound for every point on a piece, not just its endpoints. Write D for
 * path minus road centre and V for the road tangent. Both lie in the convex
 * hulls of their Bézier controls. Projecting the three tangent controls on
 * the initial unit tangent gives a lower bound on |V|. For each control d
 * of D, bound the projection det(V,d)/|V| by the extreme determinants and
 * by |d|. Combine with the four linear width controls in the same cubic
 * Bernstein basis. The smallest resulting coefficient bounds clearance. */
function lowerBound(a:Spot,b:Spot,n:number,half:number){
  const h=(b.s-a.s)/n;
  const mx=a.vx+h*a.ax/2,my=a.vy+h*a.ay/2;
  const norm=Math.hypot(a.vx,a.vy);
  const speed=Math.min(norm,(a.vx*mx+a.vy*my)/norm,(a.vx*b.vx+a.vy*b.vy)/norm);
  assert.ok(speed>0,'Road tangent vanishes or turns back on a single interval.');
  const limit=(x:number,y:number,t:number)=>{
    const l=a.left+t*(b.left-a.left),r=a.right+t*(b.right-a.right);
    const u=a.vx*y-a.vy*x,v=mx*y-my*x,w=b.vx*y-b.vy*x;
    const magnitude=Math.hypot(x,y);
    const left=Math.min(magnitude,Math.max(0,u,v,w)/speed);
    const right=Math.min(magnitude,Math.max(0,-u,-v,-w)/speed);
    return Math.min(l-left,r-right)-half;
  };
  return Math.min(limit(a.dx,a.dy,0),limit(a.dx+h*a.dx1/3,a.dy+h*a.dy1/3,1/3),
    limit(b.dx-h*b.dx1/3,b.dy-h*b.dy1/3,2/3),limit(b.dx,b.dy,1))-safety;
}

function audit(road:OrientedTrackGeometry,axis:PeriodicPath,widths:Width[],z:number[],half:number){
  const n=z.length;
  const path=new PeriodicPath(road.samples.map((p,i)=>({
    x:p.x+z[i]*p.normalX,y:p.y+z[i]*p.normalY,elevationM:p.elevationM,
  })));
  let worst:Spot|undefined,vertex:Spot|undefined,minimum=Infinity,pieces=0;
  function at(w:Width):Spot{
    const i=Math.min(Math.floor(w.s),n-1),t=w.s-i;
    const c=axis.segment(i,t),p=path.segment(i,t);
    const vx=c.x.first,vy=c.y.first,dx=p.x.value-c.x.value,dy=p.y.value-c.y.value;
    const offset=(vx*dy-vy*dx)/Math.hypot(vx,vy);
    const left=w.left-offset-half,right=w.right+offset-half;
    const s={s:w.s,left:w.left,right:w.right,dx,dy,dx1:p.x.first-vx,dy1:p.y.first-vy,vx,vy,
      ax:c.x.second,ay:c.y.second,clearance:Math.min(left,right),side:left<right?'left':'right'};
    if(!worst||s.clearance<worst.clearance)worst=s;
    return s;
  }
  function check(a:Spot,b:Spot,depth=0){
    const bound=lowerBound(a,b,n,half);
    // Tighten a loose bound before treating it as a failure. A sampled
    // violation or an unresolved bound at the limit always fails the row.
    if(bound<margin&&Math.min(a.clearance,b.clearance)>=margin&&depth<10&&b.s-a.s>1e-9){
      const mid=at(between(a,b,(a.s+b.s)/2));
      check(a,mid,depth+1);
      check(mid,b,depth+1);
    }else{
      minimum=Math.min(minimum,bound);
      pieces++;
    }
  }
  let a=at(widths[0]);
  vertex=a;
  for(let k=1;k<widths.length;k++){
    const w=widths[k];
    for(let i=Math.floor(a.s)+1;i<w.s;i++){
      const p=at(between(widths[k-1],w,i));
      check(a,p);
      a=p;
    }
    const b=at(w);
    if(b.clearance<vertex.clearance)vertex=b;
    check(a,b);
    a=b;
  }
  assert.ok(worst&&Number.isFinite(minimum)&&minimum<=worst.clearance+1e-9);
  return {vertex,worst,minimum,pieces};
}

const catalog:OptimizationCatalog=JSON.parse(readFileSync(process.env.PACE_CATALOG??'src/data/optimized-setups.json','utf8'));
const options:TimeTrials=JSON.parse(readFileSync('src/data/time-options.json','utf8'));
const arcs:ArcCatalog=JSON.parse(readFileSync('src/data/corner-arcs.json','utf8'));
const selected=new Set(process.argv.slice(2));
if(selected.size)assert.ok(process.env.PACE_REPORT,'Use PACE_REPORT for a subset.');
const output=process.env.PACE_REPORT??'docs/pace/season26/edge-clearance.csv';
const lines=['layout,car,direction,version,fit,spacingM,vertices,pieces,vertexClearanceM,vertexSM,vertexSide,sampledClearanceM,sampledSM,boundM,passed'];
const failures:string[]=[];
const fixed=(v:number)=>v.toFixed(9);
for(const track of tracks){
  if(selected.size&&!selected.has(track.id))continue;
  const start=lines.length;
  for(const direction of ['forward','reverse'] as const){
    const ref=buildTrackGeometry(track,direction,{spacingM:1});
    const dense=buildTrackGeometry(track,direction,{spacingM:.5});
    for(const road of [ref,dense]){
      const axis=new PeriodicPath(road.samples),widths=vertices(track,road);
      for(const car of vehicleProfiles){
        const record=optimizationRecordFor(track,car,direction,catalog);
        assert.ok(record,'Missing or stale validated setup for '+track.id+'/'+car.id+'/'+direction);
        const reviewed=reviewedTimeTrial(record,options);
        const fast=record.search.spatial?.fastest;
        const half=car.widthM/2;
        const left=road.samples.map(p=>p.widthLeftM-half-margin);
        const right=road.samples.map(p=>p.widthRightM-half-margin);
        const run=(setup:LineSetup,version:string)=>{
          assert.ok(setup.spline&&setup.spline.direction===direction&&setup.spline.trackId===track.id);
          assert.equal(setupFingerprint(setup),setupFingerprint(guideSetup(setup.spline)));
          // Reconstruct the delivered line, including any guard movement.
          // Verification below uses neither solver widths nor edgeContacts.
          const z=racingOffsets(setup.spline,ref,road,left,right,undefined,dense,track.centerline);
          const {vertex,worst,minimum,pieces}=audit(road,axis,widths,z,half);
          const step=track.lengthM/z.length;
          const passed=minimum>=margin&&worst.clearance>=margin;
          if(!passed)failures.push(record.id+'/'+version+' at '+step+' m');
          lines.push([track.id,car.id,direction,version,setupFingerprint(setup),fixed(step),widths.length-1,pieces,
            fixed(vertex.clearance),fixed(vertex.s*step),vertex.side,fixed(worst.clearance),fixed(worst.s*step),
            fixed(minimum),Number(passed)].join(','));
        };
        run(record.setup,'default');
        if(fast)run(fast.setup,'time');
        if(reviewed)run(reviewed.setup,'reviewed');
        for(const arc of arcs[setupFingerprint(record.setup)]??[]){
          const setup=validatedArc(record.setup,arc);
          assert.ok(setup,'Unmatched corner controls for '+record.id+'/'+arc.turn);
          run(setup,'arc-'+arc.turn);
        }
      }
    }
  }
  console.log(track.id,lines.length-start,'path checks');
}
assert.ok(lines.length>1,'No matching layouts.');
for(const id of selected)assert.ok(tracks.some(t=>t.id===id),'Unknown layout '+id);
writeFileSync(output,lines.join('\n')+'\n');
console.log(lines.length-1,'Cartesian edge checks,',failures.length,'uncertified');
assert.deepEqual(failures,[]);
