import {lineSamples} from '../model/lineSeries';
import {viewGeometry} from '../lib/viewGeometry';
import {loadCircuit} from './venues';
import {placeBoards} from './boardSigns';
import {roadExposure,type Exposure} from './roadExposure';
import {roadContact,type Receiver} from './roadContact';
import {disposeGroup} from './assets';
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute,
  DataTexture, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, RingGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { type GeometrySample, type LapResult, type TrackDefinition } from '../model';
import { transversePaint, activationBoards } from '../lib/activationMarks';
import { buildDistanceBoards, geometryAtProgress, type DistanceBoard } from '../lib/distanceBoards';
import { computeRacingApexes } from '../lib/racingApex';
import { PEDAL_COLORS, poseAtFrame, racingPhase, surfacePoint } from './driveMath';

export interface TrackScene {
  group: Group;
  expose?:Exposure;
  ground?:Receiver;
  updateLap: (lap:LapResult)=>void;
  setGuides: (visible:boolean)=>void;
  dispose: () => void;
}

interface MeshBatch { positions: number[]; colors: number[] }
function batch(): MeshBatch { return { positions: [], colors: [] }; }
const colorCache = new Map<string, Color>();
function quad(target: MeshBatch, a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: string): void {
  let value = colorCache.get(color);
  if (!value) { value = new Color(color); colorCache.set(color, value); }
  for (const point of [a, b, c, a, c, d]) {
    target.positions.push(point.x, point.y, point.z);
    target.colors.push(value.r, value.g, value.b);
  }
}
function addBatch(group: Group, name: string, data: MeshBatch, material: Material): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(data.colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = name === 'road';
  group.add(mesh);
  return mesh;
}
function ribbonQuad(target: MeshBatch, a: GeometrySample, b: GeometrySample, leftA: number, rightA: number, leftB: number, rightB: number, lift: number, color: string): void {
  quad(target, surfacePoint(a, leftA, lift), surfacePoint(a, rightA, lift), surfacePoint(b, rightB, lift), surfacePoint(b, leftB, lift), color);
}
function contains(progress: number, start: number, end: number): boolean {
  const wrap = (x: number) => ((x % 1) + 1) % 1;
  return wrap(progress - start) <= wrap(end - start);
}
function atProgress(samples: GeometrySample[], progress: number): GeometrySample {
  return geometryAtProgress(samples, progress);
}

/** One draw for all confirmed transverse paint. A physical 24 cm line is
 * often less than one pixel deep in a driver's view. Leave transparent
 * space either side so mip filtering can integrate its coverage instead
 * of losing random pieces of the line as the viewpoint moves. */
function addTransverseStripes(group: Group, track: TrackDefinition, points: GeometrySample[], direction: LapResult['direction'], textured: boolean) {
  const stripes = transversePaint(track.id, direction);
  if (!stripes.length) return;
  const paint = batch(), uv: number[] = [];
  const across = (p: GeometrySample, lane: number) => p.widthLeftM - .1 -
    (p.widthLeftM + p.widthRightM - .2) * lane / 12;
  const steps = textured ? 8 : 1, depth = textured ? 7.68 : .24;
  for (const at of stripes) {
    const point = (u: number) => atProgress(points, (at + (u - .5) * depth) / track.lengthM);
    let a = point(0);
    for (let i = 0; i < steps; i++) {
      const u = i / steps, v = (i+1) / steps, b = point(v);
      // Follow the banking and the crown instead of spanning the road
      // with one plane. The end vertices stay inside the white lines.
      for (let j = 0; j < 12; j++) {
        ribbonQuad(paint, a, b, across(a, j), across(a, j + 1), across(b, j), across(b, j + 1), .009, '#e0e0d6');
        if (textured) uv.push(u,.5, u,.5, v,.5, u,.5, v,.5, v,.5);
      }
      a = b;
    }
  }
  if (!paint.positions.length) return;
  const material = new MeshStandardMaterial({
    vertexColors: true, roughness: .87, side: DoubleSide, ...roadPaint,
  });
  const mesh = addBatch(group, 'activation-stripes', paint, material);
  if (textured) {
    // 8 texels at 30 mm each. The green channel drives the mask in
    // both WebGL and the CPU rasterizer. No asynchronous texture load.
    const data = new Uint8Array(256 * 4);
    data.fill(255, 124 * 4, 132 * 4);
    const mask = new DataTexture(data, 256, 1);
    mask.generateMipmaps = true;
    mask.minFilter = LinearMipmapLinearFilter;
    mask.magFilter = LinearFilter;
    mask.needsUpdate = true;
    mesh.geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    material.alphaMap = mask;
    material.alphaTest = .01;
  }
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
}

