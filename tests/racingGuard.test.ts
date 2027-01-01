import {test} from 'node:test';
import assert from 'node:assert/strict';
import {edgeContacts,packGuide,racingOffsets} from '../src/model/racingSpline';
import type {OrientedTrackGeometry} from '../src/model/schema';

// A shallow intrusion halfway between metre stations. The controls and
// coarse stations fit, but the uncorrected half-metre trajectory does not.
function road(step:number):OrientedTrackGeometry{
  const lengthM=480;
  const radius=lengthM/(2*Math.PI);
  return {direction:'forward',lengthM,corners:[],
    samples:Array.from({length:lengthM/step},(_,index)=>{
      const s=index*step,progress=s/lengthM,a=2*Math.PI*progress;
      const c=Math.cos(a),d=Math.sin(a);
      return {index,progress,canonicalSM:s,trackSM:s,x:radius*c,y:radius*d,elevationM:0,
        widthLeftM:6,widthRightM:6,bankRad:0,tangentX:-d,tangentY:c,normalX:-c,normalY:-d};
    })};
}

test('a stock racing line clears an edge between metre stations on the same control polygon',()=>{
  const coarse=road(1),dense=road(.5),margin=1.25;
  const spline=packGuide('oval','forward',new Float64Array(96).fill(3));
  const sample=(r:OrientedTrackGeometry)=>racingOffsets(spline,coarse,r,
    r.samples.map(p=>p.widthLeftM-margin),r.samples.map(p=>p.widthRightM-margin),undefined,dense);
  const legal=sample(coarse),before=sample(dense);
  for(const contact of [201,959]){
    const knot=dense.samples[contact];
    knot.widthLeftM=before[contact]+margin-.006;
    const adjusted=sample(coarse),after=sample(dense);
    assert(after[contact]+margin<knot.widthLeftM);
    assert(adjusted.some((v,i)=>v<legal[i]-.005));
    assert.equal(adjusted[250],legal[250]);
    for(let i=0;i<adjusted.length;i++)assert(Math.abs(adjusted[i]-after[2*i])<1e-9);
    knot.widthLeftM=6;
  }
});

test('a width vertex between half-metre samples guards both directions and the lap seam',()=>{
  for(const direction of ['forward','reverse'] as const){
    const coarse=road(1),dense=road(.5),margin=1.25;
    const spline=packGuide('oval',direction,new Float64Array(96).fill(3));
    const sample=(r:OrientedTrackGeometry,widths?:{u:number;widthLeftM:number;widthRightM:number}[])=>racingOffsets(
      spline,coarse,r,r.samples.map(p=>p.widthLeftM-margin),r.samples.map(p=>p.widthRightM-margin),
      undefined,dense,widths);
    const original=sample(dense);
    for(const i of [201,959]){
      const progress=(i+.5)/dense.samples.length;
      const width=(original[i]+original[(i+1)%original.length])*.5+margin-.008;
      const vertex=direction==='forward'?{u:progress,widthLeftM:width,widthRightM:6}
        :{u:1-progress,widthLeftM:6,widthRightM:width};
      assert.equal(edgeContacts([vertex],direction,original,margin),1);
      const fixed=sample(dense,[vertex]),single=sample(coarse,[vertex]);
      assert.equal(edgeContacts([vertex],direction,fixed,margin),0);
      assert(fixed[i]<original[i]-.008);
      assert.equal(fixed[510],original[510]);
      single.forEach((v,j)=>assert(Math.abs(v-fixed[2*j])<1e-9));
    }
  }
});
