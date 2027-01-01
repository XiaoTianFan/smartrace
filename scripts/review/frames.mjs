import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

// Compare full geometry with the clipped draw ranges in the same warmed
// context. Read RGBA directly from GLES before downsampling or JPEG.
export function checkFrames({track,car,specs,stamp,resolution:[w,h],guides,reverse=false}){
  const run=spawnSync(process.execPath,['--import','tsx','scripts/review/native.mts',track,car,...specs],{
    encoding:'utf8',env:{...process.env,W:String(w),H:String(h),CHECK_VISIBILITY:'1',
      REVERSE:reverse?'1':'',GUIDES:guides?'1':'',STAMP:stamp},
  });
  if(run.error)throw run.error;
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  assert.equal(run.status,0,track+' '+car+' visibility check failed');
  const rows=run.stdout.split('\n').filter(s=>s.startsWith('Visibility ')).map(s=>JSON.parse(s.slice(11)));
  assert.deepEqual(rows.map(r=>r.spec),specs);
  for(const r of rows){
    assert.equal(r.track,track);
    assert.equal(r.car,car);
    assert.equal(r.different,0);
    assert.equal(r.worst,0);
    for(const [main,rear] of [r.before,r.after])assert.ok(main>0&&rear>=0);
  }
  return rows;
}
