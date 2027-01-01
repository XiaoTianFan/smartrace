import {DEFAULT_VEHICLE_ID, vehicleProfiles, validateVehicleConfiguration, type VehicleConfiguration, type TrackDefinition, type CircuitStudySession} from '../model';
import {freshOptimizedStudy} from './optimizedDefaults';
import type {Channel} from './paceProfile';

export type ReplayView='map'|'driver'|'onboard'|'chase'|'orbit';

/** A previous camera, distance or qualifying link can point to a different
 * circuit. Keep a useful destination even when a recipient drops the hash. */
export function replayAddress(href:string,study:Pick<CircuitStudySession,'trackId'|'vehicleId'|'activeDirection'|'vehicleConfiguration'>,view:ReplayView,hash=''){
  const url=new URL(href);
  url.search=new URLSearchParams({track:study.trackId,car:study.vehicleId,dir:study.activeDirection,view}).toString();
  // Recovery can run before a road page is available to create the new
  // baselines. Carry only the car in that case. Keep it out of HTTP logs.
  url.hash=hash||(study.vehicleConfiguration?'vehicle='+encodeURIComponent(JSON.stringify(study.vehicleConfiguration)):'');
  return url.href;
}

export type PaceTarget={year?:number;yearField?:boolean;session?:number;channel?:Channel|'wheel'|'delta';timing?:boolean|'q3';pro?:boolean};
const channels:(Channel|'wheel'|'delta')[]=['speed','braking','throttle','gear','turning','wing','wheel','delta'];

/** A demonstration link can open a specific corner without overwriting the
 * last local study. A shared study hash always owns its own track and setup. */
export function readReplayTarget(tracks:readonly TrackDefinition[], location?:Pick<Location,'search'|'hash'>) {
  if (!location || (location.hash && !location.hash.startsWith('#vehicle='))) return;
  const query=new URLSearchParams(location.search);
  const track=tracks.find(t=>t.id===query.get('track'));
  const profile=vehicleProfiles.find(v=>v.id===(query.get('car')??DEFAULT_VEHICLE_ID));
  const direction=query.get('dir')??'forward';
  if (!track||!profile||(direction!=='forward' && direction!=='reverse')) return;
  let configuration:VehicleConfiguration|undefined;
  if(location.hash){
    if(location.hash.length>8192)return;
    try {
      const decoded=JSON.parse(decodeURIComponent(location.hash.slice(9)));
      configuration=validateVehicleConfiguration(decoded,[profile]);
    }catch{return;}
  }
  return {track,profile,direction:direction as 'forward'|'reverse',query,configuration};
}

export function readReplayLink(tracks:readonly TrackDefinition[], location?:Pick<Location,'search'|'hash'>) {
  const target=readReplayTarget(tracks,location);
  if(!target)return;
  const {track,profile,direction,query}=target;
  const session=freshOptimizedStudy(track,profile,target.configuration);
  session.activeDirection=direction;
  const at=Number(query.get('at'));
  const progress=Number.isFinite(at)&&at>=0&&at<track.lengthM ? at/track.lengthM : 0;
  const corner=(arg:'turn'|'after')=>{
    const id=query.get(arg)?.toLowerCase();
    return track.corners.find(c=>c.id.toLowerCase()===id)?.id;
  };
  const exit=corner('after');
  const paceSection=query.get('panel')==='pace'
    ? exit?'after-'+exit:corner('turn')??'':undefined;
  const year=Number(query.get('year'));
  const qualifyingSession=Number(query.get('session'));
  const paceTarget:PaceTarget|undefined=paceSection!==undefined&&direction==='forward'?{
    year:Number.isInteger(year)&&year>=(track.id==='indy-f1-2000'?2000:2016)&&year<=2026?year:undefined,
    ...(query.get('field')==='q3'&&profile.id==='aeroFormula'&&Number.isInteger(year)&&year>=2018&&year<=2026?{yearField:true}:{}),
    ...([1,2,3].includes(qualifyingSession)&&profile.id!=='aeroFormula'?{session:qualifyingSession}:{}),
    channel:profile.id==='aeroFormula'?channels.find(channel=>channel===query.get('channel')):undefined,
    ...(query.get('timing')==='1'?{timing:true}:query.get('timing')==='q3'?{timing:'q3' as const}:{}),
    ...(query.get('field')==='pro'&&profile.id==='touringRWD'?{pro:true}:{}),
  }:undefined;
  return {session,progress,paceSection,paceTarget,...(query.get('panel')==='surface'?{surface:true}:{})};
}
