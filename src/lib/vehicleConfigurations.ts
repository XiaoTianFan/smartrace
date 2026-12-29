import { readPreference, readFormat } from './interchange';
import {
  configurationFromVehicle, validateVehicleConfiguration, vehicleProfiles,
  type VehicleConfiguration, type VehicleProfile,
} from '../model';

const CONFIGURATIONS_KEY = 'smartrace.vehicle-configurations.v1';
const PREFERENCES_KEY = 'smartrace.vehicle-preferences.v1';
const MAX_IMPORT_BYTES = 250_000;
const MAX_SAVED = 100;

function parseStorage(key: string): unknown {
  try { return JSON.parse(readPreference(key) || 'null'); } catch { return null; }
}

function writeStorage(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') throw new Error('Browser storage is unavailable. Export the configuration to keep a copy.');
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { throw new Error('Browser storage could not save this configuration. Export JSON to keep a copy.'); }
}

export function loadVehicleConfigurations(profiles: VehicleProfile[] = vehicleProfiles): VehicleConfiguration[] {
  const raw = parseStorage(CONFIGURATIONS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_SAVED).flatMap(value => {
    try { return [validateVehicleConfiguration(value, profiles)]; } catch { return []; }
  });
}

export function saveVehicleConfiguration(input: VehicleConfiguration, profiles: VehicleProfile[] = vehicleProfiles): VehicleConfiguration {
  const configuration = validateVehicleConfiguration({ ...input, updatedAt: new Date().toISOString() }, profiles);
  const others = loadVehicleConfigurations(profiles).filter(item => item.id !== configuration.id);
  writeStorage(CONFIGURATIONS_KEY, [configuration, ...others].slice(0, MAX_SAVED));
  return configuration;
}

export function deleteVehicleConfiguration(id: string, profiles: VehicleProfile[] = vehicleProfiles): void {
  writeStorage(CONFIGURATIONS_KEY, loadVehicleConfigurations(profiles).filter(item => item.id !== id));
}

/** The last applied configuration per base class is separate from named saved copies. */
export function loadPreferredVehicleConfiguration(baseVehicleId: string, profiles: VehicleProfile[] = vehicleProfiles): VehicleConfiguration | undefined {
  const raw = parseStorage(PREFERENCES_KEY);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.hasOwn(raw, baseVehicleId)) return undefined;
  try {
    const configuration = validateVehicleConfiguration((raw as Record<string, unknown>)[baseVehicleId], profiles);
    return configuration.baseVehicleId === baseVehicleId ? configuration : undefined;
  } catch { return undefined; }
}

export function rememberVehicleConfiguration(baseVehicleId: string, input: VehicleConfiguration | null, profiles: VehicleProfile[] = vehicleProfiles): void {
  if (!profiles.some(profile => profile.id === baseVehicleId)) throw new Error('This vehicle profile is not installed.');
  const configurations: Record<string, VehicleConfiguration> = Object.create(null);
  for (const profile of profiles) {
    const previous = loadPreferredVehicleConfiguration(profile.id, profiles);
    if (previous) configurations[profile.id] = previous;
  }
  if (input) {
    const configuration = validateVehicleConfiguration(input, profiles);
    if (configuration.baseVehicleId !== baseVehicleId) throw new Error('Configuration does not match the selected vehicle.');
    configurations[baseVehicleId] = configuration;
  } else delete configurations[baseVehicleId];
  writeStorage(PREFERENCES_KEY, configurations);
}

export function exportVehicleConfiguration(configuration: VehicleConfiguration): string {
  return JSON.stringify(validateVehicleConfiguration(configuration), null, 2);
}

/** Both the vehicle modal and existing study import support the same portable snapshot. */
export function importVehicleConfiguration(raw: string, profiles: VehicleProfile[] = vehicleProfiles): VehicleConfiguration {
  if (raw.length > MAX_IMPORT_BYTES) throw new Error('Configuration file is too large. Maximum size is 250 kB.');
  let input: unknown;
  try { input = JSON.parse(raw); } catch { throw new Error('This file is not valid JSON.'); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a SmartRace vehicle or study file.');
  const source = input as Record<string, unknown>;
  if (readFormat(source.format) === 'smartrace-vehicle') return validateVehicleConfiguration(source, profiles);
  if ((readFormat(source.format) === 'smartrace-study' || source.format === undefined) && source.session && typeof source.session === 'object' && !Array.isArray(source.session)) {
    const session = source.session as Record<string, unknown>;
    if (session.schemaVersion !== 1) throw new Error('Unsupported study schema. Expected version 1.');
    if (session.vehicleConfiguration !== undefined) {
      const configuration = validateVehicleConfiguration(session.vehicleConfiguration, profiles);
      if (configuration.baseVehicleId !== session.vehicleId) throw new Error('Study vehicle ID and its configuration do not match.');
      return configuration;
    }
    const base = profiles.find(profile => profile.id === session.vehicleId);
    if (!base) throw new Error('This study vehicle profile is not installed.');
    return configurationFromVehicle(base, `${base.name} default`);
  }
  throw new Error('Expected a SmartRace vehicle configuration or study file.');
}
