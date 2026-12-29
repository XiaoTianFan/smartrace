import {instanceGroves} from './instancing.mjs';
import {spatialIndex} from './tiles.mjs';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {weld,quantize,reorder,dedup} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import fs from 'node:fs';

await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
// Planar repeats are recoverable from position. Retain authored UVs for
// everything else, including steep banks and the racing line on the road.
const planar={Drive:5.81,Ground:21,Pasture:6,Runoff:4,Stones:4.6,Paint:3.1};
function compactSurface(mesh){
  const key=mesh.getName(),metres=planar[key];
  if(!metres)return;
  const [p]=mesh.listPrimitives();
  if(mesh.listPrimitives().length!==1)throw new Error('Expected one surface per projected plane');
  const positions=p.getAttribute('POSITION').getArray(),uv=p.getAttribute('TEXCOORD_0');
  const detail=p.getAttribute('TEXCOORD_1');
  if(!uv || (['Drive','Paint'].includes(key)&&!detail))throw new Error('Missing texture set on '+key);
  // Check the source transform, including exported V inversion. Runoff and
  // panel scales share the second set on Paint.
  const chart=uv.getArray(),profile=detail?.getArray();
  for(let i=0;i<positions.length/3;i++){
    const z=key==='Paint'&&profile[i*2]<1
      ? Math.round((1-profile[i*2+1]/65535)*100)/10 : metres;
    const du=Math.abs(positions[i*3]/z-chart[i*2]);
    const dv=Math.abs(1+positions[i*3+2]/z-chart[i*2+1]);
    if(!z||du>.0011||dv>.0011)throw new Error('Unexpected planar UV on '+key+' at '+i+': '+[du,dv,z]);
  }
  p.setAttribute('TEXCOORD_0',detail||null);
  p.setAttribute('TEXCOORD_1',null);
  if(uv.listParents().length===1)uv.dispose();
  mesh.setExtras({...mesh.getExtras(),surfaceMetres:metres});
}
for(const id of process.argv.slice(2)){
  const doc=await io.read('qa/'+id+'.glb');
  // A layout spans kilometres. Per-mesh 14/16 bit position quantization cracks
  // the shared edges. Snap all meshes to the SAME millimetre lattice, keep float
  // positions, and let meshopt compress the deltas after vertex reuse.
  for(const mesh of doc.getRoot().listMeshes())for(const p of mesh.listPrimitives()){
    for(const name of ['POSITION','TEXCOORD_0','TEXCOORD_1']){
      const attribute=p.getAttribute(name);
      const array=attribute?.getArray();
      if(array&&name==='TEXCOORD_1'&&mesh.getName()==='Paint'){
        // Preserve the ramp coordinates to within a millimetre over the
        // local 28.8 m UV block. Keep the 16-bit data on the GPU as well.
        if(array.some(a=>a<0||a>1))throw new Error('Kerb profile outside UV block');
        attribute.setArray(Uint16Array.from(array,a=>Math.round(a*65535))).setNormalized(true);
        continue;
      }
      if(array)for(let j=0;j<array.length;j++)array[j]=Math.round(array[j]*1024)/1024;
    }
    if(mesh.getName()==='Paint'){
      // The break in the surface at each cast edge is intentional. Derive
      // its face normal from screen derivatives instead of sending it.
      const normal=p.getAttribute('NORMAL');
      p.setAttribute('NORMAL',null);
      if(normal&&normal.listParents().length===1)normal.dispose();
    }
    if(!p.getAttribute('COLOR_0'))throw new Error('Blender color missing on '+mesh.getName());
  }
  await doc.transform(dedup(),quantize({pattern:/^(NORMAL|COLOR_0)$/,quantizeNormal:8,quantizeColor:8}),
    weld(),reorder({encoder:MeshoptEncoder,target:'size'}));
  instanceGroves(doc);
  for (const mesh of doc.getRoot().listMeshes()) {
    compactSurface(mesh);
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
