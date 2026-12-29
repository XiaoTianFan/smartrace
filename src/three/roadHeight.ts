import {Mesh,type Object3D,type BufferGeometry} from 'three';

export type RoadHeight=(east:number,south:number,expected:number)=>number|undefined;

/** Test the loaded GLB independent of the camera's visible draw groups.
 * Coarse render ranges span 180 m. Reuse the subset intersecting each
 * 6 m square under the car. A small ring has space for both cars and
 * needs neither a full second spatial index nor new arrays each frame. */
function sampler(surface:Mesh):RoadHeight {
  const geometry:BufferGeometry=surface.geometry;
  const p=geometry.getAttribute('position');
  const idx=geometry.index!.array;
  const ranges:number[]=surface.userData.ranges;
  const size=6;
  const recent=Array.from({length:16},()=>({x:NaN,z:NaN,ids:[] as number[]}));
  let last=0;
  function candidates(x:number,z:number){
    const x0=Math.floor(x/size)*size,z0=Math.floor(z/size)*size;
    for(let i=0;i<16;i++){
      const entry=recent[(last-i)&15];
      if(entry.x===x0&&entry.z===z0)return entry.ids;
    }
    last=(last+1)&15;
    const entry=recent[last],ids=entry.ids;
    entry.x=x0;entry.z=z0;
    let count=0;
    const x1=x0+size,z1=z0+size;
    for(let r=0;r<ranges.length;r+=8){
      if(x1<ranges[r+2]||x0>ranges[r+5]||z1<ranges[r+4]||z0>ranges[r+7])continue;
      const end=ranges[r]+ranges[r+1];
      for(let i=ranges[r];i<end;i+=3){
        const a=idx[i],b=idx[i+1],c=idx[i+2];
        const ax=p.getX(a),bx=p.getX(b),cx=p.getX(c);
        if(x1<Math.min(ax,bx,cx)||x0>Math.max(ax,bx,cx))continue;
        const az=p.getZ(a),bz=p.getZ(b),cz=p.getZ(c);
        if(z1<Math.min(az,bz,cz)||z0>Math.max(az,bz,cz))continue;
        ids[count++]=i;
      }
    }
    ids.length=count;
    return ids;
  }
  return (x,z,y)=>{
    let nearest: number|undefined;
    const list=candidates(x,z);
    for(let j=0;j<list.length;j++){
      const i=list[j],a=idx[i],b=idx[i+1],c=idx[i+2];
      const ax=p.getX(a),bx=p.getX(b),cx=p.getX(c);
      if(x<Math.min(ax,bx,cx)||x>Math.max(ax,bx,cx))continue;
      const az=p.getZ(a),bz=p.getZ(b),cz=p.getZ(c);
      if(z<Math.min(az,bz,cz)||z>Math.max(az,bz,cz))continue;
      // Relative coordinates avoid precision loss away from the origin.
      const u=bx-ax,v=bz-az,s=cx-ax,t=cz-az,den=u*t-v*s;
      if(Math.abs(den)<1e-10)continue;
      const m=((x-ax)*t-(z-az)*s)/den,n=((z-az)*u-(x-ax)*v)/den;
      if(m< -1e-7||n< -1e-7||m+n>1.0000001)continue;
      const h=p.getY(a)*(1-m-n)+p.getY(b)*m+p.getY(c)*n;
      // Pick the nearest deck at bridges and other crossings.
      if(Math.abs(h-y)<.35&&(nearest===undefined||Math.abs(h-y)<Math.abs(nearest-y)))nearest=h;
    }
    return nearest;
  };
}

export function roadHeight(group:Object3D):RoadHeight|undefined{
  const road=group.getObjectByName('road'),edge=group.getObjectByName('Paint');
  if(!(road instanceof Mesh)||!road.geometry.index||!road.userData.ranges?.length)return;
  const drive=sampler(road);
  if(!(edge instanceof Mesh)||!edge.geometry.index||!edge.userData.ranges?.length)return drive;
  const paint=sampler(edge);
  return (x,z,y)=>drive(x,z,y)??paint(x,z,y);
}
