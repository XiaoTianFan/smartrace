"""Infer broad parameter sensitivity on fixed Formula paths.

This is a sensitivity study over explicit ranges, not inference of a team's
specification. Re-score the same vehicles at new circuits and seasons.
"""
from __future__ import annotations

import argparse
import itertools
import json
from pathlib import Path

import numpy as np
from scipy.stats import qmc

from compare import history, records, reference
from telemetry import save_csv


# Nominal half-ranges around engineering estimates and display increments.
# The 805 kg car has a tightly specified running mass. Closed-wing CdA
# and the drag fraction removed when deployed vary independently.
SPAN = {
    "wheelPowerKw": (30, 1),
    "dragCoefficientAreaM2": (.18, .01),
    "downforceCoefficientAreaM2": (.80, .05),
    "straightDragReduction": (.05, .01),
    "frictionCoefficient": (.10, .01),
    "tireLoadSensitivity": (.025, .005),
    "maxDriveForceN": (1800, 100),
    "maxBrakeDecelMps2": (4, .5),
    "driveGripFraction": (.10, .01),
}


def plan(work, report):
    car = json.loads((work / "vehicles.json").read_bytes())["aeroFormula"]
    origin = np.array([car[k] for k in SPAN])
    margin, unit = np.array(list(SPAN.values())).T
    # 256 broad trials and 256 finer trials in the central half-range.
    trials = []
    for radius, seed in [(1., 1724), (.5, 5488)]:
        x = qmc.Sobol(d=len(SPAN), scramble=True, seed=seed).random_base2(8)
        trials.extend(np.round((origin + radius * margin * (2*x-1))/unit)*unit)
    # Test 26 simpler, more interpretable changes as well.
    compact = [origin + np.array([12*w, .05*a, .25*a, 0, .03*g, 0, 0, 0, 0])
               for w,a,g in itertools.product((-1,0,1), repeat=3) if w or a or g]
    cars = [dict(zip(SPAN, x.round(4).tolist())) for x in [origin, *trials, *compact]]
    assert len(set(tuple(r.values()) for r in cars)) == len(cars) == 539
    meetings = records(report / "qualifying.csv") + records(report / "historical.csv")
    layouts = sorted({r["layout"] for r in meetings}, key=lambda k: ("yas-marina-gp" != k, k))
    assert len(layouts) == 9
    return dict(cars=cars, layouts=layouts)


def prepare(work, report):
    directory = work / "formula"
    directory.mkdir(exist_ok=True)
    (directory/"plan.json").write_text(json.dumps(plan(work,report),separators=(",",":"))+"\n")

def scores(work, report, signals, layout, count):
    p = work / "formula"
    data = json.loads((p/(layout+".json")).read_bytes())
    n = data["n"]
    assert count == data["cars"]
    raw = np.fromfile(p/(layout+".f32"), dtype="<f4").reshape(count,2+3*n).astype(float)
    path = raw[:,2:].reshape(count,n,3)
    valid = np.isfinite(raw).all(1)
    assert valid[0] and np.sum(~valid) == data["invalid"]
    past = [r for r in records(report/"historical.csv") if r["layout"] == layout]
    current = [r for r in records(report/"qualifying.csv") if r["layout"] == layout]
    checks = {int(r["year"]):r for r in records(report/"meetings.csv")
              if r["layout"] == layout and r["model"] == "default"}
    for year in sorted(checks):
        candidates = [r for r in past if int(r["year"]) == year]
        if candidates:
            rows, ref = history(work, candidates)
            group = "archive"
        else:
            rows, ref = reference(signals,report,layout,year)
            group = rows[0]["role"]
            assert all(r["role"] == group for r in rows)
        assert all(len(points)==n and np.allclose(points,np.arange(n)*5.) for points in ref["s"])
        target = np.array([float(r["lapS"]) for r in rows])
        peak = np.array([float(r["peakKph"]) for r in rows])
        err = raw[:,0,None] - target
        # Give each driver one vote per session regardless of station count.
        delta_speed = path[:,None,:,0] - ref["speed"]
        delta_throttle = path[:,None,:,1] - ref["throttle"]
        brake = (path[:,None,:,2] > 1) != (ref["brake"] > .5)
        measurements = dict(
            absLapS=np.mean(abs(err),axis=1), absPct=100*np.mean(abs(err)/target,axis=1),
            speedMAE=np.mean(abs(delta_speed),axis=(1,2)),
            peakMAE=np.mean(abs(raw[:,1,None]-peak),axis=1),
            throttleMAE=np.mean(abs(delta_throttle),axis=(1,2)),
            brakeMismatchPct=100*np.mean(brake,axis=(1,2)),
        )
        for k in ("absLapS","speedMAE","throttleMAE","brakeMismatchPct"):
            assert abs(measurements[k][0]-float(checks[year][k])) < .002, (layout,year,k)
        assert group==checks[year]["group"]
        yield dict(layout=layout,year=year,group=group,n=len(rows)),measurements
    assert len(current)+len(past)==sum(int(row["laps"]) for row in checks.values())


