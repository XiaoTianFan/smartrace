// Repeat the indexed vs complete-surface comparison without launching a browser.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';

const {resolution:[width,height],views}=JSON.parse(readFileSync('docs/reference/visibility.json','utf8'));
let before=0,after=0,checked=0;
for(const track of new Set(views.map(v=>v.track))){
  const rows=views.filter(v=>v.track===track);
  const car=rows[0].car;
  assert.ok(rows.every(v=>v.car===car));
  const options={encoding:'utf8',env:{...process.env,W:String(width),H:String(height),
    CHECK_VISIBILITY:'1',GUIDES:'1',STAMP:'review'}};
  const run=spawnSync(process.execPath,['--import','tsx','scripts/review/native.mts',
    track,car,...rows.map(v=>v.spec)],options);
  if(run.error)throw run.error;
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  assert.equal(run.status,0,track+' failed, see Visibility for mismatches');
  const result=run.stdout.split('\n').filter(x=>x.startsWith('Visibility ')).map(x=>JSON.parse(x.slice(11)));
  assert.equal(result.length,rows.length);
  for(const r of result){
    assert.equal(r.different,0);
    before+=r.before[0]+r.before[1];
    after+=r.after[0]+r.after[1];
    checked++;
  }
}
console.log(JSON.stringify({checked,before,after,reduction:1-after/before}));
