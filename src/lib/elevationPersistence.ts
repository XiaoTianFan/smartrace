import { readPreference } from './interchange';
import { applyElevationProfile, validateElevationProfile, type ElevationProfile, type TrackDefinition } from '../model';

export type ElevationProfiles = Record<string, ElevationProfile>;
const KEY = 'smartrace.elevation.v1';

/** Keep imported terrain independent from line presets and keyed to the physical layout. */
export function loadElevationProfiles(tracks: TrackDefinition[]): ElevationProfiles {
  try {
    const raw: unknown = JSON.parse(readPreference(KEY) || '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const profiles: ElevationProfiles = {};
    for (const track of tracks) {
      const input = (raw as Record<string, unknown>)[track.id];
      if (!input) continue;
      try { profiles[track.id] = validateElevationProfile(input, track); } catch { /* Ignore stale or damaged profiles individually. */ }
    }
    return profiles;
  } catch { return {}; }
}

export function saveElevationProfiles(profiles: ElevationProfiles): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(profiles)); return true; } catch { return false; }
}

export function tracksWithElevation(tracks: TrackDefinition[], profiles: ElevationProfiles): TrackDefinition[] {
  return tracks.map(track => profiles[track.id] ? applyElevationProfile(track, profiles[track.id]) : track);
}

/** Apply saved terrain only after the requested route has its coordinates.
 * Profiles for every other track stay available without forcing downloads. */
export function elevationDirectory(tracks:TrackDefinition[],profiles:ElevationProfiles){
  const cache=new Map<string,TrackDefinition[]>();
  return (id:string)=>{
    if(!Object.hasOwn(profiles,id))return tracks;
    const prior=cache.get(id);
    if(prior)return prior;
    const resolved=tracksWithElevation(tracks,{[id]:profiles[id]});
    cache.set(id,resolved);
    return resolved;
  };
}
