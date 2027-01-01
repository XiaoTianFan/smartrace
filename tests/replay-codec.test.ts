import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import { tracks } from '../src/data';
import { vehicleProfiles } from '../src/model';
import { optimizationRecordFor } from '../src/lib/optimizedDefaults';
import { replayPath, replayStride, unpackReplay } from '../src/lib/replayFile';
import { rawMagic, legacyMagic, packedMagic, restoreColumns } from '../src/lib/replayCodec';
import { encodeStockFile } from '../scripts/encode-stock';

test('both predictors carry across 32-bit words without changing any float bits', () => {
  const count = 317;
  const start = 16;
  const input = new ArrayBuffer(start + count * replayStride);
  const view = new DataView(input);
  view.setUint32(0, rawMagic);
  view.setUint32(4, 8, true);
  const values = new BigUint64Array(input, start, count * 10);
  const reals = new Float64Array(input, start, values.length);
  reals.set([0, -0, -1e200, Number.MAX_VALUE, Number.MIN_VALUE, NaN, Infinity, -Infinity, Math.PI]);
  values.set([0xffffffffn,0n,0xffffffffffffffffn,0x100000000n,0x7ff8000000000001n], 9);
  for (let i=14; i<values.length; i++) values[i] = values[i-1] * 6364136223846793005n + 1n;
  const ids = new Uint8Array(input, start + values.byteLength);
  ids.fill(13);
  const saved = input.slice(0);
  for(const magic of [legacyMagic,packedMagic] as const){
    const packed = encodeStockFile(input,magic);
    assert.equal(new DataView(packed).getUint32(0),magic);
    assert.deepEqual(new Uint8Array(packed,start+values.byteLength),ids);
    const out = restoreColumns(new Uint8Array(packed,start,values.byteLength),magic);
    assert.deepEqual(new BigUint64Array(out.buffer),values);
    assert.deepEqual(input,saved);
    assert.throws(()=>encodeStockFile(packed),/Invalid/);
  }
  assert.throws(()=>restoreColumns(new Uint8Array(7)),/Truncated/);
  assert.throws(()=>restoreColumns(new Uint8Array(8)),/Truncated/);
  assert.throws(()=>restoreColumns(new Uint8Array(80),rawMagic),/Unknown/);
});

test('published stock files and the uncompressed worker payload hydrate identical studies', () => {
  const track = tracks[0], vehicle = vehicleProfiles[0];
  const record = optimizationRecordFor(track,vehicle,'reverse')!;
  const encoded = Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
  const original = encoded.slice(0);
  const h = new DataView(original);
  assert.equal(h.getUint32(0),packedMagic);
  const start = 8+Math.ceil(h.getUint32(4,true)/8)*8;
  const size = (original.byteLength-start)/replayStride*(replayStride-1);
  const restored = restoreColumns(new Uint8Array(original,start,size));
  new Uint8Array(original,start,size).set(new Uint8Array(restored.buffer));
  h.setUint32(0,rawMagic);
  assert.deepEqual(encodeStockFile(original),encoded);
  assert.deepEqual(unpackReplay(encoded,track,vehicle,record),unpackReplay(original,track,vehicle,record));
  const previous=encodeStockFile(original,legacyMagic);
  assert.deepEqual(unpackReplay(previous,track,vehicle,record),unpackReplay(original,track,vehicle,record));
  h.setUint32(0,0);
  assert.throws(()=>unpackReplay(original,track,vehicle,record),/Unsupported/);
});
