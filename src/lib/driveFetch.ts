// Start binary downloads during page selection. A link preload with as=fetch
// can trigger another full transfer in WebKit when the consumer starts.
// Keep the original promise, including when React retries a suspended render.
// Only opaque bytes are shared. Scene graphs and textures stay per renderer.
const models=new Map<string,Promise<ArrayBuffer>>();
const probes=new Map<string,Promise<ArrayBuffer>>();

async function download(url:string,signal?:AbortSignal){
  const response=await fetch(url,signal?{signal}:undefined);
  if(!response.ok)throw new Error(url+' returned HTTP '+response.status);
  return await response.arrayBuffer();
}

export function driveAsset(url:string){
  const model=url.endsWith('.glb');
  const cache=model?models:probes;
  let data=cache.get(url);
  if(data)cache.delete(url);
  else{
    data=download(url).then(buffer=>{
      if(model&&(buffer.byteLength<20||new DataView(buffer).getUint32(0,true)!==0x46546c67))
        throw new Error('Expected a binary glTF model at '+url);
      if(!model&&(buffer.byteLength<2||new DataView(buffer).getUint16(0)!==0x233f))
        throw new Error('Expected an HDR image at '+url);
      return buffer;
    });
    // A quick switch can leave a speculative request without a consumer.
    data.catch(()=>{if(cache.get(url)===data)cache.delete(url)});
  }
  cache.set(url,data);
  if(cache.size>(model?4:2))cache.delete(cache.keys().next().value!);
  return data;
}

export const startedProbe=(url:string)=>probes.get(url);

function startLap(url:string){
  const controller=new AbortController();
  const bytes=download(url,controller.signal);
  return {url,controller,bytes};
}

// Reserve one compressed replay while loading its circuit's setup page.
// Its normal timeout and fingerprint checks still start in the lap reader.
let waiting:ReturnType<typeof startLap>|undefined;
export function primeLap(url:string){
  if(waiting?.url===url)return;
  waiting?.controller.abort();
  const request=waiting=startLap(url);
  request.bytes.catch(()=>{if(waiting===request)waiting=undefined});
}

export function takeLap(url:string){
  if(waiting?.url!==url)return startLap(url);
  const request=waiting;
  waiting=undefined;
  return request;
}
