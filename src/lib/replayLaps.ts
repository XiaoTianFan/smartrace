import {retainVehicleFit} from '../model/engine';
import {solveStudy} from './solveStudy';
import { parameterRanges, type LapResult, type LineSetup, type TrackDefinition, type VehicleProfile } from '../model';
import type { OptimizationCatalogRecord } from '../model/optimizationCatalog';
import { driveUrl } from './driveUrl';
import { replayPath, unpackReplay } from './replayFile';
import { retainRacingApexes } from './racingApex';

/** A stock file is optional. Decode its gzip integrity check before accepting
 * any data, and fall back to the original solver if unavailable or stale. */
export async function getStockLap(track: TrackDefinition, vehicle: VehicleProfile, record: OptimizationCatalogRecord) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const response = await fetch(driveUrl(replayPath(record)), {signal: controller.signal});
    if (!response.ok) return;
    let buffer = await response.arrayBuffer();
    // Vercel serves precompressed files with Content-Encoding. Local development
    // or generic static hosting can instead send the original gzip envelope.
    if (buffer.byteLength >= 2 && new DataView(buffer).getUint16(0) === 0x1f8b) {
      const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
      buffer = await new Response(stream).arrayBuffer();
    }
    const { lap, apexes } = unpackReplay(buffer, track, vehicle, record);
    retainRacingApexes(track, lap, apexes);
    retainVehicleFit(track,vehicle,lap.direction,lap.setup.gripScale??1,lap.vehicleLineFit);
    return lap;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

// React 19 use() must see a stable promise, even if the first mount suspends.
// Records are accepted only through optimizationRecordFor, which verifies the
// physical fingerprints. Bound memory independently of the number of circuits.
const stock = new Map<OptimizationCatalogRecord, ReturnType<typeof getStockLap>>();
export function stockLap(track: TrackDefinition, vehicle: VehicleProfile, record: OptimizationCatalogRecord) {
  let task = stock.get(record);
  if (task) stock.delete(record);
  else task = getStockLap(track, vehicle, record);
  stock.set(record, task);
  if (stock.size > 4) stock.delete(stock.keys().next().value!);
  return task;
}

const controls = Object.keys(parameterRanges) as Array<keyof LineSetup['global']>;
export function setupKey(setup: LineSetup) {
  const values = (row: Partial<LineSetup['global']>) => controls.map(k => row[k] ?? 0);
  return JSON.stringify([setup.direction, setup.spline,setup.gripScale ?? 1, values(setup.global),
    Object.keys(setup.corners).sort().map(k => [k, ...values(setup.corners[k])])]);
}

/** Shared, read-only solved results for a study. Geometry and vehicle identity
 * invalidate the cache when profile, elevation, width or dynamics change.
 * Cloning a setup (e.g. pinning baseline) does not require another solve. */
export function replayLaps(track: TrackDefinition, vehicle: VehicleProfile, stock?: LapResult) {
  const saved = new Map<string, LapResult>();
  // Setups are validated, JSON-compatible values. Keep identity exact, without
  // the tolerance used when comparing older user presets for migration.
  const stockKey = stock && setupKey(stock.setup);
  return (setup: LineSetup) => {
    const key = setupKey(setup);
    if (stock && key === stockKey) return stock;
    let lap = saved.get(key);
    if (lap) saved.delete(key);
    else lap = solveStudy(track, vehicle, setup);
    saved.set(key, lap);
    if (saved.size > 4) saved.delete(saved.keys().next().value!);
    return lap;
  };
}
