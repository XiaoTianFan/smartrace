import {cockpitBounds,driverRange} from './cockpitCull';
import {livery,paintCoordinates} from './livery';
import {reflectedTrack} from './reflections';
import {suspension} from './suspension';
import * as T from 'three';
import type {VehicleProfile} from '../model';
import type {CarModel} from './carModel';
import {disposeGroup,loadModel} from './assets';
import {knit,rubber,weave} from './detail';
import {exposureSeconds} from './roadExposure';
import {mountRimExposure} from './rimExposure';
import {mountMirrors} from './mirrors';
import {fitWindscreen} from './windscreen';
import {positionHand} from './driverHands';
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

/** The vehicle baker only stores a single scalar for achromatic visibility.
 * Restore the standard RGB attribute once per shared mesh. This keeps paint,
 * glass, ghosts and every standard Three material on the same shader path. */
function expandAmbient(geometry:T.BufferGeometry){
  const ao=geometry.getAttribute('_ambient');
  if(!ao)return false;
  const color=new Uint8Array(3*ao.count);
  for(let i=0;i<ao.count;i++){
    const v=Math.round(ao.getX(i)*255);
    color[i*3]=color[i*3+1]=color[i*3+2]=v;
  }
  geometry.setAttribute('color',new T.BufferAttribute(color,3,true));
  geometry.deleteAttribute('_ambient');
  return true;
}

/** Bind the named Blender rig. Only transforms, LED colors and the small LCD
 * change in playback. Animated parts share one immutable set of vertex buffers. */
