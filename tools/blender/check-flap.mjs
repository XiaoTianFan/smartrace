/** Offline checks on the actual compressed web geometry in metres.
 * Run from the repository root after build.sh aeroFormula:
 * node tools/blender/check-flap.mjs
 * In glTF space X is lateral, Y is up, Z is aft.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BufferGeometry, Float32BufferAttribute, Matrix4, Raycaster, Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {MeshBVH} from 'three-mesh-bvh';

const data=readFileSync('public/drive/models/aeroFormula.glb');
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(Uint8Array.from(data).buffer,'');
const frame=gltf.scene.getObjectByName('Frame');
const flap=frame.getObjectByName('RearFlap');
const shadow=gltf.scenes.find(s=>s.name==='Shadows');
const hull=shadow.children.find(o=>o.userData.pivot==='RearFlap');
assert.equal(flap.parent,frame);
assert.deepEqual(flap.userData.axis,[1,0,0]);
assert.equal(flap.quaternion.w,1);
assert.ok(flap.position.distanceTo(new Vector3(0,.924,2.342))<.0001);
assert.deepEqual(flap.scale.toArray(),[1,1,1]);
const {travelRad}=flap.userData;
assert.ok(travelRad>0&&travelRad<Math.PI/2);
assert.ok(hull.isMesh&&hull.geometry.index.count<1000);
for(const m of flap.children){
  assert.ok(m.isMesh&&!m.userData.outsideBands&&!m.userData.viewBands);
  assert.equal(m.material,frame.getObjectByName('Coachwork-'+m.material.name).material);
}
const fixedHull=shadow.children.find(o=>o.userData.pivot==='Coachwork');
shadow.updateMatrixWorld(true);
flap.add(hull);
frame.updateMatrixWorld(true);

// Read positions *after* meshopt dequantisation and node transforms.
// Keep the entire sweep of the flap and the surrounding fixed trim.
const world=node=>{
  const {position}=node.geometry.attributes,idx=node.geometry.index.array;
  const pts=Array.from({length:position.count},(_,i)=>
    new Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld));
  const tris=[];
  for(let i=0;i<idx.length;i+=3){
    const a=pts[idx[i]],b=pts[idx[i+1]],c=pts[idx[i+2]];
    if(Math.max(a.z,b.z,c.z)<1.88||Math.max(a.y,b.y,c.y)<.62)continue;
    tris.push([a,b,c]);
  }
  return tris;
};
const marked=name=>world(frame.getObjectByName(name));
const fixedBody=frame.getObjectByName('Coachwork');
const fixed=fixedBody.children.filter(o=>o.isMesh).flatMap(world);
const moving=flap.children.filter(n=>n!==hull).flatMap(world);
const letters=marked('RearFlap-Pin');
const edge=marked('RearFlap-Flash');
assert.ok(letters.length&&edge.length);
for(const t of moving)for(const p of t)assert.ok(Math.abs(p.x)<=.490);

// Follow connected triangles across split normals and UV seams. Physical
// separators and the actuator count towards clearance, never profile size.
function skin(tris){
  const roots=new Map();
  function root(p){
    const key=p.toArray().join(',');
    let id=key;
    while(roots.has(id))id=roots.get(id);
    if(id!==key)roots.set(key,id);
    return id;
  }
  for(const [p,q,r] of tris){
    const i=root(p);
    for(const v of [q,r]){
      const j=root(v);if(j!==i)roots.set(j,i);
    }
  }
  const parts=new Map();
  for(const tri of tris){
    const key=root(tri[0]);
    if(!parts.has(key))parts.set(key,[]);
    parts.get(key).push(tri);
  }
  const result=[...parts.values()].sort((a,b)=>b.length-a.length)[0];
  assert.ok(result.length>1800);
  return result;
}
const main=skin(marked('Coachwork-Carbon'));
const blade=skin(marked('RearFlap-Lacquer'));

function geometry(tris){
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(tris.flatMap(t=>t.flatMap(p=>p.toArray())),3));
  g.boundsTree=new MeshBVH(g);
  return g;
}
const fixedMesh=geometry(fixed),movingMesh=geometry(moving);
const mainMesh=geometry(main),skinMesh=geometry(blade),printMesh=geometry(letters);
const id=new Matrix4();
// The two fixed returns meet the ends of the moving skin. They also
// need a clean slot out to the endplates, even though they do not rotate.
const tips=marked('Coachwork-Lacquer').filter(t=>t.every(p=>Math.abs(p.x)>.482&&p.z>2.13&&p.y>.76));
const tipGap=mainMesh.boundsTree.closestPointToGeometry(geometry(tips),id).distance;
assert.ok(tipGap>=.010&&tipGap<=.013,'Static tip gap '+tipGap);
const inkGap=skinMesh.boundsTree.closestPointToGeometry(printMesh,id).distance;
assert.ok(inkGap>.0002,'Wordmark cuts through the flap, clearance '+inkGap);
let maxLift=0;
for(const tri of letters)for(const p of tri){
  const d=skinMesh.boundsTree.closestPointToPoint(p).distance;
  maxLift=Math.max(maxLift,d);
}
assert.ok(maxLift<.002,'Detached lettering '+maxLift);

// Intersect the two aerodynamic profiles with planes of constant X.
// For disjoint planar segments the closest pair includes an endpoint.
function section(tris,x){
  const lines=[];
  for(const tri of tris){
    const pair=[];
    for(let i=0;i<3;i++){
      const a=tri[i],b=tri[(i+1)%3];
      if((a.x<=x)===(b.x<=x))continue;
      pair.push(a.clone().lerp(b,(x-a.x)/(b.x-a.x)));
    }
    if(pair.length)lines.push(pair);
  }
  assert.ok(lines.length>12);
  return lines;
}
const delta=new Vector3(),p=new Vector3();
function dist2(point,a,b){
  delta.subVectors(b,a);
  const s=delta.lengthSq();
  const t=s?Math.max(0,Math.min(1,p.subVectors(point,a).dot(delta)/s)):0;
  return p.copy(a).addScaledVector(delta,t).distanceToSquared(point);
}
// 2023–25 Formula 1 Technical Regulations, 3.10.1 and 3.10.10. Use their
// common closed window, 10–13 mm. Check across Y=-480 to +480 mm in
// FIA coordinates and leave room for the 85 mm (-0.05) spherical gauge.
const sections=Array.from({length:97},(_,i)=>{
  const x=(i-48)*.01;
  return [section(main,x),section(blade,x)];
});
const mm=v=>Math.round(v*1e5)/100;
const stats={};
const zero=flap.matrixWorld.clone().invert(),turn=new Matrix4();
const steps=96;
const nose=blade.flat().reduce((p,q)=>p.z<q.z?p:q);
const endpoints=[];
let clearance=Infinity,lowest=Infinity,previous;
for(let i=0;i<=steps;i++){
  flap.rotation.x=travelRad*i/steps;
  flap.updateMatrixWorld(true);
  turn.multiplyMatrices(flap.matrixWorld,zero);
  const near=fixedMesh.boundsTree.closestPointToGeometry(movingMesh,turn,{},null,0,clearance);
  if(near&&near.distance<clearance){clearance=near.distance;lowest=i}
  if(i%(steps/8)===0){
    const gaps=sections.map(([fore,aft])=>{
      let d=Infinity;
      for(const [a,b] of aft){
        const c=a.clone().applyMatrix4(turn),e=b.clone().applyMatrix4(turn);
        for(const [f,g] of fore)d=Math.min(d,dist2(c,f,g),dist2(e,f,g),dist2(f,c,e),dist2(g,c,e));
      }
      return Math.sqrt(d);
    });
    const min=Math.min(...gaps),max=Math.max(...gaps);
    stats[i/steps]=[mm(min),mm(max)];
    if(previous)assert.ok(gaps.every((d,j)=>d>previous[j]),'Gap closed while opening');
    previous=gaps;
    assert.ok(min>=.010&&max<=(i ? .08495 : .013),'Slot gap outside limits '+JSON.stringify(stats));
  }
  // The same rearward sightline must close and open through both the
  // actual wing and the low-resolution shadow / distant ghost surface.
  if(i!==0&&i!==steps)continue;
  const gap=mainMesh.boundsTree.closestPointToGeometry(skinMesh,turn).distance;
  endpoints.push(mm(gap));
  assert.ok(gap>=(i ? .078 : .010)&&gap<=(i ? .08495 : .013));
  for(const x of [-.37,-.19,.19,.37]){
    const ray=new Raycaster(new Vector3(x,.846,2.55),new Vector3(0,0,-1),0,.56);
    assert.equal(ray.intersectObject(fixedBody,true).length,0);
    assert.equal(ray.intersectObject(fixedHull,false).length,0);
    for(const o of [hull,frame.getObjectByName('RearFlap-Lacquer')]){
      assert.equal(ray.intersectObject(o,false).length>0,i===0,o.name+' at '+x);
    }
  }
}
// No point can travel further than radius * angle between a sample
// and its nearest neighbour. Thus a positive remainder bounds the
// continuous sweep, rather than just the two endpoints.
const travel=nose.clone().applyMatrix4(turn).sub(nose);
assert.ok(travel.y>.085&&travel.y<.092&&travel.z<0&&Math.abs(travel.x)<.0001);
let radius=0;
for(const t of moving)for(const v of t)
  radius=Math.max(radius,Math.hypot(v.y-flap.position.y,v.z-flap.position.z));
const lowerBound=clearance-radius*travelRad/(2*steps);
console.log({travelRad,leadingEdgeMm:travel.toArray().map(mm),slotGapMm:stats,
  min3dMm:endpoints,tipGapMm:mm(tipGap),clearanceMm:mm(clearance),closestAt:lowest/steps,
  continuousLowerBoundMm:mm(lowerBound),inkMm:[mm(inkGap),mm(maxLift)],
  movingTriangles:moving.length,hullTriangles:hull.geometry.index.count/3});
assert.ok(lowerBound>0,'Swing may strike fixed bodywork');
