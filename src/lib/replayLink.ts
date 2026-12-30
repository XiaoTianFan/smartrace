import {DEFAULT_VEHICLE_ID, vehicleProfiles, type TrackDefinition} from '../model';
import {freshOptimizedStudy} from './optimizedDefaults';
import type {Channel} from './paceProfile';

export type PaceTarget={year?:number;yearField?:boolean;session?:number;channel?:Channel|'wheel';timing?:boolean|'q3';pro?:boolean};
const channels:(Channel|'wheel')[]=['speed','braking','throttle','gear','turning','wing','wheel'];

/** A demonstration link can open a specific corner without overwriting the
 * last local study. A shared study hash always owns its own track and setup. */
export function readReplayTarget(tracks:readonly TrackDefinition[], location?:Pick<Location,'search'|'hash'>) {
  if (!location || location.hash) return;
  const query=new URLSearchParams(location.search);
  const track=tracks.find(t=>t.id===query.get('track'));
  const profile=vehicleProfiles.find(v=>v.id===(query.get('car')??DEFAULT_VEHICLE_ID));
  const direction=query.get('dir')??'forward';
  if (!track||!profile||(direction!=='forward' && direction!=='reverse')) return;
  return {track,profile,direction:direction as 'forward'|'reverse',query};
}

export function readReplayLink(tracks:readonly TrackDefinition[], location?:Pick<Location,'search'|'hash'>) {
  const target=readReplayTarget(tracks,location);
  if(!target)return;
  const {track,profile,direction,query}=target;
  const session=freshOptimizedStudy(track,profile);
  session.activeDirection=direction;
  const at=Number(query.get('at'));
  const progress=Number.isFinite(at)&&at>=0&&at<track.lengthM ? at/track.lengthM : 0;
  const turn=query.get('turn');
  const exit=track.corners.find(c=>c.id===query.get('after'));
  const paceSection=query.get('panel')==='pace'
    ? exit?'after-'+exit.id:track.corners.find(c=>c.id===turn)?.id??'':undefined;
  const year=Number(query.get('year'));
  const qualifyingSession=Number(query.get('session'));
  const paceTarget:PaceTarget|undefined=paceSection!==undefined&&direction==='forward'?{
    year:Number.isInteger(year)&&year>=(track.id==='indy-f1-2000'?2000:2016)&&year<=2026?year:undefined,
    ...(query.get('field')==='q3'&&profile.id==='aeroFormula'&&Number.isInteger(year)&&year>=2018&&year<2026?{yearField:true}:{}),
    ...([1,2,3].includes(qualifyingSession)&&profile.id!=='aeroFormula'?{session:qualifyingSession}:{}),
    channel:profile.id==='aeroFormula'?channels.find(channel=>channel===query.get('channel')):undefined,
    ...(query.get('timing')==='1'?{timing:true}:query.get('timing')==='q3'?{timing:'q3' as const}:{}),
    ...(query.get('field')==='pro'&&profile.id==='touringRWD'?{pro:true}:{}),
  }:undefined;
  return {session,progress,paceSection,paceTarget};
}
