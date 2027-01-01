import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {circuitVisibility} from '../src/three/visibility';
import {driverIndexRange} from '../src/three/cockpitCull';
import {driveCamera} from '../src/three/camera';
import {inspectionView} from '../src/three/inspection';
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
    assert.equal(distant.coarse,vehicle.id==='aeroFormula'?10:8);
    assert.equal(distant.windows,detailed.windows);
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

test('cockpit bands select the correct eye and fall back outside the certified poses. Ghost and sun keep their surfaces',async()=>{
  for(const vehicle of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    const ghost=createGhost(car);
    const outer=ghost.group.getObjectByName('Coachwork-Lacquer') as T.Mesh;
    const active=new T.PerspectiveCamera(75,16/9,.084,1200);
    active.position.copy(car.driverEye);
    active.updateMatrixWorld();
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
        // Index counts are part of the glTF, after quantization. An
        // independent per-triangle ray check runs with audit:visibility.
        const bands=object.userData.viewBands;
        assert.equal(bands[4],g.index.count);
        assert.equal(near,bands[1]);
        assert.equal(g.drawRange.start,0);
        active.position.x+=.1;active.updateMatrixWorld();
        object.onBeforeRender(...call);
        assert.equal(g.drawRange.count,Infinity);
        active.position.copy(car.driverEye);
        active.rotation.x=-.54;active.updateMatrixWorld();
        object.onBeforeRender(...call);
        assert.equal(g.drawRange.count,bands[3]);
        active.rotation.x=0;active.updateMatrixWorld();
      }
      object.onAfterRender(...call);
      assert.equal(g.drawRange.count,Infinity);
    });
    assert.equal(proxyCount,vehicle.id==='aeroFormula'?18:16);
    assert.ok(skipped>0,vehicle.id+' must also cull individual shared-panel triangles');
    assert.ok(skipped+behindInHiddenBody>30000,vehicle.id+' must omit more than 10,000 triangles behind the eye');
    console.log(vehicle.id,'triangles omitted by cockpit band / rear panel',skipped/3,behindInHiddenBody/3);
    car.setPose(0,0,0,true,true,true);
    active.position.copy(car.onboard!.position);
    active.updateMatrixWorld();
    car.group.traverse(object=>{
      if(!(object instanceof T.Mesh)||!object.userData.viewBands)return;
      const g=object.geometry,b=object.userData.viewBands;
      const call=[...args,g,object.material,new T.Group()] as const;
      object.onBeforeRender(...call);
      assert.equal(g.drawRange.start,b[0]);
      assert.equal(g.drawRange.count,b[2]-b[0]);
      object.onAfterRender(...call);
      assert.equal(g.drawRange.start,0);
      assert.equal(g.drawRange.count,Infinity);
    });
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

test('narrow lenses trim only triangles outside one side of all possible eye positions',async()=>{
  for(const vehicle of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    const cam=new T.PerspectiveCamera(96,390/844,.075,1200);
    const p=new T.Vector3();
    for(const fixed of [false,true]){
      car.setPose(0,0,0,true,false,fixed);
      car.group.updateMatrixWorld(true);
      const eye=fixed?car.onboard!.position:car.driverEye;
      const radius=fixed?[.001,.001,.001]:[.026,.018,.022];
      cam.position.copy(eye);cam.rotation.set(0,0,0);cam.updateMatrixWorld();
      let trimmed=0,checked=0;
      car.group.traverse(node=>{
        if(!(node instanceof T.Mesh)||!node.userData.lensBands)return;
        const g=node.geometry,index=g.index!.array,b=node.userData.viewBands,cuts=node.userData.lensBands;
        const start=fixed?b[0]:0,end=fixed?b[2]:b[1];
        const chosen=driverIndexRange(node,cam);
        assert.ok(chosen.start>=start&&chosen.end<=end);
        trimmed+=end-start-chosen.end+chosen.start;
        // Turning the camera on its side invalidates the narrow horizontal cone.
        cam.rotation.z=Math.PI/2;cam.updateMatrixWorld();
        assert.deepEqual(driverIndexRange(node,cam),{start,end});
        cam.rotation.z=0;cam.updateMatrixWorld();
        const positions=g.getAttribute('position');
        const sign=new Int8Array(positions.count),slope=new Float64Array(positions.count);
        for(let i=0;i<positions.count;i++){
          p.fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld).sub(eye);
          // Exact worst corner of the rectangular eye box for this vertex.
          sign[i]=Math.sign(p.x);
          slope[i]=(Math.abs(p.x)-radius[0])/Math.hypot(Math.abs(p.y)+radius[1],Math.abs(p.z)+radius[2]);
        }
        function verify(a:number,z:number,w:number){
          for(let i=a;i<z;i+=3){
            const x=index[i],y=index[i+1],z0=index[i+2];
            if(sign[x]!==sign[y]||sign[x]!==sign[z0]||Math.min(slope[x],slope[y],slope[z0])<=w)
              assert.fail(vehicle.id+' '+node.name+' outside lens at '+w+' face '+i/3);
            checked++;
          }
        }
        for(let j=0;j<cuts.length;j+=4){
          verify(start,cuts[j+(fixed?2:1)],cuts[j]);
          if(fixed)verify(cuts[j+3],end,cuts[j]);
        }
      });
      assert.ok(checked>0&&trimmed>0);
      console.log(vehicle.id,fixed?'onboard':'driver','portrait triangles trimmed',trimmed/3,'lens checks',checked);
    }
    car.dispose();
  }
});

