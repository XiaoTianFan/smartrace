import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Plugin } from 'vite';
import {compressKnots,lazyCatalog} from '../src/lib/splineWire';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import { expandCatalog, type PackedLayout } from '../src/lib/trackWire';
import type { TrackDefinition } from '../src/model/schema';

// Third differences of a smooth path usually contain very small integers.
// Test the *serialized* data with the production decoder before emitting it.
function differences(values:number[]) {
  const result = values.map(v => Math.round(v * 1e5));
  for(let pass=0;pass<3;pass++)
    for(let i=result.length-1;i>0;i--)result[i]-=result[i-1];
  return result;
}

export function packCatalog(tracks: TrackDefinition[]): PackedLayout[] {
  return tracks.map(track => {
    const p=track.centerline;
    if(!p.length)return track;
    const field=(key:'widthLeftM'|'widthRightM'|'bankDeg')=>
      p.every(v=>v[key]===p[0][key])?p[0][key]:differences(p.map(v=>v[key]));
    const packed:PackedLayout = {...track, centerline:{
      x:differences(p.map(v=>v.x)), y:differences(p.map(v=>v.y)),
      z:differences(p.map(v=>v.elevationM)),
      left:field('widthLeftM'), right:field('widthRightM'), bank:field('bankDeg'),
    }};
    if(!Array.isArray(packed.centerline)&&p.some(s=>s.crossfallRate1pm)){
      packed.centerline.crossfall=p.map(s=>s.crossfallRate1pm??0);
    }
    const profile=track.elevationProfile;
    if(profile)packed.elevationProfile={...profile,samples:{z:differences(profile.samples.map(v=>v.elevationM))}};
    const [restored]=expandCatalog(JSON.parse(JSON.stringify([packed])));
    return isDeepStrictEqual(restored,track) ? packed : track;
  });
}

export function packSetups(source:OptimizationCatalog) {
  const packed=structuredClone(source);
  for(const record of packed.records){
    for(const guide of [record.setup.spline,record.search.spatial?.fastest?.setup.spline]){
      if(guide)guide.knots=compressKnots(guide.knots);
    }
  }
  const serialized=JSON.stringify(packed);
  if(JSON.stringify(lazyCatalog(JSON.parse(serialized)))!==JSON.stringify(source))
    throw new Error('Packed catalog checksum failed.');
  return serialized;
}

/** Only replace application imports. The downloadable source files,
 * model authoring pipeline and development server retain the original JSON. */
export function compactTracks(): Plugin {
  const sources=new Map([['./tracks.json','indianapolis'],['./tracks-grandprix.json','grand-prix']]);
  const pages=new Map<string,string>();
  const summaries=new Map<string,string>();
  const roads=new Map<string,string>();
  const prefix='virtual:smartrace-lines/';
  return {
    name:'compact-reference-layouts',apply:'build',enforce:'pre',
    buildStart(){
      summaries.clear();roads.clear();
      for(const [key,group] of sources){
        const path=resolve('src/data',key);
        this.addWatchFile(path);
        const packed=packCatalog(JSON.parse(readFileSync(path,'utf8')));
        const entries=packed.map(({centerline,elevationProfile,...summary})=>{
          if(roads.has(summary.id))throw new Error('Duplicate circuit '+summary.id);
          roads.set(summary.id,JSON.stringify({id:summary.id,centerline,elevationProfile}));
          return summary;
        });
        summaries.set(group,JSON.stringify(entries));
      }
    },
    resolveId(id,importer) {
      if(id.startsWith(prefix)&&pages.has(id.slice(prefix.length)))return '\0smartrace-data/lines-'+id.slice(prefix.length);
      if(importer?.endsWith('/src/lib/optimizedDefaults.ts')&&id==='../data/optimized-setups.json')
        return '\0smartrace-data/setups';
      if(!sources.has(id)||(!importer?.endsWith('/src/data/index.ts')&&importer!=='\0smartrace-data/setups'))return;
      return '\0smartrace-data/'+sources.get(id);
    },
    load(id) {
      if(!id.startsWith('\0smartrace-data/'))return;
      if(id==='\0smartrace-data/setups'){
        const file=resolve('src/data/optimized-setups.json');
        this.addWatchFile(file);
        const {records,...header}=JSON.parse(packSetups(JSON.parse(readFileSync(file,'utf8')))) as OptimizationCatalog;
        pages.clear();
        const loaders=[];
        for(const track of new Set(records.map(r=>r.trackId))){
          if(!roads.has(track))throw new Error('No circuit geometry for '+track);
          pages.set(track,JSON.stringify(records.filter(r=>r.trackId===track)));
          loaders.push(JSON.stringify(track)+':()=>import('+JSON.stringify(prefix+track)+')');
        }
        if(pages.size!==roads.size)throw new Error('Each road needs an optimized setup page.');
        const keys=[...sources.keys()];
        const imports=keys.map((key,i)=>'import group'+i+' from '+JSON.stringify(key)+';').join('');
        const tracks=keys.map((_,i)=>'...group'+i).join(',');
        return imports+"import {catalogByTrack} from '/src/lib/splineWire.ts'; export default catalogByTrack("+
          JSON.stringify(header)+",{"+loaders.join(',')+"},["+tracks+"]);";
      }
      if(id.startsWith('\0smartrace-data/lines-')){
        const key=id.slice('\0smartrace-data/lines-'.length),data=pages.get(key);
        if(!data)throw new Error('Unknown optimized layout: '+id);
        return 'export const road='+roads.get(key)+'; export default '+data+';';
      }
      const entries=summaries.get(id.slice('\0smartrace-data/'.length));
      if(entries)return "import {trackDirectory} from '/src/lib/trackWire.ts'; export default trackDirectory("+entries+");";
    },
  };
}
