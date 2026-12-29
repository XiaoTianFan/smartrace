import {use,useEffect,useMemo,useState,startTransition} from 'react';
import type {LapResult,LineSetup,TrackDefinition,VehicleProfile} from '../model/schema';
import {replayLaps} from './replayLaps';
import {liveQueue} from './liveReplay';

function useResolved(value:LapResult|Promise<LapResult>){
  return value instanceof Promise?use(value):value;
}

function sourceFor(track:TrackDefinition,vehicle:VehicleProfile,stock?:LapResult){
  if(typeof Worker!=='undefined')return liveQueue.forStudy(track,vehicle,stock);
  return {get:replayLaps(track,vehicle,stock),has:()=>true};
}

type Snapshot={source:ReturnType<typeof sourceFor>;setup:LineSetup;lap:LapResult};

/** Study changes prepare the first pair through Suspense. During a subsequent
 * slider drag the controls remain live while the last complete lap stays on
 * screen. No superseded result can replace a newer edit or another layout.
 */
export function usePreparedLaps(track:TrackDefinition,vehicle:VehicleProfile,
    base:LineSetup,candidate:LineSetup,stock?:LapResult){
  const source=useMemo(()=>sourceFor(track,vehicle,stock),[track,vehicle,stock,base.direction]);
  const baseTask=useMemo(()=>source.get(base),[source,base]);
  const baseLap=useResolved(baseTask);
  const [last,commit]=useState<Snapshot>();
  const visible=last?.source===source?last:undefined;
  const candidateLap=useResolved(visible?.lap??source.get(candidate));
  const [rejected,fail]=useState<{source:Snapshot['source'];setup:LineSetup}>();
  const failed=rejected?.source===source&&rejected.setup===candidate;
  const pending=!!visible&&visible.setup!==candidate&&!failed;

  useEffect(()=>{
    if(!visible){commit({source,setup:candidate,lap:candidateLap});return}
    if(!pending)return;
    let current=true;
    async function prepare(){
      // Wait before enqueuing a new miss. When a drag overtakes an in-flight
      // solve the cleanup invalidates this callback before it starts another.
      if(!source.has(candidate))await liveQueue.idle();
      if(!current)return;
      try{
        const lap=await source.get(candidate);
        if(current)startTransition(()=>commit({source,setup:candidate,lap}));
      }catch{
        if(current)fail({source,setup:candidate});
      }
    }
    const timer=setTimeout(()=>void prepare(),source.has(candidate)?0:85);
    return ()=>{current=false;clearTimeout(timer)};
  },[source,candidate,visible,candidateLap,pending]);

  return {baseLap,candidateLap,pending,failed};
}
