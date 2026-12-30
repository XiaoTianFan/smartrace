import * as T from 'three';
import {imageMap} from './venues';

/** The twill, knit and grip maps are linear and use identical UVs for
 * base colour and roughness. Read the filtered texel once even at grazing
 * angles where anisotropic sampling is particularly expensive. */
export function surfaceFabric(material:T.MeshStandardMaterial,texture:T.Texture){
  material.map=texture;
  material.roughnessMap=null;
  material.customProgramCacheKey=()=>'woven-surface';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
      'float roughnessFactor = roughness * sampledDiffuseColor.g;');
  };
}

// Small repeating twill and perforated-grip textures, generated only for close-up views.
export function weave(grip=false){
  const size=128,texels=new Uint8Array(size*size*4);
  let seed=313;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const tow=((x>>3)+(y>>3))%4<2;
    const u=tow?x:y;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296;
    const hole=((x+((y>>4)%2)*8)%16-8)**2+(y%16-8)**2;
    const v=grip?(hole<6?65:176+70*noise):118+46*Number(tow)+55*Math.sin((u%8)*Math.PI/8)+22*noise;
    texels[i]=texels[i+1]=texels[i+2]=v;texels[i+3]=255;
  }
  const t=new T.DataTexture(texels,size,size);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}

/** Matte twill on the glove, cuff fabric and external seams. Linear data
 * supplies thread variation to both base colour and roughness. */
export function knit(){
  const size=128,texels=new Uint8Array(size*size*4);
  let seed=221;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const fibre=Math.sin((x+.63*Math.cos(y*Math.PI/4))*Math.PI/2);
    const weft=Math.cos(y*Math.PI/2+(x>>1)*Math.PI);
    const thread=(x-y+size)%8<4?fibre:weft;
    texels[i]=texels[i+1]=texels[i+2]=197+22*thread+54*(seed/4294967296-.5);
    texels[i+3]=255;
  }
  const texture=new T.DataTexture(texels,size,size);
  texture.name='glove twill';
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;
  texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}

/** The axle-local UV follows the tyre through a full rotation. One lookup
 * supplies albedo and roughness. Use neutral rubber until that lookup resolves.
 */
export function rubber(material:T.MeshStandardMaterial,refresh:()=>void,id:string){
  const map=imageMap('tread',refresh,true);
  map.wrapS=T.RepeatWrapping;
  map.anisotropy=4;
  map.flipY=false;
  const shutter={value:0};
  const ink=imageMap('models/'+id+'-ink',refresh,true);
  ink.flipY=false;
  ink.generateMipmaps=false;
  ink.minFilter=ink.magFilter=T.LinearFilter;
  const ready={value:0};
  material.map=map;
  // The linear tread map multiplies both the shoulder and the sidewall.
  // Preserve the low grazing-angle sheen without making the tyre metallic.
  material.color.multiplyScalar(2.49);
  function prepare(shader:Parameters<T.Material['onBeforeCompile']>[0]){
    shader.uniforms.treadAdvance=shutter;
    shader.uniforms.inkProfile={value:ink};
    shader.uniforms.inkReady=ready;
    shader.vertexShader=`
      uniform mat4 tyreFrame;
      uniform vec3 tyreBand;
      varying vec3 vPrint;
    `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 axle=(tyreFrame*vec4(position,1.)).xyz;
      float depth=tyreBand.x-length(axle.yz);
      float u=(tyreBand.y+clamp(depth/.128,.008,.992))*.25;
      vPrint=vec3(u,step(0.,axle.x*tyreBand.z),.1591549431/tyreBand.x);
    `);
    shader.fragmentShader=`
      uniform float treadAdvance,inkReady;
      uniform sampler2D inkProfile;
      varying vec3 vPrint;
      float integralAt(float angle){
        vec2 uv=vec2((112.5+800.*angle)/1024.,vPrint.x);
        return dot(texture2D(inkProfile,uv).rg,vec2(1.,1./256.));
      }
    `+shader.fragmentShader
      .replace('#include <map_fragment>', `
        // The radii of the front and rear slicks need not be equal.
        float treadShutter=min(.248,treadAdvance*vPrint.z);
        vec2 du=dFdx(vMapUv), dv=dFdy(vMapUv);
        if (abs(du.x) > abs(dv.x))
          du.x = (du.x < 0.0 ? -1.0 : 1.0) * max(abs(du.x),treadShutter);
        else
          dv.x = (dv.x < 0.0 ? -1.0 : 1.0) * max(abs(dv.x),treadShutter);
        vec2 tread;
        if(treadShutter>0.){
          vec2 travel=vec2(.25*treadShutter,0.);
          tread=.5*(textureGrad(map,vMapUv-travel,du,dv).rg+textureGrad(map,vMapUv+travel,du,dv).rg);
        }else{
          tread=textureGrad(map,vMapUv,du,dv).rg;
        }
        if (tread.g < .05) tread = vec2(.68,.62);
        diffuseColor.rgb *= tread.r;
        // Integrate only the small strip on the outward sidewall.
        // At rest the Blender lettering carries the full relief.
        if(inkReady>0.&&vPrint.y>.99){
          float coverage=(integralAt(vMapUv.x+.5*treadShutter)-
            integralAt(vMapUv.x-.5*treadShutter))/max(treadShutter,1e-6);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.60,.545),clamp(coverage,0.,1.));
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(.27,tread.g);');
  }
  // Match the four bands of the integral without duplicating linked mesh
  // geometry. Only the static layer, radius and local transform vary by
  // wheel. All four materials share the compiled program and both textures.
  let bound=false;
  function bind(mesh:T.Mesh,radius:number){
    const name=mesh.parent!.name,right=name.includes('-right-');
    const layer=(name.startsWith('rear-')?2:0)+Number(right);
    const coat=bound?material.clone():material;
    bound=true;
    mesh.material=coat;
    const band=new T.Vector3(radius,layer,right?1:-1);
    Object.assign(coat,{tyreBand:band,sidewall:ink});
    coat.onBeforeCompile=shader=>{
      prepare(shader);
      shader.uniforms.tyreBand={value:band};
      shader.uniforms.tyreFrame={value:mesh.matrix};
    };
  }
  function update(distance:number){
    shutter.value=distance;
    const image=ink.image as {width:number;height:number}|null;
    const resolved=distance>.014&&image?.width===1024&&image?.height===256;
    ready.value=resolved?1:0;
    return resolved;
  }
  return {bind,update};
}
