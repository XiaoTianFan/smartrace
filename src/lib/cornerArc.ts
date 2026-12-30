import type {LapResult,LineSetup} from '../model/schema';
import {setupFingerprint} from '../model/optimizationCatalog';

export interface ArcOption {
  turn:string;
  start:number;
  patch:string;
  before:number;
  after:number;
  delta:number;
  fit:string;
}

export type ArcCatalog=Record<string,ArcOption[]>;

/** A packed control is exactly three bytes and occupies four base64
 * characters. Replace a single span even when it straddles the lap seam. */
export function applyArc(stock:LineSetup,arc:Pick<ArcOption,'start'|'patch'>):LineSetup {
  const guide=stock.spline;
  if(!guide)throw new Error('Missing racing spline.');
  const {knots}=guide;
  const i=4*arc.start,k=i+arc.patch.length;
  if(!Number.isInteger(arc.start)||i<0||i>=knots.length||
    arc.patch.length%4!==0||!arc.patch.length||arc.patch.length>knots.length||
    /[^A-Za-z0-9+/]/.test(arc.patch))throw new Error('Invalid corner arc.');
  const copy=k<=knots.length?knots.slice(0,i)+arc.patch+knots.slice(k):
    arc.patch.slice(knots.length-i)+knots.slice(k-knots.length,i)+arc.patch.slice(0,knots.length-i);
  return {...stock,spline:{...guide,knots:copy}};
}

/** Compare the same physical arc even if the minimum moves within it. */
export function cornerMinimum(lap:LapResult,turn:string,length:number){
  const c=lap.corners.find(c=>c.id===turn);
  if(!c)throw new Error('Unknown corner '+turn);
  const span=(c.endM-c.startM+length)%length;
  let kph=Infinity;
  for(const p of lap.samples){
    if((p.trackSM-c.startM+length)%length<span)kph=Math.min(kph,p.speedKph);
  }
  return kph;
}

export function validatedArc(stock:LineSetup,arc:ArcOption) {
  const setup=applyArc(stock,arc);
  return setupFingerprint(setup)===arc.fit?setup:undefined;
}
