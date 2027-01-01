/** Public data contract for the bidirectional circuit study lab. All distances are meters. */
export type TravelDirection = 'forward' | 'reverse';
export type Handedness = 'left' | 'right';
export type DataQuality = 'surveyed' | 'traced' | 'estimated' | 'flat-assumption';

export interface SourceProvenance {
  id: string;
  title: string;
  url: string;
  accessed: string;
  supports: Array<'layout' | 'length' | 'direction' | 'corners' | 'width' | 'elevation' | 'banking' | 'distance-boards'>;
  notes?: string;
}

export interface DistanceBoardDefinition {
  id: string;
  cornerId: string;
  direction: TravelDirection;
  distanceM: number;
  side?: Handedness;
  /** Exact source location, when known; otherwise use distance upstream of turn-in. */
  canonicalU?: number;
  quality: 'surveyed' | 'estimated';
  sourceIds?: string[];
}

export interface ElevationProfile {
  format: 'smartrace-elevation';
  schemaVersion: 1;
  trackId: string;
  /** Must match the canonical coordinate of this exact layout. */
  canonicalLengthM: number;
  samples: Array<{ u: number; elevationM: number }>;
  metadata: {
    datum: { type: 'orthometric' | 'ellipsoidal' | 'local'; name: string };
    quality: 'surveyed' | 'estimated';
    registration: {
      method: 'surveyed-stations' | 'georeferenced-centerline' | 'manual-stations';
      /** Importer attestation, never independent verification by this software. */
      verified: boolean;
      notes: string;
    };
    resolutionM?: number;
    verticalAccuracyM?: number;
  };
  sources: SourceProvenance[];
}

/** Optional registration for future DEM sampling; elevations must still name their vertical datum. */
export interface TrackGeoreference {
  horizontalCrs: string;
  /** Local (x,y) to projected (easting,northing): [a,b,c,d,tx,ty]. */
  localToProjected: [number, number, number, number, number, number];
  registration: 'surveyed' | 'estimated';
  accuracyM?: number;
  sourceIds: string[];
}

/** Canonical direction is the track's documented normal direction. The closing sample is omitted. */
export interface CenterlineSample {
  /** Canonical normalized arc coordinate, sorted in [0,1); omit a duplicate endpoint. */
  u: number;
  x: number;
  y: number;
  elevationM: number;
  widthLeftM: number;
  widthRightM: number;
  /** Positive means the LEFT edge is lower, in the canonical direction. Reversal changes its sign. */
  bankDeg: number;
  /** Optional second derivative of height across the road (1/m). Reversal preserves its sign. */
  crossfallRate1pm?: number;
}

export interface CornerDefinition {
  /** Stable physical ID, e.g. T3. This never changes when direction changes. */
  id: string;
  label: string;
  startU: number;
  apexU: number;
  endU: number;
  handedness: Handedness;
  kind?: 'hairpin' | 'slow' | 'medium' | 'fast' | 'kink';
  linkedGroup?: string;
  note?: string;
  sourceIds?: string[];
}

/** Physical timing intervals in the canonical direction; these partition one complete lap. */
export interface TimingSectorDefinition {
  id: string;
  label: string;
  startU: number;
  endU: number;
  quality: 'surveyed' | 'traced' | 'estimated';
  sourceIds?: string[];
  note?: string;
}

export interface TrackDefinition {
  schemaVersion: 1;
  id: string;
  name: string;
  shortName: string;
  country: string;
  description: string;
  canonicalDirection: 'clockwise' | 'counterclockwise';
  /** Signed distance from the starting grid line to the timing line. */
  gridBeforeFinishM?: number;
  /** A reference atmosphere and dry Formula setup, where calibrated. */
  conditions?: import('./conditions').CircuitConditions;
  /** Length defining the canonical sM coordinate, including the closing segment. */
  lengthM: number;
  centerline: CenterlineSample[];
  corners: CornerDefinition[];
  sources: SourceProvenance[];
  quality: {
    geometry: DataQuality;
    width: DataQuality;
    elevation: DataQuality;
    banking: DataQuality;
  };
  modelNotes: string[];
  /** Omitted uses conventional modeled boards. Empty explicitly disables them. */
  distanceBoards?: DistanceBoardDefinition[];
  elevationProfile?: ElevationProfile;
  georeference?: TrackGeoreference;
  timingSectors?: TimingSectorDefinition[];
}

