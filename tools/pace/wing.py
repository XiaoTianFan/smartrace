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


def measured(rows, n):
    """Lap-majority DRS signal, with the seam fragments rejoined before counting."""
    grid = np.arange(n)
    totals = np.zeros(n)
    laps = set()
    for r in rows:
        laps.add((r["session"], r["rank"]))
        a, b = float(r["start"]), float(r["end"])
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
    with (work / "wing.csv").open() as f:
        for r in csv.DictReader(f):
            rows[r["layout"]].append(r)
    windows = {}
    for path in sorted((work / "roads").glob("*-road.json")):
        source = json.loads(path.read_bytes())
        key = source["track"]
        direction = source["direction"]
        a = np.asarray(source["road"])
        measured_laps = rows[key] if direction == "forward" else []
        if measured_laps:
            segments = measured(measured_laps, len(a))
        elif key in PUBLISHED and direction == "forward":
            segments = published(source)
        else:
            segments = inferred(a)
        # Ignore sub-5 m precision at both the measured and inferred boundaries.
        zones = sorted(
            [[int(round(s / 5) * 5) % len(a), int(round(e / 5) * 5) % len(a)] for s, e in segments]
        )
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
