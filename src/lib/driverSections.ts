import {studyData} from './studyData';
import type {BrakingEvent} from './paceStops';
import type {LapResult} from '../model/schema';
import type {Channel} from './paceProfile';
import type {OnboardLap} from './roadPosition';

export type DriverSections=Pick<OnboardLap,'year'|'driver'|'role'>&{
  seconds:number;
  archive:boolean;
  landmarks?:boolean;
  wing?:number[];
  /** Flat-out turns and short brake touches have no classified stop. */
  stops:Partial<Record<string,BrakingEvent&{n:number;returns:number}>>;
}&Record<Exclude<Channel,'turning'|'wing'>,number[]>;

const sections=studyData.stats as Record<string,DriverSections[]>;
export function driverChoices(lap:Pick<LapResult,'trackId'|'direction'|'vehicleId'>,nextEra=false){
  if(lap.direction!=='forward'||lap.vehicleId!=='aeroFormula')return [];
  return (sections[lap.trackId]??[]).filter(r=>(r.year===2026)===nextEra);
}
