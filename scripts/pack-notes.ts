import { TURN_GUIDES } from '../src/data/guides';
import references from '../src/data/turn-references.json';
import { chineseMessages, courseKeys } from '../src/i18n/messages';
import { layoutSummary, type PackedLayout } from '../src/lib/trackWire';

function strings(value:unknown, visit:(key:string)=>void){
  if(typeof value==='string')visit(value);
  else if(Array.isArray(value))for(const part of value)strings(part,visit);
  else if(value&&typeof value==='object')for(const part of Object.values(value))strings(part,visit);
}

/** The app can translate picker labels before a single turn is downloaded.
 * A long string found on multiple roads travels with each of those roads.
 * The user can open any one of them directly, with no dependency on order.
 */
export function packNotes(tracks:PackedLayout[]){
  const keys=new Set(courseKeys);
  const initial={...chineseMessages};
  const notes=new Map<string,string>();
  for(const track of tracks)strings(layoutSummary(track),key=>keys.delete(key));
  for(const track of tracks){
    const {centerline,elevationProfile,...metadata}=track;
    const guide=TURN_GUIDES[track.id];
    const reference=references[track.id as keyof typeof references];
    const messages:Record<string,string>={};
    strings([metadata,elevationProfile?.metadata,guide],key=>{
      if(!keys.has(key))return;
      messages[key]=chineseMessages[key];
      delete initial[key];
    });
    notes.set(track.id,JSON.stringify({messages,guide,reference}));
  }
  return {initial,notes};
}

export const wordsId='\0smartrace-data/circuit-text';
export const wordsEntry='virtual:smartrace-circuit-text';

export function wordsModule(initial:Record<string,string>){
  // Use the same objects for every consumer, even when they import before
  // the first course. The offline tools read the full dictionaries.
  return `
    export const copy={messages:JSON.parse(${JSON.stringify(JSON.stringify(initial))}),guides:{},references:{}};
    export const chineseMessages=copy.messages;
    export const TURN_GUIDES=copy.guides;
    export default copy.references;
  `;
}

export function pageModule(geometry:string,setups:string,notes:string){
  // Keep packed coordinates and telemetry as data. Asking the bundler and
  // the browser to compile a JS expression per sample is needlessly costly.
  const source=JSON.stringify('['+geometry+','+setups+','+notes+']');
  return `
    const [track,records,text]=JSON.parse(${source});
    export const road=track;
    export const notes=text;
    export default records;
  `;
}
