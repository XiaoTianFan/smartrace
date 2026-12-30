import type { FrictionCircleDemand, FrictionSnapshot, LapSample, VehicleProfile } from './schema';

const G = 9.80665;
export const AIR_DENSITY = 1.225;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export interface SegmentGeometry {
  curvature: number; grade: number; bank: number; verticalCurvature: number;
  brakeUtil: number; throttleUtil: number;
  wingFraction?: number;
  /** Retain the old finite-step traction root for archived lap benchmarks. */
  legacyTraction?: boolean;
}

/** Forces are divided by mass, in m/s²; positive tire force propels the car. */
export interface ForceState {
  lateral: number; grip: number; lateralLimit: number; resistance: number; gravity: number;
  engineAccel: number; propulsion: number; braking: number; maxAccel: number; maxDecel: number;
  frontNormal: number; rearNormal: number; frontLateral: number; rearLateral: number;
  transferRatio: number; usesAxleModel: boolean;
  effectiveMu: number;
}

export function hasAxleParameters(car: VehicleProfile): boolean {
  return car.cgHeightM !== undefined && car.staticFrontWeightFraction !== undefined && car.wheelbaseM !== undefined;
}

/** Largest feasible demand on a concave tire-force envelope, preserving the feasible side of the root. */
function feasibleForce(upper: number, capacity: (force: number) => number): number {
  if (upper <= 0) return 0;
  if (upper <= capacity(upper)) return upper;
  let lo = 0, hi = upper;
  for (let i = 0; i < 19; i++) {
    const mid = (lo + hi) / 2;
    if (mid <= capacity(mid)) lo = mid; else hi = mid;
  }
  return lo;
}

/** Shared helper avoids allocating/naming the same residual-capacity closure on every force evaluation. */
function residualAxleGrip(mu: number, load: number, sideForce: number): number {
  return Math.sqrt(Math.max(0, (mu * Math.max(0, load)) ** 2 - sideForce ** 2));
}

export function liftPerSpeedSquared(car:VehicleProfile, wingFraction=0) {
  return .5 * AIR_DENSITY * car.downforceCoefficientAreaM2 *
    (1-wingFraction*(car.straightDownforceReduction??0)) / car.massKg;
}

function loadSensitiveMu(car:VehicleProfile, mu:number, aeroLoad:number) {
  return mu / (1+(car.tireLoadSensitivity??0)*aeroLoad/G);
}
function zeroDemandFront(car:VehicleProfile, normal:number, aeroLoad:number, rolling:number, transferRatio:number) {
  const fraction=car.staticFrontWeightFraction!;
  return clamp((normal-aeroLoad)*fraction + aeroLoad*(car.frontAeroFraction??fraction) + rolling*transferRatio, 0, normal);
}
/** Same pure lateral bound as the full force model, without allocating
 * work for drive torque, power, drag or the friction snapshot. */
export function lateralCapacity(car:VehicleProfile, mu:number, normal:number, aeroLoad:number):number {
  mu=loadSensitiveMu(car,mu,aeroLoad);
  if (!hasAxleParameters(car)) return mu*normal;
  const f=car.staticFrontWeightFraction!;
  const front=zeroDemandFront(car,normal,aeroLoad,normal*car.rollingResistanceCoefficient,car.cgHeightM!/car.wheelbaseM!);
  return Math.min(mu*front/f,mu*(normal-front)/(1-f));
}

/** Normal load, rolling resistance, gravity and engine limit drive both
 * pedal traces and the full tyre model. Plotting never needs an axle split. */
