import {Matrix4,Vector3,Vector4,type Group,type MeshStandardMaterial,type Texture} from 'three';
import type {DrivePose} from './driveMath';

export interface Underbody {
  field:Texture;
  halfTrack:number;
  halfBase:number;
}

export type Receiver=(pose:DrivePose,underside:Underbody|undefined,roadWheelRad:number)=>void;
const receivers=new WeakMap<Group,Receiver>();
export function roadContact(venue:Group){return receivers.get(venue)}

/** Project a car's two baked visibility fields onto the real road triangles.
 * The map stays in metres. It follows grade, bank and reverse direction and
 * cannot intersect or float above a kerb as a translucent plane could.
 * All receiving materials share these uniforms. Only the car owns the map. */
export function attachContact(scene:Group,floodlit=false){
  const occlusion=contactShader(floodlit);
  const atlas={value:null as Texture|null},worldToCar=new Matrix4();
  const unit=new Vector3(1,1,1),pivots=new Vector4(0,0,1,0);
  receivers.set(scene,(pose,car,roadWheelRad)=>{
    if(!car){
      atlas.value=null;
      pivots.x=0;
      return;
    }
    worldToCar.compose(pose.position,pose.quaternion,unit).invert();
    atlas.value=car.field;
    pivots.set(car.halfTrack,car.halfBase,Math.cos(roadWheelRad),Math.sin(roadWheelRad));
  });
  return (mat:MeshStandardMaterial)=>{
    mat.userData.underbody={atlas,worldToCar,pivots};
    const key=mat.customProgramCacheKey(),prior=mat.onBeforeCompile.bind(mat);
    mat.customProgramCacheKey=()=>key+(floodlit?'-lit-underbody':'-underbody');
    mat.onBeforeCompile=(program,renderer)=>{
      prior(program,renderer);
      program.uniforms.underbodyField=atlas;
      program.uniforms.worldToCar={value:worldToCar};
      program.uniforms.contactPivots={value:pivots};
      program.vertexShader='uniform mat4 worldToCar; varying vec3 contactPoint;\n'+program.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          contactPoint = (worldToCar * (modelMatrix * vec4(transformed,1.))).xyz;`);
      program.fragmentShader=`uniform sampler2D underbodyField;
        varying vec3 contactPoint;
        uniform vec4 contactPivots;
        `+program.fragmentShader.replace('#include <aomap_fragment>',occlusion);
    };
  };
}

// The front atlas is rotated back into steering space about the nearest hub.
// At 64 texels/m the original field is already prefiltered. Use explicit LOD
// in the local branch so no derivatives depend on a neighbour crossing it.
const contactShader=(floodlit:boolean)=>`
  #include <aomap_fragment>
  if(contactPivots.x>0. && abs(contactPoint.x)<2. && abs(contactPoint.z)<4. && abs(contactPoint.y)<.45){
    vec2 ground = contactPoint.xz;
    vec2 scale = vec2(.25,.125);
    float body = textureLod(underbodyField, .5+ground*scale, 0.).r;
    float tyre = 0.;
    if(abs(ground.y+contactPivots.y)<1.75){
      vec2 axle = vec2(sign(ground.x)*contactPivots.x,-contactPivots.y);
      vec2 axis = contactPivots.zw;
      vec2 turned = mat2(axis.x,axis.y,-axis.y,axis.x)*(ground-axle)+axle;
      tyre = textureLod(underbodyField,.5+turned*scale,0.).g;
    }
    float cover = 1. - (1.-body)*(1.-tyre);
    cover *= 1.-smoothstep(.13,.45,abs(contactPoint.y));
    reflectedLight.indirectDiffuse *= 1.-.96*cover;
    reflectedLight.indirectSpecular *= 1.-.92*cover;
    // Keep the sun shadow independent of the sky visibility. Mask only
    // the narrow light leak at near-contact introduced by shadow-map bias.
    float seal = 1.-.87*smoothstep(.76,.96,cover);
    ${floodlit?`
      // A single shadow map covers one bank. The remaining light comes
      // from all sides and loses solid angle under the tyres and floor.
      seal *= 1.-.92*cover;`:''}
    reflectedLight.directDiffuse *= seal;
    reflectedLight.directSpecular *= seal;
  }
`;
