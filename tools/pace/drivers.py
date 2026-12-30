"""Put trace errors in context with driver-to-driver and season-to-season variation.

Only the peer baseline excludes each lap from the reference. The simulator
is a fixed choice, not re-trained in each fold. The comparison with the prior
season also uses the field unchanged. Aggregate by meeting before combining
layouts, to avoid giving Yas Marina more votes for having six laps.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from compare import grid, history, load_lap, records, reference, turning
from telemetry import save_csv


def observed(group, row=None):
    laps, signals = group
    take = slice(None) if row is None else row
    traces = {k: a[take] for k, a in signals.items() if k != "s" and len(a)}
    traces["time"] = np.asarray([float(r["lapS"]) for r in laps])[take]
    if row is None or not np.isscalar(row):
        traces = {k: np.median(a, axis=0) for k, a in traces.items()}
    return traces


def replay(lap, s, length):
    return dict(
        time=lap["time"], speed=grid(lap, "v", s, length),
        throttle=grid(lap, "th", s, length), brake=(grid(lap, "br", s, length) > 1),
        gear=grid(lap, "gear", s, length), proxy=turning(lap, s, length)
    )


def metrics(test, real):
    error = test["speed"] - real["speed"]
    t_difference = test["throttle"] - real["throttle"]
    brake = real["brake"] > .5
    full = (real["throttle"] >= 98) & ~brake
    part = ~(full | brake)
    assert all(np.any(b) for b in (brake, full, part))
    return dict(
        deltaS=test["time"] - real["time"], absLapS=abs(test["time"] - real["time"]),
        speedMAE=np.mean(abs(error)), speedBias=np.mean(error),
        speedP95=np.percentile(abs(error), 95),
        fullMAE=np.mean(abs(error[full])), brakeMAE=np.mean(abs(error[brake])),
        otherMAE=np.mean(abs(error[part])),
        throttleMAE=np.mean(abs(t_difference)),
        brakeMismatchPct=100*np.mean((test["brake"] > .5) != brake),
        gearMAE=np.mean(abs(test["gear"] - real["gear"])),
        proxyMAEdeg=np.mean(abs(test["proxy"] - real["proxy"]))
        if "proxy" in real and "proxy" in test else np.nan,
    )


def study(work, report, signals, previous):
    historical = records(report/"historical.csv")
    modern = records(report/"qualifying.csv")
    groups = {}
    for source in [historical, modern]:
        for layout, year in sorted({(r["layout"], int(r["year"])) for r in source}):
            rows = [r for r in source if r["layout"] == layout and int(r["year"]) == year]
            if source is historical:
                assert all(r["phaseM"] for r in rows)
                group = history(work, rows)
                regime = "archive"
            else:
                group = reference(signals, report, layout, year)
                regime = rows[0]["role"]
            assert len(rows) == len(group[0]) >= 4
            groups[layout, year] = (group, regime)

    comparisons = []
    summary = []
    for (layout, year), (group, regime) in sorted(groups.items()):
        laps, curves = group
        s = curves["s"][0]
        assert np.all(curves["s"] == s)
        assert len(curves["proxy"]) in [0, len(laps)]
        name = layout + "-forward-aeroFormula.json"
        length = json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())["length"]
        tests = {}
        for model, folder in [("previous", previous), ("default", work/"laps"), ("alternative", work/"fastest")]:
            path = folder/name
            if path.exists():
                tests[model] = replay(load_lap(path), s, length)
        assert {"default", "previous"} <= tests.keys()
        if (layout, year-1) in groups:
            last, _ = groups[layout, year-1]
            assert np.array_equal(last[1]["s"][0], s)
            tests["priorYear"] = observed(last)
        cases = []
        for i, lap in enumerate(laps):
            real = observed(group, i)
            tests["peers"] = observed(group, np.arange(len(laps)) != i)
            for model, test in tests.items():
                errors = metrics(test, real)
                cases.append(dict(layout=layout, year=year, group=regime,
                                  rank=lap["rank"], driver=lap["driver"], model=model, **errors))
        comparisons.extend(cases)
        for model in tests:
            subset = [row for row in cases if row["model"] == model]
            avg = {k: np.mean([row[k] for row in subset]) for k in errors}
            summary.append(dict(layout=layout, year=year, group=regime, model=model, laps=len(laps), **avg))

    assert sum(r["model"] == "peers" for r in comparisons) == len(historical)+len(modern)
    save_csv(report/"driver-errors.csv", comparisons)
    save_csv(report/"meetings.csv", summary)
    for regime in ("comparison", "new-rules", "train", "archive"):
        for model in ("previous", "default", "peers", "priorYear"):
            rows = [r for r in summary if r["group"] == regime and r["model"] == model]
            if rows:
                print(regime, model, len(rows), *(round(float(np.mean([r[k] for r in rows])), 2)
                    for k in ("absLapS", "speedMAE", "throttleMAE", "brakeMismatchPct",
                              "fullMAE", "brakeMAE", "otherMAE", "gearMAE")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=Path("docs/pace"))
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--signals", type=Path)
    args = parser.parse_args()
    study(args.workspace, args.report, args.signals or args.workspace,
          args.previous or args.workspace/"previous")
