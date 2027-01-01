import results from '../data/line-checks.json';
import type {OptimizationCatalogRecord} from '../model/optimizationCatalog';
import {useI18n} from '../i18n';
import {LinkArrow,formatTime} from './Icons';

type Check=(typeof results)[keyof typeof results];
const byTrack:Record<string,Check>=results;

/** A fixed comparison between the two available Formula presets.
 * Unrelated cars, altered roads and stale offline results have no card. */
export function lineChoiceFor(record:OptimizationCatalogRecord,fastestS:number){
  if(record.vehicleId!=='aeroFormula'||record.direction!=='forward')return;
  const match=byTrack[record.trackId];
  if(match&&Math.abs(match.stock.time-record.optimizedTimeS)<.00051&&Math.abs(match.fast.time-fastestS)<.00051)
    return match;
}

export function LineChoices({record,fastestS}:{record:OptimizationCatalogRecord;fastestS:number}){
  const {t}=useI18n();
  const check=lineChoiceFor(record,fastestS);
  if(!check)return null;
  const {stock,fast,year,driver,samples}=check;
  const row=(name:string,format:(r:Check['stock'])=>string)=><tr>
    <th scope="row">{t(name)}</th>
    <td>{format(stock)}</td><td>{format(fast)}</td>
  </tr>;
  return <details className="pace-explore line-choices">
    <summary className="pace-toggle">{t('Compare the two lines')}</summary>
    <table className="qualifying-comparison">
      <thead><tr><th scope="col">{driver} · {year}</th><th scope="col">{t('Default line')}</th><th scope="col">{t('Fastest line')}</th></tr></thead>
      <tbody>
        {row('Lap time',r=>formatTime(r.time,3))}
        {row('Within 1 m of edge',r=>r.edge.toFixed(1)+'%')}
        {row('Lane matches',r=>r.matches+' / '+samples)}
        {row('Same side',r=>r.side+' / '+r.sideCount)}
      </tbody>
    </table>
    <p>{t(check.role==='check'?'This onboard was reserved for comparison.':'This onboard helped guide the search.')}</p>
    <p>{t('Edge use measures distance with under 1 m of body clearance. Lane matches use broad, overlapping bands sampled every half second. Same side excludes centre samples.')}</p>
    <div className="drawer-action-row"><a href={check.url} target="_blank" rel="noreferrer">{t('Official F1 onboard')} <LinkArrow/></a></div>
  </details>;
}
