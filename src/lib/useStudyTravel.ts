import {startTransition,useCallback,useLayoutEffect,useRef,useState,type SetStateAction} from 'react';
import type {CircuitStudySession as Study} from '../model/schema';
import {prepareOptimizedTrack} from './optimizedDefaults';

interface Request {
  arrival?:symbol;
  onArrival?:()=>void;
}
type Status='loading'|{retry:()=>void;id:string;study?:Study};

/** A track switch can suspend twice, first on the catalog and then while
 * React prepares the replay. Only the last selection may become visible. */
export function useStudyTravel(initial:()=>Study,prepare=prepareOptimizedTrack){
  const [session,commit]=useState(initial);
  const [travel,setTravel]=useState<Status>();
  const [arrival,markArrival]=useState<symbol>();
  const request=useRef<Request|undefined>(undefined);
  const displayed=useRef(session);

  useLayoutEffect(()=>{
    displayed.current=session;
    const active=request.current;
    if(active?.arrival&&active.arrival===arrival){
      request.current=undefined;
      active.onArrival?.();
    }
  },[session,arrival]);

  const cancelVisit=useCallback(()=>{
    const active=request.current;
    if(!active)return;
    request.current=undefined;
    // A transition already waiting for a lap can finish later. Put the
    // displayed study after it in React's update queue before accepting edits.
    if(active.arrival)commit(displayed.current);
    setTravel(undefined);
  },[]);

  const setSession=useCallback((change:SetStateAction<Study>)=>{
    cancelVisit();
    commit(change);
  },[cancelVisit]);

  const visit=useCallback(async function go(id:string,make:(current:Study)=>Study,study?:Study,onArrival?:()=>void){
    cancelVisit();
    const ticket:Request={onArrival};
    request.current=ticket;
    setTravel('loading');
    const loading=prepare(id,true);
    if(loading){
      const ok=await loading;
      if(request.current!==ticket)return;
      if(!ok){
        setTravel({id,study,retry:()=>{void go(id,make,study,onArrival);}});
        return;
      }
    }
    // Use the queued session, including a car selected while its replay
    // is still loading. Mark arrival in the same transition, so the updater
    // can stay pure even when React suspends or replays it.
    const marker=Symbol();
    ticket.arrival=marker;
    startTransition(()=>{
      commit(make);
      markArrival(marker);
      setTravel(undefined);
    });
  },[prepare,cancelVisit]);

  // Baseline reconciliation when a previous lap settles is not a user edit.
  // It must not interrupt a newer circuit or preset still downloading.
  return {session,setSession,reconcileSession:commit,travel,visit,cancelVisit};
}
