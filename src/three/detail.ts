import * as T from 'three';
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
