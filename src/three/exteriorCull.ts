import {Matrix4,type Mesh,type PerspectiveCamera} from 'three';

/** Select one immutable index interval in the same buffer as the cockpit,
 * shadow and full-detail ranges. Only opaque geometry on the fixed shell
 * can use it. A camera may move freely in any dimension. */
export function outsideRange(mesh:Mesh,eyes:unknown,bounds:unknown){
  const bands=mesh.userData.outsideBands;
  const body=mesh.parent,index=mesh.geometry.index;
  if(!body||!index||!Array.isArray(eyes)||!eyes.length||eyes.length>8||
    !eyes.every(v=>Array.isArray(v)&&v.length===6&&v.every(Number.isFinite))||
    !Array.isArray(bounds)||bounds.length!==6||!bounds.every(Number.isFinite)||
    !Array.isArray(bands)||bands.length!==eyes.length*2||
    !bands.every((x,i)=>Number.isInteger(x)&&x%3===0&&x>=0&&x<=index.count&&(!(i%2)||bands[i-1]<=x)))return;
  const ranges=eyes.map((_,i)=>({start:bands[i*2],end:bands[i*2+1]}));
  const modelView=new Matrix4();
  return (camera:PerspectiveCamera)=>{
    const m=camera.matrixWorld.elements,b=body.matrixWorld.elements;
    const dx=m[12]-b[12],dy=m[13]-b[13],dz=m[14]-b[14];
    const x=b[0]*dx+b[1]*dy+b[2]*dz;
    const y=b[4]*dx+b[5]*dy+b[6]*dz;
    const z=b[8]*dx+b[9]*dy+b[10]*dz;
    for(let i=0;i<eyes.length;i++){
      const e=eyes[i];
      if(Math.abs(x-e[0])+.002>=e[3]||Math.abs(y-e[1])+.002>=e[4]||Math.abs(z-e[2])+.002>=e[5])continue;
      // A macro lens or large near distance can clip a blocker while
      // leaving the triangle behind it visible. Test the nearest corner
      // of the entire opaque shell against the current near plane.
      const a=modelView.multiplyMatrices(camera.matrixWorldInverse,body.matrixWorld).elements;
      const nearest=a[14]+a[2]*bounds[a[2]>0?3:0]+a[6]*bounds[a[6]>0?4:1]+a[10]*bounds[a[10]>0?5:2];
      if(-nearest>camera.near+.008)return ranges[i];
      return;
    }
  };
}
