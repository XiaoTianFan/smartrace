import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Preserve independent pivots. The static pieces sharing each finish become one draw.
export function batchParts(parent:T.Group){
  const batches=new Map<T.Material,T.Mesh[]>();
  for(const part of parent.children){
    if(part instanceof T.Group)batchParts(part);
    if(!(part instanceof T.Mesh)||Array.isArray(part.material))continue;
    const list=batches.get(part.material)??[];list.push(part);batches.set(part.material,list);
  }
  for(const [mat,parts] of batches){
    if(parts.length<2)continue;
    const shapes=parts.map(part=>{
      part.updateMatrix();
      const g=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
      if(!mat.hasOwnProperty('map')||!(mat as T.MeshStandardMaterial).map)g.deleteAttribute('uv');
      return g.applyMatrix4(part.matrix);
    });
    const joined=mergeGeometries(shapes);
    shapes.forEach(g=>g.dispose());
    if(!joined)continue;
    parent.remove(...parts);
    const mesh=new T.Mesh(joined,mat);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  }
}

type Section={z:number;width:number;bottom:number;top:number};
export function loft(sections:Section[],offset:number){
  const profile=new T.CatmullRomCurve3(sections.map(p=>new T.Vector3(p.width,p.top,p.bottom)),false,'catmullrom',.34);
  const sides=64,steps=(sections.length-1)*12;
  const pos:number[]=[],idx:number[]=[];
  const power=(x:number)=>Math.sign(x)*Math.abs(x)**.31;
  for(let i=0;i<=steps;i++){
    const k=Math.min(sections.length-2,Math.floor(i/12));
    const z=T.MathUtils.lerp(sections[k].z,sections[k+1].z,i/12-k);
    const p=profile.getPoint(i/steps);
    for(let j=0;j<sides;j++){
      const a=j*Math.PI*2/sides;
      pos.push(offset+power(Math.cos(a))*p.x,(p.y+p.z+(p.y-p.z)*power(Math.sin(a)))/2,z);
      if(i<steps){
        const u=i*sides+j,v=i*sides+(j+1)%sides;
        idx.push(u,v,u+sides,v,v+sides,u+sides);
      }
    }
  }
  for(const end of [0,steps]){
    const base=pos.length/3,at=end*sides*3;
    pos.push(...pos.slice(at,at+sides*3));
    for(let j=1;j<sides-1;j++)idx.push(base,base+j+(end?0:1),base+j+(end?1:0));
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  return g;
}

export function tireShell(r:number,w:number,grooves:boolean){
  const curve=new T.Vector2();
  const path:T.Vector2[]=[];
  for(let j=0;j<=36;j++){
    const a=j*Math.PI/36;
    const x=-Math.cos(a),y=Math.sin(a);
    const groove=grooves&&[13,16,20,23].includes(j)?.003:0;
    path.push(curve.set(r*(.65+.35*Math.pow(y,.24))-groove,Math.sign(x)*Math.pow(Math.abs(x),.61)*w/2).clone());
  }
  return new T.LatheGeometry(path,96);
}

// Small repeating twill and perforated-grip textures, generated only for close-up views.
export function weave(grip=false){
  const size=128,texels=new Uint8Array(size*size*4);
  let seed=313;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const tow=((x>>3)+(y>>3))%4<2;
    const u=tow?x:y;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296;
    const hole=((x+((y>>4)%2)*8)%16-8)**2+(y%16-8)**2;
    const v=grip?(hole<6?65:176+70*noise):118+46*Number(tow)+55*Math.sin((u%8)*Math.PI/8)+22*noise;
    texels[i]=texels[i+1]=texels[i+2]=v;texels[i+3]=255;
  }
  const t=new T.DataTexture(texels,size,size);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(grip?8:4,grip?2:3);
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
