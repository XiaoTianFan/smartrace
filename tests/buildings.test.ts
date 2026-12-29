import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {loadModel,disposeGroup} from '../src/three/assets';
import {mapWindows} from '../src/three/windowBay';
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
    let faces=0;
    root.traverse(node=>{
      if(!(node instanceof T.Mesh)||node.name.split('-')[0]!=='Glass')return;
      const g=node.geometry as T.BufferGeometry;
      const count=g.index!.count;
      const panes=mapWindows(g);
      const p=g.attributes.position,b=g.attributes.windowBay;
      assert.equal(count,g.index!.count);
      let mapped=0;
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
        assert.equal(Math.max(...v)-Math.min(...v),1);
      }
      assert.equal(mapped,panes);
      faces+=mapped;
    });
    if(faces)layouts++;
    if(track.id==='mont-tremblant-gp')assert.equal(faces,0);
    if(track.id==='cota-gp')assert(faces>=400);
    disposeGroup(root);
  }
  assert.equal(layouts,16);
});

test('signs retain the braking station, face upstream and leave space at both edges',()=>{
  let count=0,moved=0,compact=0;
  for(const track of tracks)for(const direction of ['forward','reverse'] as const){
    const group=new T.Group();
    const markers=buildDistanceBoards(track,buildTrackGeometry(track,direction));
    assert.deepEqual(placeBoards(group,track.id,markers),[]);
    assert(group.children.length<=3);
    for(const obj of group.children){
      assert(obj instanceof T.InstancedMesh);
      for(let i=0;i<obj.count;i++){
        const marker=markers.find(m=>m.id===obj.userData.ids[i])!;
        const r=marker.road;
        const cm=(spaces as Record<string,Record<string,number>>)[track.id]?.[marker.id];
        const {width,offset}=fitBoard(cm);
        const m=new T.Matrix4();
        obj.getMatrixAt(i,m);
        const pos=new T.Vector3().setFromMatrixPosition(m);
        const delta=(pos.x-r.x)*r.tangentX-(pos.z+r.y)*r.tangentY;
        const normal=new T.Vector3(0,0,1).transformDirection(m);
        assert(Math.abs(delta)<.001);
        assert(normal.x*r.tangentX-normal.z*r.tangentY<-.99999);
        assert(offset-width/2>=.15);
        assert(offset+width/2<=(cm??600)/100-.119);
        assert(Math.abs(new T.Vector3().setFromMatrixColumn(m,0).length()*1.65-width)<.0001);
        count++;
        if(cm!==undefined)moved++;
        if(width<1.65)compact++;
      }
    }
    disposeGroup(group);
  }
  assert.deepEqual([count,moved,compact],[487,75,19]);
});
