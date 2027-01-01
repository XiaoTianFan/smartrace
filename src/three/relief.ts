import { Color, FogExp2, type MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, type Texture, type Vector4 } from 'three';
import {forwardLight} from './atmosphere';

// Keep the terrain readable beyond the range of the small trackside props.
// The lower atmosphere adds haze quickly, then higher ridges stay distinct.
const transmission='z*(z+.03+.90*phase)';
function depth(standard:boolean,landscape:boolean,luminous=false){
  // True range keeps distant bridges equally clear at the centre and
  // edges of a wide lens. The PBR path already has the unit view vector.
  return `
    vec3 airDir = ${standard?'-geometryViewDir':'normalize(airVector)'};
    float z = fogDensity * dot(airDir, ${standard?'-vViewPosition':'airVector'});
    float phase = sunLobe(dot(airDir,mat3(viewMatrix)*airAxis.xyz),airAxis.w);
    float fogFactor = 1. - exp(-${landscape?
      'min('+transmission+', .242 + .124*z + .17*log(1.+z) + .16*phase)':transmission});
    ${luminous?`
      // The fog mix runs after the display transfer. For bright light
      // sources approximate a linear-light extinction in display space
      // (sqrt of transmittance). Return to normal fog at the far cutoff.
      float peak = max(max(gl_FragColor.r,gl_FragColor.g),gl_FragColor.b);
      float lit = smoothstep(.17,.55,peak)*(1.-smoothstep(1.72,2.42,z));
      fogFactor = mix(fogFactor,1.-sqrt(max(0.,1.-fogFactor)),lit);
    `:''}
    gl_FragColor.rgb = mix(gl_FragColor.rgb, litAir(fogColor,phase), fogFactor);
  `;
}

export function circuitAir(mat:MeshStandardMaterial|MeshBasicMaterial,axis:Vector4,landscape=false,luminous=false){
  const standard=mat instanceof MeshStandardMaterial;
  const prior=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+(landscape?'-landscape-haze':luminous?'-lit-haze':'-track-haze');
  mat.onBeforeCompile=(shader,renderer)=>{
    prior(shader,renderer);
    shader.uniforms.airAxis={value:axis};
    if(!standard)shader.vertexShader='varying vec3 airVector;\n'+shader.vertexShader
      .replace('#include <fog_vertex>','#include <fog_vertex>\n airVector=mvPosition.xyz;');
    shader.fragmentShader=forwardLight+'uniform vec4 airAxis;\n'+(standard?'':'varying vec3 airVector;\n')+
      shader.fragmentShader.replace('#include <fog_fragment>',
        '#if defined(FOG_EXP2) && defined(USE_FOG)\n'+depth(standard,landscape,luminous)+'\n#else\n#include <fog_fragment>\n#endif');
  };
}

/** The ridges share the scenery boundary, not the racing surface.
 * Far geometry gets a compressed depth range so no cockpit or road camera
 * needs a longer far plane. Its angular position and height remain unchanged.
 */
export function ridgeMaterial(grain:Texture,extent:number,axis:Vector4){
  const uniforms={
    airAxis:{value:axis},
    grain:{value:grain},extent:{value:extent},fogColor:{value:new Color()},fogDensity:{value:.0018},
    shoulder:{value:650},range:{value:505},
  };
  const mat=new ShaderMaterial({
    name:'Relief',uniforms,vertexColors:true,
    vertexShader:`
      varying vec3 airVector;
      varying vec3 albedo;
      varying vec2 uvGround;
      uniform float shoulder;
      uniform float range;
      uniform float extent;
      void main(){
        vec4 view = modelViewMatrix * vec4(position,1.);
        airVector = view.xyz;
        uvGround = position.xz / extent + .5;
        albedo = color.rgb;
        float d = -view.z;
        if (d > shoulder){
          float tail = d-shoulder;
          view.xyz *= (shoulder+range*tail/(range+tail))/d;
        }
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader:`
      varying vec3 airVector;
      uniform vec4 airAxis;
      ${forwardLight}
      varying vec3 albedo;
      varying vec2 uvGround;
      uniform sampler2D grain;
      uniform vec3 fogColor;
      uniform float fogDensity;
      void main(){
        vec3 detail = texture2D(grain,uvGround).rgb;
        gl_FragColor = vec4(albedo * detail * 1.19,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${depth(false,true)}
      }
    `,
  });
  mat.onBeforeRender=(renderer,scene,camera)=>{
    if(scene.fog instanceof FogExp2){
      uniforms.fogColor.value.copy(scene.fog.color);
      if(!renderer.getRenderTarget())uniforms.fogColor.value.convertLinearToSRGB();
      uniforms.fogDensity.value=scene.fog.density;
    }
    const far='far' in camera?Number(camera.far):1200;
    uniforms.shoulder.value=far*.55;
    uniforms.range.value=far*.44;
  };
  Object.assign(mat,{groundAtlas:grain});
  return mat;
}
