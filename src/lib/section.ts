import type {GeometrySample} from '../model/schema';
import {localBank,surfaceHeight} from '../model/crossfall';

/** View from behind the car. The two axes share a scale, even at steeply
 * banked turns. The datum need not be midway between the white lines. */
export function sectionAt(road:GeometrySample,offset:number){
  const left=road.widthLeftM,right=-road.widthRightM;
  const point=(u:number)=>({
    u,height:surfaceHeight(road,u),
    angle:localBank(road.bankRad,u,road.crossfallRate1pm)*180/Math.PI
  });
  const strip=Array.from({length:49},(_,i)=>point(left+(right-left)*i/48));
  const peak=Math.max(...strip.map(p=>p.height));
  const trough=Math.min(...strip.map(p=>p.height));
  const scale=396/(left-right);
  const height=Math.max(116,(peak-trough)*scale+76);
  const x=(u:number)=>18+(left-u)*scale;
  const y=(h:number)=>height/2+16+((peak+trough)/2-h)*scale;
  const path=strip.map(({u,height},i)=>(i?'L':'M')+x(u).toFixed(2)+' '+y(height).toFixed(2)).join(' ');
  return {x,y,path,height,scale,width:left-right,left:strip[0],right:strip[48],line:point(offset)};
}
