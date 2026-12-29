import { Box3, Frustum, Matrix4, Mesh, Sphere, Vector3, type Camera, type Group, type Scene } from 'three';

export function circuitVisibility(road: Group): Scene['onBeforeRender'] {
  const index: {mesh: Mesh; tiles: {start:number;count:number;box:Box3}[]}[] = [];
  road.traverse(object => {
    const ranges: number[] = object.userData.ranges;
    if (!(object instanceof Mesh) || !ranges?.length || ranges.length % 8 !== 0) return;
    const tiles = [];
    for (let j = 0; j < ranges.length; j += 8) {
      const box = new Box3(new Vector3().fromArray(ranges, j + 2), new Vector3().fromArray(ranges, j + 5));
      tiles.push({ start: ranges[j], count: ranges[j + 1], box });
    }
    if (!Array.isArray(object.material)) object.material = [object.material];
    index.push({ mesh: object, tiles });
  });
  const frustum = new Frustum(), projection = new Matrix4();
  const shadow = new Sphere();
  // Both the rear feed and the main view update this list after camera matrices
  // have been computed, before Three.js collects render items for the pass.
  return function(_renderer, scene, camera: Camera) {
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // Include nearby occluders even when behind the camera. The moving shadow
    // frustum is wider than the driver's view under a bridge or near a stand.
    shadow.center.setFromMatrixPosition(camera.matrixWorld);shadow.radius = 146;
    for (const {mesh, tiles} of index) {
      const groups = mesh.geometry.groups;
      let active = 0;
      let last: (typeof groups)[number] | undefined;
      for (const tile of tiles) {
        const inView = frustum.intersectsBox(tile.box);
        if (!inView && !(mesh.castShadow && tile.box.intersectsSphere(shadow))) continue;
        if (last && last.start + last.count === tile.start) {
          last.count += tile.count;
        } else {
          last = groups[active++] ??= {start:0, count:0, materialIndex:0};
          last.start = tile.start;
          last.count = tile.count;
        }
      }
      groups.length = active;
    }
  };
}
