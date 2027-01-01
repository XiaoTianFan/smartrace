"""Estimate position between timing loops using the other Q3 drivers.

Speed integration preserves channel order but follows a driven path, whereas
the abscissa on the map is measured along a reference line. Independently
observe when each XY path crosses the local road normals. Keep the sensor
clock, sector timestamps and every channel sample fixed. Fit no parameter
to an optimized lap, observed driving input, on-board film or trap speed.
"""
from __future__ import annotations

import argparse
import csv
from datetime import datetime
from functools import lru_cache
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter
from crossing import geometry, measure
from pull import ROOT, INDEX
from registration import Window
from telemetry import lap_channels, save_csv

REPORT = ROOT / 'docs/pace/season26'
CACHE = ROOT / 'qa/pace/station-maps'


def grid(controls):
    """Sample about every 10 m, with exact pins even at fractional gates."""
    length = controls[-1]
    return np.unique(np.r_[np.linspace(0, length, round(length / 10) + 1), controls])


@lru_cache(None)
def correction(session, controls):
    data = json.loads((CACHE / f'{session}.json').read_bytes())
    if tuple(data['controls']) != controls or data['session'] != session:
        raise ValueError(f'Inconsistent timing geometry for {session}')
    return grid(controls), data


def register(distance, session, length, intermediates, number=None):
    """The common Q3 field map is reserved for other laps such as Q2."""
    s, data = correction(int(session), (0, *intermediates, length))
    delta = data['pool'] if number is None else data['drivers'][str(number)]
    return distance + np.interp(distance, s, delta)


def geometric_fit(path, stations, transform, axis, tangent):
    """Fit similarity in the road-normal direction only.

    Start on the branch from the time fit. Refine local abscissae and four
    global parameters alternately. A long straight cannot drag the solution
    along the road. Large cross-track residuals carry less weight.
    """
    a, b, dx, dy = transform
    basis = np.column_stack([path, 1j * path, np.ones_like(path), np.ones_like(path) * 1j])
    for _ in range(6):
        points = path * (a + 1j * b) + dx + 1j * dy
        error = (points - axis(stations)) / tangent(stations)
        stations += error.real.clip(-10, 10)
        normal = 1j * tangent(stations)
        normal /= np.maximum(abs(normal), 1e-6)
        error = ((points - axis(stations)) * normal.conj()).real
        matrix = (normal.conj()[:, None] * basis).real
        target = (axis(stations) * normal.conj()).real
        w = (1 + (error / 3.5) ** 2) ** (-.25)
        a, b, dx, dy = np.linalg.lstsq(matrix * w[:, None], target * w, rcond=None)[0]
    return a + 1j * b, dx + 1j * dy


def crossings(points, times, axis, tangent, s, expected):
    """Intersect adjacent position samples with transverse lines.

    Require a forward crossing in a short time window. This protects the
    crossover at Suzuka and street courses with adjacent return lanes.
    """
    direction = tangent(s)
    direction /= np.maximum(abs(direction), 1e-6)
    i = np.searchsorted(times, expected)[:, None] + np.arange(-13, 14)
    i = i.clip(0, len(times) - 2)
    z = direction[:, None].conj()
    segment = (points[i + 1] - points[i]) * z
    offset = (points[i] - axis(s)[:, None]) * z
    fraction = -offset.real / np.maximum(.001, segment.real)
    across = offset.imag + segment.imag * fraction
    width = times[i + 1] - times[i]
    clock = times[i] + fraction * width
    delta = abs(clock - expected[:, None])
    use = ((fraction >= 0) & (fraction <= 1) & (segment.real > 0)
           & (width > 0) & (width < .85) & (abs(across) < 24) & (delta < 2.2))
    j = np.argmin(np.where(use, abs(across) + 5 * delta, np.inf), axis=1)
    return np.where(use.any(axis=1), clock[np.arange(len(s)), j], np.nan)


def offsets(raw, key, lap, controls, shift):
    n, axis, tangent = geometry(key)
    assert n == controls[-1]
    channel = lap_channels(Window(raw, shift), lap, n)
    t, s = channel['time'], channel['station']
    gates = np.array([0, lap['duration_sector_1'],
                      lap['duration_sector_1'] + lap['duration_sector_2'], t[-1]])
    distance = np.interp(s, np.interp(gates, t, s), controls)
    # Insert the official boundaries exactly, as in elapsed.py.
    keep = ((distance[:, None] - controls[1:3]) * (t[:, None] - gates[1:3]) > 0).all(axis=1)
    along = np.r_[distance[keep], controls[1:3]]
    clock = np.r_[t[keep], gates[1:3]]
    order = along.argsort()
    along, clock = along[order], clock[order]
    if min(np.diff(clock)) <= 0 or min(np.diff(along)) <= 0:
        raise ValueError('Timing controls out of order')
    stations = grid(controls)
    expected = np.interp(stations, along, clock)

    fit = measure(raw, key, lap)
    start = datetime.fromisoformat(lap['date_start'])
    source = raw / f"location-{lap['session_key']}-{lap['driver_number']}.json"
    samples = np.array([[(datetime.fromisoformat(r['date']) - start).total_seconds(), r['x'], r['y']]
                        for r in json.loads(source.read_bytes())])
    samples = samples[samples[:, 0].argsort()]
    tx, x, y = samples[(samples[:, 0] >= -3) & (samples[:, 0] < t[-1] + 3)].T
    path = (x + 1j * y) / 10 - fit['origin']
    use = (tx > .25) & (tx < t[-1] - .25)
    initial = fit['distance'](tx[use] + fit['delay']) - fit['phase']
    scale, origin = geometric_fit(path[use], initial, fit['transform'], axis, tangent)
    xy = crossings(path * scale + origin, tx, axis, tangent, stations, expected)
    seen = xy[np.searchsorted(stations, controls)]
    # Absolute XY feed latency is allowed to differ from the car feed.
    # Only within-sector fractions between observed gates enter the fit.
    coverage = np.isfinite(xy).mean()
    if not np.isfinite(seen).all():
        return None, 'missing gate', coverage
    if max(abs(np.diff(seen) - np.diff(gates))) > 1.25:
        return None, 'sector duration', coverage
    if coverage < .93:
        return None, 'coverage', coverage
    estimated = np.interp(xy, seen, gates)
    integral = np.interp(estimated, expected, stations)
    error = stations - integral
    use = np.isfinite(error) & (abs(error) < 80)
    if use.mean() < .93:
        return None, 'longitudinal outliers', coverage
    order = integral[use].argsort()
    result = np.interp(stations, integral[use][order], error[use][order])
    return result, 'ok', coverage


