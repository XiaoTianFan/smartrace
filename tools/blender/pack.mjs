/** Vehicle-only transfer format, after baking and building the shadow hull.
 * Keep the 14-bit position grid and 10-bit normals. The sealed .blend files
 * retain original per-corner coordinates and vertex colours.
 */
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import {statSync} from 'node:fs';
import {bakeVisibility} from './visibility.mjs';

await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.encoder':MeshoptEncoder});
const output=process.env.PACK_TARGET||'public/drive/models';
// Sorting a triangle into a different camera range can strand its
// vertices far from one another in the compressed stream. Restore
// first-use order *without* moving any triangle between ranges. Never
// rewrite shared, animated or instanced attributes in place.
function firstUse(root){
  for(const node of root.listNodes()){
    const tags=node.getExtras();
    if(!tags.viewBands&&!tags.outsideBands)continue;
    const primitive=node.getMesh().listPrimitives()[0];
    const index=primitive.getIndices(),attributes=primitive.listAttributes();
    if(primitive.listTargets().length||[index,...attributes].some(a=>
      a.listParents().some(owner=>owner!==root&&owner!==primitive)))continue;
    const n=primitive.getAttribute('POSITION').getCount();
    if(attributes.some(a=>a.getCount()!==n))throw new Error('Attribute length mismatch');
    const remap=new Int32Array(n).fill(-1);
    const idx=index.getArray();
    let next=0;
    for(let i=0;i<idx.length;i++){
      const id=idx[i];
      if(remap[id]<0)remap[id]=next++;
      idx[i]=remap[id];
    }
    for(let i=0;i<n;i++)if(remap[i]<0)remap[i]=next++;
    for(const attr of new Set(attributes)){
      const src=attr.getArray(),dst=new src.constructor(src.length),stride=attr.getElementSize();
      for(let i=0;i<n;i++)for(let j=0;j<stride;j++)dst[remap[i]*stride+j]=src[i*stride+j];
      attr.setArray(dst);
    }
  }
}
for (const id of process.argv.slice(2)){
  const input='qa/'+id+'-light.glb',file=output+'/'+id+'.glb';
  const doc=await io.read(input),root=doc.getRoot();
  const frame=root.listNodes().find(n=>n.getName()==='Frame');
  if(!frame)throw new Error('Vehicle frame missing');
  // Repeating twill uses signed coordinates in metres. Place them in
  // normalized 16-bit space so meshopt can compress the smooth gradients.
  // The offset maps to an integer number of tiles in the shader.
  const scale=512;
  frame.setExtras({...frame.getExtras(),fabricRepeat:65535/scale});
  const packed=new Set();
  let maxError=0,lightEntries=0,uvEntries=0;
  for (const m of root.listMeshes())for (const p of m.listPrimitives()){
    const uv=p.getAttribute('TEXCOORD_0');
    // Tyre and spoke fields have their own [0,1] angular coordinates.
    if(uv&&!['Tyre','RimMotion'].includes(p.getMaterial()?.getName())&&!packed.has(uv)){
      const raw=uv.getArray();
      if(!(raw instanceof Float32Array))throw new Error('Expected float UV on '+m.getName());
      const values=new Uint16Array(raw.length);
      for(let i=0;i<values.length;i++){
        const v=Math.round(raw[i]*scale)+32768;
        if(!Number.isFinite(v)||v<0||v>65535)throw new Error('Out-of-range UV on '+m.getName()+' '+raw[i]);
        values[i]=v;
        maxError=Math.max(maxError,Math.abs((v-32768)/scale-raw[i]));
      }
      uv.setArray(values).setNormalized(true);
      packed.add(uv);uvEntries+=raw.length/2;
    }
    const color=p.getAttribute('COLOR_0');
    if(!color)continue;
    // Baked visibility is achromatic. Check each incoming value before
    // representing it once. Arbitrary artist-painted colours must survive.
    const rgba=[],light=new Uint8Array(color.getCount());
    let gray=true;
    for(let i=0;i<light.length;i++){
      color.getElement(i,rgba);
      if(rgba[0]!==rgba[1]||rgba[0]!==rgba[2]||(rgba.length===4&&rgba[3]!==1)){gray=false;break}
      light[i]=Math.round(rgba[0]*255);
    }
    if(!gray)continue;
    const a=doc.createAccessor().setType('SCALAR').setNormalized(true)
      .setArray(light).setBuffer(color.getBuffer());
    p.setAttribute('_AMBIENT',a).setAttribute('COLOR_0',null);
    lightEntries+=light.length;
  }
  await doc.transform(meshopt({encoder:MeshoptEncoder,level:'medium',
    quantizeTexcoord:16,quantizeGeneric:8,quantizePosition:14,quantizeNormal:10}));
  if(!process.env.DRAFT){
    bakeVisibility(root,frame);
    firstUse(root);
  }
  await io.write(file,doc);
  console.log(id,JSON.stringify({bytes:statSync(file).size,lightEntries,uvEntries,maxTexelError:maxError*128}));
}
