import { useI18n } from '../i18n';
import {useState} from 'react';
import {frictionAtFrame,sampleLapAtTime,type LapFrame,type LapResult} from '../model';

type Scope='total'|'front'|'rear';
const labels:Record<Scope,string>={total:'Total',front:'Front',rear:'Rear'};
const G=9.80665,centerX=128,centerY=116,radius=88;
const percent=(value:number)=>`${(value*100).toFixed(0)}%`;
const signed=(value:number)=>`${value<0?'−':'+'}${Math.abs(value).toFixed(2)}`;
function position(lateral:number,longitudinal:number){
  const length=Math.hypot(lateral,longitudinal),scale=length>1.16?1.16/length:1;
  return {x:centerX-lateral*radius*scale,y:centerY-longitudinal*radius*scale};
}

/** The shared lap solution owns the force vector and its short, seekable history. */
export function FrictionCircle({lap,frame}:{lap:LapResult;frame:LapFrame}){
  const {t} = useI18n();
  const [requestedScope,setScope]=useState<Scope>('total');
  const snapshot=frictionAtFrame(frame);
  const scope:Scope=snapshot?.[requestedScope]?requestedScope:'total';
  if(!snapshot)return <section className="friction-panel friction-unavailable" aria-label={t("Friction circle")}>{t("Friction data unavailable.")}</section>;
  const current=snapshot[scope]||snapshot.total;
  const point=position(current.lateral,current.longitudinal);
  const trail=Array.from({length:17},(_,index)=>{
    const history=frictionAtFrame(sampleLapAtTime(lap,frame.timeS-(16-index)*.075));
    const at=history?.[scope];return at?position(at.lateral,at.longitudinal):null;
  }).filter((p):p is {x:number;y:number}=>!!p);
  trail.push(point);
  const path=trail.map((p,index)=>`${index?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  const phase=current.longitudinal<-.015?'braking':current.longitudinal>.015?'driving':'coasting';
  const longitudinalG=snapshot.tireLongitudinalMps2/G,lateralG=snapshot.tireLateralMps2/G;
  return <section className={`friction-panel friction-${phase}`} data-progress={frame.progress.toFixed(6)} data-scope={scope}
    data-longitudinal={current.longitudinal.toFixed(6)} data-lateral={current.lateral.toFixed(6)} data-utilization={current.utilization.toFixed(6)} aria-label={t("Live tyre friction circle")}>
    <div className="friction-topline">
      <div className="friction-scope" role="group" aria-label={t("Friction circle axle")}>
        {(['total','front','rear'] as const).map(item=><button key={item} type="button" aria-pressed={scope===item} disabled={!snapshot[item]} onClick={()=>setScope(item)}>{t(labels[item])}</button>)}
      </div>
      <output className="friction-use" aria-label={t("{axle} combined grip use",{axle:t(labels[scope])})}>{percent(current.utilization)}</output>
    </div>
    <svg className="friction-diagram" viewBox="0 0 256 234" role="img" aria-label={t('{axle} friction circle, {used} used; {lateral} {side} and {longitudinal} {phase}',{axle:t(labels[scope]),used:percent(current.utilization),lateral:percent(Math.abs(current.lateral)),side:t(current.lateral>=0?'left':'right'),longitudinal:percent(Math.abs(current.longitudinal)),phase:t(current.longitudinal>=0?'drive':'brake')})}>
      <path d={`M${centerX-radius} ${centerY}H${centerX+radius}M${centerX} ${centerY-radius}V${centerY+radius}`} className="friction-axis"/>
      <circle cx={centerX} cy={centerY} r={radius*.5} className="friction-half"/>
      <circle cx={centerX} cy={centerY} r={radius} className="friction-limit"/>
      <text x={centerX} y={13} textAnchor="middle" className="friction-axis-label">{t("DRIVE")}</text>
      <text x={centerX} y={225} textAnchor="middle" className="friction-axis-label">{t("BRAKE")}</text>
      <text x={14} y={centerY+3} textAnchor="middle" className="friction-axis-label">{t("L")}</text>
      <text x={242} y={centerY+3} textAnchor="middle" className="friction-axis-label">{t("R")}</text>
      <text x={centerX+radius*.73} y={centerY-radius*.72-6} className="friction-scale-label">100%</text>
      <text x={centerX+7} y={centerY-radius*.5+3} className="friction-scale-label">50</text>
      <path d={path} className="friction-trail"/>
      <line x1={centerX} y1={centerY} x2={point.x} y2={point.y} className="friction-vector"/>
      <path d={`M${point.x-7} ${point.y}H${point.x+7}M${point.x} ${point.y-7}V${point.y+7}`} className="friction-crosshair"/>
      <circle cx={point.x} cy={point.y} r={4.5} className="friction-dot"/>
      <circle cx={centerX} cy={centerY} r={1.7} className="friction-origin"/>
    </svg>
    <div className="friction-axle-meters">
      {(['front','rear'] as const).map(axle=><div key={axle} className={snapshot.limitingAxle===axle?'is-limiting':''}>
        <span>{t(labels[axle])}</span><output>{snapshot[axle]?percent(snapshot[axle]!.utilization):'—'}</output>
        <span className="friction-meter-track"><i style={{width:`${Math.min(100,(snapshot[axle]?.utilization||0)*100)}%`}}/></span>
      </div>)}
    </div>
    <div className="friction-g-values" aria-label={t("Whole vehicle tyre-force equivalents in g")}>
      <div><span>{t("Tyre longitudinal")}</span><output>{signed(longitudinalG)}<small> g</small></output></div>
      <div><span>{t("Tyre lateral")}</span><output>{Math.abs(lateralG)<.005?'·':lateralG>0?t('L'):t('R')} {Math.abs(lateralG).toFixed(2)}<small> g</small></output></div>
    </div>
  </section>;
}
