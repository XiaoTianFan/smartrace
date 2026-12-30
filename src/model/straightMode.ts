import windows from '../data/straight-zones.json';
import type {TravelDirection} from './schema';

type Windows = Record<string,Partial<Record<TravelDirection, readonly number[][]>>>;
/** Distances are in direction-of-travel metres on this layout's centreline.
 * A window that crosses the timing line has a smaller end station. */
export function straightWindows(trackId:string,direction:TravelDirection) {
  return (windows as Windows)[trackId]?.[direction] ?? [];
}
/** Smooth travel inside a permitted opening. The 15 m opening and 20 m
 * closing ramps represent roughly 0.2 s near a braking zone. These are
 * reference settings, not an FIA activation rule or adaptive control. */
export function wingOpening(trackId:string,direction:TravelDirection,s:number,lengthM:number):number {
  for (const [a,b] of straightWindows(trackId,direction)) {
    if (a<b ? s>=a&&s<b : s>=a||s<b) {
      const u=Math.min(1,(s>=a?s-a:s-a+lengthM)/15,(s<=b?b-s:b-s+lengthM)/20);
      return u*u*(3-2*u);
    }
  }
  return 0;
}
