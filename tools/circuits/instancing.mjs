import {EXTMeshGPUInstancing} from '@gltf-transform/extensions';

// Keep Blender's linked objects, including yaw and non-uniform height. Limit
// each batch to a few hundred metres so even the shadow pass can cull it.
export function instanceGroves(doc) {
  const root=doc.getRoot();
  const batches=new Map();
  for(const node of root.listNodes()){
    const mesh=node.getMesh();
    if(!mesh||!/^((Fronds)|(Bark))-Palms/.test(mesh.getName()))continue;
    const [x,,z]=node.getWorldTranslation();
    const key=[mesh.getName().split('.')[0],Math.floor(x/420),Math.floor(z/420)].join('-');
    const group=batches.get(key)??[];
    group.push(node);
    batches.set(key,group);
  }
  if(!batches.size)return;
  const ext=doc.createExtension(EXTMeshGPUInstancing).setRequired(true);
  const buffer=root.listBuffers()[0];
  for(const [key,nodes] of batches) {
    const mesh=nodes[0].getMesh();
    if(nodes.some(n=>n.getMesh()!==mesh))throw new Error('Mismatched linked meshes in '+key);
    const instances=ext.createInstancedMesh();
    function attribute(name,type,getter){
      const data=Float32Array.from(nodes.flatMap(n=>n[getter]()));
      const values=doc.createAccessor().setType(type).setArray(data).setBuffer(buffer);
      instances.setAttribute(name,values);
    }
    attribute('TRANSLATION','VEC3','getWorldTranslation');
    attribute('ROTATION','VEC4','getWorldRotation');
    attribute('SCALE','VEC3','getWorldScale');
    const batch=doc.createNode(key).setMesh(mesh).setExtension('EXT_mesh_gpu_instancing',instances);
    root.listScenes()[0].addChild(batch);
    for(const n of nodes)n.dispose();
  }
  console.log('Linked trees:',batches.size,'batches');
}
