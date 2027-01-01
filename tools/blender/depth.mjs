// Build a second glTF scene just for the 1024 texel shadow camera.
// Collapse detail seams only on this branch. Bodywork, decals, gloves and the
// steering rig in the main scene keep their original vertices and materials.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptSimplifier as meshopt} from 'meshoptimizer';
import {Matrix3,Matrix4,Vector3} from 'three';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
await meshopt.ready;
const car=process.argv[2],doc=await io.read('qa/'+car+'.glb');
const root=doc.getRoot(),body=root.listScenes()[0],buffer=root.listBuffers()[0];
root.setDefaultScene(body);
const shadow=doc.createScene('Shadows');
const light=doc.createMaterial('Occluder').setDoubleSided(true);
for(const pivot of root.listNodes()){
  const role=pivot.getName();
  const cockpit=/^(Hand[LR]|Sleeve[LR]|UpperArm[LR]|Steering|Interior)$/.test(role);
  const fingers=role==='HandL'||role==='HandR';
  if(!cockpit&&!/^(Coachwork|Exterior|RearFlap|HaloArch|Helmet|Seat|(front|rear)-(left|right)-wheel)$/.test(role))continue;
  // 12 m / 1024 pixels at the closest shadow setting. Permit under
  // 1/3 of a texel on the fixed cabin. Keep the stricter limits on the
  // moving wheel, arms, fingers and narrow rear flap.
  const fixed=car==='aeroFormula'?.00333:.00375;
  const tolerance=(fingers||role==='RearFlap') ? .002 : role==='Interior' ? fixed : cockpit ? .003 : .007;
  const coords=[],indices=[],deltas=[],v=new Vector3();
  for(const node of pivot.listChildren()){
    if(!node.getMesh())continue;
    const model=new Matrix4().fromArray(node.getMatrix());
    const flip=model.determinant()<0;
    for(const prim of node.getMesh().listPrimitives()){
      if(/^(Pin|Flash|Chrome|Ceramic|Sidewall|RimLip|RimMotion|Lamp|Mirror|Ruby|Window)$/.test(prim.getMaterial().getName()))continue;
      // On the fixed cabin trim this is paint on labels, dial ticks and
      // stitching. The parts that carry it already cast the shadow.
      if(role==='Interior'&&prim.getMaterial().getName()==='Shell')continue;
      // The single-seater's dished carbon skin covers the spokes and
      // disc. The upright, hub, tyre and face already give its silhouette.
      // Keep the open spoke pattern on both closed cars.
      if(car==='aeroFormula'&&role.endsWith('-wheel')&&prim.getMaterial().getName()==='RaceSteel')continue;
      const offset=coords.length/3,attr=prim.getAttribute('POSITION').getArray();
      // Opening fingers change the silhouette on the rim. Keep a displacement
      // per retained vertex and rotate it without the node translation.
      if(fingers){
        const motion=prim.listTargets()[0].getAttribute('POSITION').getArray();
        const linear=new Matrix3().setFromMatrix4(model);
        for(let i=0;i<attr.length;i+=3){
          v.fromArray(motion,i).applyMatrix3(linear);
          deltas.push(v.x,v.y,v.z);
        }
      }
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
  const weldedIndices=Uint32Array.from(indices,i=>welded[i]);
  const [index,err]=meshopt.simplify(weldedIndices,pos,3,0,tolerance,
    ['ErrorAbsolute','Prune','Permissive']);
  const [remap,n]=meshopt.compactMesh(index);
  const verts=new Float32Array(n*3);
  for(let a=0;a<remap.length;a++)if(remap[a]<n){
    for(let j=0;j<3;j++)verts[3*remap[a]+j]=pos[3*a+j];
  }
  if(n<3||err>tolerance+.0001)throw new Error('Bad shadow hull '+role);
  const tri=doc.createAccessor().setType('SCALAR').setArray(n<=65535?Uint16Array.from(index):index).setBuffer(buffer);
  const pts=doc.createAccessor().setType('VEC3').setArray(verts).setBuffer(buffer);
  const surface=doc.createPrimitive().setIndices(tri).setAttribute('POSITION',pts).setMaterial(light);
  const mesh=doc.createMesh('Shadow-'+role).addPrimitive(surface);
  if(fingers){
    const open=new Float32Array(verts.length);
    for(let a=0;a<remap.length;a++)if(remap[a]<n){
      for(let j=0;j<3;j++)open[3*remap[a]+j]=deltas[3*a+j];
    }
    const delta=doc.createAccessor().setType('VEC3').setArray(open).setBuffer(buffer);
    surface.addTarget(doc.createPrimitiveTarget().setAttribute('POSITION',delta));
    mesh.setWeights([0]).setExtras({targetNames:['Release']});
  }
  shadow.addChild(doc.createNode('Shadow-'+role).setMesh(mesh).setExtras({pivot:role}));
  console.log(car,role,indices.length/3,'→',index.length/3,'triangles',Math.round(err*1e3*100)/100,'mm simplifier error');
}
await io.write('qa/'+car+'-light.glb',doc);
