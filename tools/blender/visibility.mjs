import {spawnSync} from 'node:child_process';
import {Matrix4,Vector3} from 'three';
import {getBounds} from '@gltf-transform/functions';
import {sortExterior} from './exterior.mjs';

/** Bake four contiguous ranges into each immutable cockpit mesh.
 * Use the quantised coordinates which ship to the browser. The back
 * half of the index buffer remains available to the ghost, external
 * cameras, and independent shadow and geometry checks. */
export function bakeVisibility(root,frame){
  bakeCockpit(root,frame);
  bakeOutside(root,frame);
}

function rigidSurfaces(root,frame,names){
  const {eye,onboard}=frame.getExtras();
  if(onboard[0]!==0||onboard[5]!==0)throw new Error('Onboard lens must be centred');
  const parts=[],seen=new Set();
  let count=0;
  for(const parent of root.listNodes()){
    if(!names.includes(parent.getName()))continue;
    for(const node of parent.listChildren()){
      const primitives=node.getMesh()?.listPrimitives();
      if(!primitives||primitives.length!==1)continue;
      const p=primitives[0],m=p.getMaterial();
      if(!m||m.getAlphaMode()!=='OPAQUE'||!m.getDoubleSided()||
        /^(Mirror|Glass|Window|Lamp|Occluder|Ruby)$/.test(m.getName()))continue;
      if(p.listTargets().length||!p.getIndices())throw new Error('Expected indexed, rigid geometry');
      if(seen.has(p.getIndices()))throw new Error('Cannot sort shared index buffer');
      seen.add(p.getIndices());
      const idx=p.getIndices().getArray();
      parts.push({node,attr:p.getAttribute('POSITION'),idx});
      count+=idx.length/3;
    }
  }
  if(!parts.length)throw new Error('No fixed cockpit geometry');
  const points=new Float32Array(7+count*9);
  points.set(eye);points.set(onboard.slice(0,3),3);
  new Uint32Array(points.buffer)[6]=count;
  const point=new Vector3(),a=[0,0,0];
  let cursor=7;
  for(const {node,attr,idx} of parts){
    const world=new Matrix4().fromArray(node.getWorldMatrix());
    const vertices=new Float32Array(3*attr.getCount());
    for(let i=0;i<attr.getCount();i++){
      attr.getElement(i,a);
      point.fromArray(a).applyMatrix4(world).toArray(vertices,3*i);
    }
    for(const i of idx){
      points[cursor++]=vertices[3*i];points[cursor++]=vertices[3*i+1];points[cursor++]=vertices[3*i+2];
    }
  }
  return {parts,points,count};
}

