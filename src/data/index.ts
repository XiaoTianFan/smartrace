import data from './tracks.json';
import grandPrix from './tracks-grandprix.json';
import type { TrackDefinition } from '../model/schema';
export const tracks: TrackDefinition[] = [...data, ...grandPrix] as TrackDefinition[];
export { TURN_GUIDES } from './guides';
export type { TurnGuide } from './guides';
