"""Throttle ramp statistics and gear selection at the broadcast sample rate.

The reported pedal is a demand, the simulator estimates wheel effort. Compare
distributions of sustained changes rather than treating any one finite
difference as a measurement of maximum pedal speed. Keep calendar eras apart.
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from compare import load_lap
from telemetry import Feed, GROUPS, YAS, lap_channels, save_csv


def rates(traces):
    deltas = np.vstack([
        np.column_stack([np.diff(t), np.diff(x)]) for t, x in traces
    ])
    dt, pedal = deltas.T
    for sign, action in [(-1, "lift"), (1, "apply")]:
        keep = (dt > 0.12) & (dt < 0.50) & (sign * pedal > 5)
        slopes = sign * pedal[keep] / dt[keep]
        p10, p50, p90, p95, p99 = np.percentile(slopes, [10, 50, 90, 95, 99])
        yield dict(action=action, laps=len(traces), intervals=len(dt),
                   medianDtS=np.median(dt), changes=len(slopes),
                   p10=p10, median=p50, p90=p90, p95=p95, p99=p99)


def compare(work, report):
    feed = Feed(work / "raw", False)
    phases = {}
    for name in ["alignment", "era-alignment"]:
        phases.update(json.loads((report / (name + ".json")).read_bytes()))
    groups, gears = defaultdict(list), []
    for key, (layout, year) in GROUPS.items():
        lap = load_lap(work / "laps" / (layout + "-forward-aeroFormula.json"))
        road = json.loads((work / "roads" / (layout + "-forward-road.json")).read_bytes())
        L = road["length"]
        phase = phases.get(layout + ("-2026" if year == 2026 else ""), phases[layout])["phase"]
        role = "2023-24" if year < 2025 else str(year)
        t0 = np.interp(-phase, lap["s"], lap["t"], period=L)
        for source in feed.selected(key):
            ch = lap_channels(feed, source, L)
            # Replay one simulated lap from the matched line with the original
            # gaps between broadcasts. Repeat gaps if this lap takes longer.
            t = ch["time"]
            timestamps = np.r_[t[:-1], t[-1] + t]
            clock = timestamps[timestamps < lap["time"]]
            th = np.interp(t0 + clock, lap["t"], lap["th"], period=lap["time"])
            for name in ["all"] + (["yas"] if layout == YAS else []):
                groups[name, role, "qualifying"].append((t, ch["throttle"]))
                groups[name, role, "default"].append((clock, th))
            s = (ch["station"] - phase) % L
            # Gear is piecewise constant. Avoid interpolating through shifts.
            i = np.searchsorted(lap["s"], s, side="right") - 1
            mask = (ch["gear"] >= 1) & (ch["gear"] <= 8) & (t > 0) & (t < t[-1])
            actual, estimated = ch["gear"][mask], lap["gear"][i][mask]
            error = estimated - actual
            gears.append(dict(layout=layout, year=year, session=key, rank=source["rank"],
                              samples=len(actual), matchPct=100*np.mean(error==0),
                              withinOnePct=100*np.mean(abs(error)<=1),
                              mae=np.mean(abs(error)), bias=np.mean(error)))
    rows = [dict(scope=scope, era=era, trace=trace, **stats)
            for (scope, era, trace), data in sorted(groups.items())
            for stats in rates(data)]
    save_csv(report / "pedal-rates.csv", rows)
    save_csv(report / "gears.csv", gears)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=Path("docs/pace"))
    args = parser.parse_args()
    compare(args.workspace, args.report)
