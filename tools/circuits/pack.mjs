import {instanceGroves} from './instancing.mjs';
import {spatialIndex} from './tiles.mjs';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {weld,quantize,reorder,dedup} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import fs from 'node:fs';

await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
for(const id of process.argv.slice(2)){
  const doc=await io.read('qa/'+id+'.glb');
  // A layout spans kilometres. Per-mesh 14/16 bit position quantization cracks
  // the shared edges. Snap all meshes to the SAME millimetre lattice, keep float
  // positions, and let meshopt compress the deltas after vertex reuse.
  for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives()){
    for(const name of ['POSITION','TEXCOORD_0','TEXCOORD_1']){
      const array=p.getAttribute(name)?.getArray();
      if(array)for(let j=0;j<array.length;j++)array[j]=Math.round(array[j]*1024)/1024;
    }
    if(!p.getAttribute('COLOR_0'))throw new Error('Blender color missing on '+mesh.getName());
  }
  await doc.transform(dedup(),quantize({pattern:/^(NORMAL|COLOR_0)$/,quantizeNormal:8,quantizeColor:8}),
    weld(),reorder({encoder:MeshoptEncoder,target:'size'}));
  instanceGroves(doc);
  for (const mesh of doc.getRoot().listMeshes()) {
    if(mesh.getName()==='Relief'){
      for(const p of mesh.listPrimitives()){
        const n=p.getAttribute('NORMAL');
        p.setAttribute('NORMAL',null);
        if(n&&n.listParents().length===1)n.dispose();
      }
    }else spatialIndex(mesh);
  }
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const output='public/drive/circuits/'+id+'.glb';
  await io.write(output,doc);
  console.log(id,Math.round(fs.statSync(output).size/1024)+' KiB');
}
