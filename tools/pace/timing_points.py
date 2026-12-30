"""Compare the simulated speed at the approximate Yas timing points.

FIA lists are independently sorted in each column, with some non-finishers
missing from later columns. Keep the column positions when parsing. For GT
use only readings attached to that entry's classified lap.
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

import numpy as np
from compare import grid, load_lap, records
from reference_stats import text_reader
from telemetry import YAS, save_csv

ROOT = Path(__file__).resolve().parents[2]


def formula(read, key):
    columns = {"trap": [], "finish": [], "int1": [], "int2": []}
    starts = []
    for line in read(key).splitlines():
        if not re.match(r"^\s*\d+\s+\d+\s+", line):
            continue
        speeds = list(re.finditer(r"\b[123]\d\d\.\d\b", line))
        if not starts:
            starts = [m.start() for m in speeds]
            assert len(starts) == 4
        for m in speeds:
            j = int(np.argmin(abs(np.asarray(starts) - m.start())))
            assert abs(starts[j] - m.start()) < 4
            columns[list(columns)[j]].append(float(m[0]))
    expected = 22 if "2026" in key else 20
    for name, v in columns.items():
        missing = int(name == "finish" and key in ("yas2024R", "yas2026R")
                      or name == "int2" and key == "yas2026R")
        assert len(v) == expected - missing and v == sorted(v, reverse=True), (key, name)
    return columns


def run(work, report, sheets, fetch):
    read = text_reader(report, sheets, fetch)
    road = json.loads((work / "roads" / (YAS + "-forward-road.json")).read_bytes())
    length = road["length"]
    from timing_maps import KEYS, registrations
    maps=registrations(report)
    # Use the projected timing markers rather than distances to a nominal
    # apex. The trap on both diagrams is labelled 150 m before T6.
    where={k:int(maps[YAS][k]) for k in KEYS}
    newer={k:int(maps[YAS+"-2026"][k]) for k in KEYS}
    urls=json.loads((report/"sources.json").read_bytes())
    client = {"station": where, "station2026": newer, "sessions": {}, "links":{}}
    rows = []
    formula_lap, gt_lap = [
        load_lap(work / "laps" / (YAS + "-forward-" + car + ".json"))
        for car in ("aeroFormula", "touringRWD")
    ]

    def summarize(key, columns, lap, publish=True):
        entries = {}
        stations=newer if key.startswith("yas2026") else where
        for name in stations:
            if name not in columns:
                continue
            d = stations[name]
            current = grid(lap, "v", d, length)
            envelope = grid(lap, "v", d + np.arange(-40, 41), length)
            field = columns[name]
            q1, median, q3 = np.percentile(field, [25, 50, 75])
            rows.append(dict(sample=key, point=name, n=len(field), stationM=d,
                             p25=q1, median=median, p75=q3, fastest=max(field),
                             default=current, delta=current-median,
                             nearMin=min(envelope), nearMax=max(envelope)))
            entries[name] = [len(field), round(float(median), 3), max(field)]
        if publish:
            client["sessions"][key] = entries

    for year in range(2023, 2027):
        for session in "QR":
            key = f"yas{year}{session}"
            summarize(key, formula(read, key), formula_lap)
            client["links"][key] = urls[key]
    gt = [r for r in records(report/"production-sectors.csv") if r["layout"] == YAS]
    assert len(gt) == 69
    for name, selection in [("GT3", gt), ("AMG", [r for r in gt if r["amg"]=="True"]),
                             ("P", [r for r in gt if r["group"]=="P"])]:
        # Top speed has no independently confirmed station on the GT sheet.
        summarize(name, {k: [float(r[k]) for r in selection] for k in ("int1", "int2")},
                  gt_lap, name == "GT3")
    save_csv(report/"yas-speeds.csv", rows)
    if report.resolve() == ROOT/"docs/pace":
        (ROOT/"src/data/timing-points.json").write_text(
            json.dumps(client, separators=(",", ":"))+"\n"
        )


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=ROOT/"docs/pace")
    ap.add_argument("--sheets", type=Path)
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args()
    run(args.workspace, args.report, args.sheets or args.workspace/"research", args.fetch)
