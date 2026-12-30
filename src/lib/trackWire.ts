import type { CenterlineSample, ElevationProfile, TrackDefinition } from '../model/schema';

// Exact production representation of the regularly sampled reference tracks.
// A future nonuniform or more precise layout can use the original schema.
type Columns = {
  x: number[]; y: number[]; z: number[];
  crossfall?: number[];
  left: number|number[]; right: number|number[]; bank: number|number[];
};
export type PackedLayout = Omit<TrackDefinition,'centerline'|'elevationProfile'> & {
  centerline: CenterlineSample[] | Columns;
  elevationProfile?: Omit<ElevationProfile,'samples'> & {
    samples: ElevationProfile['samples'] | {z:number[]};
  };
};

function station(index:number, count:number) {
  return Math.round(index / count * 1e9) / 1e9;
}

function coordinate(differences:number[]) {
  let bend = 0, step = 0, value = 0;
  return (i:number) => {
    bend += differences[i];
    step += bend;
    value += step;
    return value / 1e5;
  };
}

export function expandCatalog(layouts: PackedLayout[]): TrackDefinition[] {
  return layouts.map(layout => {
    const {centerline, elevationProfile} = layout;
    if (Array.isArray(centerline)) return layout as TrackDefinition;
    const field=(column:number|number[])=>Array.isArray(column)?coordinate(column):()=>column;
    const left=field(centerline.left),right=field(centerline.right),bank=field(centerline.bank);
    const x = coordinate(centerline.x), y = coordinate(centerline.y), z = coordinate(centerline.z);
    const track = {...layout, centerline: centerline.x.map((_,i) => ({
      u: station(i,centerline.x.length), x:x(i), y:y(i), elevationM:z(i),
      widthLeftM:left(i), widthRightM:right(i), bankDeg:bank(i),
      ...(centerline.crossfall?.[i]?{crossfallRate1pm:centerline.crossfall[i]}:{}),
    }))} as TrackDefinition;
    if (elevationProfile && !Array.isArray(elevationProfile.samples)) {
      const samples = elevationProfile.samples.z;
      const height = coordinate(samples);
      track.elevationProfile = {...elevationProfile, samples: samples.map((_,i) => ({
        u:station(i,samples.length), elevationM:height(i),
      }))};
    }
    return track;
  });
}

export type RoadPage=Pick<PackedLayout,'id'|'centerline'|'elevationProfile'>;
export type LayoutSummary=Omit<TrackDefinition,'centerline'|'elevationProfile'>;

/** Search, route parsing and preset validation need the corner list and
 * length immediately. Fail loudly if a caller starts a solve before the
 * combined road and setup download completes. */
export function trackDirectory(entries:LayoutSummary[]):TrackDefinition[]{
  return entries.map(entry=>Object.defineProperty(entry,'centerline',{
    configurable:true,
    get(){throw new Error('Load the road before starting '+entry.id);}
  }) as TrackDefinition);
}

/** Fill the existing object only after the whole page passes validation.
 * All references held by the selector and initial session stay valid. */
export function prepareRoad(tracks:TrackDefinition[],id:string,road?:RoadPage){
  const target=tracks.find(t=>t.id===id);
  if(!target||!road||road.id!==id||!Object.getOwnPropertyDescriptor(target,'centerline')?.get)
    throw new Error('Unexpected circuit geometry for '+id);
  const [complete]=expandCatalog([{...target,...road}]);
  if(complete.centerline.length<3||complete.centerline.some(p=>
    !Number.isFinite(p.x+p.y+p.elevationM+p.widthLeftM+p.widthRightM+p.bankDeg)))
    throw new Error('Invalid circuit geometry for '+id);
  return ()=>{
    Object.defineProperty(target,'centerline',{value:complete.centerline,
      enumerable:true,configurable:true,writable:true});
    if(complete.elevationProfile)target.elevationProfile=complete.elevationProfile;
  };
}
