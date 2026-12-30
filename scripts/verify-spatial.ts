import {searchIdentity} from './search-identity';
import type {OptimizationCatalogRecord} from '../src/model/optimizationCatalog';
import {optimizationResolutionIsStable} from '../src/model/optimizer';
import {unpackGuide} from '../src/model/racingSpline';
import type {LineSetup} from '../src/model/schema';

const positive=(n:number)=>n>0&&Number.isFinite(n);
const count=(n:number)=>n>=0&&Number.isSafeInteger(n);

/** These checks run on every production build. The solver and qualifying
 * source files stay in the authoring environment. */
export function verifySpatial(r:OptimizationCatalogRecord,length:number,bad:(reason:string)=>void) {
  const p=r.search.spatial;
  if(!p){bad('missing spatial search proof.');return;}
  const current=searchIdentity(r.trackId,r.direction);
  if(!/^[a-f0-9]{64}$/.test(p.authoringId)||(current&&p.authoringId!==current))
    bad('the search was generated with different inputs.');
  if(!count(p.knots)||p.collocation!==2*p.knots||!positive(p.stepM)||Math.abs(p.stepM*p.knots-length)>.001||
    !positive(p.paddingM)||p.paddingM<.25||!count(p.warmIterations)||!p.warmIterations||
    !Number.isFinite(p.penaltyS)||p.penaltyS<0||!p.source)bad('invalid spatial grid or search metadata.');
  const validateGuide=(setup:LineSetup|undefined)=>{
    const spline=setup?.spline;
    if(!spline||spline.trackId!==r.trackId||spline.direction!==r.direction||setup?.direction!==r.direction){
      bad('the saved racing spline must belong to this layout and direction.');return;
    }
    try{
      if(unpackGuide(spline,length).length!==p.knots)bad('racing spline has the wrong knot count.');
    }catch{bad('racing spline is malformed.');}
    if((setup.gripScale??1)!==1||setup.global?.brakeUtilization!==1||setup.global?.throttleUtilization!==1)
      bad('the published line must use stock grip and pedal limits.');
  };
  validateGuide(r.setup);
  const trials=p.contenders;
  if(!Array.isArray(trials)||trials.length!==5||trials.some(t=>
      !t||!count(t.iterations)||!count(t.evaluations)||!t.evaluations||!Number.isFinite(t.sideWeight)||t.sideWeight<0||
      !positive(t.regularization)||!positive(t.collocationTimeS)||(t.timeS!==null&&!positive(t.timeS)))||
    trials.filter(t=>t.sideWeight===0).length!==3||trials.filter(t=>t.sideWeight>0).length!==2)
    bad('five collocation trials with and without guidance are required.');
  const g=p.guidance;
  if(!g||!['observed','inferred'].includes(g.kind)||!count(g.laps)||!count(g.windows)||
    !Number.isFinite(g.lengthM)||g.lengthM<0||g.lengthM>length||
    (g.kind==='observed'?(g.laps<1||r.direction!=='forward'):g.laps!==0))
    bad('invalid guidance provenance or extent.');
  const alt=p.fastest;
  if(alt){
    validateGuide(alt.setup);
    const margin=g?.kind==='observed'&&r.vehicleId==='aeroFormula' ? .005 : .002;
    if(!positive(alt.lapTimeS)||alt.lapTimeS>r.optimizedTimeS-.005||
      r.optimizedTimeS>alt.lapTimeS*(1+margin)+.0001||!positive(alt.validationTimeS)||
      alt.validationTimeS>r.validation.optimizedTimeS-.005||
      !optimizationResolutionIsStable(alt.lapTimeS,alt.validationTimeS)||
      !positive(alt.minimumClearanceM)||alt.minimumClearanceM<.25)
      bad('quickest alternative lacks a matching proof or exceeds the permitted time margin.');
  }
  if(r.validation.spacingM!==.5||r.validation.continuous.minimumClearanceM<.25||r.validation.minimumClearanceM<.25)
    bad('spatial results must pass at 0.5 m with at least 0.25 m body clearance.');
}
