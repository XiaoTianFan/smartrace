// Extend the circuit index's three driving views to every car and direction.
// Run after publishing the five standard views with calendar.mjs.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {checkFrames} from './frames.mjs';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const {resolution,guides,views}=read('docs/reference/visibility.json');
const {records}=read('src/data/optimized-setups.json');
const tracks=['tracks','tracks-grandprix','tracks-season26'].flatMap(name=>read('src/data/'+name+'.json'));
const args=process.argv.slice(2),names=args.filter(s=>!s.startsWith('--'));
const out='qa/calendar/fleet';
const rows=['track,car,direction,view,stationM,fullMain,fullRear,visibleMain,visibleRear,differentBytes,maxDifference'];
const modes=['driver','onboard','chase'];
const render=args.includes('--render'),report=args.includes('--report');
assert.ok(render||report,'Pass --render [layout IDs] or --report');
assert.ok(!report||!names.length,'Report includes all layouts');
assert.ok(names.every(id=>tracks.some(t=>t.id===id)));
assert.equal(views.length,tracks.length*5);
assert.equal(records.length,tracks.length*6);
mkdirSync(out,{recursive:true});
for(const {id:track,lengthM} of tracks){
  if(names.length&&!names.includes(track))continue;
  const anchors=views.filter(v=>v.track===track);
  assert.equal(anchors.length,5);
  const index=[anchors[1],anchors[4],anchors[2]];
  assert.ok(/^\d+$/.test(index[0].spec)&&index[1].spec===index[0].spec+'_onboard'&&index[2].spec.endsWith('_chase'));
  const cars=records.filter(r=>r.trackId===track);
  assert.equal(new Set(cars.map(r=>r.vehicleId+'/'+r.direction)).size,6);
  for(const {vehicleId:car,direction} of cars){
    const reverse=direction==='reverse';
    // Use the same piece of asphalt in reverse, even at the timing seam.
    const specs=index.map(v=>reverse?v.spec.replace(/^\d+/,m=>String((lengthM-Number(m))%lengthM)):v.spec);
    const file=out+'/'+track+'.'+car+'.'+direction+'.json';
    if(render){
      const result=!reverse&&car===index[0].car?index:
        checkFrames({track,car,specs,resolution,guides,reverse,stamp:'fleet-'+direction});
      writeFileSync(file,JSON.stringify({direction,result})+'\n');
    }
    if(!report)continue;
    const saved=read(file);
    assert.equal(saved.direction,direction);
    assert.deepEqual(saved.result.map(v=>v.spec),specs);
    saved.result.forEach(({track:id,car:vehicle,spec,before,after,different,worst},i)=>{
      assert.ok(track===id&&car===vehicle&&different===0&&worst===0);
      assert.ok(before[0]>0&&after[0]>0);
      // Retain fractional metres on reversed laps such as the SCCA Runoffs.
      const station = Number(Number(spec.split('_')[0]).toFixed(6));
      assert.ok(station>=0 && station<lengthM);
      rows.push([track,car,direction,modes[i],station,...before,...after,different,worst].join(','));
    });
  }
}
if(report){
  assert.equal(rows.length,records.length*modes.length+1);
  writeFileSync('docs/reference/fleet.csv',rows.join('\n')+'\n');
  console.log(records.length,'stock laps,',rows.length-1,'views compared at',resolution.join(' × '));
}
