import type { GeometrySample } from './schema';

type RoadSection = Pick<GeometrySample,'elevationM'|'bankRad'|'crossfallRate1pm'>;

/** Lateral distance is positive to the driver's left. The linear term
 * reverses with direction. Height and the quadratic coefficient do not.
 * This surface model applies inside the authored track limits. */
export function surfaceHeight(section: RoadSection, offsetM: number) {
  const planar = section.elevationM - offsetM * Math.tan(section.bankRad);
  return section.crossfallRate1pm ? planar + .5 * section.crossfallRate1pm * offsetM ** 2 : planar;
}

/** Tyres at different offsets see different local cross slopes on a curved section. */
export function localBank(bankRad: number, offsetM: number, rate?: number) {
  return rate ? Math.atan(Math.tan(bankRad) - rate * offsetM) : bankRad;
}
