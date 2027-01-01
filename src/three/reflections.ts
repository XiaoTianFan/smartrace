import * as T from 'three';
import type {SkyFrame} from './horizon';

/** One lap atlas per active circuit. Each tile is a 64 × 18 horizon band
 * with edge padding, baked in Blender world coordinates every ~8 m.
 * Only the two neighbouring tile origins and their blend change in motion.
 */
export function reflectedTrack(coats: (T.MeshStandardMaterial|undefined)[]) {
  const sky={value:null as T.Texture|null};
  const dome={value:new T.Vector4()},sun={value:new T.Vector3()};
  const sampler={value:null as T.Texture|null};
  const origin={value:new T.Vector4()};
  const state={value:new T.Vector3()};
  for(const material of coats){
    if(!material)continue;
    const key=material.customProgramCacheKey();
    const before=material.onBeforeCompile.bind(material);
    material.customProgramCacheKey=()=>key+'-local-specular-v2';
    material.onBeforeCompile=(program,renderer)=>{
      before(program,renderer);
      Object.assign(program.uniforms,{trackSky:sky,trackDome:dome,skySun:sun,trackBand:sampler,trackOrigins:origin,trackState:state});
      program.fragmentShader=declarations+program.fragmentShader.replace(
        '#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n'+lighting);
    };
  }
  return (texture:T.Texture|undefined,progress:number,world?:SkyFrame)=>{
    if(world?.sky?.image){
      sky.value=world.sky;dome.value.copy(world.frame);sun.value.copy(world.sun);
    }else{
      sky.value=null;dome.value.z=0;
    }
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
  uniform sampler2D trackBand,trackSky;
  uniform vec4 trackDome;
  uniform vec3 skySun;
  uniform vec4 trackOrigins;
  uniform vec3 trackState;
`;

const lighting=`
#if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
  vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
  if(trackDome.z>0. && ray.y>0.){
    // Reuse the same panorama and angular registration as the sky dome.
    // The small PMREM still supplies the broad lobe and the lower hemisphere.
    // Explicit mip levels prevent aliasing when a curved panel crosses the seam.
    float dusk=1.-step(0.,trackDome.w),haze=max(trackDome.w,0.);
    vec2 coord=equirectUv(ray)+trackDome.xy*vec2(1.,mix(smoothstep(0.,.49,ray.y),1.,dusk));
    float gloss=material.roughness;
    #ifdef USE_CLEARCOAT
      gloss=material.clearcoatRoughness;
    #endif
    vec3 clouds=textureLod(trackSky,coord,clamp(1.+9.*gloss,1.3,6.)).rgb*trackDome.z;
    clouds=mix(clouds,vec3(.84,.92,1.)*(.38+.62*clouds.g),haze);
    vec3 solar=mix(vec3(1.,.958,.878),vec3(1.,.59,.24),dusk);
    float mu=max(dot(ray,skySun),0.);
    clouds+=solar*(.21*pow(mu,28.)+1.1*pow(mu,750.))*(1.-haze)*step(-1.5,trackDome.w);
    float altitude=smoothstep(0.,.19,ray.y);
    // The direct GGX sun lobe is already present. Add only sky radiance.
    radiance=mix(radiance,clouds,.45*altitude*(1.-smoothstep(.2,.48,material.roughness)));
    #ifdef USE_CLEARCOAT
      clearcoatRadiance=mix(clearcoatRadiance,clouds,.77*altitude*(1.-smoothstep(.18,.49,gloss)));
    #endif
  }
  if(trackState.z>0.){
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
      radiance += .76*weight*(1.-smoothstep(.22,.54,material.roughness))*(sceneLight-radiance*localLight.a);
      #ifdef USE_CLEARCOAT
        clearcoatRadiance += .95*weight*(1.-smoothstep(.15,.51,material.clearcoatRoughness))*(sceneLight-clearcoatRadiance*localLight.a);
      #endif
    }
  }
#endif
`;
