/** A visible index interval per camera and material. No duplicated
 * triangles, dynamic uploads, or additional draws. Each bit in a mask is
 * an independent certificate of complete occlusion for one eye box.
 * Weight the two default moving views ahead of the inspection presets. */
const weights=[3,3,1,1,1,1];
const bits=weights.length,limit=1<<bits;
const orders=[];

function order(prefix,remaining){
  if(remaining.length){
    for(const i of remaining)order([...prefix,i],remaining.filter(v=>v!==i));
    return;
  }
  const score=new Int8Array(limit);
  for(let mask=0;mask<limit;mask++){
    for(const i of prefix){
      if(!(mask&(1<<i)))break;
      score[mask]+=weights[i];
    }
  }
  orders.push(score);
}
order([],weights.map((_,i)=>i));

/** Maximise the number of indices skipped at either end. Within a
 * prefix, all triangles share the first occlusion bit, then a smaller
 * prefix shares the second, etc. A suffix works symmetrically. */
function sortingKeys(masks,canUseStart){
  const hist=new Uint32Array(limit),keys=new Int8Array(limit),used=[];
  for(const m of masks)if(hist[m]++===0&&m)used.push(m);
  if(!used.length)return keys;
  // Merge orders with identical scores for the masks in this primitive.
  const costs=[...new Map(orders.map(a=>[used.map(i=>a[i]).join(','),a])).values()];
  let best=0;
  const empty=new Int8Array(limit);
  for(let j=0;j<costs.length;j++){
    const suffix=costs[j];
    for(let k=0;k<=(canUseStart?j:0);k++){
      const prefix=canUseStart?costs[k]:empty;
      let score=0;
      for(const mask of used)score+=hist[mask]*Math.max(prefix[mask],suffix[mask]);
      if(score>best){
        for(const mask of used)keys[mask]=prefix[mask]>suffix[mask]?-prefix[mask]:suffix[mask];
        best=score;
      }
    }
  }
  return keys;
}

export function sortExterior(parts,masks){
  const saved=weights.map(()=>0),possible=weights.map(()=>0);
  let offset=0;
  for(const {node,idx} of parts){
    const faces=idx.length/3,mask=masks.subarray(offset,offset+faces);
    offset+=faces;
    // The cockpit prefix has its own independent ranges. Preserve every
    // one of those ranges and only sort the remaining exterior triangles.
    const start=(node.getExtras().viewBands?.[3]??0)/3;
    const keys=sortingKeys(mask.subarray(start),start===0);
    const src=idx.slice(),flags=Uint8Array.from(mask);
    const pos=new Uint32Array(2*limit);
    for(let i=start;i<faces;i++)pos[limit+keys[mask[i]]]++;
    let head=start;
    for(let i=0;i<pos.length;i++){
      const n=pos[i];pos[i]=head;head+=n;
    }
    if(head!==faces)throw new Error('Exterior sort length');
    for(let i=start;i<faces;i++){
      const t=pos[limit+keys[mask[i]]]++;
      flags[t]=mask[i];
      idx[3*t]=src[3*i];idx[3*t+1]=src[3*i+1];idx[3*t+2]=src[3*i+2];
    }
    const ranges=[];
    let changed=false;
    for(let n=0;n<bits;n++){
      const bit=1<<n;
      let lo=0,hi=faces;
      while(lo<hi&&(flags[lo]&bit))lo++;
      while(hi>lo&&(flags[hi-1]&bit))hi--;
      if(lo||hi!==faces)changed=true;
      ranges.push(3*lo,3*hi);
      saved[n]+=faces-hi+lo;
      for(const m of flags)if(m&bit)possible[n]++;
    }
    if(changed)node.setExtras({...node.getExtras(),outsideBands:ranges});
  }
  if(offset!==masks.length)throw new Error('Unexpected exterior mask length');
  console.log('Rigid exterior',{faces:offset,possible,saved});
}
