import * as T from 'three';
import {driveUrl} from '../lib/driveUrl';

/** The interior uses the same curved glass as the outside of the car.
 * Project the Cycles reflection in the original, unscaled Blender frame.
 * The image is static. Incidence and light balance follow the live camera.
 */
export function fitWindscreen(glass:T.Mesh,frame:T.Object3D,cabin:T.Object3D,
                              eye:T.Vector3,id:string,refresh:()=>void){
  const fromEye=new T.Matrix4().makeTranslation(-eye.x,-eye.y,-eye.z)
    .multiply(new T.Matrix4().copy(frame.matrixWorld).invert()).multiply(glass.matrixWorld);
  const url=driveUrl('/drive/glass-'+id+'.webp');
  const sheet=typeof document==='undefined'?new T.Texture():new T.TextureLoader().load(url,refresh);
  sheet.name='glass-'+id;
  sheet.colorSpace=T.SRGBColorSpace;
  const exposure={value:0};
  const coat=new T.ShaderMaterial({
    name:'Inner glass', side:T.DoubleSide, forceSinglePass:true, depthWrite:false,
    transparent:true, toneMapped:false,
    uniforms:{fromEye:{value:fromEye}, cabinReflection:{value:sheet}, exposure},
    vertexShader:`
      uniform mat4 fromEye;
      varying vec3 eyeRay;
      varying float incidence;
      void main(){
        vec4 pos = modelViewMatrix * vec4(position,1.);
        eyeRay = (fromEye * vec4(position,1.)).xyz;
        incidence = abs(dot(normalize(normalMatrix * normal),normalize(pos.xyz)));
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader:`
      uniform sampler2D cabinReflection;
      uniform float exposure;
      varying vec3 eyeRay;
      varying float incidence;
      void main(){
        // The virtual camera in laminate.py uses a 36 mm sensor and an
        // 11.25 mm lens. Only the forward, driver-visible cone was baked.
        vec2 p = eyeRay.xy / (max(.02,-eyeRay.z)*vec2(3.2,1.));
        float edge = 1.-smoothstep(.42,.495,max(abs(p.x),abs(p.y)));
        vec3 reflection = texture2D(cabinReflection,p+.5,0.52).rgb;
        float fresnel = .04+.96*pow(clamp(1.-incidence,0.,1.),5.);
        float amount = min(.18,fresnel)*edge*step(.001,exposure);
        vec3 light = reflection*exposure+vec3(.011,.016,.022);
        gl_FragColor = vec4(light,amount);
        #include <colorspace_fragment>
      }`,
  });
  // Keep this texture accessible to the shared asset disposal pass.
  Object.assign(coat,{cabinReflection:sheet});
  const facing=new T.Vector3(),direction=new T.Vector3();
  coat.onBeforeRender=(_renderer,scene)=>{
    if(!sheet.image){exposure.value=0;return}
    const sun=scene.children.find((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight);
    exposure.value=.62;
    if(sun){
      facing.set(0,0,-1).transformDirection(frame.matrixWorld);
      direction.subVectors(sun.position,sun.target.position).normalize();
      const incoming=T.MathUtils.smoothstep(direction.dot(facing),-.62,.62);
      exposure.value+=sun.intensity*(.083+.63*incoming);
    }
  };
  const inner = new T.Mesh(glass.geometry,coat);
  inner.name='Windscreen';
  inner.matrixAutoUpdate=false;
  inner.matrix.copy(cabin.matrixWorld).invert().multiply(glass.matrixWorld);
  inner.renderOrder=50;
  cabin.add(inner);
}
