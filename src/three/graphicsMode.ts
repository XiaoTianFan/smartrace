export type GraphicsMode='auto'|'webgl'|'cpu';

export function graphicsMode(value:unknown):GraphicsMode {
  return value==='cpu'||value==='webgl'?value:'auto';
}

/**
 * A WebGL 2 context can still run every draw on the CPU. In that case
 * SmartRace can send the same meshes to its background raster worker.
 * The renderer name stays local and is never logged or persisted. If
 * the browser hides it, keep the full WebGL path.
 */
export function softwareWebGL(gl:WebGL2RenderingContext):boolean {
  try {
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    if(!info)return false;
    const name=gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    return typeof name==='string'&&/\b(?:SwiftShader|llvmpipe|softpipe|lavapipe|Microsoft Basic Render Driver|Software Rasterizer)\b/i.test(name);
  } catch {
    return false;
  }
}

/** Count only distinct, visible playback frames. A single cold shader,
 * an idle camera, or a background tab should never change renderers.
 * The steady audio safety gate is 420 ms. Allow four slow intervals for
 * a transient stall, but stop after two if both exceed 1.2 seconds. */
export function slowWebGLPlayback(){
  let previous:number|undefined,position:number|undefined;
  let slow=0,stalled=0,switched=false;
  return (now:number,progress:number,autoPlaying:boolean)=>{
    if(!autoPlaying){
      previous=position=undefined;
      slow=stalled=0;
      switched=false;
      return false;
    }
    if(switched||position===progress)return false;
    const interval=previous===undefined?0:now-previous;
    slow=interval>450?slow+1:0;
    stalled=interval>1200?stalled+1:0;
    previous=now;
    position=progress;
    switched=slow===4||stalled===2;
    return switched;
  };
}
