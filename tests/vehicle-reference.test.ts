/** Evaluate the shipped mesh, including the public animation hierarchy.
 * Millimetre dimensional sources are listed in docs/reference/coachwork.md.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3, Mesh, Raycaster, Vector3} from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';

const reference = {
  momentumFWD: {
    axle:2579, front:2119.5, tail:1930.5, width:1988, height:1400, frontTyre:610, rearTyre:610,
    frontTrack:1550, rearTrack:1490, minBody:60,
  },
  aeroFormula: {
    axle:3600, front:2997, tail:2565, width:2000, height:1142, frontTyre:720, rearTyre:720,
    frontTrack:1670, rearTrack:1570, minBody:18,
  },
  touringRWD: {
    axle:2630, front:2285.5, tail:2460, width:2049, height:1238, frontTyre:680, rearTyre:705,
    frontTrack:1719, rearTrack:1696, minBody:36,
  },
};
function check(mm:number, expected:number, label:string, error=2) {
  assert.ok(Number.isFinite(mm)&&Math.abs(mm-expected)<=error,
    label+' was '+mm.toFixed(2)+' mm, expected '+expected+' ± '+error+' mm');
}
function measure(meshes:Mesh[]){
  const result=new Box3();
  for(const m of meshes)result.union(new Box3().setFromObject(m,true));
  return result;
}

for(const profile of vehicleProfiles){
  test(profile.id+' has grounded wheels and keeps its authored dimensions in replay',async()=>{
    const raw=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(raw).buffer);
    try{
      car.setPose(0,0,0,false);
      car.group.updateMatrixWorld(true);
      const frame=car.group.getObjectByName('Frame')!;
      assert.deepEqual(frame.scale.toArray(),[1,1,1]);
      assert.equal(frame.userData.fabricRepeat,65535/512);
      let restored=0;
      car.group.traverse(o=>{
        if(!(o instanceof Mesh)||o.layers.isEnabled(1))return;
        assert.equal(o.geometry.getAttribute('_ambient'),undefined);
        if(!o.geometry.getAttribute('color'))return;
        if(o.material.name==='Lacquer'){
          assert.ok(o.material.vertexColors,'missing baked shading on '+o.name);
          restored++;
        }
        if(o.material.name==='Carbon'||o.material.name==='Knit'){
          assert.equal(o.material.map.repeat.x,frame.userData.fabricRepeat);
          assert.equal(o.material.map.repeat.y,frame.userData.fabricRepeat);
        }
      });
      assert.ok(restored>0);
      const visible:Mesh[]=[];
      car.group.traverseVisible(o=>{
        if(o instanceof Mesh && o.layers.isEnabled(0) && o.name!=='contact')visible.push(o);
      });
      const boxes=['front-left','front-right','rear-left','rear-right'].map(wheel=>{
        const tyre=visible.filter(m=>m.name===wheel+'-wheel-Tyre');
        assert.equal(tyre.length,1);
        const b=measure(tyre);
        check(b.min.y*1000,0,wheel+' contact patch');
        return b;
      });
      const body=measure(visible.filter(m=>!m.parent?.name.match(/^(front|rear)-/)));
      const full=measure(visible);
      assert.ok(full.min.y>=-.002,'geometry below road');
      assert.ok(body.min.y>.018,'body below ride height');
      const ref=reference[profile.id as keyof typeof reference];
      assert.ok(ref,'missing car dimensions for '+profile.id);
      assert.ok(body.min.y*1000>=ref.minBody,'body below expected clearance');
      const [fl,fr,rl,rr]=boxes.map(b=>b.getCenter(new Vector3()));
      check((rl.z-fl.z)*1000,ref.axle,'left wheelbase');
      check((rr.z-fr.z)*1000,ref.axle,'right wheelbase');
      check((fr.x-fl.x)*1000,ref.frontTrack,'front track');
      check((rr.x-rl.x)*1000,ref.rearTrack,'rear track');
      for(const [i,b] of boxes.entries()){
        const size=b.getSize(new Vector3());
        check(size.y*1000,i<2?ref.frontTyre:ref.rearTyre,'diameter');
        check(size.z*1000,size.y*1000,'roundness',.5);
      }
      check(-body.min.z*1000,ref.front,'leading edge');
      check(body.max.z*1000,ref.tail,'trailing edge');
      check((full.max.x-full.min.x)*1000,ref.width,'overall width',3);
      check(body.max.y*1000,ref.height,'height',3);

      if(profile.id==='touringRWD'){
        const glass=measure(visible.filter(m=>m.name==='Exterior-Window'));
        check(glass.max.y*1000,1213,'top of glass',3);
        const roof=measure(visible.filter(m=>m.name==='Exterior-Lacquer'));
        check(roof.max.y*1000,1238,'roof skin');
        // Sample above the inboard edges of both wheel wells, where a
        // hidden liner previously broke through the curved bonnet surface.
        for(const side of [-1,1])for(const x of [.522,.556,.603,.64]){
          const ray=new Raycaster(new Vector3(x*side,2,fl.z),new Vector3(0,-1,0));
          const hit=ray.intersectObjects(visible,false)[0];
          assert.ok(hit?.object.name.match(/-(Lacquer|Flash|Pin)$/),'bonnet pierced by '+hit?.object.name);
        }
      }else if(profile.id==='aeroFormula'){
        const halo=measure(visible.filter(m=>m.name==='HaloPost-Carbon'));
        check(-halo.min.z*1000,909,'front of halo mount');
        check(-halo.max.z*1000,736,'aft edge of swept centre post');
        assert.ok(halo.min.y>.54 && halo.max.y<.99);
        const frontWing=measure(visible.filter(m=>m.name==='Coachwork-Carbon'));
        check(frontWing.getSize(new Vector3()).x*1000,2000,'front wing span',3);
      }else{
        const glass=measure(visible.filter(m=>m.name==='Exterior-Window'));
        check(glass.max.y*1000,1319,'windscreen header');
        check(glass.min.y*1000,856,'windscreen foot');
        const shell=measure(visible.filter(m=>m.name==='Exterior-Lacquer'));
        check(shell.max.y*1000,1364,'roof skin');
        check(shell.getSize(new Vector3()).x*1000,1798,'shoulder width',4);
        const wingMirrors=measure(visible.filter(m=>m.name==='Coachwork-Mirror'));
        check(wingMirrors.getCenter(new Vector3()).y*1000,946,'centre of mirror glass');
      }
    }finally{
      car.dispose();
    }
  });
}
