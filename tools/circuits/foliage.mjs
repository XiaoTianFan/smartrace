/** Pack the eight Cycles bearings in each canopy study.
 * Run after canopy.py. Atlas row 0 is at the top of the WebP.
 * Keep transparent gutters around individual views for mip filtering.
 */
import sharp from 'sharp';
import {join} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';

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
    // Resize reports that it used premultiplication internally. Its raw
    // output is straight RGBA. Passing that flag back into composite would
    // divide the needles by alpha a second time and brighten every edge.
    entries.push({input:data,raw:{width,height,channels:4,premultiplied:false},
      left:width*(i%columns),top:height*Math.floor(i/columns)});
  }
  const sheet=sharp({create:{width:width*columns,height:height*rows,channels:4,background:'#00000000'}});
  const packed=await sheet.composite(entries).webp({quality:83,alphaQuality:77,effort:6})
    .toBuffer({resolveWithObject:true});
  const decoded=await sharp(packed.data).ensureAlpha().raw().toBuffer();
  let error=0,total=0;
  for(const {input,left,top} of entries){
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const i=4*(x+y*width),a=input[i+3];
      if(a<72||a>184)continue;
      const j=4*(left+x+(top+y)*packed.info.width);
      for(let c=0;c<3;c++)error+=Math.abs(input[i+c]-decoded[j+c]);
      total+=3;
    }
  }
  if(!total||error/total>18)throw new Error(key+' partial-coverage colour drift '+error/total);
  const ready=packed.info;
  await writeFile(join(output,key+'.webp'),packed.data);
  console.log(key,'mean channel error at the leaf edges',(error/total).toFixed(2));
  console.log(key,ready.width,ready.height,ready.size);
}
