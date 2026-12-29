import { Color, FogExp2, MeshStandardMaterial, ShaderMaterial, type Texture } from 'three';

// Keep the terrain readable beyond the range of the small trackside props.
// The lower atmosphere adds haze quickly, then higher ridges stay distinct.
const depth=`
  float z = fogDensity * max(0.,vFogDepth);
  float fogFactor = 1. - exp(-min(z*z, .242 + .124*z + .17*log(1.+z)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
`;

export function landscapeFog(mat:MeshStandardMaterial){
  // Landscape meshes have no UV stream. Preserve the planar projection
  // and physical shutter installed by the venue before changing the haze.
  const prior=mat.onBeforeCompile.bind(mat),key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'-landscape-haze';
  mat.onBeforeCompile=(shader,renderer)=>{
    prior(shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',
      '#ifdef FOG_EXP2\n'+depth+'\n#endif');
  };
}

/** The ridges share the scenery boundary, not the racing surface.
 * Far geometry gets a compressed depth range so no cockpit or road camera
 * needs a longer far plane. Its angular position and height remain unchanged.
 */
export function ridgeMaterial(grain:Texture,extent:number){
  const uniforms={
    grain:{value:grain},extent:{value:extent},fogColor:{value:new Color()},fogDensity:{value:.0018},
    shoulder:{value:650},range:{value:505},
  };
  const mat=new ShaderMaterial({
    name:'Relief',uniforms,vertexColors:true,
    vertexShader:`
      varying float vFogDepth;
      varying vec3 albedo;
      varying vec2 uvGround;
      uniform float shoulder;
      uniform float range;
      uniform float extent;
      void main(){
        vec4 view = modelViewMatrix * vec4(position,1.);
        vFogDepth = length(view.xyz);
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
      varying float vFogDepth;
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
        ${depth}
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
