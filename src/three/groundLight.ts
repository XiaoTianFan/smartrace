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
  // Match the live Three.js shadow strength through the blend zone.
  float baked = 1.0-.94*localVisibility.x*directionalLightShadow.shadowIntensity;
  directLight.color *= mix(localSun,baked,smoothstep(.36,.485,extent));
}`);

export function groundLight(track:string,read:(key:string,linear:boolean)=>Texture){
  const entry=atlas[track as keyof typeof atlas];
  if(!entry||lights===ShaderChunk.lights_fragment_begin)return;
  const floodlit='floodlights' in entry;
  const mask=read('light/'+track+'.webp',true);
  mask.flipY=false;mask.wrapS=mask.wrapT=ClampToEdgeWrapping;mask.anisotropy=1;
  const bounds=new Vector4(entry.origin[0],entry.origin[1],1/(entry.width*entry.step),1/(entry.height*entry.step));
  const lower='underpass' in entry?entry.underpass:undefined;
  const box=lower?new Vector4(lower.centre[0]/entry.width,lower.centre[1]/entry.height,
    lower.half/entry.width,lower.half/entry.height):undefined;
  const offset=lower?new Vector4(lower.offset[0]/entry.width,lower.offset[1]/entry.height,
    lower.ceiling,(lower.height-.5)/entry.height):undefined;
  // Use the original derivatives at a tile boundary. Interpolating a
  // shifted UV across the bridge would sample the rest of the circuit.
  const lookup=lower?`
    vec2 receiverUV = vec2(fieldUV.x,min(fieldUV.y,deckOffset.w));
    if (fieldHeight < deckOffset.z && all(lessThan(abs(fieldUV-deckBox.xy),deckBox.zw))) {
      receiverUV += deckOffset.xy;
    }
    vec4 fieldSample = textureGrad(groundLight,receiverUV,dFdx(fieldUV),dFdy(fieldUV));`
    :'vec4 fieldSample = texture2D(groundLight,fieldUV);';
  return (mat:MeshStandardMaterial)=>{
    // Keep a direct reference for the common texture disposal pass.
    Object.assign(mat,{groundLight:mask});
    const original=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+(floodlit?'floodlights-v2':lower?'ground-underpass-v1':'ground-light-v2');
    mat.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);
      shader.uniforms.groundLight={value:mask};
      shader.uniforms.fieldRect={value:bounds};
      if(lower){
        shader.uniforms.deckBox={value:box};
        shader.uniforms.deckOffset={value:offset};
        shader.vertexShader='varying float fieldHeight;\n'+shader.vertexShader;
        shader.fragmentShader='varying float fieldHeight; uniform vec4 deckBox; uniform vec4 deckOffset;\n'+shader.fragmentShader;
      }
      shader.vertexShader='uniform vec4 fieldRect; varying vec2 fieldUV;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          ${lower?'fieldHeight = position.y;':''}
          fieldUV = (vec2(position.x,-position.z)-fieldRect.xy)*fieldRect.zw;`);
      shader.fragmentShader='uniform sampler2D groundLight; varying vec2 fieldUV;\n'+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',
          lookup+' vec2 localVisibility = fieldSample.gb;\n'+lights)
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          // A little reflected fill survives even directly under a roof.
          float shelter = max(0.,localVisibility.y-.018);
          reflectedLight.indirectDiffuse *= 1. - .78*shelter;
          reflectedLight.indirectSpecular *= 1. - .62*shelter;
          ${floodlit?`
            // Only the five floodlit venues store beam overlap in red.
            // The WebP is opaque. Three binds transparent black until it
            // arrives, so hold a typical beam value during a slow transfer.
            float beam = smoothstep(0.02,1.,mix(.91,fieldSample.r,fieldSample.a));
            reflectedLight.directDiffuse *= .17+.99*beam;
            reflectedLight.directSpecular *= .22+.96*beam;
            reflectedLight.indirectDiffuse *= .49+.55*beam;
            reflectedLight.indirectSpecular *= .66+.36*beam;`:''}`);
    };
  };
}
