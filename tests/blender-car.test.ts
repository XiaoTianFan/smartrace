import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Matrix4,Mesh,MeshBasicMaterial,Vector3} from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';

const widths:Record<string,[number,number]>={
  aeroFormula:[.305,.405],touringRWD:[.325,.325],momentumFWD:[.200,.200],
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
      const front=axle.startsWith('front');
      const radius=front?car.wheelRadiusM:(car.rearRadiusM??car.wheelRadiusM);
      assert.ok(Math.abs(size.y-2*radius)<.002);
      assert.ok(Math.abs(size.z-2*radius)<.002);
      assert.ok(Math.abs(bounds.min.y)<.002,'tyre contact plane');
      const center=bounds.getCenter(point);
      assert.ok(Math.abs(Math.abs(center.z)-frame.userData.wheelbase/2)<.001);
      const axleWidth=frame.userData.axleWidths?.[front?0:1]??frame.userData.width-width-.024;
      assert.ok(Math.abs(Math.abs(center.x)-axleWidth/2)<.001);
    });
    assert.equal(count,4);
    car.dispose();
  }
});

test('only the cockpit consumes a live mirror feed and the Formula driver sees both mirrors',async()=>{
  for(const profile of vehicleProfiles){
    const data=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(data).buffer);
    try{
      const pane=car.group.getObjectByName('Coachwork-Mirror') as Mesh;
      for(const driver of [false,true,false,true]){
        car.setPose(0,0,0,driver);
        car.group.updateMatrixWorld(true);
        assert.ok(!Array.isArray(pane.material));
        if(driver){
          assert.ok(pane.material instanceof MeshBasicMaterial&&pane.material.map?.isRenderTargetTexture);
        }else assert.equal(pane.material.name,'Mirror');
      }
      if(profile.id!=='aeroFormula')continue;
      const p=new Vector3(),vertices=pane.geometry.attributes.position;
      const x=new Vector3(1,0,0),z=new Vector3(0,-3.36,-18).normalize();
      // The mirrors sit at the edges of the normal view. Counting mesh
      // vertices overweights the many bevel vertices on the four corners.
      // Check actual glass coverage in the default and wide driver lenses.
      for(const fov of [59,73])for(const side of [-1,1]){
        const horizontal=Math.tan(fov*Math.PI/360)*16/9;
        let lo=Infinity,hi=-Infinity;
        for(let i=0;i<vertices.count;i++){
          p.fromBufferAttribute(vertices,i).applyMatrix4(pane.matrixWorld).sub(car.driverEye);
          const u=side*p.dot(x)/(p.dot(z)*horizontal);
          if(u>0){lo=Math.min(lo,u);hi=Math.max(hi,u)}
        }
        const seen=Math.min(1,hi)-lo;
        assert.ok(lo>.5&&seen/2>=(fov===59?.07:.165),'insufficient mirror width at '+fov);
        if(fov===73)assert.ok(seen/(hi-lo)>.85,'wide lens should show the mirror face');
      }
    }finally{car.dispose()}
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
        if(mesh instanceof Mesh&&/^(Sleeve|UpperArm|Hand|Steering|Column)/.test(mesh.parent?.name??''))upper.push(mesh);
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
