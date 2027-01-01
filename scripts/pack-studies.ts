import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {Plugin} from 'vite';
import {dataPage,openPageSource} from './page-loader';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';

export const roadTables={arcs:'corner-arcs',onboards:'visual-laps',schedule:'position-guidance'};
export const telemetryTables={stops:'qualifying-stops',curves:'qualifying-curves',
  stats:'onboard-sections',readings:'visible-steering',fits:'driver-fits'};

type Data=Record<string,Record<string,unknown>>;
type Group='road'|'signals';

/** Every item must have one unambiguous layout. In particular a historical
 * circuit has its own road and must never absorb a similarly named season. */
export function partitionStudies(catalog:OptimizationCatalog,data:Data){
  const setups=new Map(catalog.records.map(r=>[setupFingerprint(r.setup),r.trackId]));
  const layouts=new Set(setups.values());
  const pages={road:new Map<string,Data>(),signals:new Map<string,Data>()};
  for(const [key,items] of Object.entries(data)){
    const group:Group=Object.hasOwn(roadTables,key)?'road':'signals';
    for(const [id,item] of Object.entries(items)){
      const track=key==='arcs'?setups.get(id):key==='schedule'?id.split('/')[0]:
        layouts.has(id)?id:id.replace(/-2026$/,'');
      if(!track||!layouts.has(track))throw new Error('Missing layout for '+key+'/'+id);
      const page=pages[group].get(track)??{};
      (page[key]??={})[id]=item;
      pages[group].set(track,page);
    }
  }
  for(const id of layouts)if(!pages.road.has(id))throw new Error('Missing road data for '+id);
  return pages;
}

export function compactStudies():Plugin {
  const entry='\0smartrace-data/charts';
  const prefix='virtual:smartrace-chart/';
  const pagePrefix='\0smartrace-data/chart-';
  const pages=new Map<string,string>();
  return {
    name:'lazy-circuit-charts',enforce:'pre',apply:'build',
    resolveId(id,importer){
      if(id.startsWith(prefix)&&pages.has(id.slice(prefix.length)))return pagePrefix+id.slice(prefix.length);
      if((id==='../lib/studyData'||id==='./studyData')&&importer?.match(/\/src\/(components|lib)\//))return entry;
    },
    load(id){
      if(id.startsWith(pagePrefix)){
        const body=pages.get(id.slice(pagePrefix.length));
        if(!body)throw new Error('Unknown study data page '+id);
        return 'export default JSON.parse('+JSON.stringify(body)+');';
      }
      if(id!==entry)return;
      const read=(name:string)=>{
        const path=resolve('src/data',name+'.json');
        this.addWatchFile(path);
        return JSON.parse(readFileSync(path,'utf8'));
      };
      const files={...roadTables,...telemetryTables};
      const data:Data=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,read(v)]));
      const parts=partitionStudies(read('optimized-setups'),data);
      pages.clear();
      const loaders=[];
      for(const group of ['road','signals'] as const){
        for(const [track,value] of parts[group]){
          const key=group+'-'+track;
          pages.set(key,JSON.stringify(value));
          loaders.push(dataPage(this,key,prefix+key,'chart-'+key));
        }
      }
      // Keep each table's identity stable. Modules can destructure the
      // table before its data arrives. Do not cache a rejected request.
      return `
        const loaders={${loaders.join(',')}};
        ${openPageSource}
        const requests=new Map();
        export const studyData={${Object.keys(files).map(k=>k+':{}').join(',')},prepare};
        function load(key){
          if(!Object.hasOwn(loaders,key))return Promise.reject(new Error('Missing study '+key));
          if(requests.has(key))return requests.get(key);
          const job=loaders[key]().then(({default:page})=>{
            for(const [name,items] of Object.entries(page))Object.assign(studyData[name],items);
          }).catch(error=>{requests.delete(key);throw error;});
          requests.set(key,job);
          return job;
        }
        async function prepare(track,roadOnly){
          await Promise.all([load('road-'+track),roadOnly?undefined:load('signals-'+track)]);
        }
      `;
    }
  };
}
