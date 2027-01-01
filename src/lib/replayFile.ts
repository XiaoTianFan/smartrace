import {inConditions} from '../model/conditions';
import type { LapResult, LapSample, TrackDefinition, VehicleProfile } from '../model/schema';
import type { OptimizationCatalogRecord } from '../model/optimizationCatalog';
import { MODEL_VERSION, estimateSteering, pedalState, solvedSample, prepareCurve } from '../model/engine';
import {registerLine,type LineSample} from '../model/lineSeries';
import { roadLoads, vehicleForceState } from '../model/vehicleDynamics';
import {wingOpening} from '../model/straightMode';
import type { RacingApex } from './racingApex';
import { rawMagic, legacyMagic, packedMagic, restoreColumns } from './replayCodec';

/** Lossless little-endian columns. The solver's curvature envelope used for
 * the force calculation is distinct from the curvature seen at the wheel. */
export const replayColumns = [
  'x', 'y', 'elevationM', 'lineOffsetM', 'curvature1pm', 'gradeRad', 'bankRad',
  'speedMps', 'segmentLengthM'
] as const;
export const replayVersion = 1;
export const replayStride = (replayColumns.length + 1) * 8 + 1;
export interface ReplayHeader {
  version: number;
  lap: Omit<LapResult, 'samples'>;
  apexes: RacingApex[];
  trackFingerprint: string;
  vehicleFingerprint: string;
  ids: (string | null)[];
  count: number;
  curvePasses?: [number,number,number];
}
export function replayPath(record: OptimizationCatalogRecord) {
  return '/drive/laps/' + record.id.replaceAll('/', '.') + '.slp';
}

