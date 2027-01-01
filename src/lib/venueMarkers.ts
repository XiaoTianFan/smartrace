import type { DistanceBoardDefinition } from '../model';

/** All stations below are estimates along the forward centreline. The numbers
 * printed on the panels count down from a common origin. That origin can
 * differ from our editable turn boundary. See docs/reference/markers.md. */
export type Panel = {
  placement?: 'film' | 'study';
  upright?: boolean;
  tone?: 'blue' | 'dark';
};
export type MarkerDefinition = DistanceBoardDefinition & Panel;
type Side = 'left' | 'right' | 'both';
type Sequence = {
  originM: number;
  side: Side;
  panels: readonly number[];
  upright: boolean;
  blue100: boolean;
  dark?: boolean;
  study?: boolean;
};
const triple = [150, 100, 50];
const pair = [100, 50];
const posts = (originM: number, side: Side, panels = triple, blue100 = false): Sequence =>
  ({ originM, side, panels, upright: true, blue100 });
const low = (originM: number, side: Side, panels = triple, blue100 = false): Sequence =>
  ({ originM, side, panels, upright: false, blue100 });

const inverted = (originM: number, side: Side, panels = triple) => ({...low(originM,side,panels,true),dark:true});

// An empty sequence suppresses a generic countdown. An absent key retains
// the existing short-approach and kink checks for ordinary study markers.
const layouts: Record<string, Record<string, Sequence[]>> = {
  'albert-park-gp': {
    T3: [posts(1063,'left')], T5: [], T6: [posts(1847,'left')],
    T9: [posts(3265,'right')], T11: [posts(4103,'both')], T12: [posts(4370,'left',[50])],
  },
  'shanghai-gp': { T5: [], T6: [low(1585,'left',[150,100],true),low(1585,'both',[50])], T7: [] },
  'suzuka-gp': {
    T1: [low(634,'left')], T3: [], T8: [low(2271,'left')], T10: [], T12: [],
    T13: [low(3761,'both')], T15: [posts(4920,'both',triple,true)], T16: [low(5370,'both',triple,true)],
  },
  'bahrain-gp': { T1: [inverted(697,'left')], T5: [], T14: [inverted(4893,'left',[150]),inverted(4893,'both',pair)] },
  'jeddah-gp': { T1: [posts(469,'right',triple,true)], T4: [posts(989,'right',triple,true)], T14: [], T25: [], T26: [] },
  'miami-gp': {
    T1: [posts(360,'left')], T4: [posts(1120,'right',triple,true)], T9: [], T10: [],
    T11: [posts(3104,'right')], T17: [posts(4877,'right')],
  },
  'imola-gp': {
    T1: [], T5: [low(1535,'both',triple,true)], T8: [], T9: [low(2500,'both')], T11: [low(2947,'both',pair,true)],
    T14: [low(3555,'both',triple,true)], T16: [], T17: [low(4335,'right',triple,true)], T19: [],
  },
  'monaco-gp': { T2: [], T9: [] },
  'barcelona-gp': { T3: [], T4: [low(1670,'both',triple,true)], T9: [], T13: [], T14: [] },
  'montreal-gp': {
    T5: [], T8: [posts(1977,'left')], T10: [posts(2647,'left')], T12: [], T13: [posts(3871,'left')],
  },
  'hungaroring-gp': {
    T2: [low(1080,'left',[150]),low(1080,'right',pair)],
    T6: [low(2380,'both')], T13: [low(3750,'both',pair,true)],
  },
  'zandvoort-gp': {
    T9: [low(2250,'left',[50])],
    T10: [low(2475,'left',[150]),low(2475,'both',pair,true)],
  },
  'monza-gp': { T1: [low(910,'both')], T3: [], T4: [posts(2115,'right',[200,150,100,50])], T6: [low(2505,'left',pair)] },
  'madrid-gp': {
    T4: [], T5: [], T5a: [posts(1540,'right',[250,200,150,100,50])], T12: [], T18: [],
  },
  // Two pairs of boards at the castle and T15 are attached to the walls
  // in the Blender scene. Another free-standing set would overlap them.
  'baku-gp': { T8: [], T13: [], T14: [], T15: [], T17: [], T18: [], T20: [] },
  'singapore-gp': {
    T6: [], T7: [posts(1765,'right',triple,true)], T9: [posts(2173,'right',[50])],
    T10: [posts(2608,'right',triple,true)], T15: [], T16: [posts(4309,'left')],
  },
  'mexico-city-gp': {
    T1: [posts(1181,'left'),low(1181,'right',[50])],
    T4: [low(2018,'both')], T12: [posts(3626,'left')],
  },
  'interlagos-gp': {
    T1: [posts(283,'right')], T4: [low(1430,'right')], T6: [low(2005,'left',triple,true)],
    T14: [], T15: [],
  },
  'las-vegas-gp': {
    T5: [{...posts(1544,'right'),study:true}], T6: [], T10: [],
    T12: [{...posts(3214,'right'),study:true}], T17: [],
  },
  'lusail-gp': {
    T7: [low(2507,'both',triple,true)], T11: [], T12: [low(3740,'both',triple,true)], T14: [],
    T15: [low(4464,'right',[150]),low(4464,'both',pair,true)], T16: [low(4904,'both',triple,true)],
  },
};

