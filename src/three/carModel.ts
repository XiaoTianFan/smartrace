import * as THREE from 'three';
import {onboardMount} from './onboard';
import {bindRearFlap} from './rearFlap';
import type { LapFrame, VehicleProfile } from '../model';

/** Local forward −Z, right +X, up +Y for both the glTF and SVG renderers. */
export interface CarModel {
  group: THREE.Group;
  underside?:import('./roadContact').Underbody;
  suspension?:import('./suspension').Mount;
  /** Local hull extent in metres. Excludes the contact shadow. */
  bounds?: THREE.Box3;
  wheelRadiusM: number;
  rearRadiusM?: number;
  /** Driver camera and look-at point in the car's local coordinates. */
  driverEye: THREE.Vector3;
  driverLook: THREE.Vector3;
  displayOnWheel?: boolean;
  onboard?: ReturnType<typeof import('./onboard').onboardMount>;
  /** Positive angles steer left; positive roll is forward distance / tire radius. */
  setPose(roadWheelRad: number, steeringWheelRad: number, wheelRotationRad: number, driverView: boolean, transfer?: boolean, onboard?:boolean): void;
  updateInstruments?: (frame:LapFrame,playing?:boolean,motion?:boolean,opening?:number)=>void;
  setReflections?: (texture:THREE.Texture|undefined,canonicalProgress:number,dome?:import('./horizon').SkyFrame)=>void;
  mirrors?: import('./mirrors').Mirrors;
  setPaint?: (paint:readonly string[],pattern?:import('./livery').Pattern,finish?:import('./surfaceFinish').Finish)=>void;
  setHalo?: (visible:boolean)=>void;
  wheelWells?: (lens?:THREE.PerspectiveCamera,onboard?:boolean)=>void;
  dispose(): void;
}

type Section = { z: number; width: number; bottom: number; top: number };