const numeralSegments: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgecd', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd',
};
const segmentRects: Record<string, [number, number, number, number]> = {
  a: [0, .30, .26, .062], g: [0, 0, .26, .062], d: [0, -.30, .26, .062],
  f: [-.145, .15, .062, .24], b: [.145, .15, .062, .24],
  e: [-.145, -.15, .062, .24], c: [.145, -.15, .062, .24],
};

/** Geometry numerals remain legible in both WebGL and the texture-free SVG fallback. */
function makeDistanceBoard(marker: DistanceBoard): Group {
  const group = new Group(); group.name = `distance-board-${marker.id}`;
  const face = new Mesh(new BoxGeometry(1.65, .94, .075), new MeshBasicMaterial({ color: marker.tone === 'blue' ? '#004ba9' : marker.tone === 'dark' ? '#141827' : '#e1e3d8' }));
  face.name = `distance-board-face-${marker.id}`;
  const digits = batch(), text = String(Math.round(marker.distanceM));
  const glyphScale = Math.min(1, 1.4 / (text.length * .43));
  [...text].forEach((character, index) => {
    const dx = (index - (text.length - 1) / 2) * .43;
    for (const segment of numeralSegments[character] ?? '') {
      const [x, y, width, height] = segmentRects[segment];
      quad(digits, new Vector3((x + dx - width / 2) * glyphScale, (y - height / 2) * glyphScale, .043), new Vector3((x + dx + width / 2) * glyphScale, (y - height / 2) * glyphScale, .043),
        new Vector3((x + dx + width / 2) * glyphScale, (y + height / 2) * glyphScale, .043), new Vector3((x + dx - width / 2) * glyphScale, (y + height / 2) * glyphScale, .043), marker.tone ? '#ffffff' : '#172026');
    }
  });
  addBatch(group, `distance-board-numerals-${marker.id}`, digits, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  const pole = new Mesh(new BoxGeometry(.065, 1.45, .065), new MeshStandardMaterial({ color: '#77827b', roughness: 1 }));
  pole.position.y = -.36;
  group.add(face, pole);
  group.position.set(marker.x, marker.elevationM + 1.1, -marker.y);
  group.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(-marker.road.tangentX, 0, marker.road.tangentY).normalize());
  group.userData = { distanceM: marker.distanceM, cornerId: marker.cornerId, side: marker.side, progress: marker.progress,
    provenance: marker.provenance, sourceIds: marker.sourceIds };
  return group;
}

/** Generic roadside reference board, deliberately not a surveyed braking marker. */
function makeCornerBoard(label: string): Material {
  if (typeof document === 'undefined') return new MeshBasicMaterial({ color: '#cad0c6', side: DoubleSide });
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#172026'; context.fillRect(0, 0, 256, 128);
    context.fillStyle = '#d8f266'; context.fillRect(0, 0, 8, 128);
    context.fillStyle = '#e4e7df'; context.font = '600 74px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillText(label.replace(/^T/, ''), 132, 65);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture, side: DoubleSide });
}

// The overlays already clear the road in metres. Bias by a couple of depth
// steps only. At a grazing angle, a slope bias can pull paint from a
// distant part of the course through the intervening crash barrier.
const roadPaint = {
  transparent: true, depthWrite: false, forceSinglePass: true,
  polygonOffset: true, polygonOffsetUnits: -2, polygonOffsetFactor: 0
};

/** Surface rings use the same calculated apex and local road pose as the map/car.
 * The frame already includes the line's banking-height offset; only a small normal
 * lift is added here so the paint does not fight the road or colored racing line. */
