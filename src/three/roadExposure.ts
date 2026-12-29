import {ShaderChunk,Vector3,type Group,type MeshStandardMaterial} from 'three';
import type {LapFrame} from '../model';
import type {DrivePose} from './driveMath';

type Frame=Pick<LapFrame,'speedMps'|'gradeRad'|'curvature1pm'>;
export type Exposure=(pose:DrivePose,f:Frame,moving:boolean)=>void;
const exposureFor=new WeakMap<Group,Exposure>();
export function roadExposure(scene:Group){return exposureFor.get(scene)}

/** During the shutter interval, the body translates along the line and
 * rotates about its vertical axis. Pack the resulting affine displacement
 * field at the world origin so one uniform covers the entire circuit.
 * Distances in metres. This is tied to physical speed, not render time. */
export const exposureSeconds=1/360;
export function exposureVector(motion:Vector3,pose:DrivePose,f:Frame,moving:boolean){
  if(!moving)return motion.set(0,0,0);
  const advance=f.speedMps*exposureSeconds;
  const yaw=advance*Math.cos(f.gradeRad)*f.curvature1pm;
  return motion.set(
    advance*pose.forward.x-yaw*pose.position.z,
    advance*pose.forward.z+yaw*pose.position.x,
    yaw);
}

export function attachExposure(scene:Group){
  const motion=new Vector3();
  exposureFor.set(scene,(pose,f,moving)=>{exposureVector(motion,pose,f,moving)});
  return (mat:MeshStandardMaterial)=>{
    const key=mat.customProgramCacheKey(),base=mat.onBeforeCompile.bind(mat);
    mat.customProgramCacheKey=()=>key+'-planar-shutter';
    mat.onBeforeCompile=(program,renderer)=>{
      base(program,renderer);
      program.uniforms.roadMotion={value:motion};
      program.vertexShader='uniform vec3 roadMotion; varying vec2 uvTravel;\n'+program.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          uvTravel = (roadMotion.xy + roadMotion.z * vec2(position.z,-position.x))/roadScale;
        `);
      program.fragmentShader='varying vec2 uvTravel;\n'+program.fragmentShader
        .replace('#include <map_fragment>',footprint+'\n'+diffuse)
        .replace('#include <normal_fragment_maps>',normals);
    };
  };
}

// Aim the longer anisotropic filter axis along the shutter travel. Preserve
// the ordinary pixel footprint at rest, in the distance and at grazing
// angles. Some drivers ignore explicit gradients on anisotropic textures.
// Separate two taps only if exposure spans more than a screen pixel.
const footprint=`
  vec2 roadDx=dFdx(vMapUv),roadDy=dFdy(vMapUv);
  float travel2=dot(uvTravel,uvTravel);
  float dx2=dot(roadDx,roadDx),dy2=dot(roadDy,roadDy);
  float pixel=max(dx2,dy2);
  float sweep=smoothstep(pixel,8.*pixel+.0000000001,travel2);
  if(travel2>4.*pixel){
    float dxAlong=dot(roadDx,uvTravel),dyAlong=dot(roadDy,uvTravel);
    if(abs(dxAlong)>abs(dyAlong)){
      roadDx=uvTravel*(dxAlong<0.?-.5:.5);
    }else{
      roadDy=uvTravel*(dyAlong<0.?-.5:.5);
    }
  }
`;
const diffuse=ShaderChunk.map_fragment.replace('texture2D( map, vMapUv );',`textureGrad(map,vMapUv-uvTravel*(.25*sweep),roadDx,roadDy);
    if(sweep>0.){
      sampledDiffuseColor=.5*(sampledDiffuseColor+textureGrad(map,vMapUv+uvTravel*(.25*sweep),roadDx,roadDy));
    }`);
const normals=ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )',
  'textureGrad(normalMap,vNormalMapUv,roadDx,roadDy)').replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale*(1.-.48*sweep);');
