"""Prepare an offline demonstration of what the public line controls can fit.

Only training laps from onboards.json are eligible. Never publish the source
feeds. A fit changes section sliders in a copy of the chosen Formula setup,
never simulated speeds, physics coefficients or the spline control polygon.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from film import INPUT, LABELS, REPORT, Feed, FilmArchive, channels, read_labels
from steering import observations
from telemetry import braking


def brake_targets(ch, turns, length):
    events = {}
    for event in braking(ch):
        slow = np.argmin(abs(ch["track"] - event["station"]))
        end = ch["time"][slow] - event["releaseBeforeMin"]
        release = np.interp(end, ch["time"], ch["station"])
        label = event["station"] + 0.5 * (release - ch["station"][slow])
        gaps = {
            k: abs((s - label + length / 2) % length - length / 2)
            for k, s in turns.items()
        }
        key = min(gaps, key=gaps.get)
        if gaps[key] > 90:
            continue
        drop = event["approachKph"] - event["minKph"]
        previous = events.get("T" + key)
        if previous and previous["drop"] >= drop:
            continue
        events["T" + key] = dict(
            drop=drop,
            **{
                k: round(float(event[k]), 3)
                for k in (
                    "onset",
                    "lead",
                    "approachKph",
                    "minKph",
                    "brakeSeconds",
                    "releaseBeforeMin",
                    "recovery",
                )
                if np.isfinite(event[k])
            },
        )
    return events


def prepare(work, report):
    clips = json.loads(INPUT.read_bytes())
    labels = read_labels(report)
    angles = observations(report)
    target = work / "drivers"
    target.mkdir(exist_ok=True)
    feed, archive = Feed(work / "raw", False), FilmArchive(work, False)
    for key, clip in clips.items():
        if clip["role"] != "guide":
            continue
        ch, L, phase, corners = channels(key, clip, work, feed, archive, timing_report=report)
        ch["track"] = (ch["station"] - phase) % L
        # One phase per lap, no corner shifts. The independent 2019 clock
        # is based on the registered finish since the broadcast XY failed.
        station = np.arange(0, L, 5)
        trace = np.array(
            [
                np.interp(station, ch["track"], ch[k], period=L)
                for k in ["speed", "throttle", "brake"]
            ]
        ).T
        wheel = []
        if key in angles:
            _, s, theta = angles[key]
            wheel = [[float(x), float(w)] for x, w in zip(s, theta) if np.isfinite(w)]
        sample = {
            "layout": clip["layout"],
            "key": key,
            "year": clip["year"],
            "driver": clip["driver"],
            "time": ch["time"][-1],
            "phase": round(float(phase), 3),
            "length": L,
            "trace": np.round(trace, 3).tolist(),
            "stops": brake_targets(ch, corners, L),
            "lanes": [
                [float(row["stationM"]), LABELS[row["lane"]]] for row in labels[key]
            ],
            "wheel": wheel,
        }
        (target / (key + ".json")).write_text(
            json.dumps(sample, allow_nan=False, separators=(",", ":")) + "\n"
        )
        print(key, len(trace), len(sample["stops"]), len(wheel), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    p.add_argument("--report", type=Path, default=REPORT)
    args = p.parse_args()
    prepare(args.workspace, args.report)
