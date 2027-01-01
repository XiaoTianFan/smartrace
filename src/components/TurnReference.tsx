import type {ReactNode} from 'react';
import {useI18n} from '../i18n';
import references from '../data/turn-references.json';
import type {LapResult} from '../model';

export type CornerStudy={turn:string;year:number};
type Props={
  lap:Pick<LapResult,'trackId'|'vehicleId'|'direction'>;
  turn:string;
  onInspect:(study:CornerStudy)=>void;
  children?:ReactNode;
};
type Reading=[speed:number,gear:number,throttle:number,braking:number,lane:number|null];
type Guide={driver:string;year:number;turns:Record<string,Reading[]>};

const stations=['Entry','Apex','Exit'];
const positions=['Right edge','Right side','Middle','Left side','Left edge'];

/** The driver and the chart come from the same timed lap. The season in
 * the circuit picker never changes which qualifying run guides a corner.
 * Brake reports the distance fraction for which the switch was on. */
export function TurnReference({lap,turn,onInspect,children}:Props){
  const {t}=useI18n();
  const guide=lap.direction==='forward'&&lap.vehicleId==='aeroFormula'
    ?(references as unknown as Record<string,Guide>)[lap.trackId]:undefined;
  const points=guide?.turns[turn];
  if(!guide||!points)return children??null;
  const {driver,year}=guide;
  return <div className="turn-onboard">
    <button type="button" className="turn-reference"
      aria-label={t('Inspect {driver} {year} qualifying telemetry at {turn}',{driver,year,turn})}
      onClick={()=>onInspect({turn,year})}>
      <span>Q3 · {driver} {year}</span>
      <strong>{t('Turn telemetry')}
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M2 10 10 2M3 2h7v7"/>
        </svg>
      </strong>
    </button>
    <table className="turn-samples" aria-label={t('Onboard')}>
      <thead><tr>
        <th scope="col" aria-label={t('Turn')}/>
        <th scope="col">{t('Line')}</th>
        <th scope="col">km/h</th>
        <th scope="col">{t('Gear')}</th>
        <th scope="col">{t('Throttle')}</th>
        <th scope="col">{t('Brake')}</th>
      </tr></thead>
      <tbody>{points.map(([speed,gear,throttle,brake,lane],i)=>
        <tr key={i}>
          <th scope="row">{t(stations[i])}</th>
          <td>{lane==null?<span aria-label={t('No sample')}>—</span>:t(positions[lane+2])}</td>
          <td>{speed}</td>
          <td>{gear}</td>
          <td data-input={throttle?'throttle':'off'}>{throttle}%</td>
          <td data-input={brake?'brake':'off'}
            aria-label={t('Brake active over {brake}% of the sample',{brake})}>{brake}%</td>
        </tr>
      )}</tbody>
    </table>
    <p className="turn-sample-note">{t('Brake shows the share of each 20 m sample spent braking.')}</p>
  </div>;
}
