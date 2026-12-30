import {useI18n} from '../i18n';
import {formatTime} from './Icons';
import type {LineSetup} from '../model/schema';
import {lineSetupsMatch} from '../lib/optimizedDefaults';
import type {matchedFits} from '../lib/driverFits';

interface Props {
  fit:ReturnType<typeof matchedFits>[number];
  candidate:LineSetup;
  stock:LineSetup;
  previous?:LineSetup;
  remember:(setup:LineSetup)=>void;
  onApply:(setup:LineSetup)=>void;
  pending?:boolean;
  fromEarlier?:boolean;
}

/** Roles and the lap marker stay fixed while a new candidate is being
 * solved. Replacing the candidate never changes a pinned baseline. */
export function DriverTrial({fit,fromEarlier,candidate,stock,onApply,pending,previous,remember}:Props){
  const {t}=useI18n();
  const applied=lineSetupsMatch(fit.setup,candidate);
  function toggle(){
    if(pending)return;
    if(applied)onApply(previous??stock);
    else{
      remember(candidate);
      onApply(fit.setup);
    }
  }
  return <div className="driver-trial">
    <button className="pace-jump" type="button" disabled={pending} onClick={toggle}>
      {pending?t('Updating lap…'):applied?t(previous?'Restore previous candidate':'Restore optimized line'):
        t('Try {driver} fit',{driver:fit.driver+' '+fit.year})+' · '+formatTime(fit.seconds)}
    </button>
    <p>{fromEarlier?t('The controls come from {driver} in {year}. No adjustments were made for this later lap or field.',{driver:fit.driver,year:fit.year}):
      applied?t('The fitted candidate is active. You can edit the inputs in each turn.'):
      t('This replaces the candidate with {n} slider edits fitted to this lap. The solver keeps the stock car and calculates the speed again.',{n:fit.edits})}</p>
  </div>;
}
