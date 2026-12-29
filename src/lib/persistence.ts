import { readPreference, readFormat } from './interchange';
import type { CircuitStudySession, LineParameters, LineSetup, TrackDefinition, VehicleProfile } from '../model/schema';
import { validateVehicleConfiguration } from '../model';

export interface StudyPreset {
  id: string;
  name: string;
  updatedAt: string;
  session: CircuitStudySession;
}

const PRESETS_KEY = 'smartrace.presets.v1';
const SESSION_KEY = 'smartrace.session.v1';
const MAX_IMPORT_BYTES = 250_000;
const LIMITS: Record<keyof LineParameters, [number, number]> = {
  apexShift: [-0.35, 0.35], entryWidth: [0, 1], exitWidth: [0, 1], lineBias: [-0.4, 0.4],
  brakeUtilization: [0.55, 1], throttleUtilization: [0.55, 1],
};

function record(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

function textValue(value: unknown, label: string, max = 160): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${label} is invalid.`);
  return value.trim();
}

function finite(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${label} must be between ${min} and ${max}.`);
  }
  return value;
}

function validateSetup(value: unknown, direction: 'forward' | 'reverse', track?: TrackDefinition): LineSetup {
  const source = record(value, `${direction} setup`);
  if (source.direction !== direction) throw new Error('Setup direction does not match its direction slot.');
  const global = record(source.global, 'Global parameters');
  const params = {} as LineParameters;
  for (const key of Object.keys(LIMITS) as (keyof LineParameters)[]) {
    const [min, max] = LIMITS[key];
    params[key] = finite(global[key], key, min, max);
  }
  const inputCorners = record(source.corners ?? {}, 'Corner adjustments');
  if (Object.keys(inputCorners).length > 300) throw new Error('Too many corner adjustments.');
  const corners: Record<string, Partial<LineParameters>> = Object.create(null);
  for (const [id, adjustments] of Object.entries(inputCorners)) {
    if (!/^[a-zA-Z0-9_.:-]{1,80}$/.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id)) throw new Error('Invalid corner identifier.');
    if (track && !track.corners.some(c => c.id === id)) throw new Error(`Corner ${id} is not part of the selected track.`);
    const sourceAdjustment = record(adjustments, `${id} adjustments`);
    const result: Partial<LineParameters> = {};
    for (const key of Object.keys(LIMITS) as (keyof LineParameters)[]) {
      if (sourceAdjustment[key] !== undefined) {
        const span = LIMITS[key][1] - LIMITS[key][0];
        result[key] = finite(sourceAdjustment[key], `${id}.${key}`, -span, span);
      }
    }
    corners[id] = result;
  }
  return {
    direction, global: params, corners,
    gripScale: source.gripScale === undefined ? 1 : finite(source.gripScale, 'Grip', 0.75, 1.15),
  };
}

export function validateSession(value: unknown, tracks?: TrackDefinition[], vehicles?: VehicleProfile[]): CircuitStudySession {
  const source = record(value, 'Study session');
  if (source.schemaVersion !== 1) throw new Error('Unsupported study schema. Expected version 1.');
  const trackId = textValue(source.trackId, 'Track ID');
  const vehicleId = textValue(source.vehicleId, 'Vehicle ID');
  const track = tracks?.find(t => t.id === trackId);
  if (tracks && !track) throw new Error('This track is not installed. Import a setup for an available track.');
  if (vehicles && !vehicles.some(v => v.id === vehicleId)) throw new Error('This vehicle profile is not installed.');
  const vehicleConfiguration = source.vehicleConfiguration === undefined ? undefined : validateVehicleConfiguration(source.vehicleConfiguration, vehicles);
  if (vehicleConfiguration && vehicleConfiguration.baseVehicleId !== vehicleId) throw new Error('Study vehicle ID and its configuration do not match.');
  if (source.activeDirection !== 'forward' && source.activeDirection !== 'reverse') throw new Error('Invalid active direction.');
  const setups = record(source.setupsByDirection, 'Direction setups');
  const output = {} as CircuitStudySession['setupsByDirection'];
  for (const direction of ['forward', 'reverse'] as const) {
    const pair = record(setups[direction], `${direction} comparison`);
    output[direction] = {
      base: validateSetup(pair.base, direction, track),
      candidate: validateSetup(pair.candidate, direction, track),
    };
  }
  return { schemaVersion: 1, trackId, vehicleId, activeDirection: source.activeDirection, setupsByDirection: output,
    ...(vehicleConfiguration ? { vehicleConfiguration } : {}) };
}

