/** Only read from the previous namespace. The first explicit edit saves
 * under the current key, without rewriting user files or deleting a backup.
 * Never overwrite a current value, including a deliberately empty one. */
const prefix = (edition:'race'|'play') => 'smart'+edition;
const current=prefix('race'), previous=prefix('play');

/** Solver v1 originally included the elevation file type in its input digest.
 * Preserve those exact bytes for the 102 precomputed laps. This
 * belongs only in cache comparison, never in an exported profile. */
export function v1ElevationCacheTag(format:string){
  return format===current+'-elevation' ? previous+'-elevation' : format;
}

export function readPreference(key:string):string|null{
  try{
    const value=localStorage.getItem(key);
    if(value!==null || !key.startsWith(current+'.'))return value;
    return localStorage.getItem(previous+key.slice(current.length));
  }catch{return null}
}

/** Normalise just the discriminant and only for known v1 import types.
 * Field, version and safety checks still run in each domain validator. */
export function readFormat(value:unknown):unknown{
  if(typeof value!=='string'||!value.startsWith(previous+'-'))return value;
  const suffix=value.slice(previous.length+1);
  return suffix==='vehicle'||suffix==='study'||suffix==='elevation'
    ? current+'-'+suffix : value;
}
