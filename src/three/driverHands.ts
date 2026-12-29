import {lineSamples} from '../model/lineSeries';
import * as T from 'three';
import type {LapFrame,LapSample,LapResult} from '../model';

/** Avoid a half-completed shuffle when the driver can take the entire
 * corner with a fixed grip. Follow the same signed steering excursion
 * back and forth including the lap seam. This generally needs no scan on
 * straights and no persistent state across a seek, direction or lap edit. */
export function regripFor(lap:LapResult|{samples:readonly Pick<LapSample,'steeringWheelDeg'>[]},frame:Pick<LapFrame,'progress'|'steeringWheelDeg'>){
  const deg=frame.steeringWheelDeg,phase=Math.abs(deg)%180;
  if(phase<=61||phase>=144)return true;
  const turn=Math.abs(deg)-phase,sign=Math.sign(deg);
  const xs='trackId' in lap?lineSamples(lap):lap.samples,n=xs.length;
  const at=Math.floor(frame.progress*n);
  for(let dir=-1;dir<=1;dir+=2){
    let j=dir<0?at:at+1;
    for(let k=0;k<n;k++,j+=dir){
      const angle=sign*xs[(j+n)%n].steeringWheelDeg-turn;
      if(angle>=144)return true;
      if(angle<=60)break;
    }
  }
  return false;
}

/** Each half turn, the lower hand moves to the opposite end first. During
 * the exchange the palms slide along the grip, keeping one in contact. The
 * wheel and display always retain the complete angle from the simulation.
 * This is a seekable pose, so reverse playback takes the identical path. */
export function positionHand(hand:T.Object3D,side:number,steer:number,transfer:boolean){
  const sign=steer<0?-1:1;
  const halfTurns=Math.floor(Math.abs(steer)/Math.PI);
  const phase=transfer?T.MathUtils.radToDeg(Math.abs(steer)-halfTurns*Math.PI):0;
  const lower=side!==sign;
  const exchange=T.MathUtils.smoothstep(phase,lower?61:118,lower?118:175);
  const share=T.MathUtils.smoothstep(phase,85,118)*(1-T.MathUtils.smoothstep(phase,118,151));
  const reach=Math.sin(Math.PI*exchange);
  const angle=-sign*(halfTurns+exchange)*Math.PI;
  // Follow the curved grip into the exchange. Arcing outwards on the
  // upper side would carry the padded wrist through the driver's sight line.
  // Two opposing thumbs extend almost 59 mm along the grip before the
  // column scale. Offset each palm by 64 mm where both hands share a side.
  const x=side*((lower?.029:.003)*reach-.019*share),y=-.064*share;
  hand.position.set(x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),.045*reach);
  hand.rotation.z=angle;
  hand.updateMatrix();
  return reach;
}
