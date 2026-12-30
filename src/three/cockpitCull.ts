import {Mesh,Vector3,type Camera,type Object3D,type PerspectiveCamera} from 'three';
import {outsideRange} from './exteriorCull';

interface Range {start:number;end:number}
// One index buffer serves the cockpit, external views, and comparison.
// A transform cloned for the opponent has no entry in this table.
const full:Range={start:0,end:Infinity};
const ranges=new WeakMap<Mesh,(camera:Camera)=>Range>();
export function driverIndexRange(mesh:Mesh,camera:Camera){return ranges.get(mesh)?.(camera)??full}

function readLensBands(values:unknown,bands:number[]){
  if(!Array.isArray(values)||!values.length||values.length%4)return;
  const cuts:{slope:number;seat:Range;fixed:Range}[]=[];
  let slope=0,seat=bands[0],from=bands[1],to=bands[1];
  for(let i=0;i<values.length;i+=4){
    const [w,s,a,b]=values.slice(i,i+4);
    if(!Number.isFinite(w)||w<=slope||
       ![s,a,b].every(v=>Number.isInteger(v)&&v%3===0)||
       s<0||s>seat||a<bands[0]||a>from||b<to||b>bands[2])return;
    cuts.push({slope:w,seat:{start:s,end:bands[1]},fixed:{start:a,end:b}});
    slope=w;seat=s;from=a;to=b;
  }
  return cuts;
}

/** A closed car can occlude a spinning wheel throughout its travel.
 * The GLB certifies a sphere at each rest hub. Subtract the exact current
 * distance of the wheel centre from it on the moving chassis. This leaves
 * each shadow proxy, rim exposure, and the cloned rival independent. */
export function wheelWells(body:Object3D|undefined,pivots:Object3D[],cover:unknown,driver:Vector3,mount:Vector3){
  if(!body||!Array.isArray(cover)||cover.length!==4||
     !cover.every(r=>Number.isInteger(r)&&r>=0&&r<=470))return;
  const radii=[0,0],q=new Vector3();
  const rest=pivots.map((hub,i)=>{
    hub.traverse(mesh=>{
      const r=mesh.userData.hubRadius;
      if(!(mesh instanceof Mesh)||mesh.castShadow||mesh.layers.isEnabled(1)||!Number.isInteger(r)||r<=0)return;
      mesh.intersectsFrustum=frustum=>r>radii[i]&&frustum.intersectsObject(mesh);
    });
    return hub.position.clone();
  });
  return (lens?:PerspectiveCamera,fixed=false)=>{
    radii[0]=radii[1]=0;
    if(!lens||lens.parent||!body.parent)return;
    const p=lens.projectionMatrix.elements;
    const u=(1+Math.abs(p[8]))/p[0],v=(1+Math.abs(p[9]))/p[5];
    if(lens.near*lens.near*(1+u*u+v*v)>.319*.319)return;
    // The renderer updates the hierarchy later. Refresh just the path to
    // the sprung body in order to validate this particular camera now.
    body.worldToLocal(q.copy(lens.position)).sub(fixed?mount:driver);
    if(Math.abs(q.x)>(fixed?.001:.026)||Math.abs(q.y)>(fixed?.001:.018)||
       Math.abs(q.z)>(fixed?.001:.022))return;
    for(let i=0;i<2;i++){
      q.copy(rest[i]).applyQuaternion(body.quaternion).add(body.position);
      radii[i]=cover[(fixed?2:0)+i]-2-1000*q.distanceTo(pivots[i].position);
    }
  };
}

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

/** The offline pass proves visibility over a bounded eye box and sorts
 * opaque triangles into overlapping driver/onboard ranges. At runtime we
 * check the actual head position and lens, including transport offsets.
 * Custom and out-of-range cameras always retain the whole buffer. */
export function vehicleRange(mesh:Mesh,eye:Vector3,mount:Vector3,inside:()=>boolean,onboard:()=>boolean,
    views:unknown,bounds:unknown){
  const g=mesh.geometry,body=mesh.parent;
  const bands=mesh.userData.viewBands;
  if(!g.index||!body)return;
  const exterior=outsideRange(mesh,views,bounds);
  const cockpit=Array.isArray(bands)&&bands.length===5&&bands[4]===g.index.count&&
    bands.every((x,i)=>Number.isInteger(x)&&x%3===0&&x>=(bands[i-1]??0));
  if(!cockpit&&!exterior)return;
  const seat=cockpit?{start:0,end:bands[1]}:full;
  const fixed=cockpit?{start:bands[0],end:bands[2]}:full;
  const tilted=cockpit?{start:0,end:bands[3]}:full;
  const cuts=cockpit?readLensBands(mesh.userData.lensBands,bands):undefined;
  function select(lens:Camera){
    const camera=lens as PerspectiveCamera;
    if(!camera.isPerspectiveCamera)return full;
    if(!inside())return exterior?.(camera)??full;
    if(!cockpit)return full;
    const c=camera.matrixWorldInverse.elements,b=body!.matrixWorld.elements;
    const z=c[2]*b[8]+c[6]*b[9]+c[10]*b[10];
    const x=Math.abs(c[2]*b[0]+c[6]*b[1]+c[10]*b[2]);
    const y=Math.abs(c[2]*b[4]+c[6]*b[5]+c[10]*b[6]);
    const rear=onboard();
    if(!(z>0&&x<z*(rear?.006:.19)&&y<z*1.05))return full;
    // Every corner of the near clip rectangle must lie inside the sphere
    // excluded by the visibility bake. Otherwise it could slice a blocker.
    const p=camera.projectionMatrix.elements;
    const u=(1+Math.abs(p[8]))/p[0],v=(1+Math.abs(p[9]))/p[5];
    if(camera.near*camera.near*(1+u*u+v*v)>.319*.319)return full;
    const e=rear?mount:eye,m=camera.matrixWorld.elements;
    const dx=m[12]-b[12],dy=m[13]-b[13],dz=m[14]-b[14];
    const offset=(i:number)=>dx*b[i]+dy*b[i+1]+dz*b[i+2];
    if(Math.abs(offset(0)-e.x)>(rear?.001:.026)||
       Math.abs(offset(4)-e.y)>(rear?.001:.018)||
       Math.abs(offset(8)-e.z)>(rear?.001:.022))return full;
    if(rear?y>=z*.42:y>=z*.36||x>=z*.16)return tilted;
    // The largest horizontal ray slope through this lens is u. Expand
    // its half-angle by the actual angle between camera and body right.
    // This also covers head roll, off-centre lenses and portrait screens.
    if(cuts&&u>0&&u<cuts[cuts.length-1].slope&&p[4]===0&&p[12]===0){
      const cos=Math.abs(c[0]*b[0]+c[4]*b[1]+c[8]*b[2])-1e-7;
      const sin=Math.sqrt(1-cos*cos),denom=cos-u*sin;
      if(denom>0){
        const need=(u*cos+sin)/denom;
        for(const cut of cuts)if(need<cut.slope)return rear?cut.fixed:cut.seat;
      }
    }
    return rear?fixed:seat;
  }
  ranges.set(mesh,select);
  mesh.onBeforeRender=(_r,_s,camera)=>{
    const {start,end}=select(camera);
    g.setDrawRange(start,end-start);
  };
  mesh.onAfterRender=()=>{g.setDrawRange(0,Infinity)};
}
