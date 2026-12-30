"""Leave each venue's labels out, solve its line and compare to footage.

The vehicle and general control priors stay fixed and may contain data from
the venue. Hold both Yas layouts together. For every outer test, seven
inner fits each see six other venues. This excludes even indirect use of the
target venue for lane predictions. The sweep serves development, not a
blind test of the selected weight.
"""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from film import LABELS, REPORT, coalesce, read_labels
from film_score import test
from lanes import venue
from solve import Plan, profiles
from telemetry import save_csv
from transfer import classify, consensus, features, fit, train, MARGIN


def load(path):
    return json.loads(path.read_bytes())


def inputs(work, report, car):
    roads = {}
    batches = {}
    training = defaultdict(list)
    for rows in read_labels(report).values():
        if rows[0]["role"] != "guide":
            continue
        track = rows[0]["layout"]
        if track not in roads:
            road = load(work / "roads" / f"{track}-forward-road.json")
            ref = load(work / "solutions" / f"{track}-forward-aeroFormula.json")
            assert ref["trackFingerprint"] == road["fingerprint"]
            assert ref["vehicleFingerprint"] == car["fingerprint"]
            roads[track] = road, ref
            batches[track] = features(road, car, ref["warm"])
        x = batches[track]
        s = np.array([float(r["stationM"]) for r in rows])
        y = np.array([LABELS[r["lane"]] for r in rows])
        training[venue(track)].append((x[np.rint(s / 5).astype(int) % len(x)], y))
    return roads, batches, training


def folds(track, x, training):
    venues = sorted(set(training) - {venue(track)})
    assert len(venues) == 7
    votes = defaultdict(list)
    # The former predictor used only the signed curvature samples.
    # The final seven columns describe the minimum-curvature path.
    for inner in venues:
        other = [q for v in venues if v != inner for q in training[v]]
        X, y = (np.concatenate(col) for col in zip(*other))
        model = fit(X, y)
        old = x[:, :-7] @ train(X[:, :-7], np.sign(y))
        votes["curvature"].append(np.where(abs(old) >= MARGIN, np.sign(old), np.nan))
        votes["side"].append(classify(x, model, depth=False))
        votes["placement"].append(classify(x, model))
    return venues, {key: consensus(array) for key, array in votes.items()}


def estimate(work, report):
    dest = work / "transfer"
    dest.mkdir(exist_ok=True, parents=True)
    car = load(work / "vehicles.json")["aeroFormula"]
    priors = load(report / "priors.json")
    priors["wheel"] = load(report / "wheel-prior.json")
    roads, batches, training = inputs(work, report, car)
    for track, (road, ref) in roads.items():
        venues, blocks = folds(track, batches[track], training)
        cases = []
        limit = profiles({"kind": "inferred"}, "aeroFormula")[-1][1]
        for name, block in blocks.items():
            zones = coalesce(block, road["length"], minimum=40)
            predicted = dict(kind="inferred", laps=0, zones=zones)
            plan = Plan(road, car, 5.65, ref["padding"])
            plan.prepare(
                priors,
                predicted,
                inferred_bands=(0.42, 0.72) if name == "placement" else (0.52, 0.52),
            )
            # Give each strength its own unassisted start and its own
            # one-fifth warm-up trial. Keep smoothing constant throughout.
            variants = (
                [("gentle", 0.038), ("medium", 0.09), ("strong", 0.16)]
                if name == "placement"
                else [(name, 0.038)]
            )
            for model, influence in variants:
                plan.profiles = [(1.0, 0.0), (1.0, influence * 0.2), (1.0, influence)]
                output = plan.solve(np.array(ref["warm"]))
                assert len(output) == 3
                unassisted = ref["candidates"][0]
                assert unassisted["weight"] == 1 and unassisted["side"] == 0
                assert abs(unassisted["timeS"] - output[0]["timeS"]) < 0.001
                trial = output[-1]
                cases.append(
                    dict(
                        model=model,
                        coverageM=sum(b - a for a, b, _ in zones),
                        multiplier=trial["side"],
                        controls=trial["controls"],
                    )
                )
        selected = next(
            row["model"]
            for row in cases
            if row["model"] in ("gentle", "medium", "strong")
            and row["multiplier"] == limit
        )
        out = dict(
            track=track,
            training=venues,
            cases=cases,
            source=ref["inputs"],
            selected=selected,
        )
        (dest / f"{track}.json").write_text(
            json.dumps(out, separators=(",", ":")) + "\n"
        )
        print("Withheld", track, "Selected weight", limit, flush=True)


def compare(work, report):
    scores = []
    for clip, labels in read_labels(report).items():
        track = labels[0]["layout"]
        road = load(work / "roads" / f"{track}-forward-road.json")
        predictions = load(work / "transfer" / f"{track}.json")
        assert venue(track) not in predictions["training"]
        candidates = load(work / "transfer" / f"{track}-paths.json")
        for case in candidates:
            offsets = np.array(case["offset"])
            p = dict(s=np.asarray(road["road"])[:, 0], offset=offsets)
            assert p["s"].shape == p["offset"].shape
            metrics = test(p, road, labels)
            scores.append(
                dict(
                    track=track,
                    clip=clip,
                    role=labels[0]["role"],
                    model=case["model"],
                    timeS=case["timeS"],
                    clearanceM=case["clearanceM"],
                    passed=case["passed"],
                    **metrics,
                )
            )
    save_csv(report / "venue-study.csv", scores)
    for group in ["guide", "check", "newRules"]:
        for name in dict.fromkeys(row["model"] for row in scores):
            batch = [v for v in scores if v["role"] == group and v["model"] == name]
            print(
                group,
                name,
                *(
                    f"{sum(v[a] for v in batch)}/{sum(v[b] for v in batch)}"
                    for a, b in [
                        ("correctSide", "sideFrames"),
                        ("nearEdge", "edgeFrames"),
                        ("correctBand", "frames"),
                    ]
                ),
            )


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=REPORT)
    ap.add_argument("--compare", action="store_true")
    args = ap.parse_args()
    (compare if args.compare else estimate)(args.workspace, args.report)
