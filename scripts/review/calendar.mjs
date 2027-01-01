// Bake the complete circuit index from stock replays and check that
// geometry culling changes no captured pixel, including rear-view mirrors.
import {checkFrames} from './frames.mjs';
import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const gallery=read('tools/season26/gallery.json');
const tracks=read('src/data/tracks-season26.json');
const guides=read('data-sources/season26/reference.json');
const report='docs/reference/visibility.json';
const {resolution:[w,h],guides:lines,views}=read(report);
const car='aeroFormula',stamp='calendar';
const output='qa/calendar/views';
const args=process.argv.slice(2),named=args.filter(x=>!x.startsWith('--'));
// Preserve each earlier circuit's authored viewing positions and car choice.
const originals=new Map();
for(const row of views){
  if(gallery[row.track])continue;
  let group=originals.get(row.track);
  if(!group)originals.set(row.track,group={id:row.track,car:row.car,specs:[]});
  assert.equal(row.car,group.car);
  group.specs.push(row.spec);
}
assert.deepEqual(Object.keys(gallery),tracks.map(t=>t.id));
mkdirSync(output,{recursive:true});
const positions=({driver,chase,orbit})=>['0',String(driver),chase+'_chase',orbit+'_orbit',driver+'_onboard'];
const file=id=>output+'/'+id+'.json';
if(args.includes('--render')){
  const shots=[...originals.values(),...tracks.map(({id,lengthM})=>{
    const specs=positions(gallery[id]);
    assert.ok(specs.every(s=>parseInt(s)>=0&&parseInt(s)<lengthM));
    return {id,car,specs};
  })];
  const selected=shots.filter(t=>!named.length||named.includes(t.id));
  assert.equal(selected.length,named.length||shots.length);
  for(const {id,car,specs} of selected){
    assert.equal(specs.length,5);
    assert.equal(new Set(specs).size,5);
    const result=checkFrames({track:id,car,specs,stamp,resolution:[w,h],guides:lines});
    writeFileSync(file(id),JSON.stringify(result)+'\n');
  }
}
if(args.includes('--publish')){
  const index='docs/circuit-index.md';
  const old=readFileSync(index,'utf8');
  const preamble=old.slice(0,old.indexOf('## '));
  const body=old.slice(old.indexOf('## North America'));
  assert.ok(body.includes('## North America'));
  const all=[];
  for(const {id,car,specs} of originals.values()){
    const samples=read(file(id));
    assert.deepEqual(samples.map(r=>r.spec),specs);
    assert.ok(samples.every(r=>r.track===id&&r.car===car&&r.different===0&&r.worst===0));
    all.push(...samples);
    const driver=specs[1];
    const thumb='screenshots/guide/'+id+'.jpg';
    const row=body.split('\n').find(line=>line.includes(thumb));
    assert.ok(row?.includes('?view=driver&track='+id+'&car='+car+'&at='+driver+')'),id+' thumbnail link');
    copyFileSync('qa/'+stamp+'-'+id+'-'+car+'-'+driver+'.jpg','docs/'+thumb);
  }
  const cards=['## Grand Prix calendar additions','',
    'Each **Qualifying** link opens the speed chart for that season. The driver selector lets you inspect the indicated lap where available. '
    +'The [timing and line study](pace/season26/README.md) explains the comparison and its limits.','',
    '| Circuit view | What to look for |','| --- | --- |'];
  for(const {id,lengthM,shortName:name} of tracks){
    const samples=read(file(id));
    const g=gallery[id],{driver,orbit,chase}=g;
    assert.deepEqual(samples.map(r=>r.spec),positions(g));
    assert.ok(samples.every(r=>r.track===id&&r.car===car&&r.different===0&&r.worst===0));
    all.push(...samples);
    const prefix='https://smartrace.xiaotianfanx.com/?view=';
    const href=(mode='driver',at=driver)=>prefix+mode+'&track='+id+'&car='+car+'&at='+at;
    const other=href('driver',(lengthM-driver)%lengthM)+'&dir=reverse';
    const {year,driver:code}=guides[id];
    const chart=href('map')+'&panel=pace&year='+year+'&channel=speed';
    const links=['[Driver]('+href()+')','[Onboard]('+href('onboard')+')','[Reverse]('+other+')','[Chase]('+href('chase',chase)+')',
      '[Orbit]('+href('orbit',orbit)+')','[Widths](reference/sections/'+id+'.md)',
      '[Qualifying · '+code+' '+year+']('+chart+')'];
    const thumbnail='screenshots/guide/'+id+'.jpg';
    const view=g.cover??'driver';
    assert.ok(['driver','chase','onboard'].includes(view));
    const at=view==='chase'?chase:driver;
    const spec=String(at)+(view==='driver'?'':'_'+view);
    assert.ok(samples.some(r=>r.spec===spec));
    copyFileSync('qa/'+stamp+'-'+id+'-'+car+'-'+spec+'.jpg','docs/'+thumbnail);
    const url=href(view,at);
    cards.push('| [<img src="'+thumbnail+'" width="304" alt="'+name+' · '+g.title+'"/>]('+url+') | **['+name+']('+url+')**<br>'+
      g.title+' · '+at+' m · Formula · '+view+'<br><br>'+g.caption+'<br><br>'+links.join(' · ')+' |');
  }
  const n=new Set(all.map(r=>r.track)).size;
  assert.equal(all.length,n*5);
  const measurements=readFileSync('docs/reference/sections.csv','utf8').trim().split('\n').length-1;
  const intro=preamble.replace(/The \d+ layouts/,'The '+n+' layouts')
    .replace(/all [0-9,]+ side measurements/,'all '+measurements.toLocaleString('en-US')+' side measurements');
  writeFileSync(index,intro+cards.join('\n')+'\n\n'+body);
  const previous=readFileSync(report,'utf8');
  const head=previous.slice(0,previous.indexOf('"views": [')+10);
  assert.ok(head.endsWith('['));
  writeFileSync(report,head+'\n'+all.map(r=>'    '+JSON.stringify(r)).join(',\n')+'\n  ]\n}\n');
  const total=k=>all.reduce((sum,v)=>sum+v[k][0]+v[k][1],0);
  console.log({layouts:n,frames:all.length,before:total('before'),after:total('after'),measurements});
}
if(!args.includes('--render')&&!args.includes('--publish'))console.log('Pass --render [layout IDs] or --publish');