/** Small, texture-free vector fallback for browsers without WebGL 2. */
export function createCarModel(vehicle: VehicleProfile): CarModel {
  const formula = vehicle.id === 'aeroFormula';
  const compact = vehicle.id === 'momentumFWD';
  const wheelbase = vehicle.wheelbaseM ?? 2.7;
  const width = vehicle.widthM;
  const radius = formula ? .335 : compact ? .308 : .325;
  const group = new THREE.Group();
  group.name = `vehicle-${vehicle.id}`;
  const outsideOnly = new THREE.Group();
  outsideOnly.name = 'driver-and-exterior-cabin';
  group.add(outsideOnly);
  const driverOnly = new THREE.Group();
  driverOnly.name = 'driver-cockpit-insert';
  driverOnly.visible = false;
  group.add(driverOnly);
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const geometry = <T extends THREE.BufferGeometry>(value: T): T => { geometries.add(value); return value; };
  const material = (color: number, roughness = .6, metalness = .05, emissive?: number) => {
    const value = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true, ...(emissive === undefined ? {} : { emissive, emissiveIntensity: .35 }) });
    materials.add(value);
    return value;
  };
  const paint = material(0xdce9a3, .23, .56);
  const accent = material(0xdaf35a, .38, .15);
  const pearl = material(0xdce5df, .25, .46);
  const carbon = material(0x151d20, .7, .12);
  const tire = material(0x111619, .95, 0);
  const tireSide = material(0x283033, .88, 0);
  const metal = material(0x8c9a99, .28, .75);
  const rim = material(0x4c5c5e, .35, .7);
  const dark = material(0x060b0e, .95, 0);
  const glass = material(0x243b42, .18, .48);
  const brake = material(0xc87840, .5, .25);
  const red = material(0xd05946, .35, .05, 0xb12a1f);
  const light = material(0xc8e6df, .3, .05, 0xb6e4dd);

  function mesh(shape: THREE.BufferGeometry, finish: THREE.Material, parent: THREE.Object3D = group) {
    const item = new THREE.Mesh(shape, finish);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }
  function box(w: number, h: number, d: number, x: number, y: number, z: number, finish: THREE.Material, parent: THREE.Object3D = group) {
    const item = mesh(geometry(new THREE.BoxGeometry(w, h, d)), finish, parent);
    item.position.set(x, y, z);
    return item;
  }
  function beam(from: THREE.Vector3, to: THREE.Vector3, thickness: number, finish: THREE.Material, parent: THREE.Object3D = group) {
    const delta = to.clone().sub(from);
    const item = mesh(geometry(new THREE.CylinderGeometry(thickness, thickness, delta.length(), 6)), finish, parent);
    item.position.copy(from).add(to).multiplyScalar(.5);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return item;
  }
  function body(sections: Section[], finish: THREE.Material, parent: THREE.Object3D = group, xOffset = 0) {
    // An eight-edge chamfered cross-section keeps the silhouette crisp without a
    // boxy vertical wall. Flat face normals make the planes readable in soft light.
    const vertices: number[] = [];
    for (const s of sections) {
      const inset = Math.min(s.width * .16, .07), h = s.top - s.bottom;
      const ring = [
        [-s.width + inset, s.bottom], [s.width - inset, s.bottom],
        [s.width, s.bottom + h * .23], [s.width, s.top - h * .22],
        [s.width - inset, s.top], [-s.width + inset, s.top],
        [-s.width, s.top - h * .22], [-s.width, s.bottom + h * .23],
      ];
      ring.forEach(([x, y]) => vertices.push(x + xOffset, y, s.z));
    }
    const indices: number[] = [];
    for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < 8; j++) {
      const a = i * 8 + j, b = i * 8 + (j + 1) % 8, c = a + 8, d = b + 8;
      indices.push(a, b, c, b, d, c);
    }
    for (let j = 1; j < 7; j++) indices.push(0, j + 1, j);
    const end = (sections.length - 1) * 8;
    for (let j = 1; j < 7; j++) indices.push(end, end + j, end + j + 1);
    const shape = geometry(new THREE.BufferGeometry());
    shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    shape.setIndex(indices);
    shape.computeVertexNormals();
    return mesh(shape, finish, parent);
  }

  const frontPivots: THREE.Group[] = [];
  const rollingWheels: THREE.Group[] = [];
  const wheelWidth = formula ? .315 : .245;
  const wheelTrack = width - wheelWidth;
  // Shared tire/rim geometries keep resource use low. All tire parts roll as one.
  const tireGeometry = geometry(new THREE.CylinderGeometry(radius, radius, wheelWidth, 20, 1));
  tireGeometry.rotateZ(Math.PI / 2);
  const sideGeometry = geometry(new THREE.CylinderGeometry(radius * .93, radius * .93, .012, 20));
  sideGeometry.rotateZ(Math.PI / 2);
  const hubGeometry = geometry(new THREE.CylinderGeometry(radius * .21, radius * .21, .055, 12));
  hubGeometry.rotateZ(Math.PI / 2);
  const ringGeometry = geometry(new THREE.TorusGeometry(radius * .64, .018, 6, 20));
  ringGeometry.rotateY(Math.PI / 2);
  const spokeGeometry = geometry(new THREE.BoxGeometry(.028, .025, radius * 1.23));
  const tireMarkerGeometry = geometry(new THREE.BoxGeometry(.014, .045, .025));
  for (const front of [true, false]) for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.name = `${front ? 'front' : 'rear'}-${side < 0 ? 'left' : 'right'}-steering`;
    pivot.position.set(side * wheelTrack / 2, radius, front ? -wheelbase / 2 : wheelbase / 2);
    group.add(pivot);
    if (front) frontPivots.push(pivot);
    const wheel = new THREE.Group();
    wheel.name = `${front ? 'front' : 'rear'}-${side < 0 ? 'left' : 'right'}-wheel`;
    pivot.add(wheel);
    rollingWheels.push(wheel);
    mesh(tireGeometry, tire, wheel);
    for (const face of [-1, 1]) {
      const x = face * (wheelWidth / 2 + .008);
      mesh(sideGeometry, tireSide, wheel).position.x = x;
      mesh(ringGeometry, metal, wheel).position.x = x + face * .01;
      mesh(hubGeometry, rim, wheel).position.x = x;
      for (let spoke = 0; spoke < 3; spoke++) {
        const item = mesh(spokeGeometry, metal, wheel);
        item.position.x = x + face * .012;
        item.rotation.x = spoke * Math.PI / 3;
      }
      const marker = mesh(tireMarkerGeometry, accent, wheel);
      marker.position.set(x + face * .01, radius * .82, 0);
    }
    // A fixed caliper behind the rim makes the wheel assembly legible in chase view.
    box(.065, .12, .08, side * .035, .02, -.17, brake, pivot);
  }

  let steeringCenter: THREE.Vector3;
  let driverEye: THREE.Vector3;
  let driverLook: THREE.Vector3;
  if (formula) {
    const front = -wheelbase / 2, rear = wheelbase / 2;
    box(1.18, .065, wheelbase + .03, 0, .205, .10, carbon);
    body([
      {z: front - .54, width: .085, bottom: .28, top: .39},
      {z: front - .12, width: .13, bottom: .29, top: .44},
      {z: -.60, width: .31, bottom: .25, top: .55},
      {z: .55, width: .34, bottom: .25, top: .51},
      {z: rear + .28, width: .16, bottom: .27, top: .45},
    ], paint);
    // The cockpit is an open tub, with its visible black inset below the coaming.
    box(.53, .075, 1.05, 0, .525, .08, dark);
    box(.10, .14, 1.12, -.315, .56, .08, pearl);
    box(.10, .14, 1.12, .315, .56, .08, pearl);
    box(.56, .18, .15, 0, .60, -.52, pearl);
    box(.48, .24, .12, 0, .62, .58, carbon);
    // Wedge sidepods, recessed intakes and a raised tapering engine cover.
    for (const side of [-1, 1]) {
      body([
        {z: -.28, width: .13, bottom: .26, top: .46},
        {z: -.06, width: .18, bottom: .26, top: .55},
        {z: .79, width: .16, bottom: .25, top: .50},
        {z: 1.30, width: .075, bottom: .25, top: .39},
      ], pearl, group, side * .47);
      box(.205, .12, .021, side * .47, .415, -.288, carbon);
      box(.05, .035, 1.45, side * .59, .255, .38, accent);
    }
    body([
      {z: .62, width: .18, bottom: .40, top: .86},
      {z: .91, width: .17, bottom: .37, top: .83},
      {z: rear + .28, width: .10, bottom: .32, top: .47},
    ], paint);
    box(.14, .12, .10, 0, .78, .60, dark);
    box(.055, .055, .92, 0, .85, .95, accent).rotation.x = .20;
    // Wide front wing and separate upper flaps; black endplates define its span.
    box(width * .97, .055, .30, 0, .20, front - .58, pearl);
    box(width * .90, .035, .12, 0, .275, front - .48, accent).rotation.x = -.14;
    for (const side of [-1, 1]) {
      box(.035, .20, .40, side * width * .485, .25, front - .55, carbon);
      beam(new THREE.Vector3(side * .10, .32, front - .25), new THREE.Vector3(side * .14, .23, front - .52), .025, carbon);
    }
    // Rear wing uprights, aerofoil and side endplates sit above the rear axle.
    for (const side of [-1, 1]) {
      box(.04, .51, .08, side * .25, .67, rear + .40, carbon);
      box(.035, .32, .48, side * .76, .96, rear + .39, paint);
    }
    box(1.52, .065, .34, 0, 1.02, rear + .40, pearl).rotation.x = -.10;
    const hinge=new THREE.Group();
    hinge.name='RearFlap';
    hinge.position.set(0,1.146,rear+.573);
    hinge.userData={axis:[1,0,0],travelRad:.54};
    outsideOnly.add(hinge);
    const upper=box(1.48,.020,.12,0,-.06*Math.sin(.54),-.06*Math.cos(.54),accent,hinge);
    upper.rotation.x=-.54;
    box(.10, .07, .04, 0, .52, rear + .46, red);
    // Exposed double wishbones are geometric, deliberately not suspension physics.
    for (const frontAxle of [true, false]) for (const side of [-1, 1]) {
      const z = frontAxle ? front : rear;
      const wheelX = side * (wheelTrack / 2 - wheelWidth * .38);
      for (const y of [.31, .48]) {
        beam(new THREE.Vector3(side * .22, y, z - .30), new THREE.Vector3(wheelX, radius, z), .014, metal);
        beam(new THREE.Vector3(side * .24, y, z + .28), new THREE.Vector3(wheelX, radius, z), .014, carbon);
      }
    }
    for (const side of [-1, 1]) {
      beam(new THREE.Vector3(side * .30, .62, -.42), new THREE.Vector3(side * .53, .75, -.48), .018, carbon);
      box(.17, .085, .09, side * .54, .765, -.48, pearl);
      box(.13, .055, .009, side * .54, .765, -.429, glass);
    }
    // Behind-head hoop and driver helmet are external-view details.
    beam(new THREE.Vector3(-.21, .60, .61), new THREE.Vector3(-.15, 1.05, .61), .025, carbon);
    beam(new THREE.Vector3(.21, .60, .61), new THREE.Vector3(.15, 1.05, .61), .025, carbon);
    beam(new THREE.Vector3(-.15, 1.05, .61), new THREE.Vector3(.15, 1.05, .61), .025, carbon);
    box(.35, .32, .32, 0, .68, .25, carbon, outsideOnly);
    const helmet = mesh(geometry(new THREE.SphereGeometry(.165, 16, 12)), pearl, outsideOnly);
    helmet.position.set(0, .94, .24);
    const visor = mesh(geometry(new THREE.SphereGeometry(.169, 16, 8, Math.PI * .58, Math.PI * .84, Math.PI * .34, Math.PI * .27)), glass, outsideOnly);
    visor.position.copy(helmet.position);
    visor.rotation.y = Math.PI;
    steeringCenter = new THREE.Vector3(0, .70, -.29);
    driverEye = new THREE.Vector3(0, 1.02, .18);
    driverLook = new THREE.Vector3(0, .92, -18);
  } else {
    const front = -wheelbase / 2, rear = wheelbase / 2;
    const frontEnd = front - .69, rearEnd = rear + (compact ? .57 : .78);
    body([
      {z: frontEnd, width: width * .39, bottom: .29, top: .65},
      {z: front + .10, width: width * .465, bottom: .23, top: .76},
      {z: rear - .13, width: width * .465, bottom: .23, top: .78},
      {z: rearEnd, width: width * .42, bottom: .30, top: .68},
    ], pearl,group);
    // The hood, contrasting rocker panels and recessed windows define a compact
    // closed-body touring silhouette while the wheel assemblies remain shared.
    box(width * .87, .06, .34, 0, .27, frontEnd - .035, carbon);
    for (const side of [-1, 1]) {
      box(.04, .07, wheelbase * .91, side * width * .46, .28, .01, carbon);
      box(.045, .055, 1.65, side * width * .469, .58, .02, accent);
      box(.29, .085, .023, side * width * .30, .58, frontEnd - .014, light);
      box(.27, .075, .024, side * width * .31, .60, rearEnd + .016, red);
    }
    box(width * .36, .12, .024, 0, .45, frontEnd - .018, dark);
    const cabinFront = -.68, cabinRear = compact ? 1.03 : .95;
    body([
      {z: cabinFront - .24, width: width * .37, bottom: .73, top: .79},
      {z: cabinFront + .28, width: width * .33, bottom: .75, top: 1.35},
      {z: cabinRear - .23, width: width * .33, bottom: .75, top: 1.35},
      {z: cabinRear + .29, width: width * .38, bottom: .74, top: .84},
    ], glass, outsideOnly);
    box(width * .65, .045, cabinRear - cabinFront - .38, 0, 1.375, (cabinFront + cabinRear) / 2 + .03, paint, outsideOnly);
    // Narrow pillars are hidden in FPP together with opaque glazing; the dash,
    // seat, hood, mirrors and animated wheel remain in the driver camera.
    for (const side of [-1, 1]) {
      beam(new THREE.Vector3(side * width * .36, .77, -.91), new THREE.Vector3(side * width * .325, 1.35, -.38), .035, pearl, outsideOnly);
      beam(new THREE.Vector3(side * width * .36, .78, cabinRear + .28), new THREE.Vector3(side * width * .325, 1.35, cabinRear - .23), .043, pearl, outsideOnly);
      beam(new THREE.Vector3(side * width * .35, .80, .29), new THREE.Vector3(side * width * .33, 1.35, .29), .032, carbon, outsideOnly);
      beam(new THREE.Vector3(side * width * .40, .80, -.68), new THREE.Vector3(side * width * .53, .88, -.65), .025, carbon);
      box(.15, .11, .19, side * width * .54, .90, -.65, paint);
      box(.12, .07, .012, side * width * .54, .90, -.55, glass);
    }
    box(width * .70, .11, .26, 0, .84, -.65, carbon);
    // The solid exterior loft doubles as the hood. Cover only the near cabin
    // surface from the driver's eye, leaving that hood and the chase silhouette intact.
    box(width * .88, .035, 1.32, 0, .795, .12, carbon, driverOnly);
    box(.41, .33, .16, -.27, .82, .58, carbon, outsideOnly);
    if (!compact) {
      for (const side of [-1, 1]) box(.04, .21, .07, side * .43, .89, rearEnd - .10, carbon);
      box(width * .81, .055, .21, 0, 1.01, rearEnd - .10, carbon);
    } else box(width * .69, .06, .18, 0, 1.10, cabinRear + .12, paint, outsideOnly);
    steeringCenter = new THREE.Vector3(-.27, .89, -.40);
    driverEye = new THREE.Vector3(-.27, 1.18, .15);
    driverLook = new THREE.Vector3(-.27, 1.10, -18);
  }

  // The driver sees a fully geometric wheel. Its parent tilts the wheel plane;
  // the child rotates about its steering column, independent of the road wheels.
  const wheelMount = new THREE.Group();
  wheelMount.position.copy(steeringCenter);
  wheelMount.rotation.x = -.30;
  group.add(wheelMount);
  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'cockpit-steering-wheel';
  wheelMount.add(steeringWheel);
  mesh(geometry(new THREE.TorusGeometry(formula ? .165 : .175, .019, 8, 28)), carbon, steeringWheel);
  box(.245, .035, .035, 0, -.01, .004, carbon, steeringWheel);
  box(.055, .12, .035, 0, -.055, .004, carbon, steeringWheel);
  box(.095, .06, .044, 0, 0, .008, rim, steeringWheel);
  box(.055, .022, .006, 0, .015, .034, light, steeringWheel);
  box(.023, .027, .023, 0, formula ? .164 : .174, 0, accent, steeringWheel);
  for (const side of [-1, 1]) box(.018, .018, .012, side * .073, .003, .025, accent, steeringWheel);
  beam(steeringCenter.clone().add(new THREE.Vector3(0, 0, -.02)), steeringCenter.clone().add(new THREE.Vector3(0, -.13, -.29)), .022, metal);

  const flap=bindRearFlap(group);
  let disposed = false;
  return {
    group,
    onboard:onboardMount(formula?[0,1.27,.57,53,16,0,.12]:[0,1.131,.53,59,4.5,0,.083],vehicle.id),
    updateInstruments(frame,_playing,_motion,opening=0){
      flap?.(opening);
      red.emissiveIntensity=.25+frame.brakePct*.032;
    },
    wheelRadiusM: radius,
    driverEye,
    driverLook,
    setPose(roadWheelRad, steeringWheelRad, wheelRotationRad, driverView) {
      // No frame-time integration: a paused seek produces exactly the same pose.
      frontPivots.forEach(pivot => { pivot.rotation.y = roadWheelRad; });
      rollingWheels.forEach(wheel => { wheel.rotation.x = -wheelRotationRad; });
      steeringWheel.rotation.z = steeringWheelRad;
      outsideOnly.visible = !driverView;
      driverOnly.visible = driverView;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      geometries.forEach(item => item.dispose());
      materials.forEach(item => { (item as THREE.MeshStandardMaterial).map?.dispose(); item.dispose(); });
    },
  };
}
