import data from './tracks.json';
import grandPrix from './tracks-grandprix.json';
import season from './tracks-season26.json';
import type { TrackDefinition } from '../model/schema';
export const tracks: TrackDefinition[] = [...data, ...grandPrix, ...season] as TrackDefinition[];
/** The print index and track sheets follow the stable order of this file. */
export function circuitGuidePage(trackId:string) {
  const at=season.findIndex(track=>track.id===trackId);
  return at<0?2:at+3;
}
export { TURN_GUIDES } from './guides';
export type { TurnGuide } from './guides';
