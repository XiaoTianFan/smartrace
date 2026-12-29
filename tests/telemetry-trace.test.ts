import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {telemetryTrace} from '../src/lib/telemetryTrace';

test('compact SVG traces preserve every original station, pedal hold and seam at display precision',()=>{
  let original=0,compact=0,stations=0;
  for(const track of process.env.ALL_TRACES?tracks:tracks.slice(0,1)){
    for(const vehicle of process.env.ALL_TRACES?vehicleProfiles:vehicleProfiles.slice(1,2)){
      for(const direction of ['forward','reverse'] as const){
        const record=optimizationRecordFor(track,vehicle,direction)!;
        const bytes=gunzipSync(readFileSync('public'+replayPath(record)));
        const {lap}=unpackReplay(Uint8Array.from(bytes).buffer,track,vehicle,record);
        const n=lap.samples.length;
        stations+=n;
        const rows=['speedKph','throttlePct','brakePct','steeringWheelDeg'] as const;
        for(const [index,key] of rows.entries()){
          const pedal=key.endsWith('Pct');
          const extent=Math.max(30,Math.ceil(Math.max(...lap.samples.map(s=>Math.abs(s.steeringWheelDeg)))/30)*30);
          const min=key==='steeringWheelDeg'?-extent:0;
          const max=key==='steeringWheelDeg'?extent:pedal?100:Math.max(40,Math.ceil(lap.maxSpeedKph/40)*40);
          const y0=29+42*index,y1=y0+31;
          const y=(i:number)=>(y1-(Math.max(min,Math.min(max,lap.samples[i%n][key]))-min)/(max-min)*31).toFixed(2);
          const x=(i:number)=>i===n?'1':lap.samples[i].progress.toFixed(7);
          const path=telemetryTrace(lap,key,min,max,y0,y1);
          compact+=path.length;
          const points:[number,number][]=[];
          let px=0,py=0;
          for(const [_,op,a,b] of path.matchAll(/([MLHV])([\d.]+)(?:,([\d.]+))?/g)){
            if(op==='V')py=+a;
            else if(op==='H')px=+a;
            else{px=+a;py=+b}
            points.push([px,py]);
          }
          let segment=0;
          assert.equal(px,1);
          assert.equal(py,+y(0));
          for(let i=0;i<=n;i++){
            const sx=x(i),sy=y(i);
            original+=(!i?'M'+sx+','+sy:pedal?' H'+sx+' V'+sy:' L'+sx+','+sy).length;
            const position=+sx;
            while(segment+1<points.length&&points[segment+1][0]<=position)segment++;
            const [left,value]=points[segment];
            assert.equal(value,+sy);
            if(left<position||pedal&&i<n){
              assert.ok(points[segment+1][0]>position);
              assert.equal(points[segment+1][1],value);
            }
          }
        }
      }
    }
  }
  assert.ok(compact<original*.75);
  console.log({stations,originalCharactersForTwoStockTraces:2*original,compactCharacters:compact});
});
