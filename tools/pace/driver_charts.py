"""Summarize the named onboards separately from the multi-driver quartiles.

Only rounded section summaries and matched events enter the optional chart.
The 2025 comparison and 2026 rules-change laps never enter driver_inputs.
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from driver_inputs import brake_targets
from film import INPUT, ROOT, Feed, FilmArchive, channels


def summarize(ch, length, phase, corners, year, *, omit_terminal=False):
    n = round(length / 20)
    s = ch["track"] = (ch["station"] - phase) % length
    bins = (np.arange(n)[:, None] + (np.arange(20) - 9.5) / 20) * length / n

    # Registered calendar laps include both gates. At the seam, prefer
    # the opening sample just as in the field profile and the 5 m fit.
    span = slice(None, -1 if omit_terminal else None)
    if omit_terminal:
        assert np.isclose(ch["station"][-1] - ch["station"][0], length)

    def at(name):
        return np.interp(bins, s[span], ch[name][span], period=length)

    values = {
        "speed": at("speed").mean(axis=1),
        "gear": np.median(at("gear"), axis=1),
        "braking": 100 * (at("brake") > 0.5).mean(axis=1),
        "throttle": at("throttle").mean(axis=1),
    }
    if year < 2026:
        values["wing"] = 100 * (at("open") > .5).mean(axis=1)
        assert 5 < np.mean(values["wing"]) < 60
    if not all(np.all(np.isfinite(v)) and np.min(v) >= 0 for v in values.values()):
        raise ValueError("Review section values")
    if np.min(values["gear"]) < 1 or np.max(values["gear"]) > 8:
        raise ValueError("Missing gear data")
    stops = brake_targets(ch, corners, length)
    for event in stops.values():
        event.pop("drop")
        event.update(n=1, returns=int("recovery" in event))
    return {
        "seconds": round(float(ch["time"][-1]), 3),
        "stops": stops,
        **{k: np.rint(v).astype(int).tolist() for k, v in values.items()},
    }


def create(work, dest):
    feed, archive = Feed(work / "raw", False), FilmArchive(work, False)
    results = defaultdict(list)
    for key, clip in json.loads(INPUT.read_bytes()).items():
        ch, L, phase, corners = channels(key, clip, work, feed, archive, timing_report=ROOT/"docs/pace")
        stats = summarize(ch, L, phase, corners, clip["year"])
        meta = {k: clip[k] for k in ("year", "driver", "role")}
        results[clip["layout"]].append({**meta, "archive":isinstance(clip["event"],str), **stats})
        print(key, stats["seconds"], len(stats["stops"]), flush=True)
    dest.write_text(json.dumps(results, separators=(",", ":"), allow_nan=False) + "\n")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    p.add_argument(
        "--output", type=Path, default=ROOT / "src/data/onboard-sections.json"
    )
    args = p.parse_args()
    create(args.workspace, args.output)
