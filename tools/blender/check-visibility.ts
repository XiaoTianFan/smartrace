/** Independent audit of the shipped, decoded view ranges. For each
 * rejected face, probe its centre and samples near all corners from the
 * corresponding eye box against a BVH of the triangles still drawn.
 * Outside the car we cannot assume a particular viewing direction. */
import {readFileSync} from 'node:fs';
import {MeshBVH} from 'three-mesh-bvh';
import * as T from 'three';
import {loadVehicle} from '../../src/three/vehicleAsset.ts';
import {vehicleProfiles} from '../../src/model/index.ts';

const paths=process.argv.slice(2);
for(const v of vehicleProfiles){
  if(paths.length&&!paths.includes(v.id))continue;
  const bytes=readFileSync((process.env.MODEL_FOLDER||'public/drive/models')+'/'+v.id+'.glb');
  const car=await loadVehicle(v,Uint8Array.from(bytes).buffer);
  car.group.updateMatrixWorld(true);
  const byBand:T.Mesh[]=[],rigid:T.Mesh[]=[];
  car.group.traverse(object=>{
    // The offline tooling and the renderer resolve different Three
    // package instances. Use the cross-module isMesh flag here.
    const obj=object as T.Mesh;
    if(!obj.isMesh||obj.layers.isEnabled(1))return;
    if(obj.userData.viewBands)byBand.push(obj);
    if(!['Coachwork','Exterior','HaloArch','HaloPost'].includes(obj.parent?.name??''))return;
    const m=obj.material as T.Material;
    if(m.transparent||m.side!==T.DoubleSide||/^(Mirror|Glass|Window|Lamp|Occluder|Ruby)$/.test(m.name))return;
    rigid.push(obj);
  });
  const frame=car.group.getObjectByName('Frame')!;
  const outside=frame.userData.outsideViews as number[][];
  const presets=['chase','quarter','front','side','rear','top'];
  if(!byBand.length||outside?.length!==presets.length)
    throw new Error(`Missing view bands on ${v.id} (${byBand.length} inside, ${outside?.length} outside)`);
  for(const mode of ['driver','onboard','tilt-driver','tilt-onboard',...presets]){
    const dir=presets.indexOf(mode),box=outside[dir];
    const tilted=mode.startsWith('tilt'),rear=mode.endsWith('onboard');
    const eye=box?new T.Vector3().fromArray(box):rear?car.onboard!.position:car.driverEye;
    const radius=box?new T.Vector3().fromArray(box,3):rear?new T.Vector3(.001,.001,.001):new T.Vector3(.026,.018,.022);
    const yaw=rear?.006:tilted?.19:.16,pitch=tilted?1.05:rear?.42:.36;
    const eyes=[eye.clone()];
    for(let i=0;i<8;i++){
      eyes.push(eye.clone().add(new T.Vector3(i&1?1:-1,i&2?1:-1,i&4?1:-1).multiply(radius)));
    }
    const objects=box?rigid:byBand;
    const size=objects.reduce((n,m)=>n+m.geometry.index!.count*3,0);
    const kept=new Float32Array(size),culled=new Float32Array(size);
    let keep=0,omit=0;
    const q=new T.Vector3();
    for(const m of objects){
      const g=m.geometry,idx=g.index!.array,b=m.userData.viewBands,r=m.userData.outsideBands;
      const from=box?r?.[2*dir]??0:rear&&!tilted?b[0]:0;
      const end=box?r?.[2*dir+1]??idx.length:tilted?b[3]:b[rear?2:1];
      for(let i=0;i<idx.length;i++){
        q.fromBufferAttribute(g.attributes.position,idx[i]).applyMatrix4(m.matrixWorld);
        if(i<from||i>=end){q.toArray(culled,omit);omit+=3}
        else{q.toArray(kept,keep);keep+=3}
      }
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.BufferAttribute(kept.subarray(0,keep),3));
    const scene=new MeshBVH(mesh);
    const ray=new T.Ray();
    let checked=0,failures=0;
    let hubRays=0;
    const cover=frame.userData.frontCover;
    if(!box&&cover){
      const hub=new T.Vector3(),axis=hub.clone(),u=hub.clone(),w=hub.clone(),up=new T.Vector3(0,1,0);
      for(let i=0;i<2;i++){
        const pivot=car.group.getObjectByName(i?'front-right-steering':'front-left-steering')!;
        pivot.getWorldPosition(hub);
        const r=.001*cover[(rear?2:0)+i];
        for(const e of eyes){
          ray.origin.copy(e);
          const length=axis.subVectors(hub,e).length();
          axis.normalize();u.crossVectors(axis,up).normalize();w.crossVectors(u,axis);
          for(let j=1;j<=12;j++)for(let a=0;a<120;a++){
            const offset=r*j/12,phase=a*Math.PI/60;
            const z=Math.sqrt(length*length-offset*offset);
            const far=z-Math.sqrt(Math.max(0,r*r-offset*offset));
            ray.direction.copy(axis).multiplyScalar(z).addScaledVector(u,offset*Math.cos(phase))
              .addScaledVector(w,offset*Math.sin(phase)).normalize();
            hubRays++;
            if(!scene.raycastFirst(ray,T.DoubleSide,.32,far))failures++;
          }
        }
      }
    }
    const a=new T.Vector3(),b=a.clone(),c=a.clone(),middle=a.clone();
    for(let i=0;i<omit;i+=9){
      a.fromArray(culled,i);b.fromArray(culled,i+3);c.fromArray(culled,i+6);
      middle.copy(a).add(b).add(c).multiplyScalar(1/3);
      for(let j=0;j<eyes.length;j++){
        ray.origin.copy(eyes[j]);
        q.copy(j===0?middle:j%3===0?a:j%3===1?b:c).lerp(middle,.002);
        const d=ray.direction.subVectors(q,ray.origin);
        if(!box&&d.z>=yaw*Math.abs(d.x)+pitch*Math.abs(d.y))continue;
        const far=d.length()-.001;
        d.normalize();checked++;
        if(!scene.raycastFirst(ray,T.DoubleSide,.32,far)){
          if(failures<3)console.warn('Missing coverage',mode,j,q.toArray(),far);
          failures++;
        }
      }
    }
    if(!checked||failures)process.exitCode=1;
    console.log(JSON.stringify({car:v.id,mode,kept:keep/9,omitted:omit/9,rays:checked,hubRays,failures}));
    mesh.dispose();
  }
  car.dispose();
}
