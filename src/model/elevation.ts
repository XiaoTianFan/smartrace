import { readFormat } from '../lib/interchange';
import type { ElevationProfile, SourceProvenance, TrackDefinition } from './schema';

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const reject = (message: string): never => { throw new Error(`Elevation profile: ${message}`); };

/** Structural/physical validation only. Registration remains the importer's explicit attestation. */
export function validateElevationProfile(input: unknown, track?: TrackDefinition): ElevationProfile {
  if (!object(input) || readFormat(input.format) !== 'smartrace-elevation' || input.schemaVersion !== 1) return reject('expected smartrace-elevation schemaVersion 1.');
  if (!nonempty(input.trackId) || !finite(input.canonicalLengthM) || input.canonicalLengthM <= 30) return reject('trackId and a positive canonicalLengthM are required.');
  if (track && (input.trackId !== track.id || Math.abs(input.canonicalLengthM - track.lengthM) > Math.max(.1, track.lengthM * .0001))) return reject('track ID or canonical length does not match this layout.');
  const metadata = input.metadata;
  if (!object(metadata) || !object(metadata.datum) || !['orthometric', 'ellipsoidal', 'local'].includes(String(metadata.datum.type)) || !nonempty(metadata.datum.name)) return reject('an explicit vertical datum type and name are required.');
  if (!['surveyed', 'estimated'].includes(String(metadata.quality))) return reject('quality must be surveyed or estimated.');
  const registration = metadata.registration;
  if (!object(registration) || !['surveyed-stations', 'georeferenced-centerline', 'manual-stations'].includes(String(registration.method)) || registration.verified !== true || !nonempty(registration.notes)) return reject('registration requires verified:true and notes explaining alignment to this exact layout.');
  for (const field of ['resolutionM', 'verticalAccuracyM']) if (metadata[field] !== undefined && (!finite(metadata[field]) || (metadata[field] as number) <= 0)) return reject(`${field} must be positive when supplied.`);
  const sources = input.sources;
  if (!Array.isArray(sources) || sources.length === 0) return reject('at least one self-contained elevation source is required.');
  const sourceIds = new Set<string>();
  for (const source of sources) {
    if (!object(source) || !nonempty(source.id) || !nonempty(source.title) || !nonempty(source.url) || !nonempty(source.accessed) || !Array.isArray(source.supports) || !source.supports.includes('elevation')) return reject('each source must contain id, title, URL, accessed date and supports:["elevation"].');
    try { const url = new URL(source.url); if (!['https:', 'http:'].includes(url.protocol)) return reject('source URLs must use HTTP or HTTPS.'); } catch { return reject('source URLs must be valid HTTP or HTTPS addresses.'); }
    if (sourceIds.has(source.id)) return reject('source IDs must be unique.');
    sourceIds.add(source.id);
  }
  const samples = input.samples;
  if (!Array.isArray(samples) || samples.length < 8 || samples.length > 100000) return reject('supply 8–100000 canonical stations, including u=0 and omitting the duplicate u=1 endpoint.');
  let previous = -1;
  for (const p of samples) {
    if (!object(p) || !finite(p.u) || !finite(p.elevationM) || p.u < 0 || p.u >= 1 || p.u <= previous) return reject('sample u must strictly increase in [0,1), with finite elevationM.');
    if (p.elevationM < -12000 || p.elevationM > 12000) return reject('elevationM must remain between −12000 and 12000 meters; check vertical units and datum.');
    previous = p.u;
  }
  if (samples[0].u !== 0) return reject('the first sample must have u=0.');
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    const du = b.u - a.u + (i === samples.length - 1 ? 1 : 0);
    if (du > .2 + 1e-12) return reject('profile gaps must not exceed 20% of the circuit, including the finish seam.');
    const grade = Math.abs(b.elevationM - a.elevationM) / (du * input.canonicalLengthM);
    if (grade > .35) return reject('a station interval exceeds 35% grade; check units, registration and the finish seam.');
  }
  // Return a clean portable object rather than persisting unknown properties from an upload.
  return {
    format: 'smartrace-elevation', schemaVersion: 1, trackId: input.trackId, canonicalLengthM: input.canonicalLengthM,
    samples: samples.map(p => ({ u: p.u, elevationM: p.elevationM })),
    metadata: {
      datum: { type: metadata.datum.type as ElevationProfile['metadata']['datum']['type'], name: metadata.datum.name },
      quality: metadata.quality as 'surveyed' | 'estimated',
      registration: { method: registration.method as ElevationProfile['metadata']['registration']['method'], verified: true, notes: registration.notes },
      ...(metadata.resolutionM !== undefined ? { resolutionM: metadata.resolutionM as number } : {}),
      ...(metadata.verticalAccuracyM !== undefined ? { verticalAccuracyM: metadata.verticalAccuracyM as number } : {}),
    },
    sources: sources.map(s => ({ id: s.id, title: s.title, url: s.url, accessed: s.accessed, supports: ['elevation'], ...(typeof s.notes === 'string' ? { notes: s.notes } : {}) })) as SourceProvenance[],
  };
}

