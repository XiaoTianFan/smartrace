import {ClampToEdgeWrapping,MeshStandardMaterial,ShaderChunk,Vector4,type Texture} from 'three';
import atlas from './sunlight.json';

// One lookup feeds two independent transport terms. Only the direct term
// yields to the live high-resolution shadow under the car. The hemispherical
// visibility remains in both zones, including in a canopy's own shadow.
const direct=/directLight\.color \*= (.+?getShadow\( directionalShadowMap\[ i \].+?);/;
const lights=ShaderChunk.lights_fragment_begin.replace(direct,`{
  float localSun = $1;
  vec3 coord = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
  float extent = max(abs(coord.x-.5),abs(coord.y-.5));
  float baked = 1.0-.94*localVisibility.x;
  directLight.color *= mix(localSun,baked,smoothstep(.36,.485,extent));
}`);

export function groundLight(track:string,read:(key:string,linear:boolean)=>Texture){
  const entry=atlas[track as keyof typeof atlas];
  if(!entry||lights===ShaderChunk.lights_fragment_begin)return;
  const mask=read('light/'+track+'.webp',true);
  mask.flipY=false;mask.wrapS=mask.wrapT=ClampToEdgeWrapping;mask.anisotropy=1;
  const bounds=new Vector4(entry.origin[0],entry.origin[1],1/(entry.width*entry.step),1/(entry.height*entry.step));
  return (mat:MeshStandardMaterial)=>{
    // Keep a direct reference for the common texture disposal pass.
    Object.assign(mat,{groundLight:mask});
    const original=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'ground-light-v2';
    mat.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);
      shader.uniforms.groundLight={value:mask};
      shader.uniforms.fieldRect={value:bounds};
      shader.vertexShader='uniform vec4 fieldRect; varying vec2 fieldUV;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          fieldUV = (vec2(position.x,-position.z)-fieldRect.xy)*fieldRect.zw;`);
      shader.fragmentShader='uniform sampler2D groundLight; varying vec2 fieldUV;\n'+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',
          'vec2 localVisibility = texture2D(groundLight,fieldUV).gb;\n'+lights)
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          // A little reflected fill survives even directly under a roof.
          float shelter = max(0.,localVisibility.y-.018);
          reflectedLight.indirectDiffuse *= 1. - .78*shelter;
          reflectedLight.indirectSpecular *= 1. - .62*shelter;`);
    };
  };
}
