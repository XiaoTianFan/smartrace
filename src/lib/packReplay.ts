import type {LapResult,TrackDefinition} from '../model/schema';
import {curvePasses} from '../model/engine';
import type {SegmentGeometry} from '../model/vehicleDynamics';
import {computeRacingApexes} from './racingApex';
import {rawMagic} from './replayCodec';
import {replayColumns,replayStride,replayVersion,type ReplayIdentity,type ReplayHeader} from './replayFile';

/** Same compact format for offline publication and zero-copy worker messages.
 * Only the worker and authoring tools import this encoder.
 */
export function packReplay(result:LapResult,segments:readonly SegmentGeometry[],track:TrackDefinition,record:ReplayIdentity){
  const { samples, ...lap } = result;
  const count = samples.length;
  const ids = [...new Set(samples.map(p => p.physicalCornerId))];
  if (ids.length>256 || !lap.diagnostics.converged || segments.length!==count) throw new Error('Invalid replay samples');
  const header: ReplayHeader = {
    count, version: replayVersion, lap, ids, apexes: computeRacingApexes(track, result), curvePasses: curvePasses(result),
    trackFingerprint: record.trackFingerprint, vehicleFingerprint: record.vehicleFingerprint
  };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const offset = 8 + Math.ceil(json.length / 8) * 8;
  const buffer = new ArrayBuffer(offset + count * replayStride);
  const view = new DataView(buffer);
  view.setUint32(0, rawMagic);
  view.setUint32(4, json.length, true);
  new Uint8Array(buffer, 8, json.length).set(json);
  const d = new Float64Array(buffer, offset, count * (replayColumns.length + 1));
  for (const [c, name] of replayColumns.entries()) {
    for (let i = 0; i < count; i++) d[c * count + i] = samples[i][name];
  }
  const corner = new Uint8Array(buffer, offset + d.byteLength);
  for (let i = 0; i < count; i++) {
    corner[i] = ids.indexOf(samples[i].physicalCornerId);
    d[replayColumns.length * count + i] = segments[i].curvature;
  }
  return {buffer,header};
}