/** Periodic monotone cubic height interpolation avoids introducing unsurveyed peaks between stations. */
export function elevationAt(profile: Pick<ElevationProfile, 'samples'>, station: number): number {
  const samples = profile.samples, n = samples.length, u = ((station % 1) + 1) % 1;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (samples[mid].u <= u) lo = mid; else hi = mid - 1; }
  const i = lo, a = samples[i], b = samples[(i + 1) % n], prev = samples[(i + n - 1) % n], after = samples[(i + 2) % n];
  const h = b.u - a.u + (i === n - 1 ? 1 : 0), hp = a.u - prev.u + (i === 0 ? 1 : 0), hn = after.u - b.u + (i >= n - 2 ? 1 : 0) - (i === n - 1 ? 1 : 0);
  const d = (b.elevationM - a.elevationM) / h, dp = (a.elevationM - prev.elevationM) / hp, dn = (after.elevationM - b.elevationM) / hn;
  const slope = (left: number, right: number, leftSpan: number, rightSpan: number) => left * right <= 0 ? 0 : 3 * (leftSpan + rightSpan) / ((2 * rightSpan + leftSpan) / left + (rightSpan + 2 * leftSpan) / right);
  const m0 = slope(dp, d, hp, h), m1 = slope(d, dn, h, hn), t = (u - a.u) / h;
  return (2 * t ** 3 - 3 * t ** 2 + 1) * a.elevationM + (t ** 3 - 2 * t ** 2 + t) * h * m0
    + (-2 * t ** 3 + 3 * t ** 2) * b.elevationM + (t ** 3 - t ** 2) * h * m1;
}

export function applyElevationProfile(track: TrackDefinition, input: unknown): TrackDefinition {
  const profile = validateElevationProfile(input, track);
  const notes = track.modelNotes.filter(note => !/elevation.{0,40}(zero|flat)|flat.{0,40}elevation/i.test(note));
  notes.push(`Elevation uses the imported ${profile.metadata.datum.name} profile (${profile.metadata.quality}); registration is attested by the importer, not independently verified by SmartRace.`);
  if (track.quality.banking === 'flat-assumption') notes.push('Banking remains a flat assumption; imported centerline heights do not infer cross-slope.');
  const sources = new Map(track.sources.map(source => [source.id, source]));
  for (const source of profile.sources) sources.set(source.id, source);
  return { ...track, centerline: track.centerline.map(p => ({ ...p, elevationM: elevationAt(profile, p.u) })), elevationProfile: profile,
    sources: [...sources.values()], quality: { ...track.quality, elevation: profile.metadata.quality }, modelNotes: [...new Set(notes)] };
}

/** Deliberately unverified template: it cannot be imported unchanged as measured track data. */
export function createElevationProfileTemplate(track: TrackDefinition): ElevationProfile {
  return { format: 'smartrace-elevation', schemaVersion: 1, trackId: track.id, canonicalLengthM: track.lengthM,
    samples: track.centerline.map(p => ({ u: p.u, elevationM: p.elevationM })),
    metadata: { datum: { type: 'local', name: 'Replace with the source vertical datum' }, quality: 'estimated',
      registration: { method: 'manual-stations', verified: false, notes: 'Replace heights and explain how these stations were aligned to this exact layout.' } }, sources: [] };
}