export function forwardMarkers(trackId: string, lengthM: number, cornerId: string): MarkerDefinition[] | undefined {
  return layouts[trackId]?.[cornerId]?.flatMap(sequence => {
    const { originM, side, panels, upright, blue100, study } = sequence;
    const sides: Array<'left' | 'right'> = side === 'both' ? ['left', 'right'] : [side];
    return panels.flatMap(distanceM => sides.map((edge): MarkerDefinition => ({
      id: `forward-${cornerId}-${distanceM}-${edge}`, cornerId, side: edge, distanceM, direction: 'forward',
      canonicalU: ((originM - distanceM) / lengthM + 1) % 1, quality: 'estimated',
      placement: study ? 'study' : 'film', upright,
      tone: distanceM === 100 && blue100 ? 'blue' : sequence.dark ? 'dark' : undefined,
    })));
  });
}

// A single sequence leads into both parts of these chicanes. The
// reconstructed signs belong to the first ID in each pair. Depending
// on the car and lap, the braking minimum can be under either label.
// Keep the signs and the measured stop unique in the data and scene.
const sharedApproaches: Record<string, readonly [string, string][]> = {
  'suzuka-gp': [['T16','T17']],
  'jeddah-gp': [['T1','T2']],
  'imola-gp': [['T5','T6'],['T11','T12'],['T14','T15']],
  'montreal-gp': [['T13','T14']],
  'monza-gp': [['T1','T2']],
  'madrid-gp': [['T5a','T5']],
};

function signGroup(trackId: string, turn: string) {
  return sharedApproaches[trackId]?.find(pair => pair.includes(turn));
}

/** Use a neighbouring label only for a paired stop on a documented
 * shared approach. Never reassign a reference, split a stop or select
 * a different event to improve the comparison. */
export function brakingLabel(
  trackId: string, length: number, turn: string,
  events: Partial<Record<string, {onset:number}>> | undefined,
  matches: ReadonlyMap<string, {stop:{onset:number}}>,
) {
  if (!events || events[turn]) return turn;
  const other = signGroup(trackId, turn)?.find(id => id !== turn);
  if (!other) return turn;
  const observed = events[other], paired = matches.get(other);
  return observed && paired && approachAtBoard(trackId, length, other, observed.onset, paired.stop.onset)
    ? other : turn;
}

export interface Approach {
  side: Side;
  distanceM: number;
  stationM: number;
  tone: Panel['tone'];
  candidateM: number;
  referenceM: number;
  begin: number;
}

/** Display offsets relative to this scene's sign. The same wrap as the lap
 * replay keeps a braking point either side of the timing line meaningful.
 * Do not use a nominal board number to derive the braking point. */
export function approachAtBoard(trackId: string, length: number, turn: string, reference: number, candidate: number): Approach | undefined {
  const owner = signGroup(trackId, turn)?.[0] ?? turn;
  const panels = forwardMarkers(trackId, length, owner)?.filter(b => b.placement === 'film');
  if (!panels?.length) return;
  const offset = (m: number) => (m + 1.5 * length) % length - length / 2;
  // Prefer a 100 m board. Take another panel only when both brake
  // applications can be read against it within the same approach.
  const choices = panels.map(p => {
    const stationM = p.canonicalU! * length;
    return { p, stationM, candidateM: offset(candidate - stationM), referenceM: offset(reference - stationM) };
  }).filter(item => Math.max(Math.abs(item.candidateM), Math.abs(item.referenceM)) <= 105)
    .sort((a, b) => Math.abs(a.p.distanceM - 100) - Math.abs(b.p.distanceM - 100) ||
      Math.abs(a.referenceM) - Math.abs(b.referenceM));
  if (!choices.length) return;
  const { p, stationM, candidateM, referenceM } = choices[0];
  const paired = panels.some(other => other.distanceM === p.distanceM && other.side !== p.side);
  const first = Math.min(candidateM, referenceM, ...panels.map(b => offset(b.canonicalU! * length - stationM)));
  return {
    side: paired ? 'both' : p.side!, distanceM: p.distanceM, stationM, tone: p.tone,
    candidateM, referenceM, begin: ((stationM + first - 120) / length + 1) % 1,
  };
}
