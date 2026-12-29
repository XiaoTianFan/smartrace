// Downsample CC0 radiance samples to compact 512 x 256 reflection probes.
// The moving shadow light accounts for the sun, so cap its radiance here.
import {readFileSync,writeFileSync} from 'node:fs';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {FloatType} from 'three';
for(const [file,key,exposure] of [['zwartkops_start_afternoon','day',1.34],['zwartkops_straight_sunset','dusk',.52]]){
  const raw=readFileSync('qa/ibl/'+file+'.hdr');
  const {data,width,height}=new HDRLoader().setDataType(FloatType).parse(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  const w=width>>1,h=height>>1;
  const rgbe=Buffer.alloc(4*w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=(4*y*w+4*x),a=(2*y*width+x*2)*4;
    let high=0;
    const channels=[0,1,2].map(k=>{
      const i=a+k;
      const c=(data[i]+data[i+4]+data[i+width*4]+data[i+width*4+4])*.25*exposure;
      high=Math.max(high,c);return c
    });
    const clamp=Math.min(1,9/Math.max(.001,high));
    const exponent=Math.ceil(Math.log2(Math.max(.00001,high*clamp)));
    for(let k=0;k<3;k++)rgbe[p+k]=Math.min(255,Math.round(channels[k]*clamp*255/2**exponent));
    rgbe[p+3]=128+exponent;
  }
  writeFileSync('public/drive/probe-'+key+'.hdr',Buffer.concat([Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y '+h+' +X '+w+'\n'),rgbe]));
}
