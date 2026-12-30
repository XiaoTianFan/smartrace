/** Refit the BVHs of deforming hands after applying the live glTF poses.
 * This is deliberately offline. It compares actual triangles in the final
 * web meshes without keeping a collision world in the replay.
 * Run npm ci --prefix tools and npm run audit:interior.
 */
import * as T from 'three';
import {MeshBVH} from 'three-mesh-bvh';
import {vehicleProfiles} from '../../src/model/index.ts';
import {loadVehicle} from '../../src/three/vehicleAsset.ts';
import {readFileSync} from 'node:fs';

// Work with the compressed GLBs. Use a private vertex buffer for every
// deforming glove so the release morph on one hand cannot affect the other.
class Part {
  readonly bounds=new T.Box3();
  readonly geometry=new T.BufferGeometry();
  readonly points:T.BufferAttribute;
  readonly tree:MeshBVH;
  readonly role:string;
  readonly side:number;
  previous=NaN;
  readonly p=new T.Vector3();
  readonly mesh:T.Mesh;
  constructor(mesh:T.Mesh) {
    this.mesh=mesh;
    const parent=mesh.parent!.name;
    this.role=parent==='LCD'?mesh.parent!.parent!.name:parent;
    this.side=/^(Hand|Sleeve|UpperArm)[LR]$/.test(this.role)?(this.role.endsWith('L')?-1:1):0;
    this.points=new T.BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count*3),3);
    this.geometry.setAttribute('position',this.points);
    this.geometry.setIndex(mesh.geometry.index!.clone());
    this.update();
    this.tree=new MeshBVH(this.geometry);
  }
  update(){
    const release=this.mesh.morphTargetInfluences?.[0]??0;
    if(this.previous!==release){
      for(let i=0;i<this.points.count;i++){
        const p=this.mesh.getVertexPosition(i,this.p);
        this.points.setXYZ(i,p.x,p.y,p.z);
      }
      this.geometry.computeBoundingBox();
      this.tree?.refit();
      this.previous=release;
    }
    this.bounds.copy(this.geometry.boundingBox!).applyMatrix4(this.mesh.matrixWorld);
  }
}
type Crash={box:T.Box3,degrees:Set<number>,hits:number};
const transform=new T.Matrix4(),segment=new T.Line3();
function check(a:Part,b:Part,angle:number,result:Map<string,Crash>){
  if(!a.bounds.intersectsBox(b.bounds))return;
  const toWorld=a.mesh.matrixWorld;
  transform.copy(toWorld).invert().multiply(b.mesh.matrixWorld);
  a.tree.bvhcast(b.tree,transform,{intersectsTriangles:(f,g)=>{
    if(f.intersectsTriangle(g,segment,true)){
      const name=b.role.replace(/[LR]$/,'')+' / '+a.mesh.name;
      let crash=result.get(name);
      if(!crash){
        crash={box:new T.Box3(),degrees:new Set(),hits:0};
        result.set(name,crash);
      }
      crash.degrees.add(angle);
      segment.applyMatrix4(toWorld);
      crash.box.expandByPoint(segment.start).expandByPoint(segment.end);
      crash.hits++;
    }
    return false;
  }});
}

const ids=process.argv.slice(2);
for(const id of ids)if(!vehicleProfiles.some(v=>v.id===id))throw new Error('Unknown car '+id);
const report=[];
for(const v of vehicleProfiles){
  if(ids.length&&!ids.includes(v.id))continue;
  const car=await loadVehicle(v,Uint8Array.from(readFileSync('public/drive/models/'+v.id+'.glb')).buffer);
  car.setPose(0,0,0,true);
  car.group.updateMatrixWorld(true);
  const moving:Part[]=[],fixed:Part[]=[];
  car.group.traverseVisible(obj=>{
    const o=obj as T.Mesh;
    if(!o.isMesh||o.layers.isEnabled(1)||!o.parent||(o as T.InstancedMesh).isInstancedMesh)return;
    const parent=o.parent.name;
    if(/^(Hand[LR]|Sleeve[LR]|Steering|UpperArm[LR])$/.test(parent)||
        (parent==='LCD'&&o.parent.parent?.name==='Steering'))moving.push(new Part(o));
    else if(/^(Coachwork|Interior|DashLeds|LapSuit|HaloPost|HaloArch|LCD)$/.test(parent))fixed.push(new Part(o));
  });
  const result=new Map<string,Crash>();
  if(!moving.length||!fixed.length||![1,-1,0].every(n=>moving.some(m=>m.side===n)))
    throw new Error('Missing geometry on '+v.id);
  let poses=0;
  for(const transfer of [true,false])for(let angle=-450;angle<=450;angle++){
    // Both possible grips in the range where lap context decides which
    // pose is used. Elsewhere regripFor always permits the transfer.
    const phase=Math.abs(angle)%180;
    if(!transfer&&(phase<=61||phase>=144))continue;
    poses++;
    car.setPose(0,angle*Math.PI/180,0,true,transfer);
    car.group.updateMatrixWorld(true);
    for(const part of moving)part.update();
    for(const part of moving){
      for(const surface of fixed)check(surface,part,angle,result);
      // Test left against right and sleeves against the wheel. The
      // palms intentionally wrap around the rim and push buttons.
      for(const other of moving){
        if((part.side===1&&other.side===-1)||
           (/^(Sleeve|UpperArm)/.test(part.role)&&other.role==='Steering'))
          check(other,part,angle,result);
      }
    }
  }
  const collisions=Array.from(result,([pair,{box,degrees,hits}])=>({
    pair,hits,steeringAngles:degrees.size,from:Math.min(...degrees),to:Math.max(...degrees),
    boundsMm:box.min.toArray().concat(box.max.toArray()).map(x=>Math.round(1000*x)),
  }));
  const record={id:v.id,poses,movingParts:moving.length,fixedParts:fixed.length,collisions};
  console.log(JSON.stringify(record));
  report.push(record);
  for(const part of [...moving,...fixed])part.geometry.dispose();
  car.dispose();
}
if(report.some(r=>r.collisions.length>0))process.exitCode=1;
