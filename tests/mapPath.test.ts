import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model';
import {lineSamples} from '../src/model/lineSeries';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {viewGeometry} from '../src/lib/viewGeometry';
import {mapPath,overviewPoints,OVERVIEW_SCALE,pavementEdges,pavementPath,sectionPath} from '../src/lib/mapPath';
import type {Point2} from '../src/lib/trackLens';

test('SVG overview keeps the ends of each coloured stretch and restores full detail at high zoom',()=>{
  const straight=Array.from({length:10},(_,x)=>({x,y:4}));
  const steps=[...straight,{x:9,y:4.18},...straight.slice().reverse()];
  assert.equal(mapPath([],true),'');
  assert.equal(mapPath(straight.slice(0,1),true),'M0.00 -4.00');
  assert.equal(mapPath(straight.slice(0,5),true),'M0.00 -4.00 L4.00 -4.00');
  assert.equal(mapPath(straight.slice(4),true),'M4.00 -4.00 L9.00 -4.00');
  assert.equal(mapPath(straight,true,true),'M0.00 -4.00 L9.00 -4.00Z');
  assert.equal(mapPath(straight,false,true),straight.map(({x},i)=>(i?'L':'M')+x+'.00 -4.00').join(' ')+'Z');
  assert.ok(overviewPoints(steps).includes(steps[10]));
});

test('every overview chord stays within 0.082 CSS pixels of the full precision SVG',()=>{
  let stations=0,drawn=0,peak=0;
  let measured=0,oldCentresOutside=0,oldBodiesOutside=0,minimum=Infinity;
  function check(points:readonly Point2[]){
    const compact=overviewPoints(points);
    assert.equal(compact[0],points[0]);
    assert.equal(compact.at(-1),points.at(-1));
    const xy=(p:Point2)=>[Number(p.x.toFixed(2)),Number(p.y.toFixed(2))];
    const drawnAt:Point2[]=[];
    let start=0;
    for(let k=1;k<compact.length;k++){
      const end=points.indexOf(compact[k],start+1);
      assert.ok(end>start && end<=start+32);
      const [x,y]=xy(compact[k-1]), [x1,y1]=xy(compact[k]);
      // Recover the displayed chord at each source index, including SVG rounding.
      for(let j=start;j<=end;j++){
        const f=(j-start)/(end-start), [sx,sy]=xy(points[j]);
        const pixel=drawnAt[j]={x:x+f*(x1-x),y:y+f*(y1-y)};
        const error=Math.hypot(sx-pixel.x,sy-pixel.y)*OVERVIEW_SCALE;
        if(error>peak)peak=error;
      }
      start=end;
    }
    assert.equal(start,points.length-1);
    stations+=points.length;
    drawn+=compact.length;
    return drawnAt;
  }
  for(const track of tracks)for(const direction of ['forward','reverse'] as const){
    const road=viewGeometry(track,direction).samples;
    const edges=pavementEdges(road);
    const left=check(edges.left);
    const right=check(edges.right.reverse()).reverse();
    if(!process.env.ALL_TRACES)continue;
    const halfWidth=track.centerline.reduce((s,p)=>s+p.widthLeftM+p.widthRightM,0)/(track.centerline.length*2);
    for(const vehicle of vehicleProfiles){
      const record=optimizationRecordFor(track,vehicle,direction)!;
      const bytes=gunzipSync(readFileSync('public'+replayPath(record)));
      const {lap}=unpackReplay(Uint8Array.from(bytes).buffer,track,vehicle,record);
      const points=lineSamples(lap);
      const line=check(points);
      const inputs:Point2[]=[];
      const phase=(i:number)=>points[i].brakePct>3?0:points[i].throttlePct>5?1:2;
      let start=0;
      for(let j=1;j<points.length;j++){
        if(phase(j)===phase(j-1))continue;
        inputs.push(...check(points.slice(start,j+1)).slice(0,-1));
        start=j;
      }
      inputs.push(...check([...points.slice(start),points[0]]).slice(0,-1));
      assert.equal(inputs.length,points.length);
      for(let k=0;k<points.length;k++){
        const point=points[k],s=point.progress*road.length,i=Math.floor(s)%road.length,j=(i+1)%road.length;
        const p=road[i],q=road[j],f=s-Math.floor(s);
        const nx=p.normalX+(q.normalX-p.normalX)*f,ny=p.normalY+(q.normalY-p.normalY)*f;
        const norm=Math.hypot(nx,ny);
        const alongNormal=(a:Point2,b:Point2=a)=>
          ((a.x-p.x+f*(b.x-a.x-q.x+p.x))*nx+(a.y-p.y+f*(b.y-a.y-q.y+p.y))*ny)/norm;
        // Compare at the same station. This also works on the two Suzuka decks.
        const l=alongNormal(left[i],left[j]),r=alongNormal(right[i],right[j]);
        for(const shown of [point,line[k],inputs[k]]){
          const offset=alongNormal(shown);
          minimum=Math.min(minimum,Math.min(l-offset,offset-r)-vehicle.widthM/2);
        }
        const offset=Math.abs(alongNormal(point));
        if(offset>halfWidth)oldCentresOutside++;
        if(offset+vehicle.widthM/2>halfWidth)oldBodiesOutside++;
        measured++;
      }
    }
  }
  assert.ok(peak>0 && peak<.082);
  assert.ok(drawn<stations*.4);
  console.log({stations,drawn,maxDeviationCSSPixels:peak});
  if(measured){
    console.log({measured,oldCentresOutside,oldBodiesOutside,minimumDrawnMarginM:minimum});
    assert.ok(minimum>0);
  }
});

test('the selected section uses both kerbs and takes the short path across the timing line',()=>{
  const left=[{x:0,y:4},{x:8,y:4},{x:8,y:12},{x:0,y:12}];
  const right=[{x:-4,y:0},{x:12,y:0},{x:12,y:16},{x:-4,y:16}];
  assert.equal(pavementPath({left,right},false),mapPath(left,false,true)+mapPath([...right].reverse(),false,true));
  assert.equal(sectionPath({left,right},.875,.125,true),
    'M0.00 -8.00 L0.00 -4.00 L4.00 -4.00 L4.00 0.00 L-4.00 0.00 L-4.00 -8.00Z');
  assert.equal(sectionPath({left,right},.125,.25,false),
    'M4.00 -4.00 L8.00 -4.00 L12.00 0.00 L4.00 0.00Z');
});

test('the two pavement contours follow asymmetric widths in both directions on every layout',()=>{
  let largest=0,stations=0;
  for(const track of tracks){
    const forward=viewGeometry(track,'forward').samples;
    const reverse=viewGeometry(track,'reverse').samples;
    const n=forward.length;
    const a=pavementEdges(forward),b=pavementEdges(reverse);
    for(let i=0;i<n;i++){
      const j=(n-i)%n, p=forward[i];
      for(const [u,v,w] of [[a.left[i],b.right[j],p.widthLeftM],[a.right[i],b.left[j],-p.widthRightM]] as const){
        const distance=(u.x-p.x)*p.normalX+(u.y-p.y)*p.normalY;
        assert.ok(Math.abs(distance-w)<1e-8);
        largest=Math.max(largest,Math.hypot(u.x-v.x,u.y-v.y));
      }
      stations++;
    }
  }
  assert.ok(largest<.001);
  console.log({stations,maximumReversedEdgeGapM:largest});
});
