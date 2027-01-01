import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {loadModel,disposeGroup} from '../src/three/assets';
import {mapWindows,installWindows,towerWindows} from '../src/three/windowBay';
import {fitBoard} from '../src/three/boardFit';
import {placeBoards} from '../src/three/boardSigns';
import {tracks} from '../src/data';
import {buildTrackGeometry} from '../src/model';
import {buildDistanceBoards} from '../src/lib/distanceBoards';
import spaces from '../src/three/boardSpace.json';

test('the mapped opening of each pane matches its measured width after mesh welding',async()=>{
  let layouts=0;
  for(const track of tracks){
    const bytes=readFileSync('public/drive/circuits/'+track.id+'.glb');
    const root=await loadModel(Uint8Array.from(bytes).buffer);
    let faces=0,towers=0;
    root.traverse(node=>{
      if(!(node instanceof T.Mesh)||node.name.split('-')[0]!=='Glass')return;
      const g=node.geometry as T.BufferGeometry;
      const count=g.index!.count;
      const panes=mapWindows(g);
      const p=g.attributes.position,b=g.attributes.windowBay;
      assert.equal(count,g.index!.count);
      let mapped=0,high=0;
      for(let i=0;i<count;i+=3){
        const indices=[0,1,2].map(j=>g.index!.getX(i+j));
        if(indices.every(k=>!b.getW(k)))continue;
        mapped++;
        assert(indices.every(k=>b.getW(k)>=1.879&&b.getW(k)<4.101));
        const u=indices.map(k=>b.getX(k)),v=indices.map(k=>b.getY(k));
        const width=(Math.max(...u)-Math.min(...u))*b.getZ(indices[0]);
        const actual=Math.max(...indices.flatMap(k=>indices.map(j=>Math.hypot(
          p.getX(k)-p.getX(j),p.getZ(k)-p.getZ(j)))));
        assert(Math.abs(width-actual)<.05,track.id+' panel at '+i);
        const floors=Math.max(...v)-Math.min(...v);
        const y=indices.map(k=>p.getY(k)),height=Math.max(...y)-Math.min(...y);
        assert(Math.abs(height-floors*b.getW(indices[0]))<.05);
        if(floors>1){
          assert(Math.min(...v)>1.5&&height>=21&&actual>7.55);
          high++;
        }else assert.equal(Math.min(...v),0);
      }
      assert.equal(mapped,panes);
      assert.equal(g.userData.towerFaces,high);
      towers+=high;
      faces+=mapped;
    });
    if(faces)layouts++;
    if(['singapore-gp','jeddah-gp','las-vegas-gp','baku-gp'].includes(track.id))assert(towers>=200,track.id+' skyline');
    if(track.id==='mont-tremblant-gp')assert.equal(faces,0);
    if(track.id==='cota-gp')assert(faces>=400);
    disposeGroup(root);
  }
  assert.equal(layouts,tracks.length-1);
});

test('both triangles of a rotated tower sample the same floor and lights',()=>{
  const g=new T.BufferGeometry();
  const vertices=[[4,0,-5],[24,0,23],[24,114,23],[4,114,-5]];
  for(const indexed of [false,true]){
    const indices=[0,1,2,0,2,3];
    const positions=indexed?vertices:indices.map(i=>vertices[i]);
    g.setAttribute('position',new T.Float32BufferAttribute(positions.flat(),3));
    g.setIndex(indexed?indices:null);
    assert.equal(mapWindows(g),2);
    const bays=g.getAttribute('windowBay');
    assert.equal(bays.count,positions.length);
    const point=(i:number)=>[bays.getX(i),bays.getY(i),bays.getZ(i),bays.getW(i)];
    if(!indexed){
      assert.deepEqual(point(0),point(3));
      assert.deepEqual(point(2),point(4));
    }
  }
  g.dispose();
});

test('curtain walls reuse one mipmapped light field and release it with the glass',()=>{
  const sample=towerWindows();
  assert.equal(sample.minFilter,T.LinearMipmapLinearFilter);
  assert(sample.generateMipmaps);
  for(const towers of [false,true]){
    const glass=new T.MeshStandardMaterial(),atlas=new T.Texture();
    installWindows(glass,atlas,true,towers);
    const shader={uniforms:{} as Record<string,T.IUniform>,vertexShader:'#include <begin_vertex>',
      fragmentShader:'#include <opaque_fragment>'};
    glass.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
    const office=shader.uniforms.towerAtlas?.value as T.DataTexture|undefined;
    assert.equal(!!office,towers);
    assert.equal(shader.fragmentShader.includes('textureGrad(towerAtlas'),towers);
    if(office)assert.deepEqual(office.image.data,sample.image.data);
    let released=0;
    for(const map of [atlas,office])map?.addEventListener('dispose',()=>released++);
    glass.dispose();
    assert.equal(released,towers?2:1);
  }
  sample.dispose();
});

test('signs retain the braking station, face upstream and leave space at both edges',()=>{
  let count=0,moved=0,compact=0,high=0;
  for(const track of tracks)for(const direction of ['forward','reverse'] as const){
    const group=new T.Group();
    const markers=buildDistanceBoards(track,buildTrackGeometry(track,direction));
    assert.deepEqual(placeBoards(group,track.id,markers),[]);
    assert(group.children.length<=9);
    const placed=new Set<string>();
    for(const obj of group.children){
      assert(obj instanceof T.InstancedMesh);
      for(let i=0;i<obj.count;i++){
        const marker=markers.find(m=>m.id===obj.userData.ids[i])!;
        const r=marker.road;
        const cm=(spaces as Record<string,Record<string,number>>)[track.id]?.[marker.id];
        const {width,offset,height,cantilever}=fitBoard(cm,marker.upright);
        assert(!placed.has(marker.id));
        placed.add(marker.id);
        const m=new T.Matrix4();
        obj.getMatrixAt(i,m);
        const pos=new T.Vector3().setFromMatrixPosition(m);
        const delta=(pos.x-r.x)*r.tangentX-(pos.z+r.y)*r.tangentY;
        const normal=new T.Vector3(0,0,1).transformDirection(m);
        assert(Math.abs(delta)<.001);
        assert(normal.x*r.tangentX-normal.z*r.tangentY<-.99999);
        if(cantilever){
          high++;
          assert(height-.47>=4.4);
          const points=obj.geometry.getAttribute('position');
          let extremity=-Infinity,foot=Infinity;
          for(let j=0;j<points.count;j++){
            const v=new T.Vector3().fromBufferAttribute(points,j).applyMatrix4(m);
            const away=((v.x-r.x)*r.normalX-(v.z+r.y)*r.normalY)*(marker.side==='left'?1:-1)
              -(marker.side==='left'?r.widthLeftM:r.widthRightM);
            extremity=Math.max(extremity,away);
            if(v.y<pos.y-1)foot=Math.min(foot,away);
          }
          assert(foot>=.15&&extremity<(cm!*.01)-.05,marker.id);
        }else assert(offset-width/2>=.15);
        assert(offset+width/2<=(cm??600)/100-.119);
        assert(Math.abs(new T.Vector3().setFromMatrixColumn(m,0).length()*1.65-width)<.0001);
        count++;
        if(cm!==undefined)moved++;
        if(width<1.65)compact++;
      }
    }
    assert.equal(placed.size,markers.length);
    disposeGroup(group);
  }
  assert.deepEqual([count,moved,compact,high],[1257,407,300,30]);
});
