import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { Plugin } from 'vite';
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
    const packed:PackedLayout = {...track, centerline:{
      x:differences(p.map(v=>v.x)), y:differences(p.map(v=>v.y)),
      z:differences(p.map(v=>v.elevationM)),
      left:p[0].widthLeftM, right:p[0].widthRightM, bank:p[0].bankDeg,
    }};
    const profile=track.elevationProfile;
    if(profile)packed.elevationProfile={...profile,samples:{z:differences(profile.samples.map(v=>v.elevationM))}};
    const [restored]=expandCatalog(JSON.parse(JSON.stringify([packed])));
    return isDeepStrictEqual(restored,track) ? packed : track;
  });
}

/** Only replace the two application imports. The downloadable source files,
 * model authoring pipeline and development server retain the original JSON. */
export function compactTracks(): Plugin {
  const sources=new Map([['./tracks.json','indianapolis'],['./tracks-grandprix.json','grand-prix']]);
  return {
    name:'compact-reference-layouts',apply:'build',enforce:'pre',
    resolveId(id,importer) {
      if(!importer?.endsWith('/src/data/index.ts')||!sources.has(id))return;
      return '\0smartrace-data/'+sources.get(id);
    },
    load(id) {
      if(!id.startsWith('\0smartrace-data/'))return;
      const entry=[...sources].find(([,name])=>id.endsWith('/'+name))!;
      const file=resolve('src/data',entry[0]);
      this.addWatchFile(file);
      const packed=packCatalog(JSON.parse(readFileSync(file,'utf8')));
      return "import {expandCatalog} from '/src/lib/trackWire.ts'; export default expandCatalog("+JSON.stringify(packed)+");";
    },
  };
}
