import test from 'node:test';
import assert from 'node:assert/strict';
import importedData from '../src/data/tracks-grandprix.json';
import worldData from '../src/data/tracks-season26.json';
import originalData from '../src/data/tracks.json';
import { tracks } from '../src/data';
import { validateElevationProfile } from '../src/model/elevation';
import type { TrackDefinition } from '../src/model/schema';

const imported = importedData as TrackDefinition[];
const original = originalData as TrackDefinition[];
// Published layout lengths and map numbering are deliberate catalog contracts.
// Brands has nine official event-map turns plus two geometric study anchors.
// The latter are not an attribution of the operator's separate 11-bend count.
const expected: Record<string, { lengthM: number; turns: number; direction: TrackDefinition['canonicalDirection'] }> = {
  'brands-hatch-gp': { lengthM: 3916, turns: 11, direction: 'clockwise' },
  'cota-gp': { lengthM: 5513, turns: 20, direction: 'counterclockwise' },
  'hockenheim-gp': { lengthM: 4574, turns: 17, direction: 'clockwise' },
  'indy-f1-2000': { lengthM: 4192, turns: 13, direction: 'clockwise' },
  'istanbul-gp': { lengthM: 5338, turns: 14, direction: 'counterclockwise' },
  'jarama-gp': { lengthM: 3850, turns: 13, direction: 'clockwise' },
  'mont-tremblant-gp': { lengthM: 4260, turns: 15, direction: 'clockwise' },
  'portimao-gp': { lengthM: 4653, turns: 15, direction: 'clockwise' },
  'red-bull-ring-gp': { lengthM: 4326, turns: 10, direction: 'clockwise' },
  'sepang-gp': { lengthM: 5543, turns: 15, direction: 'clockwise' },
  'silverstone-gp': { lengthM: 5891, turns: 18, direction: 'clockwise' },
  'spa-francorchamps-gp': { lengthM: 7004, turns: 19, direction: 'clockwise' },
  'yas-marina-gp': { lengthM: 5281, turns: 16, direction: 'counterclockwise' },
  'yas-marina-gp-2009': { lengthM: 5554, turns: 21, direction: 'counterclockwise' },
};
const wrap = (u: number) => ((u % 1) + 1) % 1;
const range = (values: number[]) => Math.max(...values) - Math.min(...values);

test('the imported catalog covers all 13 venues and keeps 14 exact GP layouts distinct from the original studies', () => {
  assert.deepEqual(imported.map(t => t.id).sort(), Object.keys(expected).sort());
  assert.equal(new Set(imported.map(t => t.id.replace(/-2009$/, ''))).size, 13);
  assert.equal(new Set(tracks.map(t => t.id)).size, tracks.length, 'Registry IDs must be unique across old and new layouts.');
  assert.equal(tracks.length, original.length + imported.length + worldData.length);
  for (const track of imported) {
    const reference = expected[track.id];
    assert.equal(track.lengthM, reference.lengthM, `${track.id}: published layout length`);
    assert.equal(track.corners.length, reference.turns, `${track.id}: numbered turns and explicitly modeled study anchors`);
    assert.equal(track.canonicalDirection, reference.direction, `${track.id}: normal racing direction`);
    assert.ok(tracks.some(t => t.id === track.id), `${track.id}: missing from selectable registry`);
    assert.ok(!original.some(t => t.id === track.id), `${track.id}: must not replace an existing study`);
  }
  const indy = imported.find(t => t.id === 'indy-f1-2000')!;
  assert.ok(original.every(t => t.id !== indy.id && t.lengthM !== indy.lengthM), 'The 4.192 km F1 course must remain distinct from the three later Indianapolis layouts.');
});

