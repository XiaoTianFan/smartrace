import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3, MeshPhysicalMaterial, type Mesh, type MeshStandardMaterial } from 'three';

export const patterns = ['Sweep', 'Twin stripes', 'Two-tone'] as const;
export type Pattern = (typeof patterns)[number];

/** Meshopt stores each primitive in a separate quantized coordinate frame.
 * Reconstruct a common paint coordinate once when the model loads. This keeps
 * the bands continuous across seams and locked to the car under all motion. */
export function paintCoordinates(mesh: Mesh, inverse: Matrix4) {
  // A linked trim ring may be used at all four hubs. Keep the shared
  // index and vertex buffers, giving each placement its own paint space.
  const source:BufferGeometry=mesh.geometry;
  if(source.hasAttribute('paintPosition')){
    const copy=new BufferGeometry();
    copy.setIndex(source.index);
    for(const [key,attribute] of Object.entries(source.attributes)){
      if(key!=='paintPosition')copy.setAttribute(key,attribute);
    }
    copy.boundingBox=source.boundingBox?.clone()??null;
    copy.boundingSphere=source.boundingSphere?.clone()??null;
    mesh.geometry=copy;
  }
  const matrix = new Matrix4().multiplyMatrices(inverse,mesh.matrixWorld);
  const attr = mesh.geometry.getAttribute('position');
  const packed = new Int16Array(attr.count*3), point = new Vector3();
  for(let i=0;i<attr.count;i++){
    point.fromBufferAttribute(attr,i).applyMatrix4(matrix);
    packed[3*i]=Math.round(10000*point.x);
    packed[3*i+1]=Math.round(10000*point.y);
    packed[3*i+2]=Math.round(-10000*point.z);
  }
  mesh.geometry.setAttribute('paintPosition', new BufferAttribute(packed,3,true));
}

/** The original sculpted trim remains in place. Additional paint layouts
 * use the existing PBR material without another draw or texture upload. */
export function livery(material: MeshStandardMaterial, formula: boolean) {
  const stripe = {value:new Color()}, pin = {value:new Color()}, layout = {value:0};
  material.userData.palette={stripe,pin,layout,formula};
  // The base coat carries a broad tint. Retain a sharper neutral reflection
  // in the transparent varnish even when the player chooses a dark colour.
  material.roughness=.203;
  if(material instanceof MeshPhysicalMaterial){
    material.clearcoat=.94;
    material.clearcoatRoughness=.085;
    material.ior=1.52;
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{paintStripe: stripe, paintPin: pin, paintLayout: layout});
    shader.vertexShader = 'attribute vec3 paintPosition; varying vec3 paintSpace;\n' + shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        paintSpace = paintPosition * 3.2767;`);
    shader.fragmentShader = 'uniform vec3 paintStripe, paintPin; uniform int paintLayout; varying vec3 paintSpace;\n' +
      shader.fragmentShader.replace('#include <color_fragment>',`
        if (paintLayout != 0) {
          vec3 p = paintSpace;
          float x = abs(p.x);
          float edge;
          if (paintLayout == 1) {
            float band = ${formula ? '.112 - .064 * smoothstep(.7,2.3,p.z)' : '.211'};
            edge = abs(x - (band * .5 + .019)) - band * .5;
          } else {
            float boundary = ${formula ? '.46' : '.68'} + .122*p.z + .07*sin(p.z*2.2);
            edge = min(boundary-p.y, .2+x) + ${formula ? '.43' : '.35'} * (1.0 - x);
          }
          float feather = clamp(fwidth(edge),.0005,.012);
          float mask = 1.0 - smoothstep(-feather,feather,edge);
          float line = 1.0 - smoothstep(-feather,feather,abs(edge+.009)-.004);
          diffuseColor.rgb = mix(diffuseColor.rgb,paintStripe,mask);
          diffuseColor.rgb = mix(diffuseColor.rgb,paintPin,line);
        }
        #include <color_fragment>`)
      .replace('#include <lights_fragment_maps>',`
        #include <lights_fragment_maps>
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          radiance *= 1.10;
          #ifdef USE_CLEARCOAT
            clearcoatRadiance *= 1.35;
          #endif
        #endif`);
  };
  material.customProgramCacheKey=()=>formula?'formula-livery-v3':'closed-livery-v3';
  return (paint:readonly string[], pattern: Pattern='Sweep') => {
    layout.value = Math.max(0,patterns.indexOf(pattern));
    stripe.value.set(paint[1]);pin.value.set(paint[2]);
  };
}
