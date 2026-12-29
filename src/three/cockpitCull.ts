import {BufferAttribute, Vector3, type Mesh, type BufferGeometry} from 'three';

// A ghost shares the buffer but has a different visible range. Keep
// ranges per mesh, including on renderers without onBeforeRender hooks.
const driverRanges=new WeakMap<Mesh,()=>number>();
export function driverIndexLimit(mesh:Mesh){return driverRanges.get(mesh)?.()??Infinity}

/** A deep footwell often falls just below a landscape shot. Its sphere
 * extends up to the steering wheel. Test each local box against the six
 * clip planes, keeping the full box orientation as the car pitches and rolls.
 * Only for fixed, non-morphing meshes. No per-frame box allocations. */
export function cockpitBounds(mesh:Mesh){
  const g=mesh.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  const half=g.boundingBox!.getSize(new Vector3()).multiplyScalar(.5);
  const center=g.boundingBox!.getCenter(new Vector3()),point=new Vector3();
  mesh.intersectsFrustum=frustum=>{
    if(!('planes' in frustum))return frustum.intersectsObject(mesh);
    const m=mesh.matrixWorld.elements;
    point.copy(center).applyMatrix4(mesh.matrixWorld);
    for(const plane of frustum.planes){
      const {x,y,z}=plane.normal;
      const radius=half.x*Math.abs(m[0]*x+m[1]*y+m[2]*z)
        + half.y*Math.abs(m[4]*x+m[5]*y+m[6]*z)
        + half.z*Math.abs(m[8]*x+m[9]*y+m[10]*z);
      if(plane.distanceToPoint(point)<-radius-.002)return false;
    }
    return true;
  };
}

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
    // Allow the tighter lens's 6.58 m downward aim at 18 m, the same
    // 1.85 m horizontal aim and the full range of eye movement.
    // The conservative envelope includes the entire image, even in portrait.
    ahead[i]=Number(xyz.z<.065+.13*Math.abs(xyz.x)+.39*Math.abs(xyz.y));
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
  const limit=()=>driver()?count:Infinity;
  driverRanges.set(mesh,limit);
  mesh.onBeforeRender=()=>{g.setDrawRange(0,limit())};
  mesh.onAfterRender=()=>{g.setDrawRange(0,Infinity)};
}
