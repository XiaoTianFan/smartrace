import * as T from 'three';
import {forwardLight} from './atmosphere';

export interface SkyFrame {
  sky:T.Texture|null;
  readonly frame:T.Vector4;
  readonly sun:T.Vector3;
}

/** Project the local panorama directly. Blend its horizon into the same haze
 * colour as distant geometry, including in the linear rear-camera pass. */
export function horizon(scene:T.Scene) {
  const uniforms = {
    sky: {value: null as T.Texture | null}, tint: {value: new T.Color()},
    gain: {value: 1}, sunAxis: {value: new T.Vector3()}, twilight: {value: 0},
    skyOffset: {value:new T.Vector2()}, cloudCover: {value:0}, floodlit: {value:0},
  };
  const reflection:SkyFrame={sky:null,frame:new T.Vector4(),sun:uniforms.sunAxis.value};
  const material = new T.ShaderMaterial({
    name: 'panorama', uniforms, side:T.BackSide, depthWrite:false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.0);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      #include <common>
      varying vec3 ray;
      uniform sampler2D sky;
      uniform vec3 tint;
      uniform vec3 sunAxis;
      uniform float gain;
      uniform float twilight;
      uniform vec2 skyOffset;
      uniform float cloudCover;
      uniform float floodlit;
      ${forwardLight}
      void main() {
        vec3 dir = normalize(ray);
        vec2 uv = equirectUv(dir);
        // Register the bright portion of each panorama with the light.
        // Keep the horizon level as the sun changes height between venues.
        uv.x += skyOffset.x;
        uv.y += skyOffset.y * mix(smoothstep(0.,.49,dir.y),1.,twilight);
        // Adjacent rays at the panorama seam are 1 texture period apart.
        // Explicitly wrap the horizontal differential before mip selection.
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= floor(dx.x + 0.5);
        dy.x -= floor(dy.x + 0.5);
        vec3 light = textureGrad(sky, uv, dx, dy).rgb * gain;
        light = mix(light, vec3(.84,.92,1.0)*(.38+.62*light.g), cloudCover*(1.-floodlit));
        float angleCos = dot(dir, sunAxis);
        float mu = max(0.0, angleCos);
        vec3 solar = mix(vec3(1.0,.958,.878), vec3(1.,.59,.24), twilight);
        light += solar * (pow(mu, 28.) * .21 + pow(mu, 750.) * 1.1 + pow(mu, 9900.) * 11.) * (1.-cloudCover);
        gl_FragColor = vec4(light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 air = litAir(linearToOutputTexel(vec4(tint, 1.)).rgb, sunLobe(angleCos, 1. - cloudCover));
        gl_FragColor.rgb = mix(air, gl_FragColor.rgb, smoothstep(-.024,.155, dir.y));
      }`,
  });
  const obj = new T.Mesh(new T.BoxGeometry(2,2,2),material);
  obj.name = 'trackside-sky';
  obj.renderOrder = 6; obj.frustumCulled = false;
  scene.add(obj);
  return {
    reflection,
    set(sky:T.Texture, fog:T.Color, sunlight:T.Vector3, evening:boolean,
        style:{sky:number;clouds:number;azimuth:number;elevation:number;floodlit?:boolean}) {
      sky.wrapS = T.RepeatWrapping;
      uniforms.sky.value = sky;
      uniforms.tint.value.copy(fog);
      uniforms.sunAxis.value.copy(sunlight).normalize();
      uniforms.gain.value = style.sky;
      uniforms.skyOffset.value.set((34-style.azimuth)/360,style.floodlit?0:((evening?2:44)-style.elevation)/180);
      uniforms.floodlit.value = Number(!!style.floodlit);
      uniforms.cloudCover.value = style.clouds;
      uniforms.twilight.value = Number(evening);
      reflection.sky=sky;
      reflection.frame.set(uniforms.skyOffset.value.x,uniforms.skyOffset.value.y,style.sky,style.floodlit?-2:evening?-1:style.clouds);
    },
    dispose() {reflection.sky=null;obj.removeFromParent();obj.geometry.dispose();material.dispose()},
  };
}