function bakeCockpit(root,frame){
  const {parts,points,count}=rigidSurfaces(root,frame,['Coachwork','Interior']);
  const point=new Vector3(),a=[0,0,0];
  const child=spawnSync('qa/view-bake',[],{input:points,maxBuffer:4e6,env:{...process.env,OMP_NUM_THREADS:'3'}});
  if(child.status!==0||child.stdout.length!==count)
    throw child.error??new Error(child.stderr.toString()||'Failed to bake cockpit visibility');
  // Test the same opaque shell against a sphere at each hub. A surface
  // eliminated by the previous pass is itself hidden by a nearer one.
  if(frame.getExtras().profile!=='aeroFormula'){
    const hubs=['left','right'].map(side=>root.listNodes().find(n=>n.getName()==='front-'+side+'-steering'));
    const swept=[];
    for(const fixed of [0,1]){
      const subset=new Float32Array(14+count*9),bits=new Uint32Array(subset.buffer);
      subset.set(points);
      let pos=points.length;
      for(const hub of hubs){
        point.setFromMatrixPosition(new Matrix4().fromArray(hub.getWorldMatrix())).toArray(subset,pos);
        pos+=3;
      }
      bits[pos++]=fixed;
      const check=spawnSync('qa/view-bake',['--axle'],{input:subset.subarray(0,pos)});
      if(check.status!==0)throw check.error??new Error('Could not measure cockpit coverage');
      const limits=check.stdout.toString().trim().split(/\s+/).map(Number);
      if(limits.length!==2||!limits.every(Number.isInteger))throw new Error('Invalid wheel well bounds');
      swept.push(...limits);
    }
    console.log('Occluded front radii, mm',swept);
    frame.setExtras({...frame.getExtras(),frontCover:swept});
    // Full radial support around the hub bounds every steering and spin
    // angle. Account separately for translations from ride and roll.
    for(const hub of hubs){
      const centre=new Vector3().setFromMatrixPosition(new Matrix4().fromArray(hub.getWorldMatrix()));
      for(const wheel of hub.listChildren())for(const node of wheel.listChildren()){
        if(!node.getMesh())continue;
        const world=new Matrix4().fromArray(node.getWorldMatrix());
        let radius=0;
        for(const prim of node.getMesh().listPrimitives()){
          if(prim.listTargets().length)throw new Error('Unexpected deformable wheel');
          const pos=prim.getAttribute('POSITION');
          for(let i=0;i<pos.getCount();i++){
            pos.getElement(i,a);
            radius=Math.max(radius,point.fromArray(a).applyMatrix4(world).distanceToSquared(centre));
          }
        }
        node.setExtras({...node.getExtras(),hubRadius:Math.ceil(Math.sqrt(radius)*1000)});
      }
    }
  }
  let tri=0,d=0,b=0,extreme=0;
  for(const {idx,node} of parts){
    const end=new Uint32Array(5);
    const source=idx.slice(),bin=new Uint8Array(idx.length/3);
    for(let i=0;i<bin.length;i++){
      const mask=child.stdout[tri++];
      // Driver only, shared, onboard only, tilted cameras, external.
      const rank=mask&3?[4,0,2,1][mask&3]:mask?3:4;
      bin[i]=rank;end[rank]+=3;
    }
    let offset=0;
    for(let i=0;i<end.length;i++){
      const size=end[i];end[i]=offset;offset+=size;
    }
    for(let i=0;i<bin.length;i++){
      const dst=end[bin[i]],j=3*i;
      idx[dst]=source[j];idx[dst+1]=source[j+1];idx[dst+2]=source[j+2];
      end[bin[i]]+=3;
    }
    if(end[4]!==idx.length)throw new Error('Incorrect cockpit index count');
    node.setExtras({...node.getExtras(),viewBands:Array.from(end)});
    d+=end[1]/3;b+=(end[2]-end[0])/3;extreme+=end[3]/3;
  }
  console.log('Baked cockpit faces',{count,driver:d,onboard:b,tilted:extreme});
}

/** Bound Chase and the five Orbit presets in sprung-body space. These
 * boxes cover a family of positions including camber and suspension
 * travel. If any default moves, runtime acceptance still uses these exact
 * boxes, independently of the preset names, camera pitch and aspect. */
function bakeOutside(root,frame){
  const {parts,points,count}=rigidSurfaces(root,frame,['Coachwork','Exterior','HaloArch','HaloPost']);
  const {min,max}=getBounds(frame);
  const h=Math.max(.47,(max[1]+min[1])*.46),z=(max[2]+min[2])*.5;
  const r=Math.max(8.9,(max[2]-min[2])*2.07);
  const box=(yaw,elevation,x,y,d)=>{
    const flat=r*Math.cos(elevation);
    return [flat*Math.sin(yaw),h+r*Math.sin(elevation),z+flat*Math.cos(yaw),x,y,d];
  };
  // Envelope measured in chassis coordinates at 10 m intervals on all
  // 102 stock laps, with and without suspension motion. Chase peak
  // offsets were 67, 66, 23 mm. Leave travel beyond every measured
  // peak. A changed suspension or custom camera can always fall back.
  const views=[
    [0,2.35,6.73,.10,.11,.05],
    box(2.25,.205,.12,.34,.08),
    box(Math.PI,.074,.08,.14,.05),
    box(-Math.PI/2,.055,.08,.39,.06),
    box(0,.088,.08,.19,.05),
    box(-Math.PI/2,1.535,.45,.12,.16),
  ].map(row=>row.map(x=>Math.round(x*1e4)/1e4));
  const batch=new Float32Array(points.length+1+6*views.length);
  batch.set(points);
  new Uint32Array(batch.buffer)[points.length]=views.length;
  batch.set(views.flat(),points.length+1);
  const child=spawnSync('qa/view-bake',['--exterior'],{
    input:batch,maxBuffer:4e6,env:{...process.env,OMP_NUM_THREADS:'3'},
  });
  if(child.status!==0||child.stdout.length!==count)
    throw child.error??new Error(child.stderr.toString()||'Failed to bake exterior visibility');
  // The near plane must clear the whole set of potential occluders.
  const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(let i=7;i<points.length;i+=3)for(let j=0;j<3;j++){
    bounds[j]=Math.min(bounds[j],points[i+j]);
    bounds[j+3]=Math.max(bounds[j+3],points[i+j]);
  }
  frame.setExtras({...frame.getExtras(),outsideViews:views,outsideBounds:bounds});
  sortExterior(parts,child.stdout);
}
