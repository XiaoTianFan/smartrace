import {MeshPhysicalMaterial,RepeatWrapping,Vector2,type MeshStandardMaterial,type Texture} from 'three';

export const finishes=['Gloss','Satin','Race-worn'] as const;
export type Finish=typeof finishes[number];

/** One set of surface conditions across the coloured body, vinyl and glass.
 * Project using undeformed car coordinates. The patterns keep the same scale
 * across Blender's independent quantization frames and during suspension travel. */
export function surfaceFinish(materials:readonly MeshStandardMaterial[],mask:Texture){
  mask.wrapS=mask.wrapT=RepeatWrapping;
  mask.anisotropy=2;
  const field={value:mask},state={value:new Vector2(0,0)};
  for(const material of materials){
    material.userData.finish=state.value;
    const glass=material.name==='Window',primary=material.name==='Lacquer';
    const before=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-finish-v1-'+material.name;
    material.onBeforeCompile=(shader,renderer)=>{
      before(shader,renderer);
      Object.assign(shader.uniforms,{paintSurface:field,paintState:state});
      if(!primary){
        shader.vertexShader='attribute vec3 paintPosition; varying vec3 paintSpace;\n'+shader.vertexShader
          .replace('#include <begin_vertex>','#include <begin_vertex>\n paintSpace=paintPosition*3.2767;');
        shader.fragmentShader='varying vec3 paintSpace;\n'+shader.fragmentShader;
      }
      shader.fragmentShader='uniform sampler2D paintSurface; uniform vec2 paintState;\n'+shader.fragmentShader
        .replace('#include <metalnessmap_fragment>',samples+(glass?glazing:tint))
        .replace('#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\n'+(glass?glassCoat:coat));
    };
    if(glass&&material instanceof MeshPhysicalMaterial){
      material.clearcoat=1;
      material.clearcoatRoughness=.052;
      material.ior=1.51;
    }
  }
  return (finish:Finish=finishes[0])=>state.value.set(+(finish==='Satin'),+(finish==='Race-worn'));
}

// Area-weighted projections keep the mask sharp along the rocker panels.
// The power-weighted blend avoids seams on the roof and sweeping fenders.
// All reads use automatically generated mipmaps, including the mirror pass.
const samples=`
  #include <metalnessmap_fragment>
  vec3 dp=paintSpace*1.72;
  vec3 plane=abs(cross(dFdx(dp),dFdy(dp)));
  plane /= max(1.e-14,max(plane.x,max(plane.y,plane.z)));
  plane *= plane;
  plane /= max(1.e-4,plane.x+plane.y+plane.z);
  vec3 scan = plane.x*texture2D(paintSurface,dp.zy+vec2(.19,.61)).rgb
            + plane.y*texture2D(paintSurface,dp.xz+vec2(.69,.08)).rgb
            + plane.z*texture2D(paintSurface,dp.xy).rgb;
  float dust = smoothstep(.24,.83,scan.b);
  float scuff = smoothstep(.26,.81,scan.g);
  float streak = scan.r-.27;
  float useLevel = paintState.y;
`;

const tint=`
  float low = 1.-smoothstep(.08,.64,paintSpace.y);
  float rear = 1.-smoothstep(-1.95,1.4,paintSpace.z);
  float grit = useLevel*(.13+.69*low+.18*rear);
  float mud = clamp(grit*(dust*.82+.06+scuff)+.014*dust,0.,.87);
  // Dried dust takes the edge off the clear coat. Rubber flecks darken
  // the sill and the rear bumper where debris accumulates during a lap.
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.128,.093,.062),mud);
  diffuseColor.rgb*=1.-grit*smoothstep(.47,.83,scan.g)*.86;
  metalnessFactor*=1.-.86*mud;
  roughnessFactor+=paintState.x*.205 + .024*streak + .018*dust + .095*scuff + .33*mud;
`;

const glazing=`
  // In the shared glass batch the GT's lamp housings are forward of
  // the windscreen. The clear polycarbonate transmits more light than
  // the solar tint. Evaluate this before the dust and grazing reflection.
  diffuseColor.a*=1.-.66*smoothstep(1.30,1.48,paintSpace.z);
  float film=(.11+.89*useLevel)*(.4*dust+.11*scan.r+.49*scuff);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.196,.13),film*.52);
  diffuseColor.a=min(.94,diffuseColor.a+.44*film);
  roughnessFactor+=.018*streak+.23*film;
`;

const glassCoat=`
  #ifdef USE_CLEARCOAT
    material.clearcoatRoughness=clamp(material.clearcoatRoughness+.013*streak+.42*film,.045,1.);
  #endif
`;

const coat=`
  #ifdef USE_CLEARCOAT
    material.clearcoat*=1.-.62*mud;
    material.clearcoatRoughness=clamp(material.clearcoatRoughness+paintState.x*.26
        +.028*streak+.024*dust+.177*scuff+.36*mud,.045,1.);
  #endif
`;
