import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {TrackDefinition} from '../model';
import {roundNumber,searchTracks,seasonLayouts,seasons,turnCount,type SeasonFilter} from '../lib/trackSearch';
import {Icon} from './Icons';
import {useI18n} from '../i18n';

// Keep the closed chooser independent of the full 37 road descriptions.
const outlines=new URL('../data/circuit-outlines.svg',import.meta.url).href;

export function TrackSearch({tracks,track,onTrack}:{tracks:TrackDefinition[];track:TrackDefinition;onTrack:(id:string)=>void}){
  const {t}=useI18n();
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0);
  const host=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const listId=`track-results-${useId().replaceAll(':','')}`;
  const [season,setSeason]=useState<SeasonFilter>('all');
  // A closed chooser shows the circuit name only. Never leave an invisible
  // year restriction on the next search (especially when typing after Enter).
  function close(){
    setOpen(false);
    setQuery('');
    setActive(0);
    setSeason('all');
  }
  const options=useMemo(()=>seasonLayouts(tracks,season),[tracks,season]);
  const results=useMemo(()=>searchTracks(options,query,season),[options,query,season]);
  const highlighted=Math.min(active,Math.max(0,results.length-1));
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(!host.current?.contains(event.target as Node))close();};
    document.addEventListener('pointerdown',outside);
    return()=>document.removeEventListener('pointerdown',outside);
  },[]);
  useEffect(()=>{if(open)host.current?.querySelector(`[data-option-index="${highlighted}"]`)?.scrollIntoView({block:'nearest'});},[open,highlighted,season,query]);
  function setFilter(value:SeasonFilter){
    setSeason(value);
    setActive(0);
    input.current?.focus({preventScroll:true});
  }
  function choose(next:TrackDefinition){onTrack(next.id);close();}
  return <div className="track-search track-select" ref={host} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))close();}}>
    <div className="track-search-field">
      <input ref={input} type="text" role="combobox" aria-label={t('Circuit layout')} aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={open&&results[highlighted]?`${listId}-${results[highlighted].id}`:undefined}
        value={open?query:t(track.name)} title={t(track.name)} placeholder={t('Search circuits…')} autoComplete="off" spellCheck={false}
        onFocus={()=>{if(!open){setQuery('');setActive(0);setOpen(true);}}}
        onClick={()=>{if(!open){setQuery('');setActive(0);setOpen(true);}}}
        onChange={event=>{setQuery(event.target.value);setActive(0);setOpen(true);}}
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing||event.key==='Process')return;
          if(!open&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&(event.key.length===1||event.key==='Backspace'||event.key==='Delete')){event.preventDefault();setQuery(event.key.length===1?event.key:'');setActive(0);setOpen(true);}
          else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(!open){setQuery('');setOpen(true);setActive(0);}else setActive(index=>(index+(event.key==='ArrowDown'?1:-1)+Math.max(1,results.length))%Math.max(1,results.length));}
          else if(event.key==='Enter'&&open){event.preventDefault();if(results[highlighted])choose(results[highlighted]);}
          else if(event.key==='Escape'){event.preventDefault();close();}
        }}/>
      <button type="button" aria-label={t('Show circuit choices')} tabIndex={-1} onMouseDown={event=>event.preventDefault()} onClick={()=>{if(open)close();else{input.current?.focus();setQuery('');setActive(0);setOpen(true);}}}><Icon name="chevron"/></button>
    </div>
    {open&&<div className="track-search-results" onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();input.current?.focus();close();}
    }}>
      <div className="track-seasons" role="group" aria-label={t('Grand Prix calendar')}>
        {seasons.map(year=><button type="button" key={year} aria-pressed={season===year}
          onPointerDown={e=>e.preventDefault()} onClick={()=>setFilter(year)}>
          {year==='all'?t('All layouts'):year}
        </button>)}
      </div>
      {season!=='all'&&<div className="track-season-caption">
        <span>{season==='2027'?t('F1 · scheduled rounds'):t('F1 · race order')}</span>
        <span>{t('{n} circuits',{n:options.length})}</span>
      </div>}
      <div className="track-result-list" id={listId} role="listbox" aria-label={t('Matching circuits')}>
      {results.length?results.map((item,index)=><button type="button" role="option" id={`${listId}-${item.id}`} key={item.id} data-option-index={index} aria-selected={item.id===track.id} className={`track-search-option ${index===highlighted?'is-highlighted':''}`} tabIndex={-1}
        onMouseDown={event=>event.preventDefault()} onPointerMove={event=>{if(event.pointerType==='mouse')setActive(index);}} onClick={()=>choose(item)}>
        <svg className="circuit-outline" width="64" height="40" viewBox="0 0 640 400" aria-hidden="true" focusable="false">
          <use href={outlines+'#'+item.id}/>
        </svg>
        <span>{season!=='all'&&<b>{String(roundNumber(season,item.id)).padStart(2,'0')}</b>}{t(item.name)}</span><small>{t('{length} km · {turns} turns · {direction}',{length:(item.lengthM/1000).toFixed(3),turns:turnCount(item),direction:t(item.canonicalDirection==='clockwise'?'CW':'CCW')})}</small>
      </button>):<div className="track-search-empty" role="status">{t('No matching circuits.')}</div>}
      </div>
    </div>}
  </div>;
}
