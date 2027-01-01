import type {BrakingEvent} from './paceStops';

type Comparison = {turn:string; stop:BrakingEvent};

/** Preserve the raw stop labels for calibration. For comparison only, a
 * chicane can put the same deceleration on opposite sides of the boundary
 * between two labels. Only show a second label if both are unclaimed,
 * adjacent and unambiguous, with overlapping deceleration windows. */
export function compareBrakes(
  turns:readonly {id:string}[], length:number,
  reference:Partial<Record<string,BrakingEvent>>|undefined,
  candidate:ReadonlyMap<string,BrakingEvent>,
){
  const paired=new Map<string,Comparison>();
  if(!reference)return paired;
  const alternatives=new Map<string,Comparison[]>();
  const uses=new Map<string,number>();
  const delta=(s:number)=>s-Math.round(s/length)*length;
  // A short second tap can have the nominal turn number of the main
  // recorded stop. Screen on station and span, never on the speed error
  // being reported. A split or unrelated stop can remain unpaired.
  const corresponds=(expected:BrakingEvent,stop:BrakingEvent,adjacent:boolean)=>{
    const start=delta(stop.onset-expected.onset),end=start+stop.lead;
    const overlap=Math.min(expected.lead,end)-Math.max(0,start);
    const shorter=Math.min(expected.lead,stop.lead);
    const longer=Math.max(expected.lead,stop.lead);
    return Math.abs(start)<=70&&overlap>0&&shorter>=.5*longer&&
      (!adjacent||Math.abs(end-expected.lead)<=50&&overlap>=.5*shorter);
  };
  for(const [i,{id}] of turns.entries()){
    const expected=reference[id];
    if(!expected)continue;
    const exact=candidate.get(id);
    if(exact&&corresponds(expected,exact,false)){
      paired.set(id,{turn:id,stop:exact});
      continue;
    }
    const options:Comparison[]=[];
    for(const j of new Set([(i+turns.length-1)%turns.length,(i+1)%turns.length])){
      const turn=turns[j].id,stop=candidate.get(turn);
      if(!stop||reference[turn]||!corresponds(expected,stop,true))continue;
      options.push({turn,stop});
      uses.set(turn,(uses.get(turn)??0)+1);
    }
    alternatives.set(id,options);
  }
  for(const [key,options] of alternatives){
    if(options.length===1&&uses.get(options[0].turn)===1)paired.set(key,options[0]);
  }
  return paired;
}
