#!/usr/bin/env python3
"""Rebuild the researched GP catalog from pinned, attributed source manifests.

Requires numpy, scipy and pyproj. No network access is performed by this importer.
Source resolution and registration uncertainty remain explicit in each output.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path
from road_profiles import update as update_road_profile

import numpy as np
from pyproj import Transformer
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data-sources/circuits'
IDS = {
    'redBullRingGp': 'red-bull-ring-gp', 'spaFrancorchampsGp': 'spa-francorchamps-gp',
    'silverstoneGp': 'silverstone-gp', 'yasMarinaGp': 'yas-marina-gp',
    'yasMarinaGp2009': 'yas-marina-gp-2009',
}


def arc(points):
    return np.r_[0., np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))]


def close(points):
    return np.vstack([points, points[0]])


def periodic_interp(u, values, target):
    return np.interp(target % 1, np.r_[u, u[0] + 1], np.r_[values, values[0]])


def read(path):
    return json.loads(path.read_text())


def projection(manifest):
    if 'localCoordinates' in manifest:
        return np.array(manifest['localCoordinates'], float), lambda p: np.array(p, float), None
    lon, lat = np.mean(manifest['coordinates'], axis=0)
    epsg = (32600 if lat >= 0 else 32700) + int((lon + 180) // 6) + 1
    transform = Transformer.from_crs(4326, epsg, always_xy=True)
    project = lambda p: np.column_stack(transform.transform(np.asarray(p)[..., 0], np.asarray(p)[..., 1])) if np.asarray(p).ndim == 2 else np.array(transform.transform(*p))
    return project(manifest['coordinates']), project, epsg


def geometry(manifest):
    points, project, epsg = projection(manifest)
    points = points[np.r_[True, np.linalg.norm(np.diff(points, axis=0), axis=1) > .02]]
    if np.linalg.norm(points[-1] - points[0]) < .05:
        points = points[:-1]
    raw_length = arc(close(points))[-1]
    signed_area = np.sum(points[:, 0] * np.roll(points[:, 1], -1) - points[:, 1] * np.roll(points[:, 0], -1))
    ccw = manifest['canonicalDirection'] in ('ccw', 'counterclockwise')
    if (signed_area > 0) != ccw:
        points = points[::-1]
    # Retain straight chords on sparse traces; do not let a cubic bow a long straight.
    dense_knots = []
    for a, b in zip(points, np.roll(points, -1, axis=0)):
        count = max(1, math.ceil(np.linalg.norm(b - a) / 35))
        dense_knots.extend(a + (b - a) * t for t in np.arange(count) / count)
    points = np.array(dense_knots)
    stations = arc(close(points))
    curve = CubicSpline(stations, close(points), bc_type='periodic')
    dense = curve(np.linspace(0, stations[-1], math.ceil(stations[-1]), endpoint=False))
    # A 2 m spatial low-pass limits source digitization corners. This does not claim survey accuracy.
    dense = gaussian_filter1d(dense, sigma=2, axis=0, mode='wrap')
    sf = project(manifest.get('startFinishLocal', manifest.get('startFinish')))
    start = int(np.argmin(np.linalg.norm(dense - sf, axis=1)))
    dense = np.roll(dense, -start, axis=0)
    dense_s = arc(close(dense))
    length = manifest['lengthM']
    scale = length / dense_s[-1]
    origin = dense[0].copy()
    dense = (dense - origin) * scale
    dense_s *= scale
    n = math.ceil(length / 1)
    ds = length / n
    road = np.column_stack([np.interp(np.arange(n) * ds, dense_s, close(dense)[:, k]) for k in range(2)])
    u = np.arange(n) / n
    derivative = (np.roll(road, -1, axis=0) - np.roll(road, 1, axis=0)) / (2 * ds)
    second = (np.roll(road, -1, axis=0) - 2 * road + np.roll(road, 1, axis=0)) / ds**2
    curvature = (derivative[:, 0] * second[:, 1] - derivative[:, 1] * second[:, 0]) / np.linalg.norm(derivative, axis=1)**3
    curvature = gaussian_filter1d(curvature, sigma=5 / ds, mode='wrap')
    def station(location):
        local = (project(location) - origin) * scale
        i = int(np.argmin(np.linalg.norm(road - local, axis=1)))
        return i / n, float(np.linalg.norm(road[i] - local))
    corners = []
    anchors = [(c, *station(c.get('localLocation', c.get('location')))) for c in manifest['corners']]
    anchors.sort(key=lambda c: c[1])
    for k, (c, apex_u, offset) in enumerate(anchors):
        if offset > manifest.get('maxAnchorDistanceM', 35):
            raise ValueError(f"{manifest['id']}/{c['id']}: corner is {offset:.1f} m from trace")
        i = round(apex_u * n) % n
        prev_gap = ((apex_u - anchors[k - 1][1]) % 1) * length
        next_gap = ((anchors[(k + 1) % len(anchors)][1] - apex_u) % 1) * length
        before_limit = min(420., prev_gap * .48)
        after_limit = min(420., next_gap * .48)
        peak_window = np.arange(i - max(1, round(min(30, before_limit) / ds)), i + max(1, round(min(30, after_limit) / ds)) + 1) % n
        sign = 1 if np.sum(curvature[peak_window]) > 0 else -1
        peak = float(np.max(curvature[peak_window] * sign))
        threshold = max(.0008, peak * .10)
        spans = []
        for direction, limit in [(-1, before_limit), (1, after_limit)]:
            last = min(15., limit)
            gap = 0
            for j in range(1, math.ceil(limit / ds)):
                kr = curvature[(i + direction * j) % n] * sign
                gap = gap + ds if kr < threshold else 0
                if gap > 20 or kr < -threshold:
                    break
                last = j * ds
            spans.append(min(limit, max(18., last + 25.)))
        start_u, end_u = (apex_u - spans[0] / length) % 1, (apex_u + spans[1] / length) % 1
        if c.get('spanLocations'):
            start_u, _ = station(c['spanLocations'][0])
            end_u, _ = station(c['spanLocations'][1])
            start_u = (start_u - 20 / length) % 1
            end_u = (end_u + 20 / length) % 1
        radius = 1 / max(peak, .00001)
        kind = c.get('kind') or ('hairpin' if radius < 25 else 'slow' if radius < 55 else 'medium' if radius < 130 else 'fast' if radius < 400 else 'kink')
        corner = {key: c[key] for key in ('id', 'label', 'linkedGroup', 'note', 'sourceIds') if c.get(key) is not None}
        corner.update(startU=round(start_u, 9), apexU=round(apex_u, 9), endU=round(end_u, 9), handedness='left' if sign > 0 else 'right', kind=kind)
        corners.append(corner)
    return road, u, corners, station, project, origin, scale, epsg, raw_length


def source_from_trace(trace, fallback_id):
    source = trace.get('source', {})
    return {'id': source.get('id', fallback_id), 'title': source.get('title', trace.get('sourceTitle', 'Published circuit elevation profile')),
            'url': source.get('url', trace.get('sourceUrl')), 'accessed': source.get('accessed', '2026-11-16'), 'supports': ['elevation'],
            'notes': 'Digitized or reconstructed relative height profile; no surveyed road-surface precision is claimed.'}


def elevation(manifest, folder, u, corners, station):
    config = manifest.get('elevationInput')
    if not config:
        return np.zeros(len(u)), None, 'No reliably registered road-height profile is installed; flat elevation is an explicit assumption.'
    trace = read(folder / config['file'])
    mode = config['mode']
    length = manifest['lengthM']
    source = source_from_trace(trace, manifest['id'] + '-elevation')
    datum = {'type': 'local', 'name': 'Relative height above the minimum of the published profile; absolute datum unspecified'}
    method = 'manual-stations'
    notes = config.get('notes', '')
    resolution = config.get('resolutionM', 20)
    if mode == 'corner-graphic':
        by_id = {c['id']: c['apexU'] for c in corners}
        controls = [(trace['startX'], 0.), (trace['endX'], 1.)]
        controls += [(x, by_id[cid]) for cid, x in trace['cornerX'].items() if cid in by_id]
        controls.sort()
        gx, gu = np.array(controls).T
        if np.any(np.diff(gu) <= 0):
            raise ValueError(f"{manifest['id']}: non-monotone height corner registration {controls}")
        raw_x = np.array([p['graphX'] for p in trace['samples']])
        raw_z = np.array([p['heightM'] for p in trace['samples']])
        raw_u = np.interp(raw_x, gx, gu)
        notes += ' Graph abscissa is registered piecewise through the numbered geometric corner anchors and the timing line. Raster masks/line thickness and approximate map anchors limit accuracy.'
    elif mode in ('station-profile', 'engineering-grades'):
        key = config.get('samplesKey', 'samples')
        samples = trace[key]
        raw_u = np.array([p['u'] for p in samples])
        raw_z = np.array([p['elevationM'] for p in samples])
    elif mode in ('geographic-dem', 'geographic-profile'):
        samples = trace[config.get('samplesKey', 'samples')]
        pairs = sorted((station(p.get('location', [p.get('lon', p.get('longitude')), p.get('lat', p.get('latitude'))]))[0], p.get('elevationM', p.get('heightM', p.get('bilinearElevationM')))) for p in samples)
        raw_u, raw_z = np.array(pairs).T
        method = 'georeferenced-centerline'
        if mode == 'geographic-dem':
            datum = {'type': 'orthometric', 'name': 'EGM2008 · Copernicus DEM GLO-30 DSM'}
            resolution = 30
            source = {'id': manifest['id'] + '-copernicus-dem', 'title': 'Copernicus DEM GLO-30 · 2021 public release',
                      'url': config.get('sourceUrl', 'https://registry.opendata.aws/copernicus-dem/'), 'accessed': '2026-11-16', 'supports': ['elevation'],
                      'notes': 'Terrain/surface estimate, 30 m grid, EGM2008. Includes vegetation and structures; smoothed before use. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.'}
            notes += ' Bilinear DSM samples registered to the geographic road trace. The filter reduces buildings/vegetation and raster noise; it cannot recover a surveyed road surface.'
    else:
        raise ValueError(f'Unknown elevation mode {mode}')
    unique = np.r_[True, np.diff(raw_u) > 1e-9]
    raw_u, raw_z = raw_u[unique], raw_z[unique]
    if not np.isfinite(raw_z).all():
        raise ValueError('Missing height values')
    if raw_u[-1] >= .99999 and raw_u[0] <= .00001:
        residual = raw_z[-1] - raw_z[0]
        raw_z -= residual * raw_u
        raw_u, raw_z = raw_u[:-1], raw_z[:-1]
        if abs(residual) > .01:
            notes += f' Closed-loop residual {residual:.3f} m removed linearly over the lap.'
    z = np.interp(u, np.r_[raw_u[-1] - 1, raw_u, raw_u[0] + 1], np.r_[raw_z[-1], raw_z, raw_z[0]])
    smoothing_m = config.get('smoothingM', 15 if mode != 'geographic-dem' else 45)
    z = gaussian_filter1d(z, sigma=smoothing_m / (length / len(u)), mode='wrap')
    if datum['type'] == 'local':
        z -= z.min()
    grade = float(np.max(np.abs(np.roll(z, -1) - z)) / (length / len(u)))
    if grade > config.get('maximumGrade', .25):
        raise ValueError(f"{manifest['id']}: height grade {grade:.3%} exceeds source sanity limit")
    notes += f' Periodic Gaussian smoothing sigma {smoothing_m:g} m; no banking or road-bump data inferred.'
    count = math.ceil(length / 10)
    eu = np.arange(count) / count
    ez = periodic_interp(u, z, eu)
    profile = {'format': 'smartrace-elevation', 'schemaVersion': 1, 'trackId': IDS.get(manifest['id'], manifest['id']),
               'canonicalLengthM': length, 'samples': [{'u': round(float(a), 9), 'elevationM': round(float(b), 4)} for a, b in zip(eu, ez)],
               'metadata': {'datum': datum, 'quality': 'estimated', 'registration': {'method': method, 'verified': True, 'notes': notes.strip()}, 'resolutionM': resolution}, 'sources': [source]}
    return z, profile, notes.strip()


def build(manifest, folder):
    road, u, corners, station, project, origin, scale, epsg, raw_length = geometry(manifest)
    z, profile, height_notes = elevation(manifest, folder, u, corners, station)
    length = manifest['lengthM']
    width = manifest['widthM']
    count = math.ceil(length / 5)
    cu = np.arange(count) / count
    cx, cy, cz = [periodic_interp(u, values, cu) for values in [road[:, 0], road[:, 1], z]]
    sources = manifest['sources'].copy()
    if profile:
        existing = {s['id'] for s in sources}
        sources += [s for s in profile['sources'] if s['id'] not in existing]
    notes = manifest.get('modelNotes', []).copy()
    notes += [f"Layout epoch: {manifest['layoutYears']}.",
              f"Source polyline {raw_length:.2f} m; smoothed curve uniformly scaled by {scale:.8f} to the published {length:g} m lap distance. Source trace accuracy is not increased by resampling.",
              'Plan-view centerline uses a periodic cubic fit with 2 m smoothing and approximately 5 m source spacing. The shared continuous solver/playback uses its own finer stations.',
              'Corner entry/exit intervals are study estimates from curvature and adjacent turn spacing; numbered geographic anchors come from the cited maps.', height_notes,
              'Road widths are modeled constants; bank angles remain zero unless separately supported. Neither reverse-direction safety nor calibrated GRID lap times is implied.']
    output = {key: manifest[key] for key in ('name', 'shortName', 'country', 'description')}
    output.update(schemaVersion=1, id=IDS.get(manifest['id'], manifest['id']), canonicalDirection='counterclockwise' if manifest['canonicalDirection'] in ('ccw', 'counterclockwise') else 'clockwise', lengthM=length,
                  centerline=[{'u': round(float(a), 9), 'x': round(float(b), 5), 'y': round(float(c), 5), 'elevationM': round(float(d), 4), 'widthLeftM': width / 2, 'widthRightM': width / 2, 'bankDeg': 0} for a, b, c, d in zip(cu, cx, cy, cz)],
                  corners=corners, sources=sources, quality={'geometry': 'traced', 'width': 'estimated', 'elevation': 'estimated' if profile else 'flat-assumption', 'banking': 'flat-assumption'}, modelNotes=notes)
    if epsg:
        output['georeference'] = {'horizontalCrs': f'EPSG:{epsg}', 'localToProjected': [1 / scale, 0, 0, 1 / scale, *origin.tolist()], 'registration': 'estimated', 'sourceIds': [s['id'] for s in sources if 'layout' in s['supports']]}
    if profile:
        output['elevationProfile'] = profile
    sectors = manifest.get('sectors')
    if sectors:
        boundaries = [0] + [s['endDistanceM'] / length for s in sectors[:-1]] + [1]
        sector_note = 'Published timing-sector distances registered to the modeled timing line; geometric registration remains approximate.'
    else:
        boundaries = [0, 1 / 3, 2 / 3, 1]
        sector_note = 'Equal-distance study sectors. Official timing splits were not reliably registered for this layout.'
    output['timingSectors'] = [{'id': f'S{k + 1}', 'label': f'Sector {k + 1}', 'startU': round(boundaries[k], 9), 'endU': round(boundaries[k + 1] % 1, 9), 'quality': 'estimated', 'note': sector_note} for k in range(len(boundaries) - 1)]
    report = {'id': output['id'], 'lengthM': length, 'rawLengthM': round(float(raw_length), 3), 'scale': round(float(scale), 8), 'corners': len(corners), 'samples': count,
              'elevationStatus': output['quality']['elevation'], 'elevationRangeM': round(float(z.max() - z.min()), 3), 'maximumGradePct': round(float(np.max(np.abs(np.roll(z, -1) - z)) / (length / len(u)) * 100), 3),
              'manifestSha256': hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()}
    return update_road_profile(output), report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=SOURCE)
    parser.add_argument('--output', type=Path, default=ROOT / 'src/data/tracks-grandprix.json')
    args = parser.parse_args()
    output, reports = [], []
    for file in sorted(args.source.glob('*/manifest.json')):
        track, report = build(read(file), file.parent)
        output.append(track)
        reports.append(report)
        print(json.dumps(report))
    if not output:
        raise ValueError('No circuit manifests found')
    args.output.write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')) + '\n')
    report_path = ROOT / 'docs/circuits/import-report.json'
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(reports, ensure_ascii=False, indent=2) + '\n')
    public = ROOT / 'public/circuits'
    public.mkdir(parents=True, exist_ok=True)
    all_tracks = read(ROOT / 'src/data/tracks.json') + output
    (public / 'tracks.json').write_text(json.dumps(all_tracks, ensure_ascii=False, separators=(',', ':')) + '\n')
    manifests = []
    for file in sorted(args.source.glob('*/manifest.json')):
        manifest = read(file)
        item = {'trackId': IDS.get(manifest['id'], manifest['id']), 'manifest': manifest}
        if manifest.get('elevationInput'):
            elevation_source = read(file.parent / manifest['elevationInput']['file'])
            elevation_source.pop('localTilePath', None)
            item['elevationSource'] = elevation_source
        manifests.append(item)
    (public / 'source-manifests.json').write_text(json.dumps({'format': 'smartrace-circuit-sources', 'schemaVersion': 1,
        'attributionUrl': '/NOTICE.txt', 'licenseNotes': 'Independent source datasets retain their stated licenses. The Brands Hatch, Jarama and Mont-Tremblant OSM-derived databases are offered under ODbL 1.0. F1DB Indianapolis geometry is CC-BY 4.0. Bacinger geometry is MIT. See each manifest and NOTICE.',
        'circuits': manifests}, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
