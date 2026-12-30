import {solveStudy} from './solveStudy';
import {retainVehicleFit} from '../model/engine';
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

export interface SolveProgress { completed:number }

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
  // A cold grip search can take more than 30 seconds under contention.
  // Only report completed work. Fast edits still transfer just one packet.
  let last=performance.now();
  const lap=solveStudy(track,vehicle,record.setup,values=>{segments=values},completed=>{
    const now=performance.now();
    if(now-last<4000)return;
    last=now;
    self.postMessage({completed} satisfies SolveProgress);
  });
  // The binary transport requires the ordinary 1 m grid. Preserve both
  // dense recoveries and unresolved diagnostics as structured results.
  if(!lap.diagnostics.converged||lap.samples.length!==Math.ceil(track.lengthM)){self.postMessage({lap});return}
  const {buffer}=packReplay(lap,segments,track,record);
  self.postMessage(buffer,{transfer:[buffer]});
};
