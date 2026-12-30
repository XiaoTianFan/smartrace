"""Compare stock replay frames against the previous release and independent
telemetry. No scores or target times from this file feed the solver.

Uniform 5 m stations are correlated. MAE and overlap describe the traces,
not a hypothesis test. Only the whole-lap alignment from telemetry.py is used.
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d

from telemetry import YAS, ZONES, GROUPS, save_csv, intervals


def records(p):
    with p.open() as f:
        return list(csv.DictReader(f))


def load_lap(path):
    j = json.loads(path.read_bytes())
    a = np.asarray(j['data']).T
    columns = ('s distance x y offset k t v th br steer ax ay grip clearance '
               'gear left right width ratio').split()
    lap = dict(zip(columns, a))
    lap['time'] = j['time']
    lap['length'] = j['length']
    lap['dt'] = np.diff(lap['t'], append=j['time'])
    assert (lap['dt'] > 0).all() and np.isfinite(a).all()
    return lap


def grid(lap, k, s, length):
    return np.interp(s, lap['s'], lap[k], period=length)


def duration(lap, b):
    return 100 * np.sum(lap['dt'][b]) / lap['time']


def edge(lap, road):
    """How often and where does the *body* use each side? 1 m is descriptive.
    An apex is counted once even when the path stays near the edge for 100 m.
    """
    L, s = road['length'], lap['s']
    clearance = lap['clearance']
    near = clearance < 1
    in_turn = np.zeros(len(s), dtype=bool)
    apex = []
    for corner in road['corners']:
        span = corner['endM'] - corner['startM']
        in_turn |= (s - corner['startM']) % L < span % L
        midpoint = corner['apexM']
        gap = np.abs((s - midpoint + .5 * L) % L - .5 * L)
        sign = 1 if corner['handedness'] == 'left' else -1
        good = (gap <= 55) & (sign * lap['offset'] > 0)
        apex.append(np.any(near & good))
    return dict(
        edgePct=100 * np.mean(near),
        insideCornersPct=100 * np.mean(apex),
        turnPct=100 * np.mean(near[in_turn]),
        betweenPct=100 * np.mean(near[~in_turn]) if not in_turn.all() else np.nan,
        clearanceMedian=np.median(clearance),
        clearanceMin=clearance.min(),
    )


def stats(lap, road):
    return dict(lapS=lap['time'], peakKph=lap['v'].max(), minKph=lap['v'].min(),
                lengthM=lap['length'], throttlePct=duration(lap, lap['th'] >= 98),
                brakePct=duration(lap, lap['br'] > 1),
                peakDecelG=-lap['ax'].min() / 9.80665,
                peakLateralG=abs(lap['ay']).max() / 9.80665,
                **edge(lap, road))


def reference(work, report, layout, year):
    sources = [r for r in records(report/'qualifying.csv') if r['layout'] == layout and int(r['year']) == year]
    sessions = set(int(r['session']) for r in sources)
    assert all(GROUPS[k] == (layout, year) for k in sessions)
    rows = [np.load(work / f"{q['session']}-{q['rank']}.npz") for q in sources]
    curves = {k: np.array([r[k] for r in rows if k in r.files])
              for k in ('s', 'speed', 'throttle', 'brake', 'gear', 'proxy')}
    return sources, curves


def history(work, source):
    paths = [work/'archive'/f"{r['event']}-{r['year']}-{r['rank']}.npz" for r in source]
    rows=[np.load(path) for path in paths]
    channels={k:np.array([r[k] for r in rows if k in r.files]) for k in ('s','speed','throttle','brake','gear','proxy')}
    return source, channels


def turning(lap, s, length):
    # Apply the same 15 m sigma to the simulation and OpenF1 positions.
    pos = lap['x'] + 1j*lap['y']
    p = gaussian_filter1d(pos, 15*len(pos)/length, mode='wrap')
    u = (np.roll(p, -1) - np.roll(p, 1)) / 2
    k = (np.conj(u)*(np.roll(p, -1) + np.roll(p, 1) - 2*p)).imag / np.maximum(abs(u), .55)**3
    return np.interp(s, lap['s'], np.degrees(np.arctan(k*3.6)), period=length)


def consistency(lap, road, group):
    """All comparisons at the same station, without corner-by-corner shifts."""
    sources, curves = group
    medians = {k: np.median(v, axis=0) for k, v in curves.items() if len(v)}
    s = medians['s']
    length = road['length']
    v, p, b = [grid(lap, k, s, length) for k in ('v', 'th', 'br')]
    steer = turning(lap, s, length)
    e = v - medians['speed']
    actual = medians['brake'] > .5
    predicted = b > 1
    steer_error = np.mean(abs(steer - medians['proxy'])) if 'proxy' in medians else np.nan
    corr = np.corrcoef(steer, medians['proxy'])[0,1] if 'proxy' in medians else np.nan
    ref = lambda k: np.median([float(r[k]) for r in sources])
    return dict(
        laps=len(sources), referenceLapS=ref('lapS'), deltaS=lap['time']-ref('lapS'),
        peakKph=lap['v'].max(), refPeakKph=ref('peakKph'),
        speedMAE=np.mean(abs(e)), speedRMSE=np.sqrt(np.mean(e**2)), speedP95=np.percentile(abs(e), 95),
        throttleMAE=np.mean(abs(p-medians['throttle'])),
        fullPct=duration(lap, lap['th']>=98), refFullPct=ref('fullPct'),
        brakeMismatchPct=100*np.mean(predicted != actual),
        brakeOverlapPct=100*np.sum(predicted & actual)/np.sum(predicted | actual),
        brakePct=duration(lap, lap['br']>1), refBrakePct=ref('brakePct'),
        proxyLaps=len(curves['proxy']), proxyMAEdeg=steer_error, proxyCorrelation=corr,
    )


def braking(lap, turn, station):
    """Measure braking and throttle recovery on the native simulation grid."""
    s, v, t = lap['s'], lap['v'], lap['t']
    # Match the OpenF1 event definition in telemetry.braking and the duration
    # gate in drivingCost. Simulation samples describe intervals [i, i+1).
    # A small correction after release must not extend the main application.
    choices = []
    for i, j in intervals(lap['br'] > 1):
        if i == 0 or j+1 >= len(s):
            continue
        seconds = t[j+1] - t[i]
        if seconds < .24:
            continue
        stop = np.searchsorted(t, t[j+1] + 1.05)
        slow = i + v[i:stop].argmin()
        if abs(s[slow]-station) >= 77:
            continue
        approach = v[np.searchsorted(t,t[i]-.8):i+1].max()
        if approach - v[slow] >= 12:
            choices.append((approach-v[slow], i, j+1, slow, approach))
    if not choices:
        raise ValueError(f'No sustained brake event near T{turn}')
    _, first, release, slow, approach = max(choices)
    full = np.flatnonzero((t>=t[slow]) & (t<=t[slow]+4) & (lap['th']>=98))
    return dict(
        turn=turn, onset=s[first], lead=s[slow]-s[first],
        station=s[slow], minKph=v[slow], approachKph=approach,
        seconds=t[slow]-t[first], brakeSeconds=t[release]-t[first],
        releaseBeforeMin=t[slow]-t[release],
        recovery=t[full[0]]-t[slow] if len(full) else np.nan,
    )

def add_stops(events, old, new, timesheet):
    for turn, station in ZONES:
        actual = [q for q in timesheet if int(q['turn']) == turn and int(q['year']) < 2026]
        a = braking(old, turn, station)
        b = braking(new, turn, station)
        for name in a.keys() - {'turn'}:
            values = [float(q[name]) for q in actual if q[name]]
            p25, mid, p75 = np.percentile(values, [25,50,75])
            events.append(dict(turn=turn, metric=name, previous=a[name], current=b[name],
                               count=len(values), q25=p25, median=mid, q75=p75))


def compare(args):
    report, work = args.report, args.workspace
    signals = args.signals or work
    archive = args.previous or work/'previous'
    out = args.output or report
    out.mkdir(parents=True, exist_ok=True)
    fields = json.loads(Path('src/data/qualifying.json').read_bytes())
    historical = records(report/'historical.csv')
    timesheet = records(report/'braking.csv')
    whole, errors, events, quoted = [], [], [], []
    for path in sorted((work/'laps').glob('*.json')):
        layout, direction, car = path.stem.rsplit('-', 2)
        road = json.loads((work/'roads'/f'{layout}-{direction}-road.json').read_bytes())
        current, previous = load_lap(path), load_lap(archive/path.name)
        case = dict(track=layout, direction=direction, car=car)
        before, after = stats(previous, road), stats(current, road)
        whole.append(dict(**case, **{'previous_'+k:v for k,v in before.items()}, **after))
        if direction != 'forward' or layout+'/'+car not in fields:
            continue
        field = fields[layout+'/'+car]
        low, q1, median, q3, high = field['lapS']
        quoted.append(dict(**case, year=field['year'], count=field['n'], fastestS=low, p25=q1,
                           medianS=median, p75=q3, slowestS=high, previousS=previous['time'],
                           currentS=current['time'], vsFastestS=current['time']-low, vsMedianS=current['time']-median))
        if car != 'aeroFormula' or field.get("curveYears") == "" or field.get("classificationOnly"):
            continue
        if layout == YAS:
            add_stops(events, previous, current, timesheet)
        choices_on_road = dict(previous=previous, default=current)
        if (work/'fastest'/path.name).exists():
            choices_on_road['alternative'] = load_lap(work/'fastest'/path.name)
        for model, lap in choices_on_road.items():
            for y in sorted({r['year'] for r in historical if r['layout']==layout and r['phaseM']}):
                rows=[r for r in historical if r['layout']==layout and r['year']==y and r['phaseM']]
                errors.append(dict(track=layout,model=model,year=int(y),
                                   **consistency(lap,road,history(work,rows))))
            for key, (name, year) in GROUPS.items():
                if name != layout:
                    continue
                ref = reference(signals, report, layout, year)
                errors.append(dict(track=layout, model=model, year=year,
                                   **consistency(lap, road, ref)))
        print(layout, round(previous['time'], 3), '→', round(current['time'], 3),
              'peak', round(after['peakKph'],1), 'km/h')
    if not args.partial:
        assert len(whole)==len(json.loads((report/'previous.json').read_bytes())['records'])
        assert len(quoted)==len(fields)
    for name, rows in [('laps', whole), ('field', quoted), ('channels', errors),
                       ('yas-stops', sorted(events, key=lambda r:(r['turn'], r['metric'])))]:
        if rows:
            save_csv(out/(name+'.csv'), rows)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--workspace', type=Path, default=Path('qa/pace'))
    ap.add_argument('--report', type=Path, default=Path('docs/pace'))
    ap.add_argument('--output', type=Path)
    ap.add_argument('--previous', type=Path)
    ap.add_argument('--signals', type=Path)
    ap.add_argument('--partial', action='store_true')
    compare(ap.parse_args())
