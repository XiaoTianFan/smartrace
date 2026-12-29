import {preload} from 'react-dom';
import type {MainView} from '../components/ViewModeControls';
import {driveUrl} from './driveUrl';

/** Issue hints before React suspends for the stock lap. Match the request mode
 * used by fetch, Three.FileLoader and Three.ImageLoader so the browser can
 * reuse the speculative transfer. No WebGL implementation enters the map chunk.
 */
export function preloadDrive(view:MainView, track:string, car:string,
    gpu=typeof WebGL2RenderingContext!=='undefined') {
  if(view!=='drive'||!gpu)return;
  const dusk=track.startsWith('yas-marina');
  for(const file of ['circuits/'+track+'.glb','models/'+car+'.glb',dusk?'probe-dusk.hdr':'probe-day.hdr']){
    preload(driveUrl('/drive/'+file),{as:'fetch',crossOrigin:'anonymous'});
  }
  for(const file of [dusk?'evening.webp':'sky.webp','clean_asphalt.webp','clean_asphalt_normal.webp','rubber.png','tread.webp']){
    preload(driveUrl('/drive/'+file),{as:'image',crossOrigin:'anonymous'});
  }
}
