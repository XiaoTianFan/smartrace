import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {daylight,lightFor} from '../src/three/daylight';
import {tracks} from '../src/data';
import lighting from '../src/three/lighting.json';

test('all circuits have a keyed lighting study and switching layouts keeps only one sky',()=>{
  const world=new T.Scene();
  const sun=new T.DirectionalLight();
  const fill=new T.HemisphereLight();
  world.add(sun,fill);
  const rig=daylight(world,sun,()=>{});
  const styles=new Set();
  rig.setTrack('cota-gp');
  const start=world.environment;
  const light=sun.intensity;
  rig.setTrack('spa-francorchamps-gp');
  assert.equal(start,world.environment);
  assert.notEqual(light,sun.intensity);
  for(const {id} of tracks){
    rig.setTrack(id);
    const style=lightFor(id);
    styles.add(style);
    assert.equal(style.power,sun.intensity);
    assert.equal(style.fill,fill.intensity);
    assert.ok(world.fog instanceof T.FogExp2);
    assert.equal(style.density,world.fog.density);
    assert.equal(world.children.filter(x=>x.name==='trackside-sky').length,1);
    const up=new T.Vector3(0,1,0);
    for(const n of [0,.01,1,1337]){
      const p=new T.Vector3(n,87.6,n*.882);
      const f=new T.Vector3(0,0,-1);
      rig.follow(p,f);
      const dir=sun.position.clone().sub(sun.target.position).normalize();
      assert.ok(Math.abs(dir.y-Math.sin(T.MathUtils.degToRad(style.elevation)))<1e-8);
      const c=sun.shadow.camera;
      const texel=(c.right-c.left)/sun.shadow.mapSize.x;
      const u=up.clone().cross(dir).normalize();
      const v=dir.clone().cross(u).normalize();
      for(const axis of [u,v]){
        const grid=axis.dot(sun.target.position)/texel;
        assert.ok(Math.abs(grid-Math.round(grid))<1e-7);
      }
      assert.ok(sun.target.position.distanceTo(p.clone().addScaledVector(f,19))<texel*.71);
    }
  }
  assert.equal(styles.size,Object.keys(lighting).length);
  rig.setTrack('yas-marina-gp');
  assert.notEqual(start,world.environment);
  rig.dispose();
  assert.equal(world.environment,null);
  assert.equal(sun.target.parent,null);
  assert.equal(world.getObjectByName('trackside-sky'),undefined);
});
