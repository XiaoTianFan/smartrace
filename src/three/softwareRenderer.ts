import * as THREE from 'three';
import {type GraphicsMode,softwareWebGL} from './graphicsMode';
import {replayExposure} from './daylight';
import {canPhotograph} from './photograph';
import { SVGRenderer } from 'three/addons/renderers/SVGRenderer.js';

/** Shared scene and camera, including the optional software paths. */
export interface DriveRenderer {
  kind: 'webgl' | 'canvas' | 'svg';
  ready?:Promise<boolean>;
  pending?:()=>boolean;
  onNextFrame?:(callback:()=>void)=>void;
  photo?:THREE.WebGLRenderer;
  domElement: HTMLCanvasElement | SVGElement;
  setSize: (width: number, height: number) => void;
  render: (scene: THREE.Scene, camera: THREE.Camera, playing?:boolean,mirrors?:import('./mirrors').Mirrors) => void;
  dispose: () => void;
}

function canvasRenderer(wake?:()=>void):DriveRenderer|undefined {
  const canvas=document.createElement('canvas');
  try{if(!canvas.getContext('2d',{alpha:false}))return}catch{return}
  let active=true,width=1,height=1;
  let engine:Pick<DriveRenderer,'render'|'setSize'|'dispose'|'pending'|'onNextFrame'>|undefined;
  const ready=import('./portableRenderer').then(m=>m.portableRenderer(canvas,wake)).then(renderer=>{
    if(!active){renderer.dispose();return false}
    engine=renderer;engine.setSize(width,height);
    return true;
  }).catch(()=>false);
  return {
    kind:'canvas',domElement:canvas,ready,
    pending:()=>!!engine?.pending?.(),
    onNextFrame:callback=>engine?.onNextFrame?.(callback),
    setSize(w,h){width=w;height=h;engine?.setSize(w,h)},
    render(...args){engine?.render(...args)},
    dispose(){active=false;engine?.dispose();engine=undefined;canvas.width=canvas.height=1}
  };
}

export function createDriveRenderer(mode:GraphicsMode='auto',wake?:()=>void,skipCanvas=false):DriveRenderer {
  const portable=!skipCanvas&&typeof WebAssembly!=='undefined'&&typeof WebAssembly.instantiate==='function';
  if(portable&&mode==='cpu'){
    const manual=canvasRenderer(wake);
    if(manual)return manual;
  }
  try {
    const canvas=document.createElement('canvas');
    const attributes:WebGLContextAttributes={antialias:true,alpha:false,powerPreference:'high-performance'};
    const context=canvas.getContext('webgl2',attributes);
    if(!context)throw new Error('WebGL2 unavailable');
    if(mode==='auto'&&portable&&typeof Worker==='function'&&softwareWebGL(context)){
      const threaded=canvasRenderer(wake);
      if(threaded){
        // The probe owns no scene objects. Release its GPU slot immediately.
        try {context.getExtension('WEBGL_lose_context')?.loseContext()} catch { /* Optional extension. */ }
        return threaded;
      }
    }
    const renderer = new THREE.WebGLRenderer({ canvas, context, ...attributes });
    let last=0,over=0,under=0,ratio=1,limit=1;
    const setRatio=(value:number)=>{
      if(value===ratio)return;
      ratio=value;renderer.setPixelRatio(value);
    };
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = replayExposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    return {
      kind: 'webgl', domElement: renderer.domElement,photo:canPhotograph(renderer)?renderer:undefined,
      setSize: (width, height) => {
        limit=Math.max(.55,Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(2500000/(width*height))));
        setRatio(limit);renderer.setSize(width,height,false);
      },
      render: (scene, camera,playing,mirrors) => {
        const now=performance.now(),dt=now-last;
        last=now;
        if(!playing){over=under=0;if(ratio!==limit)setRatio(limit)}
        else if(dt<1000){
          over=dt>23?over+1:0;
          under=dt<18?under+1:0;
          if(over>=14&&ratio>limit*.65){setRatio(Math.max(limit*.65,ratio*.84));over=0}
          if(under>=120&&ratio<limit){setRatio(Math.min(limit,ratio*1.09));under=0}
        }
        mirrors?.render(renderer,scene,!!playing,camera);
        renderer.render(scene,camera);
      },
      dispose: () => { renderer.dispose(); renderer.forceContextLoss(); },
    };
  } catch {
    // Keep the 3D fallback even for an explicit WebGL request. If the
    // portable engine already failed, end here instead of cycling modes.
    if(portable&&mode!=='cpu'){
      const fallback=canvasRenderer(wake);
      if(fallback)return fallback;
    }
    return vectorRenderer();
  }
}

