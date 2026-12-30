"""Distinguish a driver's own lap from other drivers and later seasons.

The source guide for each later meeting is set by calendar order, never
by whichever model agrees best with those laps. Recompute at fixed study
stations and do not alter any controls, shift traces or match by time.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from compare import history, load_lap, records, reference
from drivers import metrics, observed, replay
from film import read_labels
from film_score import test as grade_lane
from telemetry import save_csv

ERRORS = ("absLapS", "speedMAE", "throttleMAE", "brakeMismatchPct", "brakeMAE", "gearMAE")


def study(work, report, signals):
    sources = {}
    for key, frames in read_labels(report).items():
        h = frames[0]
        if h["role"] == "guide":
            sources.setdefault(h["layout"], []).append((int(h["year"]), h["driver"], key))
    assert len(sources) == 9 and sum(map(len, sources.values())) == 10
    controls = records(report/"driver-fits.csv")
    applied = {r["clip"]: r for r in controls if r["variant"] == "fit"}
    fields = records(report/"driver-errors.csv")
    # Two guides use single archive onboards outside the 112-lap master
    # comparison. Include complete dry Q3 cohorts for this experiment only.
    extra = records(report/"guide-fields.csv")
    assert len(extra)==12
    historical = records(report/"historical.csv") + extra
    modern = records(report/"qualifying.csv")
    labels = {(r[0]["layout"], int(r[0]["year"]), r[0]["driver"]): r
              for r in read_labels(report).values()}
    assert len(labels) == 23
    details = []
    for layout, year in sorted({(r["layout"], int(r["year"])) for r in historical+modern}):
        days = [g for g in sources[layout] if g[0] <= year]
        if not days:
            continue
        start, driver, clip = max(days)
        matched = [r for r in historical if r["layout"] == layout and int(r["year"]) == year]
        group = history(work, matched) if matched else reference(signals, report, layout, year)
        laps, curves = group
        file = layout + "-forward-aeroFormula.json"
        road = json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())
        routes = dict(default=load_lap(work/"laps"/file),
                      guide=load_lap(work/"fits"/f"{start}-{driver}"/file))
        assert abs(float(applied[clip]["seconds"]) - routes["guide"]["time"]) < .00001
        predictions = {k:replay(lap, curves["s"][0], road["length"]) for k, lap in routes.items()}
        for i, lap in enumerate(laps):
            base = [r for r in fields if r["layout"] == layout and int(r["year"]) == year
                     and r["driver"] == lap["driver"] and r["model"] == "default"]
            assert len(base) == int(lap not in extra)
            if start == year:
                category = "fitted" if driver == lap["driver"] else "otherDriver"
            else:
                category = "later2026" if year == 2026 else "later2025" if year == 2025 else "later"
            actual = observed(group,i)
            film = labels.get((layout, year, lap["driver"]))
            for k, trace in predictions.items():
                differences = metrics(trace,actual)
                if k == "default" and base:
                    assert all(abs(differences[n]-float(base[0][n]))<.001 for n in ERRORS)
                lane = grade_lane(routes[k], road, film) if film else {}
                details.append(dict(layout=layout,year=year,driver=lap["driver"],group=category,
                    fitClip=clip,sourceYear=start,sourceDriver=driver,model=k,
                    **{n:differences[n] for n in ERRORS},
                    frames=lane.get("frames",0),correct=lane.get("correctBand",0)))
    save_csv(report/"driver-transfer.csv",details)
    summary = []
    for label in ("fitted", "otherDriver", "later", "later2025", "later2026"):
        for name in ("default", "guide"):
            rows = [r for r in details if r["model"]==name and r["group"]==label]
            if not rows:
                continue
            meetings = sorted({(r["layout"], r["year"]) for r in rows})
            errors = {}
            for key in ERRORS:
                avg = [np.mean([r[key] for r in rows if (r["layout"],r["year"])==case])
                       for case in meetings]
                errors[key] = np.mean(avg)
            summary.append(dict(group=label,model=name,meetings=len(meetings),laps=len(rows),
                **errors,frames=sum(r["frames"] for r in rows),correct=sum(r["correct"] for r in rows)))
            print(label, name, len(meetings), len(rows), *(round(v,3) for v in errors.values()),
                  summary[-1]["correct"],summary[-1]["frames"])
    for counter, n in [("fitted",10),("later2025",22),("later2026",22)]:
        assert sum(r["group"]==counter for r in details)==2*n
    save_csv(report/"driver-summary.csv",summary)


if __name__ == "__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    cli.add_argument("--report",type=Path,default=Path("docs/pace"))
    cli.add_argument("--signals",type=Path)
    args=cli.parse_args()
    study(args.workspace,args.report,args.signals or args.workspace)
