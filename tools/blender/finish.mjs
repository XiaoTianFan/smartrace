import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

// Unpack the ambientCG 1K JPG archives into a common directory. Only the
// linear masks go to the renderer. No photo colour is used as a paint tint.
const dir=process.argv[2];
if(!dir)throw new Error('Usage: node tools/blender/finish.mjs <unpacked source directory>');
const size=512;
async function channel(id,digest){
  const jpg=await readFile(join(dir,id+'_1K-JPG_Color.jpg'));
  if(createHash('sha256').update(jpg).digest('hex')!==digest)throw new Error('Unrecognized '+id);
  return sharp(jpg).greyscale().resize(size,size).raw().toBuffer();
}
const hair=await channel('Scratches005','fddafa55d0a7a46b8061b6dd7ec28e57263b20924e6c6b9fe49c394a3df8c92a');
const streak=await channel('SurfaceImperfections003','ecc539355a36d35de9f4662160b8c46a0920fc30858dbd583a7f667dfb7625cd');
const dust=await channel('SurfaceImperfections015','f515b7e050415edb59e51bd1c0331b8dd8acfbf1a2b321d64aa466fa8cc087a3');
const spots=await channel('SurfaceImperfections017','ca6fb6cffbf7a82465125532b725cbac60ec560121b571ba2e0bdb9d42c8716d');
const raw=Buffer.alloc(3*size*size);
const pack=value=>Math.max(0,Math.min(255,Math.round(value)));
for(let i=0;i<size*size;i++){
  // Put the finest structure in green to preserve definition in WebP.
  raw[3*i]=pack((streak[i]-13)*3.2);
  raw[3*i+1]=pack(1.5*hair[i]+2.65*Math.max(0,spots[i]-27));
  raw[3*i+2]=pack(1.85*(dust[i]-31));
}
const output='public/drive/finish.webp';
const result=await sharp(raw,{raw:{width:size,height:size,channels:3}}).webp({quality:84,smartSubsample:true,effort:6}).toFile(output);
console.log(output,result.size);
