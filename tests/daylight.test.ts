import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {disposeGroup} from '../src/three/assets';
import {lightLenses} from '../src/three/floodlights';
import sunlight from '../src/three/sunlight.json';
import {daylight,lightFor} from '../src/three/daylight';
import {airAxis,forwardLight} from '../src/three/atmosphere';
import {circuitAir,ridgeMaterial} from '../src/three/relief';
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
    const axis=airAxis(id);
    assert.ok(Math.abs(1-axis.w-style.clouds)<1e-8);
    assert.ok(rig.reflection.sun.distanceTo(new T.Vector3(axis.x,axis.y,axis.z))<1e-8);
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
      assert.ok(sun.target.position.distanceTo(p.clone().addScaledVector(f,1))<texel*.71);
    }
  }
  assert.equal(styles.size,Object.keys(lighting).length);
  const anchor=new T.Vector3(3.31,4,-17),forward=new T.Vector3(0,0,-1);
  const shadow=sun.shadow;
  const startProjection=shadow.camera.projectionMatrix.clone();
  for(const [view,halfSpan,lead] of [['orbit',7,0],['chase',18,5],['driver',6,1]] as const){
    rig.follow(anchor,forward,view);
    const {camera:c,mapSize}=shadow;
    assert.deepEqual([c.left,c.right,c.top,c.bottom],[-halfSpan,halfSpan,halfSpan,-halfSpan]);
    assert.deepEqual(mapSize.toArray(),[1024,1024]);
    assert.equal(c.projectionMatrix.elements[0],1/halfSpan);
    assert.ok(sun.target.position.distanceTo(anchor.clone().addScaledVector(forward,lead))<1.42*halfSpan/1024);
    assert.ok(Math.abs(shadow.normalBias-.016*halfSpan/34)<1e-10);
  }
  assert.ok(shadow.camera.projectionMatrix.equals(startProjection));
  rig.setTrack('yas-marina-gp');
  assert.notEqual(start,world.environment);
  rig.dispose();
  assert.equal(world.environment,null);
  assert.equal(sun.target.parent,null);
  assert.equal(world.getObjectByName('trackside-sky'),undefined);
});

test('the sky, distant relief, opaque track and instanced foliage share the sunlight direction',()=>{
  const axis=airAxis('yas-marina-gp');
  for(const mat of [new T.MeshStandardMaterial(),new T.MeshBasicMaterial()]){
    const standard=mat instanceof T.MeshStandardMaterial;
    const {vertexShader,fragmentShader}=T.ShaderLib[standard?'standard':'basic'];
    const shader={vertexShader,fragmentShader,uniforms:{} as Record<string,T.IUniform>};
    circuitAir(mat,axis);
    mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as T.WebGLRenderer);
    assert.equal(shader.uniforms.airAxis.value,axis);
    assert.ok(shader.fragmentShader.includes(forwardLight));
    assert.equal(shader.vertexShader.includes('airVector=mvPosition.xyz'),!standard);
    assert.equal(shader.fragmentShader.includes('-geometryViewDir'),standard);
    mat.dispose();
  }
  const texture=new T.Texture();
  const ridge=ridgeMaterial(texture,1800,axis);
  assert.equal(ridge.uniforms.airAxis.value,axis);
  assert.ok(ridge.fragmentShader.includes(forwardLight));
  assert.ok(ridge.vertexShader.indexOf('airVector = view.xyz')<ridge.vertexShader.indexOf('view.xyz *='));
  ridge.dispose();texture.dispose();
});

test('night tracks use one lens batch per circuit and release all of its GPU resources',()=>{
  const night=tracks.filter(t=>lightFor(t.id).floodlit).map(t=>t.id).sort();
  assert.deepEqual(night,['bahrain-gp','jeddah-gp','las-vegas-gp','lusail-gp','singapore-gp']);
  const world=new T.Scene(),sun=new T.DirectionalLight();
  world.add(sun);
  const rig=daylight(world,sun,()=>{});
  for(const id of night){
    rig.setTrack(id);
    assert.equal(rig.reflection.frame.w,-2);
    assert.equal(sun.shadow.intensity,.46);
    assert.equal(airAxis(id).w,0);
    const bytes=readFileSync('public/drive/circuits/'+id+'.glb');
    const nodes=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12))).nodes;
    const lamps:number[]=nodes.find((n:{name:string})=>n.name==='Circuit').extras.floodlights;
    const atlas=sunlight[id as keyof typeof sunlight];
    assert.ok(atlas&&'floodlights' in atlas&&atlas.floodlights===lamps.length/6);
    assert.ok(lamps.every(Number.isFinite)&&lamps.length/6>=100,id);
    for(let i=0;i<lamps.length;i+=6)assert.ok(lamps[i+2]>lamps[i+5]+3,id);
    const draw=lightLenses(lamps,()=>1.75);
    const pos=draw.geometry.getAttribute('position');
    assert.equal(pos.count,lamps.length/6);
    assert.ok(Math.abs(pos.getX(0)-lamps[0])<.001);
    assert.ok(Math.abs(pos.getY(0)-lamps[2]-1.75)<.001);
    assert.ok(Math.abs(pos.getZ(0)+lamps[1])<.001);
    assert.ok(draw.material.depthTest&&!draw.material.depthWrite);
    assert.equal(draw.material.blending,T.AdditiveBlending);
    const group=new T.Group().add(draw);
    world.add(group);
    let released=0;
    draw.geometry.addEventListener('dispose',()=>released++);
    draw.material.addEventListener('dispose',()=>released++);
    disposeGroup(group);
    assert.equal(released,2);
    assert.equal(world.getObjectByName('Floodlights'),undefined);
  }
  rig.setTrack('monaco-gp');
  assert.equal(sun.shadow.intensity,1);
  assert.notEqual(rig.reflection.frame.w,-2);
  rig.dispose();
  assert.throws(()=>lightLenses([]),/Invalid circuit lights/);
  assert.throws(()=>lightLenses([1,2,3]),/Invalid circuit lights/);
});
