import fs from 'node:fs';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { tracks } from '../src/data';
import { simulateLap, vehicleProfiles } from '../src/model';
import type { SegmentGeometry } from '../src/model/vehicleDynamics';
import { computeRacingApexes } from '../src/lib/racingApex';
import { optimizationRecordFor } from '../src/lib/optimizedDefaults';
import { replayPath, replayColumns, replayStride, replayVersion, unpackReplay, type ReplayHeader } from '../src/lib/replayFile';

fs.mkdirSync('public/drive/laps', { recursive: true });
const only = process.argv.slice(2);
for (const track of tracks) {
  if (only.length && !only.includes(track.id)) continue;
  for (const vehicle of vehicleProfiles) for (const direction of ['forward', 'reverse'] as const) {
    const record = optimizationRecordFor(track, vehicle, direction);
    if (!record) throw new Error('Rebuild the optimized setup catalog before baking ' + track.id);
    const start = performance.now();
    let segments!: readonly SegmentGeometry[];
    const result = simulateLap(track, vehicle, record.setup, {}, values => { segments = values });
    const { samples, ...lap } = result;
    const count = samples.length;
    const ids = [...new Set(samples.map(p => p.physicalCornerId))];
    assert.ok(ids.length <= 256 && lap.diagnostics.converged);
    const header: ReplayHeader = {
      count, version: replayVersion, lap, ids, apexes: computeRacingApexes(track, result),
      trackFingerprint: record.trackFingerprint, vehicleFingerprint: record.vehicleFingerprint
    };
    const json = new TextEncoder().encode(JSON.stringify(header));
    const offset = 8 + Math.ceil(json.length / 8) * 8;
    const buffer = new ArrayBuffer(offset + count * replayStride);
    const view = new DataView(buffer);
    view.setUint32(0, 0x534c4150);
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
    const bytes = gzipSync(new Uint8Array(buffer), { level: 9 });
    const roundtrip = unpackReplay(Uint8Array.from(gunzipSync(bytes)).buffer, track, vehicle, record);
    // Numeric channels, IDs, tyre circles and timetable must all round trip.
    for (let i = 0; i < count; i++) assert.deepStrictEqual(roundtrip.lap.samples[i], samples[i]);
    assert.equal(JSON.stringify(roundtrip.apexes), JSON.stringify(header.apexes));
    fs.writeFileSync('public' + replayPath(record), bytes);
    console.log(record.id, count, bytes.length, Math.round(performance.now() - start) + 'ms');
  }
}
