import {shapeDisplayGrid} from './ovalBank';
import {buildTrackGeometry,type TrackDefinition,type TravelDirection} from '../model';

// Only the currently displayed track is retained. Custom elevation imports replace
// the definition object, which automatically invalidates the shared display grid.
let current:{track:TrackDefinition;direction:TravelDirection;geometry:ReturnType<typeof buildTrackGeometry>}|undefined;
export function viewGeometry(track:TrackDefinition,direction:TravelDirection){
  if(current?.track!==track||current.direction!==direction){
    current={track,direction,geometry:shapeDisplayGrid(track.id,buildTrackGeometry(track,direction))};
  }
  return current.geometry;
}
