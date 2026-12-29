import {ovalLift} from '../lib/ovalBank';
import * as T from 'three';
import type {LapResult,LapFrame} from '../model';
import type {CarModel} from './carModel';
import {poseAtFrame} from './driveMath';

// Geometry belongs to the candidate. Clone only transforms so the comparison
// car can roll and steer independently without a second upload.
export function createGhost(car:CarModel){
  const group=car.group.clone();
  // glTF empties are Object3D, not necessarily Groups. Remove the entire cockpit
  // (including its instanced LED strip) before applying the translucent finish.
  for(const name of ['Interior','Column','SleeveL','SleeveR','contact']){
    group.getObjectByName(name)?.removeFromParent();
  }
  for(const name of ['Exterior','HaloPost']){
    const node=group.getObjectByName(name);if(node)node.visible=true;
  }
  const shadows:T.Object3D[]=[];
  group.traverse(o=>{if(o.layers.isEnabled(1))shadows.push(o)});
  shadows.forEach(o=>o.removeFromParent());
  group.name='baseline-ghost';
  const material=new T.MeshStandardMaterial({color:0x82cfff,emissive:0x174b70,metalness:.28,roughness:.48,transparent:true,opacity:.45});
  const pivots:T.Object3D[]=[],wheels:T.Object3D[]=[];
  group.traverse(o=>{
    if(o instanceof T.Mesh){
      // A clone taken in driver view inherits the hidden rear wheel skins.
      if(o.parent?.name.startsWith('rear-'))o.visible=true;
      o.material=material;o.castShadow=false;o.receiveShadow=false;
    }
    if(!(o instanceof T.Mesh)){
      if(o.name==='driver-cockpit-insert'||o.name==='cockpit-steering-wheel')o.visible=false;
      if(o.name==='driver-and-exterior-cabin')o.visible=true;
      if(/^front-.*-steering$/.test(o.name))pivots.push(o);
      if(/^(front|rear)-.*-wheel$/.test(o.name))wheels.push(o);
    }
  });
  group.visible=false;
  return {group,
    update(lap:LapResult,f:LapFrame,enabled:boolean){
      const d2=group.position.set(f.x,f.elevationM+ovalLift(lap.trackId,f,lap.direction),-f.y).distanceToSquared(car.group.position);
      group.visible=enabled&&d2>5.76&&d2<22500;
      if(!group.visible)return;
      group.quaternion.copy(poseAtFrame(lap,f).quaternion);
      material.opacity=.49*T.MathUtils.smoothstep(d2,5.76,32)*(1-T.MathUtils.smoothstep(d2,14400,22500));
      for(const p of pivots)p.rotation.y=T.MathUtils.degToRad(f.roadWheelDeg);
      for(const w of wheels){
        const radius=w.name.startsWith('rear-')?(car.rearRadiusM??car.wheelRadiusM):car.wheelRadiusM;
        w.rotation.x=-f.sM/radius;
      }
    },
    dispose(){group.removeFromParent();material.dispose()}
  }
}