function vectorRenderer():DriveRenderer {
    const renderer = new SVGRenderer();
    renderer.setPrecision(2);
    renderer.setQuality('high');
    renderer.overdraw = .3;
    return {
      kind: 'svg', domElement: renderer.domElement,
      setSize: (width, height) => renderer.setSize(width, height),
      render: (scene, camera) => renderer.render(scene, camera),
      dispose: () => { renderer.clear(); renderer.domElement.replaceChildren(); },
    };
}

const trackOrder: Record<string, number> = {
  ground: -5, 'ground-verges': -4, shoulders: -4, road: -3,
  'edge-paint': -2, 'corner-curbs': -2, 'start-finish': -2, 'activation-stripes': -2,
  'racing-line': -1,
  'racing-apex-outline': -.7, 'racing-apex-ring': -.6,
};
const softwareBoards = new WeakMap<THREE.Group, THREE.Group[]>();

/** SVG sorts whole triangles rather than using a depth buffer. Sort entire
 * boards back-to-front, then keep each pole behind its face and its numerals.
 * Separate bands preserve occlusion between different boards. */
export function updateSoftwareBoardOrder(group: THREE.Group, camera: THREE.Camera): void {
  const boards = softwareBoards.get(group);
  if (!boards?.length) return;
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
  const depth = (board: THREE.Group) => board.getWorldPosition(new THREE.Vector3()).sub(cameraPosition).dot(direction);
  const ordered = boards.map(board => ({ board, depth: depth(board) })).sort((a, b) => b.depth - a.depth);
  const band = .8 / (ordered.length + 1);
  ordered.forEach(({ board }, index) => board.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const layer = object.name.startsWith('distance-board-numerals-') ? .6 : object.name.startsWith('distance-board-face-') ? .3 : 0;
    object.renderOrder = .05 + (index + layer) * band;
  }));
}

/** Reduce only the fallback's rendered ribbon, never the shared motion/physics
 * samples. Every omitted left/right vertex stays within a 2 cm 3D chord error.
 * Color transitions, disconnected strips and the finish seam are preserved. */
export function simplifyRibbonGeometry(geometry: THREE.BufferGeometry, toleranceM = .02, maximumSpanM = 18): THREE.BufferGeometry | null {
  if (geometry.index) return null;
  const positions = geometry.getAttribute('position'), colors = geometry.getAttribute('color');
  if (!positions || positions.count % 6 !== 0 || positions.count < 12) return null;
  const count = positions.count / 6, selected: number[] = [];
  const point = (index: number) => new THREE.Vector3(positions.getX(index), positions.getY(index), positions.getZ(index));
  const close = (a: number, b: number) => point(a).distanceToSquared(point(b)) < 1e-10;
  const constantColor = (a: number, b: number) => !colors || colors.getX(a) === colors.getX(b) && colors.getY(a) === colors.getY(b) && colors.getZ(a) === colors.getZ(b);
  const chordError = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => {
    const ab = b.clone().sub(a), denominator = ab.lengthSq();
    const t = denominator ? THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / denominator, 0, 1) : 0;
    return p.distanceToSquared(a.clone().addScaledVector(ab, t));
  };
  for (let first = 0; first < count;) {
    let last = first;
    while (last + 1 < count) {
      const next = last + 1;
      if (!close(last * 6 + 5, next * 6) || !close(last * 6 + 2, next * 6 + 1) || !constantColor(first * 6, next * 6)) break;
      const leftA = point(first * 6), rightA = point(first * 6 + 1), leftB = point(next * 6 + 5), rightB = point(next * 6 + 2);
      if (Math.max(leftA.distanceTo(leftB), rightA.distanceTo(rightB)) > maximumSpanM) break;
      let fits = true;
      for (let station = first; station < next; station++) {
        if (chordError(point(station * 6 + 5), leftA, leftB) > toleranceM ** 2 || chordError(point(station * 6 + 2), rightA, rightB) > toleranceM ** 2) { fits = false; break; }
      }
      if (!fits) break;
      last = next;
    }
    selected.push(first * 6, first * 6 + 1, last * 6 + 2, first * 6, last * 6 + 2, last * 6 + 5);
    first = last + 1;
  }
  if (selected.length === positions.count) return null;
  const result = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (!(attribute instanceof THREE.BufferAttribute)) continue;
    const values: number[] = [];
    for (const index of selected) for (let dimension = 0; dimension < attribute.itemSize; dimension++) values.push(attribute.array[index * attribute.itemSize + dimension]);
    result.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize, attribute.normalized));
  }
  result.computeVertexNormals(); result.computeBoundingSphere();
  return result;
}

