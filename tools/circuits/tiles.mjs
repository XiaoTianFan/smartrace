// Spatially order triangles *after* welding and vertex optimization. Preserve
// the complete surface in a single buffer, including the shared track seams.
// Contiguous visible ranges can be submitted without rebuilding or re-uploading.
export function spatialIndex(mesh) {
  if (mesh.listPrimitives().length !== 1) return;
  const primitive = mesh.listPrimitives()[0];
  const index = primitive.getIndices();
  const source = index?.getArray();
  const pos = primitive.getAttribute('POSITION').getArray();
  if (!source || source.length < 9000) return;
  const cell = mesh.getName() === 'Ground' ? 375 : 180;
  const tiles = new Map();
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i] * 3, b = source[i+1] * 3, c = source[i+2] * 3;
    const x = Math.floor((pos[a] + pos[b] + pos[c]) / (cell * 3));
    const z = Math.floor((pos[a+2] + pos[b+2] + pos[c+2]) / (cell * 3));
    const key = x * 8192 + z;
    let bucket = tiles.get(key);
    if (!bucket) {
      bucket = { ids: [], bounds: [Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity] };
      tiles.set(key, bucket);
    }
    const bounds = bucket.bounds;
    for (let j = i; j < i + 3; j++) {
      bucket.ids.push(source[j]);
      for (let k = 0; k < 3; k++) {
        const value = pos[3 * source[j] + k];
        bounds[k] = Math.min(bounds[k], value);
        bounds[3+k] = Math.max(bounds[3+k], value);
      }
    }
  }
  if (tiles.size < 4) return;
  const ranges = [], sorted = new source.constructor(source.length);
  let offset = 0;
  // Insertion order follows the meshopt-optimized spatial traversal.
  for (const {ids, bounds} of tiles.values()) {
    sorted.set(ids, offset);
    ranges.push(offset, ids.length, ...bounds.map((v,k) => k < 3 ? Math.floor(v-.002) : Math.ceil(v+.002)));
    offset += ids.length;
  }
  primitive.setIndices(index.clone().setArray(sorted));
  if (index.listParents().length === 1) index.dispose();
  mesh.setExtras({ ...mesh.getExtras(), ranges });
}