export function roadLoads(v2:number,grade:number,bank:number,curvature:number,
    verticalCurvature:number,car:VehicleProfile,wingFraction=0) {
  const speed = Math.sqrt(Math.max(0, v2)), cosGrade = Math.cos(grade);
  const dragArea=car.dragCoefficientAreaM2*(1-wingFraction*(car.straightDragReduction??0));
  const aeroLoad = liftPerSpeedSquared(car,wingFraction) * v2;
  const lateralAcceleration = v2 * cosGrade ** 2 * curvature;
  const normal = Math.max(0, G * cosGrade * Math.cos(bank) + lateralAcceleration * Math.sin(bank)
    + aeroLoad + v2 * verticalCurvature);
  const lateral = lateralAcceleration * Math.cos(bank) - G * cosGrade * Math.sin(bank);
  const engineAccel = Math.min(car.maxDriveForceN, car.wheelPowerKw * 1000 / Math.max(speed, 1)) / car.massKg;
  const rolling = car.rollingResistanceCoefficient * normal;
  const resistance = .5 * AIR_DENSITY * dragArea * v2 / car.massKg + rolling;
  const gravity = G * Math.sin(grade);
  return {normal, lateral, aeroLoad, rolling, engineAccel, resistance, gravity};
}

/**
 * Quasi-static axle model. Drag acts through the CG; tire forces and rolling resistance
 * act in the road plane. Therefore front-to-rear transfer is Fx × h / wheelbase, where
 * Fx is net road-contact force, not merely the vehicle's net acceleration.
 * Lateral axle force follows steady yaw equilibrium and the static CG location.
 * Effective friction falls with aero load. This preserves a concave growth of grip
 * with downforce without assuming measured tyre curves or left/right load splits.
 */
export function vehicleForceState(v2: number, point: SegmentGeometry, car: VehicleProfile, mu: number, vertical: boolean,
  mode: 'both' | 'accel' | 'brake' | 'lateral' = 'both'): ForceState {
  const {normal, lateral, aeroLoad, rolling, engineAccel, resistance, gravity} =
    roadLoads(v2,point.grade,point.bank,point.curvature,vertical ? point.verticalCurvature : 0,car,point.wingFraction);
  mu = loadSensitiveMu(car,mu,aeroLoad);
  const grip = mu * normal;
  const longitudinal = Math.sqrt(Math.max(0, grip * grip - lateral * lateral));
  let propulsion = 0, braking = 0, lateralLimit = grip;
  let frontNormal = normal / 2, rearNormal = normal / 2, frontLateral = lateral / 2, rearLateral = lateral / 2, transferRatio = 0;
  const usesAxleModel = hasAxleParameters(car);
  if (usesAxleModel) {
    const frontFraction = car.staticFrontWeightFraction!;
    transferRatio = car.cgHeightM! / car.wheelbaseM!;
    // At zero commanded wheel force, rolling resistance shifts a small amount of load forward.
    frontNormal = zeroDemandFront(car,normal,aeroLoad,rolling,transferRatio);
    rearNormal = normal - frontNormal;
    frontLateral = lateral * frontFraction;
    rearLateral = lateral * (1 - frontFraction);
    lateralLimit = Math.min(mu * frontNormal / frontFraction, mu * rearNormal / (1 - frontFraction));
    if (mode === 'both' || mode === 'accel') {
      // The unloading axle must still carry its steady lateral force, even if it is not driven.
      const unloadLimit = transferRatio > 0 ? Math.max(0, frontNormal - Math.abs(frontLateral) / mu) / transferRatio : Infinity;
      const upper = Math.min(engineAccel * point.throttleUtil, longitudinal * car.driveGripFraction * point.throttleUtil, unloadLimit);
      const use=car.driveGripFraction*point.throttleUtil;
      if (car.drivetrain === 'AWD'||point.legacyTraction) {
        propulsion=feasibleForce(upper,force=>{
          const front=residualAxleGrip(mu,frontNormal-transferRatio*force,frontLateral);
          const rear=residualAxleGrip(mu,rearNormal+transferRatio*force,rearLateral);
          return use*(car.drivetrain==='FWD'?front:car.drivetrain==='RWD'?rear:front+rear);
        });
      } else {
        // One driven axle gives an exact quadratic. Avoid a nested iterative
        // force solve on every trial speed. Use the stable root on unloading.
        const front=car.drivetrain==='FWD', load=front?frontNormal:rearNormal;
        const side=front?frontLateral:rearLateral, h=front?-transferRatio:transferRatio;
        const gain2=(mu*use)**2;
        const a=1-gain2*h*h, b=gain2*load*h;
        const c=Math.max(0,gain2*load*load-(use*side)**2);
        const d=Math.sqrt(Math.max(0,b*b+a*c));
        const limit=b<0 ? c/(d-b) : a>0 ? (b+d)/a : Infinity;
        propulsion=Math.min(upper,limit);
      }
    }
    if (mode === 'both' || mode === 'brake') {
      const unloadLimit = transferRatio > 0 ? Math.max(0, rearNormal - Math.abs(rearLateral) / mu) / transferRatio : Infinity;
      const upper = Math.min(car.maxBrakeDecelMps2 * point.brakeUtil, longitudinal * point.brakeUtil, unloadLimit);
      braking = feasibleForce(upper, force => point.brakeUtil * (
        residualAxleGrip(mu, frontNormal + transferRatio * force, frontLateral) + residualAxleGrip(mu, rearNormal - transferRatio * force, rearLateral)
      ));
    }
  } else {
    // Version-1 profiles without CG/distribution keep their aggregate driven-grip convention.
    propulsion = Math.min(engineAccel, car.driveGripFraction * longitudinal) * point.throttleUtil;
    braking = Math.min(car.maxBrakeDecelMps2, longitudinal) * point.brakeUtil;
  }
  return { lateral, grip, lateralLimit, resistance, gravity, engineAccel, propulsion, braking,
    maxAccel: propulsion - resistance - gravity, maxDecel: braking + resistance + gravity,
    frontNormal, rearNormal, frontLateral, rearLateral, transferRatio, usesAxleModel, effectiveMu:mu };
}

