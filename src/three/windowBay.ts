import * as T from 'three';

/** Assign room coordinates to full-height rectangular windows. Keep the
 * original triangle order and tile ranges. Balustrades, lift cabins and high-rise
 * curtain walls without floor divisions keep the ordinary glass finish. */
export function mapWindows(geometry:T.BufferGeometry):number{
  const p=geometry.getAttribute('position'),index=geometry.index;
  const data=new Float32Array(p.count*4);
  const v=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const id=[0,0,0];
  const eps=.025;
  let faces=0;
  for(let i=0;i<(index?.count??p.count);i+=3){
    for(let k=0;k<3;k++){
      id[k]=index?index.getX(i+k):i+k;
      v[k].fromBufferAttribute(p,id[k]);
    }
    const [a,b,c]=v;
    const bottom=Math.min(a.y,b.y,c.y);
    const height=Math.max(a.y,b.y,c.y)-bottom;
    if(height<1.88||height>4.1)continue;
    // A right triangle cut from a vertical rectangle has one pair of
    // corners above one another. The other corner spans the entire bay.
    let column:T.Vector3|undefined,across:T.Vector3|undefined;
    for(let j=0;j<3;j++){
      const s=v[j],t=v[(j+1)%3],r=v[(j+2)%3];
      if(Math.abs(s.y-t.y)>height-eps&&Math.abs(s.x-t.x)<eps&&Math.abs(s.z-t.z)<eps
          &&Math.min(Math.abs(r.y-s.y),Math.abs(r.y-t.y))<eps){
        column=s;across=r;break;
      }
    }
    if(!column||!across)continue;
    const dx=column.x-across.x,dz=column.z-across.z;
    const span=Math.hypot(dx,dz);
    if(span<2.25)continue;
    const count=Math.max(1,Math.round(span/5.76));
    const axis=Math.abs(dx)>Math.abs(dz)?'x':'z';
    const left=Math.min(column[axis],across[axis]);
    const middle=(column[axis]+across[axis])*.5;
    const seed=(Math.floor(middle*3.47)+Math.floor(bottom*5.43)+65536)%64;
    for(let k=0;k<3;k++){
      const o=id[k]*4;
      const u=v[k][axis]-left>eps?seed+count:seed;
      const t=Math.round((v[k].y-bottom)/height);
      if(index&&data[o+3]&&(data[o]!==u||data[o+1]!==t||
          Math.abs(data[o+2]-span/count)>eps||Math.abs(data[o+3]-height)>eps)){
        // Coplanar panes on the Austin marquee share indexed corners.
        // A seam needs two UVs, or dozens of rooms stretch across one pane.
        geometry.copy(geometry.toNonIndexed());
        const mapped=mapWindows(geometry);
        geometry.setIndex(Array.from({length:index.count},(_,i)=>i));
        return mapped;
      }
      data[o]=u;
      data[o+1]=t;
      data[o+2]=span/count;
      data[o+3]=height;
    }
    faces++;
  }
  geometry.setAttribute('windowBay',new T.BufferAttribute(data,4));
  return faces;
}

// The Cycles camera is 4.5 m outside a 5.76 × 3.24 m opening. Trace
// through the window to one of the five interior planes. Reproject that
// point into the bake. Use derivatives of continuous coordinates at seams.
const shadeWindow=`
  vec2 bayFootprint = fwidth(vBay.xy);
  vec2 bayDx = dFdx(vBay.xy), bayDy = dFdy(vBay.xy);
  if (vBay.w > 0.) {
    vec3 eyeDir = inverseTransformDirection(vViewPosition, viewMatrix);
    vec3 outward = inverseTransformDirection(normal, viewMatrix);
    float facing = max(.03,dot(outward,eyeDir));
    vec2 tangentXZ = normalize(vec2(outward.z,-outward.x));
    tangentXZ *= sign(abs(tangentXZ.x)>abs(tangentXZ.y)?tangentXZ.x:tangentXZ.y);
    vec2 opening = vec2(fract(vBay.x),clamp(vBay.y,0.,1.));
    vec2 ray = -vec2(dot(eyeDir.xz,tangentXZ),eyeDir.y)/(facing*vBay.zw);
    vec2 sides = mix(opening,1.-opening,step(vec2(0.),ray))/max(abs(ray),vec2(.00001));
    float travel = min(5.25,min(sides.x,sides.y));
    vec2 hit = opening + travel*ray;
    vec2 photo = .5+(hit-.5)/(1.+travel/4.5);
    float cell = floor(vBay.x);
    float choice = floor(fract(cell*(cell*.04123+.5735))*4.);
    vec2 offset = vec2(mod(choice,2.),step(2.,choice));
    if (fract(cell*.366)> .5) photo.x=1.-photo.x;
    vec2 page = (offset+clamp(photo,.025,.975))*.5;
    vec3 inside = textureGrad(bayAtlas, page, bayDx*.35, bayDy*.35).rgb;
    float dimmer = .72+.28*fract(cell*.618+.19);
    float light = mix(1.,1.88,step(.5,choice)*step(choice,1.5));
    inside = (inside*light*vec3(.116,.151,.165)+vec3(.012,.019,.023))*dimmer;

    float panels = max(2.,floor(vBay.z/1.5+.5));
    float vertical = (.5-abs(fract(opening.x*panels)-.5))*vBay.z/panels;
    float edge = min(opening.y,1.-opening.y)*vBay.w;
    vec2 span = max(vec2(.005),bayFootprint*vBay.zw);
    // Average subpixel uprights into the tint at speed and at a distance.
    vec2 frame = (1.-smoothstep(vec2(.018,.049),vec2(.036,.082)+span*.5,
                                vec2(vertical,edge)))*min(vec2(1.),vec2(.057,.13)/span);
    float falloff = (1.-smoothstep(.07,.39,max(bayFootprint.x,bayFootprint.y)));
    float reflectance = pow(1.-min(1.,facing),4.);
    vec3 window = mix(inside,outgoingLight,.42+.58*reflectance);
    vec3 aluminium = vec3(.025,.029,.034)+outgoingLight*.16;
    window = mix(window,aluminium,max(frame.x,frame.y));
    outgoingLight = mix(outgoingLight,window,falloff);
  }
  #include <opaque_fragment>
`;

export function installWindows(material:T.MeshStandardMaterial,atlas:T.Texture){
  atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;
  atlas.anisotropy=1;
  material.addEventListener('dispose',()=>atlas.dispose());
  material.customProgramCacheKey=()=>'interior-bay-1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.bayAtlas={value:atlas};
    shader.vertexShader='attribute vec4 windowBay; varying vec4 vBay;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vBay = windowBay;');
    shader.fragmentShader='varying vec4 vBay; uniform sampler2D bayAtlas;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',shadeWindow);
  };
}
