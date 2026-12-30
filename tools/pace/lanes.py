"""Build the optimizer's only road-use schedule, from onboard labels.

Fit one signed classifier per omitted circuit. Old and new Yas Marina are
one venue for cross-validation. Predictions at reverse tracks are evaluated
in their own travel order, with the normal and width sides reversed.
"""

import argparse
from collections import defaultdict
from pathlib import Path
import json

import numpy as np

from film import LABELS, REPORT, ROOT, coalesce, direct, read_labels
from telemetry import save_csv
from transfer import MARGIN, classify, consensus, features, fit


def venue(layout):
    return layout.removesuffix("-2009")


def schedule(work, report):
    labels = read_labels(report)
    grouped = defaultdict(list)
    for rows in labels.values():
        if rows[0]["role"] == "guide":
            grouped[rows[0]["layout"]].append(rows)
    blocks = {}
    car = json.loads((work / "vehicles.json").read_bytes())["aeroFormula"]
    for path in sorted((work / "roads").glob("*-road.json")):
        data = json.loads(path.read_bytes())
        name = data["track"]
        direction = data["direction"]
        X = features(data, car)
        blocks[name, direction] = X, data["length"]

    def inputs(rows):
        X, L = blocks[rows[0]["layout"], "forward"]
        idx = np.rint(np.array([float(r["stationM"]) for r in rows]) / 5).astype(
            int
        ) % len(X)
        y = np.asarray([LABELS[r["lane"]] for r in rows])
        return X[idx], y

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
        for key, rows in labels.items():
            if venue(rows[0]["layout"]) != hold:
                continue
            X, lanes = inputs(rows)
            target = np.sign(lanes)
            logits = X @ model.side
            pred = classify(X, model)
            for margin in (0, MARGIN):
                use = (target != 0) & (np.abs(logits) >= margin)
                hit = (target * logits > 0) & use
                folds.append(
                    dict(
                        venue=hold,
                        trainingVenues=len(venues) - 1,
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
                )
    save_csv(report / "onboard-transfer.csv", folds)
    out = {}
    for (name, direction), (X, L) in blocks.items():
        clips = grouped.get(name) if direction == "forward" else None
        if clips:
            zones = direct(clips, L)
        else:
            votes = consensus([classify(X, model) for model in fits.values()])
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
    args = parser.parse_args()
    schedule(args.workspace, args.report)
