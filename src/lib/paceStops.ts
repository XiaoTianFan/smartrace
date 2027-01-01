import type {LapResult} from '../model/schema';

export interface BrakingEvent {
  onset:number;
  approachKph:number;
  lead:number;
  minKph:number;
  brakeSeconds:number;
  releaseBeforeMin:number;
  recovery?:number;
}

interface MatchedEvent extends BrakingEvent {drop:number}

type BrakeLap={
  samples:Pick<LapResult['samples'][number],'timeS'|'brakePct'|'throttlePct'|'speedKph'|'trackSM'>[];
  corners:Pick<LapResult['corners'][number],'id'|'apexM'>[];
  lapTimeS:number;
};

/** Use the same elapsed-time and event definition as tools/pace/stops.py.
 * Each pedal is active over its segment. Do not combine unrelated touches
 * or snap the stop to a corner apex. Search across the lap seam as well. */
export function lapBraking(lap:BrakeLap,length:number) {
  const p=lap.samples, n=p.length;
  const stops=new Map<string,MatchedEvent>();
  const at=(k:number)=>p[(k+n)%n];
  const time=(k:number)=>at(k).timeS+Math.floor(k/n)*lap.lapTimeS;
  for(let first=0;first<n;first++) {
    if(p[first].brakePct<=1||at(first-1).brakePct>1)continue;
    let release=first+1;
    while(release<first+n&&at(release).brakePct>1)release++;
    const brakeSeconds=time(release)-time(first);
    if(brakeSeconds<.24)continue;
    let trough=first;
    for(let k=first+1;k<first+n&&time(k)<time(release)+1.05;k++){
      if(at(k).speedKph<at(trough).speedKph)trough=k;
    }
    let high=p[first].speedKph;
    for(let k=first-1;k>first-n&&time(k)>=time(first)-.8;k--)high=Math.max(high,at(k).speedKph);
    const minKph=at(trough).speedKph,drop=high-minKph;
    if(drop<12)continue;
    // Label at the midpoint between release and minimum, consistent with
    // the offline assignment. Uniform track stations include the lap seam.
    const s=((release+trough)*length/(2*n))%length;
    let nearest='',gap=90;
    for(const corner of lap.corners) {
      const d=Math.abs(s-corner.apexM);
      if(Math.min(d,length-d)<=gap){gap=Math.min(d,length-d);nearest=corner.id;}
    }
    if(!nearest||(stops.get(nearest)?.drop??0)>=drop)continue;
    let recovery:number|undefined;
    for(let k=trough;k<trough+n&&time(k)<=time(trough)+4;k++){
      if(at(k).throttlePct>=98){recovery=time(k)-time(trough);break;}
    }
    stops.set(nearest,{
      onset:p[first].trackSM,brakeSeconds,releaseBeforeMin:time(trough)-time(release),
      lead:(trough-first)*length/n,approachKph:high,drop,minKph,recovery,
    });
  }
  return stops;
}
