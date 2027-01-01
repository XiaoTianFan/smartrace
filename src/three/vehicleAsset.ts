import {cockpitBounds,vehicleRange,wheelWells} from './cockpitCull';
import {lookIntoTurn,onboardMount} from './onboard';
import {fitArm} from './driverArms';
import {surfaceFinish} from './surfaceFinish';
import {livery,paintCoordinates} from './livery';
import {reflectedTrack} from './reflections';
import {suspension} from './suspension';
import * as T from 'three';
import type {VehicleProfile} from '../model';
import type {CarModel} from './carModel';
import {disposeGroup,loadModel} from './assets';
import {imageMap} from './venues';
import {knit,rubber,surfaceFabric,weave} from './detail';
import {exposureSeconds} from './roadExposure';
import {mountRimExposure} from './rimExposure';
import {mountMirrors} from './mirrors';
import {fitWindscreen} from './windscreen';
import {positionHand} from './driverHands';
import {mountDisplay} from './wheel';
import {bindRearFlap} from './rearFlap';

export type Paint=[string,string,string];
export const stockPaint:Record<string,Paint>={
  aeroFormula:['#064e66','#ffbc26','#6bf6f4'],
  touringRWD:['#183bb2','#ff5137','#faf6eb'],
  momentumFWD:['#f34521','#b8ff42','#faf6eb'],
};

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
    const onboardLens=onboardMount(data.onboard,vehicle.id);
    const baseEye=new T.Vector3().fromArray(data.eye);
    const driverEye=baseEye.clone().multiply(frame.scale);
    const driverLook=new T.Vector3(driverEye.x,driverEye.y,driverEye.z-18);
    const column=node('Column'),wheel=node('Steering'),exterior=node('Exterior'),interior=node('Interior');
    const outsideRim=group.getObjectByName('RimOutside');
    const seat=node('Seat'),helmet=node('Helmet');
    // The arch owns its paint, trim and low-poly shadow proxy. Hiding
    // the parent removes all of them in the same frame.
    const arch=group.getObjectByName('HaloArch');
    const post=group.getObjectByName('HaloPost');
    function halo(visible:boolean){
      if(arch)arch.visible=visible;
      if(post)post.visible=visible;
    }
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
    const poseArms=arms.map((arm,i)=>fitArm(baseEye,data.arm,i?1:-1,arm,node(i?'UpperArmR':'UpperArmL'),column.scale.x));
    const wrists=arms.map(a=>new T.Vector3().fromArray(a.userData.wrist));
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
    const flap=bindRearFlap(group);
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
      // The rear hubs, tread and wing stay behind the eye even at full head
      // travel. Only skip the wheel skins if a dedicated caster remains.
      if(o.parent&&proxies.has(o.parent)&&(o.parent.name.startsWith('rear-')||o.parent.name==='RearFlap'))
        rearDetail.push(o);
      const m:T.MeshStandardMaterial=o.material;
      if(expandAmbient(o.geometry))m.vertexColors=true;
      if(o.parent?.name==='Interior'||o.parent?.name==='LapSuit')cockpitBounds(o);
      if(!linked.has(o.geometry)&&(o.userData.viewBands||o.userData.outsideBands))
        vehicleRange(o,driverEye,onboardLens.position,()=>column.visible,()=>helmet.visible,data.outsideViews,data.outsideBounds);
      const finish=m.name;
      if(finish==='Tyre'){
        tread??=rubber(m,refresh,vehicle.id);
        tread.bind(o,o.parent?.name.startsWith('rear-')?rearRadius:data.radius);
      }
      if(finish==='Sidewall')letters.push(o);
      if(finish==='Lacquer'||finish==='Window'||finish==='Flash'||finish==='Pin')paintCoordinates(o,inverse);
      if(!finishes.has(finish)){
        // The Blender stencils and the overprinted digits are separated
        // in metres. A slope-based depth offset can pull the entire
        // number panel in front of its lettering at three-quarter angles.
        finishes.set(finish,m);
        if(finish==='Carbon'){
          m.color.set(0x3c434f);surfaceFabric(m,carbon);m.roughness=.50;
        }else if(finish==='Leather'||finish==='Alcantara'){
          m.color.multiplyScalar(finish==='Alcantara'?4.42:2.67);surfaceFabric(m,leather);
          m.roughness=finish==='Alcantara'?.88:1;
        }else if(['Cuff','Knit','Piping','Suede'].includes(finish)){
          surfaceFabric(m,cloth);m.roughness=1;m.metalness=0;
          if(finish==='Knit')m.color.multiplyScalar(2.75);
        }else if(finish==='Suit'||finish==='Void'||finish==='RimCover'||finish==='RaceSteel'){
          m.color.multiplyScalar({Suit:1.31,Void:2.3,RimCover:1.39,RaceSteel:1.13}[finish]);
        }else if(finish==='Window'){
          // Render each side in turn, with extra reflection at grazing incidence.
          // The driver view uses its own open sight line inside the roll cage.
          m.transparent=true;m.depthWrite=false;m.side=T.DoubleSide;
          m.opacity=.445;m.metalness=.07;m.roughness=.066;m.color.set(0x304252);
          if(m instanceof T.MeshPhysicalMaterial){
            m.clearcoat=1;
            m.clearcoatRoughness=.058;
          }
          m.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
              float grazing = 1.0 - abs(dot(normalize(vViewPosition),normal));
              diffuseColor.a = min(.975,diffuseColor.a + .68 * grazing*grazing);
              outgoingLight += reflectedLight.indirectSpecular * (1.24 + 1.26 * grazing);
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
    const lcd=mountDisplay(node('LCD'),wheel,group.getObjectByName('DashLeds'),vehicle);
    const light=finishes.get('Ruby');
    const colors=['Lacquer','Flash','Pin'].map(k=>finishes.get(k));
    if(colors.some(m=>!m))throw new Error('Missing livery channel');
    const layout=livery(colors[0]!,vehicle.id==='aeroFormula');
    const coats=[...colors,finishes.get('Window')].filter((m):m is T.MeshStandardMaterial=>!!m);
    const mask=imageMap('finish',refresh,true);
    const changeFinish=surfaceFinish(coats,mask);
    const setReflections=reflectedTrack(coats);
    const bounds=new T.Box3().setFromObject(group,true);
    const field=imageMap('contact/'+vehicle.id,refresh,true);
    field.flipY=false;
    field.generateMipmaps=false;
    field.minFilter=T.LinearFilter;
    const mount=suspension(group);
    const wells=wheelWells(mount?.body,pivots,data.frontCover,driverEye,onboardLens.position);
    const mirrors=mountMirrors(group,mount?.body);
    column.updateMatrix();
    let showHalo=true;
    const car:CarModel={
      group,bounds,mirrors,driverEye,driverLook,wheelRadiusM:data.radius,rearRadiusM:rearRadius,setReflections,
      displayOnWheel:node('LCD').parent===wheel,
      suspension:mount,onboard:onboardLens,wheelWells:wells,
      underside:{field,halfTrack:data.axleWidths[0]*.5,halfBase:data.wheelbase*.5},
      setPaint(paint,pattern,finish){
        colors.forEach((m,i)=>m!.color.set(paint[i]));
        finishes.get('Cuff')!.color.set(paint[1]);
        finishes.get('Piping')!.color.set(paint[2]);
        layout(paint,pattern);changeFinish(finish);
      },
      setHalo(visible){showHalo=visible;halo(visible||exterior.visible)},
      setPose(road,steer,roll,driver,transfer=true,onboard=false){
        wells?.();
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
        helmet.visible=seat.visible=!driver||onboard;
        halo(showHalo||!driver);
        wheel.rotation.z=steer;
        if(outsideRim)outsideRim.rotation.z=steer;
        wheel.updateMatrix();
        for(let i=0;i<2;i++){
          const arm=arms[i];arm.visible=driver;
          if(!driver)continue;
          const hand=hands[i];
          const reach=positionHand(hand,i?1:-1,steer,transfer);
          for(const key of fingers[i])key.influence[key.index]=reach;
          arm.position.copy(wrists[i]).applyMatrix4(hand.matrix).applyMatrix4(wheel.matrix).applyMatrix4(column.matrix);
          poseArms[i](steer+hand.rotation.z);
        }
      },
      updateInstruments(f,playing=false,motion=true,opening=0){
        flap?.(opening);
        if(helmet.visible)lookIntoTurn(helmet,f,motion);
        const distance=playing?f.speedMps*exposureSeconds:0;
        rims?.(column.visible,distance);
        const integrate=!!tread?.update(distance);
        if(integrate!==printing){printing=integrate;showPrint(column.visible)}
        if(column.visible)lcd(f,opening);
        if(light)light.emissiveIntensity=.4+.033*f.brakePct;
      },
      dispose(){mask.dispose();field.dispose();mirrors.dispose();disposeGroup(group)}
    };
    car.setPose(0,0,0,true);
    return car;
  }catch(error){disposeGroup(group);throw error}
}
