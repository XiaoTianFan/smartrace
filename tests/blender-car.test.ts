import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Matrix4,Mesh,Vector3} from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';

const widths:Record<string,[number,number]>={
  aeroFormula:[.302,.372],touringRWD:[.282,.282],momentumFWD:[.225,.225],
};

test('compressed tyre shells keep axle width, rolling radius and continuous tread UVs',async()=>{
  for(const profile of vehicleProfiles){
    const asset=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(asset).buffer);
    car.setPose(0,0,0,true);
    car.group.updateMatrixWorld(true);
    const frame=car.group.getObjectByName('Frame')!;
    const toFrame=new Matrix4().copy(frame.matrixWorld).invert();
    let count=0;
    car.group.traverse(mesh=>{
      if(!(mesh instanceof Mesh)||mesh.material.name!=='Tyre')return;
      count++;
      const axle=mesh.parent!.name;
      assert.match(axle,/^(front|rear)-(left|right)-wheel$/);
      const width=widths[profile.id][axle.startsWith('front')?0:1];
      assert.equal(mesh.material.map.name,'tread');
      const geometry=mesh.geometry;
      const uv=geometry.attributes.uv,indices=geometry.index!.array;
      for(let j=0;j<indices.length;j+=3){
        const a=uv.getX(indices[j]),b=uv.getX(indices[j+1]),c=uv.getX(indices[j+2]);
        assert.ok(Math.max(a,b,c)-Math.min(a,b,c)<.014,'texture crosses a UV seam');
      }
      const bounds=new Box3();
      const point=new Vector3(),position=geometry.attributes.position;
      const transform=new Matrix4().multiplyMatrices(toFrame,mesh.matrixWorld);
      for(let j=0;j<position.count;j++)bounds.expandByPoint(point.fromBufferAttribute(position,j).applyMatrix4(transform));
      const size=bounds.getSize(point);
      assert.ok(Math.abs(size.x-width)<.001,profile.id+' '+axle+' width '+size.x);
      assert.ok(Math.abs(size.y-2*car.wheelRadiusM)<.002);
      assert.ok(Math.abs(size.z-2*car.wheelRadiusM)<.002);
      assert.ok(Math.abs(bounds.min.y)<.002,'tyre contact plane');
      const center=bounds.getCenter(point);
      assert.ok(Math.abs(Math.abs(center.z)-frame.userData.wheelbase/2)<.001);
      assert.ok(Math.abs(Math.abs(center.x)+width/2+.012-frame.userData.width/2)<.001);
    });
    assert.equal(count,4);
    car.dispose();
  }
});

test('the fitted suit clears the wheel, gloves and sleeves through a full steering cycle',async()=>{
  for(const profile of vehicleProfiles){
    const asset=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(asset).buffer);
    try{
      const suit=car.group.getObjectByName('LapSuit');
      assert.equal(suit?.parent?.name,'Interior');
      car.setPose(0,0,0,true);
      car.group.updateMatrixWorld(true);
      const point=new Vector3(),upper:Mesh[]=[];
      let top=-Infinity;
      suit!.traverse(mesh=>{
        if(!(mesh instanceof Mesh))return;
        for(let i=0;i<mesh.geometry.attributes.position.count;i++)
          top=Math.max(top,mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y);
      });
      assert.ok(Number.isFinite(top));
      car.group.traverse(mesh=>{
        if(mesh instanceof Mesh&&/^(Sleeve|Hand|Steering|Column)/.test(mesh.parent?.name??''))upper.push(mesh);
      });
      assert.ok(upper.length);
      let bottom=Infinity;
      // After each half-turn the hands swap grips. Include both the
      // non-release pose and the complete animation with its finger morphs.
      for(const release of [false,true])for(let angle=-180;angle<=180;angle+=4){
        car.setPose(0,angle*Math.PI/180,0,true,release);
        car.group.updateMatrixWorld(true);
        for(const mesh of upper){
          for(let i=0;i<mesh.geometry.attributes.position.count;i++){
            const y=mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y;
            bottom=Math.min(bottom,y);
          }
        }
      }
      console.log('Minimum vertical separation (mm)',profile.id,((bottom-top)*1000).toFixed(1));
      assert.ok(bottom-top>.01,profile.id+' cockpit overlap');
      car.setPose(0,0,0,false);
      assert.equal(suit!.parent!.visible,false);
    }finally{car.dispose()}
  }
});

test('the glass pass shares the original window mesh and stays out of exterior views',async()=>{
  for(const profile of vehicleProfiles){
    const bytes=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(bytes).buffer);
    try{
      const outside=car.group.getObjectByName('Exterior-Window');
      const inside=car.group.getObjectByName('Windscreen');
      if(profile.id==='aeroFormula'){
        assert.ok(!inside&&!outside);
        continue;
      }
      assert.ok(outside instanceof Mesh&&inside instanceof Mesh);
      assert.equal(inside.geometry,outside.geometry);
      assert.equal(inside.material.depthWrite,false);
      assert.equal(inside.material.uniforms.cabinReflection.value.name,'glass-'+profile.id);
      assert.equal(inside.parent?.name,'Interior');
      for(const driver of [true,false,true]){
        car.setPose(0,.36,0,driver);
        car.group.updateMatrixWorld(true);
        assert.ok(inside.matrixWorld.elements.every((x,i)=>Math.abs(x-outside.matrixWorld.elements[i])<1e-6));
        assert.equal(inside.parent!.visible,driver);
        assert.equal(outside.parent!.visible,!driver);
      }
    }finally{car.dispose()}
  }
});
