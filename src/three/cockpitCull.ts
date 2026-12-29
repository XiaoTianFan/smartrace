import {BufferAttribute, Vector3, type Mesh, type BufferGeometry} from 'three';

/** Only static body and cabin parts qualify. Bound the driver's rays by
 * the eye and its maximum head travel. If all three vertices are behind
 * every possible near plane then the triangle cannot reach the screen.
 * The full set of indices remains available for Orbit and the ghost. */
export function driverRange(mesh:Mesh,eye:Vector3,driver:()=>boolean){
  const g:BufferGeometry=mesh.geometry;
  const idx=g.index;
  if(!idx||idx.count<96)return;
  const p=g.attributes.position;
  // Chassis dimensions have already scaled matrixWorld. At bind time the
  // origin and axes of the car coincide with the world reference frame.
  const xyz=new Vector3(),matrix=mesh.matrixWorld;
  const ahead=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
    xyz.fromBufferAttribute(p,i).applyMatrix4(matrix).sub(eye);
    // At most 1.85 m yaw and 4.1 m pitch at 18 m, plus 4 cm of head travel.
    // The conservative envelope includes the entire image, even in portrait.
    ahead[i]=Number(xyz.z<.065+.13*Math.abs(xyz.x)+.27*Math.abs(xyz.y));
  }
  const a=idx.array;
  let count=0;
  for(let i=0;i<a.length;i+=3){
    if(ahead[a[i]]||ahead[a[i+1]]||ahead[a[i+2]])count+=3;
  }
  if(count>a.length*.94)return;
  // Stable partition to respect surface order. Keep one index upload.
  const sorted=a.slice();
  let front=0,back=count;
  for(let i=0;i<a.length;i+=3){
    const keep=ahead[a[i]]||ahead[a[i+1]]||ahead[a[i+2]];
    const j=keep?front:back;
    sorted[j]=a[i];sorted[j+1]=a[i+1];sorted[j+2]=a[i+2];
    if(keep)front+=3;else back+=3;
  }
  // A glTF accessor can be used in several geometries. Leave its original
  // contents intact. A clone for the ghost shares this geometry without
  // copying the callbacks. Restore the full interval after each draw.
  g.setIndex(new BufferAttribute(sorted,1));
  mesh.onBeforeRender=()=>{g.setDrawRange(0,driver()?count:Infinity)};
  mesh.onAfterRender=()=>{g.setDrawRange(0,Infinity)};
}
