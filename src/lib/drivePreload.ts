import {preload} from 'react-dom';
import type {MainView} from '../components/ViewModeControls';
import {driveUrl} from './driveUrl';
import {driveAsset} from './driveFetch';

/** Share binary transfers before React suspends. Image hints use the same
 * origin policy as Three.ImageLoader. The map bundle stays free of WebGL. */
export function preloadDrive(view:MainView, track:string, car:string,
    gpu=typeof WebGL2RenderingContext!=='undefined') {
  if(view!=='drive'||!gpu)return;
  // Keep Three and the lighting tables out of map startup. The startup
  // test checks both sky assets against lightFor() for every layout.
  const name=track.split('-gp')[0];
  const floodlit=['bahrain','jeddah','singapore','las-vegas','lusail'].includes(name);
  const dusk=floodlit||name==='yas-marina';
  for(const file of ['circuits/'+track+'.glb','models/'+car+'.glb',dusk?'probe-dusk.hdr':'probe-day.hdr']){
    const url=driveUrl('/drive/'+file);
    if(typeof window==='undefined'||typeof window.fetch!=='function')preload(url,{as:'fetch',crossOrigin:'anonymous'});
    else void driveAsset(url);
  }
  // These tracks use the light image to illuminate the road. Start its
  // transfer alongside the track mesh, before material creation.
  if(floodlit)preload(driveUrl('/drive/light/'+track+'.webp'),{as:'image',crossOrigin:'anonymous'});
  for(const file of [dusk?'evening.webp':'sky.webp','clean_asphalt.webp','clean_asphalt_normal.webp','rubber.png','tread.webp']){
    preload(driveUrl('/drive/'+file),{as:'image',crossOrigin:'anonymous'});
  }
}
