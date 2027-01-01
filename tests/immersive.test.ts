import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Mesh,InstancedMesh,PerspectiveCamera,Vector3,Raycaster,Vector2} from 'three';
import {tracks} from '../src/data';
import {defaultLineSetup,simulateLap,vehicleProfiles} from '../src/model';
import {readFileSync} from 'node:fs';
import {loadVehicle} from '../src/three/vehicleAsset';
import {loadTrackScene} from '../src/three/trackScene';
function asset(folder:string,id:string){
  const bytes=readFileSync('public/drive/'+folder+'/'+id+'.glb');
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer;
}
import {Pedals,ReplayControls} from '../src/components/ReplayControls';

test('pedals and transport expose synchronized, labelled controls',()=>{
  const markup=renderToStaticMarkup(createElement(Pedals,{brake:45.7,throttle:0}));
  assert.match(markup,/aria-label="Brake" aria-valuenow="46"/);
  assert.match(markup,/aria-label="Throttle" aria-valuenow="0"/);
  const noop=()=>{};
  assert.match(renderToStaticMarkup(createElement(ReplayControls,{playing:false,rate:1,time:0,duration:80,onPlay:noop,onRestart:noop,onScrub:noop,onRate:noop})),/aria-label="Fullscreen"/);
});

test('detailed cars retain driver visibility, steering motion and batched geometry',async()=>{
  for(const vehicle of vehicleProfiles){
    const car=await loadVehicle(vehicle,asset('models',vehicle.id));
    const wheel=car.group.getObjectByName('Steering')!;
    const camera=new PerspectiveCamera(60,16/9,.045,1000);
    camera.position.copy(car.driverEye);
    camera.lookAt(car.driverLook.clone().add(new Vector3(0,-2.25,0)));
    camera.updateMatrixWorld(true);
    for(const angle of [-2,0,1.5]){
      car.setPose(angle/14,angle,100,true);car.group.updateMatrixWorld(true);
      assert.equal(wheel.rotation.z,angle);
      const point=wheel.getWorldPosition(new Vector3()).project(camera);
      assert.ok(point.y<-.2&&point.y>-.85&&Math.abs(point.x)<.05);
      car.setHalo?.(false);
      const ray=new Raycaster();
      ray.setFromCamera(new Vector2(0,0),camera);
      const visible:Mesh[]=[];
      const depth:Mesh[]=[];
      car.group.traverseVisible(o=>{
        if(o instanceof Mesh)(o.layers.test(camera.layers)?visible:depth).push(o);
      });
      const cabin=depth.filter(o=>/^(Interior|Steering|Hand[LR]|Sleeve[LR]|UpperArm[LR])$/.test(o.parent!.name));
      assert.equal(cabin.length,8);
      // Driver mode hides the rear skins but the Formula flap still casts
      // its own moving shadow. Closed cars have a single fixed rear wing.
      const outside=['Coachwork','front-left-wheel','front-right-wheel','rear-left-wheel','rear-right-wheel'];
      if(vehicle.id==='aeroFormula')outside.push('RearFlap');
      assert.deepEqual(depth.filter(m=>!cabin.includes(m)).map(m=>m.parent!.name).sort(),outside.sort());
      assert.ok(depth.every(m=>m.layers.mask===2&&m.castShadow&&m.name.startsWith('Shadow-')));
      const triangles=(parts:Mesh[])=>parts.reduce((n,o)=>n+o.geometry.index!.count/3,0);
      assert.ok(triangles(depth)-triangles(cabin)<12000);
      assert.ok(triangles(cabin)<15000);
      // The open car has a clear ray. In a closed car it crosses exactly
      // one transparent pane and must miss every piece of opaque trim.
      const hits=ray.intersectObjects(visible,false);
      assert.deepEqual(hits.map(hit=>hit.object.name),
        vehicle.id==='aeroFormula'?[]:['Windscreen'],vehicle.id+' center sightline');
      if(hits.length){
        const pane=hits[0].object as Mesh;
        assert.ok(!Array.isArray(pane.material));
        assert.equal(pane.material.transparent,true);
        assert.equal(pane.material.depthWrite,false);
      }
      assert.ok(visible.length<96);
      assert.ok(!visible.some(m=>m.parent?.name.match(/^rear-.*-wheel$/)));
      assert.equal(depth.filter(m=>m.parent?.name.match(/^rear-.*-wheel$/)).length,2);
      assert.equal(car.group.getObjectByName('Exterior')!.visible,false);
      for(const arm of ['SleeveL','SleeveR']){
        const pose=car.group.getObjectByName(arm)!;
        assert.ok(pose.visible&&pose.scale.z>.35&&pose.scale.z<2.5);
      }
      assert.ok(visible.reduce((n,o)=>n+(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0)>100000);
    }
    car.setPose(.23,.71,45,false);
    assert.equal(car.group.getObjectByName('Column')?.visible,false);
    assert.equal(car.group.getObjectByName('Exterior')?.visible,true);
    assert.equal(car.group.getObjectByName('front-left-steering')?.rotation.y,.23);
    const angle=car.group.getObjectByName('rear-right-wheel')!.rotation.x;
    assert.ok(Math.abs(angle*(car.rearRadiusM??car.wheelRadiusM)+45*car.wheelRadiusM)<1e-7);
    for(const side of ['left','right']){
      const skins=car.group.getObjectByName('rear-'+side+'-wheel')!.children.filter(o=>o.layers.test(camera.layers));
      assert.ok(skins.length>0&&skins.every(s=>s.visible===!s.name.endsWith('-RimMotion')));
    }
    car.setPaint?.(['#443322','#ee2211','#115522']);
    const shell=car.group.getObjectByName('Coachwork-Lacquer') as Mesh;
    assert.equal((shell.material as any).color.getHexString(),'443322');
    car.dispose();assert.equal(car.group.children.length,0);
  }
});

test('editing a racing line retains the environment and matches a fresh rebuild',async()=>{
  const track=tracks.find(t=>t.id==='cota-gp')!,v=vehicleProfiles[2],setup=defaultLineSetup('forward');
  const a=simulateLap(track,v,setup),b=simulateLap(track,v,{...setup,global:{...setup.global,apexShift:.16}});
  const bytes=asset('circuits',track.id);
  const scene=await loadTrackScene(track,a,()=>{},bytes),fresh=await loadTrackScene(track,b,()=>{},bytes);
  const pavement=scene.group.getObjectByName('road'),line=scene.group.getObjectByName('racing-line') as Mesh;
  scene.group.traverse(obj=>{
    if(!(obj instanceof Mesh)||!/^racing-(line|apex-)/.test(obj.name))return;
    // At Indy 435 m the previous slope bias showed the far line through
    // the guardrail. The markers and line must follow the same depth rule.
    const m=obj.material;
    assert.ok(m.depthTest&&!m.depthWrite&&m.polygonOffset);
    assert.equal(m.polygonOffsetFactor,0);
    assert.ok(m.transparent&&m.forceSinglePass);
    if(obj!==line)assert.ok(obj.renderOrder>line.renderOrder);
  });
  const old=line.geometry.attributes.position.array.slice();
  scene.updateLap(b);
  assert.equal(scene.group.getObjectByName('road'),pavement);
  assert.notDeepEqual(old,line.geometry.attributes.position.array);
  for(const name of ['position','color'])assert.deepEqual(line.geometry.attributes[name].array,(fresh.group.getObjectByName('racing-line') as Mesh).geometry.attributes[name].array);
  scene.dispose();fresh.dispose();
});

test('all venue and direction pairs construct finite instanced surroundings',async()=>{
  for(const track of tracks){
    const bytes=asset('circuits',track.id);
    for(const direction of ['forward','reverse'] as const){
      const lap=simulateLap(track,vehicleProfiles[2],defaultLineSetup(direction));
      const scene=await loadTrackScene(track,lap,()=>{},bytes);
      const venue=scene.group.getObjectByName('venue-'+track.id)!;
      assert.ok(venue.getObjectByName('road'));
      assert.ok(venue.getObjectByName('Paint'));
      assert.ok(venue.getObjectByName('Ground'));
      assert.equal(venue.getObjectByName('Circuit')?.userData.layout,track.id);
      assert.equal(scene.group.userData.direction,direction);
      let groups=0;
      venue.traverse(mesh=>{
        if(mesh instanceof InstancedMesh){
          groups++;
          assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
        }else if(mesh instanceof Mesh){
          const sphere=mesh.geometry.boundingSphere;
          assert.ok(sphere&&Number.isFinite(sphere.radius));
        }
      });
      assert.ok(groups>0,track.id+' vegetation');
      scene.setGuides(false);
      assert.equal(scene.group.getObjectByName('racing-line')?.visible,false);
      scene.dispose();assert.equal(scene.group.children.length,0);
    }
  }
});

import {createGhost} from '../src/three/ghost';
import {sampleLapAtProgress} from '../src/model';

test('a baseline ghost shares geometry, fades at overlap and follows its own sample',async()=>{
  const vehicle=vehicleProfiles[2],car=await loadVehicle(vehicle,asset('models',vehicle.id));
  const ghost=createGhost(car);
  for(const side of ['left','right']){
    const parts=ghost.group.getObjectByName('rear-'+side+'-wheel')!.children;
    assert.ok(parts.length>0&&parts.every(o=>o.visible===!o.name.startsWith('Distant-')&&!o.layers.isEnabled(1)));
    assert.ok(parts.some(o=>o.name.endsWith('-Tyre')&&o.visible));
  }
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
