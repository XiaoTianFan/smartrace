import * as T from 'three';

/** Project the local panorama directly. Blend its horizon into the same haze
 * colour as distant geometry, including in the linear rear-camera pass. */
export function horizon(scene:T.Scene) {
  const uniforms = {
    sky: {value: null as T.Texture | null}, tint: {value: new T.Color()},
    gain: {value: 1}, sunAxis: {value: new T.Vector3()}, twilight: {value: 0}
  };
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
      void main() {
        vec3 dir = normalize(ray);
        vec2 uv = equirectUv(dir);
        uv.y -= 0.048 * twilight;
        // Adjacent rays at the panorama seam are 1 texture period apart.
        // Explicitly wrap the horizontal differential before mip selection.
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= floor(dx.x + 0.5);
        dy.x -= floor(dy.x + 0.5);
        vec3 light = textureGrad(sky, uv, dx, dy).rgb * gain;
        float mu = max(0.0, dot(dir, sunAxis));
        vec3 solar = mix(vec3(1.0,.958,.878), vec3(1.,.59,.24), twilight);
        light += solar * (pow(mu, 28.) * .21 + pow(mu, 750.) * 1.1 + pow(mu, 9900.) * 11.);
        gl_FragColor = vec4(light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(linearToOutputTexel(vec4(tint, 1.)).rgb, gl_FragColor.rgb, smoothstep(-.024,.155, dir.y));
      }`,
  });
  const obj = new T.Mesh(new T.BoxGeometry(2,2,2),material);
  obj.name = 'trackside-sky';
  obj.renderOrder = 6; obj.frustumCulled = false;
  scene.add(obj);
  return {
    set(sky:T.Texture, fog:T.Color, sunlight:T.Vector3, evening:boolean) {
      sky.wrapS = T.RepeatWrapping;
      uniforms.sky.value = sky;
      uniforms.tint.value.copy(fog);
      uniforms.sunAxis.value.copy(sunlight).normalize();
      uniforms.gain.value = evening ? 1.34 : 1.19;
      uniforms.twilight.value = Number(evening);
    },
    dispose() {obj.removeFromParent();obj.geometry.dispose();material.dispose()},
  };
}