test('numbered corner anchors are unique, in lap order, inside valid circular intervals and attributable', () => {
  for (const track of imported) {
    const sourceIds = new Set(track.sources.map(s => s.id));
    const ids = track.corners.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length, `${track.id}: duplicate corner ID`);
    const expectedIds = track.id === 'brands-hatch-gp'
      ? ['B0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'B6', 'T7', 'T8', 'T9']
      : Array.from({ length: expected[track.id].turns }, (_, i) => `T${i + 1}`);
    assert.deepEqual(ids, expectedIds, `${track.id}: numbered turns and additional B anchors must follow canonical lap order`);
    for (let i = 0; i < track.corners.length; i++) {
      const corner = track.corners[i], key = `${track.id}/${corner.id}`;
      for (const u of [corner.startU, corner.apexU, corner.endU]) assert.ok(Number.isFinite(u) && u >= 0 && u < 1, `${key}: invalid normalized station`);
      if (i) assert.ok(corner.apexU > track.corners[i - 1].apexU, `${key}: anchors are out of canonical order`);
      const span = wrap(corner.endU - corner.startU), toApex = wrap(corner.apexU - corner.startU);
      assert.ok(span > 0 && span < .5, `${key}: invalid corner interval`);
      assert.ok(toApex > 0 && toApex < span, `${key}: apex must be inside its interval, including wrapped intervals`);
      assert.ok(corner.sourceIds?.length, `${key}: missing map provenance`);
      for (const id of corner.sourceIds!) assert.ok(sourceIds.has(id), `${key}: unresolved source ${id}`);
    }
  }
});

test('closed geographic traces retain their direction, nominal length and uniform physical station spacing', () => {
  for (const track of imported) {
    const points = track.centerline, n = points.length, targetSpacing = track.lengthM / n;
    assert.ok(n > track.lengthM / 10, `${track.id}: centerline sampling is too sparse`);
    assert.equal(points[0].u, 0, `${track.id}: the first point must be the control-line origin`);
    assert.ok(points[n - 1].u < 1, `${track.id}: duplicate closing station`);
    assert.ok(Math.hypot(points[n - 1].x - points[0].x, points[n - 1].y - points[0].y) > 1, `${track.id}: duplicate endpoint`);
    let distance = 0, twiceArea = 0;
    for (let i = 0; i < n; i++) {
      const a = points[i], b = points[(i + 1) % n];
      assert.ok([a.u, a.x, a.y, a.elevationM, a.widthLeftM, a.widthRightM, a.bankDeg].every(Number.isFinite), `${track.id}: non-finite geometry`);
      assert.ok(a.widthLeftM > 0 && a.widthRightM > 0, `${track.id}: nonpositive road width`);
      assert.ok(Math.abs(wrap(b.u - a.u) - 1 / n) < 2e-9, `${track.id}: nonuniform canonical stations`);
      const chord = Math.hypot(b.x - a.x, b.y - a.y);
      // A 5 m chord is slightly shorter than its curved road segment, especially at hairpins.
      assert.ok(chord > targetSpacing * .95 && chord < targetSpacing * 1.01, `${track.id}: discontinuous or uneven physical sample spacing (${chord.toFixed(3)} m)`);
      distance += chord;
      twiceArea += a.x * b.y - b.x * a.y;
    }
    assert.ok(Math.abs(distance - track.lengthM) / track.lengthM < .0005, `${track.id}: closed plan-view distance disagrees with the published nominal length`);
    assert.ok(Math.abs(twiceArea) > 1, `${track.id}: degenerate track outline`);
    assert.equal(twiceArea > 0, track.canonicalDirection === 'counterclockwise', `${track.id}: geometry orientation reverses the declared direction`);
  }
});

test('geographic imports have finite invertible registrations with resolvable layout sources', () => {
  for (const track of imported.filter(t => t.id !== 'indy-f1-2000')) {
    const registration = track.georeference;
    assert.ok(registration, `${track.id}: missing geographic registration`);
    assert.match(registration.horizontalCrs, /^EPSG:\d+$/, `${track.id}: missing projected CRS`);
    assert.equal(registration.localToProjected.length, 6);
    assert.ok(registration.localToProjected.every(Number.isFinite), `${track.id}: invalid geographic transform`);
    const [a, b, c, d, tx, ty] = registration.localToProjected;
    assert.ok(Math.abs(a * d - b * c) > 1e-9, `${track.id}: singular geographic transform`);
    assert.equal(registration.registration, 'estimated', `${track.id}: geographic trace must not be presented as a survey`);
    assert.ok(registration.sourceIds.length > 0, `${track.id}: missing registration provenance`);
    for (const id of registration.sourceIds) assert.ok(track.sources.some(s => s.id === id && s.supports.includes('layout')), `${track.id}: unresolved layout source ${id}`);
    for (const point of track.centerline) {
      assert.ok(Number.isFinite(a * point.x + c * point.y + tx) && Number.isFinite(b * point.x + d * point.y + ty), `${track.id}: transformed coordinate is not finite`);
    }
  }
});

