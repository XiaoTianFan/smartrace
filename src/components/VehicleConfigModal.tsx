import { useEffect, useMemo, useRef, useState } from 'react';
import {
  applyVehicleConfiguration, configurationFromVehicle, validateVehicleConfiguration, vehicleParameterDefinitions, vehicleProfiles,
  type NumericVehicleParameterKey, type VehicleConfiguration, type VehicleProfile, type TrackDefinition, type LapResult,
} from '../model';
import {
  deleteVehicleConfiguration, exportVehicleConfiguration, importVehicleConfiguration,
  loadVehicleConfigurations, saveVehicleConfiguration,
} from '../lib/vehicleConfigurations';
import { Icon,formatDelta,formatTime,deltaClass } from './Icons';
import {trialOnLine,vehicleTrials} from '../lib/vehicleTrials';
import { useI18n } from '../i18n';

interface Props {
  baseVehicle: VehicleProfile;
  configuration?: VehicleConfiguration;
  track?:TrackDefinition;
  lap?:LapResult;
  pending?:boolean;
  onApply: (configuration: VehicleConfiguration | null) => void;
  onClose: () => void;
}

type NumericDraft = Record<NumericVehicleParameterKey, string>;
function numericDraft(configuration: VehicleConfiguration): NumericDraft {
  return Object.fromEntries(vehicleParameterDefinitions.map(definition => [definition.key, String(configuration.parameters[definition.key])])) as NumericDraft;
}
function download(configuration: VehicleConfiguration) {
  const blob = new Blob([exportVehicleConfiguration(configuration)], { type: 'application/json' });
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = `${configuration.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'smartrace-vehicle'}.json`;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function VehicleConfigModal({ baseVehicle, configuration, onApply, onClose,track,lap,pending }: Props) {
  const {t}=useI18n();
  const [working, setWorking] = useState(() => configuration && configuration.baseVehicleId === baseVehicle.id
    ? validateVehicleConfiguration(configuration) : configurationFromVehicle(baseVehicle, t('{vehicle} setup',{vehicle:t(baseVehicle.name)})));
  const [values, setValues] = useState<NumericDraft>(() => numericDraft(working));
  const [name, setName] = useState(working.name);
  const [drivetrain, setDrivetrain] = useState(working.parameters.drivetrain);
  const [saved, setSaved] = useState(loadVehicleConfigurations);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null);
  const selectedBase = vehicleProfiles.find(vehicle => vehicle.id === working.baseVehicleId) || baseVehicle;
  const groups = useMemo(() => [...new Set(vehicleParameterDefinitions.map(definition => definition.group))], []);
  const available = saved.filter(item => item.baseVehicleId === working.baseVehicleId);
  const savedSelection = available.some(item => item.id === working.id && item.name === name && item.parameters.drivetrain === drivetrain
    && vehicleParameterDefinitions.every(definition => values[definition.key].trim() !== '' && Number(values[definition.key]) === item.parameters[definition.key])) ? working.id : '';
  const powerToWeight = Number(values.massKg) > 0 ? Number(values.wheelPowerKw) / Number(values.massKg) * 1000 : NaN;

  const request=useRef(0);
  const [trial,showTrial]=useState<{lap:LapResult;key:string;busy?:boolean;failed?:boolean;
    result?:Awaited<ReturnType<typeof trialOnLine>>}>();
  const draftKey=JSON.stringify([selectedBase.id,values,drivetrain]);
  const active=lap&&trial?.lap===lap&&trial.key===draftKey?trial:undefined;
  const patches=vehicleTrials[selectedBase.id]??[];
  const canTest=track&&lap&&lap.trackId===track.id&&selectedBase.id===lap.vehicleId;
  async function preview(){
    if(!track||!lap||!canTest||pending||active?.busy)return;
    setMessage('');
    setError('');
    let car:VehicleProfile;
    try{car=applyVehicleConfiguration(selectedBase,current());}
    catch(reason){setError(reason instanceof Error?reason.message:String(reason));return;}
    const id=++request.current;
    const snapshot={lap,key:draftKey};
    showTrial({...snapshot,busy:true});
    try{
      const result=await trialOnLine(track,car,lap);
      if(id===request.current)showTrial({...snapshot,result});
    }catch{
      if(id===request.current)showTrial({...snapshot,failed:true});
    }
  }

  useEffect(() => { dialog.current?.showModal(); return () => { request.current++;dialog.current?.close(); }; }, []);

  function stage(next: VehicleConfiguration) {
    setWorking(next); setValues(numericDraft(next)); setName(next.name); setDrivetrain(next.parameters.drivetrain);
    setError(''); setMessage('');
  }
  function current(): VehicleConfiguration {
    const parameters = { ...working.parameters, drivetrain };
    for (const definition of vehicleParameterDefinitions) {
      const raw = values[definition.key];
      if (!raw.trim()) throw new Error(`${definition.label} is required.`);
      parameters[definition.key] = Number(raw);
    }
    return validateVehicleConfiguration({ ...working, name: name.trim(), parameters, updatedAt: new Date().toISOString() });
  }
  function apply(save: boolean) {
    try {
      let next = current();
      const existing = saved.find(item => item.id === next.id);
      // A renamed saved setup becomes a reusable copy; the original remains available.
      if (save && existing && existing.name !== next.name) next = { ...next, id: configurationFromVehicle(selectedBase).id };
      if (save) next = saveVehicleConfiguration(next);
      onApply(next); onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); setMessage(''); }
  }
  function reset() {
    stage(configurationFromVehicle(selectedBase, t('{vehicle} setup',{vehicle:t(selectedBase.name)}), working.id));
    setMessage('BASE VALUES RESTORED');
  }
  function exportCurrent() {
    try { download(current()); setError(''); setMessage('CONFIGURATION EXPORTED'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); setMessage(''); }
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 250_000) throw new Error('Configuration file is too large. Maximum size is 250 kB.');
      stage(importVehicleConfiguration(await file.text()));
      setMessage('CONFIGURATION IMPORTED');
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); setMessage(''); }
    finally { if (input.current) input.current.value = ''; }
  }
  function deleteSaved() {
    if (!savedSelection) return;
    try {
      deleteVehicleConfiguration(savedSelection); setSaved(loadVehicleConfigurations());
      setError(''); setMessage('SAVED COPY REMOVED');
    } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); setMessage(''); }
  }

  return <dialog ref={dialog} className="vehicle-config-modal" aria-labelledby="vehicle-config-title"
    onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="vehicle-config-content" noValidate onSubmit={event => { event.preventDefault(); apply(true); }}>
      <header className="vehicle-config-header"><div><h2 id="vehicle-config-title">{t("Vehicle configuration")}</h2><p>{t(selectedBase.name)}</p></div>
        <button type="button" className="icon-button" aria-label={t('Close vehicle configuration')} onClick={onClose}><Icon name="close" /></button>
      </header>
      <div className="vehicle-config-toolbar">
        <label className="vehicle-config-name"><span>{t("Configuration name")}</span><input aria-label={t('Vehicle configuration name')} maxLength={80} value={name} onChange={event => { setName(event.target.value); setMessage(''); }} required autoComplete="off" /></label>
        <label className="vehicle-config-saved"><span>{t("Saved configurations")}</span><select aria-label={t('Saved vehicle configurations')} value={savedSelection}
          onChange={event => { const next = available.find(item => item.id === event.target.value); if (next) stage(next); }}>
          <option value="">{t("Current draft")}</option>{available.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <button type="button" className="icon-button vehicle-config-delete" aria-label={t('Remove selected saved vehicle configuration')} title={t('Remove saved copy')} disabled={!savedSelection} onClick={deleteSaved}><Icon name="close" /></button>
      </div>
      <div className="vehicle-config-summary"><span>{Number.isFinite(powerToWeight) ? powerToWeight.toFixed(0) : '—'} kW/t</span><span>{t(drivetrain)}</span>
        {canTest&&<button type="button" disabled={pending||active?.busy} onClick={preview}>
          {t(active?.busy?'Calculating…':'Test on this line')}
        </button>}
      </div>
      {canTest&&active&&!pending&&<div className="vehicle-trial-result" role="status">
        {active.result?<><span>{t('Lap')} <strong>{formatTime(active.result.seconds)}</strong>
          {' '}<b className={deltaClass(active.result.delta)}>{formatDelta(active.result.delta)} s</b></span>
          <span>{t('Peak speed')} <strong>{active.result.peak.toFixed(1)} km/h</strong>
          {' '}({active.result.change>0.05?'+':''}{active.result.change.toFixed(1)})</span></>:
          t(active.failed?'No feasible result on this line. Check the width and force limits.':'Computing a lap on your candidate line…')}
      </div>}
      <div className="vehicle-parameter-grid">
        {canTest&&patches.length>0&&<div className="vehicle-experiments">
          <span>{t('Try in draft')}</span>
          {patches.map(({label,parameters})=>{
            const patch=Object.entries(parameters);
            const selected=patch.every(([k,v])=>Number(values[k as NumericVehicleParameterKey])===v);
            return <button type="button" key={label} disabled={selected} onClick={()=>{
              setValues(prev=>({...prev,...Object.fromEntries(patch.map(([k,v])=>[k,String(v)]))}));
              setMessage('');setError('');
            }}>{t(label)}</button>;
          })}
          <small>{t(selectedBase.id==='aeroFormula'?
            'The field fit changes power, wings, tyres and braking. It matched the calibration circuits more closely and lost accuracy on unseen layouts.':selectedBase.id==='touringRWD'?
            'Field fit also sets drag area to 1.20 m² and grip to 1.56.':
            'Field fit also sets drag area to 0.80 m² and grip to 1.25.')}</small>
          <small>{t('Test compares with your current candidate. Changes stay in this draft until you apply them.')}</small>
        </div>}
        {groups.map(group => <fieldset key={group} className="vehicle-parameter-group"><legend>{t(group)}</legend>
          {group === 'Powertrain' && <label className="vehicle-parameter-row"><span>{t("Drivetrain")}</span><select aria-label={t('Drivetrain')} value={drivetrain} onChange={event => { setDrivetrain(event.target.value as VehicleConfiguration['parameters']['drivetrain']); setMessage(''); }}>
            <option value="FWD">{t("FWD")}</option><option value="RWD">{t("RWD")}</option><option value="AWD">{t("AWD")}</option>
          </select></label>}
          {vehicleParameterDefinitions.filter(definition => definition.group === group).map(definition => <label key={definition.key} className="vehicle-parameter-row" title={t(definition.description)}>
            <span>{t(definition.label)}</span><span className="vehicle-parameter-input"><input type="number" inputMode="decimal" aria-label={`${t(definition.label)}${definition.unit ? ` (${t(definition.unit)})` : ''}`}
              min={definition.min} max={definition.max} step={definition.step} required value={values[definition.key]}
              onChange={event => { setValues(previous => ({ ...previous, [definition.key]: event.target.value })); setMessage(''); }} /><span>{t(definition.unit)}</span></span>
          </label>)}
        </fieldset>)}
      </div>
      {error && <p className="inline-error vehicle-config-feedback" role="alert">{t(error)}</p>}
      {message && !error && <p className="inline-status vehicle-config-feedback" role="status">{t(message)}</p>}
      <footer className="vehicle-config-actions">
        <div><button type="button" onClick={reset}>{t("Reset to base")}</button><button type="button" onClick={() => input.current?.click()}><Icon name="upload" />{t("Import JSON")}</button><button type="button" onClick={exportCurrent}><Icon name="download" />{t("Export JSON")}</button></div>
        <div><button type="button" onClick={() => apply(false)}>{t("Apply")}</button><button type="submit" className="primary-button">{t("Save & apply")}</button></div>
        <input ref={input} type="file" accept=".json,application/json" hidden aria-label={t('Import vehicle configuration')} onChange={event => void importFile(event.target.files?.[0])} />
      </footer>
    </form>
  </dialog>;
}
