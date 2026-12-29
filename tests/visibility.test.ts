import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {circuitVisibility} from '../src/three/visibility';
import {loadVehicle} from '../src/three/vehicleAsset';
import {vehicleProfiles} from '../src/model';
import {createGhost} from '../src/three/ghost';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {sampleLapAtProgress} from '../src/model';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';

function frustum(x:number,span:number){
  const camera=new T.OrthographicCamera(-span,span,3,-3,.01,10);
  camera.position.set(x,0,3);
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}

test('only a small ghost switches to shared coarse geometry and it recovers on zoom',async()=>{
  const track=tracks.find(t=>t.id==='cota-gp')!;
  for(const vehicle of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    const record=optimizationRecordFor(track,vehicle,'forward')!;
    const payload=gunzipSync(readFileSync('public'+replayPath(record)));
    const {lap}=unpackReplay(Uint8Array.from(payload).buffer,track,vehicle,record);
    const f=sampleLapAtProgress(lap,680/track.lengthM);
    const camera=new T.PerspectiveCamera(59,16/9,.075,1200);
    car.setPose(0,0,0,true);
    car.group.position.set(f.x,f.elevationM,55-f.y);
    const ghost=createGhost(car),sources=new Set<T.BufferGeometry>();
    car.group.traverse(o=>{if(o instanceof T.Mesh&&o.layers.isEnabled(1))sources.add(o.geometry)});
    function count(){
      let triangles=0,draws=0,coarse=0,windows=0;
      ghost.group.traverseVisible(o=>{
        if(!(o instanceof T.Mesh))return;
        assert.equal(o.layers.mask,1);
        if(o.name.startsWith('Distant-')){
          assert.ok(sources.has(o.geometry));coarse++;
        }
        if(o.name.endsWith('-Window'))windows++;
        triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
        draws++;
      });
      return {triangles,draws,coarse,windows};
    }
    camera.position.set(f.x,f.elevationM,15-f.y);
    ghost.update(lap,f,true,camera);
    const detailed=count();
    assert.ok(detailed.triangles>100000&&detailed.coarse===0);
    camera.position.copy(car.group.position);
    ghost.update(lap,f,true,camera);
    const distant=count();
    assert.ok(distant.coarse===6&&distant.windows===detailed.windows);
    assert.ok(distant.triangles<detailed.triangles/4&&distant.draws<detailed.draws/2);
    console.log(vehicle.id,'ghost detail',detailed,distant);
    const wheel=ghost.group.getObjectByName('rear-left-wheel')!;
    assert.equal(wheel.rotation.x,-f.sM/(car.rearRadiusM??car.wheelRadiusM));
    const pivot=ghost.group.getObjectByName('front-right-steering')!;
    assert.equal(pivot.rotation.y,T.MathUtils.degToRad(f.roadWheelDeg));
    camera.position.set(f.x,f.elevationM,21*camera.projectionMatrix.elements[5]-f.y);
    ghost.update(lap,f,true,camera);
    assert.deepEqual(count(),distant);
    camera.position.copy(car.group.position);
    ghost.update(lap,f,false,camera);
    assert.equal(ghost.group.visible,false);
    camera.zoom=2;camera.updateProjectionMatrix();
    ghost.update(lap,f,true,camera);
    assert.deepEqual(count(),detailed);
    car.group.traverse(o=>{
      if(o instanceof T.Mesh&&sources.has(o.geometry)){
        assert.ok(o.layers.isEnabled(1)&&o.castShadow);
      }
    });
    ghost.dispose();car.dispose();
  }
});
test('a shadow draw cannot overwrite queued road spans and contiguous tiles use one draw',()=>{
  const road=new T.Group();
  const surface=new T.Mesh(new T.BoxGeometry(30,1,1),new T.MeshStandardMaterial());
  const geometry=surface.geometry;
  const ranges:number[]=[];
  for(let i=0;i<5;i++){
    const x=6*(i-2);
    ranges.push(6*i,6,x-1,-1,-1,x+1,1,1);
  }
  surface.userData.ranges=ranges;
  road.add(surface);
  circuitVisibility(road);
  const camera=frustum(-9,4.5),light=frustum(12,1.5);
  assert.ok(surface.intersectsFrustum(camera));
  const queued=geometry.groups[0];
  assert.ok(surface.intersectsFrustum(light));
  assert.deepEqual(geometry.groups,[{start:24,count:6,materialIndex:0}]);
  assert.deepEqual(queued,{start:0,count:12,materialIndex:0});
  assert.ok(surface.intersectsFrustum(camera));
  assert.equal(geometry.groups[0],queued);
  assert.equal(surface.intersectsFrustum(frustum(3,1)),false);
});

