import eligible from '../data/qualifying-year-index.json';
import type {QualifyingStop} from '../components/BrakingComparison';
import type {QualifyingBand} from './paceProfile';

type Quartiles=[number,number,number];
export type YearFields=Record<number,{
  profile:QualifyingBand;
  stops:Record<string,QualifyingStop>;
  lapS:Quartiles;
  peakKph:Quartiles;
  activations:number;
  /** Independent historical cohort excluded from the main field. */
  separate?:boolean;
}>;

/** Drivers and individual stops belong to the same session. Load only
 * the current circuit's multi-season data when the chart is first opened. */
export async function qualifyingYears(layout:string):Promise<YearFields|undefined>{
  if(!eligible.includes(layout))return;
  const part=await import(`../data/qualifying-years/${layout}.json`);
  return part.default as YearFields;
}
