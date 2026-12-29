import {simulateLap} from '../model/engine';
import type {LapResult,LineSetup,TrackDefinition,VehicleProfile} from '../model/schema';
import {trackOptimizationFingerprint,vehicleOptimizationFingerprint} from '../model/optimizationCatalog';
import {retainRacingApexes} from './racingApex';
import {unpackReplay,type ReplayIdentity} from './replayFile';
import {setupKey} from './replayLaps';
import type {SolveRequest,SolveProgress} from './solve.worker';

type WorkerResult=ArrayBuffer|{lap:LapResult}|SolveProgress;
type WorkerFactory=()=>Worker;
const makeWorker=()=>new Worker(new URL('./solve.worker.ts',import.meta.url),{type:'module',name:'smartrace-lap'});

/** One worker per studio. Calls are serialized, so editing never saturates
 * every core. The last successful track stays in the worker during a study.
 * Keep promises stable across a Suspense retry, including the first mount.
 */
export function createLapQueue(factory:WorkerFactory=makeWorker){
  let worker:Worker|undefined,priorTrack='';
  const cache=new Map<string,Promise<LapResult>>();
  let idle:ReturnType<typeof setTimeout>|undefined;
  let tail:Promise<void>=Promise.resolve();
  function close(){
    clearTimeout(idle);
    worker?.terminate();worker=undefined;priorTrack='';
  }
  function compute(track:TrackDefinition,vehicle:VehicleProfile,record:ReplayIdentity,stock?:LapResult){
    clearTimeout(idle);
    return new Promise<LapResult>((resolve,reject)=>{
      const timeout=()=>failed(new Error('Lap worker stopped making progress'));
      let timer=setTimeout(timeout,30000),completed=0;
      function cleanup(){
        clearTimeout(timer);
        if(worker)worker.onmessage=worker.onerror=worker.onmessageerror=null;
      }
      function failed(error:unknown){
        cleanup();close();reject(error);
      }
      try{
        worker??=factory();
        const request:SolveRequest={record,vehicle};
        if(priorTrack!==record.trackFingerprint)request.track=track;
        if(stock?.vehicleLineFit && stock.direction===record.direction){
          request.initial={grip:stock.setup.gripScale??1,fit:stock.vehicleLineFit};
        }
        worker.onerror=event=>{event.preventDefault();failed(event.error??event.message)};
        worker.onmessageerror=failed;
        worker.onmessage=({data}:MessageEvent<WorkerResult>)=>{
          try{
            if(data instanceof ArrayBuffer){
              const {lap,apexes}=unpackReplay(data,track,vehicle,record);
              retainRacingApexes(track,lap,apexes);
              resolve(lap);
            }else if(data && 'completed' in data){
              // Ten possible line fits, geometry, path and final speed pass.
              // Only real, bounded advances extend the inactivity deadline.
              if(Number.isInteger(data.completed)&&data.completed>completed&&data.completed<=13){
                completed=data.completed;
                clearTimeout(timer);
                timer=setTimeout(timeout,30000);
              }
              return;
            }else if(data?.lap?.trackId===track.id && data.lap.vehicleId===vehicle.id &&
              setupKey(data.lap.setup)===setupKey(record.setup)){
              resolve(data.lap);
            }else throw new Error('Unexpected worker response');
            cleanup();
            idle=setTimeout(close,90000);
          }catch(error){failed(error)}
        };
        worker.postMessage(request);
        priorTrack=record.trackFingerprint;
      }catch(error){failed(error)}
    });
  }
  return {
    close,
    idle:()=>tail,
    forStudy(track:TrackDefinition,vehicle:VehicleProfile,stock?:LapResult){
      const trackFingerprint=trackOptimizationFingerprint(track);
      const vehicleFingerprint=vehicleOptimizationFingerprint(vehicle);
      const identifier=trackFingerprint+'/'+vehicleFingerprint+'/';
      const stockKey=stock&&setupKey(stock.setup);
      const key=(setup:LineSetup)=>identifier+setupKey(setup);
      return {
        has:(setup:LineSetup)=>stockKey===setupKey(setup)||cache.has(key(setup)),
        get(setup:LineSetup){
          const part=setupKey(setup);
          if(stock&&part===stockKey)return stock;
          const id=identifier+part;
          let pending=cache.get(id);
          if(pending)cache.delete(id);
          else{
            const record={trackFingerprint,vehicleFingerprint,setup,direction:setup.direction};
            pending=tail.then(()=>compute(track,vehicle,record,stock))
              // A blocked worker, decoding error or failed chunk must not
              // break a saved session. Keep the original synchronous path.
              .catch(()=>simulateLap(track,vehicle,setup));
            const task=pending;
            tail=task.then(()=>{},()=>{if(cache.get(id)===task)cache.delete(id)});
          }
          cache.set(id,pending);
          if(cache.size>4)cache.delete(cache.keys().next().value!);
          return pending;
        }
      };
    }
  };
}

export const liveQueue=createLapQueue();
