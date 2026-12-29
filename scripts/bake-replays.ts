import fs from 'node:fs';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { tracks } from '../src/data';
import { simulateLap, vehicleProfiles } from '../src/model';
import type { SegmentGeometry } from '../src/model/vehicleDynamics';
import { packReplay } from '../src/lib/packReplay';
import { encodeStockFile } from './encode-stock';
import { optimizationRecordFor } from '../src/lib/optimizedDefaults';
import { replayPath, unpackReplay } from '../src/lib/replayFile';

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
    const {buffer,header}=packReplay(result,segments,track,record);
    const {samples}=result,count=samples.length;
    const bytes = gzipSync(new Uint8Array(encodeStockFile(buffer)), { level: 9 });
    const roundtrip = unpackReplay(Uint8Array.from(gunzipSync(bytes)).buffer, track, vehicle, record);
    // Numeric channels, IDs, tyre circles and timetable must all round trip.
    for (let i = 0; i < count; i++) assert.deepStrictEqual(roundtrip.lap.samples[i], samples[i]);
    assert.equal(JSON.stringify(roundtrip.apexes), JSON.stringify(header.apexes));
    fs.writeFileSync('public' + replayPath(record), bytes);
    console.log(record.id, count, bytes.length, Math.round(performance.now() - start) + 'ms');
  }
}
