import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {circuitVisibility} from '../src/three/visibility';
import {loadVehicle} from '../src/three/vehicleAsset';
import {vehicleProfiles} from '../src/model';
import {createGhost} from '../src/three/ghost';

function frustum(x:number,span:number){
  const camera=new T.OrthographicCamera(-span,span,3,-3,.01,10);
  camera.position.set(x,0,3);
  camera.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
}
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
    let skipped=0,proxyCount=0;
    car.setPose(0,0,0,true);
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
    assert.equal(proxyCount,6);
    assert.ok(skipped>30000);
    const body=car.group.getObjectByName('Coachwork-Lacquer') as T.Mesh;
    assert.equal(body.geometry,outer.geometry);
    assert.equal(outer.onBeforeRender,T.Mesh.prototype.onBeforeRender);
    car.setPose(0,0,0,false);
    body.onBeforeRender(...args,body.geometry,body.material as T.Material,new T.Group());
    assert.equal(outer.geometry.drawRange.count,Infinity);
    ghost.dispose();car.dispose();
  }
});
