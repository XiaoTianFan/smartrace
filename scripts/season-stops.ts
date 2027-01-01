/** Offline, descriptive check. This has no feedback path to the optimizer.
 * Read the same frames as the independent speed and footprint comparisons. */
import {readFileSync,writeFileSync} from 'node:fs';
import {compareBrakes} from '../src/lib/brakeMatching';
import {lapBraking} from '../src/lib/paceStops';
import type {DriverSections} from '../src/lib/driverSections';

type Track={id:string;lengthM:number;corners:{id:string;apexU:number}[]};
type Packet={time:number;data:number[][]};
const read=<T>(name:string):T=>JSON.parse(readFileSync(name,'utf8'));
const films=read<Record<string,DriverSections[]>>('src/data/onboard-sections.json');
const tracks=read<Track[]>('src/data/tracks-season26.json');
const [, , stock='qa/pace/laps',fits='qa/pace/fits',dest='docs/pace/season26/stop-matches.csv']=process.argv;
const header=['track','driver','year','role','reference','scenario','turn','pair',
  'referenceLapS','replayLapS','refOnsetM','refMinKph','refBrakeS','refRecoveryS',
  'onsetM','minKph','brakeS','recoveryS','onsetGapM','minGapKph','brakeGapS','recoveryGapS'];
const out=[header.join(',')];
let adjacent=0,omitted=0;
for(const track of tracks){
  const {lengthM:L,id}=track;
  const delta=(s:number)=>s-Math.round(s/L)*L;
  const refs=films[id];
  const guide=refs.find(r=>r.role==='guide')!;
  if(!guide||refs.length!==(guide.year===2026?1:2))throw new Error('Missing film for '+id);
  const corners=track.corners.map(c=>({id:c.id,apexM:c.apexU*L}));
  const scenarios=[['default',stock]];
  if(guide.year!==2026&&fits!=='-')scenarios.push(['fit',fits+'/'+guide.year+'-'+guide.driver]);
  for(const [scenario,folder] of scenarios){
    const {time,data}=read<Packet>(folder+'/'+id+'-forward-aeroFormula.json');
    if(Math.abs(data.length-L)>1)throw new Error('Unexpected station spacing at '+id);
    const samples=data.map(r=>({trackSM:r[0],timeS:r[6],speedKph:r[7],throttlePct:r[8],brakePct:r[9]}));
    const stops=lapBraking({samples,corners,lapTimeS:time},L);
    for(const r of refs){
      const compared=compareBrakes(corners,L,r.stops,stops);
      const used=new Set<string>();
      for(const [key,ref] of Object.entries(r.stops)){
        const hit=compared.get(key),obs=hit?.stop;
        const method=!hit?'none':hit.turn===key?'exact':'adjacent';
        if(!ref||hit&&used.has(hit.turn))throw new Error('Invalid pairing at '+id+'/'+key);
        if(hit)used.add(hit.turn);
        if(method==='adjacent')adjacent++;
        if(!hit)omitted++;
        const values=[id,r.driver,r.year,r.role,key,scenario,hit?.turn,method,
          r.seconds,time,ref.onset,ref.minKph,ref.brakeSeconds,ref.recovery,
          obs?.onset,obs?.minKph,obs?.brakeSeconds,obs?.recovery,
          obs&&delta(obs.onset-ref.onset),obs&&obs.minKph-ref.minKph,obs&&obs.brakeSeconds-ref.brakeSeconds,
          obs?.recovery!==undefined&&ref.recovery!==undefined?obs.recovery-ref.recovery:undefined];
        if(values.some(v=>typeof v==='number'&&!Number.isFinite(v)))throw new Error('Nonfinite '+id);
        out.push(values.map(v=>typeof v==='number'?+v.toFixed(3):v).join(','));
      }
    }
  }
}
writeFileSync(dest,out.join('\n')+'\n');
console.log('Stops compared:',out.length-1,'adjacent:',adjacent,'unpaired:',omitted);
