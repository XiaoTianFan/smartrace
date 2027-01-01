// SLAP is the worker's aligned Float64 data. SLD2 is the original
// second-difference format and SLD3 predicts each channel separately.
export const rawMagic = 0x534c4150;
export const legacyMagic = 0x534c4432;
export const packedMagic = 0x534c4433;

// Part of the on-disk format. X, Y, Z, offset, path curvature, grade, bank,
// speed, segment length and the solver's curvature envelope, in that order.
// Positions vary smoothly over many samples. Banking and the curvature
// envelope have abrupt transitions where a long predictor amplifies noise.
export const columnOrders = [7,7,7,6,3,6,2,6,7,3] as const;

// Binary addition carries out when both high bits are set, or when one
// high bit is set and the result wraps. Avoid a branch for every sample.
function carry(a:number,b:number,sum:number){
  return ((a&b)|((a|b)&~sum))>>>31;
}

/** Invert the byte planes, ZigZag and integer differencing modulo 2^64.
 * Never do arithmetic on the floats. A 32-bit carry works even at -0 or
 * across a sign or exponent change. Keep BigInt off the playback path. */
export function restoreColumns(data: Uint8Array, magic: number = packedMagic): Float64Array {
  if (magic!==packedMagic&&magic!==legacyMagic) throw new Error('Unknown replay packing');
  const predicted = magic===packedMagic;
  const n = data.length/8;
  const channels = predicted?columnOrders.length:1;
  const count = n/channels;
  if (!Number.isInteger(count)||!count) throw new Error('Truncated lap columns');
  const columns = new Float64Array(n);
  const out = new Int32Array(columns.buffer);
  for (let c=0; c<channels; c++) {
    const start=c*count, end=start+count;
    let dlo=0, dhi=0, lo=0, hi=0;
    for (let i=start; i<end; i++) {
      let a=(data[i]     | data[i+n]   << 8 | data[i+2*n] << 16 | data[i+3*n] << 24) >>> 0;
      let b=(data[i+4*n] | data[i+5*n] << 8 | data[i+6*n] << 16 | data[i+7*n] << 24) >>> 0;
      if (predicted) {
        const sign=-(a&1);
        a=(((a>>>1)|(b<<31))^sign)>>>0;
        b=((b>>>1)^sign)>>>0;
      }
      const delta=(dlo+a)|0;
      dhi=(dhi+b+carry(dlo,a,delta))|0;
      dlo=delta;
      const sum=(lo+dlo)|0;
      hi=(hi+dhi+carry(lo,dlo,sum))|0;
      out[2*i]=lo=sum;
      out[2*i+1]=hi;
    }
    // Two orders were already integrated while deinterleaving.
    const order=predicted?columnOrders[c]:2;
    for (let pass=2; pass<order; pass+=2) {
      dlo=dhi=lo=hi=0;
      const twice=pass+1<order;
      for(let k=2*start;k<2*end;k+=2){
        const word=out[k],delta=(dlo+word)|0;
        dhi=(dhi+out[k+1]+carry(dlo,word,delta))|0;
        dlo=delta;
        if(twice){
          const sum=(lo+dlo)|0;
          hi=(hi+dhi+carry(lo,dlo,sum))|0;
          out[k]=lo=sum;
          out[k+1]=hi;
        }else{
          out[k]=dlo;
          out[k+1]=dhi;
        }
      }
    }
  }
  return columns;
}
