"""Check qualifying feed alignment without looking at a simulated lap.

Use successive lap boundaries and independent position traces to identify
individual timestamp discontinuities. Fit the common session delay to
sector speeds, leaving one timing station out at a time for validation.
"""
from collections import defaultdict
from pathlib import Path
import argparse
import csv
import json

import numpy as np
from pull import ROOT, parse_stamp, INDEX
from crossing import measure, compare

REPORT = ROOT / 'docs/pace/season26'


def next_error(lap, laps):
    following = laps.get((lap['driver_number'], lap['lap_number'] + 1))
    if not following or not following['date_start']:
        return None
    interval = parse_stamp(following['date_start']) - parse_stamp(lap['date_start'])
    error = interval.total_seconds() - lap['lap_duration']
    return round(error, 6) if abs(error) <= 2 else None


def discontinuities(rows):
    """Only apply a correction if independent clocks agree on its direction.

    A bad timestamp can be on either side of the lap boundary. The signed
    position residual must support the problem being on this lap. The change
    itself uses timestamps only. No speed at a gate enters this decision.
    """
    for r in rows:
        peers = [a for a in rows if a is not r and a['gap'] is not None]
        pose = r['pose']
        pose['correction'] = 0.
        check = r['check']
        check.update(peers=len(peers), nextErrorS='' if r['gap'] is None else r['gap'],
                     dateSlipS='', phaseSlipM='', correctionS=0.)
        if r['gap'] is None or len(peers) < 3:
            continue
        slip = round(float(r['gap'] - np.median([a['gap'] for a in peers])), 6)
        offset = pose['phase'] - np.median([a['pose']['phase'] for a in peers])
        check.update(dateSlipS=slip, phaseSlipM=round(offset, 4))
        # More than a typical telemetry interval and one 20 m chart bin.
        if abs(slip) > .35 and abs(offset) > 20 and offset * slip > 0:
            check['correctionS'] = pose['correction'] = slip


def collect(raw):
    sessions = defaultdict(list)
    with (REPORT / 'sensors.csv').open() as f:
        for r in csv.DictReader(f):
            key, number = r['session'], r['number']
            laps = {(a['driver_number'], a['lap_number']): a
                    for a in json.loads((raw / f'laps-{key}.json').read_bytes())}
            lap = laps[int(number), int(r['lap'])]
            channels = json.loads((raw / f'car_data-{key}-{number}.json').read_bytes())
            origin = parse_stamp(lap['date_start'])
            samples = sorted(((parse_stamp(o['date']) - origin).total_seconds(), o['speed']) for o in channels)
            t, v = np.asarray(samples).T
            truth = np.array([float(r[k]) if r[k] else np.nan for k in ('int1', 'int2', 'finish')])
            gates = np.cumsum([lap['duration_sector_' + str(i)] for i in range(1, 4)])
            pose = measure(raw, r['layout'], lap) if r['layout'] in INDEX else None
            check = {k:r[k] for k in ('layout','year','session','driver','number','lap')}
            sessions[key].append(dict(t=t,v=v,truth=truth,gates=gates,pose=pose,check=check,
                                      gap=next_error(lap, laps)))
    return sessions


def write(name, rows):
    with (REPORT / name).open('w', newline='') as f:
        writer = csv.DictWriter(f, rows[0], lineterminator='\n')
        writer.writeheader()
        for row in rows:
            writer.writerow({k:round(float(v), 6) if isinstance(v, (float, np.floating)) else v
                             for k, v in row.items()})


def study(raw):
    grid = np.arange(-32, 33) * .025
    out, checks, boundaries = [], [], []
    for key, rows in collect(raw).items():
        first = rows[0]['check']
        base = dict(layout=first['layout'], year=first['year'], session=key)
        poses = [r['pose'] for r in rows if r['pose'] is not None]
        if poses:
            assert len(poses) == len(rows)
            discontinuities(rows)

        def error(row, correction=0.):
            t = row['gates'] + grid[:, None] + correction
            return abs(np.interp(t, row['t'], row['v']) - row['truth'])

        unshifted = np.array([error(r) for r in rows])
        e = np.array([error(r, r['check'].get('correctionS', 0.)) for r in rows])

        def pick(p):
            err = np.nanmean(np.minimum(p, 15), axis=(0, 2))
            primary = int(np.argmin(err + abs(grid)*.25))
            chosen, extra = compare(poses, grid, p, primary)
            return chosen, dict(sensorOnlyS=grid[primary], sensorOnlyMAE=np.nanmean(p[:,primary]), **extra)

        h, info = pick(e)
        if poses:
            checks.append(dict(**base, fittedS=grid[h], **info))
            for i, r in enumerate(rows):
                boundaries.append(dict(**r['check'], commonMAE=np.nanmean(unshifted[i,h]),
                                       correctedMAE=np.nanmean(e[i,h])))
        pred = np.stack([e[:,pick(np.delete(e, i, axis=2))[0],i] for i in range(3)], axis=1)
        out.append(dict(**base, readings=np.isfinite(e[:,0]).sum(), fittedS=round(grid[h], 3),
                        rawMAE=round(np.nanmean(unshifted[:,32]), 3),
                        fitMAE=round(np.nanmean(e[:,h]), 3), blindMAE=round(np.nanmean(pred), 3)))

    write('clock-sensors.csv', out)
    write('clock-crossings.csv', [{k:round(float(v),4) if isinstance(v,(float,np.floating)) else v
                                  for k, v in r.items()} for r in checks])
    write('clock-boundaries.csv', boundaries)
    for row in boundaries:
        if row['correctionS']:
            print(row['layout'], row['year'], row['driver'], row['correctionS'])
    for name in ('fittedS', 'rawMAE', 'fitMAE', 'blindMAE'):
        values = np.array([r[name] for r in out])
        print(name, round(values.mean(), 3), np.percentile(values, [10, 50, 90]).round(3))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path)
    study(parser.parse_args().raw)