def smooth(s, controls, peers):
    """A conservative shared correction, strictly increasing after adding s.

    Require at least two other drivers. Reject isolated spikes, smooth over
    a 75 m standard deviation and retain 85% of the field shift. Taper to
    zero within 100 m of a timing gate. Enforce a ±15% distance stretch.
    """
    if len(peers) < 2:
        return np.zeros_like(s)
    shift = median_filter(np.median(peers, axis=0), size=3, mode='wrap')
    shift = gaussian_filter1d(shift, 75 * len(s) / s[-1], mode='wrap')
    shift *= .85 * np.clip(np.min(abs(s[:, None] - controls), axis=1) / 100, 0, 1)
    # Intersect forward and backward Lipschitz bounds. Preserve the pins
    # even if an unusually broad excursion reaches a timing loop.
    cap = np.min(abs(s[:, None] - controls), axis=1) * .15
    shift = np.clip(shift, -cap, cap)
    for reverse in (False, True):
        v = slice(None, None, -1 if reverse else 1)
        q = s[v] * (-.15 if reverse else .15)
        shift[v] = np.minimum.accumulate(shift[v] - q) + q
        shift[v] = np.maximum.accumulate(shift[v] + q) - q
    shift = shift.round(6)
    if (abs(np.interp(controls, s, shift)).max() > 1e-6
            or (abs(np.diff(shift)) > .15 * np.diff(s) + 1.01e-6).any()
            or not np.all(np.diff(s + shift) > 0)):
        raise ValueError('Registration broke a timing or monotonicity constraint')
    return shift


def build(raw):
    from fields import gates, lap_offset
    CACHE.mkdir(exist_ok=True, parents=True)
    with (REPORT / 'sensors.csv').open() as f:
        manifest = [r for r in csv.DictReader(f) if r['layout'] in INDEX]
    reports = []
    for session in sorted({int(r['session']) for r in manifest}):
        rows = [r for r in manifest if int(r['session']) == session]
        key, year = rows[0]['layout'], int(rows[0]['year'])
        controls = np.array([0, *gates(key, year), INDEX[key]['length']], float)
        s = grid(controls)
        laps = {(r['driver_number'], r['lap_number']): r
                for r in json.loads((raw / f'laps-{session}.json').read_bytes())}
        evidence = {}
        for r in rows:
            number = int(r['number'])
            lap = laps[number, int(r['lap'])]
            assert number not in evidence and abs(float(r['lapS']) - lap['lap_duration']) < .002
            evidence[number] = offsets(raw, key, lap, controls, lap_offset(lap))
        traces = {num: a for num, (a, _, _) in evidence.items() if a is not None}
        common = smooth(s, controls, list(traces.values()))
        drivers = {}
        for r in rows:
            number = int(r['number'])
            target, status, coverage = evidence[number]
            peers = [a for i, a in traces.items() if i != number]
            shift = smooth(s, controls, peers)
            drivers[str(number)] = shift.tolist()
            reports.append(dict(layout=key, year=year, session=session, driver=r['driver'],
                                number=number, lap=int(r['lap']), position=status,
                                coverage=coverage, peers=len(peers), corrected=int(len(peers) >= 2),
                                meanShiftM=np.mean(abs(shift)), peakShiftM=max(abs(shift)),
                                count=0 if target is None else len(target),
                                originalMAE='' if target is None else np.mean(abs(target)),
                                mappedMAE='' if target is None else np.mean(abs(target - shift))))
        doc = dict(layout=key, session=session, controls=controls.tolist(),
                   pool=common.tolist(), drivers=drivers)
        (CACHE / f'{session}.json').write_text(json.dumps(doc, separators=(',', ':'), allow_nan=False) + '\n')
        print(key, year, len(traces), 'usable XY traces,', len(rows), 'timed laps', flush=True)
    correction.cache_clear()
    save_csv(REPORT / 'position-validation.csv', reports)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path)
    build(parser.parse_args().raw)