export interface VehicleProfile {
  id: string;
  name: string;
  description: string;
  massKg: number;
  widthM: number;
  /** Power delivered at the wheels; not crankshaft power. */
  wheelPowerKw: number;
  maxDriveForceN: number;
  maxBrakeDecelMps2: number;
  frictionCoefficient: number;
  /** Fall in effective tyre coefficient with additional aerodynamic load. Zero retains constant mu. */
  tireLoadSensitivity?: number;
  /** Fractional reductions in CdA and ClA inside a straight-mode window. */
  straightDragReduction?: number;
  straightDownforceReduction?: number;
  dragCoefficientAreaM2: number;
  downforceCoefficientAreaM2: number;
  rollingResistanceCoefficient: number;
  maxSpeedKph: number;
  /** Driven-axle usable combined grip; legacy profiles use a fraction of total tire grip. */
  driveGripFraction: number;
  drivetrain: 'FWD' | 'RWD' | 'AWD';
  /** Wheelbase for load transfer and steering. Legacy steering falls back to 2.7 m. */
  wheelbaseM?: number;
  /** Steering-wheel angle divided by equivalent road-wheel angle. Legacy fallback: 14:1. */
  steeringRatio?: number;
  /** Front-wheel correction per g of transverse tyre demand. Zero is purely geometric. */
  understeerDegPerG?: number;
  /** CG height above the axle contact plane; omission retains the legacy aggregate traction model. */
  cgHeightM?: number;
  /** Static front axle fraction on level ground. */
  staticFrontWeightFraction?: number;
  /** Fraction of aerodynamic downforce acting on the front axle. */
  frontAeroFraction?: number;
  assumptions: string[];
}

export type VehicleParameters = Pick<VehicleProfile,
  'massKg' | 'widthM' | 'wheelPowerKw' | 'maxDriveForceN' | 'maxBrakeDecelMps2' |
  'frictionCoefficient' | 'dragCoefficientAreaM2' | 'downforceCoefficientAreaM2' |
  'rollingResistanceCoefficient' | 'maxSpeedKph' | 'driveGripFraction' | 'drivetrain'
> & { wheelbaseM: number; steeringRatio: number; understeerDegPerG: number; cgHeightM: number; staticFrontWeightFraction: number; frontAeroFraction: number;
  tireLoadSensitivity:number; straightDragReduction:number; straightDownforceReduction:number };

export interface VehicleConfiguration {
  format: 'smartrace-vehicle';
  schemaVersion: 1;
  id: string;
  name: string;
  baseVehicleId: string;
  updatedAt: string;
  parameters: VehicleParameters;
}

export interface VehicleLineFit {
  method: 'bounded-vehicle-time-search';
  anchorWeightScale: number;
  distanceWeight: number;
  apexOffset: number;
  candidateCount: number;
  searchSpacingM: number;
  referenceLapTimeS: number;
  selectedLapTimeS: number;
}

export interface SteeringModel {
  method: 'kinematic-bicycle'|'steady-state-bicycle';
  understeerDegPerG?: number;
  wheelbaseM: number;
  steeringRatio: number;
  positiveDirection: 'left';
  /** True when either parameter was absent in an older/custom vehicle profile. */
  usesFallback: boolean;
}

export interface SteeringEstimate {
  /** Equivalent front road-wheel angle in degrees. Positive is left in selected travel. */
  roadWheelDeg: number;
  /** Estimated steering-wheel rotation in degrees, positive left, with no artificial clamp. */
  steeringWheelDeg: number;
}

export interface LineParameters {
  /** Fraction of corner span; positive moves the apex LATER in the selected direction. [-.35, .35] */
  apexShift: number;
  /** Fraction of usable outside half-width at corner entry. [0, 1] */
  entryWidth: number;
  /** Fractional shift of the entry and exit targets, measured in corner spans. */
  turnInShift: number;
  exitShift: number;
  /** Inside reach of the apex control. */
  apexWidth: number;
  /** Signed preference through the link to the next corner. Positive to driver's left. */
  straightBias: number;
  /** Fraction of usable outside half-width at corner exit. [0, 1] */
  exitWidth: number;
  /** Bias toward this corner's geometric inside. [-.4, .4] */
  lineBias: number;
  /** Fraction of available braking force used by the speed solver. [.55, 1] */
  brakeUtilization: number;
  /** Fraction of available propulsion force used by the speed solver. [.55, 1] */
  throttleUtilization: number;
  /** How far before the unmodified braking point to close the throttle. */
  liftDistanceM: number;
  /** Time scale for a full-travel throttle application on exit, in seconds. */
  throttleRiseS: number;
  /** Time scale for a full-travel brake release on entry, in seconds. */
  brakeReleaseS: number;
}

export interface LineSetup {
  direction: TravelDirection;
  /** Whole-lap guide. Signed lateral B-spline controls in 10 µm units, packed little-endian int24.
   * Corner/global controls adjust the guide. No speed, pedal or timing data are stored here. */
  spline?: {trackId:string; direction:TravelDirection; knots:string};
  global: LineParameters;
  /** Grip multiplier for controlled sensitivity experiments, default 1. [.75, 1.15] */
  gripScale?: number;
  /** Additive adjustments to the global values, keyed by stable physical corner IDs. */
  corners: Record<string, Partial<LineParameters>>;
}

export interface CircuitStudySession {
  schemaVersion: 1;
  trackId: string;
  vehicleId: string;
  /** Portable physical configuration; omitted retains the installed base profile. */
  vehicleConfiguration?: VehicleConfiguration;
  activeDirection: TravelDirection;
  /** Preserve independent edits when users toggle direction. */
  setupsByDirection: Record<TravelDirection, { base: LineSetup; candidate: LineSetup }>;
}

