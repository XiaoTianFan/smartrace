"""Read physical DRS / straight-mode activation lines from FIA event plans.

Positions are independent of telemetry. The solver's fixed windows and the
onboard readings are joined only after the vector projection.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path

import numpy as np

from gate_vectors import (DATA, ROOT, FLAGSTAFF, PLANS, triangles, midline,
                          singapore_edges, stations)


# Paths containing the leading triangle of each painted activation bar in
# distance order. Detection bars do not authorize a wing opening.
BARS = {
    'albert-park': (4083, 4171, 4085, 4057),
    'shanghai': (3537, 3535),
    'suzuka': (6638,),
    'bahrain': (3247, 3240, 3259),
    'jeddah': (6850, 6848, 6854),
    'miami': (7019, 7021, 7023),
    'imola': (4458,),
    'monaco': (3794,),
    'barcelona': (1674, 3050),
    'montreal': (4075, 2705, 3965),
    'hungaroring': (5008, 5013),
    'zandvoort': (4258, 4272),
    'monza': (4037, 4046),
    # Red normal-condition SM bars. The adjacent blue bars at 9428
    # and 9218 apply to the shorter low-grip zones.
    'madrid': (9220, 9216),
    'baku': (4071, 5794),
    'singapore': (8000, 8006, 8013, 7964),
    'mexico-city': (3007, 3005, 3011),
    'interlagos': (6292, 6296),
    'las-vegas': (3935, 3941),
    'lusail': (4834,),
}
# The principal geometry source for Shanghai uses the 2026 rules. Read
# the older DRS drawing directly for this overlay on the same circuit.
CHINA = ('https://www.fia.com/system/files/decision-document/'
         '2025_chinese_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf')
CN_SHA = 'f52bb6941843f45927c22ea2ecf32df6697c9d34ef4c7f2b645082bf128272cd'
REPORT = ROOT / 'docs/pace/season26'


def read(file):
    return json.loads(file.read_bytes())


def draws(cache, fetch=False):
    plans = read(DATA/'plans.json')
    known = read(DATA/'registration.json')
    assert set(PLANS) == set(BARS)
    for key, ids in BARS.items():
        t = key+'-gp'
        plan = plans[t]
        sha = known[t]['planSha256']
        year = int(plan['url'].split('/')[-1][:4])
        page = plan['page']
        path = cache/(t+'.pdf')
        length, gates, *strips = PLANS[key]
        if key == 'shanghai':
            year, page, sha = 2025, 2, CN_SHA
            path = cache/'shanghai-drs-2025.pdf'
            if fetch and not path.exists():
                import requests
                response = requests.get(CHINA, timeout=90)
                response.raise_for_status()
                if hashlib.sha256(response.content).hexdigest() != sha:
                    raise ValueError('Unexpected circuit map for Shanghai')
                path.write_bytes(response.content)
            # Control, S2 and DRS 1 fix the direction of the closed strip.
            gates = (3059, 3065, 3537)
            strips = [(384,1392,1396,1404,1405,1541), (1541,2699)]
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != sha:
            raise ValueError('Review changed plan for '+t)
        p = triangles(data, page)
        lines = [midline(p, r) for r in strips] if strips else singapore_edges(p)
        values, lengths = zip(*(stations(line, p, (*gates, *ids), key in FLAGSTAFF)
                                for line in lines))
        # Same projection as the sector and trap audit. Singapore has two
        # edges, so add measured distances before normalizing to lap length.
        metres = np.array(values)[:, -len(ids):]*length
        if len(strips) == 2 and np.ptp(metres, axis=0).max() > 1:
            raise ValueError(f'Check activation bars on {t} {metres}')
        pos = np.average(metres, axis=0, weights=lengths if not strips else None)
        assert np.all(np.diff(pos) > 0), t
        yield t, year, length, pos


def rows(path):
    with path.open(encoding='utf-8') as src:
        return list(csv.DictReader(src))


def readings(t, at, length, events, drivers):
    """Measure each switch against the fixed scene, independent of whether
    the championship used the same zone that year. Blank if no match."""
    seen = {}
    for r in events:
        if r['layout'] != t:
            continue
        delta = (int(r['start'])-at+length/2) % length - length/2
        if abs(delta) > 180:
            continue
        lap = int(r['year']), r['driver'], r['lap']
        if lap in seen:
            raise ValueError(f'Multiple switches near {t} {at} for {lap}')
        seen[lap] = delta
    shifts = {}
    for year in ('pooled', 2023, 2024, 2025):
        years = (2024, 2025) if year == 'pooled' else (year,)
        samples = [v for (y, _, _), v in seen.items() if y in years]
        if len(samples) >= 3:
            shifts[str(year)] = [round(float(np.median(samples))), len(samples)]
    for film in drivers:
        if 'wing' not in film:
            continue
        values = [v for (y, d, _), v in seen.items()
                  if (y, d) == (film['year'], film['driver'])]
        if values:
            v, = values
            shifts[str(film['year'])+film['driver']] = [round(v), 1]
    return seen, shifts


def export(cache):
    guides = read(DATA/'reference.json')
    windows = read(ROOT/'src/data/straight-zones.json')
    film = rows(DATA/'activation-signs.csv')
    spans = rows(REPORT/'wing.csv')
    drivers = read(ROOT/'src/data/onboard-sections.json')
    sources = {}
    matches = []
    by_key = {(r['layout'], int(r['order'])): r for r in film}
    assert len(by_key) == len(film)
    records = {}
    report = []
    for t, plan, length, stations_m in draws(cache):
        result = []
        sm = t == 'madrid-gp'
        video = guides[t]['year']
        assert (plan == 2026) == sm
        assert len(windows[t]['forward']) == len(stations_m)
        if not sm:
            sources[t] = []
            for event in spans:
                if event['layout'] != t:
                    continue
                gaps = (int(event['start'])-stations_m+length/2) % length - length/2
                nearest = int(np.argmin(abs(gaps)))
                gap = float(gaps[nearest])
                matches.append([t, event['year'], event['driver'], event['lap'], event['start'],
                                event['end'], round(stations_m[nearest], 2), round(gap, 2),
                                int(abs(gap) <= 180)])
        for i, (start, end) in enumerate(windows[t]['forward']):
            link = by_key.pop((t, i+1))
            assert int(link['guideYear']) == video
            assert link['stripe'] in ('visible', 'unknown')
            at = float(stations_m[i])
            if round(at, 2) != float(link['projectedM']):
                raise ValueError(f'Update the FIA activation measurement at {t} zone {i+1}')
            assert -.5 <= start-at < (2.5 if sm else 65), (t, at, start)
            data = {'at': round(at), 'stripe': link['stripe'] == 'visible'}
            for side in ('left', 'right'):
                if kind := link[side]:
                    assert kind in ('low', 'upright') and link['frameS']
                    assert link['boardConfidence'] in ('medium', 'high')
                    data[side] = kind
            # Time-aligned DRS switches relative to the plan for each
            # year, pooled 2024–25 field and named onboard lap.
            seen = []
            if not sm:
                switches, by_source = readings(t, at, length, spans, drivers[t])
                sources[t].append(by_source)
                seen = [v for (y, _, _), v in switches.items() if y == video]
                if len(seen) < 3:
                    raise ValueError('Insufficient matched Q3 switches '+t)
                q = np.percentile(seen, [25,50,75])
                data['half'] = round(start+7.5-at)
                assert by_source[str(video)] == [round(float(q[1])), len(seen)]
            result.append(data)
            # The simulated DRS actuator travels for 15 m. Report the
            # half-point as that is also the threshold on the pace chart.
            # Madrid's 2026 front/rear mode would be a different quantity.
            report.append([t, plan, video, 'SM' if sm else 'DRS',
                           BARS[t.removesuffix('-gp')][i], round(at, 2), start, end,
                           '' if sm else round(start+7.5-at, 2), len(seen),
                           *(['']*3 if sm else q.round(2).tolist()),
                           link['left'], link['right'], int(data['stripe'])])
        records[t] = {'plan': plan, 'guide': video, 'marks': result}
    assert not by_key
    assert len(matches) == len(spans)
    # A later pulse in the same zone is not a second activation line.
    # Retain unmatched switches in the audit, including ALO at Baku in 2023.
    with (REPORT/'activation-events.csv').open('w', encoding='utf-8') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow('layout year driver lap startM endM nearestLineM offsetM included'.split())
        writer.writerows(matches)
    print('Matched', sum(r[-1] for r in matches), 'of', len(matches), 'Q3 openings across all seasons')
    source_file = ROOT/'src/data/activation-readings.json'
    source_file.write_text('{\n'+',\n'.join('  '+json.dumps(k)+':'+json.dumps(v, separators=(',', ':'))
                                             for k, v in sources.items())+'\n}\n', encoding='utf-8')
    out = ROOT/'src/data/activation-marks.json'
    out.write_text('{\n'+',\n'.join('  '+json.dumps(k)+':'+json.dumps(v, separators=(',', ':'))
                                      for k, v in records.items())+'\n}\n', encoding='utf-8')
    with (REPORT/'activation-lines.csv').open('w', encoding='utf-8') as f:
        writer = csv.writer(f, lineterminator='\n')
        writer.writerow(('layout planYear guideYear system bar projectedM windowStartM windowEndM '
                         'simHalfOffsetM samples q25OffsetM medianOffsetM q75OffsetM left right stripe').split())
        writer.writerows(report)
    print(len(report), 'activation lines,', sum(row[-1] for row in report), 'observed painted stripes,',
          sum(bool(row[-i]) for row in report for i in (2, 3)), 'verified sign placements')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--fetch', action='store_true')
    args = parser.parse_args()
    if args.fetch:
        list(draws(args.cache, True))
    else:
        export(args.cache)
