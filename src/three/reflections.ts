import * as T from 'three';

/** One lap atlas per active circuit. Each tile is a 64 × 18 horizon band
 * with edge padding, baked in Blender world coordinates every ~8 m.
 * Only the two neighbouring tile origins and their blend change in motion.
 */
export function reflectedTrack(coats: (T.MeshStandardMaterial|undefined)[]) {
  const sampler={value:null as T.Texture|null};
  const origin={value:new T.Vector4()};
  const state={value:new T.Vector3()};
  for(const material of coats){
    if(!material)continue;
    const key=material.customProgramCacheKey();
    const before=material.onBeforeCompile.bind(material);
    material.customProgramCacheKey=()=>key+'-local-specular-v1';
    material.onBeforeCompile=(program,renderer)=>{
      before(program,renderer);
      Object.assign(program.uniforms,{trackBand:sampler,trackOrigins:origin,trackState:state});
      program.fragmentShader=declarations+program.fragmentShader.replace(
        '#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n'+lighting);
    };
  }
  return (texture:T.Texture|undefined,progress:number)=>{
    const image=texture?.image as {width?:number;height?:number}|undefined;
    const h=image?.height;
    // The regular HDR probe also serves while the optional band streams
    // in, on a missing layout, or after an image load error.
    if(!texture||!h||image?.width!==1632||h%20!==0||!Number.isFinite(progress)){
      state.value.z=0;sampler.value=null;return;
    }
    const count=24*(h/20);
    const index=(progress-Math.floor(progress))*count;
    const a=Math.floor(index)%count,b=(a+1)%count;
    origin.value.set((a%24)*68,Math.floor(a/24)*20,(b%24)*68,Math.floor(b/24)*20);
    state.value.set(index%1,1/h,1);
    sampler.value=texture;
  };
}

const declarations=`
  uniform sampler2D trackBand;
  uniform vec4 trackOrigins;
  uniform vec3 trackState;
`;

const lighting=`
#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
  if(trackState.z>0.){
    vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
    float weight=1.-smoothstep(.39,.56,abs(ray.y));
    if(weight>0.){
      // In the authoring frame, world +Y is camera-world -Z. Longitude
      // stays fixed in the world through reverse laps and inspection orbits.
      vec2 texel=vec2(1./1632.,trackState.y);
      float phase=atan(-ray.z,ray.x)/6.28318530718+.5;
      vec2 uv=vec2(2.+64.*phase,10.+ray.y*(18./1.12));
      vec4 a=texture2D(trackBand,(trackOrigins.xy+uv)*texel);
      vec4 b=texture2D(trackBand,(trackOrigins.zw+uv)*texel);
      vec4 localLight=mix(a,b,trackState.x);
      // Local colour is stored at half linear intensity and premultiplied.
      // Misses preserve the sky, including its full dynamic range.
      vec3 sceneLight=2.*localLight.rgb;
      radiance += .71*weight*(sceneLight-radiance*localLight.a);
      #ifdef USE_CLEARCOAT
        clearcoatRadiance += .91*weight*(sceneLight-clearcoatRadiance*localLight.a);
      #endif
    }
  }
#endif
`;