test('an edited line refreshes bounds, including the partial final span',()=>{
  const road=new T.Group(),line=new T.Mesh(new T.BufferGeometry());
  line.name='racing-line';
  const xyz=new Float32Array(6*3*245);
  for(let i=0;i<xyz.length;i+=3)xyz[i]=i<6*3*240?-4:4;
  const position=new T.BufferAttribute(xyz,3);
  const g=line.geometry;
  g.setAttribute('position',position);
  g.boundingSphere=new T.Sphere(new T.Vector3(),10);
  road.add(line);
  circuitVisibility(road);
  const camera=frustum(4,1);
  assert.ok(line.intersectsFrustum(camera));
  assert.deepEqual(g.groups,[{start:1440,count:30,materialIndex:0}]);
  for(let i=0;i<xyz.length;i+=3)xyz[i]=4;
  position.needsUpdate=true;
  assert.ok(line.intersectsFrustum(camera));
  assert.deepEqual(g.groups,[{start:0,count:1470,materialIndex:0}]);
});

test('only the cockpit skips rear triangles and the ghost and sun retain their own surfaces',async()=>{
  for(const vehicle of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    const ghost=createGhost(car);
    const outer=ghost.group.getObjectByName('Coachwork-Lacquer') as T.Mesh;
    const active=new T.PerspectiveCamera(75,16/9,.084,1200);
    const scene=new T.Scene();
    const renderer={} as T.WebGLRenderer;
    const args=[renderer,scene,active] as const;
    let skipped=0,behindInHiddenBody=0,proxyCount=0;
    const exterior=car.group.getObjectByName('Exterior')!;
    car.setPose(0,0,0,true);
    assert.equal(exterior.visible,false);
    car.group.updateMatrixWorld(true);
    car.group.traverse(object=>{
      if(!(object instanceof T.Mesh))return;
      if(object.layers.isEnabled(1)){
        assert.ok(object.castShadow&&!object.layers.test(active.layers));
        assert.equal(object.parent?.name,object.userData.pivot);
        assert.equal(ghost.group.getObjectByName(object.name),undefined);
        proxyCount++;
        return;
      }
      const g:T.BufferGeometry=object.geometry;
      const name=object.parent?.name;
      if(g.index&&object.parent===exterior&&object.name!=='Exterior-Window'){
        // Complete outer panels now live under Exterior. Count only their
        // triangles wholly behind the eye, with the same conservative test
        // as the shared panels below. The glass is reused by Windscreen.
        const behind=new Uint8Array(g.attributes.position.count);
        const p=new T.Vector3();
        for(let i=0;i<behind.length;i++){
          p.fromBufferAttribute(g.attributes.position,i).applyMatrix4(object.matrixWorld).sub(car.driverEye);
          behind[i]=Number(p.z>.04+.11*Math.abs(p.x)+.245*Math.abs(p.y));
        }
        const index=g.index.array;
        for(let i=0;i<index.length;i+=3){
          if(behind[index[i]]&&behind[index[i+1]]&&behind[index[i+2]])behindInHiddenBody+=3;
        }
        return;
      }
      if(!g.index||!['Coachwork','Interior'].includes(name??''))return;
      const call=[...args,g,object.material,new T.Group()] as const;
      object.onBeforeRender(...call);
      const near=g.drawRange.count;
      if(near<g.index.count){
        skipped+=g.index.count-near;
        assert.equal(near%3,0);
        // Every excluded triangle must be wholly behind every supported eye.
        const point=new T.Vector3();
        for(let i=near;i<g.index.count;i++){
          point.fromBufferAttribute(g.attributes.position,g.index.getX(i)).applyMatrix4(object.matrixWorld).sub(car.driverEye);
          assert.ok(point.z>.04+.11*Math.abs(point.x)+.245*Math.abs(point.y));
        }
      }
      object.onAfterRender(...call);
      assert.equal(g.drawRange.count,Infinity);
    });
    assert.equal(proxyCount,12);
    assert.ok(skipped>0,vehicle.id+' must also cull individual shared-panel triangles');
    assert.ok(skipped+behindInHiddenBody>30000,vehicle.id+' must omit more than 10,000 triangles behind the eye');
    console.log(vehicle.id,'rear triangles omitted by range / panel',skipped/3,behindInHiddenBody/3);
    const body=car.group.getObjectByName('Coachwork-Lacquer') as T.Mesh;
    assert.equal(body.geometry,outer.geometry);
    assert.equal(outer.onBeforeRender,T.Mesh.prototype.onBeforeRender);
    car.setPose(0,0,0,false);
    assert.equal(exterior.visible,true);
    body.onBeforeRender(...args,body.geometry,body.material as T.Material,new T.Group());
    assert.equal(outer.geometry.drawRange.count,Infinity);
    ghost.dispose();car.dispose();
  }
});
