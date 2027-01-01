import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {test} from 'node:test';
import type {BufferGeometry,Mesh} from 'three';
import {disposeGroup,loadModel} from '../src/three/assets';

function checkPavement(road:BufferGeometry,id:string){
  // Weld by exact exported XYZ. Split UVs and face normals are intentional.
  // A single unmatched edge can leave a crack narrower than any ray grid.
  const p=road.getAttribute('position');
  const vertex=new Map<string,number>();
  const ids=Array.from({length:p.count},(_,i)=>{
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join(',');
    if(!vertex.has(key))vertex.set(key,vertex.size);
    return vertex.get(key)!;
  });
  const triangles=road.index!.array;
  const counts=new Map<number,number>();
  for(let i=0;i<triangles.length;i+=3){
    for(let j=0;j<3;j++){
      const a=ids[triangles[i+j]],b=ids[triangles[i+(j+1)%3]];
      assert.notEqual(a,b,id+' collapsed triangle');
      const edge=Math.min(a,b)*vertex.size+Math.max(a,b);
      counts.set(edge,(counts.get(edge)??0)+1);
    }
  }

  // Interior edges belong to two faces. Every remaining edge belongs
  // to one of the two unbroken loops along the margins of the circuit.
  const boundary=new Map<number,number[]>();
  function link(a:number,b:number){
    const ends=boundary.get(a)??[];
    ends.push(b);
    boundary.set(a,ends);
  }
  for(const [edge,count] of counts){
    if(count===2)continue;
    assert.equal(count,1,id+' overlapping faces');
    const a=Math.floor(edge/vertex.size),b=edge%vertex.size;
    link(a,b);
    link(b,a);
  }
  const seen=new Set<number>();
  let loops=0;
  for(const start of boundary.keys()){
    if(seen.has(start))continue;
    loops++;
    let last=-1,next=start;
    do{
      seen.add(next);
      const ends=boundary.get(next)!;
      assert.equal(ends.length,2,id+' open or branched margin at vertex '+next);
      [last,next]=[next,ends[0]===last?ends[1]:ends[0]];
    }while(!seen.has(next));
    assert.equal(next,start,id+' margin fails to close');
  }
  assert.equal(loops,2,id+' margin count');
  assert.equal(vertex.size-counts.size+triangles.length/3,0,id+' Euler characteristic');
}

test('the exported asphalt closes each lap with two continuous margins',async()=>{
  // resource-pack.test.ts checks coverage against the full track list.
  const folder='public/drive/circuits/';
  const files=readdirSync(folder).filter(name=>name.endsWith('.glb'));
  assert.ok(files.length);
  for(const name of files){
    const bytes=readFileSync(folder+name);
    const scene=await loadModel(Uint8Array.from(bytes).buffer);
    try{
      checkPavement((scene.getObjectByName('Drive') as Mesh).geometry,name);
    }finally{
      disposeGroup(scene);
    }
  }
});
