import arcs from '../data/corner-arcs.json';
import onboards from '../data/visual-laps.json';
import schedule from '../data/position-guidance.json';
import stops from '../data/qualifying-stops.json';
import curves from '../data/qualifying-curves.json';
import stats from '../data/onboard-sections.json';
import readings from '../data/visible-steering.json';
import fits from '../data/driver-fits.json';

/** Authoring tools and the development server have the full tables.
 * Production replaces this module with the same interface backed by
 * one road page and, for cars with qualifying data, one telemetry page.
 * The importer waits for those tables before mounting either chart. */
export const studyData={arcs,onboards,schedule,stops,curves,stats,readings,fits,
  prepare(_layout:string,_positionOnly:boolean):Promise<void>|undefined{return undefined;}
};
