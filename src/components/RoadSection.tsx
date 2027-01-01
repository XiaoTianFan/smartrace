import {useMemo,useState} from 'react';
import {buildTrackGeometry,sampleLapAtProgress,type LapResult,type TrackDefinition,type VehicleProfile} from '../model';
import {sectionAt} from '../lib/section';
import {useI18n} from '../i18n';
import './RoadSection.css';

export type RoadSectionProps={
  lap:LapResult;
  track:TrackDefinition;
  vehicle:VehicleProfile;
  progress:number;
  pending?:boolean;
  onDrive:(progress:number)=>void;
};

function SectionDrawing({section,vehicle}:{section:ReturnType<typeof sectionAt>;vehicle:VehicleProfile}){
  const {path,x,y,height,scale,line,left,right}=section;
  const carWidth=vehicle.widthM*scale;
  const ground=y(line.height);
  return <svg className="road-image" viewBox={`0 0 432 ${height}`} aria-hidden="true">
    <path className="road-solid" d={path+' L414 '+height+' H18 Z'}/>
    <path className="road-horizontal" d={`M6 ${ground}H426`}/>
    <path className="road-surface" d={path}/>
    {[left,right].map(p=><circle key={p.u} cx={x(p.u)} cy={y(p.height)} r={3.7} fill="currentColor"/>)}
    <g className="road-marker" transform={`translate(${x(line.u)},${ground}) rotate(${-line.angle}) scale(${carWidth/100})`}>
      {vehicle.id==='aeroFormula'?<>
        <path d="M-36-16H36V-10H-36ZM-26-6L-10-19L-7-32H7L10-19L26-6Z"/>
        <path className="road-tyre" d="M-50-2V-25Q-50-30-45-30H-35Q-30-30-30-25V-2ZM30-2V-25Q30-30 35-30H45Q50-30 50-25V-2Z"/>
        <path d="M-32-40H32V-26H28V-31H-28V-26H-32Z"/>
        <rect className="road-tail" x="-4" y="-16" width="8" height="8"/>
      </>:<>
        <path d="M-46 0V-9H-50V-31L-39-34L-26-51H26L39-34L50-31V-9H46V0H32V-9H-32V0Z"/>
        <path className="road-glass" d="M-32-33L-23-46H23L32-33Z"/>
        <path className="road-tail" d="M-45-26H-26V-20H-45ZM26-26H45V-20H26Z"/>
      </>}
    </g>
    <path className="road-pointer" d={`M${x(line.u)} ${ground+4}l-6 10h12z`}/>
  </svg>;
}

export default function RoadSection({lap,track,vehicle,progress,pending,onDrive}:RoadSectionProps){
  const {t}=useI18n();
  const road=useMemo(()=>buildTrackGeometry(track,lap.direction),[track,lap.direction]);
  const n=road.samples.length;
  const indexAt=(u:number)=>Math.min(n-1,Math.max(0,Math.round(u*n)));
  const [index,move]=useState(()=>indexAt(progress));
  const maximum=useMemo(()=>lap.samples.reduce((best,p)=>Math.abs(p.bankRad)>Math.abs(best.bankRad)?p:best),[lap]);
  const station=road.samples[index];
  const sample=sampleLapAtProgress(lap,station.progress);
  const section=sectionAt(station,sample.lineOffsetM);
  const difference=section.right.height-section.left.height;
  const angle=(deg:number)=>Math.abs(deg)<.05?'0.0°':t(deg>0?'Left {angle}°':'Right {angle}°',{angle:Math.abs(deg).toFixed(1)});
  const meters=Math.round(station.trackSM);
  const apex=road.corners.find(c=>indexAt(c.apexM/track.lengthM)===index);
  const edge=Math.abs(difference)<.005?t('Edges level'):t(difference>0?'Right edge {h} m higher':'Left edge {h} m higher',{h:Math.abs(difference).toFixed(2)});
  return <div className="road-section-body">
    <div className="road-jump">
      <select aria-label={t('Jump to an apex')} value={apex?.id??''} onChange={event=>{
        const target=road.corners.find(c=>c.id===event.target.value);
        if(target)move(indexAt(target.apexM/track.lengthM));
      }}>
        <option value="" disabled>{t('Jump to an apex')}</option>
        {road.corners.map(c=><option key={c.id} value={c.id}>{c.id}{c.label!==c.id?' · '+t(c.label):''}</option>)}
      </select>
      <button type="button" onClick={()=>move(indexAt(maximum.progress))}>{t('Steepest bank')}</button>
    </div>
    <div className="road-distance">
      <output>{meters} m</output>
      <input type="range" min="0" max={n-1} step="1" value={index} aria-label={t('Cross-section distance')}
        aria-valuetext={meters+' m'} onChange={event=>move(event.currentTarget.valueAsNumber)}/>
      <span>{sample.speedKph.toFixed(0)} km/h</span>
    </div>
    <div className="road-surface-stats">
      <span>{t('{w} m wide',{w:section.width.toFixed(2)})}</span><span>{edge}</span>
    </div>
    <SectionDrawing section={section} vehicle={vehicle}/>
    <dl className="road-angles">
      <div><dt>{t('Left edge')}</dt><dd>{angle(section.left.angle)}</dd></div>
      <div><dt>{t('At the car')}</dt><dd>{angle(section.line.angle)}</dd></div>
      <div><dt>{t('Right edge')}</dt><dd>{angle(section.right.angle)}</dd></div>
    </dl>
    <p>{t('Angles show the downhill direction as seen from behind the car. Steepest bank finds the greatest tilt along your line.')}</p>
    <div className="drawer-action-row">
      <button type="button" disabled={pending} onClick={()=>onDrive(station.progress)}>{t('View this point in 3D')}</button>
    </div>
  </div>;
}
