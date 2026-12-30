"""Screen nearby specifications, then test their transfer across circuits.

No linear response assumption. All parameter combinations are evaluated
by the live speed solver. Keep the selected line fixed in this experiment.
"""
from __future__ import annotations

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.stats import qmc


GT = "touringRWD"
CUP = "momentumFWD"
COLUMNS = ["wheelPowerKw", "dragCoefficientAreaM2", "frictionCoefficient",
           "downforceCoefficientAreaM2", "maxDriveForceN", "driveGripFraction"]
# Bounds are a sensitivity study, not a joint confidence region. Use fixed
# physical limits for an independently restricted car and a single-make Cup.
RANGES = {
    GT: ([338, 1.10, 1.50, 2.35, 9800, .92], [368, 1.26, 1.60, 3.05, 12400, .99]),
    CUP: ([121, .72, 1.22, .00, 6800, .92], [131, .84, 1.30, .15, 8000, .99]),
}
BASES = {
    GT: [362, 1.16, 1.54, 2.65, 11700, .97],
    CUP: [127, .78, 1.25, .08, 7500, .97],
}


def choices(car):
    # Low discrepancy design, plus a compact interpretable set holding
    # everything fixed except wheel output, drag area and friction.
    matrix = qmc.scale(qmc.Sobol(d=6, scramble=True, seed=3120).random_base2(6), *RANGES[car])
    cases = []
    for x in matrix:
        cases.append([int(round(x[0])), *np.round(x[1:4], 2), int(round(x[4], -2)), round(x[5], 2)])
    kw, cd, mu = (([342,348,354,360], [1.12,1.16,1.20], [1.54,1.56]) if car == GT
                  else ([123,125,127,129], [.76,.78,.80], [1.24,1.25]))
    cases.extend([p,a,f,*BASES[car][3:]] for p in kw for a in cd for f in mu)
    cases.append(BASES[car])
    return [dict(zip(COLUMNS, v)) for v in cases]


def prepare(work):
    plans = {car:choices(car) for car in RANGES}
    (work/"scenarios.json").write_text(json.dumps(plans, indent=1)+"\n")


def penalty(x):
    """Smooth absolute loss, quadratic close to zero."""
    return 2*(np.hypot(1, x)-1)


def read(path):
    with path.open() as f:
        return list(csv.DictReader(f))


def export(path, rows):
    with path.open("w", newline="") as f:
        writer = csv.DictWriter(f, rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        for row in rows:
            writer.writerow({k: round(v,5) if isinstance(v, (float, np.floating)) else v for k,v in row.items()})


def summarize(work, report):
    cars = json.loads((work/"scenarios.json").read_text())
    fields = json.loads(Path("src/data/qualifying.json").read_text())
    sweep = read(work/"car-grid.csv")
    groups = defaultdict(lambda: defaultdict(list))
    for r in read(report/"class-gates.csv"):
        if not r["medianKph"] or r["group"] == "P":
            continue
        track, car = r["event"].split("/")
        groups[car, track][r["end"]].append(float(r["medianKph"]))
    measured = json.loads((work/"vehicles.json").read_text())
    results, held = [], []
    for car in (CUP, GT):
        base = {k:measured[car][k] for k in COLUMNS}
        candidates = [base]+cars[car]
        v = np.asarray([[p[k] for k in COLUMNS] for p in candidates])
        # Half-range is a rough scale, not a statistical standard deviation.
        scale = .5*np.ptp(np.array(RANGES[car]), axis=0)
        distance = np.mean(((v-np.array(BASES[car]))/scale)**2, axis=1)
        layouts = sorted(k.split("/")[0] for k in fields if k.endswith("/"+car))
        n, m = len(candidates), len(layouts)
        times, readings = np.zeros((n,m)), np.zeros((n,m))
        gate_errors = np.zeros((n,m))
        speeds = np.zeros((n,m),bool)
        fastest, quarter, center = [], [], []
        for j, layout in enumerate(layouts):
            low, p25, med = fields[layout+"/"+car]["lapS"][:3]
            fastest.append(low)
            quarter.append(p25)
            center.append(med)
            inputs = [q for q in sweep if q["car"]==car and q["layout"]==layout]
            assert [int(q["test"]) for q in inputs] == list(range(n)), layout
            for i, r in enumerate(inputs):
                times[i,j] = float(r["time"])
                if groups[car,layout]:
                    speeds[i,j] = True
                    losses, errors = [], []
                    for gate, target in groups[car,layout].items():
                        error = float(r[gate])-np.asarray(target)
                        errors.append(np.mean(abs(error)))
                        losses.append(np.mean(penalty(error/6)))
                    readings[i,j] = np.mean(losses)
                    gate_errors[i,j] = np.mean(errors)
        # Time, fixed-gate speeds and an explicit pull toward the physical
        # estimate. Each layout contributes once for time and at most half
        # a vote for speeds. Cup has speed samples at just one layout.
        d0, d25, d50 = times-fastest, times-quarter, times-center
        time_loss = .5*(penalty(100*d0/fastest)+penalty(100*d25/quarter))
        training = time_loss + .5*readings
        prior = .2*distance
        score = np.mean(training, axis=1)+prior
        winner = int(np.argmin(score))

        def overview(i, label):
            sel = (i,np.arange(m))
            return dict(car=car, candidate=label, **(candidates[int(i)] if np.isscalar(i) else dict.fromkeys(COLUMNS)),
                        distance=np.mean(distance[i]), timeLoss=np.mean(time_loss[sel]),
                        speedLoss=np.mean(readings[sel][speeds[sel]]),
                        fastMAE=np.mean(abs(d0[sel])), p25MAE=np.mean(abs(d25[sel])),
                        medMAE=np.mean(abs(d50[sel])), speedMAE=np.mean(gate_errors[sel][speeds[sel]]),
                        score=np.mean(training[sel])+np.mean(prior[i]))

        for i in range(n):
            results.append(overview(i, i))
        # Compare several predeclared priorities to keep the choice visible.
        for label, weight in (("lapOnly",0), ("combined",.5), ("moreSpeed",1)):
            loss = time_loss+weight*readings
            best = int(np.argmin(loss.mean(axis=1)+prior))
            selected = np.argmin((loss.sum(axis=1)[:,None]-loss)/(m-1)+prior[:,None],axis=0)
            print(car, label, "in sample", best, "without each track", selected)
            results.append(overview(selected, label+"Transfer"))
            for j, layout in enumerate(layouts):
                i=int(selected[j])
                held.append(dict(car=car, priority=label, omitted=layout, winner=best, tested=i,
                              stockFastest=d0[0,j], testedFastest=d0[i,j], stockP25=d25[0,j], testedP25=d25[i,j],
                              stockSpeed=gate_errors[0,j] if speeds[0,j] else None,
                              testedSpeed=gate_errors[i,j] if speeds[i,j] else None))
        print(car, "base",overview(0,0),"best",overview(winner,winner))
    export(report/"car-study.csv", results)
    export(report/"car-transfer.csv", held)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--prepare", action="store_true")
    args = ap.parse_args()
    if args.prepare:
        prepare(args.workspace)
    else:
        summarize(args.workspace, args.report)
