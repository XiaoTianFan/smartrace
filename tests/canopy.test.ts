import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {tracks} from '../src/data';
import {disposeGroup} from '../src/three/assets';
import {loadCircuit} from '../src/three/venues';
import {addTreeLines,plantingSurface} from '../src/three/canopy';

function ground(main:boolean){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    0,2,0, 10,3,0, 0,4,10, 10,14,10,
  ],3));
  g.setIndex(main ? [0,3,1,0,2,3] : [0,2,1,2,3,1]);
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.name='Ground';
  return mesh;
}

test('terrain roots follow the triangulation on both slopes of a ridge',()=>{
  for(const main of [true,false]){
    const surface=ground(main);
    const height=plantingSurface(surface)!;
    const ray=new T.Raycaster();
    for(const x of [.13,3,6,9.8])for(const z of [.1,2,5.2,9.9]){
      ray.set(new T.Vector3(x,42,z),new T.Vector3(0,-1,0));
      const y=ray.intersectObject(surface,false)[0].point.y;
      assert.ok(Math.abs(height(x,z,-1)-y)<1e-6);
    }
    assert.equal(height(-.001,7,29),29);
    assert.equal(height(2,12,31),31);
    surface.geometry.dispose();
    surface.material.dispose();
  }
});

test('woodland patches share orientation data, leaves and a depth shader',()=>{
  for(const tree of ['fir_tree_01','pine_tree_01','island_tree_01','tree_small_02']){
    const size=tree.startsWith('fir')||tree.startsWith('pine')?3:1;
    const group=new T.Group(),terrain=ground(true);
    group.add(terrain);
    const atlas=new T.Texture();
    const samples:string[]=[];
    const grove=[5,-5,0,8,8, 2,-3,0,4,4, 501,-400,41,6,4];
    addTreeLines(group,{tree,grove},()=>3,key=>{samples.push(key);return atlas});
    assert.deepEqual(samples,['canopy/'+tree]);
    assert.equal(atlas.wrapT,T.ClampToEdgeWrapping);
    const trees=group.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh);
    assert.equal(trees.length,2);
    const [near,far]=trees;
    assert.equal(near.count,2*size);
    assert.equal(far.count,size);
    assert.equal(near.material,far.material);
    assert.equal(near.geometry,far.geometry);
    assert.ok(near.material instanceof T.MeshBasicMaterial);
    assert.ok(near.castShadow);
    assert.equal(near.material.map,atlas);
    const depth=near.customDepthMaterial;
    assert.ok(depth instanceof T.MeshDepthMaterial);
    assert.equal(depth,far.customDepthMaterial);
    assert.equal(depth.map,atlas);
    assert.equal(depth.alphaTest,near.material.alphaTest);
    assert.equal(depth.customProgramCacheKey(),near.material.customProgramCacheKey());
    const m=new T.Matrix4(),height=plantingSurface(terrain)!;
    for(const patch of trees){
      patch.computeBoundingSphere();
      for(let j=0;j<patch.count;j++){
        patch.getMatrixAt(j,m);
        const p=new T.Vector3().setFromMatrixPosition(m),s=new T.Vector3().setFromMatrixScale(m);
        assert.ok(s.z>=.999&&s.z<=size+.001);
        const y=patch===near?height(p.x,p.z,NaN)-.43:44;
        assert.ok(Math.abs(p.y-.465*s.y-y)<1e-4);
        for(const yaw of [0,.49,Math.PI/2]){
          const edge=new T.Vector3(.5*s.x*Math.cos(yaw),.5*s.y,-.5*s.x*Math.sin(yaw)).add(p);
          assert.ok(patch.boundingSphere!.distanceToPoint(edge)<=1e-4);
        }
      }
    }
    let depths=0,textures=0;
    depth.addEventListener('dispose',()=>depths++);
    atlas.addEventListener('dispose',()=>textures++);
    disposeGroup(group);
    assert.equal(depths,1);
    assert.equal(textures,1);
  }
});

test('the Spa replay plants each individual fir on its circuit terrain',async()=>{
  const track=tracks.find(t=>t.id==='spa-francorchamps-gp')!;
  const data=Uint8Array.from(readFileSync('public/drive/circuits/'+track.id+'.glb'));
  const circuit=await loadCircuit(track,()=>{},data.buffer);
  try{
    const terrain=circuit.getObjectByName('Ground');
    assert.ok(terrain instanceof T.Mesh);
    // The ground has no source UVs. Replacing a previous onBeforeCompile
    // hook used to drop the projected map as soon as elevation fog was on.
    const mat=terrain.material as T.MeshStandardMaterial;
    const program={
      uniforms:{},vertexShader:'#include <uv_vertex>\n#include <begin_vertex>',
      fragmentShader:'#include <map_fragment>\n#include <lights_fragment_begin>\n#include <fog_fragment>',
    };
    mat.onBeforeCompile(program as Parameters<typeof mat.onBeforeCompile>[0],{} as T.WebGLRenderer);
    assert.match(program.vertexShader,/vec2 projectedUV/);
    assert.match(program.vertexShader,/fieldUV =/);
    assert.match(program.fragmentShader,/texture2D\(groundLight,fieldUV\)/);
    assert.match(program.fragmentShader,/fogFactor = 1\. - exp\(-min/);
    const level=plantingSurface(terrain)!;
    const meta=circuit.getObjectByName('Circuit')!.userData;
    assert.equal(meta.tree,'fir_tree_01');
    let placed=0,count=0;
    const m=new T.Matrix4();
    circuit.traverse(o=>{
      if(!(o instanceof T.InstancedMesh)||o.name!=='tree-lines')return;
      assert.equal(o.material.map.name,'canopy/fir_tree_01');
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);
        const p=new T.Vector3().setFromMatrixPosition(m);
        const y=level(p.x,p.z,NaN);
        if(Number.isFinite(y)){
          assert.ok(Math.abs(p.y-.465*m.elements[5]-y+.43)<.002);
          placed++;
        }
        count++;
      }
    });
    assert.ok(placed>0&&placed/count>.9,'Most fir roots should be on the ground mesh');
    assert.equal(count,meta.grove.length/5*3);
  }finally{disposeGroup(circuit)}
});
