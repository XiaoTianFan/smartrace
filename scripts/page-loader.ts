import type {PluginContext} from 'rollup';

/** Emit each data-only module once and keep its file name under Rollup's
 * control. The generated code uses the same URL in Node and in the viewer. */
export function dataPage(ctx:PluginContext,key:string,id:string,name:string){
  const ref=ctx.emitFile({type:'chunk',id,name,preserveSignature:'strict'});
  return JSON.stringify(key)+':()=>openPage(import.meta.ROLLUP_FILE_URL_'+ref+')';
}

// Browsers remember a rejected import for the life of the document.
// Proxies can even cache a failure for the immutable URL. Keep the common
// path cacheable, try one fresh URL on error, then wait for user action.
// Embed this helper in both directories to avoid a third module request.
export const openPageSource=`
  const attempted=new Set();
  let serial=0;
  function openPage(url){
    const retry=()=>{
      const href=url+'?retry='+Date.now()+'-'+(++serial);
      return import(/* @vite-ignore */ href);
    };
    if(attempted.has(url))return retry();
    attempted.add(url);
    return import(/* @vite-ignore */ url).catch(retry);
  }
`;
