import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {batchParts,loft,tireShell,weave} from './detail';
import {buildWheel} from './wheel';
import type { LapFrame, VehicleProfile } from '../model';

/** Original, unbranded procedural vehicle silhouettes. Local forward −Z, right +X, up +Y. */
export interface CarModel {
  group: THREE.Group;
  wheelRadiusM: number;
  /** Driver camera and look-at point in the car's local coordinates. */
  driverEye: THREE.Vector3;
  driverLook: THREE.Vector3;
  /** Positive angles steer left; positive roll is forward distance / tire radius. */
  setPose(roadWheelRad: number, steeringWheelRad: number, wheelRotationRad: number, driverView: boolean): void;
  updateInstruments?: (frame:LapFrame)=>void;
  dispose(): void;
}

type Section = { z: number; width: number; bottom: number; top: number };

export function createCarModel(vehicle: VehicleProfile, detailed=false): CarModel {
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
    const value = new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: !detailed, ...(emissive === undefined ? {} : { emissive, emissiveIntensity: .35 }) });
    materials.add(value);
    return value;
  };
  const paint = material(detailed?(formula?0x156b75:compact?0xfd5424:0x125197):0xdce9a3, .23, .56);
  const accent = material(0xdaf35a, .38, .15);
  const pearl = material(detailed?(compact?0xe33c17:formula?0xe1e5e8:0x174178):0xdce5df, .25, .46);
  const carbon = material(0x151d20, .7, .12);
  if(detailed&&typeof document!=='undefined'){
    carbon.map=weave();carbon.roughnessMap=carbon.map;
  }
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
    const item = mesh(geometry(detailed?new RoundedBoxGeometry(w,h,d,2,Math.min(w,h,d)*.23):new THREE.BoxGeometry(w, h, d)), finish, parent);
    item.position.set(x, y, z);
    return item;
  }
  function beam(from: THREE.Vector3, to: THREE.Vector3, thickness: number, finish: THREE.Material, parent: THREE.Object3D = group) {
    const delta = to.clone().sub(from);
    const item = mesh(geometry(new THREE.CylinderGeometry(thickness, thickness, delta.length(), detailed?24:6)), finish, parent);
    item.position.copy(from).add(to).multiplyScalar(.5);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return item;
  }
  function body(sections: Section[], finish: THREE.Material, parent: THREE.Object3D = group, xOffset = 0) {
    if(detailed)return mesh(geometry(loft(sections,xOffset)),finish,parent);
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
  const tireGeometry = geometry(detailed?tireShell(radius,wheelWidth,!formula):new THREE.CylinderGeometry(radius, radius, wheelWidth, 20, 1));
  tireGeometry.rotateZ(Math.PI / 2);
  const sideGeometry = geometry(new THREE.CylinderGeometry(radius * (detailed?.69:.93), radius * (detailed?.69:.93), .012, detailed?80:20));
  sideGeometry.rotateZ(Math.PI / 2);
  const hubGeometry = geometry(new THREE.CylinderGeometry(radius * .21, radius * .21, .055, 12));
  hubGeometry.rotateZ(Math.PI / 2);
  const ringGeometry = geometry(new THREE.TorusGeometry(radius * .64, .018, detailed?14:6, detailed?80:20));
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
      for (let spoke = 0; spoke < (detailed?6:3); spoke++) {
        const item = mesh(spokeGeometry, metal, wheel);
        item.position.x = x + face * .012;
        item.rotation.x = spoke * Math.PI / (detailed?6:3);
      }
      if(detailed){
        for(let n=0;n<5;n++){
          const a=n*Math.PI*.4;
          mesh(geometry(new THREE.CylinderGeometry(.009,.009,.018,6).rotateZ(Math.PI/2)),metal,wheel)
            .position.set(x+face*.03,.048*Math.sin(a),.048*Math.cos(a));
        }
        for(const ratio of [.73,.91]){
          mesh(geometry(new THREE.TorusGeometry(radius*ratio,.002,6,80).rotateY(Math.PI/2)),tireSide,wheel).position.x=x-face*.008;
        }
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
    box(1.48, .035, .12, 0, 1.115, rear + .52, accent);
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
    steeringCenter = new THREE.Vector3(0, detailed?.765:.70, detailed?-.36:-.29);
    driverEye = new THREE.Vector3(0, detailed?1.047:1.02, .18);
    driverLook = new THREE.Vector3(0, .92, -18);
  } else {
    const front = -wheelbase / 2, rear = wheelbase / 2;
    const frontEnd = front - .69, rearEnd = rear + (compact ? .57 : .78);
    body([
      {z: frontEnd, width: width * .39, bottom: .29, top: .65},
      {z: front + .10, width: width * .465, bottom: .23, top: .76},
      {z: rear - .13, width: width * .465, bottom: .23, top: .78},
      {z: rearEnd, width: width * .42, bottom: .30, top: .68},
    ], pearl,detailed?outsideOnly:group);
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
    if(!detailed)box(width * .88, .035, 1.32, 0, .795, .12, carbon, driverOnly);
    else{
      body([{z:frontEnd,width:width*.39,bottom:.29,top:.65},{z:front+.1,width:width*.465,bottom:.23,top:.76},{z:-.76,width:width*.46,bottom:.27,top:.78}],pearl,driverOnly);
      box(width*.9,.12,1.47,0,.32,.01,dark,driverOnly);
      box(width*.84,.37,.14,0,.613,-.68,dark,driverOnly);
      box(.29,.29,1.21,.09,.52,-.04,carbon,driverOnly);
      box(.24,.012,.46,.095,.672,-.265,rim,driverOnly);
      for(let i=0;i<3;i++){
        const button=mesh(geometry(new THREE.CylinderGeometry(.028,.028,.026,24)),i===0?red:metal,driverOnly);
        button.position.set(.047+i*.058,.688,-.396);
      }
      box(.17,.11,.17,.088,.7,-.15,dark,driverOnly);
      beam(new THREE.Vector3(.088,.72,-.15),new THREE.Vector3(.075,.82,-.18),.014,metal,driverOnly);
      mesh(geometry(new THREE.SphereGeometry(.038,24,16)),rim,driverOnly).position.set(.075,.82,-.18);
    }
    box(.41, .33, .16, -.27, .82, .58, carbon, outsideOnly);
    if (!compact) {
      for (const side of [-1, 1]) box(.04, .21, .07, side * .43, .89, rearEnd - .10, carbon);
      box(width * .81, .055, .21, 0, 1.01, rearEnd - .10, carbon);
    } else box(width * .69, .06, .18, 0, 1.10, cabinRear + .12, paint, outsideOnly);
    steeringCenter = new THREE.Vector3(-.27, detailed?.935:.89, -.40);
    driverEye = new THREE.Vector3(-.27, detailed?1.235:1.18, .15);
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
  const updateInstruments=detailed?buildWheel(steeringWheel,formula,compact):undefined;
  if(!detailed){
  mesh(geometry(new THREE.TorusGeometry(formula ? .165 : .175, .019, 8, 28)), carbon, steeringWheel);
  box(.245, .035, .035, 0, -.01, .004, carbon, steeringWheel);
  box(.055, .12, .035, 0, -.055, .004, carbon, steeringWheel);
  box(.095, .06, .044, 0, 0, .008, rim, steeringWheel);
  box(.055, .022, .006, 0, .015, .034, light, steeringWheel);
  box(.023, .027, .023, 0, formula ? .164 : .174, 0, accent, steeringWheel);
  for (const side of [-1, 1]) box(.018, .018, .012, side * .073, .003, .025, accent, steeringWheel);
  }else if(!formula){
    const rearEnd=wheelbase/2+(compact?.57:.78);
    for(const side of [-1,1]){
      beam(new THREE.Vector3(side*width*.375,.8,-.93),new THREE.Vector3(side*width*.334,1.488,-.255),.049,carbon,driverOnly);
      for(let i=0;i<7;i++)box(.145,.005,.024,side*.52,.814+i*.011,-.504,rim,driverOnly);
      box(.105,.53,1.48,side*width*.465,.64,-.08,carbon,driverOnly);
      box(.056,.044,1.42,side*width*.433,.899,-.11,rim,driverOnly);
      beam(new THREE.Vector3(side*width*.44,.88,-.6),new THREE.Vector3(side*width*.44,.62,.26),.036,paint,driverOnly);
      box(.52,.013,.025,side*.325,.916,-.845,carbon,driverOnly).rotation.z=side*.014;
      for(const dx of [-.08,.08])box(.015,.025,.09,side*.325+dx,.913,-.808,dark,driverOnly);
      box(.063,.18,.095,side*width*.404,.893,-.714,carbon,driverOnly).rotation.x=-.52;
      box(.32,.018,.04,side*.31,.675,rearEnd+.015,red);
      box(.055,.12,.39,side*.38,.235,rearEnd-.095,carbon);
      mesh(geometry(new THREE.TorusGeometry(.052,.009,12,48)),metal).position.set(side*.52,.305,rearEnd+.04);
      mesh(geometry(new THREE.CircleGeometry(.049,48)),dark).position.set(side*.52,.305,rearEnd+.036);
    }
    box(width*.78,.083,.69,0,1.49,-.01,dark,driverOnly);
    box(width*.73,.068,.074,0,1.465,-.305,carbon,driverOnly);
    box(.05,.111,.032,.012,1.388,-.371,carbon,driverOnly).rotation.x=.4;
    box(.286,.081,.042,.02,1.35,-.403,carbon,driverOnly);
    box(.262,.064,.01,.02,1.35,-.381,glass,driverOnly);
    box(width*.9,.105,.34,0,.85,-.71,carbon,driverOnly);
    box(width*.84,.006,.012,0,.891,-.537,metal,driverOnly);
    box(.30,.094,.018,.08,.847,-.525,dark,driverOnly);
    for(let i=0;i<5;i++)box(.022,.017,.014,.008+i*.036,.85,-.512,i===2?red:rim,driverOnly);
  }else{
    box(.48,.112,.25,0,.626,-.424,carbon,driverOnly);
    for(const side of [-1,1]){
      box(.103,.17,.81,side*.26,.606,-.019,carbon,driverOnly);
      for(let j=0;j<4;j++){
        const bolt=mesh(geometry(new THREE.CylinderGeometry(.008,.008,.006,6)),metal,driverOnly);
        bolt.position.set(side*.24,.693,-.37+j*.103);
      }
      beam(new THREE.Vector3(side*.28,.644,-.51),new THREE.Vector3(side*.28,.638,.11),.032,carbon,driverOnly);
      box(.014,.008,.54,side*.28,.672,-.22,accent,driverOnly);
      for(let j=0;j<5;j++)box(.009,.087,.27,side*(.34+j*.052),.30,wheelbase/2+.27,carbon);
    }
  }
  if(detailed){
    for(const side of [-1,1]){
      const x=steeringCenter.x+side*(formula?.101:.117);
      const pad=mesh(geometry(new THREE.SphereGeometry(1,32,16)),tire,driverOnly);
      pad.position.set(x,formula?.592:.577,-.092);pad.scale.set(.092,.092,.25);pad.rotation.x=.31;
      box(.019,.005,.26,x,formula?.68:.664,-.092,paint,driverOnly).rotation.x=.31;
    }
    beam(steeringCenter.clone().add(new THREE.Vector3(0,0,-.04)),steeringCenter.clone().add(new THREE.Vector3(0,-.12,-.21)),.075,dark,driverOnly);
  }
  beam(steeringCenter.clone().add(new THREE.Vector3(0, 0, -.02)), steeringCenter.clone().add(new THREE.Vector3(0, -.13, -.29)), .022, metal);

  if(detailed){
    batchParts(group);
    // Original parts are shared by several pivots. Collect survivors before disposal.
    const used=new Set<THREE.BufferGeometry>();
    group.traverse(o=>{if(o instanceof THREE.Mesh){used.add(o.geometry);materials.add(o.material)}});
    geometries.forEach(g=>{if(!used.has(g))g.dispose()});
    geometries.clear();used.forEach(g=>geometries.add(g));
  }
  let disposed = false;
  return {
    group,
    updateInstruments(frame){
      if(updateInstruments)updateInstruments(frame);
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