test('estimated height profiles are registered to the exact layout and retain their datum, excursion and source evidence', () => {
  for (const track of imported.filter(t => t.id !== 'indy-f1-2000')) {
    const profile = track.elevationProfile;
    assert.ok(profile, `${track.id}: expected registered elevation profile`);
    assert.equal(track.quality.elevation, 'estimated');
    assert.equal(profile.metadata.quality, 'estimated', `${track.id}: illustrated/DSM heights are not surveyed road data`);
    assert.equal(profile.trackId, track.id);
    assert.equal(profile.canonicalLengthM, track.lengthM);
    assert.doesNotThrow(() => validateElevationProfile(profile, track), `${track.id}: profile cannot pass the public importer contract`);
    assert.ok(range(profile.samples.map(s => s.elevationM)) > 1, `${track.id}: profile has lost its documented elevation changes`);
    assert.ok(range(track.centerline.map(s => s.elevationM)) > 1, `${track.id}: heights were not applied to the modeled road`);
    assert.ok(profile.metadata.registration.verified, `${track.id}: importer station registration must be explicitly attested`);
    assert.ok(profile.metadata.registration.notes.trim().length > 20, `${track.id}: missing registration limitations`);
    assert.ok(profile.metadata.resolutionM && profile.metadata.resolutionM > 0, `${track.id}: source resolution must be stated`);
    assert.ok(profile.sources.some(s => s.supports.includes('elevation')), `${track.id}: no height source`);
    for (const source of profile.sources) {
      assert.ok(source.id && source.title && /^https?:\/\//.test(source.url), `${track.id}: incomplete source provenance`);
      assert.match(source.accessed, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(track.sources.some(s => s.id === source.id), `${track.id}: profile source missing from the track source list`);
    }
    if (profile.metadata.datum.type === 'orthometric') {
      assert.match(profile.metadata.datum.name, /EGM2008/);
      assert.equal(profile.metadata.registration.method, 'georeferenced-centerline');
      assert.ok(profile.sources.some(s => /Copernicus/i.test(s.title)), `${track.id}: orthometric DEM datum lacks its DEM source`);
    } else {
      assert.equal(profile.metadata.datum.type, 'local', `${track.id}: a diagram must not claim an ellipsoidal height datum`);
      assert.match(profile.metadata.datum.name, /relative/i);
    }
  }
});

test('current Yas Marina discloses its reconstructed heights and preserves the separate GRID-era route', () => {
  const current = imported.find(t => t.id === 'yas-marina-gp')!;
  const historic = imported.find(t => t.id === 'yas-marina-gp-2009')!;
  const notes = `${current.modelNotes.join(' ')} ${current.elevationProfile!.metadata.registration.notes}`;
  assert.match(notes, /reconstruct/i);
  assert.match(notes, /2021/);
  assert.match(notes, /2016/);
  assert.match(notes, /interpolat/i);
  assert.match(notes, /not a measured/i);
  assert.equal(current.elevationProfile!.metadata.datum.type, 'local');
  assert.notDeepEqual(current.centerline, historic.centerline, 'The 16-turn revision must not reuse the historical 21-turn geometry.');
  assert.match(historic.modelNotes.join(' '), /2009.*2020/);
});

test('historical Indianapolis F1 distinguishes the banked oval from unknown centreline heights', () => {
  const track = imported.find(t => t.id === 'indy-f1-2000')!;
  assert.equal(track.elevationProfile, undefined);
  assert.equal(track.georeference, undefined, 'The local SVG trace has no measured geographic registration.');
  assert.equal(track.quality.elevation, 'flat-assumption');
  assert.equal(track.quality.banking, 'estimated');
  assert.ok(track.centerline.every(point => point.elevationM === 0));
  assert.equal(Math.min(...track.centerline.map(p=>p.bankDeg)),-9.2);
  assert.equal(Math.max(...track.centerline.map(p=>p.bankDeg)),0);
  assert.match(track.modelNotes.join(' '), /no verified elevation|no reliably registered road.height/i);
  assert.match(track.modelNotes.join(' '), /banked turn/);
});