def summarize(work, report, signals):
    spec = plan(work, report)
    assert spec == json.loads((work/"formula"/"plan.json").read_bytes())
    cars = spec["cars"]
    entries = [result for k in spec["layouts"] for result in scores(work,report,signals,k,len(cars))]
    sessions, values = zip(*entries)
    assert sum(s["n"] for s in sessions)==112
    a = {key: np.vstack([v[key] for v in values]) for key in values[0]}
    tags = np.array([s["group"] for s in sessions])
    layout = np.array([s["layout"] for s in sessions])
    valid = np.isfinite(a["speedMAE"]).all(axis=0)
    v = np.array([[c[k] for k in SPAN] for c in cars])
    margin = np.array([r[0] for r in SPAN.values()])
    distance = np.mean(((v-v[0])/margin)**2,axis=1)
    # A declared compromise between timing and control errors. Never
    # calibrate to 2026 or older rules. Curves are matched at fixed stations.
    cost = (.30*a["absPct"] + .40*a["speedMAE"]/10. +
            .15*a["throttleMAE"]/6. + .15*a["brakeMismatchPct"]/5.)
    prior = .12*distance

    def best(select):
        return np.argsort(np.where(valid,np.mean(cost[select],axis=0)+prior,np.inf))

    train = tags=="train"
    test = tags=="comparison"
    pooled = train | test
    assert sum(train)==4 and sum(test)==5 and sum(pooled)==9
    early = best(train)[0]
    all_venues = best(pooled)
    omitted = {l:best(pooled & (layout != l))[0] for l in set(layout[pooled])}

    def record(select, column):
        return {k:np.mean(arr[select,column]) for k,arr in a.items()}

    table = []
    for i,car in enumerate(cars):
        table.append(dict(candidate=i, valid=int(valid[i]), **car,
            effectiveOpen=car["dragCoefficientAreaM2"]*(1-car["straightDragReduction"])+
                .014*car["downforceCoefficientAreaM2"]*(1-.30),
            distance=distance[i], trainingLoss=cost[train,i].mean(),
            laterLoss=cost[test,i].mean(), pooledLoss=cost[pooled,i].mean(),
            score=cost[pooled,i].mean()+prior[i], **record(pooled,i)))
    save_csv(report/"formula-study.csv",table)
    # The 54 best scores quantify variability *within this finite screen*.
    # These are not independent draws from car-manufacturer populations.
    percentiles = []
    for scope,order in [("early",best(train)),("pooled",all_venues)]:
        for key in [*SPAN,"effectiveOpen"]:
            q = np.percentile([table[i][key] for i in order[:54]],[10,25,50,75,90])
            percentiles.append(dict(scope=scope,term=key,stock=table[0][key],
                choice=table[order[0]][key],**dict(zip(("p10","p25","median","p75","p90"),q))))
    save_csv(report/"formula-range.csv",percentiles)

    rows=[]
    for j,session in enumerate(sessions):
        for label, i in [("stock",0),("earlyFit",early),("pooledFit",all_venues[0]),
                         ("omitLayout",omitted.get(layout[j],all_venues[0]))]:
            rows.append(dict(**session, model=label, candidate=i,
                        **{k:arr[j,i] for k,arr in a.items()}))
    save_csv(report/"formula-transfer.csv",rows)
    print("Eligible",sum(valid),"early",early,"pooled",all_venues[0],"without each",omitted)
    for tag in ["train","comparison","archive","new-rules"]:
        for label in ["stock","earlyFit","pooledFit","omitLayout"]:
            compare=[r for r in rows if r["group"]==tag and r["model"]==label]
            print(tag,label,len(compare),*(round(np.mean([r[k] for r in compare]),3) for k in a))


if __name__ == "__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=Path("docs/pace"))
    ap.add_argument("--signals",type=Path)
    ap.add_argument("--prepare",action="store_true")
    args=ap.parse_args()
    if args.prepare:
        prepare(args.workspace,args.report)
    else:
        summarize(args.workspace,args.report,args.signals or args.workspace)
