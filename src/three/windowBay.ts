import * as T from 'three';

/** Assign room coordinates to full-height rectangular windows. Keep the
 * original triangle order and tile ranges. Leave balustrades and short non-window
 * panels alone. Pack a second range of floor indices for tall curtain walls. */
export function mapWindows(geometry:T.BufferGeometry):number{
  const p=geometry.getAttribute('position'),index=geometry.index;
  const data=new Float32Array(p.count*4);
  const v=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const id=[0,0,0];
  const eps=.025;
  // Separating vertices is necessary only at inconsistent welded seams.
  // Preserve triangle order so the streaming tile ranges remain valid.
  function splitSeam(){
    const count=index!.count;
    geometry.copy(geometry.toNonIndexed());
    const mapped=mapWindows(geometry);
    geometry.setIndex(Array.from({length:count},(_,i)=>i));
    return mapped;
  }
  let faces=0,towers=0;
  for(let i=0;i<(index?.count??p.count);i+=3){
    for(let k=0;k<3;k++){
      id[k]=index?index.getX(i+k):i+k;
      v[k].fromBufferAttribute(p,id[k]);
    }
    const [a,b,c]=v;
    const bottom=Math.min(a.y,b.y,c.y);
    const height=Math.max(a.y,b.y,c.y)-bottom;
    const tower=height>=21;
    if(height<1.88||(!tower&&height>4.1))continue;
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
    if(span<(tower?7.6:2.25))continue;
    const floors=tower?Math.max(Math.ceil(height/4.1),Math.round(height/3.94)):1;
    const pitch=height/floors;
    const count=Math.max(1,Math.round(span/5.76));
    const axis=Math.abs(dx)>Math.abs(dz)?'x':'z';
    const left=Math.min(column[axis],across[axis]);
    const middle=(column[axis]+across[axis])*.5;
    const seed=(Math.floor(middle*3.47)+Math.floor(bottom*5.43)+65536)%64;
    // The two triangles have opposite vertical edges. Seed from the
    // midpoint in both axes so rotated walls line up across the diagonal.
    const cross=axis==='x'?'z':'x';
    const level=tower?2+Math.abs(Math.floor((column[cross]+across[cross])*.155+middle))%64:0;
    if(tower)towers++;
    for(let k=0;k<3;k++){
      const o=id[k]*4;
      const u=v[k][axis]-left>eps?seed+count:seed;
      const t=level+Math.round((v[k].y-bottom)/height)*floors;
      if(index&&data[o+3]&&(data[o]!==u||data[o+1]!==t||
          Math.abs(data[o+2]-span/count)>eps||Math.abs(data[o+3]-pitch)>eps)){
        // Coplanar panes on the Austin marquee share indexed corners.
        // A seam needs two UVs, or dozens of rooms stretch across one pane.
        return splitSeam();
      }
      data[o]=u;
      data[o+1]=t;
      data[o+2]=span/count;
      data[o+3]=pitch;
    }
    faces++;
  }
  if(index&&faces&&faces*3<index.count){
    // A sloped roof or a glass parapet can share an edge with a full
    // window. Don't let the floor atlas bleed into that untreated face.
    let assigned=0;
    for(let i=0;i<index.count;i++)if(data[4*index.getX(i)+3])assigned++;
    if(assigned!==faces*3)return splitSeam();
  }
  geometry.userData.towerFaces=towers;
  geometry.setAttribute('windowBay',new T.BufferAttribute(data,4));
  return faces;
}

// One repeating, band-limited curtain wall for an entire downtown district.
// A room spans 8 × 8 texels. Lighting correlates across office suites and
// along a floor, with distinct panes, ceiling lights, blinds and spandrels.
// RGB is linear emitted light. A attenuates the reflected sky and street.
export function towerWindows(){
  const width=256,height=512;
  const pixels=new Uint8Array(width*height*4);
  let seed=0xb24cb391;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const colours=[[1,.68,.41],[1,.79,.6],[1,.94,.8],[.71,.87,1],[.54,.73,1]];
  for(let y=0;y<height;y+=8){
    const floor=random(),occupancy=.1+.44*floor*floor;
    const tint=Math.floor(5*random());
    let occupied=false,light=colours[tint],strength=0;
    for(let x=0;x<width;x+=8){
      if(x===0||random()<.74){
        occupied=random()<occupancy;
        light=colours[random()<.46?tint:Math.floor(5*random())];
        strength=occupied?.21+.79*random()**2:0;
      }
      const blind=random()<.23?2+Math.floor(random()*5):7;
      const glazing=.68+.31*random();
      for(let pane=0;pane<2;pane++){
        const dimmer=strength*(.59+.41*random());
        const blocked=random()<.19;
        for(let i=0;i<4;i++)for(let j=0;j<8;j++){
          const o=4*((y+j)*width+x+4*pane+i);
          const aperture=(j===0||j===7?0:j===1?.44:1)*(i===0?.34:1);
          const shine=aperture*dimmer*(blocked?.12:j>=blind?.22:j===6?1:j===5?.76:.42);
          for(let k=0;k<3;k++)pixels[o+k]=Math.round(255*light[k]*shine);
          pixels[o+3]=Math.round(255*(.38+aperture*(glazing-.38)));
        }
      }
    }
  }
  const map=new T.DataTexture(pixels,width,height);
  map.name='Curtain wall';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

const shadeTower=`
  if (vBay.y > 1.5) {
    const vec2 scaleBay = vec2(1./32.,1./64.);
    vec4 suite = textureGrad(towerAtlas, vBay.xy*scaleBay, bayDx*scaleBay, bayDy*scaleBay);
    float incidence = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float transmission = 1.-pow(1.-incidence,4.);
    outgoingLight *= mix(1.,suite.a,transmission);
    outgoingLight += suite.rgb * transmission * towerLight;
  } else `;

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

export function installWindows(material:T.MeshStandardMaterial,atlas:T.Texture,night=false,towers=false){
  atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;
  atlas.anisotropy=1;
  const offices=towers?towerWindows():undefined;
  material.addEventListener('dispose',()=>{atlas.dispose();offices?.dispose()});
  material.customProgramCacheKey=()=>'interior-bay-2-'+Number(night)+'-'+Number(towers);
  material.onBeforeCompile=shader=>{
    shader.uniforms.bayAtlas={value:atlas};
    shader.vertexShader='attribute vec4 windowBay; varying vec4 vBay;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vBay = windowBay;');
    let bay=shadeWindow;
    if(offices){
      shader.uniforms.towerAtlas={value:offices};
      shader.uniforms.towerLight={value:night?3.8:.064};
      shader.fragmentShader='uniform sampler2D towerAtlas; uniform float towerLight;\n'+shader.fragmentShader;
      bay=bay.replace('if (vBay.w > 0.)',shadeTower+'if (vBay.w > 0.)');
    }
    shader.fragmentShader='varying vec4 vBay; uniform sampler2D bayAtlas;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',night?bay.replace('float panels =',`
        // Vary occupancy by bay and floor. Glass preserves the street
        // reflections and reuses the existing perspective-correct interior.
        float litBay = step(.52,fract(cell*.4479+choice*.286));
        vec3 bulb = mix(vec3(3.6,2.4,1.5),vec3(1.1,1.7,2.5),step(.64,fract(cell*.914)));
        inside *= mix(vec3(.14),bulb*(.84+2.05*fract(cell*.3347)),litBay);
        float panels =`):bay);
  };
}
