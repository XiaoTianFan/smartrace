import * as T from 'three';

const pitch=10/(2*Math.PI);

/** Approximate the exposure of the ten repeating machined spokes. Blender
 * traces the actual face at each shoulder. UV stores half the separation of
 * a fork and half its width in units of spoke pitch. The paired intervals
 * meet at the hub, while a straight Cup spoke has zero separation throughout.
 * Integrate over any angle, including a full pitch or a crossing through 0.
 */
const coverage=`
  uniform float rimTravel;
  varying vec4 vSpoke;
  varying vec2 vRimDirection;
  varying vec3 vSpokeTangent, vAxle;
  float rimIntegral(float x,float low,float high){
    float width=high-low;
    float t=fract(x);
    return floor(x)*(2.*width)+clamp(t-low,0.,width)+clamp(t-1.+high,0.,width);
  }
  float occupied(float phase,float radius,float q,float halfWidth){
    float low=max(0.,q-halfWidth),high=min(.5,q+halfWidth);
    return (rimIntegral(phase+radius,low,high)-rimIntegral(phase-radius,low,high))/(2.*radius);
  }
`;

function bind(material:T.MeshStandardMaterial,travel:{value:number}){
  material.transparent=true;
  material.depthWrite=false;
  material.side=T.FrontSide;
  material.onBeforeCompile=shader=>{
    shader.uniforms.rimTravel=travel;
    shader.vertexShader=`
      attribute vec2 spokeScale;
      varying vec4 vSpoke;
      varying vec2 vRimDirection;
      varying vec3 vSpokeTangent, vAxle;
    `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vSpoke=vec4(uv,spokeScale);
      vRimDirection=vec2(-position.z,position.y);
      vSpokeTangent=normalMatrix*vec3(0.,-position.z,position.y);
      vAxle=normalMatrix*vec3(1.,0.,0.);
    `);
    shader.fragmentShader=coverage+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float phase=atan(vRimDirection.y,vRimDirection.x)*1.591549431;
      float sweep=max(.00001,rimTravel*vSpoke.z*.5);
      vec3 eye=normalize(vViewPosition);
      float side=min(.15,vSpoke.w*abs(dot(normalize(vSpokeTangent),eye))/
                          max(.21,abs(dot(normalize(vAxle),eye))));
      float face=occupied(phase,sweep,vSpoke.x,vSpoke.y);
      float allSides=occupied(phase,sweep,vSpoke.x,vSpoke.y+side);
      diffuseColor.a=clamp(allSides,0.,1.);
      outgoingLight*=mix(.38,1.,clamp(face/max(allSides,.001),0.,1.));
      #include <opaque_fragment>
    `);
  };
}

/** Shared geometry is linked left/right. Scale an exposure in metres to
 * pitches at each axle and account for the side face at oblique angles. */
export function mountRimExposure(group:T.Group,frontRadius:number,rearRadius:number){
  const travel={value:0};
  const parts:{mesh:T.Mesh;solid:boolean;rear:boolean}[]=[];
  const materials=new Set<T.MeshStandardMaterial>();
  const rearParts=new Map<T.BufferGeometry,T.BufferGeometry>();
  const p=new T.Vector3();
  group.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh)||mesh.layers.isEnabled(1))return;
    const material=mesh.material as T.MeshStandardMaterial;
    const solid=material.name!=='RimMotion';
    if(solid&&material.name!=='Forged'&&material.name!=='RimLip')return;
    // A stationary grille or roll cage can share a metallic finish with
    // the hubs. Only a real wheel pivot participates in spoke exposure.
    if(!/^(front|rear)-(left|right)-wheel$/.test(mesh.parent?.name??''))return;
    const rear=mesh.parent!.name.startsWith('rear-');
    parts.push({mesh,solid,rear});
    if(solid)return;
    mesh.visible=false;
    if(!materials.has(material)){
      bind(material,travel);
      materials.add(material);
    }
    // A GT has the same forged centre in two different tyre sizes.
    // Meshopt can deduplicate all four. Retain the shared position, UV
    // and index arrays but give the rear axle its own exposure rate.
    const base:T.BufferGeometry=mesh.geometry;
    if(rear&&rearRadius!==frontRadius){
      let copy=rearParts.get(base);
      if(!copy){
        copy=new T.BufferGeometry();
        copy.setIndex(base.index);
        for(const [k,attr] of Object.entries(base.attributes))
          if(k!=='spokeScale')copy.setAttribute(k,attr);
        rearParts.set(base,copy);
      }
      mesh.geometry=copy;
    }
    const geometry=mesh.geometry;
    if(geometry.hasAttribute('spokeScale'))return;
    const position=geometry.getAttribute('position');
    const scale=new Float32Array(position.count*2);
    const rate=pitch/(rear?rearRadius:frontRadius);
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrix);
      scale[i*2]=rate;
      scale[i*2+1]=pitch*.012/Math.hypot(p.y,p.z);
    }
    geometry.setAttribute('spokeScale',new T.BufferAttribute(scale,2));
  });
  if(!parts.length)return;
  let lastSpin=false,lastView=false;
  return (driver:boolean,distance=travel.value)=>{
    travel.value=distance;
    const spin=distance>.014;
    if(lastSpin===spin&&lastView===driver)return;
    lastSpin=spin;lastView=driver;
    for(const {mesh,solid,rear} of parts)mesh.visible=!(driver&&rear)&&solid!==spin;
  };
}
