"""Check the car-channel clock on the separate speed trap of each new venue.

Run after gates.py, clocks.py and fields.py. The target is the same lap's
trap reading, excluded from the three-point clock fit. Both clocks use the
same sector anchors. The lap-only columns repeat the test with no intermediate
anchors. These checks share laps and source feeds with the clock fit.

Trap stations use the FIA map projection or a published offset from a
reconstructed turn. No trap speed enters station selection here. Sector
distances at some venues also use speed integrals (see docs/reference/*26.md).
A flat speed trace gives little information about timing or station error.
"""
from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

import numpy as np

from fields import DATA, INDEX, REPORT, Window, lap_offset, lap_channels, load, save_csv
from gates import station
from alignment import register


def predict(raw, lap, length, gates, offset, *, mapped=False):
    """Use the original clocks and separately test the mapped channels."""
    ch = lap_channels(Window(raw, offset), lap, length)
    s = ch['station']
    split_times = np.cumsum([lap['duration_sector_1'], lap['duration_sector_2']])
    measured = np.interp(split_times, ch['time'], s)
    distance = np.interp(s, [0, *measured, length],
                         [0, gates['int1'], gates['int2'], length])
    if mapped:
        distance = register(distance, lap['session_key'], length, (gates['int1'], gates['int2']),
                            lap['driver_number'])
    trap = gates['trap']
    # Perturbations are fixed sensitivity tests, never a choice of best fit.
    nearby = (trap + np.array([-20, 0, 20])) % length
    return np.interp(trap, s, ch['speed']), np.interp(nearby, distance, ch['speed'])


def summarize(layout, readings, stations):
    lap_raw, lap_fit, raw, integrated, before, aligned, after = np.abs(readings).T
    source = placement = ''
    if layout in INDEX:
        spec = load(DATA / (layout + '.json'))
        source = 'map' if 'speedTrapM' in spec else 'turn offset'
        placement = '|'.join(f'{y}={s}' for y, s in sorted(stations.items()))
    return dict(layout=layout, trapBasis=source, trapMByYear=placement,
                laps=len(aligned), rawMAE=raw.mean(), integratedMAE=integrated.mean(),
                alignedMAE=aligned.mean(),
                alignedP90=np.percentile(aligned, 90), lapOnlyRawMAE=lap_raw.mean(),
                lapOnlyAlignedMAE=lap_fit.mean(), alignedMinus20mMAE=before.mean(),
                alignedPlus20mMAE=after.mean())


def study(raw):
    @lru_cache(maxsize=2)
    def laps(session):
        return {(r['driver_number'], r['lap_number']): r
                for r in load(raw / f'laps-{session}.json')}

    def ident(r):
        return r['session'], int(r['number']), int(r['lap'])

    with (REPORT / 'laps.csv').open() as f:
        accepted = {ident(r): r for r in csv.DictReader(f) if r['layout'] in INDEX}
    readings = defaultdict(list)
    locations = defaultdict(dict)
    mapped = lru_cache(None)(station)
    with (REPORT / 'sensors.csv').open() as f:
        for row in csv.DictReader(f):
            key = row['layout']
            if key not in INDEX:
                continue
            session, number, count = ident(row)
            check = accepted.pop(ident(row))
            year = int(row['year'])
            lap = laps(session)[number, count]
            offset = lap_offset(lap)
            if (check['layout'] != key or check['year'] != row['year']
                    or float(check['clockOffsetS']) != offset
                    or abs(lap['lap_duration'] - float(row['lapS'])) > .0011):
                raise ValueError(f'Inconsistent lap or clock for {ident(row)}')
            if not row['trap']:
                continue
            truth = float(row['trap'])
            # A missing OpenF1 value requires an exact lap and sector match
            # to the archived source in gates.py. Never substitute a peak.
            if lap.get('st_speed') != truth and (lap.get('st_speed') or row['sameLap'] != '1'):
                raise ValueError(f'Unmatched speed trap for {ident(row)}')
            gates = mapped(key, year)
            locations[key][year] = gates['trap']
            if gates['trap'] in (gates['int1'], gates['int2'], gates['finish']):
                raise ValueError(f'Trap overlaps clock fit at {key} in {year}')
            args = (raw, lap, INDEX[key]['length'], gates)
            base, unshifted = predict(*args, 0.)
            fitted, original = predict(*args, offset)
            _, shifted = predict(*args, offset, mapped=True)
            readings[key].append(np.array([base, fitted, unshifted[1], original[1], *shifted]) - truth)
    if accepted or readings.keys() != INDEX.keys():
        raise ValueError('Incomplete qualifying cohort or missing venue')
    rows = [summarize(k, readings[k], locations[k]) for k in INDEX]
    total = summarize('ALL', np.vstack(list(readings.values())), {})
    save_csv(REPORT / 'trap-checks.csv', rows + [total])
    print(f"{total['laps']} laps, speed-trap MAE "
          f"{total['rawMAE']:.3f} to {total['alignedMAE']:.3f} km/h")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path)
    study(parser.parse_args().raw)
