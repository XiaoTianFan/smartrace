import { readPreference } from '../lib/interchange';
import { useI18n } from '../i18n';
import { createContext, memo, useContext, useState } from 'react';
import { effectiveParameters, type LapComparison, type LapFrame, type LapResult, type LineParameters, type LineSetup, type VehicleProfile } from '../model';
import { deltaClass, formatDelta } from './Icons';
import {FrictionCircle} from './FrictionCircle';

export type ParameterKey = keyof LineParameters;
export type ParameterScope = 'section' | 'global';
export interface TurnGuide { entry: string; apex: string; exit: string; gain?: string; }
const controls: { key: ParameterKey; label: string; min: number; max: number; step: number; format: (n: number) => string; hint: string }[] = [
  { key: 'apexShift', label: 'Apex shift', min: -.35, max: .35, step: .01, format: n => `${n > 0 ? '+' : ''}${Math.round(n * 100)}%`, hint: 'Positive biases the apex target later in the selected travel direction; the circle marks the resulting fitted apex.' },
  { key: 'entryWidth', label: 'Entry width', min: 0, max: 1, step: .01, format: n => `${Math.round(n * 100)}%`, hint: 'Fraction of usable outside half-width on entry, after vehicle width and clearance.' },
  { key: 'exitWidth', label: 'Exit width', min: 0, max: 1, step: .01, format: n => `${Math.round(n * 100)}%`, hint: 'Fraction of usable outside half-width on exit, after vehicle width and clearance.' },
  { key: 'lineBias', label: 'Inside bias', min: -.4, max: .4, step: .01, format: n => `${n > 0 ? '+' : ''}${Math.round(n * 100)}%`, hint: 'Positive shifts the line toward this bend’s geometric inside.' },
  { key: 'brakeUtilization', label: 'Braking effort', min: .55, max: 1, step: .01, format: n => `${Math.round(n * 100)}%`, hint: 'Fraction of the available braking force used; braking points follow from the model.' },
  { key: 'throttleUtilization', label: 'Throttle commitment', min: .55, max: 1, step: .01, format: n => `${Math.round(n * 100)}%`, hint: 'Fraction of available propulsion force used.' },
];

