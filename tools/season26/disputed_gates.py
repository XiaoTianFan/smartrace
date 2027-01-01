"""Check competing split locations using control-to-control position timing.

Run after gates.py and the road export. Only the measured lap duration and
two observed crossings of the control line set the position clock. Neither
intermediate time nor its speed may enter the fit. No simulated lap is read.
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from scipy.integrate import cumulative_trapezoid
from scipy.interpolate import CubicSpline, make_interp_spline
from scipy.optimize import least_squares

from alignment import crossings, geometric_fit
from crossing import geometry
from pull import DATA, ROOT
from registration import Window
from telemetry import save_csv

REPORT = ROOT / 'docs/pace/season26'
# Individual sector lengths in metres, transcribed from page 2 of the
# cited 2026 FIA circuit maps. These are hypotheses for the same layouts
# in earlier seasons. Only the 2026 rows refer to that season's captions.
SECTORS = {
    'miami-gp': (1866, 1730, 1816),
    'lusail-gp': (2073, 1594, 1752),
    'singapore-gp': (1639, 1782, 1506),
    'zandvoort-gp': (1483, 1452, 1324),
}


def alternatives(layout):
    spec = json.loads((DATA / (layout + '.json')).read_bytes())
    n, _, _ = geometry(layout)
    if not n == spec['lengthM'] == sum(SECTORS[layout]):
        raise ValueError(f'Check map edition for {layout}')
    if spec.get('eventSectors'):
        raise ValueError(f'Review annual splits for {layout}')
    gates = {}
    for i, (model, caption) in enumerate(zip(spec['sectors'], np.cumsum(SECTORS[layout])), 1):
        if model != caption:
            gates[i] = dict(model=model, caption26=int(caption))
    if layout == 'miami-gp':
        # The 2025 drawing bar (3689.22 m in gate-audit.csv) sits near
        # the visible transverse stripe beside the DRS detection marker.
        gates[2]['graphic25'] = 3690
    return gates


def chord_delay(t, speed, tx, path, end):
    """Match four-interval XY path lengths to independent speed integrals.

    Timing speeds are *only* compared after this calculation. No sector
    boundaries or track shape are supplied to the delay estimator.
    """
    valid = (np.diff(tx) > .09) & (np.diff(tx) < .65) & (abs(np.diff(path)) > .5)
    use = (tx[:-4] > 1) & (tx[4:] < end-1) & np.all(
        np.lib.stride_tricks.sliding_window_view(valid, 4), axis=1)
    a, b = tx[:-4][use], tx[4:][use]
    length = np.r_[0., np.cumsum(abs(np.diff(path)))]
    measured = (length[4:] - length[:-4])[use]
    if len(measured) < 40:
        raise ValueError('Too few position segments for speed comparison')
    distance = make_interp_spline(t, speed / 3.6, k=1).antiderivative()
    shifts = np.linspace(-.45, .45, 91)
    travel = distance(b[:, None] + shifts) - distance(a[:, None] + shifts)
    scale = np.mean(travel[:, 45]) / np.mean(measured)
    errors = np.hypot(travel - scale * measured[:, None], .8)
    return shifts[np.argmin(errors.mean(axis=0))]


def transforms(t, speed, tx, path, end, layout, gates, margin):
    """Fit a timing-based similarity and a second fit using lateral errors.

    Exclude the neighbourhood of *all* candidate locations from both fits
    using the unpinned speed integral. This mask is independent of splits.
    """
    length, axis, tangent = geometry(layout)
    knots = np.r_[0., t[(t > 0) & (t < end)], end]
    distance = cumulative_trapezoid(np.interp(knots, t, speed) / 3.6, knots, initial=0)
    station = CubicSpline(knots, distance * length / distance[-1])
    rate = station.derivative()
    s = station(tx)
    use = (tx > 1.15) & (tx < end-1.15)
    for choices in gates.values():
        values = choices.values()
        use &= (s < min(values)-margin) | (s > max(values)+margin)
    origin = path[use].mean()
    x, times = path[use]-origin, tx[use]
    nominal = axis(s[use])
    centre = nominal.mean()
    scale = np.vdot(x, nominal-centre) / np.vdot(x, x)

    def residual(params):
        a, b, dx, dy, phase, delay = params
        err = x * (a + 1j*b) + dx + 1j*dy - axis(station(times + delay) - phase)
        return np.r_[err.real, err.imag]

    def jacobian(params):
        phase, delay = params[-2:]
        y = tangent(station(times + delay) - phase)
        unit = np.ones(len(y))
        matrix = np.column_stack([x, 1j*x, unit, 1j*unit, y, -y*rate(times + delay)])
        return np.r_[matrix.real, matrix.imag]

    start = [scale.real, scale.imag, centre.real, centre.imag, 0., 0.]
    fit = least_squares(residual, start, jac=jacobian, loss='soft_l1', f_scale=4,
                        bounds=([-np.inf]*5 + [-.85], [np.inf]*5 + [.85]))
    if not fit.success:
        raise ValueError(f'Failed to register positions for {layout}')
    a, b, dx, dy, phase, delay = fit.x
    target = station(times + delay) - phase
    refined = geometric_fit(x, target.copy(), fit.x[:4], axis, tangent)
    for method, (scale, centre) in [('time', (a + 1j*b, dx + 1j*dy)), ('lateral', refined)]:
        points = (path-origin) * scale + centre
        quality = np.percentile(abs(points[use]-axis(target)), 95)
        yield method, points, station, phase, delay, quality


def estimate(raw, sample, lap, gates, rough, margin):
    name = sample['layout']
    n, axis, tangent = geometry(name)
    end = lap['lap_duration']
    identity = {k: sample[k] for k in ('layout', 'year', 'session', 'driver', 'number', 'lap')}
    sectors = [lap[f'duration_sector_{j}'] for j in (1, 2, 3)]
    if abs(end - float(sample['lapS'])) > .001 or abs(end - sum(sectors)) > .0011:
        raise ValueError(f'Lap mismatch for {identity}')
    # Move both feeds by the same initial offset. The fitted relative
    # delay and observed controls remove the need for a session clock.
    feed = Window(raw)
    t, speed = np.array(sorted((s-rough, r['speed']) for s, r in feed.rows(lap, 'car_data'))).T
    tx, x, y = np.array(sorted((s-rough, r['x'], r['y']) for s, r in feed.rows(lap, 'location'))).T
    path = (x + 1j*y) / 10
    lag = chord_delay(t, speed, tx, path, end)
    for method, points, station, phase, delay, quality in transforms(
            t, speed, tx, path, end, name, gates, margin):
        # Use the unpinned integral only to select the branch of the road.
        # Start, finish and candidate passage times come from the XY segments.
        clocks = tx + delay
        controls = np.array([0., n])
        start, finish = crossings(points, clocks, axis, tangent, controls, np.array([0., end]))
        for i, choices in gates.items():
            expected = sum(sectors[:i])
            locations = np.array(list(choices.values()), dtype=float)
            approximate = np.interp(locations + phase, station(station.x), station.x)
            stamps = crossings(points, clocks, axis, tangent, locations, approximate)
            # Apply the same rejection to *every* alternative for this lap,
            # even if only one crossing is missing.
            reason = ''
            measured = np.nan
            if quality >= 20:
                reason = 'fit'
            elif not np.isfinite([start, finish]).all():
                reason = 'control'
            elif not np.isfinite(stamps).all():
                reason = 'crossing'
            else:
                query = start + expected * (finish-start) / end
                j = np.searchsorted(clocks, query)
                if clocks[j]-clocks[j-1] >= .85:
                    reason = 'gap'
                else:
                    point = np.interp(query, clocks, points)
                    measured = station(query) - phase
                    for _ in range(10):
                        measured += np.clip(((point-axis(measured)) / tangent(measured)).real, -12, 12)
                    if abs(point-axis(measured)) >= 24:
                        reason = 'pose'
            target = int(sample[f'int{i}'])
            speed_reading = lap[f'i{i}_speed']
            if (speed_reading and speed_reading != target) or (not speed_reading and sample['sameLap'] != '1'):
                raise ValueError(f'Unmatched intermediate speed for {identity}')
            for (label, mark), stamp in zip(choices.items(), stamps):
                elapsed = velocity = np.nan
                if not reason:
                    elapsed = (stamp-start) * end / (finish-start)
                    velocity = np.interp(stamp-delay+lag, t, speed)
                yield dict(**identity, gate='S'+str(i), fit=method, candidate=label, markM=mark,
                           status=reason or 'ok', fitP95M=quality, stationM=measured, splitS=expected,
                           errorS=elapsed-expected, speedKph=target, speedErrorKph=velocity-target)


def summarize(rows):
    groups = {}
    for r in rows:
        for year in (r['year'], 'all'):
            key = (r['layout'], r['gate'], year, r['fit'], r['candidate'], r['markM'])
            groups.setdefault(key, []).append(r)
    for (name, gate, year, fit, choice, mark), samples in sorted(groups.items()):
        usable = [r for r in samples if r['status'] == 'ok']
        if not usable:
            raise ValueError(f'No verified {name} {gate} laps in {year}')
        q25, q50, q75 = np.percentile([r['stationM'] for r in usable], [25, 50, 75])
        yield dict(layout=name, gate=gate, year=year, fit=fit, candidate=choice, markM=mark,
                   accepted=len(usable), total=len(samples), p25M=q25, medianM=q50, p75M=q75,
                   timeMAES=np.mean([abs(r['errorS']) for r in usable]),
                   speedMAEKph=np.mean([abs(r['speedErrorKph']) for r in usable]))


def build(raw, output, rough, margin):
    rows = []
    with (REPORT / 'sensors.csv').open() as f:
        sensors = list(csv.DictReader(f))
    for name in SECTORS:
        gates = alternatives(name)
        for sample in sensors:
            if sample['layout'] != name:
                continue
            laps = json.loads((raw / f"laps-{sample['session']}.json").read_bytes())
            lap, = [r for r in laps if str(r['driver_number']) == sample['number']
                    and str(r['lap_number']) == sample['lap']]
            rows.extend(estimate(raw, sample, lap, gates, rough, margin))
    summary = list(summarize(rows))
    output.mkdir(parents=True, exist_ok=True)
    save_csv(output / 'disputed-gates-laps.csv', rows)
    save_csv(output / 'disputed-gates.csv', summary)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path)
    parser.add_argument('--output', type=Path, default=REPORT)
    parser.add_argument('--rough', type=float, default=-.4, help='Initial clock offset in seconds')
    parser.add_argument('--margin', type=int, default=180, help='Exclusion distance in metres')
    args = parser.parse_args()
    build(args.raw, args.output, args.rough, args.margin)
