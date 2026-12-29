import {horizon} from './horizon';
import {driveUrl} from '../lib/driveUrl';
import * as T from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {imageMap} from './venues';

export function daylight(scene:T.Scene,sun:T.DirectionalLight,refresh:()=>void){
  let current='',sky:T.Texture|undefined,env:T.Texture|undefined;
  const direction=new T.Vector3();
  const dome=horizon(scene);
  scene.add(sun.target);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-34,right:34,top:34,bottom:-34,near:1,far:205});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.016;sun.shadow.bias=-.00016;sun.shadow.radius=2;
  scene.fog=new T.FogExp2('#d4e0e4',.00235);
  return {
    setTrack(id:string){
      const evening=id.startsWith('yas-marina'),key=evening?'evening':'sky';
      if(current===key)return;
      current=key;
      sky?.dispose();env?.dispose();
      sky=imageMap(key,refresh);
      // A compact trackside HDR supplies neutral ground bounce and detailed
      // reflections. The directional light below owns the solar highlight.
      env=typeof document==='undefined'?new T.Texture():new HDRLoader().load(
        driveUrl('/drive/probe-'+(evening?'dusk':'day')+'.hdr'),refresh,undefined,()=>{
          if(current!==key)return;
          env?.dispose();env=imageMap(key+'-env',refresh);
          env.mapping=T.EquirectangularReflectionMapping;
          scene.environment=env;
        });
      scene.environmentRotation.y=evening?-1.25:-.22;
      env.mapping=T.EquirectangularReflectionMapping;
      scene.background=null;scene.environment=env;
      scene.environmentIntensity=evening?.95:1.16;
      const fog=new T.FogExp2(evening?'#e3c5b6':'#b5c3d2',evening?.0023:.00191);
      scene.fog=fog;
      direction.set(.74,evening?.34:.76,.53).normalize().multiplyScalar(104);
      dome.set(sky,fog.color,direction,evening);
      sun.color.set(evening?'#ffbc82':'#fff0dd');sun.intensity=evening?2.05:2.8;
    },
    follow(position:T.Vector3,forward:T.Vector3){
      sun.target.position.copy(position).addScaledVector(forward,19);
      sun.position.copy(sun.target.position).add(direction);
    },
    dispose(){current='';dome.dispose();sky?.dispose();env?.dispose();sun.shadow.dispose()}
  }
}
