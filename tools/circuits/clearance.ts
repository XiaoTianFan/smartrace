/** Inspect shipped WebGL assets on a one-metre grid. No browser, no re-export.
 * `indirect` preserves each input triangle range for diagnostics. */
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {MeshBVH} from 'three-mesh-bvh';
import * as T from 'three';
import {loadModel} from '../../src/three/assets.ts';
import {tracks} from '../../src/data/index.ts';
import {gunzipSync} from 'node:zlib';
import {buildTrackGeometry,sampleLapAtProgress,vehicleProfiles} from '../../src/model/index.ts';
import {CHASE_MOUNT} from '../../src/three/camera.ts';
import {poseAtFrame} from '../../src/three/driveMath.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {replayPath,unpackReplay} from '../../src/lib/replayFile.ts';
import {surfaceHeight} from '../../src/model/crossfall.ts';

const checkChase=process.argv.includes('--chase');
const subset=process.argv.slice(2).filter(k=>k!=='--chase');
if(subset.some(id=>!tracks.some(t=>t.id===id)))throw new Error('Unknown circuit');
const chase=[];
const results=[];
let failed=0;
for(const track of tracks){
  if(subset.length&&!subset.includes(track.id))continue;
  const src='public/drive/circuits/'+track.id+'.glb';
  if(!existsSync(src)){console.error('Missing',src);failed++;continue}
  const file=readFileSync(src);
  const venue=await loadModel(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
  const {samples}=buildTrackGeometry(track,'forward');
  let drive:T.BufferGeometry;
  const pieces:{name:string,geometry:T.BufferGeometry}[]=[];
  let vertices=0,indices=0;
  venue.updateMatrixWorld(true);
  venue.traverse((o:any)=>{
    if(!o.isMesh)return;
    const g=o.geometry;
    if(!g.attributes.position.array.every(Number.isFinite))throw new Error('NaN in '+track.id+'/'+o.name);
    if(o.name==='Drive'){drive=g;return}
    // Test the same placements that GLTFLoader submits to WebGL. A shared
    // local mesh at the origin says nothing about trackside clearance.
    const count=o.isInstancedMesh?o.count:1;
    const matrix=new T.Matrix4();
    for(let i=0;i<count;i++){
      if(o.isInstancedMesh)o.getMatrixAt(i,matrix);
      else matrix.identity();
      matrix.premultiply(o.matrixWorld);
      const transformed=o.isInstancedMesh?g.clone().applyMatrix4(matrix):g;
      pieces.push({geometry:transformed,name:o.name});
      vertices+=g.attributes.position.count;indices+=g.index.count;
    }
  });
  const roadway=new MeshBVH(drive!,{indirect:true});
  const geometry=new T.BufferGeometry(),positions=new Float32Array(vertices*3),triangles=new Uint32Array(indices);
  const ids=new Uint16Array(indices/3);
  let a=0,b=0;
  for(const [id,{geometry:g}] of pieces.entries()){
    const p=g.attributes.position;positions.set(p.array,a*3);
    const idx=g.index!.array;
    for(let j=0;j<idx.length;j++)triangles[b+j]=a+idx[j];
    ids.fill(id,b/3,(b+idx.length)/3);
    a+=p.count;b+=idx.length;
  }
  geometry.setAttribute('position',new T.BufferAttribute(positions,3));
  geometry.setIndex(new T.BufferAttribute(triangles,1));
  const world=new MeshBVH(geometry,{indirect:true});
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0));
  const issues:Record<string,number[]>={};
  let maxHeightDelta=0,missed=0;
  const hit=(name:string,s:number)=>{
    const x=issues[name]??=[];
    if(!x.length||x.at(-1)!==s)x.push(s);
  };
  const closest={point:new T.Vector3(),distance:0,faceIndex:0};
  for(const p of samples){
    for(const f of [-1,-.5,0,.5,1]){
      const off=f*((f>0?p.widthLeftM:p.widthRightM)-.24);
      ray.origin.set(p.x+off*p.normalX,surfaceHeight(p,off)+3.75,-p.y-off*p.normalY);
      const road=roadway.raycastFirst(ray,T.DoubleSide,3.4,4.1);
      if(!road){missed++;hit('missing road',p.index);continue}
      const delta=Math.abs(road.distance-3.75);
      if(delta>.075)hit('road step',p.index);
      maxHeightDelta=Math.max(delta,maxHeightDelta);
      const block=world.raycastFirst(ray,T.DoubleSide,.0,road.distance-.045);
      if(block)hit(pieces[ids[block.faceIndex!]].name,p.index);
      if(Math.abs(f)===1||f===0){
        ray.origin.y-=2.72;
        if(world.closestPointToPoint(ray.origin,closest,0,.22)&&closest.distance<.22)hit(pieces[ids[closest.faceIndex]].name,p.index);
      }
    }
  }
  if(checkChase){
    // A clear driving corridor does not guarantee a clear view. On a
    // hairpin the chase mount can swing behind a fence outside the bend.
    // Trace to centre and four points inside the nominal body envelope,
    // starting at the smaller near plane of the two rendering paths.
    const targets=[[0,0],[-.7,1.5],[.7,1.5],[-.7,-1.5],[.7,-1.5]] as const;
    const point=new T.Vector3();
    for(const vehicle of vehicleProfiles)for(const direction of ['forward','reverse'] as const){
      const record=optimizationRecordFor(track,vehicle,direction);
      if(!record)throw new Error('Missing stock setup at '+track.id);
      const bytes=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
      const {lap}=unpackReplay(bytes,track,vehicle,record);
      const frames=lap.samples.length;
      let blocked=0;
      const examples=[];
      for(let i=0;i<frames;i++){
        const frame=sampleLapAtProgress(lap,i/frames);
        const pose=poseAtFrame(lap,frame);
        ray.origin.set(...CHASE_MOUNT).applyQuaternion(pose.quaternion).add(pose.position);
        for(const [x,z] of targets){
          point.set(x,.58,z).applyQuaternion(pose.quaternion).add(pose.position);
          const distance=point.distanceTo(ray.origin);
          ray.direction.copy(point).sub(ray.origin).normalize();
          const obstacle=world.raycastFirst(ray,T.DoubleSide,.045,distance);
          if(!obstacle)continue;
          blocked++;
          if(examples.length<3)examples.push({frame:i,x,z,mesh:pieces[ids[obstacle.faceIndex!]].name});
        }
      }
      chase.push({id:record.id,frames,rays:frames*targets.length,blocked,...(blocked?{examples}:{})});
      if(blocked){console.error('Obstructed chase view',record.id,blocked,examples);failed++;}
    }
  }
  const result={layout:track.id,...(track.id==='indy-f1-2000'||track.id==='indy-gp-historic'?{displayBankDeg:9.2}:{}),
    stations:samples.length,triangles:(indices+drive!.index!.count)/3,tests:samples.length*5,
    maxHeightDeltaMm:+(maxHeightDelta*1000).toFixed(2),missed,issues};
  if(Object.keys(issues).length)failed++;
  console.log(track.id,result.maxHeightDeltaMm+' mm',Object.entries(issues).map(([k,x])=>[k,x.length,x[0],x.at(-1)]));
  results.push(result);
}
writeFileSync('qa/clearance-report.json',JSON.stringify(results,null,2)+'\n');
if(checkChase){
  console.log(chase.length,'chase laps,',chase.reduce((s,r)=>s+r.rays,0),'sight lines');
  writeFileSync('qa/chase-report.json',JSON.stringify(chase,null,2)+'\n');
}
if(failed)process.exitCode=1;