test('Chase and each Orbit preset can omit hidden triangles. Free cameras, clipped surfaces and the rival keep their detail',async()=>{
  for(const vehicle of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    const ghost=createGhost(car);
    try{
      const track=tracks.find(t=>t.id==='cota-gp')!;
      const entry=optimizationRecordFor(track,vehicle,'forward')!;
      const {lap}=unpackReplay(Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(entry)))).buffer,track,vehicle,entry);
      const f=sampleLapAtProgress(lap,680/track.lengthM);
      const cam=new T.PerspectiveCamera(59,16/9,.24,1200);
      const move=driveCamera(cam);
      const orientation=new T.Quaternion().setFromEuler(new T.Euler(.036,-.74,.07));
      const pose={
        position:new T.Vector3(f.x,f.elevationM,-f.y),quaternion:orientation,headingRad:0,
        forward:new T.Vector3(0,0,-1).applyQuaternion(orientation),
        right:new T.Vector3(1,0,0).applyQuaternion(orientation),
        up:new T.Vector3(0,1,0).applyQuaternion(orientation),
      };
      car.setHalo?.(false);
      car.setPose(.16,.04,42,false);
      car.group.position.copy(pose.position);
      car.group.quaternion.copy(pose.quaternion);
      car.group.updateMatrixWorld(true);
      const omitted=(group:T.Object3D)=>{
        cam.updateMatrixWorld(true);
        let count=0;
        group.traverse(obj=>{
          if(!(obj instanceof T.Mesh)||obj.layers.isEnabled(1)||!obj.geometry.index)return;
          const range=driverIndexRange(obj,cam);
          const n=obj.geometry.index.count;
          count+=(n-Math.min(range.end-range.start,n))/3;
          assert.equal(obj.geometry.drawRange.count,Infinity);
        });
        return count;
      };
      const saved:number[]=[];
      for(const preset of ['chase','quarter','front','side','rear','top']){
        move(pose,car,f,false,59,false,false,preset==='chase'?undefined:inspectionView(preset));
        const n=omitted(car.group);
        assert.ok(n>(preset==='chase'?40000:5000),vehicle.id+' '+preset+' '+n);
        saved.push(n);
        assert.equal(omitted(ghost.group),0);
        const near=cam.near;
        cam.near=cam.position.distanceTo(pose.position);
        assert.equal(omitted(car.group),0);
        cam.near=near;
        cam.position.addScaledVector(pose.up,25);
        assert.equal(omitted(car.group),0);
      }
      console.log(vehicle.id,'hidden exterior triangles',saved);
    }finally{ghost.dispose();car.dispose()}
  }
});

test('wheel well visibility follows the eye, steering, sprung body and full radial support',async()=>{
  for(const vehicle of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    try{
      const frame=car.group.getObjectByName('Frame')!;
      if(vehicle.id==='aeroFormula'){
        assert.equal(car.wheelWells,undefined);
        assert.equal(frame.userData.frontCover,undefined);
        continue;
      }
      const lens=new T.PerspectiveCamera(59,16/9,.084,1200);
      const all=frustum(0,50);
      const centre=new T.Vector3(),point=new T.Vector3();
      assert.ok(car.wheelWells);
      for(const fixed of [false,true]){
        car.setPose(.395,.28,21,true,true,fixed);
        car.group.updateMatrixWorld(true);
        lens.position.copy(fixed?car.onboard!.position:car.driverEye);
        car.wheelWells(lens,fixed);
        let omitted=0;
        const skins:T.Mesh[]=[];
        for(let side=0;side<2;side++){
          const limit=frame.userData.frontCover[(fixed?2:0)+side];
          const hub=frame.getObjectByName('front-'+(side?'right':'left')+'-steering')!;
          hub.getWorldPosition(centre);
          hub.traverse(mesh=>{
            if(!(mesh instanceof T.Mesh))return;
            // The stationary caliper belongs to the steering upright and
            // still casts its own shadow. Only the rotating wheel has a proxy.
            if(mesh.layers.isEnabled(1)||mesh.parent===hub){
              assert.ok(mesh.intersectsFrustum(all)&&mesh.castShadow);
              return;
            }
            skins.push(mesh);
            const radius=mesh.userData.hubRadius;
            assert.ok(Number.isInteger(radius)&&radius>0);
            const p=mesh.geometry.attributes.position;
            let actual=0;
            for(let i=0;i<p.count;i++)actual=Math.max(actual,
              point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).distanceTo(centre)*1000);
            assert.ok(radius>=actual-.02&&radius<actual+1.02,mesh.name);
            assert.equal(mesh.intersectsFrustum(all),radius>limit-2,mesh.name);
            if(!mesh.intersectsFrustum(all))omitted+=mesh.geometry.index.count/3;
          });
        }
        assert.ok(omitted>8000,vehicle.id+' '+fixed+' '+omitted);
        // The radius bound must fail open on a large ride excursion.
        const body=car.suspension!.body;
        body.position.y=.5;
        lens.position.y+=.5;
        car.wheelWells(lens,fixed);
        assert.ok(skins.every(m=>m.intersectsFrustum(all)));
        body.position.y=0;
        car.wheelWells(lens,fixed);
        assert.ok(skins.every(m=>m.intersectsFrustum(all)));
        lens.position.y-=.5;
        lens.near=.7;lens.updateProjectionMatrix();
        car.wheelWells(lens,fixed);
        assert.ok(skins.every(m=>m.intersectsFrustum(all)));
        lens.near=.084;lens.updateProjectionMatrix();
        car.setPose(0,0,0,false);
        assert.ok(skins.every(m=>m.intersectsFrustum(all)));
      }
    }finally{car.dispose()}
  }
});
