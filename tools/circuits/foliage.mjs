/** Pack the eight Cycles bearings in each canopy study.
 * Run after canopy.py. Atlas row 0 is at the top of the WebP.
 * Keep transparent gutters around individual views for mip filtering.
 */
import sharp from 'sharp';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';

const folder=process.env.TREE_TARGET||'qa/trees';
const output=process.env.CANOPY_OUTPUT||'public/drive/canopy';
await mkdir(output,{recursive:true});
for(const key of process.argv.slice(2)){
  const forest=key==='pine_tree_01'||key==='fir_tree_01';
  const columns=forest?8:4,rows=forest?3:2;
  const width=forest?192:384,height=384;
  const entries=[];
  for(let i=0;i<columns*rows;i++){
    const part=key+'-'+Math.floor(i/8)+'-'+i%8+'.png';
    const image=sharp(join(folder,part));
    const info=await image.metadata();
    if(info.width!==2*width||info.height!==2*height||!info.hasAlpha)throw new Error('Unexpected capture '+part);
    const {data,info:raw}=await image.resize(width,height).raw().toBuffer({resolveWithObject:true});
    let solid=0,clipped=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const offset=(y*width+x)*4;
      if(data[offset+3]>64){
        solid++;
        if(x===0||x===width-1||y===0||y===height-1)clipped++;
      }
    }
    if(clipped||solid<width*height*.012)throw new Error(part+' pixels '+solid+' clipped '+clipped);
    entries.push({input:data,raw,left:width*(i%columns),top:height*Math.floor(i/columns)});
  }
  const sheet=sharp({create:{width:width*columns,height:height*rows,channels:4,background:'#00000000'}});
  const ready=await sheet.composite(entries).webp({quality:83,alphaQuality:77,effort:6}).toFile(join(output,key+'.webp'));
  console.log(key,ready.width,ready.height,ready.size);
}
