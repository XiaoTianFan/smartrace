import {DEFAULT_VEHICLE_ID, vehicleProfiles, type TrackDefinition} from '../model';
import {freshOptimizedStudy} from './optimizedDefaults';

/** A demonstration link can open a specific corner without overwriting the
 * last local study. A shared study hash always owns its own track and setup. */
export function readReplayLink(tracks:readonly TrackDefinition[], location?:Pick<Location,'search'|'hash'>) {
  if (!location || location.hash) return;
  const query=new URLSearchParams(location.search);
  const track=tracks.find(t=>t.id===query.get('track'));
  const profile=vehicleProfiles.find(v=>v.id===(query.get('car')??DEFAULT_VEHICLE_ID));
  const direction=query.get('dir')??'forward';
  if (!track||!profile||(direction!=='forward' && direction!=='reverse')) return;
  const session=freshOptimizedStudy(track,profile);
  session.activeDirection=direction;
  const at=Number(query.get('at'));
  const progress=Number.isFinite(at)&&at>=0&&at<track.lengthM ? at/track.lengthM : 0;
  return {session,progress};
}
