import * as T from 'three';
import {tracks} from '../src/data';
import {defaultLineSetup,simulateLap,vehicleProfiles} from '../src/model';
import {createCarModel} from '../src/three/carModel';
import {createTrackScene} from '../src/three/trackScene';
import {performance} from 'node:perf_hooks';
function details(group:T.Group){
  let calls=0,triangles=0;
  group.traverseVisible(o=>{if(o instanceof T.Mesh){
    calls++;
    triangles+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3*(o instanceof T.InstancedMesh?o.count:1);
  }});
  return {calls,triangles};
}
for(const v of vehicleProfiles)for(const high of [false,true]){
  const start=performance.now(),car=createCarModel(v,high);
  car.setPose(0,0,0,true);
  const driver=details(car.group);
  car.setPose(0,0,0,false);
  console.log(v.id,high,Math.round(performance.now()-start),driver,details(car.group));
  car.dispose();
}
for (const t of [tracks[0],tracks[14]]){
  const lap=simulateLap(t,vehicleProfiles[2],defaultLineSetup('forward'));
  for(const high of [false,true]){
    const start=performance.now();
    const scene=createTrackScene(t,lap,high?()=>{}:undefined);
    console.log(t.id,high,Math.round(performance.now()-start),details(scene.group));
    scene.dispose();
  }
}
