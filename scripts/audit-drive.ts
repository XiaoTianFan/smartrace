/** CPU-side asset audit. Counts complete static meshes before camera culling.
 * Run with node --import tsx scripts/audit-drive.ts after offline asset changes.
 */
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';
import {loadCircuit} from '../src/three/venues';
import {disposeGroup} from '../src/three/assets';

function asset(name:string) {
  const f=readFileSync('public/drive/'+name+'.glb');
  return f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength) as ArrayBuffer;
}
function audit(group:T.Group) {
  let meshes=0, triangles=0, tiles=0;
  group.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const g=o.geometry as T.BufferGeometry, p=g.attributes.position;
    const idx=g.getIndex()?.array;
    for (const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite),o.name);
    g.computeBoundingBox();
    const box=g.boundingBox!;
    // Giant but finite polygons can occlude an entire lap. Validate the
    // source mesh as well as all transforms delivered by the glTF extension.
    const limit=o.name==='Relief'?18000:8000;
    assert.ok(box.min.length()<limit&&box.max.length()<limit,'oversized '+o.name);
    if(o instanceof T.InstancedMesh && /^(Bark|Fronds)-/.test(o.name)){
      const matrix=new T.Matrix4(),position=new T.Vector3();
      assert.ok(box.min.length()<18&&box.max.length()<18,'oversized tree '+o.name);
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,matrix);
        const scale=matrix.getMaxScaleOnAxis();
        assert.ok(scale>.5&&scale<1.6&&position.setFromMatrixPosition(matrix).length()<7000,'bad placement '+o.name);
      }
    }
    meshes++;
    triangles+=(idx?.length??p.count)/3*(o instanceof T.InstancedMesh?o.count:1);
    const ranges:number[]|undefined=o.userData.ranges;
    if(!ranges)return;
    assert.ok(idx&&ranges.length%8===0);
    let start=0;
    const point=new T.Vector3();
    for(let j=0;j<ranges.length;j+=8) {
      assert.equal(ranges[j],start);
      const box=new T.Box3(new T.Vector3().fromArray(ranges,j+2),new T.Vector3().fromArray(ranges,j+5));
      for(let k=start;k<start+ranges[j+1];k++) {
        point.fromBufferAttribute(p,idx[k]);
        if(!box.containsPoint(point))throw new Error('Tile bounds exclude '+o.name+' '+k);
      }
      start+=ranges[j+1];tiles++;
    }
    assert.equal(start,idx.length);
  });
  return {meshes,triangles,tiles};
}
for(const v of vehicleProfiles) {
  const f=asset('models/'+v.id),car=await loadVehicle(v,f);
  const result=audit(car.group);
  assert.ok(result.triangles>120000);
  console.log(JSON.stringify({model:v.id,bytes:f.byteLength,...result}));
  car.dispose();
}
for(const t of tracks) {
  const f=asset('circuits/'+t.id),scene=await loadCircuit(t,()=>{},f);
  const result=audit(scene);
  assert.ok(result.tiles>0,'missing ranges '+t.id);
  console.log(JSON.stringify({layout:t.id,bytes:f.byteLength,...result}));
  disposeGroup(scene);
}
