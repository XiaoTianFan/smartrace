import * as T from 'three';
import {imageMap} from './venues';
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
export function rubber(material:T.MeshStandardMaterial,refresh:()=>void){
  const map=imageMap('tread',refresh,true);
  map.wrapS=T.RepeatWrapping;
  map.anisotropy=4;
  map.flipY=false;
  const shutter={value:0};
  material.map=map;
  material.color.multiplyScalar(1.73);
  material.onBeforeCompile=shader=>{
    shader.uniforms.treadShutter=shutter;
    shader.fragmentShader='uniform float treadShutter;\n'+shader.fragmentShader
      .replace('#include <map_fragment>', `
        // Widen only the sample footprint along the rolling direction,
        // reducing strobe on fast wheels without a full-screen blur pass.
        vec2 du=dFdx(vMapUv), dv=dFdy(vMapUv);
        if (abs(du.x) > abs(dv.x))
          du.x = (du.x < 0.0 ? -1.0 : 1.0) * max(abs(du.x),treadShutter);
        else
          dv.x = (dv.x < 0.0 ? -1.0 : 1.0) * max(abs(dv.x),treadShutter);
        vec2 tread = textureGrad(map,vMapUv,du,dv).rg;
        if (tread.g < .05) tread = vec2(.68,.62);
        diffuseColor.rgb *= tread.r;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(.27,tread.g);');
  };
  return (distance:number,radius:number)=>{shutter.value=distance/(2*Math.PI*radius)};
}
