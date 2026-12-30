import type {LapResult,VehicleProfile} from '../model/schema';
import {straightWindows,wingOpening} from '../model/straightMode';

type Study=Pick<LapResult,'trackId'|'direction'>;
type Aero=Pick<VehicleProfile,'straightDownforceReduction'|'straightDragReduction'>;

export function hasDeployment(lap:Study,car:Aero){
  return !!(car.straightDragReduction||car.straightDownforceReduction)&&
    straightWindows(lap.trackId,lap.direction).length>0;
}

/** Normalized deployment, in travel coordinates. A window is inert for
 * a fixed-wing draft even on a circuit with two open-wing straights. */
export function wingStatus(lap:Study,car:Aero,station:number,length:number){
  return car.straightDragReduction||car.straightDownforceReduction
    ?wingOpening(lap.trackId,lap.direction,station,length):0;
}
