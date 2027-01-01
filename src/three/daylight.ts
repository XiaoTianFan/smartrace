import {horizon} from './horizon';
import {driveUrl} from '../lib/driveUrl';
import {startedProbe} from '../lib/driveFetch';
import * as T from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {imageMap} from './venues';
import {airAxis,lightFor} from './atmosphere';
export {lightFor,replayExposure} from './atmosphere';

const extent=34, resolution=1024;
export function daylight(scene:T.Scene,sun:T.DirectionalLight,refresh:()=>void){
  let current='',track='',sky:T.Texture|undefined,env:T.Texture|undefined,band:T.Texture|undefined;
  const direction=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
  const vertical=new T.Vector3(0,1,0);
  const dome=horizon(scene);
  const ambient=scene.children.find((light):light is T.HemisphereLight=>light instanceof T.HemisphereLight);
  scene.add(sun.target);
  sun.castShadow=true;
  sun.shadow.camera.layers.enable(1);
  sun.shadow.mapSize.set(resolution,resolution);
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:205});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.016;sun.shadow.bias=-.00016;sun.shadow.radius=2;

  function loadSky(key:string,evening:boolean){
    if(current===key)return;
    current=key;
    sky?.dispose();env?.dispose();
    sky=imageMap(key,refresh);
    // A compact trackside HDR supplies ground bounce and detailed reflections.
    // Ignore a failed download from a previous visit to the same sky.
    const owner=sky;
    const url=driveUrl('/drive/probe-'+(evening?'dusk':'day')+'.hdr');
    const replace=(next:T.Texture)=>{
      env?.dispose();
      next.mapping=T.EquirectangularReflectionMapping;
      scene.environment=env=next;
      refresh();
    };
    const fallback=()=>{if(owner===sky)replace(imageMap(key+'-env',refresh))};
    const data=startedProbe(url);
    if(typeof document==='undefined')env=new T.Texture();
    else if(data){
      env=new T.DataTexture();
      data.then(bytes=>{
        if(owner===sky)replace(new HDRLoader().createDataTexture(bytes));
      }).catch(fallback);
    }else env=new HDRLoader().load(url,refresh,undefined,fallback);
    env.mapping=T.EquirectangularReflectionMapping;
    scene.background=null;scene.environment=env;
  }
  return {
    get band(){return band},
    reflection:dome.reflection,
    setTrack(id:string){
      if(track===id)return;
      track=id;
      band?.dispose();
      band=imageMap('radiance/'+id,refresh);
      band.flipY=false;band.generateMipmaps=false;
      band.minFilter=T.LinearFilter;
      const style=lightFor(id);
      const evening=style.floodlit||style.elevation<=12;
      loadSky(evening?'evening':'sky',evening);
      const az=T.MathUtils.degToRad(style.azimuth);
      scene.environmentRotation.y=(evening?-1.25:-.22)+T.MathUtils.degToRad(34)-az;
      scene.environmentIntensity=style.environment;
      const fog=new T.FogExp2('#'+style.fog,style.density);
      scene.fog=fog;
      const axis=airAxis(id);
      direction.set(axis.x,axis.y,axis.z).multiplyScalar(104);
      u.crossVectors(vertical,direction).normalize();
      v.crossVectors(direction,u).normalize();
      dome.set(sky!,fog.color,direction,evening,style);
      if(ambient)ambient.intensity=style.fill;
      sun.color.set('#'+style.sun);sun.intensity=style.power;
      // At night the key represents one bank among opposing floodlights.
      // A gantry blocking that bank must not eclipse every other fixture.
      sun.shadow.intensity=style.floodlit ? .46 : 1;
    },
    follow(position:T.Vector3,forward:T.Vector3,view:'driver'|'onboard'|'chase'|'orbit'='driver'){
      // The ground has a baked field beyond the shadow footprint. In
      // driver view resolve the glove, wheel and cockpit on an 11.7 mm
      // grid without allocating a second camera or a larger map.
      const span=view==='orbit'?7:view==='chase'?18:6;
      const texel=span*2/resolution;
      const camera=sun.shadow.camera;
      if(camera.right!==span){
        Object.assign(camera,{left:-span,right:span,top:span,bottom:-span});
        camera.updateProjectionMatrix();
        sun.shadow.normalBias=.016*(span/extent);
        sun.shadow.bias=-.00016*(span/extent);
      }
      // Move in shadow texels. Subpixel drift on fences and pit-building
      // silhouettes otherwise flickers even on a straight with no steering.
      const center=sun.target.position.copy(position).addScaledVector(forward,view==='orbit'?0:view==='chase'?5:1);
      const x=center.dot(u),y=center.dot(v);
      center.addScaledVector(u,Math.round(x/texel)*texel-x);
      center.addScaledVector(v,Math.round(y/texel)*texel-y);
      sun.position.copy(center).add(direction);
    },
    dispose(){
      current=track='';dome.dispose();sky?.dispose();env?.dispose();band?.dispose();band=undefined;
      sky=env=undefined;scene.environment=null;sun.target.removeFromParent();sun.shadow.dispose();
    }
  }
}