interface Props {
  comparison: LapComparison; frame:LapFrame; selectedId: string; setup: LineSetup; vehicle: VehicleProfile; guide?: TurnGuide;
  onParameter: (key: ParameterKey, value: number, scope: ParameterScope) => void;
  onReset: (scope: ParameterScope) => void; onSetBaseline: () => void; onResetBaseline: () => void;
}
// Only the force plot needs 60 Hz cursor changes. Leave the controls
// mounted, even while switching between the graph and the turn notes.
const Cursor=createContext<LapFrame|null>(null);
function LiveFriction({lap}:{lap:LapResult}){
  const frame=useContext(Cursor)!;
  return <FrictionCircle lap={lap} frame={frame}/>;
}
export function TurnInspector({frame,...controls}:Props){
  return <Cursor.Provider value={frame}><TurnControls {...controls}/></Cursor.Provider>;
}
const TurnControls=memo(function TurnControls({ comparison, selectedId, setup, vehicle, guide, onParameter, onReset, onSetBaseline, onResetBaseline }: Omit<Props,'frame'>) {
  const {t} = useI18n();
  const [scope, setScope] = useState<ParameterScope>('section');
  const [mode,setMode]=useState<'detail'|'friction'>(()=>{try{return readPreference('smartrace.inspector.v1')==='friction'?'friction':'detail';}catch{return 'detail';}});
  function toggleMode(){const next=mode==='detail'?'friction':'detail';setMode(next);try{localStorage.setItem('smartrace.inspector.v1',next);}catch{/* Panel switching works without browser storage. */}}
  const corner = comparison.candidate.corners.find(item => item.physicalId === selectedId);
  const section = comparison.candidate.sections.find(item => item.physicalCornerId === selectedId);
  const delta = comparison.sections.find(item => item.id === section?.id)?.deltaTimeS ?? 0;
  const values = scope === 'global' ? setup.global : effectiveParameters(setup, selectedId);
  const isLate = values.apexShift > .02, isEarly = values.apexShift < -.02;
  const minSpeed = section?.minimumSpeedKph ?? 0;
  const pace = corner?.kind ?? (minSpeed < 80 ? 'slow' : minSpeed < 150 ? 'medium' : 'fast');
  const entry = pace === 'kink' || pace === 'fast' ? 'Settle the platform; preserve the arc.' : values.brakeUtilization < .8 ? 'Brake earlier with a gentler deceleration.' : 'Build braking first, then release as you turn.';
  const apex = isLate ? 'Later contact; finish more rotation first.' : isEarly ? 'Earlier contact; watch the remaining exit.' : 'Neutral contact; keep the line continuous.';
  const exit = values.exitWidth > .6 ? 'Unwind steering and use the available width.' : 'Hold a tighter exit for the next connection.';
  const title = /^T\d+[a-z]?$/i.test(corner?.label||selectedId) ? t("TURN {number}",{number:(corner?.label||selectedId).replace(/^T/i,'').padStart(2,'0')}) : t(corner?.label||selectedId);
  const modeAction = t(mode === 'detail' ? 'Show friction circle' : 'Show turn details');
  return <aside className="turn-inspector" aria-label={t("Turn setup")} data-mode={mode}>
    <div className="inspector-heading-row">
      <div className="inspector-title"><h2><button type="button" className="inspector-mode-toggle" onClick={toggleMode} aria-label={`${title}: ${modeAction}`} aria-pressed={mode==='friction'} title={`${title} · ${modeAction}`}><span className="inspector-title-text">{title}</span><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M10 3v14M3 10h14"/><circle cx="13" cy="7" r="2"/></svg></button></h2><div className="inspector-subtitle">{mode==='friction'?t('Friction circle'):`${t(corner?.handedness || '—')} / ${t(pace)}`}</div></div>
      <div className="inspector-tabs" role="group" aria-label={t("Parameter scope")}>
        <button type="button" aria-pressed={scope === 'section'} onClick={() => setScope('section')}>{t("Section")}</button>
        <button type="button" aria-pressed={scope === 'global'} onClick={() => setScope('global')}>{t("Global")}</button>
      </div>
    </div>
    {mode==='friction'?<LiveFriction lap={comparison.candidate}/>:<>
    <dl className="technique-rows"><div><dt>{t("Entry")}</dt><dd>{t(guide?.entry || entry)}</dd></div><div><dt>{t("Apex")}</dt><dd>{t(guide?.apex || apex)}</dd></div><div><dt>{t("Exit")}</dt><dd>{t(guide?.exit || exit)}</dd></div>{guide?.gain&&<div className="gain-row"><dt>{t("Gain")}</dt><dd>{t(guide.gain)}</dd></div>}</dl>
    <div className="speed-metrics">
      <div><span>{t("Entry")}</span><strong>{section?.entrySpeedKph.toFixed(1) ?? '—'}</strong></div>
      <div><span>{t("Minimum")}</span><strong>{section?.minimumSpeedKph.toFixed(1) ?? '—'}</strong></div>
      <div><span>{t("Exit")}</span><strong>{section?.exitSpeedKph.toFixed(1) ?? '—'}</strong></div>
      <span className="metrics-unit">km/h</span>
    </div>
    <div className="section-metrics"><span>{t("Time")} <strong>{section?.timeS.toFixed(3) ?? '—'} s</strong></span><span>{t("Delta")} <strong className={deltaClass(delta)}>{formatDelta(delta)}</strong></span></div>
    </>}
    <div className="parameter-controls">
      {controls.map(control => <label key={control.key} className="parameter-row" title={t(control.hint)}>
        <span>{t(control.label)}</span>
        <input type="range" min={control.min} max={control.max} step={control.step} value={values[control.key]} onChange={e => onParameter(control.key,Number(e.target.value),scope)} aria-label={t("{scope} {parameter}",{scope:t(scope),parameter:t(control.label)})} />
        <output>{control.format(values[control.key])}</output>
      </label>)}
    </div>
    <div className="inspector-bottom">
      <button type="button" className="text-action" onClick={() => onReset(scope)}>{t(scope==='global'?'Reset direction':'Reset section')}</button>
      <button type="button" className="text-action" onClick={onSetBaseline}>{t("Set as baseline")}</button>
      <button type="button" className="text-action" onClick={onResetBaseline}>{t("Reset baseline")}</button>
    </div>
    <div className="vehicle-strip"><span>{t(vehicle.drivetrain)} / {vehicle.massKg} kg</span><span>{vehicle.wheelPowerKw} kW</span></div>
  </aside>;
});
