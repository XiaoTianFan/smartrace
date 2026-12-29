import {rawMagic,packedMagic} from '../src/lib/replayCodec';
import {replayStride} from '../src/lib/replayFile';

/** Prepare stock laps for gzip. Keep the header and corner lookup unchanged.
 * Run this offline. Local edit workers keep their original zero-copy format.
 */
export function encodeStockFile(buffer: ArrayBuffer) {
  const input = new DataView(buffer);
  const size = input.getUint32(4, true);
  const start = 8 + Math.ceil(size / 8) * 8;
  const count = (buffer.byteLength - start) / replayStride;
  if (input.getUint32(0) !== rawMagic || count <= 0 || !Number.isInteger(count))
    throw new Error('Invalid unpacked stock file');
  const encoded = buffer.slice(0);
  new DataView(encoded).setUint32(0, packedMagic);
  const values = new BigUint64Array(buffer, start, count * (replayStride - 1) / 8);
  const delta = values.slice();
  for (let pass = 0; pass < 2; pass++) {
    for (let i = delta.length - 1; i > 0; i--) delta[i] -= delta[i-1];
  }
  const bytes = new Uint8Array(delta.buffer);
  const result = new Uint8Array(encoded, start, bytes.length);
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < values.length; i++) result[j*values.length+i] = bytes[i*8+j];
  }
  return encoded;
}
