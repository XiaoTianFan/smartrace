import {retainVehicleFit,simulateLap} from '../model/engine';
import type {SegmentGeometry} from '../model/vehicleDynamics';
import type {TrackDefinition,VehicleLineFit,VehicleProfile} from '../model/schema';
import {packReplay} from './packReplay';
import type {ReplayIdentity} from './replayFile';

export interface SolveRequest {
  record: ReplayIdentity;
  track?: TrackDefinition;
  vehicle: VehicleProfile;
  initial?: {fit: VehicleLineFit; grip: number};
}

// Keep one exact layout warm. A repeated edit sends only the changed settings,
// avoiding cloning the entire centreline and rebuilding its periodic splines.
let current: {fingerprint:string;track:TrackDefinition}|undefined;
self.onmessage=({data}:MessageEvent<SolveRequest>)=>{
  const {record,vehicle,initial}=data;
  if(data.track)current={track:data.track,fingerprint:record.trackFingerprint};
  if(!current||current.fingerprint!==record.trackFingerprint)throw new Error('Unknown worker layout');
  const {track}=current;
  if(initial)retainVehicleFit(track,vehicle,record.direction,initial.grip,initial.fit);
  let segments!:readonly SegmentGeometry[];
  const lap=simulateLap(track,vehicle,record.setup,{},values=>{segments=values});
  // Preserve all diagnostics for an unconverged simulation, which cannot
  // use the stricter on-disk publication format.
  if(!lap.diagnostics.converged){self.postMessage({lap});return}
  const {buffer}=packReplay(lap,segments,track,record);
  self.postMessage(buffer,{transfer:[buffer]});
};
