import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {apertures,focusDistance,focalLength,imageCount,lensSample,plateSize} from '../src/three/lens';

test('sensor crops and lens length preserve the inspection framing in either orientation',()=>{
  for(const [width,height] of [[390,844],[1280,720],[750,750],[1024,372],[334,939]]){
    const ratio=width/height,p=plateSize(ratio);
    assert.ok(p.width>0&&p.height>0&&Math.max(p.width,p.height)<=1920);
    assert.ok(p.width*p.height<=1920*1080+1920);
    assert.ok(Math.abs(p.width/p.height-ratio)<.002);
  }
  assert.deepEqual(plateSize(16/9),{width:1920,height:1080});
  assert.deepEqual(plateSize(9/16),{width:1080,height:1920});
  assert.deepEqual(plateSize(16/9,512),{width:512,height:288});
  const lens=new PerspectiveCamera(18,16/9,.03,2500);
  lens.filmGauge=36;
  assert.ok(Math.abs(focalLength(lens)-lens.getFocalLength())<1.e-9);
  lens.zoom=2;assert.ok(Math.abs(focalLength(lens)-2*lens.getFocalLength())<1.e-9);
});

test('the focus plane stays registered to within half a pixel and every aperture is centred',()=>{
  const origin=new Vector3(-162.4,48.7,280),target=new Vector3(-161.2,46.1,270.4);
  for(const aspect of [16/9,.51]){
    const base=new PerspectiveCamera(18,aspect,1.3,2500);
    base.position.copy(origin);
    base.up.set(-.08,1,.07).normalize();
    base.lookAt(target);base.updateMatrixWorld(true);
    base.focus=focusDistance(base,target);
    const axis=new Vector3(1,0,0).applyQuaternion(base.quaternion);
    const point=target.clone().addScaledVector(axis,.27);
    const anchor=point.clone().project(base),copy=base.projectionMatrix.clone();
    const camera=base.clone();
    const {width,height}=plateSize(aspect);
    const radii:number[]=[];
    for(const aperture of apertures){
      const n=imageCount(aperture);
      const centroid=new Vector3();
      const pixel=[0,0];
      let square=0;
      assert.equal(n%2,0);
      for(let i=0;i<n;i++){
        lensSample(base,camera,i,n,width,height,aperture);
        assert.ok(camera.quaternion.equals(base.quaternion));
        centroid.add(camera.position);
        const incoming=point.clone().project(camera);
        const dx=(incoming.x-anchor.x)*width*.5,dy=(incoming.y-anchor.y)*height*.5;
        assert.ok(Math.abs(dx)<=.500001&&Math.abs(dy)<=.500001);
        pixel[0]+=dx;pixel[1]+=dy;
        assert.ok(incoming.unproject(camera).distanceTo(point)<1e-8);
        const offset=camera.position.distanceTo(origin);
        assert.ok(offset<=focalLength(base)*.0005/aperture);
        // A far point should defocus by the projected radius of the entrance pupil.
        const distant=origin.clone().lerp(target,4);
        const far=distant.clone().project(camera).sub(distant.clone().project(base));
        const blur=Math.hypot(far.x*width*.5-dx,far.y*height*.5-dy);
        square+=blur*blur;
      }
      assert.ok(centroid.divideScalar(n).distanceTo(origin)<1.e-9);
      assert.ok(Math.hypot(...pixel)<1.e-8);
      radii.push(Math.sqrt(square/n));
    }
    assert.ok(Math.abs(radii[0]/radii[1]-2)<.002);
    assert.ok(Math.abs(radii[0]/radii[2]-11/2.8)<.002);
    assert.ok(origin.equals(base.position)&&base.projectionMatrix.equals(copy));
  }
});
