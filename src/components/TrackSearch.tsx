import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {TrackDefinition} from '../model';
import {searchTracks} from '../lib/trackSearch';
import {Icon} from './Icons';
import {useI18n} from '../i18n';

export function TrackSearch({tracks,track,onTrack}:{tracks:TrackDefinition[];track:TrackDefinition;onTrack:(id:string)=>void}){
  const {t}=useI18n();
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0);
  const host=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const listId=`track-results-${useId().replaceAll(':','')}`;
  const results=useMemo(()=>searchTracks(tracks,query),[tracks,query]);
  const highlighted=Math.min(active,Math.max(0,results.length-1));
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(!host.current?.contains(event.target as Node))setOpen(false);};
    document.addEventListener('pointerdown',outside);
    return()=>document.removeEventListener('pointerdown',outside);
  },[]);
  useEffect(()=>{if(open)host.current?.querySelector(`[data-option-index="${highlighted}"]`)?.scrollIntoView({block:'nearest'});},[open,highlighted]);
  function choose(next:TrackDefinition){onTrack(next.id);setOpen(false);setQuery('');}
  return <div className="track-search track-select" ref={host} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpen(false);}}>
    <div className="track-search-field">
      <input ref={input} type="text" role="combobox" aria-label={t('Circuit layout')} aria-autocomplete="list" aria-expanded={open} aria-controls={listId} aria-activedescendant={open&&results[highlighted]?`${listId}-${results[highlighted].id}`:undefined}
        value={open?query:t(track.name)} title={t(track.name)} placeholder={t('Search circuits…')} autoComplete="off" spellCheck={false}
        onFocus={()=>{setQuery('');setActive(0);setOpen(true);}}
        onClick={()=>{if(!open){setQuery('');setActive(0);setOpen(true);}}}
        onChange={event=>{setQuery(event.target.value);setActive(0);setOpen(true);}}
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing||event.key==='Process')return;
          if(!open&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&(event.key.length===1||event.key==='Backspace'||event.key==='Delete')){event.preventDefault();setQuery(event.key.length===1?event.key:'');setActive(0);setOpen(true);}
          else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(!open){setQuery('');setOpen(true);setActive(0);}else setActive(index=>(index+(event.key==='ArrowDown'?1:-1)+Math.max(1,results.length))%Math.max(1,results.length));}
          else if(event.key==='Enter'&&open){event.preventDefault();if(results[highlighted])choose(results[highlighted]);}
          else if(event.key==='Escape'){event.preventDefault();setOpen(false);setQuery('');}
        }}/>
      <button type="button" aria-label={t('Show circuit choices')} tabIndex={-1} onMouseDown={event=>event.preventDefault()} onClick={()=>{if(open)setOpen(false);else{input.current?.focus();setQuery('');setActive(0);setOpen(true);}}}><Icon name="chevron"/></button>
    </div>
    {open&&<div className="track-search-results" id={listId} role="listbox" aria-label={t('Matching circuits')}>
      {results.length?results.map((item,index)=><button type="button" role="option" id={`${listId}-${item.id}`} key={item.id} data-option-index={index} aria-selected={item.id===track.id} className={`track-search-option ${index===highlighted?'is-highlighted':''}`} tabIndex={-1}
        onMouseDown={event=>event.preventDefault()} onPointerMove={()=>setActive(index)} onClick={()=>choose(item)}>
        <span>{t(item.name)}</span><small>{t('{length} km · {turns} turns · {direction}',{length:(item.lengthM/1000).toFixed(3),turns:item.corners.length,direction:t(item.canonicalDirection==='clockwise'?'CW':'CCW')})}</small>
      </button>):<div className="track-search-empty" role="status">{t('No matching circuits.')}</div>}
    </div>}
  </div>;
}
