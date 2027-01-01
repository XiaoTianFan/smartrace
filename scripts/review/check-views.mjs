// Repeat the indexed vs complete-surface comparison without launching a browser.
import {checkFrames} from './frames.mjs';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';

const {resolution:[width,height],views}=JSON.parse(readFileSync('docs/reference/visibility.json','utf8'));
let before=0,after=0,checked=0;
for(const track of new Set(views.map(v=>v.track))){
  const rows=views.filter(v=>v.track===track);
  const car=rows[0].car;
  assert.ok(rows.every(v=>v.car===car));
  const result=checkFrames({track,car,specs:rows.map(r=>r.spec),stamp:'review',resolution:[width,height],guides:true});
  for(const r of result){
    before+=r.before[0]+r.before[1];
    after+=r.after[0]+r.after[1];
    checked++;
  }
}
console.log(JSON.stringify({checked,before,after,reduction:1-after/before}));
