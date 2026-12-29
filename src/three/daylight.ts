import * as T from 'three';
import {imageMap,venues} from './venues';

export function daylight(scene:T.Scene,sun:T.DirectionalLight,refresh:()=>void){
  let current='',sky:T.Texture|undefined,env:T.Texture|undefined;
  const direction=new T.Vector3();
  scene.add(sun.target);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:1,far:205});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.034;sun.shadow.bias=-.00023;sun.shadow.radius=2;
  scene.fog=new T.FogExp2('#d4e0e4',.00235);
  return {
    setTrack(id:string){
      const evening=venues[id]?.landmark==='marina',key=evening?'evening':'sky';
      if(current===key)return;
      current=key;
      sky?.dispose();env?.dispose();
      sky=imageMap(key,refresh);env=imageMap(key+'-env',refresh);
      sky.mapping=env.mapping=T.EquirectangularReflectionMapping;
      scene.background=sky;scene.environment=env;
      scene.environmentIntensity=evening?.62:.48;
      scene.backgroundIntensity=evening?1.28:1.07;
      scene.fog=new T.FogExp2(evening?'#e7c8b3':'#c6d6df',evening?.0028:.00225);
      direction.set(.74,evening?.34:.76,.53).normalize().multiplyScalar(104);
      sun.color.set(evening?'#ffbc82':'#ffe7c2');sun.intensity=evening?2.05:3.2;
    },
    follow(position:T.Vector3,forward:T.Vector3){
      sun.target.position.copy(position).addScaledVector(forward,19);
      sun.position.copy(sun.target.position).add(direction);
    },
    dispose(){sky?.dispose();env?.dispose();sun.shadow.dispose()}
  }
}
