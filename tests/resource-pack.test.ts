import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {tracks} from '../src/data';
import {checkDriveHeader,requireDriveAssets} from '../scripts/drive-assets';

test('the deploy gate catches missing materials, incomplete GLBs and stray pointer files',()=>{
  const files:Record<string,string>={};
  const catalog=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8'));
  for(const f of readdirSync('public/drive',{recursive:true,withFileTypes:true})){
    if(!f.isFile())continue;
    const path=f.parentPath.replaceAll('\\','/')+'/'+f.name;
    checkDriveHeader(path,readFileSync(path));
    files[path.slice('public'.length)]=path;
  }
  requireDriveAssets(files,catalog.records);
  assert.equal(Object.keys(files).filter(x=>x.startsWith('/drive/contact/')).length,3);
  for(const path of ['/drive/finish.webp','/drive/contact/aeroFormula.webp']){
    assert.throws(()=>requireDriveAssets({...files,[path]:''},catalog.records),new RegExp(path));
  }
  const ids=tracks.map(track=>track.id).sort();
  assert.equal(ids.length,37);
  const forCategory=(key:string)=>Object.keys(files).filter(x=>x.startsWith('/drive/'+key+'/')).sort();
  assert.deepEqual(forCategory('terrain'),ids.filter(id=>!/^indy-|^yas-marina-/.test(id)).map(id=>'/drive/terrain/'+id+'.webp').sort());
  assert.equal(Object.keys(files).filter(x=>x.startsWith('/drive/canopy/')).length,4);
  assert.throws(()=>requireDriveAssets({...files,'/drive/canopy/fir_tree_01.webp':''},catalog.records),/canopy\/fir_tree_01/);
  assert.deepEqual(forCategory('radiance'),ids.map(id=>'/drive/radiance/'+id+'.webp').sort());
  assert.throws(()=>requireDriveAssets({...files,'/drive/radiance/cota-gp.webp':''},catalog.records),/radiance\/cota-gp/);
  assert.throws(()=>requireDriveAssets({...files,'/drive/terrain/cota-gp.webp':''},catalog.records),/terrain\/cota-gp/);
  assert.throws(()=>requireDriveAssets({...files,'/drive/light/cota-gp.webp':''},catalog.records),/light\/cota-gp/);
  assert.throws(()=>requireDriveAssets({...files,'/drive/glass-touringRWD.webp':''},catalog.records),/glass-touringRWD/);
  assert.throws(()=>requireDriveAssets({...files,'/drive/models/touringRWD-ink.webp':''},catalog.records),/touringRWD-ink/);
  assert.deepEqual(forCategory('acoustics'),ids.map(id=>'/drive/acoustics/'+id+'.srf').sort());
  const bank=readFileSync('public/drive/sound/paddock.srb');
  bank.write('v8',8);
  assert.throws(()=>checkDriveHeader('paddock.srb',bank),/Invalid production replay resource/);
  for(const suffix of ['.webp','.png','.glb','.slp','.hdr','.srb','.srf']){
    const id=Object.keys(files).find(path=>path.endsWith(suffix))!;
    const path=files[id];
    assert.throws(()=>requireDriveAssets({...files,[id]:''},catalog.records),e=>String(e).includes(id));
    const pointer=Buffer.from('version https://git-lfs.github.com/spec/v1\n');
    assert.throws(()=>checkDriveHeader(path,pointer),/Invalid production replay resource/);
    if(['.glb','.webp','.png','.srb','.srf'].includes(suffix)){
      const bytes=readFileSync(path);
      assert.throws(()=>checkDriveHeader(path,bytes.subarray(0,-8)),/Invalid production replay resource/);
    }
  }
});
