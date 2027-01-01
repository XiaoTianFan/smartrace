import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {tracks} from '../src/data';
import {packCatalog} from '../scripts/pack-catalog';
import {expandCatalog} from '../src/lib/trackWire';
import {lightFor} from '../src/three/atmosphere';
import {preloadDrive} from '../src/lib/drivePreload';
import {trackOptimizationFingerprint} from '../src/model/optimizationCatalog';

test('catalog compression reproduces every reference coordinate, profile and fingerprint',()=>{
  const packed=packCatalog(tracks);
  assert.ok(packed.every(t=>!Array.isArray(t.centerline)));
  const payload=JSON.stringify(packed);
  assert.ok(payload.length<JSON.stringify(tracks).length/4);
  const restored=expandCatalog(JSON.parse(payload));
  assert.deepEqual(restored,tracks);
  assert.deepEqual(restored.map(trackOptimizationFingerprint),tracks.map(trackOptimizationFingerprint));
});

test('irregular spacing and widths or coordinates beyond packed precision stay intact',()=>{
  const input=structuredClone(tracks.slice(0,3));
  input[0].centerline[9].u+=1.1e-12;
  input[1].centerline[6].widthRightM+=.10000001;
  input[2].centerline[17].x-=1e-8;
  const packed=packCatalog(input);
  assert.ok(packed.every(t=>Array.isArray(t.centerline)));
  assert.deepEqual(expandCatalog(JSON.parse(JSON.stringify(packed))),input);
});

test('only a GPU driving view hints the selected geometry and matching illumination',()=>{
  const hints=(view:'drive'|'map',gpu=true,id='cota-gp')=>renderToStaticMarkup(
    createElement(function Test(){
      preloadDrive(view,id,'aeroFormula',gpu);
      preloadDrive(view,id,'aeroFormula',gpu);
      return null;
    }));
  assert.equal(hints('map'),'');
  assert.equal(hints('drive',false),'');
  for(const {id} of tracks){
    const light=lightFor(id);
    const dusk=light.floodlit||light.elevation<=12;
    const tags=hints('drive',true,id);
    const paths=Array.from(tags.matchAll(/href="([^"]+)"/g),match=>match[1]);
    assert.equal(paths.length,new Set(paths).size);
    assert.deepEqual(paths.filter(url=>url.endsWith('.glb')).sort(),
      ['/drive/circuits/'+id+'.glb','/drive/models/aeroFormula.glb']);
    assert.deepEqual(paths.filter(url=>url.endsWith('.hdr')),
      ['/drive/probe-'+(dusk?'dusk':'day')+'.hdr'],id);
    assert.deepEqual(paths.filter(url=>/\/(?:sky|evening)\.webp$/.test(url)),[dusk?'/drive/evening.webp':'/drive/sky.webp'],id);
    assert.deepEqual(paths.filter(url=>url.includes('/drive/light/')),
      light.floodlit?['/drive/light/'+id+'.webp']:[],id);
    assert.equal(paths.length,(tags.match(/crossorigin=/g)||[]).length);
    for(const path of paths)assert.ok(existsSync('public'+path),path);
  }
});