function addRacingApexes(group: Group, track: TrackDefinition, lap: LapResult): void {
  const apexes = computeRacingApexes(track, lap);
  group.userData.apexCount = apexes.length;
  if (!apexes.length) return;
  const outlineGeometry = new RingGeometry(1.10, 1.53, 48).rotateX(-Math.PI / 2);
  const ringGeometry = new RingGeometry(1.18, 1.45, 48).rotateX(-Math.PI / 2);
  const outlineMaterial = new MeshBasicMaterial({ color: '#101719', side: DoubleSide, ...roadPaint });
  const ringMaterial = new MeshBasicMaterial({ color: '#e4e7df', side: DoubleSide, ...roadPaint });
  for (const apex of apexes) {
    const pose = poseAtFrame(lap, apex), marker = new Group();
    marker.name = `racing-apex-${apex.cornerId}`;
    marker.position.copy(pose.position).addScaledVector(pose.up, .075);
    marker.quaternion.copy(pose.quaternion);
    marker.userData = { cornerId: apex.cornerId, progress: apex.progress, timeS: apex.timeS,
      insideClearanceM: apex.insideClearanceM, method: apex.method };
    const outline = new Mesh(outlineGeometry, outlineMaterial), ring = new Mesh(ringGeometry, ringMaterial);
    outline.name = 'racing-apex-outline'; outline.position.y = -.002; outline.renderOrder = 2.1;
    ring.name = 'racing-apex-ring'; ring.renderOrder = 2.2;
    marker.add(outline, ring); group.add(marker);
  }
}

export async function loadTrackScene(track:TrackDefinition,lap:LapResult,refresh:()=>void,source?:ArrayBuffer){
  const venue=await loadCircuit(track,refresh,source);
  try{return createTrackScene(track,lap,venue)}catch(error){disposeGroup(venue);throw error}
}

