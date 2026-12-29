import type { TrackDefinition, TravelDirection, VehicleProfile } from '../model';
import { Icon } from './Icons';
import { TrackSearch } from './TrackSearch';
import { useI18n } from '../i18n';

interface Props {
  tracks: TrackDefinition[]; track: TrackDefinition; vehicles: VehicleProfile[]; vehicleId: string;
  direction: TravelDirection; onTrack: (id: string) => void; onVehicle: (id: string) => void;
  onDirection: (direction: TravelDirection) => void; onSave: () => void; onLoad: () => void; onModel: () => void; onVehicleConfigure:()=>void; vehicleConfigured?:boolean;
}
export function HeaderControls(props: Props) {
  const {t,language,setLanguage}=useI18n();
  const clockwise = props.track.canonicalDirection === 'clockwise' ? 'forward' : 'reverse';
  return <header className="app-header">
    <h1 className="wordmark">SmartRace</h1>
    <TrackSearch tracks={props.tracks} track={props.track} onTrack={props.onTrack}/>
    <div className="direction-switch" role="group" aria-label={t('Travel direction')}>
      <button type="button" aria-pressed={props.direction === clockwise} onClick={() => props.onDirection(clockwise)}>{t('CW')}</button>
      <button type="button" aria-pressed={props.direction !== clockwise} onClick={() => props.onDirection(clockwise === 'forward' ? 'reverse' : 'forward')}>{t('CCW')}</button>
    </div>
    <div className="vehicle-selection">
    <label className="select-wrap vehicle-select"><span className="sr-only">{t('Vehicle profile')}</span>
      <select value={props.vehicleId} onChange={e => props.onVehicle(e.target.value)} aria-label={t('Vehicle profile')}>
        {props.vehicles.map(vehicle => <option key={vehicle.id} value={vehicle.id}>{t(vehicle.name)}</option>)}
      </select><Icon name="chevron" />
    </label>
    <button type="button" className={`icon-button vehicle-config-button ${props.vehicleConfigured?'is-configured':''}`} onClick={props.onVehicleConfigure} aria-label={t('Configure vehicle')} title={t('Configure vehicle')}><Icon name="tune"/></button>
    </div>
    <div className="header-actions">
      <button type="button" onClick={props.onSave}>{t('Save')}</button>
      <button type="button" onClick={props.onLoad}>{t('Load')}</button>
      <button type="button" className="icon-button" onClick={props.onModel} aria-label={t('Model and source information')}><Icon name="info" /></button>
      <div className="language-switch" role="group" aria-label={t('Language')}>
        <button type="button" lang="en" aria-pressed={language==='en'} title="Switch to English" onClick={()=>setLanguage('en')}>EN</button>
        <button type="button" lang="zh-CN" aria-pressed={language==='zh-CN'} title="切换为中文" onClick={()=>setLanguage('zh-CN')}>中</button>
      </div>
    </div>
  </header>;
}
