"""Cross-check the selected timings against an independent classification audit.

The digest for each event comes from its official Formula 1 classification.
For each selected car take its Q2 or Q3 column in integer milliseconds.
Sort the (segment, car number, milliseconds) triples numerically and join
as ASCII CSV with no header, one LF per line including the final one.
The offline check uses the archived OpenF1 session_result feed to verify
those digests. The separate lap packets supply the telemetry clock.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path

from second import REPORT, rows, sample_set


def check(raw: Path, audit: Path):
    selected = defaultdict(list)
    for r in rows('laps.csv'):
        key = (r['layout'], r['year'])
        selected[key].append((int(r['session']), 3, int(r['number']), float(r['lapS'])))
    for layout, year, _, lap in sample_set(raw):
        selected[layout, str(year)].append(
            (lap['session_key'], 2, lap['driver_number'], lap['lap_duration']))

    totals = []
    with audit.open() as f:
        checks = list(csv.DictReader(f))
    for entry in checks:
        key = entry['layout'], entry['year']
        event = selected.pop(key)
        session, = {r[0] for r in event}
        official = json.loads((raw / f'session_result-{session}.json').read_bytes())
        by_car = {r['driver_number']: r['duration'] for r in official}
        if len(official) != len(by_car):
            raise ValueError(f'Duplicate car at {key}')
        classified = []
        deltas = {2: [], 3: []}
        for _, segment, car, lap in event:
            ms = round(by_car[car][segment - 1] * 1000)
            classified.append((segment, car, ms))
            difference = abs(round(lap * 1000) - ms)
            deltas[segment].append(difference)
            if difference:
                print(*key, 'Q' + str(segment), car, 'lap', lap, 'classification', ms / 1000)
        data = ''.join(f'{s},{car},{ms}\n' for s, car, ms in sorted(classified))
        if hashlib.sha256(data.encode('ascii')).hexdigest() != entry['classificationSha256']:
            raise ValueError(f'Classification differs from {entry["officialClassification"]}')
        summary = dict(q2Selected=len(deltas[2]), q2Exact=deltas[2].count(0),
                       q3Accepted=len(deltas[3]), q3Exact=deltas[3].count(0),
                       largestDifferenceMs=max(deltas[2] + deltas[3]))
        if any(value != int(entry[k]) for k, value in summary.items()):
            raise ValueError(f'Lap-channel timing mismatch at {key}')
        totals.append(summary)
    if selected:
        raise ValueError(f'Unverified meetings {list(selected)}')
    for s, field in [(2, 'q2Selected'), (3, 'q3Accepted')]:
        print('Q' + str(s), sum(v[f'q{s}Exact'] for v in totals),
              'exact matches of', sum(v[field] for v in totals))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw', type=Path)
    parser.add_argument('--audit', type=Path, default=REPORT / 'classification-audit.csv')
    args = parser.parse_args()
    check(args.raw, args.audit)