/** A baked WebGL venue or the small texture-free SVG surface share one lap overlay. */
export function createTrackScene(track: TrackDefinition, lap: LapResult, venue?:Group): TrackScene {
  const group = new Group(); group.name = 'track-scene';
  const geometry = viewGeometry(track, lap.direction);
  const points = geometry.samples, count = points.length;
  const line = batch();
  let pavement:Mesh;
  function softwareRoad(){
    const road = batch(), shoulder = batch(), paintLeft = batch(), paintRight = batch(), curb = batch();
    const standard = new MeshStandardMaterial({ vertexColors: true, roughness: .96, metalness: 0, side: DoubleSide });
    const unlit = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    for (let i = 0; i < count; i++) {
      const a = points[i], b = points[(i + 1) % count];
      ribbonQuad(road, a, b, a.widthLeftM, -a.widthRightM, b.widthLeftM, -b.widthRightM, 0, '#293135');
      ribbonQuad(shoulder, a, b, a.widthLeftM + 2.5, -a.widthRightM - 2.5, b.widthLeftM + 2.5, -b.widthRightM - 2.5, -.025, '#1d2828');
      ribbonQuad(paintLeft, a, b, a.widthLeftM - .14, a.widthLeftM - .27, b.widthLeftM - .14, b.widthLeftM - .27, .018, '#b8c2bd');
      ribbonQuad(paintRight, a, b, -a.widthRightM + .27, -a.widthRightM + .14, -b.widthRightM + .27, -b.widthRightM + .14, .018, '#b8c2bd');
      const corner = geometry.corners.find(c => contains(a.progress, c.startM / track.lengthM, c.endM / track.lengthM));
      if (corner) {
        const insideLeft = corner.handedness === 'left';
        const edgeA = insideLeft ? a.widthLeftM : -a.widthRightM;
        const edgeB = insideLeft ? b.widthLeftM : -b.widthRightM;
        const sign = insideLeft ? 1 : -1;
        const paint = Math.floor(a.trackSM/3.5)%2 ? '#e9e9e6' : '#425251';
        ribbonQuad(curb,a,b,edgeA+.95*sign,edgeA,edgeB+.95*sign,edgeB,.035,paint);
      }
    }
    addBatch(group, 'shoulders', shoulder, standard);
    const pavement=addBatch(group, 'road', road, standard);
    addBatch(group, 'edge-paint', { positions: [...paintLeft.positions, ...paintRight.positions], colors: [...paintLeft.colors, ...paintRight.colors] }, unlit);
    addBatch(group, 'corner-curbs', curb, standard).receiveShadow=true;

    // A true closed start/finish stripe provides a physical seam landmark in both directions.
    const start = points[0], finish = atProgress(points, 1.2 / track.lengthM), checkers = batch();
    const tileWidth = (start.widthLeftM + start.widthRightM) / 14;
    for (let j = 0; j < 14; j++) {
      const outer = start.widthLeftM - j * tileWidth, inner = outer - tileWidth;
      ribbonQuad(checkers, start, finish, outer, inner, outer, inner, .024, j % 2 ? '#d4d9cd' : '#0d151b');
    }
    addBatch(group, 'start-finish', checkers, unlit);

    const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, minY: Infinity };
    for (const p of points) { bounds.minX = Math.min(bounds.minX, p.x); bounds.maxX = Math.max(bounds.maxX, p.x); bounds.minZ = Math.min(bounds.minZ, -p.y); bounds.maxZ = Math.max(bounds.maxZ, -p.y); bounds.minY = Math.min(bounds.minY, surfacePoint(p, p.widthLeftM + 2.5).y, surfacePoint(p, -p.widthRightM - 2.5).y); }
    const ground = new Mesh(new PlaneGeometry(bounds.maxX - bounds.minX + 2400, bounds.maxZ - bounds.minZ + 2400),
      new MeshStandardMaterial({ color: '#17211e', roughness: 1, metalness: 0 }));
    ground.name = 'ground'; ground.rotation.x = -Math.PI / 2;
    ground.position.set((bounds.minX + bounds.maxX) / 2, bounds.minY - .09, (bounds.minZ + bounds.maxZ) / 2);
    group.add(ground);

    // Generic adjoining earth follows an imported road profile. This is scenery,
    // not a terrain survey; it avoids unsupported floating ribbons on hills.
    const verges = batch();
    const needsVerge = points.some(point => Math.abs(point.elevationM - points[0].elevationM) > .01 || Math.abs(point.bankRad) > .001);
    for (let i = 0; needsVerge && i < count; i++) {
      const a = points[i], b = points[(i + 1) % count];
      for (const sign of [-1, 1]) {
        const edgeA = sign * ((sign === 1 ? a.widthLeftM : a.widthRightM) + 2.5);
        const edgeB = sign * ((sign === 1 ? b.widthLeftM : b.widthRightM) + 2.5);
        const span=35;
        const outerA = surfacePoint(a, edgeA + sign * span), outerB = surfacePoint(b, edgeB + sign * span);
        outerA.y = bounds.minY-.085;
        outerB.y = bounds.minY-.085;
        quad(verges, surfacePoint(a, edgeA, -.04), outerA, outerB, surfacePoint(b, edgeB, -.04), '#1a2721');
      }
    }
    if (needsVerge) addBatch(group, 'ground-verges', verges, standard);

    // Repeated edge posts and short rail segments create motion cues without heavy scenery.
    const stride = Math.max(1, Math.round(18 / (track.lengthM / count)));
    const postLocations: Vector3[] = [];
    for (let i = 0; i < count; i += stride) {
      const p = points[i];
      for (const sign of [-1, 1]) {
        const width = sign === 1 ? p.widthLeftM : p.widthRightM;
        postLocations.push(surfacePoint(p, sign * (width + 3.4), .32));
      }
    }
    const postMesh = new InstancedMesh(new BoxGeometry(.12, .64, .14), new MeshStandardMaterial({ color: '#84948b', roughness: .8 }), postLocations.length);
    postMesh.name = 'roadside-posts';
    const reflectors = new InstancedMesh(new BoxGeometry(.18, .12, .18), new MeshBasicMaterial({ color: '#c3d9be' }), postLocations.length);
    reflectors.name = 'post-reflectors';
    const matrix = new Matrix4();
    postLocations.forEach((item, i) => {
      matrix.makeTranslation(item.x, item.y, item.z); postMesh.setMatrixAt(i, matrix);
      matrix.makeTranslation(item.x, item.y + .21, item.z); reflectors.setMatrixAt(i, matrix);
    });
    group.add(postMesh, reflectors);

    for (const corner of geometry.corners) {
      const p = atProgress(points, (corner.startM - 24) / track.lengthM);
      const sign = corner.handedness === 'left' ? -1 : 1;
      const offset = sign * ((sign === 1 ? p.widthLeftM : p.widthRightM) + 2.15);
      const position = surfacePoint(p, offset, .9);
      const board = new Mesh(new PlaneGeometry(1.65, .825), makeCornerBoard(corner.physicalId));
      board.name = `corner-board-${corner.physicalId}`;
      board.position.copy(position);
      // Plane normal faces approaching traffic; back is visible in the other direction too.
      board.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(-p.tangentX, 0, p.tangentY).normalize());
      const pole = new Mesh(new BoxGeometry(.05, 1.3, .05), new MeshStandardMaterial({ color: '#68736f', roughness: .9 }));
      pole.position.copy(position).y -= .25;
      group.add(board, pole);
    }
    return pavement;
  }
  if(venue){
    group.add(venue);
    pavement=venue.getObjectByName('road') as Mesh;
  }else pavement=softwareRoad();
  const unlit=new MeshBasicMaterial({vertexColors:true,side:DoubleSide,toneMapped:false,
    ...(venue?{...roadPaint,opacity:.74}:{})});
  const racingLine = addBatch(group, 'racing-line', line, unlit);
  racingLine.renderOrder = 2;
  const direction=lap.direction;
  // The line is constrained to the road, so the pavement sphere covers every edit.
  const corridor=pavement.geometry.boundingSphere!.clone();corridor.radius+=2;
  const updateLap=(next:LapResult)=>{
    if(next.direction!==direction)throw new Error('A direction change requires new circuit geometry');
    const samples=lineSamples(next),n=samples.length;
    const g=racingLine.geometry;
    if(g.getAttribute('position').count!==n*6){
      g.dispose();
      for(const name of ['position','color'])g.setAttribute(name,new Float32BufferAttribute(new Float32Array(n*18),3));
      g.deleteAttribute('normal');
    }
    const pos=g.getAttribute('position') as Float32BufferAttribute,colors=g.getAttribute('color');
    const xyz=pos.array,rgb=colors.array;
    const counts={brake:0,throttle:0,coast:0};
    const palette={brake:new Color(PEDAL_COLORS.brake),throttle:new Color(PEDAL_COLORS.throttle),coast:new Color(PEDAL_COLORS.coast)};
    for(let i=0;i<n;i++){
      const p=samples[i],prev=samples[(i+n-1)%n],after=samples[(i+1)%n];
      const dx=after.x-prev.x,dy=after.y-prev.y,k=.30/(Math.sqrt(dx*dx+dy*dy)||1);
      const y=p.elevationM+.045,b=.30*Math.tan(p.bankRad),a=i*18,last=i?a-18:n*18-18;
      xyz[a]=xyz[a+9]=xyz[last+15]=p.x-dy*k;
      xyz[a+1]=xyz[a+10]=xyz[last+16]=y-b;
      xyz[a+2]=xyz[a+11]=xyz[last+17]=-p.y-dx*k;
      xyz[a+3]=xyz[last+6]=xyz[last+12]=p.x+dy*k;
      xyz[a+4]=xyz[last+7]=xyz[last+13]=y+b;
      xyz[a+5]=xyz[last+8]=xyz[last+14]=-p.y+dx*k;
      const phase=racingPhase(p),c=palette[phase];counts[phase]++;
      for(let j=a;j<a+18;j+=3){rgb[j]=c.r;rgb[j+1]=c.g;rgb[j+2]=c.b}
    }
    pos.needsUpdate=colors.needsUpdate=true;
    g.boundingSphere=corridor;
    if(!venue)g.computeVertexNormals();
    racingLine.userData.phaseCounts=counts;
    const apexes=computeRacingApexes(track,next);
    const markers=group.children.filter(o=>o.name.startsWith('racing-apex-'));
    if(!markers.length)addRacingApexes(group,track,next);
    else markers.forEach((marker,i)=>{
      const apex=apexes[i];marker.visible=!!apex;
      if(!apex)return;
      const pose=poseAtFrame(next,apex);
      marker.position.copy(pose.position).addScaledVector(pose.up,.075);
      marker.quaternion.copy(pose.quaternion);
      Object.assign(marker.userData,{progress:apex.progress,timeS:apex.timeS,insideClearanceM:apex.insideClearanceM});
    });
  };
  updateLap(lap);

  const boards=buildDistanceBoards(track,geometry);
  addTransverseStripes(group,track,points,lap.direction,!!venue);
  const extra=activationBoards(track,geometry);
  if(venue) {
    for(const marker of placeBoards(group,track.id,boards,extra))group.add(makeDistanceBoard(marker));
  }else{
    // SVG has separate distance labels. Keep the activation signs even
    // when the venue has no confirmed transverse paint, as in Madrid.
    placeBoards(group,track.id,[],extra);
    for(const marker of boards)group.add(makeDistanceBoard(marker));
  }

  group.userData.trackId = track.id;
  group.userData.direction = lap.direction;
  group.userData.reconstruction = venue?'blender-reference':'software-reference';
  const guides=group.children.filter(o=>o===racingLine||o.name.startsWith('racing-apex-'));
  return {group,updateLap,expose:venue?roadExposure(venue):undefined,
    ground:venue?roadContact(venue):undefined,
    setGuides(visible){for(const o of guides)o.visible=visible},
    dispose(){disposeGroup(group)}
  };
}
