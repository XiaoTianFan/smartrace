import {circuitGuidePage} from '../data';
import {replayAddress,type ReplayView,type PaceTarget} from '../lib/replayLink';
import {reviewedTimeTrial,type TimeTrials} from '../lib/timeTrials';
import timeTrials from '../data/time-options.json';
import {LineChoices} from './LineChoices';
import {VehicleEvidence} from './VehicleEvidence';
import { readFormat } from '../lib/interchange';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type ComponentType } from 'react';
import type { CircuitStudySession, LapComparison, TrackDefinition, VehicleProfile, LineSetup } from '../model';
import { configurationFromVehicle, createElevationProfileTemplate } from '../model';
import { deletePreset, exportPreset, importPreset, loadPresets, savePreset, sessionToHash, type StudyPreset } from '../lib/persistence';
import { importVehicleConfiguration, saveVehicleConfiguration } from '../lib/vehicleConfigurations';
import { Icon } from './Icons';
import { useI18n } from '../i18n';
import type {OptimizationCatalogRecord} from '../model/optimizationCatalog';

type SectionProps=import('./RoadSection').RoadSectionProps;
function RoadPanel({initiallyOpen,...props}:SectionProps&{initiallyOpen:boolean}){
  const {t}=useI18n();
  const host=useRef<HTMLDetailsElement>(null);
  const [open,setOpen]=useState(initiallyOpen);
  const [Section,setSection]=useState<ComponentType<SectionProps>>();
  const [failed,fail]=useState(false);
  useEffect(()=>{
    if(!open||Section)return;
    let active=true;
    fail(false);
    void import('./RoadSection').then(module=>{if(active)setSection(()=>module.default);})
      .catch(()=>{if(active)fail(true);});
    return ()=>{active=false;};
  },[open,Section]);
  useEffect(()=>{
    if(open&&Section)host.current?.scrollIntoView?.({block:'start'});
  },[open,Section]);
  return <details ref={host} className="pace-explore" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="pace-toggle">{t('Road cross-section')}</summary>
    {Section?<Section {...props}/>:open&&<p role="status">{t(failed?'Could not load the road. Reopen to retry.':'Loading road…')}</p>}
  </details>;
}

type StudyProps=React.ComponentProps<typeof import('./QualifyingContext').StudyCharts>;
function StudyCharts(props:StudyProps){
  const {t}=useI18n();
  const [Charts,show]=useState<ComponentType<StudyProps>>();
  const [failed,fail]=useState(false);
  useEffect(()=>{
    let current=true;
    void import('./QualifyingContext').then(m=>{if(current)show(()=>m.StudyCharts);})
      .catch(()=>{if(current)fail(true);});
    return ()=>{current=false;};
  },[]);
  return Charts?<Charts {...props}/>:<p role="status">
    {t(failed?'Could not load the chart. Reopen it to retry.':'Loading telemetry…')}
  </p>;
}

