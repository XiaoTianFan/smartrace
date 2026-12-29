import * as T from 'three';
import {imageCount,lensSample,plateSize,type Aperture} from './lens';

export function canPhotograph(renderer:T.WebGLRenderer){
  return renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
}

const vertexShader=`
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

/** An on-demand shutter for a *paused* inspection camera. The scene is rendered
 * from actual points across the lens. Accumulate linear HDR before applying AgX
 * once. Never read a scene sample back to the CPU or change the live canvas. */
export function photograph(renderer:T.WebGLRenderer,world:T.Scene,base:T.PerspectiveCamera,
  aperture:Aperture,distance=base.focus,limit=1920){
  if(!canPhotograph(renderer))throw new Error('Floating point colour unavailable');
  if(!Number.isFinite(distance)||distance<=base.near)throw new Error('Invalid focus distance');
  const {width,height}=plateSize(base.aspect,Math.min(limit,renderer.capabilities.maxTextureSize));
  const n=imageCount(aperture),camera=base.clone(),sample=base.clone();
  const options={depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter};
  const raw=new T.WebGLRenderTarget(width,height,{...options,type:T.HalfFloatType,depthBuffer:true});
  const sum=new T.WebGLRenderTarget(width,height,{...options,type:T.HalfFloatType});
  const output=new T.WebGLRenderTarget(width,height,options);
  const plate=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const accumulate=new T.ShaderMaterial({
    vertexShader,toneMapped:false,depthTest:false,depthWrite:false,transparent:true,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    uniforms:{source:{value:raw.texture},weight:{value:1/n}},
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D source;
      uniform float weight;
      void main(){gl_FragColor=vec4(texture2D(source,vUv).rgb,1.)*weight;}
    `
  });
  // WebGL reads from the bottom-left. Flip the final plate here so Canvas
  // and the downloaded PNG see a top-left origin without a second CPU copy.
  const finish=new T.ShaderMaterial({
    vertexShader,toneMapped:false,depthTest:false,depthWrite:false,blending:T.NoBlending,
    uniforms:{frame:{value:sum.texture},toneMappingExposure:{value:renderer.toneMappingExposure}},
    fragmentShader:`
      #include <tonemapping_pars_fragment>
      varying vec2 vUv;
      uniform sampler2D frame;
      void main(){
        vec3 light=texture2D(frame,vec2(vUv.x,1.-vUv.y)).rgb;
        gl_FragColor=sRGBTransferOETF(vec4(AgXToneMapping(light),1.));
      }
    `
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),accumulate);
  quad.frustumCulled=false;
  plate.add(quad);
  const saved=new T.Color();
  let i=0,released=false;
  function on(target:T.WebGLRenderTarget,validate:boolean){
    renderer.setRenderTarget(target);
    if(!validate)return;
    const gl=renderer.getContext();
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Incomplete photo target');
  }
  return {
    width,height,n,
    get completed(){return i},
    step(){
      if(released||i>=n)throw new Error('Shutter closed');
      const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
      const auto=renderer.autoClear,alpha=renderer.getClearAlpha(),shadows=renderer.shadowMap;
      const update=shadows.autoUpdate,needed=shadows.needsUpdate;
      renderer.getClearColor(saved);
      try{
        lensSample(camera,sample,i,n,width,height,aperture,distance);
        // The car and the sun are fixed during the exposure.
        shadows.autoUpdate=false;
        shadows.needsUpdate=i===0;
        renderer.autoClear=true;
        on(raw,i===0);
        renderer.render(world,sample);
        renderer.autoClear=false;
        on(sum,i===0);
        if(i===0){renderer.setClearColor(0,0);renderer.clear(true,false,false)}
        renderer.render(plate,ortho);
        i++;
        if(i===n){
          quad.material=finish;
          on(output,true);
          renderer.render(plate,ortho);
        }
      }finally{
        renderer.setRenderTarget(previous,face,level);
        renderer.autoClear=auto;
        shadows.autoUpdate=update;
        shadows.needsUpdate=needed;
        renderer.setClearColor(saved,alpha);
      }
    },
    pixels(){
      if(released||i!==n)throw new Error('Photo unavailable');
      const bytes=new Uint8Array(width*height*4);
      renderer.readRenderTargetPixels(output,0,0,width,height,bytes);
      if(bytes[3]!==255)throw new Error('Empty photo');
      return new Uint8ClampedArray(bytes.buffer);
    },
    dispose(){
      if(released)return;
      released=true;
      raw.dispose();sum.dispose();output.dispose();
      accumulate.dispose();finish.dispose();quad.geometry.dispose();
    }
  };
}
