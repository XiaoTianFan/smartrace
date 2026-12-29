import {useEffect,useState,type CSSProperties} from 'react';
import {LANGUAGE_STORAGE_KEY,type Language} from '../i18n/preferences';
import {cars,views,profile,replay,selection,type View} from './models';

const journal='https://github.com/XiaoTianFan/smartrace/blob/master/docs/reference/coachwork.md';
const dimensions=[['Length','车长'],['Width','车宽'],['Wheelbase','轴距'],['Height','车高']];
const numbers=new Intl.NumberFormat('en-US');

function Arrow({diagonal=false,stroke='#f4f6fa'}){
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={diagonal?2.5:1.7}>
    <path d={diagonal?'M5 19 19 5M6 5h13v13':'M2 12h19m-6-6 6 6-6 6'}/>
  </svg>;
}

function Ruler({view}:{view:View}){
  // 200 px/m in the orthographic plates. The scale is inset symmetrically
  // by 20 cm on the long views or 10 cm on the end elevations.
  const marks=view.width===1280?6:3;
  return <div className="ruler" aria-hidden="true">
    {Array.from({length:marks+1},(_,i)=>
      <span key={i} style={{left:(i/marks)*100+'%'}}>{i}{i===marks&&<small>m</small>}</span>)}
  </div>;
}

interface Photos {
  old:string;
  current:string;
  label:string;
  view:View;
  zh:boolean;
  split:number;
  onChange:(percent:number)=>void;
}

function Plates({old,current,label,view,zh,split,onChange}:Photos){
  const [failed,fail]=useState(false);
  const [loaded,setLoaded]=useState(0);
  const ready=loaded===3;
  const previous=zh?'原版':'Previous',rebuilt=zh?'重制版':'Rebuilt';
  const status=zh?'拖动分隔线比较车辆':'Drag to compare the two cars';
  const image={width:view.width,height:view.height,onError:()=>fail(true),draggable:false};
  return <section className={'comparison '+(view.width===640?'end':'long')} aria-label={label}>
    <div className="plate" data-ready={ready} aria-busy={!ready&&!failed}
      style={{aspectRatio:view.width+'/'+view.height,'--split':split+'%'} as CSSProperties}>
      {failed?<div className="missing" role="alert">
        <a href={journal}>{zh?'图片加载失败，查看参考资料':'Image unavailable. See the reference notes.'}</a>
      </div>:<>
        <img {...image} src={current} alt={rebuilt+' · '+label} onLoad={()=>setLoaded(n=>n|1)}/>
        <img {...image} className="previous" src={old} alt={previous+' · '+label} onLoad={()=>setLoaded(n=>n|2)}/>
        <input className="divider" aria-label={status} type="range" min={0} max={100} value={split}
          aria-valuetext={previous+' '+split+'%, '+rebuilt+' '+(100-split)+'%'}
          onChange={e=>onChange(e.currentTarget.valueAsNumber)}/>
        <div className="handle" aria-hidden="true">
          <svg viewBox="0 0 38 38" fill="none">
            <circle cx="19" cy="19" r="18" fill="white"/>
            <path d="m15 13-6 6 6 6m8-12 6 6-6 6" stroke="#111417" strokeWidth="2.3"/>
          </svg>
        </div>
        <button className="tag start" onClick={()=>onChange(split===100?35:100)} aria-pressed={split===100}>{previous}</button>
        <button className="tag finish" onClick={()=>onChange(split===0?35:0)} aria-pressed={split===0}>{rebuilt}</button>
      </>}
    </div>
    <Ruler view={view}/>
  </section>;
}

interface Props {photos:Record<string,string>;initialLanguage:Language;search:string}

export function Studio({photos,initialLanguage,search}:Props){
  const [{car,view,split},select]=useState(()=>selection(search));
  const [lang,language]=useState(initialLanguage);
  const zh=lang==='zh-CN';
  const i=zh?1:0;
  const title=zh?'车辆对比':'Vehicle studio';
  const label=car.label[i]+' · '+view.label[i];
  useEffect(()=>{
    document.documentElement.lang=lang;
    document.title=label+' · '+title+' · SmartRace';
  },[lang,label,title]);
  useEffect(()=>{
    // Replace the current URL once per interaction, including a held drag.
    // Back returns directly to the user's racing study.
    const handle=setTimeout(()=>{
      const params=new URLSearchParams({car:car.id,angle:view.id,split:String(split)});
      history.replaceState(null,'',location.pathname+'?'+params);
    },120);
    return ()=>clearTimeout(handle);
  },[car,view,split]);
  function changeLanguage(){
    const next=zh?'en':'zh-CN';
    language(next);
    try{localStorage.setItem(LANGUAGE_STORAGE_KEY,next)}catch{/* Private mode. */}
  }

  return <>
    <header className="mast">
      <a href="/" className="wordmark">SmartRace</a>
      <h1>{title}</h1>
      <button className="language" onClick={changeLanguage} lang={zh?'en':'zh-CN'}>{zh?'EN':'中文'}</button>
      <a className="open" href={replay(car,view)}>{zh?'打开回放':'Open replay'}<Arrow diagonal stroke="#0c0e10"/></a>
    </header>
    <main>
      <div className="toolbar">
        <div className="cars" role="group" aria-label={zh?'车辆':'Car'}>
          {cars.map(item=><button key={item.id} aria-pressed={item===car}
            onClick={()=>select({car:item,view,split})}>{item.label[i]}</button>)}
        </div>
        <div className="angles" role="group" aria-label={zh?'视图':'Angle'}>
          {views.map(item=><button key={item.id} aria-pressed={item===view}
            onClick={()=>select({car,view:item,split})}>{item.label[i]}</button>)}
        </div>
      </div>
      <Plates key={car.id+view.id} old={photos[profile(car,view,'old')]} current={photos[profile(car,view,'new')]}
        view={view} zh={zh} label={label} split={split} onChange={value=>select({car,view,split:value})}/>
      <dl className="metrics" aria-label={zh?'原版与重制版尺寸':'Previous and rebuilt dimensions'} aria-live="polite">
        {dimensions.map(([en,cn],n)=><div key={en}>
          <dt>{zh?cn:en}</dt>
          <dd><span>{numbers.format(car.old[n])}</span><Arrow/>
            <b>{numbers.format(car.new[n])}</b><small>mm</small></dd>
        </div>)}
      </dl>
      <footer>
        <p>{view.width===1280
          ?zh?'前后轴的中点固定，可以直接比较前后悬和轴距。':'The axle midpoint stays fixed so the overhangs and wheelbase can be compared directly.'
          :zh?'车身中线和地面固定，可以直接比较宽度和高度。':'Both cars share a centreline and ground plane so you can compare width and height.'}</p>
        <a href={journal+'#'+car.note} target="_blank" rel="noreferrer">{zh?'参考资料':'Reference notes'}<Arrow diagonal stroke="#d8f266"/></a>
      </footer>
    </main>
  </>;
}