function download(name:string,text:string) { const blob=new Blob([text],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }

function Drawer({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}) {
  const {t}=useI18n();
  const heading=useId();
  const ref=useRef<HTMLDialogElement>(null);
  // Close before React detaches the dialog so the browser can restore
  // keyboard focus to the turn, source or preset button that opened it.
  useLayoutEffect(()=>{
    const dialog=ref.current;
    if(!dialog)return;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog className="drawer" aria-labelledby={heading} ref={ref} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="drawer-content"><div className="drawer-header"><h2 id={heading}>{title}</h2><button type="button" className="icon-button" aria-label={t('Close drawer')} onClick={onClose}><Icon name="close"/></button></div>{children}</div></dialog>;
}

interface PresetProps { view:ReplayView; session:CircuitStudySession; tracks:TrackDefinition[]; vehicles:VehicleProfile[]; onLoad:(session:CircuitStudySession)=>void; onClose:()=>void; }
export function PresetDrawer({view,session,tracks,vehicles,onLoad,onClose}:PresetProps) {
  const {t,locale}=useI18n();
  const [presets,setPresets]=useState(loadPresets);
  const [name,setName]=useState('');
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const input=useRef<HTMLInputElement>(null);
  const currentTrack=tracks.find(track=>track.id===session.trackId)!;
  function save(){try{savePreset(name.trim()||t('{track} study',{track:t(currentTrack.shortName)}),session);setPresets(loadPresets());setName('');setMessage('PRESET SAVED');setError('');}catch(e){setError(e instanceof Error?e.message:String(e));}}
  async function importFile(file?:File){if(!file)return;try{
    if(file.size>250_000)throw new Error('Setup file is too large. Maximum size is 250 kB.');
    const raw=await file.text();let format:unknown;try{format=JSON.parse(raw)?.format;}catch{/* importPreset supplies the JSON error. */}
    if(readFormat(format)==='smartrace-vehicle'){
      const configuration=importVehicleConfiguration(raw,vehicles);
      saveVehicleConfiguration(configuration,vehicles);
      savePreset(configuration.name,{...session,vehicleId:configuration.baseVehicleId,vehicleConfiguration:configuration});
      setMessage('VEHICLE CONFIGURATION IMPORTED AS STUDY');
    }else{const preset=importPreset(raw,tracks,vehicles);savePreset(preset.name,preset.session);setMessage('PRESET IMPORTED');}
    setPresets(loadPresets());setError('');
  }catch(e){setError(e instanceof Error?e.message:String(e));}if(input.current)input.current.value='';}
  async function copyLink(){try{const url=replayAddress(window.location.href,session,view,sessionToHash(session));await navigator.clipboard.writeText(url);setMessage('STUDY LINK COPIED');setError('');}catch{setError('Copy is unavailable. Export the study JSON instead.');}}
  function downloadCurrent(){const preset:StudyPreset={id:'current',name:name||currentTrack.shortName,updatedAt:new Date().toISOString(),session};download('smartrace-study.json',exportPreset(preset));}
  return <Drawer title={t('Study presets')} onClose={onClose}>
    <form className="preset-save" onSubmit={e=>{e.preventDefault();save();}}><label htmlFor="preset-name">{t("Save current study")}</label><div><input id="preset-name" value={name} onChange={e=>setName(e.target.value)} placeholder={t('{track} study',{track:t(currentTrack.shortName)})} autoComplete="off"/><button type="submit" className="primary-button">{t("Save")}</button></div></form>
    <div className="drawer-action-row"><button type="button" onClick={()=>input.current?.click()}><Icon name="upload"/>{t("Import JSON")}</button><button type="button" onClick={downloadCurrent}><Icon name="download"/>{t("Export JSON")}</button><button type="button" onClick={copyLink}>{t("Copy link")}</button><input type="file" ref={input} accept=".json,application/json" hidden onChange={e=>void importFile(e.target.files?.[0])}/></div>
    {error&&<p className="inline-error" role="alert">{t(error)}</p>}{message&&!error&&<p className="inline-status" role="status">{t(message)}</p>}
    <div className="preset-list">
      {presets.length===0?<p className="empty-label">{t("No saved studies.")}</p>:presets.map(preset=><div className="preset-row" key={preset.id}>
        <button type="button" className="preset-name" onClick={()=>{onLoad(preset.session);onClose();}}><strong>{preset.name}</strong><span>{t(tracks.find(item=>item.id===preset.session.trackId)?.shortName||preset.session.trackId)} · {new Date(preset.updatedAt).toLocaleDateString(locale)}</span>{preset.session.vehicleConfiguration&&<span>{preset.session.vehicleConfiguration.name}</span>}</button>
        <button type="button" className="icon-button" aria-label={t('Export {name}',{name:preset.name})} onClick={()=>download(`${preset.name.replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-+|-+$/g,'')||'smartrace-study'}.json`,exportPreset(preset))}><Icon name="download"/></button>
        <button type="button" className="icon-button" aria-label={t('Delete {name}',{name:preset.name})} onClick={()=>{deletePreset(preset.id);setPresets(loadPresets());}}><Icon name="close"/></button>
      </div>)}
    </div>
  </Drawer>;
}

export function ModelDrawer({track,vehicle,comparison,progress,surface,onDriveSection,paceSection,paceTarget,onSeek,onWatch,optimization,onApplyOptimized,onApplyFastest,onApplyDriver,pending,onApplyReference,onElevationImport,onElevationReset,onClose}:{track:TrackDefinition;vehicle:VehicleProfile;comparison:LapComparison;progress:number;surface?:boolean;onDriveSection:SectionProps['onDrive'];paceSection?:string;paceTarget?:PaceTarget;onSeek:(progress:number)=>void;onWatch?:StudyProps['onWatch'];optimization?:OptimizationCatalogRecord;onApplyOptimized:()=>void;onApplyFastest:(setup:LineSetup)=>void;onApplyDriver?:(setup:LineSetup)=>void;pending?:boolean;onApplyReference:()=>void;onElevationImport:(input:unknown)=>string;onElevationReset:()=>void;onClose:()=>void}) {
  const {t,locale}=useI18n();
  const adjusted=useMemo(()=>optimization?reviewedTimeTrial(optimization,timeTrials as TimeTrials):undefined,[optimization]);
  const fastest=adjusted??optimization?.search.spatial?.fastest;
  const [initialProgress]=useState(progress);
  const conditions=track.conditions;
  const qualityLabels:Record<string,string>={surveyed:'Surveyed',traced:'Diagram-derived',estimated:'Estimated','flat-assumption':'Flat assumption'};
  const elevationInput=useRef<HTMLInputElement>(null);
  const [elevationMessage,setElevationMessage]=useState('');
  const [elevationError,setElevationError]=useState('');
  const sourceRecords=[...new Map([...track.sources,...(track.elevationProfile?.sources||[])].map(source=>[source.id,source])).values()];
  const sources=sourceRecords.filter((source,index)=>sourceRecords.findIndex(item=>item.url===source.url)===index);
  const displayNotes=track.modelNotes.filter(note=>!note.startsWith('Coordinates retain the raw source order;')&&note!==track.elevationProfile?.metadata.registration.notes);
  const usesOpenStreetMap=sources.some(source=>/openstreetmap/i.test(`${source.title} ${source.url}`));
  const heights=comparison.candidate.samples.map(sample=>sample.elevationM);
  const low=Math.min(...heights),high=Math.max(...heights),span=Math.max(2,high-low);
  const maxGrade=Math.max(...comparison.candidate.samples.map(sample=>Math.abs(Math.tan(sample.gradeRad))*100));
  const profilePath=comparison.candidate.samples.filter((_,index)=>index%6===0).map((sample,index)=>`${index?'L':'M'}${(sample.progress*480).toFixed(2)},${(64-(sample.elevationM-low)/span*54).toFixed(2)}`).join(' ');
  async function importElevationFile(file?:File){
    if(!file)return;
    try{
      if(file.size>4_000_000)throw new Error('Elevation profile exceeds 4 MB.');
      let data:unknown;try{data=JSON.parse(await file.text());}catch{throw new Error('This file is not valid JSON.');}
      const message=onElevationImport(data);
      setElevationMessage(message);setElevationError('');
    }catch(error){setElevationError(error instanceof Error?error.message:String(error));setElevationMessage('');}
    finally{if(elevationInput.current)elevationInput.current.value='';}
  }
  function downloadElevationTemplate(){
    download(`${track.id}-elevation-template.json`,JSON.stringify(createElevationProfileTemplate(track),null,2));
  }
  return <Drawer title={t('Model / sources')} onClose={onClose}>
    <section className="drawer-section"><h3>{t("Model estimate")}</h3><p>{t("Dry qualifying estimates use published vehicle specifications and race timing. Pedals and steering are simulated.")}</p><dl className="model-facts"><div><dt>{t("Engine")}</dt><dd>{comparison.candidate.modelVersion}</dd></div><div><dt>{t("Vehicle")}</dt><dd>{t(vehicle.name)}</dd></div><div><dt>{t("Mass / wheel power")}</dt><dd>{vehicle.massKg} kg / {vehicle.wheelPowerKw} kW</dd></div><div><dt>{t("Base tyre friction")}</dt><dd>{vehicle.frictionCoefficient.toFixed(2)}</dd></div><div><dt>{t("Solver")}</dt><dd>{t(comparison.candidate.diagnostics.converged?'Converged':'Iteration limit')}{comparison.candidate.samples.length>Math.ceil(track.lengthM)?' · 0.5 m':''}</dd></div>
        {conditions&&<div><dt>{t('Q3 air density')}</dt><dd>{conditions.airDensityKgM3.toFixed(3)} kg/m³</dd></div>}
        {conditions&&vehicle.id==='aeroFormula'&&<>
          <div><dt>{t('Grip factor')}</dt><dd>{Math.round(conditions.formulaGrip*100)}%</dd></div>
          <div><dt>{t('Wing load factor')}</dt><dd>{Math.round(conditions.formulaAero*100)}%</dd></div>
        </>}
      </dl>
      {conditions&&<p>{t('Air density comes from qualifying weather and affects drag and downforce.')}
        {vehicle.id==='aeroFormula'&&<> {t(track.id==='madrid-gp'?
          'Madrid uses grip and wing settings estimated across 19 other circuits.':
          'Grip and wing settings are estimates from qualifying speeds. The percentages are relative to your car settings.')}</>}
      </p>}
      <VehicleEvidence id={vehicle.id}/>
    </section>
    <RoadPanel key={track.id+'/'+comparison.candidate.direction} initiallyOpen={!!surface} lap={comparison.candidate}
      track={track} vehicle={vehicle} progress={initialProgress} pending={pending} onDrive={onDriveSection}/>
    <StudyCharts onWatch={onWatch} paceTarget={paceTarget} stock={optimization?.setup} pending={pending} onApplyDriver={onApplyDriver} key={track.id+'/'+vehicle.id+'/'+comparison.candidate.direction} paceSection={paceSection} lap={comparison.candidate} vehicle={vehicle} length={track.lengthM} progress={initialProgress} onSeek={onSeek}/>
    {optimization&&<section className="drawer-section" aria-label={t('Optimized setup results')}><h3>{t("Lap-time search")}</h3>
      <dl className="model-facts">{optimization.legacyReferenceTimeS!=null&&<div><dt>{t("Previous model")}</dt><dd>{optimization.legacyReferenceTimeS.toFixed(3)} s</dd></div>}<div><dt>{t("Current reference")}</dt><dd>{optimization.referenceTimeS.toFixed(3)} s</dd></div><div><dt>{t("Global search")}</dt><dd>{optimization.globalTimeS.toFixed(3)} s</dd></div><div><dt>{t("Joint refinement")}</dt><dd>{optimization.optimizedTimeS.toFixed(3)} s</dd></div><div><dt>{t("Gain / current reference")}</dt><dd>{(optimization.referenceTimeS-optimization.optimizedTimeS).toFixed(3)} s · {((1-optimization.optimizedTimeS/optimization.referenceTimeS)*100).toFixed(2)}%</dd></div><div><dt>{t("Validation")}</dt><dd>{optimization.validation.spacingM} m · {optimization.validation.retainedGainS.toFixed(3)} {t("s gain")}</dd></div><div><dt>{t("Lap evaluations")}</dt><dd>{optimization.search.evaluations.toLocaleString(locale)}</dd></div>
        {optimization.search.spatial&&<>
          <div><dt>{t('Road-side preference')}</dt><dd>{t(optimization.search.spatial.guidance.kind==='observed'?'F1 onboards':'Predicted from turns')}</dd></div>
          <div><dt>{t('Guided distance')}</dt><dd>{optimization.search.spatial.guidance.lengthM.toLocaleString(locale)} m</dd></div>
          <div><dt>{t('Path controls')}</dt><dd>{optimization.search.spatial.knots.toLocaleString(locale)}</dd></div>
          <div><dt>{t('Force stations')}</dt><dd>{optimization.search.spatial.collocation.toLocaleString(locale)}</dd></div>
          <div><dt>{t('Closest to edge')}</dt><dd>{optimization.validation.continuous.minimumClearanceM.toFixed(2)} m</dd></div>
        </>}
      </dl>
      <div className="drawer-action-row"><button type="button" onClick={()=>{onApplyOptimized();onClose();}}>{t("Apply optimized")}</button><button type="button" onClick={()=>{onApplyReference();onClose();}}>{t("Original parameters")}</button><button type="button" onClick={()=>download(`${track.id}-${vehicle.id}-${optimization.direction}-search.json`,JSON.stringify(optimization,null,2))}><Icon name="download"/>{t("Search JSON")}</button></div>
      {fastest&&<div className="pace-alternative">
        <p>{t('This alternative posted a quicker time at both 1 m and 0.5 m spacing. The default also accounts for steering, pedal changes and track position.')}</p>
        <LineChoices record={optimization} fastestS={fastest.lapTimeS}/>
        {adjusted&&<p>{t('Changing the radius at {turns} saved another {seconds} s. The change was also quicker at 0.25 m spacing.',{
          turns:adjusted.details.changes.map(c=>c.turn).join(', '),seconds:adjusted.details.savings[0].toFixed(3)})}</p>}
        <div className="drawer-action-row"><button type="button" disabled={pending} onClick={()=>{onApplyFastest(fastest.setup);onClose();}}>
          {t('Try fastest line')} · {fastest.lapTimeS.toFixed(3)} s
        </button></div>
      </div>}
      {adjusted&&<button type="button" className="pace-jump" onClick={()=>download(`${track.id}-${vehicle.id}-${optimization.direction}-trial.json`,
        JSON.stringify({id:optimization.id,stockTimeS:optimization.optimizedTimeS,...adjusted},null,2))}>{t('Download radius trial')}</button>}
      <div className="drawer-action-row"><a href="/optimization/results.csv" download="smartrace-optimization-results.csv">{t("All results CSV")}</a><a href="/optimization/results.json" download="smartrace-optimized-setups.json">{t("All setups JSON")}</a></div>
      <p>{t("The search balances time and control changes across the whole lap. Each saved line is checked at 1 m and 0.5 m spacing.")}</p>
      <p>{t("The previous model used different cars and roads. The gain compares two lines on the current car and road.")}</p>
      <div className="drawer-action-row"><a href="https://github.com/XiaoTianFan/smartrace/blob/master/docs/pace/README.md" target="_blank" rel="noreferrer">{t("Calibration & sources")}</a></div>
    </section>}
    <section className="drawer-section"><h3>{t(track.name)}</h3><p>{t(track.description)}</p><dl className="model-facts">{Object.entries(track.quality).map(([key,value])=><div key={key}><dt>{t(key)}</dt><dd>{t(qualityLabels[value]||value)}</dd></div>)}<div><dt>{t("Reference direction")}</dt><dd>{t(track.canonicalDirection)}</dd></div></dl>{displayNotes.map((note,index)=><p key={index}>{t(note||'')}</p>)}</section>
    {!!track.timingSectors?.length&&<section className="drawer-section"><h3>{t("Timing sectors")}</h3>
      <p>{t("Boundaries use the reference direction. Estimated divisions are study splits, not surveyed timing-loop coordinates.")}</p>
      <dl className="model-facts">{track.timingSectors.map(sector=><div key={sector.id}><dt>{t(sector.label)}</dt><dd>{Math.round(sector.startU*track.lengthM)}–{Math.round((sector.endU||1)*track.lengthM)} m · {t(qualityLabels[sector.quality])}</dd></div>)}</dl>
      {[...new Set(track.timingSectors.map(sector=>sector.note).filter(Boolean))].map(note=><p key={note}>{t(note||'')}</p>)}
    </section>}
    <section className="drawer-section elevation-section"><h3>{t("Elevation")}</h3>
      <div className="elevation-stat-row"><span>{t(track.elevationProfile?'Registered profile':'Reference profile')}</span><strong>{(high-low).toFixed(1)} m Δ</strong><span>{maxGrade.toFixed(1)}{t("% max grade")}</span></div>
      <svg className="elevation-profile" viewBox="0 0 480 80" role="img" aria-label={t('Elevation profile, {low} to {high} meters, {grade} percent maximum grade',{low:low.toFixed(1),high:high.toFixed(1),grade:maxGrade.toFixed(1)})}><path d="M0 64H480" className="elevation-zero"/><path d={profilePath} className="elevation-path"/><text x="0" y="78">0</text><text x="480" y="78" textAnchor="end">{(track.lengthM/1000).toFixed(2)} km</text></svg>
      <dl className="model-facts"><div><dt>{t("Data")}</dt><dd>{t(qualityLabels[track.quality.elevation])}</dd></div><div><dt>{t("Vertical datum")}</dt><dd>{t(track.elevationProfile?.metadata.datum.name||(track.quality.elevation==='flat-assumption'?'Local zero · assumed flat':'Unspecified datum'))}</dd></div>{track.elevationProfile&&<div><dt>{t("Registration")}</dt><dd>{t(track.elevationProfile.metadata.registration.method.replaceAll('-',' '))}</dd></div>}</dl>
      <div className="drawer-action-row"><button type="button" onClick={()=>elevationInput.current?.click()}><Icon name="upload"/>{t("Import elevation")}</button>{track.elevationProfile?<><button type="button" onClick={()=>download(`${track.id}-elevation.json`,JSON.stringify(track.elevationProfile,null,2))}><Icon name="download"/>{t("Export profile")}</button><button type="button" onClick={()=>{onElevationReset();setElevationMessage('REFERENCE PROFILE RESTORED');setElevationError('');}}>{t("Reset profile")}</button></>:<button type="button" onClick={downloadElevationTemplate}><Icon name="download"/>{t("JSON template")}</button>}<input type="file" accept=".json,application/json" aria-label={t('Import elevation profile')} ref={elevationInput} hidden onChange={event=>void importElevationFile(event.target.files?.[0])}/></div>
      {elevationError&&<p className="inline-error" role="alert">{t(elevationError)}</p>}{elevationMessage&&!elevationError&&<p className="inline-status" role="status">{t(elevationMessage)}</p>}
      <p>{t(track.elevationProfile?.metadata.registration.notes||'No registered elevation profile. Imports require matching stations, a vertical datum and source provenance.')}</p>
      <div className="drawer-action-row"><a href="/schema/elevation.v1.schema.json" target="_blank" rel="noreferrer">{t("Elevation schema")}</a></div>
    </section>
    <section className="drawer-section"><h3>{t("Assumptions")}</h3><ul>{[...new Set([...comparison.candidate.assumptions,...vehicle.assumptions])].filter(note=>!track.modelNotes.includes(note)).map((note,index)=><li key={index}>{t(note)}</li>)}</ul><p>{t("Section time includes the following connector. Traces align by track distance; ghost cars share elapsed time.")}</p></section>
    <section className="drawer-section"><h3>{t("3D reconstruction")}</h3><p>{t("The road follows the study’s centerline, width, elevation and banking. WebGL and software 3D use the same original Blender models. The software view uses simpler lighting. Trackside structures, kerbs and runoffs are visual estimates based on circuit references. Steering, wheel rotation and pedals follow the same modeled lap as the map.")}</p><p>{t("Distance boards use modeled 150 / 100 / 50 m stations before the corner-entry reference on suitable approaches. Their positions are estimated.")}</p></section>
    <section className="drawer-section"><h3>{t("Sources")}</h3>
      {usesOpenStreetMap&&<p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{t("© OpenStreetMap contributors · ODbL")}</a></p>}
      <div className="drawer-action-row"><a href="/NOTICE.txt" target="_blank" rel="noreferrer">{t("Licenses")}</a><a href="/circuits/source-manifests.json" download="smartrace-source-manifests.json">{t("Source data")}</a><a href="/circuits/tracks.json" download="smartrace-tracks.json">{t("Track data")}</a></div>
      <ul className="source-list">{sources.map(source=><li key={source.id}><a href={source.url} target="_blank" rel="noreferrer">{t(source.title)}</a><span>{source.supports.map(support=>t(support)).join(' / ')}</span>{source.notes&&<p>{t(source.notes)}</p>}</li>)}</ul>
    </section>
    <section className="drawer-section"><h3>{t("Vehicle model references")}</h3><ul className="source-list"><li><a href="https://www.mathworks.com/help/sdl/ref/vehiclebody.html" target="_blank" rel="noreferrer">{t("MathWorks · Vehicle Body")}</a><span>{t("Longitudinal dynamics / axle loads / CG geometry")}</span></li><li><a href="https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/modern-drag-equation/" target="_blank" rel="noreferrer">{t("NASA · Modern Drag Equation")}</a><span>{t("Aerodynamic drag")}</span></li></ul></section>
    <section className="drawer-section"><h3>{t("Open data")}</h3>
      <div className="drawer-action-row">
        <a href={`/optimization/SmartRace-Grand-Prix.pdf#page=${circuitGuidePage(track.id)}`} target="_blank" rel="noreferrer">{t('Grand Prix guide PDF')}</a>
        <a href="/optimization/Grand-Prix-qualifying.csv" download>{t('Qualifying CSV')}</a>
        <a href="/optimization/Grand-Prix-corners.csv" download>{t('Corner speeds CSV')}</a>
        <a href="/optimization/Grand-Prix-gaps.csv" download>{t('200 m gaps CSV')}</a>
      </div>
      <div className="drawer-action-row"><button type="button" onClick={()=>download(`${track.id}.json`,JSON.stringify(track,null,2))}><Icon name="download"/>{t("Track JSON")}</button><button type="button" onClick={()=>download(`${vehicle.id}-configuration.json`,JSON.stringify(configurationFromVehicle(vehicle,vehicle.name),null,2))}><Icon name="download"/>{t("Vehicle JSON")}</button><button type="button" onClick={()=>download(`${track.id}-lap.json`,JSON.stringify({format:'smartrace-lap',schemaVersion:1,result:comparison.candidate},null,2))}><Icon name="download"/>{t("Lap JSON")}</button></div><div className="drawer-action-row"><a href="/schema/track.v1.schema.json" target="_blank" rel="noreferrer">{t("Track schema")}</a><a href="/schema/study.v1.schema.json" target="_blank" rel="noreferrer">{t("Study schema")}</a><a href="/schema/vehicle.v1.schema.json" target="_blank" rel="noreferrer">{t("Vehicle schema")}</a><a href="/schema/vehicle-configuration.v1.schema.json" target="_blank" rel="noreferrer">{t("Vehicle configuration schema")}</a><a href="/schema/result.v1.schema.json" target="_blank" rel="noreferrer">{t("Result schema")}</a><a href="/schema/guides.v1.schema.json" target="_blank" rel="noreferrer">{t("Guide schema")}</a></div></section>
  </Drawer>;
}
