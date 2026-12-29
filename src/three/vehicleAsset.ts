import * as T from 'three';
import type {VehicleProfile} from '../model';
import type {CarModel} from './carModel';
import {disposeGroup,loadModel} from './assets';
import {weave} from './detail';
import {mountMirrors} from './mirrors';
import {mountDisplay} from './wheel';

export type Paint=[string,string,string];
export const stockPaint:Record<string,Paint>={
  aeroFormula:['#064e66','#ffbc26','#6bf6f4'],
  touringRWD:['#183bb2','#ff5137','#faf6eb'],
  momentumFWD:['#f34521','#b8ff42','#faf6eb'],
};

/** Subtle contact shading also grounds the chassis in the shade and on low-end
 * hardware without a full shadow pass. It is local, so it follows the banking. */
function contact(width:number,base:number){
  const s=64,rgba=new Uint8Array(s*s*4);
  for(let j=0;j<s;j++)for(let i=0;i<s;i++){
    const x=(i+.5)/32-1,z=(j+.5)/32-1;
    const a=Math.exp(-4*(x**4+z**6));
    const tire=Math.exp(-(((Math.abs(x)-.54)/.16)**2+((Math.abs(z)-.53)/.098)**2));
    rgba[4*(j*s+i)+3]=Math.min(192,118*a+tire*118);
  }
  const map=new T.DataTexture(rgba,s,s);
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  const shadow=new T.Mesh(new T.PlaneGeometry(width*1.58,base*1.9).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  shadow.position.y=.016;
  shadow.name='contact';
  return shadow;
}

/** Bind the named Blender rig. Only transforms, LED colors and the small LCD
 * change in playback. Animated parts share one immutable set of vertex buffers. */
export async function loadVehicle(vehicle:VehicleProfile,source?:ArrayBuffer):Promise<CarModel>{
  const group=await loadModel(source??'/drive/models/'+vehicle.id+'.glb');
  try{
    const node=(name:string)=>{
      const obj=group.getObjectByName(name);
      if(!obj)throw new Error('Missing vehicle pivot '+name);
      return obj;
    };
    const frame=node('Frame'),data=frame.userData;
    if(data.profile!==vehicle.id||!Array.isArray(data.eye)||!(data.radius>0))
      throw new Error('Wrong vehicle profile in glTF');
    group.name='vehicle-'+vehicle.id;
    frame.scale.set(vehicle.widthM/data.width,1,(vehicle.wheelbaseM??data.wheelbase)/data.wheelbase);
    const baseEye=new T.Vector3().fromArray(data.eye);
    const driverEye=baseEye.clone().multiply(frame.scale);
    const driverLook=new T.Vector3(driverEye.x,driverEye.y,driverEye.z-18);
    const column=node('Column'),wheel=node('Steering'),exterior=node('Exterior'),interior=node('Interior');
    const halo=group.getObjectByName('HaloPost');
    const pivots=[node('front-left-steering'),node('front-right-steering')];
    const tires=['front-left','front-right','rear-left','rear-right'].map(key=>node(key+'-wheel'));
    const arms=[node('SleeveL'),node('SleeveR')];
    const elbows=arms.map((_,i)=>new T.Vector3(baseEye.x+(i?1:-1)*.236,baseEye.y-.409,baseEye.z+.054));
    const direction=new T.Vector3(),axis=new T.Vector3(0,0,-1);
    const finishes=new Map<string,T.MeshStandardMaterial>();
    const carbon=weave(),leather=weave(true);
    group.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const m:T.MeshStandardMaterial=o.material;
      const finish=m.name;
      if(!finishes.has(finish)){
        finishes.set(finish,m);
        if(finish==='Carbon'){
          m.color.set(0x303640);m.map=carbon;m.roughnessMap=carbon;m.roughness=.50;
        }else if(finish==='Leather'||finish==='Alcantara'||finish==='Tyre'){
          m.color.multiplyScalar(finish==='Tyre'?1.58:1.88);m.map=leather;m.roughnessMap=leather;
          m.roughness=1;
        }else if(finish==='Mirror'){
          m.roughness=.21;
        }else if(finish==='Pin'||finish==='Flash'){
          m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
        }
      }
      o.castShadow=/^(Coachwork|Exterior|front-|rear-|HaloPost)/.test(o.parent?.name??'') &&
        !['Pin','Flash','Chrome','Ceramic','Lamp','Mirror','Ruby'].includes(finish);
      o.receiveShadow=finish!=='Mirror'&&finish!=='Lamp';
    });
    const mirrors=mountMirrors(group);
    const lcd=mountDisplay(node('LCD'),wheel);
    const light=finishes.get('Ruby');
    const colors=['Lacquer','Flash','Pin'].map(k=>finishes.get(k));
    if(colors.some(m=>!m))throw new Error('Missing livery channel');
    const ghostShadow=contact(data.width,data.wheelbase);
    frame.add(ghostShadow);
    column.updateMatrix();
    let showHalo=true;
    const car:CarModel={
      group,mirrors,driverEye,driverLook,wheelRadiusM:data.radius,
      setPaint(paint){colors.forEach((m,i)=>m!.color.set(paint[i]))},
      setHalo(visible){showHalo=visible;if(halo)halo.visible=visible||exterior.visible},
      setPose(road,steer,roll,driver){
        for(const pivot of pivots)pivot.rotation.y=road;
        for(const tire of tires)tire.rotation.x=-roll;
        exterior.visible=!driver;
        column.visible=interior.visible=driver;
        if(halo)halo.visible=showHalo||!driver;
        wheel.rotation.z=steer;
        wheel.updateMatrix();
        for(let i=0;i<2;i++){
          const arm=arms[i];arm.visible=driver;
          if(!driver)continue;
          // Solve the cuff-to-elbow segment in Frame space before external transforms.
          arm.position.set((i?1:-1)*.168,-.009,.038).applyMatrix4(wheel.matrix).applyMatrix4(column.matrix);
          direction.subVectors(elbows[i],arm.position);
          arm.scale.z=direction.length()/.43;
          arm.quaternion.setFromUnitVectors(axis,direction.normalize());
        }
      },
      updateInstruments(f){
        if(column.visible)lcd(f);
        if(light)light.emissiveIntensity=.4+.033*f.brakePct;
      },
      dispose(){mirrors.dispose();disposeGroup(group)}
    };
    car.setPose(0,0,0,true);
    return car;
  }catch(error){disposeGroup(group);throw error}
}