export type ReplayIdentity = Pick<OptimizationCatalogRecord, 'trackFingerprint'|'vehicleFingerprint'|'direction'|'setup'>;
export function unpackReplay(buffer: ArrayBuffer, track: TrackDefinition, vehicle: VehicleProfile, record: ReplayIdentity) {
  const first = new DataView(buffer);
  const magic = first.getUint32(0);
  if ((magic !== rawMagic && magic !== packedMagic && magic !== legacyMagic) || new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1)
    throw new Error('Unsupported replay format');
  const size = first.getUint32(4, true);
  const start = 8 + Math.ceil(size / 8) * 8;
  const header: ReplayHeader = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size)));
  const { count: n, lap, apexes, ids } = header;
  if (header.version !== replayVersion || lap.modelVersion !== MODEL_VERSION || lap.curvatureMethod !== 'trajectory' ||
      header.trackFingerprint !== record.trackFingerprint || header.vehicleFingerprint !== record.vehicleFingerprint ||
      lap.trackId !== track.id || lap.vehicleId !== vehicle.id || lap.direction !== record.direction ||
      !lap.steeringModel || !lap.diagnostics.converged || n !== Math.ceil(track.lengthM) ||
      start + replayStride * n !== buffer.byteLength || apexes.length !== lap.corners.length ||
      JSON.stringify(lap.setup) !== JSON.stringify(record.setup))
    throw new Error('Replay does not match this study');
  const count = (replayColumns.length + 1) * n;
  const d = magic !== rawMagic
    ? restoreColumns(new Uint8Array(buffer, start, count * 8), magic)
    : new Float64Array(buffer, start, count);
  const corner = new Uint8Array(buffer, start + d.byteLength, n);
  // Keep exact diagnostic frames near the moving cursor without retaining
  // the entire friction model after a lap. Export requests a real array.
  let samples:LapSample[]|undefined,trace:LineSample[]|undefined;
  const nearby=new Array<LapSample>(256);
  const steering=lap.steeringModel;
  const times=new Float64Array(n),distances=new Float64Array(n);
  vehicle=inConditions(vehicle,track.conditions);
  const mu = vehicle.frictionCoefficient * Math.max(.75, Math.min(1.15, lap.setup.gripScale ?? 1));
  const wrap = (x: number) => ((x % 1) + 1) % 1;
  let time = 0, distance = 0;
  for(let i=0;i<n;i++){
    times[i]=time;
    distances[i]=distance;
    const ds=d[8*n+i];
    time+=2*ds/Math.max(.2,d[7*n+i]+d[7*n+((i+1)%n)]);
    distance+=ds;
  }
  if (time !== lap.lapTimeS || distance !== lap.pathLengthM) throw new Error('Replay timeline mismatch');
  const read=(i:number)=>{
    if(samples)return samples[i];
    const slot=i&255;
    if(nearby[slot]?.index===i)return nearby[slot];
    const j = (i + 1) % n, progress = i / n;
    const canonical = wrap(lap.direction === 'reverse' ? wrap(1 - progress) : progress);
    const speed = d[7 * n + i], nextSpeed = d[7 * n + j], bank = d[6 * n + i], grade = d[5 * n + i];
    const v2 = (speed * speed + nextSpeed * nextSpeed) / 2;
    // Acceleration limits were solved and validated at publication. Recompute
    // only tyre loads, resistance and gravity needed for exact telemetry.
    const force = vehicleForceState(v2, {curvature: d[9 * n + i], grade, bank: (bank + d[6 * n + j]) / 2,
      verticalCurvature: 0, throttleUtil: 1, brakeUtil: 1,wingFraction:wingOpening(track.id,lap.direction,progress*track.lengthM,track.lengthM)}, vehicle, mu, false, 'lateral');
    const p = solvedSample({
      index: i, progress, trackSM: progress * track.lengthM, canonicalSM: canonical * track.lengthM,
      x: d[i], y: d[n + i], elevationM: d[2 * n + i], offset: d[3 * n + i], curvature: d[4 * n + i],
      grade, bankRad: bank, ds: d[8 * n + i], cornerId: ids[corner[i]]
    }, vehicle, mu, steering, force, speed, nextSpeed, times[i], distances[i]);
    return nearby[slot]=p;
  }
  const result={...lap,get samples(){
    if(!samples){
      const all=new Array<LapSample>(n);
      for(let i=0;i<n;i++)all[i]=read(i);
      samples=all;
      nearby.length=0;
      trace=undefined;
    }
    return samples;
  }};
  prepareCurve(result,header.curvePasses,{times,read,lengthM:(1/n*track.lengthM)*n,
    columns:{x:d.subarray(0,n),y:d.subarray(n,2*n),z:d.subarray(2*n,3*n)}});
  registerLine(result,()=>{
    if(samples)return samples;
    if(trace)return trace;
    const line=new Array<LineSample>(n);
    for(let i=0;i<n;i++){
      const j=(i+1)%n,speed=d[7*n+i],nextSpeed=d[7*n+j],grade=d[5*n+i],bank=d[6*n+i];
      const curvature=d[4*n+i],ds=d[8*n+i],progress=i/n;
      const v2=(speed*speed+nextSpeed*nextSpeed)/2;
      const force=roadLoads(v2,grade,(bank+d[6*n+j])/2,d[9*n+i],0,vehicle,wingOpening(track.id,lap.direction,progress*track.lengthM,track.lengthM));
      const {accel,throttlePct,brakePct}=pedalState(speed,nextSpeed,ds,vehicle,force);
      const canonical=wrap(lap.direction==='reverse'?wrap(1-progress):progress);
      line[i]={x:d[i],y:d[n+i],elevationM:d[2*n+i],lineOffsetM:d[3*n+i],
        progress,timeS:times[i],canonicalSM:canonical*track.lengthM,bankRad:bank,
        steeringWheelDeg:estimateSteering(curvature,steering,speed,grade,bank).steeringWheelDeg,
        speedMps:speed,speedKph:speed*3.6,throttlePct,brakePct,
        longitudinalAccelMps2:accel,lateralAccelMps2:speed*speed*Math.cos(grade)**2*curvature};
    }
    return trace=line;
  });
  return { lap: result, apexes };
}
