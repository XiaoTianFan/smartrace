// Build a second glTF scene just for the 68 m / 1024 texel shadow camera.
// Collapse detail seams only on this branch. Bodywork, decals, gloves and the
// steering rig in the main scene keep their original vertices and materials.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptSimplifier as meshopt} from 'meshoptimizer';
import {Matrix4,Vector3} from 'three';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
await meshopt.ready;
const car=process.argv[2],doc=await io.read('qa/'+car+'.glb');
const root=doc.getRoot(),body=root.listScenes()[0],buffer=root.listBuffers()[0];
root.setDefaultScene(body);
const shadow=doc.createScene('Shadows');
const light=doc.createMaterial('Occluder').setDoubleSided(true);
for(const pivot of root.listNodes()){
  const role=pivot.getName();
  if(!/^(Coachwork|Exterior|(front|rear)-(left|right)-wheel)$/.test(role))continue;
  const coords=[],indices=[],v=new Vector3();
  for(const node of pivot.listChildren()){
    if(!node.getMesh())continue;
    const model=new Matrix4().fromArray(node.getMatrix());
    const flip=model.determinant()<0;
    for(const prim of node.getMesh().listPrimitives()){
      if(/^(Pin|Flash|Chrome|Ceramic|Lamp|Mirror|Ruby|Window)$/.test(prim.getMaterial().getName()))continue;
      // The single-seater's dished carbon skin covers the spokes and
      // disc. The upright, hub, tyre and face already give its silhouette.
      // Keep the open spoke pattern on both closed cars.
      if(car==='aeroFormula'&&role.endsWith('-wheel')&&prim.getMaterial().getName()==='RaceSteel')continue;
      const offset=coords.length/3,attr=prim.getAttribute('POSITION').getArray();
      for(let i=0;i<attr.length;i+=3){
        v.fromArray(attr,i).applyMatrix4(model);
        coords.push(v.x,v.y,v.z);
      }
      const a=prim.getIndices().getArray();
      for(let i=0;i<a.length;i+=3)indices.push(a[i]+offset,a[i+(flip?2:1)]+offset,a[i+(flip?1:2)]+offset);
    }
  }
  if(!indices.length)throw new Error('Missing shadow geometry for '+role);
  const pos=new Float32Array(coords);
  const welded=meshopt.generatePositionRemap(pos,3);
  const [index,err]=meshopt.simplify(Uint32Array.from(indices,i=>welded[i]),pos,3,0,.007,
    ['ErrorAbsolute','Prune','Permissive']);
  const [remap,n]=meshopt.compactMesh(index);
  const verts=new Float32Array(n*3);
  for(let a=0;a<remap.length;a++)if(remap[a]<n){
    for(let j=0;j<3;j++)verts[3*remap[a]+j]=pos[3*a+j];
  }
  if(n<3||err>.0071)throw new Error('Bad shadow hull '+role);
  const tri=doc.createAccessor().setType('SCALAR').setArray(n<=65535?Uint16Array.from(index):index).setBuffer(buffer);
  const pts=doc.createAccessor().setType('VEC3').setArray(verts).setBuffer(buffer);
  const surface=doc.createPrimitive().setIndices(tri).setAttribute('POSITION',pts).setMaterial(light);
  const mesh=doc.createMesh('Shadow-'+role).addPrimitive(surface);
  shadow.addChild(doc.createNode('Shadow-'+role).setMesh(mesh).setExtras({pivot:role}));
  console.log(car,role,indices.length/3,'→',index.length/3,'triangles',Math.round(err*1e3*100)/100,'mm simplifier error');
}
await io.write('qa/'+car+'-light.glb',doc);