function circleDemand(longitudinal: number, lateral: number, capacity: number): FrictionCircleDemand {
  const denominator = Math.max(1e-9, capacity);
  return {longitudinal:longitudinal / denominator, lateral:lateral / denominator,
    utilization:Math.hypot(longitudinal, lateral) / denominator};
}

/**
 * Preserve the same actual force allocation used by grip diagnostics. All forces here
 * are already divided by total car mass, so their normalized ratios remain dimensionless.
 * tireAccel = net acceleration + drag + rolling resistance + grade gravity.
 */
export function vehicleFrictionSnapshot(tireAccel: number, state: ForceState, car: VehicleProfile, mu: number): FrictionSnapshot {
  mu=state.effectiveMu??mu;
  const total = circleDemand(tireAccel, state.lateral, state.grip);
  const tireLateralMps2 = state.lateral, availableGripMps2 = state.grip;
  if (!state.usesAxleModel) return {total, tireLongitudinalMps2:tireAccel, tireLateralMps2, availableGripMps2, model:'aggregate', limitingAxle:'total', utilization:total.utilization};
  const frontGrip = mu * Math.max(0, state.frontNormal - state.transferRatio * tireAccel);
  const rearGrip = mu * Math.max(0, state.rearNormal + state.transferRatio * tireAccel);
  const frontAvailable = Math.sqrt(Math.max(0, frontGrip ** 2 - state.frontLateral ** 2));
  const rearAvailable = Math.sqrt(Math.max(0, rearGrip ** 2 - state.rearLateral ** 2));
  const allocation = tireAccel > 0 && car.drivetrain !== 'AWD'
    ? (car.drivetrain === 'FWD' ? 1 : 0) : frontAvailable / Math.max(1e-9, frontAvailable + rearAvailable);
  const front = circleDemand(tireAccel * allocation, state.frontLateral, frontGrip);
  const rear = circleDemand(tireAccel * (1 - allocation), state.rearLateral, rearGrip);
  return {total, tireLongitudinalMps2:tireAccel, tireLateralMps2, availableGripMps2, model:'axle', front, rear, limitingAxle:front.utilization >= rear.utilization ? 'front' : 'rear',
    utilization:Math.max(front.utilization, rear.utilization)};
}

/** Maximum actual axle friction-circle use under ideal available-grip brake/AWD allocation. */
export function vehicleGripUsage(tireAccel: number, state: ForceState, car: VehicleProfile, mu: number): number {
  return vehicleFrictionSnapshot(tireAccel, state, car, mu).utilization;
}

/** Historical lap exports lack enough tyre-force information to reconstruct an axle circle. */
export function frictionAtFrame(frame: Pick<LapSample, 'friction'>): FrictionSnapshot | null {
  return frame.friction ?? null;
}
