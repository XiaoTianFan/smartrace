// Optional, local export. Render from the root with Node, ANGLE and FFmpeg.
// No broadcast clips, camera images or music are processed by this tool.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {existsSync,readdirSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';

const read=path=>JSON.parse(readFileSync(path,'utf8'));
const out=resolve('qa/calendar/tour');
const cues={
  'albert-park-gp':'3200', 'shanghai-gp':'4360_chase', 'suzuka-gp':'2395_onboard',
  'bahrain-gp':'2660_chase', 'jeddah-gp':'5220', 'miami-gp':'1390_chase',
  'imola-gp':'0_onboard','monaco-gp':'1700', 'barcelona-gp':'3160_chase',
  'montreal-gp':'3925','hungaroring-gp':'4290_chase','zandvoort-gp':'735_onboard',
  'monza-gp':'3380','madrid-gp':'2660_chase', 'baku-gp':'2635',
  'singapore-gp':'2795_chase', 'mexico-city-gp':'3800_onboard',
  'interlagos-gp':'180', 'las-vegas-gp':'1490_chase', 'lusail-gp':'5160',
};
const args=process.argv.slice(2),requested=args.filter(a=>!a.startsWith('--'));
if(!args.includes('--render')&&!args.includes('--assemble'))
  throw new Error('Choose --render [layout IDs] and/or --assemble');
const tracks=read('src/data/tracks-season26.json');
assert.deepEqual(tracks.map(t=>t.id),Object.keys(cues));
const selected=tracks.filter(t=>!requested.length||requested.includes(t.id));
assert.equal(selected.length,requested.length||tracks.length);
const w=1920,h=1080,frames=120,hz=48000,seconds=frames/30;
const run=(exe,args,env={},cwd=process.cwd())=>{
  const p=spawnSync(exe,args,{cwd,stdio:'inherit',env:{...process.env,...env}});
  if(p.error)throw p.error;
  assert.equal(p.status,0,'Failed to run '+exe);
};
const stamp=id=>{
  const v=createHash('sha256');
  for(const path of ['public/drive/laps/'+id+'.aeroFormula.forward.slp','public/drive/circuits/'+id+'.glb',
    'public/drive/acoustics/'+id+'.srf','scripts/review/clip.mts','scripts/review/sound.mts','src/audio/engine.wasm',
    'public/drive/sound/paddock.srb','public/drive/models/aeroFormula.glb',
    ...['terrain','radiance','light'].map(type=>'public/drive/'+type+'/'+id+'.webp'),
    'scripts/review/native.mts','scripts/review/context.mts','src/lib/paceProfile.ts','src/audio/powertrain.ts',
    ...readdirSync('src/three').filter(p=>p.endsWith('.ts')).sort().map(p=>'src/three/'+p)])
    v.update(readFileSync(path));
  v.update(JSON.stringify([tracks.find(t=>t.id===id),cues[id],w,h,frames,hz,
    Object.keys(read('tools/season26/gallery.json'))]));
  for(const source of ['data/qualifying-curves','data/activation-marks','three/boardSpace','three/sunlight','three/lighting']){
    const records=read('src/'+source+'.json');
    v.update(JSON.stringify(records[id]??records[id+'-2026']??null));
  }
  return v.digest('hex');
};
const digest=(base,key)=>{
  const v=createHash('sha256').update(key);
  for(const ext of ['.mp4','.wav','.json'])v.update(readFileSync(base+ext));
  return v.digest('hex');
};
const verified=(base,key)=>{
  if(!['.mp4','.wav','.json','.sha256'].every(ext=>existsSync(base+ext)))return false;
  return readFileSync(base+'.sha256','utf8')===digest(base,key);
};
mkdirSync(out,{recursive:true});
if(args.includes('--render'))for(const {id} of selected){
  const base=resolve(out,id);
  const key=stamp(id);
  if(args.includes('--reuse')&&verified(base,key)){
    console.log('Reused verified recording for '+id);
    continue;
  }
  rmSync(base+'.sha256',{force:true});
  run(process.execPath,['--import','tsx','scripts/review/native.mts',id,'aeroFormula',cues[id]],
    {W:w,H:h,CLIP:base,CLIP_FRAMES:frames,GUIDES:'',REVERSE:'',BENCH_FRAMES:''});
  const {first,view}=read(base+'.json');
  rmSync(base+'.wav',{force:true});
  run(process.execPath,['--import','tsx','scripts/review/sound.mts',base+'.wav','aeroFormula',id,
    String(first),String(seconds),view],{HZ:hz,FPS:60,REVERSE:'',RATE:1});
  assert.equal(key,stamp(id));
  writeFileSync(base+'.sha256',digest(base,key));
}
if(args.includes('--assemble')){
  const meta=[';FFMETADATA1','title=SmartRace Grand Prix circuits','artist=SmartRace'];
  const files=[],sound=[];
  for(const [i,{id,shortName}] of selected.entries()){
    const base=resolve(out,id);
    assert(verified(base,stamp(id)),'Recording missing or changed at '+id);
    const r=read(base+'.json');
    assert.deepEqual([r.track,r.car,r.count,r.spec,r.w,r.h],[id,'aeroFormula',frames,cues[id],w,h]);
    files.push("file '"+id+".mp4'");
    meta.push('[CHAPTER]','TIMEBASE=1/30','START='+i*frames,'END='+(i+1)*frames,'title='+shortName);
    const pcm=readFileSync(base+'.wav').subarray(44);
    assert.equal(pcm.byteLength,hz*4*seconds);
    const fade=.025*hz;
    for(let j=0;j<fade;j++)for(let ch=0;ch<2;ch++){
      const b=4*j+ch*2;
      pcm.writeInt16LE(Math.round(pcm.readInt16LE(b)*j/fade),b);
    }
    sound.push(pcm);
  }
  writeFileSync(resolve(out,'mix.raw'),Buffer.concat(sound));
  writeFileSync(resolve(out,'parts.txt'),files.join('\n')+'\n');
  writeFileSync(resolve(out,'chapters.txt'),meta.join('\n')+'\n');
  run('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-i','parts.txt',
    '-f','s16le','-ar',String(hz),'-ac','2','-i','mix.raw','-i','chapters.txt',
    '-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2','-c:v','copy','-c:a','aac',
    '-b:a','192k','-movflags','+faststart','SmartRace.mp4'],{},out);
  console.log(resolve(out,'SmartRace.mp4'),selected.length,'circuits,',selected.length*seconds,'seconds');
}
