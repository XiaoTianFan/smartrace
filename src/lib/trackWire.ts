import type { CenterlineSample, ElevationProfile, TrackDefinition } from '../model/schema';

// Exact production representation of the regularly sampled reference tracks.
// A future nonuniform or more precise layout can use the original schema.
type Columns = {
  x: number[]; y: number[]; z: number[];
  left: number; right: number; bank: number;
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
    const {left, right, bank} = centerline;
    const x = coordinate(centerline.x), y = coordinate(centerline.y), z = coordinate(centerline.z);
    const track = {...layout, centerline: centerline.x.map((_,i) => ({
      u: station(i,centerline.x.length), x:x(i), y:y(i), elevationM:z(i),
      widthLeftM:left, widthRightM:right, bankDeg:bank,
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
