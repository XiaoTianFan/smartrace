import {LinkArrow} from './components/Icons';
import { SoundControls } from './components/SoundControls';
import { useReplayAudio } from './audio/useReplayAudio';
import type { ListeningAngle } from './audio/signal';
import { readPreference } from './lib/interchange';
import { preloadDrive } from './lib/drivePreload';
import { readReplayLink, readReplayTarget, replayAddress } from './lib/replayLink';
import { stockLap } from './lib/replayLaps';
import { replayClock } from './lib/replayClock';
import { useStudyTravel } from './lib/useStudyTravel';
import { usePreparedLaps } from './lib/usePreparedLaps';
import { memo, lazy, Suspense, use, startTransition, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {primeLap} from './lib/driveFetch';
import {driveUrl} from './lib/driveUrl';
import { tracks, TURN_GUIDES } from './data';
import { compareLapResults, defaultLineSetup, sampleLapAtProgress, sampleLapAtTime, vehicleProfiles, DEFAULT_VEHICLE_ID, validateElevationProfile, applyVehicleConfiguration, validateVehicleConfiguration, type CircuitStudySession, type LineSetup, type TravelDirection, type VehicleConfiguration } from './model';
import { loadSession, saveSession, sessionFromHash, sessionToHash } from './lib/persistence';
import { loadElevationProfiles, saveElevationProfiles, elevationDirectory } from './lib/elevationPersistence';
import type { TrackLens } from './lib/trackLens';
import { HeaderControls } from './components/HeaderControls';
import { SectionRail as CircuitSections } from './components/SectionRail';
import { ReplayControls } from './components/ReplayControls';
import { TrackViewport } from './components/TrackViewport';
import type { CornerStudy } from './components/TurnReference';
import { TurnInspector, type ParameterKey, type ParameterScope } from './components/TurnInspector';
import { TelemetryDock } from './components/TelemetryDock';
import {ReplayReference,traceStation,watchSection,type ReplayTrace,type WatchTrace} from './components/ReplayReference';
import { ModelDrawer, PresetDrawer } from './components/Drawers';
import { DriveErrorBoundary, ViewModeControls, readViewPreference, type MainView, type DrivingCamera } from './components/ViewModeControls';
import { VehicleConfigModal } from './components/VehicleConfigModal';
import { SectorTimingOverlay } from './components/SectorTimingOverlay';
import { loadPreferredVehicleConfiguration, rememberVehicleConfiguration } from './lib/vehicleConfigurations';
import { focusedCornerId } from './lib/turnFocus';
import {computeRacingApexes} from './lib/racingApex';
import {prepareOptimizedTrack,freshOptimizedStudy,migrateUntouchedCandidates,normalizeStudyBaselines,optimizationRecordFor,optimizedSetupFor,resetOptimizedCorner,resetStudyBaseline,switchStudyVehicle} from './lib/optimizedDefaults';
import { useI18n } from './i18n';

// Leave map zoom and pan mounted, but skip its SVG work behind the 3D canvas.
const SectionRail=memo(CircuitSections);
// Preserve chart zoom and inspector inputs while the entire workspace is
// behind fullscreen playback. Resume at the current sample on exit.
const BehindScene=memo(({children}:{held:boolean;children:React.ReactNode})=>children,
  (previous,next)=>previous.held&&next.held);
const RetainedMap=memo(({hidden,...props}:React.ComponentProps<typeof TrackViewport>&{hidden:boolean})=><TrackViewport {...props}/>,
  (prev,next)=>prev.hidden&&next.hidden);
const DriveViewport=lazy(()=>import('./components/DriveViewport').then(module=>({default:module.DriveViewport})));

const FULL_LENS:TrackLens={startProgress:0,endProgress:1,empty:false,fullLap:true,carVisible:true};
const FORMULA_DEFAULT_KEY='smartrace.formula-default.v1';
const OPTIMIZED_DEFAULT_KEY='smartrace.optimized-defaults.v2';

function freshSession(trackId=tracks[0].id,vehicleId=DEFAULT_VEHICLE_ID,configuration?:VehicleConfiguration|null,availableTracks=tracks):CircuitStudySession {
  const vehicleConfiguration=configuration===undefined?loadPreferredVehicleConfiguration(vehicleId):configuration;
  const selectedTrack=availableTracks.find(item=>item.id===trackId)||availableTracks[0],profile=vehicleProfiles.find(item=>item.id===vehicleId)||vehicleProfiles.find(item=>item.id===DEFAULT_VEHICLE_ID)!;
  return freshOptimizedStudy(selectedTrack,profile,vehicleConfiguration);
}
function canonicalBaselines(session:CircuitStudySession,availableTracks=tracks):CircuitStudySession {
  const track=availableTracks.find(item=>item.id===session.trackId);
  const profile=vehicleProfiles.find(item=>item.id===session.vehicleId);
  return track&&profile?normalizeStudyBaselines(session,track,profile):session;
}
// Following a second link with the same query only fires hashchange.
function subscribeStudy(listener:()=>void){
  window.addEventListener('hashchange',listener);
  return ()=>window.removeEventListener('hashchange',listener);
}
function studyFragment(){
  const hash=window.location.hash;
  return /^#(?:study|vehicle)=/.test(hash)?hash:'';
}
function initialSource() {
  const location=typeof window==='undefined'?undefined:window.location;
  const target=readReplayTarget(tracks,location);
  const shared=!target&&location?sessionFromHash(location.hash,tracks,vehicleProfiles):null;
  const invalid=!!location&&!target&&!shared&&!!studyFragment();
  const restored=!invalid&&!target&&!shared?loadSession(tracks,vehicleProfiles):null;
  const saved=shared??restored;
  const id=target?.track.id??saved?.trackId??tracks[0].id;
  const vehicleId=target?.profile.id??saved?.vehicleId??DEFAULT_VEHICLE_ID;
  const direction=target?.direction??saved?.activeDirection??'forward';
  return {id,vehicleId,direction,shared,restored,invalid,configuration:target?.configuration};
}
type InitialSource=ReturnType<typeof initialSource>;

function initialSession({shared,restored,id}:InitialSource,availableTracks=tracks) {
  try {
    let adoptedFormulaDefault=false;
    let adoptedOptimizedDefault=false;
    try {
      adoptedFormulaDefault=readPreference(FORMULA_DEFAULT_KEY)==='1';
      adoptedOptimizedDefault=readPreference(OPTIMIZED_DEFAULT_KEY)==='1';
    } catch {/* The Formula default also works when browser storage is unavailable. */}
    if(shared)return canonicalBaselines(shared,availableTracks);
    if(!restored)return freshSession(undefined,undefined,undefined,availableTracks);
    // Apply the requested starting car once, retaining all saved line edits.
    // Explicit shared studies and named presets keep their own vehicle selection.
    const retained=adoptedFormulaDefault||restored.vehicleConfiguration?restored:{...restored,vehicleId:DEFAULT_VEHICLE_ID,vehicleConfiguration:loadPreferredVehicleConfiguration(DEFAULT_VEHICLE_ID)||undefined};
    const selectedTrack=availableTracks.find(item=>item.id===retained.trackId)||availableTracks[0],profile=vehicleProfiles.find(item=>item.id===retained.vehicleId)!;
    return canonicalBaselines(adoptedOptimizedDefault?retained:migrateUntouchedCandidates(retained,selectedTrack,profile),availableTracks);
  } catch{return freshSession(id,undefined,undefined,availableTracks);}
}
export default function App() {
  const fragment=useSyncExternalStore(subscribeStudy,studyFragment,()=>'');
  return <StudyLoader key={fragment}/>;
}

function StudyLoader(){
  const {t}=useI18n();
  const [first]=useState(initialSource);
  if(first.invalid){
    const clean=new URL(window.location.href);
    clean.hash='';
    const address=readReplayTarget(tracks,clean);
    return <div className="study-loading study-unavailable" role="alert">
      {t('This shared setup is incomplete or invalid.')}
      <a href={clean.href}>{address?t('Open this circuit with the standard car'):t('Open SmartRace')}</a>
    </div>;
  }
  const request=prepareOptimizedTrack(first.id);
  if(request){
    // Begin the three independent downloads together. No unverified replay
    // is used until the usual car and road fingerprints have been checked.
    const {id,vehicleId,direction}=first;
    preloadDrive(readViewPreference().view,id,vehicleId);
    const custom=first.configuration??first.shared?.vehicleConfiguration??first.restored?.vehicleConfiguration;
    if(!custom&&typeof window!=='undefined'&&typeof window.fetch==='function')
      primeLap(driveUrl('/drive/laps/'+id+'.'+vehicleId+'.'+direction+'.slp'));
    if(!use(request))return <div className="study-loading study-unavailable" role="alert">
      {t('The racing lines could not be loaded.')} <button type="button" onClick={()=>window.location.reload()}>{t('Reload')}</button>
    </div>;
  }
  return <Workspace first={first}/>;
}

function Workspace({first}:{first:InitialSource}) {
  const {t}=useI18n();
  const [elevationProfiles,setElevationProfiles]=useState(()=>loadElevationProfiles(tracks));
  const layoutsFor=useMemo(()=>elevationDirectory(tracks,elevationProfiles),[elevationProfiles]);
  const [link]=useState(()=>readReplayLink(layoutsFor(first.id),typeof window!=='undefined'?window.location:undefined));
  const {session,setSession,reconcileSession,travel,visit,cancelVisit}=useStudyTravel(()=>link?.session??initialSession(first,layoutsFor(first.id)));
  const [playbackEpoch,setPlaybackEpoch]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [rate,setRate]=useState(1);
  const [showBaseline,setShowBaseline]=useState(true);
  const [mainView,selectView]=useState<MainView>(()=>readViewPreference().view);
  const [driveReady,setDriveReady]=useState(false);
  const buffering=mainView==='drive'&&!driveReady;
  const [transportHeight,setTransportHeight]=useState(0);
  const setFullscreen=useCallback((expanded:boolean,height:number)=>setTransportHeight(expanded?height:0),[]);
  const held=transportHeight>0&&mainView==='drive';
  const [mapVisited,setMapVisited]=useState(mainView==='map');
  const [useCameraLink,setUseCameraLink]=useState(true);
  const setMainView=useCallback((view:MainView)=>{
    // Apply shared lens/angle parameters on initial entry only. A trip to
    // the map and back must not overwrite adjustments made after opening it.
    if(view==='map')setUseCameraLink(false);
    selectView(view);
  },[]);
  useEffect(()=>{if(mainView==='map')setMapVisited(true)},[mainView]);
  const [drivingCamera,setDrivingCamera]=useState<DrivingCamera>(()=>readViewPreference().camera);
  const [lens,setLens]=useState<TrackLens>(FULL_LENS);
  const [drawer,setDrawer]=useState<'presets'|'model'|'pace'|'watch'|'vehicle'|'surface'|CornerStudy|null>(link?.surface?'surface':link?.paceSection!==undefined?'pace':null);
  const cornerStudy=drawer&&typeof drawer==='object'?drawer:undefined;
  const inspectCorner=useCallback((reference:CornerStudy)=>{setPlaying(false);setDrawer(reference);},[]);
  const [notice,setNotice]=useState('');
  const activeTracks=layoutsFor(session.trackId);
  const track=activeTracks.find(item=>item.id===session.trackId)||activeTracks[0];
  const baseVehicle=vehicleProfiles.find(item=>item.id===session.vehicleId)||vehicleProfiles.find(item=>item.id===DEFAULT_VEHICLE_ID)||vehicleProfiles[0];
  const vehicle=useMemo(()=>session.vehicleConfiguration?applyVehicleConfiguration(baseVehicle,session.vehicleConfiguration):baseVehicle,[baseVehicle,session.vehicleConfiguration]);
  const optimization=useMemo(()=>optimizationRecordFor(track,vehicle,session.activeDirection),[track,vehicle,session.activeDirection]);
  const active=session.setupsByDirection[session.activeDirection];
  const deferredSession=useDeferredValue(session);
  const candidateSetup=deferredSession.trackId===session.trackId&&deferredSession.vehicleId===session.vehicleId&&deferredSession.vehicleConfiguration===session.vehicleConfiguration&&deferredSession.activeDirection===session.activeDirection?deferredSession.setupsByDirection[session.activeDirection].candidate:active.candidate;
  useMemo(()=>preloadDrive(mainView,track.id,vehicle.id),[mainView,track.id,vehicle.id]);
  const baked=optimization && typeof window!=='undefined' && typeof window.fetch==='function'
    ? use(stockLap(track,vehicle,optimization)) : undefined;
  const {baseLap,candidateLap,pending,failed}=usePreparedLaps(track,vehicle,active.base,candidateSetup,baked);
  const [trace,setTrace]=useState<ReplayTrace>();
  const removeTrace=useCallback(()=>setTrace(undefined),[]);
  const inspectTrace=useCallback(()=>{setPlaying(false);setDrawer('watch');},[]);
  const watching=mainView==='drive'&&trace?.lap===candidateLap?trace:undefined;
  useEffect(()=>{if(trace&&!watching)setTrace(undefined);},[trace,watching]);
  const candidateApexes=useMemo(()=>computeRacingApexes(track,candidateLap),[track,candidateLap]);
  const comparison=useMemo(()=>compareLapResults(baseLap,candidateLap),[baseLap,candidateLap]);
  const [initialTime]=useState(()=>link?.progress?sampleLapAtProgress(candidateLap,link.progress).timeS:0);
  const [elapsed,setElapsed]=useState(initialTime);
  const candidateFrame=useMemo(()=>sampleLapAtTime(comparison.candidate,elapsed),[comparison,elapsed]);
  const baselineFrame=useMemo(()=>baseLap===candidateLap?candidateFrame:sampleLapAtTime(baseLap,elapsed),[baseLap,candidateLap,candidateFrame,elapsed]);
  const [orbit,setOrbit]=useState<ListeningAngle>();
  const togglePlayback=useCallback(()=>setPlaying(value=>!value),[]);
  const audio=useReplayAudio({
    vehicle,track,lap:comparison.candidate,frame:candidateFrame,baseline:baselineFrame,showBaseline,
    view:mainView==='drive'?drivingCamera:'map',rate,orbit,
  },playing,togglePlayback,buffering);
  const selected=focusedCornerId(comparison.candidate,candidateFrame,track.lengthM);
  useEffect(()=>{
    try{
      localStorage.setItem(FORMULA_DEFAULT_KEY,'1');
      localStorage.setItem(OPTIMIZED_DEFAULT_KEY,'1');
    }catch{/* Continue when storage is unavailable. */}
  },[]);
  useEffect(()=>{reconcileSession(current=>current.trackId===track.id&&current.vehicleId===baseVehicle.id?normalizeStudyBaselines(current,track,baseVehicle):current);},[track,baseVehicle,session.vehicleConfiguration,reconcileSession]);
  const updateLens=useCallback((next:TrackLens)=>setLens(previous=>
    previous.empty===next.empty&&previous.fullLap===next.fullLap&&previous.carVisible===next.carVisible&&
    Math.abs(previous.startProgress-next.startProgress)<1e-6&&Math.abs(previous.endProgress-next.endProgress)<1e-6
      ?previous:next),[]);
  useEffect(()=>{if(link?.session===session)return;const timer=setTimeout(()=>{try{saveSession(session);}catch{/* Preset export remains available if browser storage is full. */}},250);return()=>clearTimeout(timer);},[session]);
  useEffect(()=>{try{localStorage.setItem('smartrace.view.v1',JSON.stringify({view:mainView,camera:drivingCamera}));}catch{/* View selection works without storage. */}},[mainView,drivingCamera]);
  useEffect(()=>{setElapsed(link?.session===session?initialTime:0);setPlaying(false);setPlaybackEpoch(value=>value+1);},[track.id,vehicle.id,session.activeDirection]);
  // Keep Play armed while the 3D view loads or changes renderers. Start
  // a fresh clock on its first displayed pose so no part of the lap is lost.
  useLayoutEffect(()=>{
    if(!playing||buffering)return;
    const step=replayClock(performance.now());
    let id:number;
    function tick(now:number) {
      const dt=step(now);
      if(dt>0)setElapsed(value=>(value+dt*rate)%comparison.candidate.lapTimeS);
      id=requestAnimationFrame(tick);
    }
    id=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(id);
  },[playing,buffering,rate,comparison.candidate.lapTimeS]);
  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),2500);return()=>clearTimeout(id);},[notice]);
  const updateCandidate=useCallback((fn:(setup:LineSetup)=>LineSetup)=>{
    setSession(current=>{
      const direction=current.activeDirection,pair=current.setupsByDirection[direction];
      return {...current,setupsByDirection:{...current.setupsByDirection,
        [direction]:{...pair,candidate:fn(pair.candidate)}}};
    });
  },[]);
  const setParameter=useCallback((key:ParameterKey,value:number,scope:ParameterScope)=>{
    setPlaying(false);
    updateCandidate(setup=>scope==='global'?{...setup,global:{...setup.global,[key]:value}}:
      {...setup,corners:{...setup.corners,[selected]:{...setup.corners[selected],[key]:value-setup.global[key]}}});
  },[selected,updateCandidate]);
  const reset=useCallback((scope:ParameterScope)=>{
    setPlaying(false);
    updateCandidate(setup=>scope==='global'?optimizedSetupFor(track,vehicle,setup.direction):resetOptimizedCorner(setup,selected,track,vehicle));
    setNotice(scope==='global'?(optimization?'OPTIMIZED DIRECTION RESTORED':'DIRECTION SETUP RESET'):
      (optimization?'OPTIMIZED SECTION RESTORED':'SECTION RESET'));
  },[selected,track,vehicle,optimization,updateCandidate]);
  function applyOptimized(){setPlaying(false);updateCandidate(setup=>optimizedSetupFor(track,vehicle,setup.direction));restartPlayback();setNotice('OPTIMIZED SETUP APPLIED');}
  function applyFastest(setup:LineSetup){
    if(!optimization||pending||setup.direction!==optimization.direction||setup.spline?.trackId!==track.id)return;
    setPlaying(false);
    updateCandidate(()=>structuredClone(setup));
    restartPlayback();
    setNotice('FASTEST TESTED LINE APPLIED');
  }
  function applyDriver(setup:LineSetup) {
    setPlaying(false);
    updateCandidate(()=>structuredClone(setup));
    restartPlayback();
  }
  function applyReference(){setPlaying(false);updateCandidate(setup=>defaultLineSetup(setup.direction));restartPlayback();setNotice('ORIGINAL PARAMETERS APPLIED');}
  const pinBaseline=useCallback(()=>{
    startTransition(()=>setSession(current=>{
      const direction=current.activeDirection,pair=current.setupsByDirection[direction];
      return {...current,setupsByDirection:{...current.setupsByDirection,
        [direction]:{...pair,base:structuredClone(pair.candidate)}}};
    }));
    setNotice('CANDIDATE PINNED AS BASELINE');
  },[]);
  const resetBaseline=useCallback(()=>{
    setSession(current=>resetStudyBaseline(current,track,baseVehicle));
    setNotice(optimization?'OPTIMIZED BASELINE RESTORED':'REFERENCE BASELINE RESTORED');
  },[track,baseVehicle,optimization]);
  const seek=useCallback((progress:number)=>{setPlaying(false);setPlaybackEpoch(value=>value+1);setElapsed(sampleLapAtProgress(comparison.candidate,Math.min(.999999,progress)).timeS);},[comparison.candidate]);
  const seekFromModel=useCallback((progress:number)=>{seek(progress);setDrawer(null);},[seek]);
  const selectSection=useCallback((id:string)=>{const apex=candidateApexes.find(item=>item.cornerId===id);if(apex)seek(apex.progress);},[candidateApexes,seek]);
  const watchTrace=useCallback<WatchTrace>((reference,progress)=>{
    if(reference.lap!==candidateLap||pending)return;
    setMainView('drive');
    setTrace(reference);
    seekFromModel(progress);
  },[pending,seekFromModel,candidateLap,setMainView]);
  function setDirection(direction:TravelDirection){setPlaying(false);startTransition(()=>setSession(current=>({...current,activeDirection:direction})));}
  function restartPlayback(){setElapsed(0);setPlaying(false);setPlaybackEpoch(value=>value+1);}
  function loadStudy(next:CircuitStudySession){
    setPlaying(false);
    void visit(next.trackId,()=>canonicalBaselines(next,layoutsFor(next.trackId)),next,()=>{
      restartPlayback();
      setNotice('STUDY LOADED');
    });
  }
  function chooseVehicle(id:string){const nextProfile=vehicleProfiles.find(item=>item.id===id)!;startTransition(()=>setSession(current=>switchStudyVehicle(current,track,baseVehicle,nextProfile,loadPreferredVehicleConfiguration(id))));restartPlayback();}
  function applyConfiguration(input:VehicleConfiguration|null){
    const configuration=input?validateVehicleConfiguration(input,vehicleProfiles):null;
    const id=configuration?.baseVehicleId||baseVehicle.id;
    let saved=true;try{rememberVehicleConfiguration(id,configuration);}catch{saved=false;}
    const nextProfile=vehicleProfiles.find(item=>item.id===id)!;
    startTransition(()=>setSession(current=>switchStudyVehicle(current,track,baseVehicle,nextProfile,configuration)));restartPlayback();
    setNotice(saved?'VEHICLE CONFIGURATION APPLIED':'VEHICLE APPLIED · LOCAL SAVE UNAVAILABLE');
  }
  function importElevation(input:unknown){
    const original=tracks.find(item=>item.id===track.id)!;
    const profile=validateElevationProfile(input,original);
    const next={...elevationProfiles,[track.id]:profile};
    const saved=saveElevationProfiles(next);
    cancelVisit();
    startTransition(()=>setElevationProfiles(next));restartPlayback();
    setNotice(saved?'ELEVATION APPLIED':'ELEVATION APPLIED · LOCAL SAVE UNAVAILABLE');
    return saved?'PROFILE APPLIED AND SAVED':'PROFILE APPLIED FOR THIS VISIT; LOCAL SAVE UNAVAILABLE';
  }
  function resetElevation(){
    const next={...elevationProfiles};delete next[track.id];
    const saved=saveElevationProfiles(next);cancelVisit();startTransition(()=>setElevationProfiles(next));restartPlayback();
    setNotice(saved?'REFERENCE ELEVATION RESTORED':'RESTORED FOR THIS VISIT · LOCAL SAVE UNAVAILABLE');
  }
  const replayView=mainView==='drive'?drivingCamera:'map';
  const freshUrl=useMemo(()=>{
    if(!travel||travel==='loading')return;
    const target=travel.study??{trackId:travel.id,vehicleId:vehicle.id,vehicleConfiguration:session.vehicleConfiguration,activeDirection:'forward' as const};
    return replayAddress(window.location.href,target,replayView,travel.study?sessionToHash(travel.study):'');
  },[travel,vehicle.id,session.vehicleConfiguration,replayView]);
  const guide=TURN_GUIDES[track.id]?.[session.activeDirection]?.[selected];
  const chooseTrack=useCallback((id:string)=>{
    if(id===track.id){cancelVisit();return;}
    setPlaying(false);
    void visit(id,current=>freshSession(id,current.vehicleId,current.vehicleConfiguration||null,layoutsFor(id)));
  },[cancelVisit,visit,track.id,layoutsFor]);
  const header=useMemo(()=><HeaderControls tracks={tracks} track={track} vehicles={vehicleProfiles} vehicleId={vehicle.id} vehicleConfigured={!!session.vehicleConfiguration} direction={session.activeDirection} onTrack={chooseTrack} onVehicle={chooseVehicle} onVehicleConfigure={()=>{setPlaying(false);setDrawer('vehicle');}} onDirection={setDirection} onSave={()=>setDrawer('presets')} onLoad={()=>setDrawer('presets')} onModel={()=>setDrawer('model')}/>,[track,chooseTrack,baseVehicle,vehicle,session.activeDirection,session.vehicleConfiguration]);
  return <div className="smartrace-app">
    {header}
    <main className="workspace">
      <BehindScene held={held}><SectionRail comparison={comparison} selectedId={selected} onSelect={selectSection}/></BehindScene>
      <section className="scene-viewport" aria-label={t('Circuit viewing area')} data-view={mainView} aria-busy={pending||travel==='loading'}>
        {travel&&<output className="study-pending" role="status">
          {travel==='loading'?t('Loading racing lines…'):<>{t('The racing lines could not be loaded.')}
            <div className="study-actions">
              <button type="button" onClick={travel.retry}>{t('Retry')}</button>
              <a href={freshUrl} target="_blank" rel="noopener noreferrer">{t('Open in new tab')} <LinkArrow/></a>
            </div></>}
        </output>}
        {!travel&&(pending||failed)&&<output className="study-pending" role="status">{t(failed?'Unable to solve this edit. Showing the previous lap.':'Updating lap…')}</output>}
        <SoundControls change={audio.change} mix={audio.mix} status={audio.status} watchLevels={audio.watchLevels}/>
        <ViewModeControls view={mainView} camera={drivingCamera} onView={setMainView} onCamera={setDrivingCamera}/>
        <div className={`view-surface map-surface ${mainView==='map'?'is-active':''}`} aria-hidden={mainView!=='map'} inert={mainView!=='map'}>
          {(mainView==='map'||mapVisited)&&<RetainedMap hidden={mainView==='drive'} track={track} candidate={comparison.candidate} baseline={comparison.base} candidateFrame={candidateFrame} baselineFrame={baselineFrame} selectedId={selected} showBaseline={showBaseline} playing={playing&&mainView==='map'} onLensChange={updateLens} onBaselineVisibility={()=>setShowBaseline(value=>!value)} onSelect={selectSection} onSeek={seek}/>}
        </div>
        {mainView==='drive'&&<div className="view-surface is-active drive-surface">
          <DriveErrorBoundary onMapView={()=>setMainView('map')}>
            <Suspense fallback={<div className="drive-status" role="status">{t('Loading 3D view…')}</div>}>
              <DriveViewport onReadyChange={setDriveReady} onInspection={setOrbit} useCameraLink={useCameraLink} transportHeight={transportHeight} baseline={comparison.base} baselineFrame={baselineFrame} showBaseline={showBaseline} onBaselineVisibility={()=>setShowBaseline(value=>!value)} track={track} lap={comparison.candidate} frame={candidateFrame} vehicle={vehicle} cameraMode={drivingCamera} playing={playing} onPause={()=>setPlaying(false)} onMapView={()=>setMainView('map')}/>
            </Suspense>
          </DriveErrorBoundary>
        </div>}
        {mainView==='drive'&&<ReplayControls onFullscreen={setFullscreen} playing={playing} time={candidateFrame.playbackTimeS} duration={candidateLap.lapTimeS} rate={rate} onPlay={audio.onPlay} onRestart={restartPlayback} onRate={setRate} onScrub={seconds=>{setPlaying(false);setPlaybackEpoch(v=>v+1);setElapsed(Math.min(seconds,candidateLap.lapTimeS-.00001))}}/>}
        {watching&&<ReplayReference trace={watching} bin={traceStation(candidateFrame.progress,watching.model.length,watching.clock?.origin)}
          inspect={inspectTrace} remove={removeTrace}/>}
        <SectorTimingOverlay track={track} lap={comparison.candidate} frame={candidateFrame} view={mainView} playing={playing} playbackEpoch={playbackEpoch}/>
        {track.sources.some(source=>source.url.includes('openstreetmap.org'))&&<a className="scene-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{t('© OpenStreetMap contributors')}</a>}
      </section>
      <BehindScene held={held}><TurnInspector onInspect={inspectCorner} trackLengthM={track.lengthM} comparison={comparison} frame={candidateFrame} selectedId={selected} setup={active.candidate} vehicle={vehicle} guide={guide} onParameter={setParameter} onReset={reset} onSetBaseline={pinBaseline} onResetBaseline={resetBaseline}/></BehindScene>
    </main>
    <BehindScene held={held}><TelemetryDock candidate={comparison.candidate} baseline={comparison.base} frame={candidateFrame} elapsed={candidateFrame.playbackTimeS} playing={playing} rate={rate} showBaseline={showBaseline} selectedId={selected} trackLength={track.lengthM} mode={mainView} lens={mainView==='map'?lens:FULL_LENS} onPlay={audio.onPlay} onRestart={restartPlayback} onRate={setRate} onSeek={seek}/></BehindScene>
    {notice&&<output className="app-notice" aria-live="polite">{t(notice)}</output>}
    {drawer==='presets'&&<PresetDrawer view={replayView} session={session} tracks={tracks} vehicles={vehicleProfiles} onLoad={loadStudy} onClose={()=>setDrawer(null)}/>}
    {(drawer==='model'||drawer==='pace'||drawer==='watch'||drawer==='surface'||cornerStudy)&&<ModelDrawer onWatch={watchTrace}
      surface={drawer==='surface'} onDriveSection={progress=>{
        if(pending)return;
        removeTrace();
        setMainView('drive');
        seekFromModel(progress);
      }}
      paceTarget={cornerStudy?{year:cornerStudy.year,channel:'speed'}:drawer==='pace'?link?.paceTarget:drawer==='watch'?watching?.target:undefined}
      paceSection={cornerStudy?cornerStudy.turn:drawer==='pace'?link?.paceSection:drawer==='watch'?watchSection(watching,candidateFrame.progress):undefined} progress={drawer==='surface'&&link?link.progress:candidateFrame.progress} onSeek={seekFromModel} track={track} vehicle={vehicle} comparison={comparison} optimization={optimization} onApplyOptimized={applyOptimized} onApplyFastest={applyFastest} onApplyDriver={applyDriver} pending={pending||active.candidate!==candidateSetup} onApplyReference={applyReference} onElevationImport={importElevation} onElevationReset={resetElevation} onClose={()=>setDrawer(null)}/>}
    {drawer==='vehicle'&&<VehicleConfigModal track={track} lap={candidateLap} pending={pending} baseVehicle={baseVehicle} configuration={session.vehicleConfiguration} onApply={applyConfiguration} onClose={()=>setDrawer(null)}/>}
  </div>;
}
