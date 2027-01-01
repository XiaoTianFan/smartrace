import {columnOrders,rawMagic,legacyMagic,packedMagic} from '../src/lib/replayCodec';
import {replayStride} from '../src/lib/replayFile';

/** Offline transform for gzip. The second mode is only used to measure
 * transfer sizes against the previous encoder on identical solver output. */
export function encodeStockFile(buffer: ArrayBuffer, format: typeof packedMagic|typeof legacyMagic = packedMagic) {
  const input = new DataView(buffer);
  const size = input.getUint32(4, true);
  const start = 8 + Math.ceil(size / 8) * 8;
  const count = (buffer.byteLength - start) / replayStride;
  if (input.getUint32(0) !== rawMagic || count <= 0 || !Number.isInteger(count)
      || columnOrders.length*8+1!==replayStride)
    throw new Error('Invalid unpacked stock file');
  const encoded = buffer.slice(0);
  new DataView(encoded).setUint32(0, format);
  const values = new BigUint64Array(buffer, start, count * columnOrders.length);
  const delta = values.slice();
  const predicted = format===packedMagic;
  const orders = predicted?columnOrders:[2];
  const length = values.length/orders.length;
  for (let c=0; c<orders.length; c++) {
    const first=c*length;
    for(let pass=0;pass<orders[c];pass++){
      for(let i=first+length-1;i>first;i--)delta[i]-=delta[i-1];
    }
  }
  // Map small negative and positive residuals to small unsigned words.
  // This produces runs of zeros in the most significant byte planes.
  if(predicted)for(let i=0;i<delta.length;i++){
    const x=BigInt.asIntN(64,delta[i]);
    delta[i]=(x<<1n)^(x>>63n);
  }
  const bytes = new Uint8Array(delta.buffer);
  const result = new Uint8Array(encoded, start, bytes.length);
  for (let j=0; j<8; j++) {
    for (let i=0; i<values.length; i++) result[j*values.length+i] = bytes[i*8+j];
  }
  return encoded;
}
