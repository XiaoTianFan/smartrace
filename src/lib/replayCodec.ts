// The worker already transfers aligned numeric columns. For network files
// group equal-significance bytes and undo two differences in the bit pattern
// of each 64-bit value. Integer carries preserve every bit, even signed zero.
export const rawMagic = 0x534c4150; // SLAP
export const packedMagic = 0x534c4432; // SLD2

export function restoreColumns(data: Uint8Array): Float64Array {
  if (data.length % 8) throw new Error('Truncated lap columns');
  const n = data.length / 8;
  const columns = new Float64Array(n);
  const out = new Uint32Array(columns.buffer);
  let dlo=0, dhi=0, lo=0, hi=0;
  for (let i=0; i<n; i++) {
    const a = (data[i]     | data[i+n]   << 8 | data[i+2*n] << 16 | data[i+3*n] << 24) >>> 0;
    const b = (data[i+4*n] | data[i+5*n] << 8 | data[i+6*n] << 16 | data[i+7*n] << 24) >>> 0;
    dlo = (dlo + a) >>> 0;
    dhi = (dhi + b + (dlo < a ? 1 : 0)) >>> 0;
    lo = (lo + dlo) >>> 0;
    hi = (hi + dhi + (lo < dlo ? 1 : 0)) >>> 0;
    out[2*i] = lo;
    out[2*i+1] = hi;
  }
  return columns;
}
