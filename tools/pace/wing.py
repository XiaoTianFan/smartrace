"""Build the Formula wing schedule from observed activations or track geometry.

Run after telemetry.py. Rerun scripts/pace-input.ts with the resulting JSON.
The fallback is a simulated low-drag opportunity, not a claim of a sanctioned zone.
"""

from __future__ import annotations
import argparse
import csv
import json
from pathlib import Path
from collections import defaultdict

import numpy as np
from scipy.ndimage import gaussian_filter1d, binary_closing


def spans(on):
    if np.all(on) or not np.any(on):
        return []
    start = np.where(on & ~np.roll(on, 1))[0]
    end = np.where(~on & np.roll(on, 1))[0]
    if end[0] < start[0]:
        end = np.roll(end, -1)
    return list(zip(start, end))


# Zone 1 moved upstream in 2025 on two layouts. The old line stations are
# the registered 2025 bars plus the published 75 m change. Keep each
# driver's delay from the sign and the actual closure at the braking zone.
# The original switch events are preserved in wing.csv. See the pairs of
# FIA plans in docs/reference/markers.md.
MOVED_STARTS = {
    ('miami-gp', '2024'): (2339, 30 - 105),     # after turn 9
    ('shanghai-gp', '2024'): (4047, 375 - 450), # after turn 13
}


def measured(rows, n):
    """Lap-majority DRS signal, with the seam fragments rejoined before counting."""
    grid = np.arange(n)
    totals = np.zeros(n)
    laps = set()
    for r in rows:
        laps.add((r["session"], r["rank"]))
        a, b = float(r["start"]), float(r["end"])
        moved = MOVED_STARTS.get((r["layout"], r.get("year")))
        if moved and abs(a - moved[0]) < 180:
            a += moved[1]
        totals += ((grid - a) % n) < ((b - a) % n)
    return [(a, b) for a, b in spans(totals > len(laps) / 2) if (b - a) % n >= 200]


def inferred(road):
    """Require a sustained straight with clear approach and braking reserve."""
    n = len(road)
    heading = road[:, 8] - 1j * road[:, 7]
    heading = gaussian_filter1d(heading, 10, mode="wrap")
    k = np.angle(np.roll(heading, -1) / np.roll(heading, 1)) / 2
    # Real activations in the sample include shallow bends. Join short trace
    # irregularities only where their bend radius still exceeds 130 m.
    free = np.abs(k) < 1 / 370
    free = binary_closing(np.tile(free, 3), np.ones(28))[n : 2 * n] & (np.abs(k) < 1 / 130)
    areas = []
    for i, j in spans(free):
        span = (j - i) % n
        if span < 430:
            continue
        offset = min(135, round(span * 0.16))
        tail = 90
        areas.append(((i + offset) % n, (j - tail) % n))
    return sorted(areas, key=lambda p: (p[1] - p[0]) % n, reverse=True)[:3]


# FIA event notes in docs/pace/sources.json (histYas/Tur/Hok/Sep/Por).
# Activation is the published distance relative to a mapped corner. Closure
# is an estimated braking reserve upstream of the next braking corner.
PUBLISHED = {
    "yas-marina-gp-2009": [(7, 270, 8, 121), (9, 165, 11, 121)],
    "istanbul-gp": [(11, -82, 12, 145), (14, 69, 1, 144)],
    "hockenheim-gp": [(1, 60, 2, 110), (4, 140, 6, 137)],
    "sepang-gp": [(14, 104, 15, 150), (15, 28, 1, 175)],
    "portimao-gp": [(4, 180, 5, 132), (15, 245, 1, 119)],
}


def published(source):
    s = {c["id"]: c["apexM"] for c in source["corners"]}
    return [
        (s[f"T{i}"] + offset, s[f"T{j}"] - braking)
        for i, offset, j, braking in PUBLISHED[source["track"]]
    ]


def schedules(work):
    rows = defaultdict(list)
    original=work/'wing.csv'
    if not original.exists():
        original=Path(__file__).resolve().parents[2]/'docs/pace/season26/previous-wing.csv'
    with original.open() as f:
        for r in csv.DictReader(f):
            rows[r["layout"]].append(r)
    source=Path(__file__).resolve().parents[2]
    pack=source/'data-sources'/'season26'
    layouts=json.loads((pack/'calendar.json').read_bytes())['layouts']
    gates=defaultdict(dict)
    with (pack/'activation-signs.csv').open() as f:
        for r in csv.DictReader(f):
            gates[r['layout']][int(r['order'])]=float(r['projectedM'])
    with (source/'docs/pace/season26/wing.csv').open() as f:
        for r in csv.DictReader(f):
            if int(r['year']) in (2024,2025) and r['layout'] in layouts:
                rows[r['layout']].append(r)
    windows = {}
    for path in sorted((work / "roads").glob("*-road.json")):
        source = json.loads(path.read_bytes())
        key = source["track"]
        direction = source["direction"]
        a = np.asarray(source["road"])
        measured_laps = rows[key] if direction == "forward" else []
        if measured_laps:
            segments = measured(measured_laps, len(a))
            if key in layouts:
                # The binary feed records no intermediate flap angles.
                # Align its leading edge with the midpoint of the 15 m
                # simulated ramp. Finish closing by the measured end to
                # keep full downforce available under braking.
                segments = [((s - 7.5) % len(a), e) for s, e in segments]
        elif key in layouts and direction == 'forward':
            # Madrid opened after the end of DRS. Keep the observed road
            # openings as a proxy for the DRS-era simulation.
            if key!='madrid-gp':
                raise ValueError('Missing dry qualifying reference: '+key)
            segments=json.loads((pack/(key+'.json')).read_bytes())['zones']
        elif key in PUBLISHED and direction == "forward":
            segments = published(source)
        else:
            segments = inferred(a)
        # Ignore sub-5 m precision at both the measured and inferred boundaries.
        zones = sorted(
            [[int(round(s / 5) * 5) % len(a), int(round(e / 5) * 5) % len(a)] for s, e in segments]
        )
        if key in layouts and direction == 'forward':
            # Observed switch times have sampling error. Keep individual
            # readings intact but the simulated wing cannot start moving
            # before the measured line, even after rounding to 5 m.
            if len(gates[key])!=len(zones):
                raise ValueError('Check activation count for '+key)
            for i,zone in enumerate(zones,1):
                first=round(gates[key][i])
                if abs(zone[0]-first)>80:
                    raise ValueError('Check activation registration for '+key)
                zone[0]=max(zone[0],((first+4)//5)*5)
        windows.setdefault(key, {})[direction] = zones
    return windows


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--output", type=Path, default=Path("src/data/straight-zones.json"))
    args = ap.parse_args()
    windows = schedules(args.workspace)
    args.output.write_text(
        "{\n"
        + ",\n".join("  " + json.dumps(k) + ": " + json.dumps(v) for k, v in windows.items())
        + "\n}\n"
    )
