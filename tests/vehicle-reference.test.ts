/** Evaluate the shipped mesh, including the public animation hierarchy.
 * Millimetre dimensional sources are listed in docs/reference/coachwork.md.
 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3, DoubleSide, Mesh, Raycaster, Vector3} from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';
import {register,type PoseName} from '../scripts/review/registration';

const reference = {
  momentumFWD: {
    axle:2579, front:2119.5, tail:1930.5, width:1988, height:1400, frontTyre:610, rearTyre:610,
    frontTrack:1550, rearTrack:1490, minBody:60,
  },
  aeroFormula: {
    axle:3600, front:3141, tail:2475, width:2000, height:1142, frontTyre:720, rearTyre:720,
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

// Project the same packed triangles as the replay. Bounds for landmarks
// are in pixels in the registered, cropped photographs, not CSS pixels.
function projection(meshes:Mesh[],view:PoseName,part:string,inside:(p:Vector3)=>boolean){
  const {pixel}=register(view);
  const point=new Vector3(),bounds=new Box3(),screen=new Vector3();
  for(const m of meshes){
    if(m.name!==part)continue;
    const position=m.geometry.getAttribute('position');
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld);
      if(!inside(point))continue;
      const [u,v]=pixel(point);
      bounds.expandByPoint(screen.set(u,v,0));
    }
  }
  assert.ok(!bounds.isEmpty(),'Missing '+part+' in '+view);
  return bounds;
}

function marker(value:number,target:number,tolerance:number,part:string){
  assert.ok(Math.abs(value-target)<=tolerance,
    part+' projected to '+value.toFixed(1)+' px, expected '+target+' ± '+tolerance+' px');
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
        if(o instanceof Mesh && o.layers.isEnabled(0))visible.push(o);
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
        // Check material overlap through each complete mounting stack.
        // The original open prongs did not reach the top of the aerofoil.
        const bracket=visible.filter(m=>m.name==='Exterior-Carbon'||m.name==='Exterior-Lacquer');
        const materials=new Set(bracket.flatMap(m=>m.material));
        const was=new Map(Array.from(materials,m=>[m,m.side] as const));
        for(const material of materials)material.side=DoubleSide;
        try{
          for(const sign of [-1,1]){
            const fromAbove=(z:number)=>new Raycaster(new Vector3(sign*.453,1.4,z),new Vector3(0,-1,0))
              .intersectObjects(bracket,false).map(hit=>hit.point.y);
            const front=fromAbove(2.094);
            check(front[0]*1000,1181,'Top of hook',3);
            const foot=fromAbove(2.153).filter(y=>y>.8&&y<.855);
            // The sole of the shoe is embedded in the rear deck.
            assert.equal(foot.length,3);
            check((foot[1]-foot[2])*1000,6,'Shoe penetration',1.5);
            const layers=fromAbove(2.201).filter(y=>y>1.08);
            assert.equal(layers.length,6);
            check((layers[1]-layers[2])*1000,5,'Hook to pad overlap',1.5);
            check((layers[3]-layers[4])*1000,2,'Pad to wing overlap',1);
          }
        }finally{for(const [material,side] of was)material.side=side}
        const exit=projection(visible,'gt-race','Exterior-Void',
          p=>p.x<-.68&&p.z<-.351&&p.z>-.906&&p.y>.284&&p.y<.719);
        marker(exit.min.x,232,6,'Leading edge of front extraction channel');
        marker(exit.max.y,191,6,'Bottom of front extraction channel');
        const blink=projection(visible,'gt-race','Coachwork-Mirror',p=>p.x<-.66);
        marker(blink.max.x,374,6,'Mirror trailing edge');
        const lamp=projection(visible,'gt-race','Exterior-Lamp',p=>p.x<-.5);
        marker(lamp.max.x,117,8,'Headlight return over the front fender');
        const front=projection(visible,'gt-front','Exterior-Lamp',p=>p.x<-.5);
        marker(front.min.x,515,7,'Headlight inner edge');
        marker(front.max.x,567,6,'Headlight outer edge');
        // At a grazing angle the panel behind the digits used to pull
        // forward by a full screen pixel, obscuring the black number.
        const panel=visible.find(m=>m.name==='Coachwork-Pin')!;
        assert.ok(!Array.isArray(panel.material));
        assert.equal(panel.material.polygonOffsetFactor,0);
        const glass=measure(visible.filter(m=>m.name==='Exterior-Window'));
        check(glass.max.y*1000,1213,'top of glass',3);
        const roof=measure(visible.filter(m=>m.name==='Exterior-Lacquer'));
        check(roof.max.y*1000,1238,'roof skin');
        // At the two front corners a top-down decal ray can miss the
        // curved roof and hit the cabin floor through the clear glazing.
        const stripe=visible.find(m=>m.name==='Coachwork-Flash')!;
        const at=new Vector3(),sides=new Set<number>();
        for(let i=0;i<stripe.geometry.attributes.position.count;i++){
          stripe.getVertexPosition(i,at).applyMatrix4(stripe.matrixWorld);
          if(Math.abs(at.x)>.58||Math.abs(at.x)<.34||at.z<.31||at.z>.94)continue;
          assert.ok(at.y>1.11,'roof marking projected through the windscreen');
          sides.add(Math.sign(at.x));
        }
        assert.equal(sides.size,2);
        // Sample above the inboard edges of both wheel wells, where a
        // hidden liner previously broke through the curved bonnet surface.
        for(const side of [-1,1])for(const x of [.522,.556,.603,.64]){
          const ray=new Raycaster(new Vector3(x*side,2,fl.z),new Vector3(0,-1,0));
          const hit=ray.intersectObjects(visible,false)[0];
          assert.ok(hit?.object.name.match(/-(Lacquer|Flash|Pin)$/),'bonnet pierced by '+hit?.object.name);
        }
      }else if(profile.id==='aeroFormula'){
        const glass=projection(visible,'formula-front','Coachwork-Mirror',p=>p.x<0);
        marker((glass.max.x+glass.min.x)/2,440,5,'Formula mirror centre, front');
        marker((glass.max.y+glass.min.y)/2,89,4,'Formula mirror height');
        const housing=projection(visible,'formula-side','Coachwork-Mirror',p=>p.x<0);
        marker((housing.max.x+housing.min.x)/2,616,12,'Formula mirror in profile');
        const wing=projection(visible,'formula-side','Coachwork-Carbon',p=>p.z< -2.78);
        marker(wing.min.x,146,8,'Inboard leading edge');
        const tail=projection(visible,'formula-side','Coachwork-Ruby',p=>p.x<-.4&&p.z>2.25);
        marker(tail.max.x,1245,6,'Rear light housing');
        const crown=projection(visible,'formula-side','HaloArch-Carbon',
          p=>p.x<-.02&&p.x>-.33&&p.y>.8&&p.z>-.9&&p.z<-.05);
        marker(crown.min.y,121,6,'Halo crown');
        const nose=projection(visible,'formula-front','Coachwork-Lacquer',
          p=>Math.abs(p.x)<.192&&p.z< -1.77&&p.z> -1.83);
        marker(nose.max.x-nose.min.x,65,6,'Nose width at front axle');
        check(car.driverEye.y*1000,776,'Formula eye height');
        // At each rear cooling exit the sight line must run 170 mm into
        // the lining. The sill and curved shoulder must remain intact.
        for(const sign of [-1,1]){
          const duct=(x:number,y:number)=>new Raycaster(new Vector3(sign*x,y,3.15),new Vector3(0,0,-1))
            .intersectObjects(visible,false)[0];
          const core=duct(.19,.58);
          assert.equal(core?.object.name,'Coachwork-Void');
          check(core.point.z*1000,1762,'Recessed cooling outlet',4);
          const lip=duct(.19,.637);
          assert.equal(lip?.object.name,'Coachwork-Lacquer');
          check(lip.point.z*1000,1888,'Cooling shoulder',5);
        }
        // The beam planes should clear the exhaust. Trace three rays
        // through its 112 mm bore to the recessed end of the dark liner.
        for(const x of [-.042,0,.042]){
          const ray=new Raycaster(new Vector3(x,.472,3.15),new Vector3(0,0,-1));
          const hit=ray.intersectObjects(visible,false)[0];
          assert.equal(hit?.object.name,'Coachwork-Void','Exhaust bore occluded');
          check(hit.point.z*1000,2206,'Exhaust liner',3);
        }
        for(const end of ['front','rear'])for(const sign of [-1,1]){
          const wheel=car.group.getObjectByName(end+(sign<0?'-left':'-right')+'-wheel')!;
          const axis=wheel.getWorldPosition(new Vector3());
          const from=axis.clone().add(new Vector3(.5*sign,.128,0));
          const ray=new Raycaster(from,new Vector3(-sign,0,0));
          const hit=ray.intersectObject(wheel,true)[0];
          assert.ok(hit?.object.name.endsWith('-RimCover'));
          const n=hit.face!.normal.clone().transformDirection(hit.object.matrixWorld);
          assert.ok(sign*n.x>.94,'Wheel cover faces inwards');
        }
        const halo=measure(visible.filter(m=>m.name==='HaloPost-Carbon'));
        check(-halo.min.z*1000,909,'front of halo mount');
        check(-halo.max.z*1000,736,'aft edge of swept centre post');
        assert.ok(halo.min.y>.54 && halo.max.y<.99);
        const frontWing=measure(visible.filter(m=>m.name==='Coachwork-Carbon'));
        check(frontWing.getSize(new Vector3()).x*1000,2000,'front wing span',3);
        // Follow the actual pressure probe with a ray from the seated
        // eye. It should vanish with the central support only in Driver.
        const aim=new Raycaster(car.driverEye,new Vector3(0,-2.25,-18).normalize());
        const pitot=visible.find(m=>m.name==='HaloPost-RaceSteel');
        assert.ok(pitot&&aim.intersectObject(pitot).length>0,'pressure probe missing');
        const arch=car.group.getObjectByName('HaloArch')!;
        assert.ok(arch&&arch.children.some(m=>m.layers.isEnabled(1)));
        car.setHalo?.(false);
        for(const [driver,onboard] of [[true,false],[false,false],[true,true],[true,false]]){
          car.setPose(0,0,0,driver,true,onboard);
          car.group.updateMatrixWorld(true);
          const rendered:Mesh[]=[];
          car.group.traverseVisible(o=>{if(o instanceof Mesh&&o.layers.isEnabled(0))rendered.push(o)});
          assert.equal(rendered.includes(pitot),!driver);
          assert.equal(arch.visible,!driver);
          assert.equal(rendered.some(m=>m.parent===arch),!driver);
          if(driver&&!onboard)assert.equal(aim.intersectObjects(rendered,false).length,0,'blocked centre');
        }
        car.setHalo?.(true);
        assert.ok(pitot.parent!.visible&&arch.visible);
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