export async function loadVehicle(vehicle:VehicleProfile,source?:ArrayBuffer,refresh:()=>void=()=>{}):Promise<CarModel>{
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
    // The point-mass study uses its own effective width and wheelbase.
    // Stretching a whole shell to those values also deforms every tyre,
    // wing, helmet and badge. Keep the Blender measurement frame intact.
    const rearRadius=data.rearRadius??data.radius;
    if(!(rearRadius>0))throw new Error('Invalid rear axle');
    const baseEye=new T.Vector3().fromArray(data.eye);
    const driverEye=baseEye.clone().multiply(frame.scale);
    const driverLook=new T.Vector3(driverEye.x,driverEye.y,driverEye.z-18);
    const column=node('Column'),wheel=node('Steering'),exterior=node('Exterior'),interior=node('Interior');
    const outsideRim=group.getObjectByName('RimOutside');
    const halo=group.getObjectByName('HaloPost');
    const pivots=[node('front-left-steering'),node('front-right-steering')];
    const tires=['front-left','front-right','rear-left','rear-right'].map(key=>node(key+'-wheel'));
    const arms=[node('SleeveL'),node('SleeveR')];
    const hands=[node('HandL'),node('HandR')];
    const fingers=hands.map(hand=>{
      const keys:{influence:number[];index:number}[]=[];
      hand.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        const index=o.morphTargetDictionary?.Release;
        if(index!=null&&o.morphTargetInfluences)keys.push({influence:o.morphTargetInfluences,index});
      });
      return keys;
    });
    const elbows=arms.map((_,i)=>new T.Vector3(baseEye.x+(i?1:-1)*.236,baseEye.y-.409,baseEye.z+.054));
    const wrists=arms.map(a=>new T.Vector3().fromArray(a.userData.wrist));
    const direction=new T.Vector3(),axis=new T.Vector3(0,0,1),up=new T.Vector3(0,1,0);
    const right=new T.Vector3(),vertical=new T.Vector3(),basis=new T.Matrix4(),twist=new T.Quaternion();
    const finishes=new Map<string,T.MeshStandardMaterial>();
    const carbon=weave(),leather=weave(true),cloth=knit();
    if(data.fabricRepeat>0){
      for(const texture of [carbon,leather,cloth])texture.repeat.setScalar(data.fabricRepeat);
    }
    let tread:ReturnType<typeof rubber>|undefined;
    const letters:T.Mesh[]=[];
    group.updateMatrixWorld(true);
    const inverse=new T.Matrix4().copy(frame.matrixWorld).invert();
    const proxies=new Set<T.Object3D>();
    const rearDetail:T.Mesh[]=[];
    const bound=new Set<T.BufferGeometry>(),linked=new Set<T.BufferGeometry>();
    group.traverse(o=>{
      if(o.layers.isEnabled(1)&&o.parent)proxies.add(o.parent);
      if(o instanceof T.Mesh){
        if(bound.has(o.geometry))linked.add(o.geometry);
        bound.add(o.geometry);
      }
    });
    group.traverse(o=>{
      if(!(o instanceof T.Mesh)||o.layers.isEnabled(1))return;
      // The rear hubs and tread stay behind the eye even at full head
      // travel. Only skip the wheel skins if a dedicated caster remains.
      if(o.parent?.name.startsWith('rear-')&&proxies.has(o.parent))rearDetail.push(o);
      const m:T.MeshStandardMaterial=o.material;
      if(expandAmbient(o.geometry))m.vertexColors=true;
      if(o.parent?.name==='Interior'||o.parent?.name==='LapSuit')cockpitBounds(o);
      if(!linked.has(o.geometry)&&(o.parent?.name==='Coachwork'||o.parent?.name==='Interior'))
        driverRange(o,driverEye,()=>column.visible);
      const finish=m.name;
      if(finish==='Tyre'){
        tread??=rubber(m,refresh,vehicle.id);
        tread.bind(o,o.parent?.name.startsWith('rear-')?rearRadius:data.radius);
      }
      if(finish==='Sidewall')letters.push(o);
      if(finish==='Lacquer')paintCoordinates(o,inverse);
      if(!finishes.has(finish)){
        // The Blender stencils and the overprinted digits are separated
        // in metres. A slope-based depth offset can pull the entire
        // number panel in front of its lettering at three-quarter angles.
        finishes.set(finish,m);
        if(finish==='Carbon'){
          m.color.set(0x303640);m.map=carbon;m.roughnessMap=carbon;m.roughness=.50;
        }else if(finish==='Leather'||finish==='Alcantara'){
          m.color.multiplyScalar(1.88);m.map=leather;m.roughnessMap=leather;
          m.roughness=1;
        }else if(['Cuff','Knit','Piping','Suede'].includes(finish)){
          m.map=cloth;m.roughnessMap=cloth;m.roughness=1;m.metalness=0;
          if(finish==='Knit')m.color.multiplyScalar(1.6);
        }else if(finish==='Window'){
          // Render each side in turn, with extra reflection at grazing incidence.
          // The driver view uses its own open sight line inside the roll cage.
          m.transparent=true;m.depthWrite=false;m.side=T.DoubleSide;
          m.opacity=.36;m.metalness=.095;m.roughness=.078;
          if(m instanceof T.MeshPhysicalMaterial){
            m.clearcoat=1;
            m.clearcoatRoughness=.058;
          }
          m.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
              float grazing = 1.0 - abs(dot(normalize(vViewPosition),normal));
              diffuseColor.a = min(.975,diffuseColor.a + .635 * grazing*grazing);
              outgoingLight += reflectedLight.indirectSpecular * (1.19 + .78 * grazing);
              #include <opaque_fragment>`);
          };
        }else if(finish==='Ceramic'){
          // The broad white sidewall markings have a chalked, matte finish.
          m.roughness=.66;
          m.metalness=.056;
        }else if(finish==='Mirror'){
          m.roughness=.21;
        }
      }
      o.castShadow=!!o.parent&&!proxies.has(o.parent)&&/^(Coachwork|Exterior|front-|rear-|HaloPost)/.test(o.parent?.name??'') &&
        !['Pin','Flash','Chrome','Ceramic','Sidewall','Lamp','Mirror','Ruby','Window'].includes(finish);
      o.receiveShadow=finish!=='Mirror'&&finish!=='Lamp';
    });
    const rims=mountRimExposure(group,data.radius,rearRadius);
    let printing=false;
    const showPrint=(driver:boolean)=>{
      for(const label of letters)label.visible=!printing&&(!driver||!label.parent!.name.startsWith('rear-'));
    };
    const glass=exterior.getObjectByName('Exterior-Window');
    if(glass instanceof T.Mesh)fitWindscreen(glass,frame,interior,baseEye,vehicle.id,refresh);
    const lcd=mountDisplay(node('LCD'),wheel,group.getObjectByName('DashLeds'));
    const light=finishes.get('Ruby');
    const colors=['Lacquer','Flash','Pin'].map(k=>finishes.get(k));
    if(colors.some(m=>!m))throw new Error('Missing livery channel');
    const layout=livery(colors[0]!,vehicle.id==='aeroFormula');
    const setReflections=reflectedTrack([...colors,finishes.get('Window')]);
    const bounds=new T.Box3().setFromObject(group,true);
    const ghostShadow=contact(data.width,data.wheelbase);
    frame.add(ghostShadow);
    const mount=suspension(group);
    const mirrors=mountMirrors(group,mount?.body);
    column.updateMatrix();
    let showHalo=true;
    const car:CarModel={
      group,bounds,mirrors,driverEye,driverLook,wheelRadiusM:data.radius,rearRadiusM:rearRadius,setReflections,
      suspension:mount,
      setPaint(paint,pattern){
        colors.forEach((m,i)=>m!.color.set(paint[i]));
        finishes.get('Cuff')!.color.set(paint[1]);
        finishes.get('Piping')!.color.set(paint[2]);
        layout(paint,pattern);
      },
      setHalo(visible){showHalo=visible;if(halo)halo.visible=visible||exterior.visible},
      setPose(road,steer,roll,driver,transfer=true){
        mirrors.setDriver(driver);
        for(const pivot of pivots)pivot.rotation.y=road;
        tires[0].rotation.x=tires[1].rotation.x=-roll;
        tires[2].rotation.x=tires[3].rotation.x=-roll*(data.radius/rearRadius);
        if(exterior.visible===driver){
          exterior.visible=!driver;
          for(const mesh of rearDetail)mesh.visible=!driver;
          rims?.(driver);
          showPrint(driver);
        }
        column.visible=interior.visible=driver;
        if(halo)halo.visible=showHalo||!driver;
        wheel.rotation.z=steer;
        if(outsideRim)outsideRim.rotation.z=steer;
        wheel.updateMatrix();
        for(let i=0;i<2;i++){
          const arm=arms[i];arm.visible=driver;
          if(!driver)continue;
          // Project an orthogonal frame about the cuff axis. A direct shortest
          // rotation from -Z can spin at opposite vectors as the hand crosses.
          const hand=hands[i];
          const reach=positionHand(hand,i?1:-1,steer,transfer);
          for(const key of fingers[i])key.influence[key.index]=reach;
          arm.position.copy(wrists[i]).applyMatrix4(hand.matrix).applyMatrix4(wheel.matrix).applyMatrix4(column.matrix);
          direction.subVectors(arm.position,elbows[i]);
          arm.scale.set(column.scale.x,column.scale.x,direction.length()/arm.userData.length);
          direction.normalize();
          right.crossVectors(up,direction).normalize();
          vertical.crossVectors(direction,right);
          arm.quaternion.setFromRotationMatrix(basis.makeBasis(right,vertical,direction));
          arm.quaternion.multiply(twist.setFromAxisAngle(axis,(steer+hand.rotation.z)*.56));
        }
      },
      updateInstruments(f,playing=false){
        const distance=playing?f.speedMps*exposureSeconds:0;
        rims?.(column.visible,distance);
        const integrate=!!tread?.update(distance);
        if(integrate!==printing){printing=integrate;showPrint(column.visible)}
        if(column.visible)lcd(f);
        if(light)light.emissiveIntensity=.4+.033*f.brakePct;
      },
      dispose(){mirrors.dispose();disposeGroup(group)}
    };
    car.setPose(0,0,0,true);
    return car;
  }catch(error){disposeGroup(group);throw error}
}
