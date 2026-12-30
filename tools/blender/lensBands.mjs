// Horizontal distance from a triangle to the optical centre plane. These
// thresholds are tangents of half-angles. A pitched camera can point along
// any direction in the YZ plane. Roll and yaw are accounted for at playback.
const slopes=[.34,.44,.56,.68,.86,1.04,1.20];

function offAxis(points,triangle,driver){
  const eye=driver?0:3;
  // Enclose the same eye boxes as the ray bake, with a further 4 mm
  // margin for quantization and rasterization at a clip plane.
  const dx=driver?.030:.005,radial=driver?.033:.006;
  const a=7+triangle*9;
  const sign=points[a]>points[eye]?1:-1;
  let threshold=Infinity;
  for(let i=a;i<a+9;i+=3){
    const x=(points[i]-points[eye])*sign-dx;
    if(x<=0)return 0;
    const y=points[i+1]-points[eye+1],z=points[i+2]-points[eye+2];
    threshold=Math.min(threshold,x/(Math.hypot(y,z)+radial));
  }
  // If the three vertices are strictly outside the same side of the
  // cone, convexity places the whole triangle beyond that side.
  let n=0;
  while(n<slopes.length&&threshold>slopes[n])n++;
  return n;
}

/** Refine the existing driver-only, shared and onboard-only spans, keeping
 * one contiguous index interval for each eye. At most seven extra triples
 * per material. No new vertices, indices, uploads or draw calls. */
export function sortCockpit(points,first,indices,masks){
  const n=slopes.length,span=n+1;
  const bins=new Uint8Array(masks.length);
  const ends=new Uint32Array(3*span+2);
  for(let i=0;i<masks.length;i++){
    const mask=masks[i],rank=mask&3?[4,0,2,1][mask&3]:mask?3:4;
    let bin=3*span+rank-3;
    if(rank<3){
      const outside=offAxis(points,first+i,rank===0);
      bin=rank*span+(rank===2?outside:n-outside);
    }
    bins[i]=bin;ends[bin]+=3;
  }
  let total=0;
  for(let i=0;i<ends.length;i++){
    const size=ends[i];ends[i]=total;total+=size;
  }
  if(total!==indices.length)throw new Error('Incorrect cockpit index count');
  const source=indices.slice();
  for(let i=0;i<bins.length;i++){
    const dest=ends[bins[i]],j=i*3;
    indices[dest]=source[j];indices[dest+1]=source[j+1];indices[dest+2]=source[j+2];
    ends[bins[i]]+=3;
  }
  const viewBands=[ends[n],ends[span+n],ends[2*span+n],ends[3*span],total];
  const lensBands=[];
  for(let i=0;i<n;i++){
    const seat=ends[n-i-1],from=ends[span+n-i-1],to=ends[2*span+i];
    if(seat===0&&from===viewBands[0]&&to===viewBands[2])break;
    lensBands.push(slopes[i],seat,from,to);
  }
  return lensBands.length?{viewBands,lensBands}:{viewBands};
}