export interface SimulationOptions {
  /** Legacy mode reproduces pre-optimization benchmarks; the app uses actual trajectory curvature. */
  curvatureMode?: 'trajectory' | 'legacy-fitted';
  /** Shared solver/geometry spacing, default 1 m; source accuracy is unchanged. */
  spacingM?: number;
  marginM?: number;
  maxIterations?: number;
  toleranceMps?: number;
  includeElevation?: boolean;
  includeBanking?: boolean;
  /** Off by default: reliable crest compression requires surveyed vertical curvature. */
  includeVerticalCurvature?: boolean;
}

export interface OrientedCorner extends CornerDefinition {
  physicalId: string;
  directionIndex: number;
  startM: number;
  apexM: number;
  endM: number;
}

export interface GeometrySample {
  index: number;
  wingFraction?: number;
  /** Arc coordinate in the selected direction, using the canonical centerline's length. */
  trackSM: number;
  canonicalSM: number;
  progress: number;
  x: number;
  y: number;
  elevationM: number;
  widthLeftM: number;
  widthRightM: number;
  bankRad: number;
  crossfallRate1pm?: number;
  tangentX: number;
  tangentY: number;
  normalX: number;
  normalY: number;
}

export interface OrientedTrackGeometry {
  direction: TravelDirection;
  lengthM: number;
  samples: GeometrySample[];
  corners: OrientedCorner[];
}

/** Normalized tyre-force demand: a unit radius is this circle's current μFz capacity. */
export interface FrictionCircleDemand {
  /** Positive drives forward; negative brakes. */
  longitudinal: number;
  /** Positive turns left in the selected direction of travel. */
  lateral: number;
  /** Radius, retained above one when solver tolerance or a violation produces it. */
  utilization: number;
}

/** Exact segment tyre-force state used by the solver, distinct from net vehicle acceleration. */
export interface FrictionSnapshot {
  model: 'axle' | 'aggregate';
  total: FrictionCircleDemand;
  /** Present only when the profile enables quasi-static front/rear axle dynamics. */
  front?: FrictionCircleDemand;
  rear?: FrictionCircleDemand;
  limitingAxle: 'front' | 'rear' | 'total';
  /** Maximum axle utilization, or total utilization for a legacy aggregate profile. */
  utilization: number;
  /** Whole-car force divided by vehicle mass, in m/s², not net kinematic acceleration. */
  tireLongitudinalMps2: number;
  tireLateralMps2: number;
  availableGripMps2: number;
}

export interface LapSample {
  index: number;
  trackSM: number;
  canonicalSM: number;
  /** Track progress, so base/candidate compare at the same physical position. [0,1) */
  progress: number;
  /** Distance along THIS candidate line, which can differ from centerline distance. */
  sM: number;
  x: number;
  y: number;
  elevationM: number;
  lineOffsetM: number;
  curvature1pm: number;
  roadWheelDeg: number;
  steeringWheelDeg: number;
  gradeRad: number;
  bankRad: number;
  speedMps: number;
  speedKph: number;
  timeS: number;
  segmentLengthM: number;
  segmentTimeS: number;
  longitudinalAccelMps2: number;
  lateralAccelMps2: number;
  availableGripMps2: number;
  gripUsage: number;
  throttlePct: number;
  brakePct: number;
  physicalCornerId: string | null;
  /** Present in newly calculated results; omitted in historical v1 lap exports. */
  friction?: FrictionSnapshot;
}

export interface SectionResult {
  id: string;
  label: string;
  physicalCornerId: string;
  startProgress: number;
  endProgress: number;
  timeS: number;
  minimumSpeedKph: number;
  entrySpeedKph: number;
  exitSpeedKph: number;
}

export interface LapDiagnostics {
  converged: boolean;
  iterations: number;
  maximumConstraintViolationMps2: number;
  maximumGripUsage: number;
  minimumBoundaryClearanceM: number;
}

export interface LapResult {
  /** Optional for backward compatibility with archived results. */
  curvatureMethod?: 'trajectory' | 'legacy-fitted';
  modelVersion: string;
  trackId: string;
  vehicleId: string;
  direction: TravelDirection;
  setup: LineSetup;
  samples: LapSample[];
  corners: OrientedCorner[];
  sections: SectionResult[];
  lapTimeS: number;
  pathLengthM: number;
  meanSpeedKph: number;
  maxSpeedKph: number;
  diagnostics: LapDiagnostics;
  assumptions: string[];
  /** Present in model 1.1+ output. Optional only for reading older v1 result exports. */
  steeringModel?: SteeringModel;
  /** Bounded vehicle-aware initialization; manual setup is applied after this search. */
  vehicleLineFit?: VehicleLineFit;
}

/** Portable JSON result export. The nested result is the unmodified simulation result. */
export interface LapExport {
  format: 'smartrace-lap';
  schemaVersion: 1;
  result: LapResult;
}

export interface LapComparison {
  base: LapResult;
  candidate: LapResult;
  deltaTimeS: number;
  deltaPercent: number;
  sections: Array<{ id: string; label: string; baseTimeS: number; candidateTimeS: number; deltaTimeS: number }>;
}

export interface LapFrame extends LapSample {
  /** Wrapped playback time. */
  playbackTimeS: number;
  headingRad: number;
}
