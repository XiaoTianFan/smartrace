import {Worker as NodeWorker} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
import type {SolveRequest} from '../src/lib/solve.worker';

export class Thread {
  runner=new NodeWorker(new URL('./worker-host.mjs',import.meta.url),{
    workerData:process.env.STUDY_WORKER?pathToFileURL(process.env.STUDY_WORKER).href:undefined,
  });
  onmessage?: (e:{data:unknown})=>void;
  onerror?: (e:unknown)=>void;
  messages:SolveRequest[]=[];
  replies:number[]=[];
  progress:number[]=[];
  constructor(){
    this.runner.on('message',data=>{
      if(typeof data?.completed==='number')this.progress.push(data.completed);
      else this.replies.push(data.byteLength);
      this.onmessage?.({data});
    });
    this.runner.on('error',error=>{console.error(error);this.onerror?.({error,preventDefault(){}})});
  }
  postMessage(data:SolveRequest){
    this.messages.push(data);
    this.runner.postMessage(data);
  }
  terminate(){void this.runner.terminate()}
}
