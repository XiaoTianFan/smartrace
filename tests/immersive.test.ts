import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Mesh,InstancedMesh,PerspectiveCamera,Vector3,Raycaster,Vector2} from 'three';
import {tracks} from '../src/data';
import {defaultLineSetup,simulateLap,vehicleProfiles} from '../src/model';
import {createCarModel} from '../src/three/carModel';
import {createTrackScene} from '../src/three/trackScene';
import {venues} from '../src/three/venues';
import {Pedals,ReplayControls} from '../src/components/ReplayControls';

test('pedals and transport expose synchronized, labelled controls',()=>{
  const markup=renderToStaticMarkup(createElement(Pedals,{brake:45.7,throttle:0}));
  assert.match(markup,/aria-label="Brake" aria-valuenow="46"/);
  assert.match(markup,/aria-label="Throttle" aria-valuenow="0"/);
  const noop=()=>{};
  assert.match(renderToStaticMarkup(createElement(ReplayControls,{playing:false,rate:1,time:0,duration:80,onPlay:noop,onRestart:noop,onScrub:noop,onRate:noop})),/aria-label="Fullscreen"/);
});

test('detailed cars retain driver visibility, steering motion and batched geometry',()=>{
  for(const vehicle of vehicleProfiles){
    const car=createCarModel(vehicle,true);
    const wheel=car.group.getObjectByName('cockpit-steering-wheel')!;
    const camera=new PerspectiveCamera(60,16/9,.045,1000);
    camera.position.copy(car.driverEye);
    camera.lookAt(car.driverLook.clone().add(new Vector3(0,-2.25,0)));
    camera.updateMatrixWorld(true);
    for(const angle of [-2,0,1.5]){
      car.setPose(angle/14,angle,100,true);car.group.updateMatrixWorld(true);
      assert.equal(wheel.rotation.z,angle);
      const point=wheel.getWorldPosition(new Vector3()).project(camera);
      assert.ok(point.y<-.2&&point.y>-.85&&Math.abs(point.x)<.05);
      const ray=new Raycaster();
      ray.setFromCamera(new Vector2(0,0),camera);
      const visible:Mesh[]=[];
      car.group.traverseVisible(o=>{if(o instanceof Mesh)visible.push(o)});
      assert.equal(ray.intersectObjects(visible,false).length,0,vehicle.id+' blocks center');
      assert.ok(visible.length<60);
      assert.ok(visible.reduce((n,o)=>n+(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0)>100000);
    }
    car.dispose();
  }
});

test('editing a racing line retains the environment and matches a fresh rebuild',()=>{
  const track=tracks[0],v=vehicleProfiles[2],setup=defaultLineSetup('forward');
  const a=simulateLap(track,v,setup),b=simulateLap(track,v,{...setup,global:{...setup.global,apexShift:.16}});
  const scene=createTrackScene(track,a,()=>{}),fresh=createTrackScene(track,b,()=>{});
  const pavement=scene.group.getObjectByName('road'),line=scene.group.getObjectByName('racing-line') as Mesh;
  const old=line.geometry.attributes.position.array.slice();
  scene.updateLap(b);
  assert.equal(scene.group.getObjectByName('road'),pavement);
  assert.notDeepEqual(old,line.geometry.attributes.position.array);
  for(const name of ['position','color'])assert.deepEqual(line.geometry.attributes[name].array,(fresh.group.getObjectByName('racing-line') as Mesh).geometry.attributes[name].array);
  scene.dispose();fresh.dispose();
});

test('all venue and direction pairs construct finite instanced surroundings',()=>{
  for(const track of tracks){
    assert.ok(venues[track.id]);
    for(const direction of ['forward','reverse'] as const){
      const lap=simulateLap(track,vehicleProfiles[2],defaultLineSetup(direction));
      const scene=createTrackScene(track,lap,()=>{});
      const venue=scene.group.getObjectByName('venue-'+track.id)!;
      assert.ok(venue.children.length>=3);
      for(const mesh of venue.children){
        assert.ok(mesh instanceof InstancedMesh);
        assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
      }
      scene.dispose();assert.equal(scene.group.children.length,0);
    }
  }
});

import {createGhost} from '../src/three/ghost';
import {sampleLapAtProgress} from '../src/model';

test('a baseline ghost shares geometry, fades at overlap and follows its own sample',()=>{
  const vehicle=vehicleProfiles[2],car=createCarModel(vehicle,true);
  const ghost=createGhost(car);
  const lap=simulateLap(tracks[0],vehicle,defaultLineSetup('forward'));
  const a=sampleLapAtProgress(lap,0),b=sampleLapAtProgress(lap,.005);
  car.group.position.set(a.x,a.elevationM,-a.y);
  ghost.update(lap,a,true);assert.equal(ghost.group.visible,false);
  ghost.update(lap,b,true);assert.equal(ghost.group.visible,true);
  assert.deepEqual(ghost.group.position.toArray(),[b.x,b.elevationM,-b.y]);
  const parts=new Set();
  car.group.traverse(o=>{if(o instanceof Mesh)parts.add(o.geometry)});
  ghost.group.traverse(o=>{if(o instanceof Mesh)assert.ok(parts.has(o.geometry))});
  ghost.update(lap,b,false);assert.equal(ghost.group.visible,false);
  ghost.dispose();car.dispose();
});
