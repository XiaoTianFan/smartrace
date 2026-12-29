import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {InstancedMesh, Mesh, Raycaster, Vector3} from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';

// Positions are on the 140 × 85 mm LCD plane before the local scale.
// Include the lower centre, where an oversized steering boss can mask
// both pedal bars even when the speed and steering figures are clear.
const readouts=[
  [-48,23],[-23,23],[0,23],[41,23],
  ...[-18,-32].flatMap(y=>[-57,-34,0,34,57].map(x=>[x,y])),
];

for(const profile of vehicleProfiles)test(profile.id+' instrument mounts and clear driver sightlines',async()=>{
  const bytes=Uint8Array.from(readFileSync('public/drive/models/'+profile.id+'.glb'));
  const car=await loadVehicle(profile,bytes.buffer);
  try{
    car.setPose(0,0,0,true);
    car.group.updateMatrixWorld(true);
    const formula=profile.id==='aeroFormula';
    const panel=car.group.getObjectByName('LCD')!;
    const row=car.group.getObjectByName('pedal-feedback') as InstancedMesh;
    assert.equal(panel.parent?.name,formula?'Steering':'DashLeds');
    assert.equal(row.parent,panel.parent);
    assert.equal(row.count,15);
    const initial=panel.matrixWorld.clone();
    if(!formula){
      const side=car.group.getObjectByName('console-feedback') as InstancedMesh;
      assert.equal(side.parent,panel.parent);
      assert.equal(side.count,15);
      const [half,high]=row.parent!.userData.panel;
      assert.ok(Math.abs(half-panel.scale.x*.07)<.0001);
      assert.ok(Math.abs(high-panel.scale.y*.0425)<.0001);
    }
    const ray=new Raycaster(),objects:Mesh[]=[];
    car.group.traverseVisible(object=>{
      if(object instanceof Mesh&&object.layers.isEnabled(0)&&!object.name.endsWith('-feedback'))objects.push(object);
    });
    for(const [x,y] of readouts){
      const target=panel.localToWorld(new Vector3(x/1000,y/1000,.0013));
      ray.far=target.distanceTo(car.driverEye)-.0007;
      ray.set(car.driverEye,target.sub(car.driverEye).normalize());
      const hit=ray.intersectObjects(objects,false)[0];
      assert.ok(!hit,`${hit?.object.name} blocks LCD at ${x},${y} mm`);
    }
    // A natural hand crossing during turn-in must not drag a fixed cluster.
    for(const angle of [-1.1,.7,1.9,0]){
      car.setPose(angle/14,angle,0,true);
      car.group.updateMatrixWorld(true);
      assert.equal(panel.matrixWorld.equals(initial),!formula||angle===0);
    }
  }finally{car.dispose()}
});
