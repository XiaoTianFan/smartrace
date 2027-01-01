import * as T from 'three';
import type {LapResult,LapFrame,VehicleProfile} from '../model';
import {suspension} from './suspension';
import type {RoadHeight} from './roadHeight';
import type {CarModel} from './carModel';
import {poseAtFrame} from './driveMath';
import {lookIntoTurn} from './onboard';
import {bindRearFlap} from './rearFlap';

// Geometry belongs to the candidate. Clone only transforms so the comparison
// car can roll and steer independently without a second upload.
export function createGhost(car:CarModel){
  const group=car.group.clone();
  // glTF empties are Object3D, not necessarily Groups. Remove the entire cockpit
  // (including its instanced LED strip) before applying the translucent finish.
  for(const name of ['Interior','Column','SleeveL','SleeveR']){
    group.getObjectByName(name)?.removeFromParent();
  }
  for(const name of ['Exterior','HaloPost','HaloArch','Seat','Helmet','RearFlap']){
    const node=group.getObjectByName(name);if(node)node.visible=true;
  }
  group.name='baseline-ghost';
  const material=new T.MeshStandardMaterial({color:0x82cfff,emissive:0x174b70,metalness:.28,roughness:.48,transparent:true,opacity:.45});
  // Far from the eye, reuse the existing 7 mm shadow hulls on their own
  // moving pivots. The window panes aren't baked into these shapes. Keep
  // their transparent skins and all the exposed lights at both distances.
  const simple=material.clone();
  simple.flatShading=true;
  const far:T.Mesh[]=[],near:T.Mesh[]=[];
  const targets=new Set<T.Object3D>();
  // The translucent comparison uses the physical rim even if cloned while
  // the shutter is open. An extra swept surface would fill in the wheel.
  const swept:T.Mesh[]=[];
  group.traverse(o=>{
    if(o instanceof T.Mesh&&o.material.name==='RimMotion')swept.push(o);
    if(o instanceof T.Mesh&&o.layers.isEnabled(1)&&o.parent){
      targets.add(o.parent);
      far.push(o);
    }
  });
  for(const o of swept)o.removeFromParent();
  let distant=false;
  const pivots:T.Object3D[]=[],wheels:T.Object3D[]=[];
  group.traverse(o=>{
    if(o instanceof T.Mesh){
      // A driver-view clone inherits the hidden rear wheel and flap skins.
      if(o.parent?.name.startsWith('rear-')||o.parent?.name.startsWith('front-')||o.parent?.name==='RearFlap')o.visible=true;
      o.castShadow=false;o.receiveShadow=false;
      if(o.layers.isEnabled(1)){
        o.name='Distant-'+o.parent!.name;
        o.visible=false;
        o.layers.set(0);
        o.material=simple;
      }else{
        if(o.parent&&targets.has(o.parent)&&!/-(Window|Lamp|Ruby|Mirror)$/.test(o.name))near.push(o);
        o.material=material;
      }
    }
    if(!(o instanceof T.Mesh)){
      if(o.name==='driver-cockpit-insert'||o.name==='cockpit-steering-wheel')o.visible=false;
      if(o.name==='driver-and-exterior-cabin')o.visible=true;
      if(/^front-.*-steering$/.test(o.name))pivots.push(o);
      if(/^(front|rear)-.*-wheel$/.test(o.name))wheels.push(o);
    }
  });
  const ride=suspension(group);
  const flap=bindRearFlap(group);
  const helmet=group.getObjectByName('Helmet');
  const outsideRim=group.getObjectByName('RimOutside');
  group.visible=false;
  return {group,
    update(lap:LapResult,f:LapFrame,enabled:boolean,camera?:T.PerspectiveCamera,
      surface?:RoadHeight,vehicle?:VehicleProfile,motion=true,opening=0){
      if(!enabled){group.visible=false;return}
      const d2=group.position.set(f.x,f.elevationM,-f.y).distanceToSquared(car.group.position);
      group.visible=d2>5.76&&d2<22500;
      if(!group.visible)return;
      const pose=poseAtFrame(lap,f);
      group.quaternion.copy(pose.quaternion);
      flap?.(opening);
      if(helmet)lookIntoTurn(helmet,f,motion);
      if(outsideRim)outsideRim.rotation.z=T.MathUtils.degToRad(f.steeringWheelDeg);
      if(surface&&vehicle)ride?.update(pose,lap,f,surface,vehicle,motion);
      // 7 mm / (2 * 22 m) is about 0.17 pixels at 1080p when on-axis.
      // The moving limit accounts for both the chase offset and lens zoom.
      // A small overlap keeps the detail level stable around the cut.
      const limit=camera?(distant?20:22)*camera.projectionMatrix.elements[5]:Infinity;
      const farEnough=!!camera&&far.length>=8&&camera.position.distanceToSquared(group.position)>limit*limit;
      if(distant!==farEnough){
        distant=farEnough;
        for(const m of near)m.visible=!distant;
        for(const m of far)m.visible=distant;
      }
      simple.opacity=material.opacity=.49*T.MathUtils.smoothstep(d2,5.76,32)*(1-T.MathUtils.smoothstep(d2,14400,22500));
      for(const p of pivots)p.rotation.y=T.MathUtils.degToRad(f.roadWheelDeg);
      for(const w of wheels){
        const radius=w.name.startsWith('rear-')?(car.rearRadiusM??car.wheelRadiusM):car.wheelRadiusM;
        w.rotation.x=-f.sM/radius;
      }
    },
    dispose(){group.removeFromParent();simple.dispose();material.dispose()}
  }
}