/** SVG has a painter's algorithm and no GPU instancing. Keep road layers stable,
 * expand the small roadside meshes, and split long ribbons for frustum culling.
 * The owning track disposer traverses these additional shared/unique resources. */
export function prepareSoftwareTrack(group: THREE.Group): void {
  const additions: THREE.Object3D[] = [];
  softwareBoards.set(group, group.children.filter((object): object is THREE.Group => object instanceof THREE.Group && object.name.startsWith('distance-board-')));
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.renderOrder = trackOrder[object.name] ?? 0;
    if (object instanceof THREE.InstancedMesh) {
      object.visible = false;
      const matrix = new THREE.Matrix4();
      // Thin paired roadside posts, never the signs at specific stations.
      const repeated = object.name === 'roadside-posts' || object.name === 'post-reflectors';
      for (let index = 0; index < object.count; index++) {
        if (repeated && Math.floor(index / 2) % 2) continue;
        object.getMatrixAt(index, matrix);
        const instance = new THREE.Mesh(object.geometry, object.material);
        instance.name = `${object.name}-software-${index}`;
        instance.applyMatrix4(matrix);
        additions.push(instance);
      }
      return;
    }
    const simplified = object.name in trackOrder && object.name !== 'ground' ? simplifyRibbonGeometry(object.geometry) : null;
    const geometry = simplified ?? object.geometry;
    const positions = geometry.getAttribute('position');
    if (!geometry.index && positions && (positions.count > 240 || simplified) && object.name in trackOrder && object.name !== 'ground') {
      // Small chunks let the official Projector reject distant/behind-camera
      // spans before processing faces. Straight spans use fewer quads.
      const chunkVertices = 120;
      object.visible = false;
      for (let start = 0; start < positions.count; start += chunkVertices) {
        const end = Math.min(positions.count, start + chunkVertices);
        const chunk = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(geometry.attributes)) {
          if (!(attribute instanceof THREE.BufferAttribute)) continue;
          const values = attribute.array.slice(start * attribute.itemSize, end * attribute.itemSize);
          chunk.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize, attribute.normalized));
        }
        chunk.computeBoundingSphere();
        const mesh = new THREE.Mesh(chunk, object.material);
        mesh.name = `${object.name}-software-${start / chunkVertices}`;
        mesh.renderOrder = object.renderOrder;
        additions.push(mesh);
      }
    }
    simplified?.dispose();
  });
  group.add(...additions);
}

export function prepareSoftwareCar(group: THREE.Group, driverView = false): void {
  group.userData.softwareDriverView = driverView;
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.renderOrder = 1;
    // The vector renderer sorts whole triangles. The closed-body loft can span
    // across the cockpit insert, so give the visible interior explicit layers.
    let parent: THREE.Object3D | null = object.parent;
    while (driverView && parent && parent !== group) {
      if (parent.name === 'driver-cockpit-insert') object.renderOrder = 2;
      if (parent.name === 'cockpit-steering-wheel') object.renderOrder = 3;
      parent = parent.parent;
    }
  });
}