function readStorage(key: string): string | null {
  try { return typeof localStorage !== 'undefined' ? readPreference(key) : null; } catch { return null; }
}
function writeStorage(key: string, value: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(key, value);
}

export function loadSession(tracks?: TrackDefinition[], vehicles?: VehicleProfile[]): CircuitStudySession | null {
  try {
    const raw = readStorage(SESSION_KEY);
    return raw ? validateSession(JSON.parse(raw), tracks, vehicles) : null;
  } catch { return null; }
}

export function saveSession(session: CircuitStudySession): void {
  writeStorage(SESSION_KEY, JSON.stringify(validateSession(session)));
}

export function loadPresets(): StudyPreset[] {
  try {
    const data: unknown = JSON.parse(readStorage(PRESETS_KEY) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.slice(0, 100).flatMap(item => {
      try { return [validatePreset(item)]; } catch { return []; }
    });
  } catch { return []; }
}

function validatePreset(value: unknown, tracks?: TrackDefinition[], vehicles?: VehicleProfile[]): StudyPreset {
  const source = record(value, 'Preset');
  const id = typeof source.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(source.id) ? source.id : makeId();
  return {
    id, name: textValue(source.name, 'Preset name', 80),
    updatedAt: typeof source.updatedAt === 'string' && Number.isFinite(Date.parse(source.updatedAt)) ? source.updatedAt : new Date().toISOString(),
    session: validateSession(source.session, tracks, vehicles),
  };
}

function makeId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `setup-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function savePreset(name: string, session: CircuitStudySession, id?: string): StudyPreset {
  const preset = validatePreset({ id: id ?? makeId(), name, updatedAt: new Date().toISOString(), session });
  const others = loadPresets().filter(p => p.id !== preset.id);
  writeStorage(PRESETS_KEY, JSON.stringify([preset, ...others].slice(0, 100)));
  return preset;
}

export function deletePreset(id: string): void {
  writeStorage(PRESETS_KEY, JSON.stringify(loadPresets().filter(p => p.id !== id)));
}

export function exportPreset(preset: StudyPreset): string {
  return JSON.stringify({ format: 'smartrace-study', ...validatePreset(preset) }, null, 2);
}

export function importPreset(raw: string, tracks?: TrackDefinition[], vehicles?: VehicleProfile[]): StudyPreset {
  if (raw.length > MAX_IMPORT_BYTES) throw new Error('Setup file is too large. Maximum size is 250 kB.');
  let source: unknown;
  try { source = JSON.parse(raw); } catch { throw new Error('This file is not valid JSON.'); }
  const object = record(source, 'Preset');
  if (object.format !== undefined && readFormat(object.format) !== 'smartrace-study') throw new Error('This is not a SmartRace study file.');
  return validatePreset(object, tracks, vehicles);
}

export function sessionToHash(session: CircuitStudySession): string {
  const raw = JSON.stringify(validateSession(session));
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  bytes.forEach(b => { binary += String.fromCharCode(b); });
  return `#study=${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

export function sessionFromHash(hash: string, tracks?: TrackDefinition[], vehicles?: VehicleProfile[]): CircuitStudySession | null {
  if (!hash.startsWith('#study=') || hash.length > MAX_IMPORT_BYTES * 2) return null;
  try {
    const binary = atob(hash.slice(7).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return validateSession(JSON.parse(new TextDecoder().decode(bytes)), tracks, vehicles);
  } catch { return null; }
}
