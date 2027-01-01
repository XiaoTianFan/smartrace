/**
 * Compare a previous map clipper with the indexed version using the same
 * positions, screen sizes and road geometry. Node 24. Measure the main
 * thread CPU time of the telemetry window calculation, excluding React.
 *
 * mkdir -p qa
 * git show 9bfcbd23:src/lib/trackLens.ts > qa/previousLens.mts
 * node --import tsx scripts/benchmark-map.mts qa/previousLens.mts
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model';
import {lineSamples} from '../src/model/lineSeries';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {circuitFit} from '../src/lib/mapLabels';
import {indexTrackLens,type CameraView,type ProgressPoint,type TrackLens} from '../src/lib/trackLens';

const previous=process.argv[2];
assert(previous,'Pass the path of the earlier trackLens.ts');
const {deriveTrackLens}=await import(pathToFileURL(resolve(previous)).href);
assert.equal(typeof deriveTrackLens,'function');
assert.equal(typeof process.threadCpuUsage,'function');
function now(){
  const t=process.threadCpuUsage();
  return t.user+t.system;
}
const median=(numbers:number[])=>numbers.sort((a,b)=>a-b)[Math.floor(numbers.length/2)];
const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
type Look={view:CameraView;car:ProgressPoint};
type Read=(view:CameraView,car:ProgressPoint)=>TrackLens;
let sink=0;
function timing(read:Read,looks:Look[]){
  // Repeat complete groups to get beyond the main-thread CPU timer's tick.
  const start=now();
  let elapsed=0,groups=0;
  do {
    for(const {view,car} of looks){
      const v=read(view,car);
      sink+=v.startProgress+v.endProgress+Number(v.empty)+Number(v.fullLap)+Number(v.carVisible);
    }
    elapsed=now()-start;
    groups++;
  } while(elapsed<20_000);
  return elapsed/(looks.length*groups);
}
function measure(track:string,mode:string,looks:Look[],reference:Read,current:Read){
  for(const {view,car} of looks){
    assert.deepEqual(current(view,car),reference(view,car),track+' '+mode);
  }
  const before:number[]=[],after:number[]=[],ratios:number[]=[];
  for(let i=0;i<5;i++){
    const first=timing(i%2?current:reference,looks);
    const second=timing(i%2?reference:current,looks);
    const a=i%2?second:first,b=i%2?first:second;
    assert.ok(a>0&&b>0);
    before.push(a);after.push(b);ratios.push(a/b);
  }
  console.log([track,mode,looks.length,median(before).toFixed(3),median(after).toFixed(3),median(ratios).toFixed(3)].join(','));
}

console.log('layout,mode,views,previousUs,currentUs,pairedRatio');
for(const track of tracks){
  const record=optimizationRecordFor(track,vehicle,'forward')!;
  const bytes=gunzipSync(readFileSync('public'+replayPath(record)));
  const {lap}=unpackReplay(Uint8Array.from(bytes).buffer,track,vehicle,record);
  const points=lineSamples(lap);
  const xs=track.centerline.map(p=>p.x),ys=track.centerline.map(p=>p.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const bounds={width:x1-x0,height:y1-y0};
  const fit=circuitFit(bounds,390,340);
  const center={x:(x0+x1)/2,y:(y0+y1)/2};
  const build:Look[]=[],follow:Look[]=[],pan:Look[]=[];
  for(let j=0;j<16;j++){
    const car=points[Math.floor(points.length*j/16)];
    const view={...center,...fit,width:390,height:340};
    // Fit, zoomed follow, and free pan including disjoint portions of a lap.
    build.push({car,view});
    const zoom=[4,8,12,18][j%4];
    const angle=fit.rotationRad+(j%5-2)*Math.PI/12;
    const close={...view,x:car.x,y:car.y,pixelsPerMeter:fit.pixelsPerMeter*zoom,rotationRad:angle};
    follow.push({view:close,car});
    const other=points[(Math.floor(points.length*.31)+Math.floor(points.length*j/16))%points.length];
    pan.push({view:{...close,x:other.x+40*Math.cos(j),y:other.y-40*Math.sin(j)},car});
  }
  const reference:Read=(view,car)=>deriveTrackLens(points,view,car);
  const lookup=indexTrackLens(points);
  const current:Read=(view,car)=>lookup(view)(car);
  // A changed line must pay the preparation cost again. Camera motion on
  // the same line reuses this work, as in the map component.
  measure(track.id,'fit',build,reference,(view,car)=>indexTrackLens(points)(view)(car));
  measure(track.id,'follow',follow,reference,current);
  measure(track.id,'pan',pan,reference,current);
}
assert.ok(Number.isFinite(sink));
