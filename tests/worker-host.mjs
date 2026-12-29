// Node's native worker_threads for the browser worker module, with transfer
// lists intact. Set STUDY_WORKER to inspect a Vite bundle from disk.
import {parentPort,workerData} from 'node:worker_threads';
import {tsImport} from 'tsx/esm/api';

globalThis.self=globalThis;
globalThis.postMessage=(data,options)=>parentPort.postMessage(data,options?.transfer);
if(workerData)await import(workerData);
else await tsImport('../src/lib/solve.worker.ts',import.meta.url);
parentPort.on('message',data=>self.onmessage({data}));
