"""Aggregate the fixed-path power studies with one vote per layout.

Lap statistics use the same classified samples as the car editor. Speed
evidence is a separate collection. Average the signed and absolute errors
at each gate across repeated meetings, then across gates on each layout.
The nested Pro subset of Yas Marina is excluded from both gate statistics.
"""
from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from pathlib import Path
from statistics import fmean


def read(path):
    with path.open() as f:
        return list(csv.DictReader(f))


def mean_by_track(measurements, absolute):
    layout = defaultdict(list)
    for (track, _), values in measurements.items():
        layout[track].append(fmean(map(abs, values)) if absolute else fmean(values))
    return fmean(fmean(v) for v in layout.values())


def study(report, output_only=False):
    sensors = read(report/"class-gates.csv")
    sweeps = ["output-sweep"] if output_only else ["output-sweep", "bop-test"]
    rows = []
    for name in sweeps:
        groups = defaultdict(dict)
        for row in read(report/(name+".csv")):
            key = (row["car"], row["netKw"], row.get("upper", row["netKw"]), row.get("dragArea", "1.16"), row["mu"])
            assert row["track"] not in groups[key] and None not in row
            groups[key][row["track"]] = row
        for (car, kw, upper, area, mu), table in groups.items():
            baseline = (kw, upper, area, mu) in [("127","127","0.78","1.25"), ("362","362","1.16","1.54")]
            scores = dict(sweep=name, car=car, baseline=int(baseline), netKw=kw, upper=upper,
                          dragArea=area, mu=mu, layouts=len(table))
            assert len(table) == (7 if car == "momentumFWD" else 9)
            for k in ("Fastest", "P25", "Median"):
                delta = [float(row["delta"+k+"S"]) for row in table.values()]
                scores["bias"+k+"S"] = fmean(delta)
                scores["mae"+k+"S"] = fmean(map(abs, delta))
            at_gate = defaultdict(list)
            for sensor in sensors:
                track, category = sensor["event"].split("/")
                if car != category or sensor["group"] == "P" or not sensor["medianKph"]:
                    continue
                end = sensor["end"]
                v = float(table[track][end])
                if baseline:
                    assert abs(v - float(sensor["defaultKph"])) < .001, (track, end)
                at_gate[track, end].append(v - float(sensor["medianKph"]))
            scores.update(speedLayouts=len({track for track, point in at_gate}), gates=len(at_gate),
                          samples=sum(map(len, at_gate.values())),
                          speedBias=mean_by_track(at_gate, False), speedMAE=mean_by_track(at_gate, True))
            rows.append({k: round(v, 4) if isinstance(v, float) else v for k,v in scores.items()})
    for car in ("touringRWD","momentumFWD"):
        cases = [r for r in rows if r["car"] == car]
        fixed = [r for r in cases if r["baseline"]]
        assert all({k:v for k,v in a.items() if k!="sweep"} ==
                   {k:v for k,v in fixed[0].items() if k!="sweep"} for a in fixed)
        print(car, fixed[0])
        for k in ("maeFastestS", "maeP25S", "maeMedianS", "speedMAE"):
            top = min(cases, key=lambda r:r[k])
            print(k, *(top[p] for p in ("netKw", "upper", "dragArea", "mu", "maeP25S", "speedMAE")))
    if not output_only:
        with (report/"scenario-summary.csv").open("w", newline="") as out:
            w = csv.DictWriter(out, fieldnames=rows[0].keys(), lineterminator="\n")
            w.writeheader()
            w.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", type=Path, default=Path("docs/pace"))
    parser.add_argument("--output-only", action="store_true")
    args = parser.parse_args()
    study(args.report, args.output_only)
