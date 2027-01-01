"""Build the optimizer's only road-use schedule, from onboard labels.

Fit one signed classifier per omitted circuit. Old and new Yas Marina are
one venue for cross-validation. Predictions at reverse tracks are evaluated
in their own travel order, with the normal and width sides reversed.
"""

import argparse
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json

import numpy as np

from film import LABELS, REPORT, ROOT, coalesce, direct, read_labels
from telemetry import save_csv
from transfer import MARGIN, classify, consensus, features, fit


def venue(layout):
    return layout.removesuffix("-2009")


def warm_controls(work,road,car):
    """Reuse only the geometry-only initializer. Match the solver's full
    input stamp, including the precise neutral vehicle width and road bytes.
    Labels and timed control vectors never become classifier features.
    """
    vehicle="aeroFormula"
    name, direction = road["track"], road["direction"]
    path=work/"solutions"/f"{name}-{direction}-{vehicle}.json"
    if not path.is_file():
        return None
    saved=json.loads(path.read_bytes())
    priors=json.loads((ROOT/"docs/pace/priors.json").read_bytes())
    priors["wheel"]=json.loads((ROOT/"docs/pace/wheel-prior.json").read_bytes())
    effective={**car,**road.get("effective",{}).get(vehicle,{})}
    if effective["widthM"] != car["widthM"]:
        return None
    identity=sha256((Path(__file__).with_name("solve.py")).read_bytes())
    identity.update(json.dumps([road,effective,priors,saved.get("guidance"),5.65,.325],sort_keys=True).encode())
    if saved.get("inputs") != identity.hexdigest():
        return None
    warm=np.asarray(saved.get("warm",()),float)
    if warm.shape!=(int(np.ceil(road["length"]/5.65)),) or not np.isfinite(warm).all():
        return None
    return warm


def schedule(work, report, reuse=False):
    labels = read_labels(report)
    grouped = defaultdict(list)
    for rows in labels.values():
        if rows[0]["role"] == "guide":
            grouped[rows[0]["layout"]].append(rows)
    blocks = {}
    car = json.loads((work / "vehicles.json").read_bytes())["aeroFormula"]
    reused=0
    for path in sorted((work / "roads").glob("*-road.json")):
        data = json.loads(path.read_bytes())
        name = data["track"]
        direction = data["direction"]
        warm=warm_controls(work,data,car) if reuse else None
        reused+=warm is not None
        X = features(data, car, warm)
        blocks[name, direction] = X, data["length"]

    if reuse:
        print("Reused",reused,"of",len(blocks),"verified curvature initializations",flush=True)

    def inputs(rows):
        X, L = blocks[rows[0]["layout"], "forward"]
        idx = np.rint(np.array([float(r["stationM"]) for r in rows]) / 5).astype(
            int
        ) % len(X)
        y = np.asarray([LABELS[r["lane"]] for r in rows])
        return X[idx], y

    def compare(model, films, hold, trained):
        for key, rows in films.items():
            if venue(rows[0]["layout"]) != hold:
                continue
            X, lanes = inputs(rows)
            target = np.sign(lanes)
            logits = X @ model.side
            pred = classify(X, model)
            for margin in (0, MARGIN):
                use = (target != 0) & (np.abs(logits) >= margin)
                hit = (target * logits > 0) & use
                yield dict(
                    venue=hold,
                    trainingVenues=trained,
                    clip=key,
                    role=rows[0]["role"],
                    margin=margin,
                    labelledSides=np.count_nonzero(target),
                    edgeVotes=np.count_nonzero(abs(pred) == 2),
                    edgeMatches=np.count_nonzero(
                        (abs(pred) == 2) & (pred == lanes)
                    ),
                    middleVotes=np.count_nonzero(pred == 0),
                    middleMatches=np.count_nonzero((pred == 0) & (lanes == 0)),
                    eligible=use.sum(),
                    matched=hit.sum(),
                    matchPct=100 * hit.sum() / max(1, use.sum()),
                    coveragePct=100 * use.sum() / np.count_nonzero(target),
                )

    fits = {}
    folds = []
    venues = sorted({venue(name) for name in grouped})
    for hold in venues:
        other = [
            inputs(t)
            for name, clips in grouped.items()
            if venue(name) != hold
            for t in clips
        ]
        model = fit(*(np.concatenate(col) for col in zip(*other)))
        fits[hold] = model
        folds.extend(compare(model, labels, hold, len(venues)-1))
    save_csv(report / "onboard-transfer.csv", folds)
    # The original catalogue retains its published leave-one-out ensemble.
    # Fit a second ensemble on the expanded *guide* set for new hypothetical
    # reverse laps. No validation clip may become a source of training labels.
    extra = defaultdict(list)
    if (report/'season26/onboards.csv').is_file():
        calendar=read_labels(report/'season26')
        for rows in calendar.values():
            if rows[0]['role']=='guide':
                extra[rows[0]['layout']].append(rows)
    expanded=[]
    if extra:
        all_rows={**grouped,**extra}
        cached={name:[inputs(clip) for clip in clips] for name,clips in all_rows.items()}
        # Predict each new venue without showing either of its films to the
        # classifier. Compare the same forward observations with and without
        # guide laps from the other new circuits. Reverse laps have no labels.
        original=[pair for name in grouped for pair in cached[name]]
        base_model=fit(*(np.concatenate(col) for col in zip(*original)))
        checks=[]
        all_venues=sorted({venue(name) for name in all_rows})
        for hold in all_venues:
            train=[pair for name,clips in cached.items() if venue(name)!=hold for pair in clips]
            model=fit(*(np.concatenate(col) for col in zip(*train)))
            expanded.append(model)
            checks.extend(compare(base_model,calendar,hold,len(venues)))
            checks.extend(compare(model,calendar,hold,len(all_venues)-1))
        assert len(checks)==4*len(calendar)
        save_csv(report / 'season26/line-transfer.csv',checks)
    out = {}
    for (name, direction), (X, L) in blocks.items():
        clips = (extra.get(name) or grouped.get(name)) if direction == "forward" else None
        if clips:
            zones = direct(clips, L)
        else:
            models=expanded if name in extra else fits.values()
            votes = consensus([classify(X, model) for model in models])
            zones = coalesce(votes, L, minimum=40)
        out[name + "/" + direction] = dict(
            kind="observed" if clips else "inferred", laps=len(clips or []), zones=zones
        )
    path = report / "lanes.json"
    path.write_text(
        "{\n"
        + ",\n".join(
            "  " + json.dumps(k) + ": " + json.dumps(v) for k, v in out.items()
        )
        + "\n}\n"
    )
    if report.resolve() == REPORT:
        (ROOT / "src/data/position-guidance.json").write_text(
            json.dumps(out, separators=(",", ":")) + "\n"
        )
    for margin in (0, MARGIN):
        group = [r for r in folds if r["margin"] == margin]
        print(
            margin,
            "match",
            sum(r["matched"] for r in group),
            "of",
            sum(r["eligible"] for r in group),
            "across",
            sum(r["labelledSides"] for r in group),
            "side labels",
        )
    for key, values in out.items():
        print(
            key,
            values["kind"],
            len(values["zones"]),
            sum(b - a for a, b, _ in values["zones"]),
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=REPORT)
    parser.add_argument("--reuse",action="store_true")
    args = parser.parse_args()
    schedule(args.workspace, args.report, args.reuse)
