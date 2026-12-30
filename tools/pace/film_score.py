"""Compare physical Formula lines with onboard labels, after the search."""

import argparse
import json
from pathlib import Path

import numpy as np

from compare import load_lap
from film import LABELS, REPORT, read_labels
from telemetry import save_csv


def test(lap, road, labels, old=False):
    # Independently normalize each road by the lateral travel available to
    # its original car. Do not score a GT or Cup line against a Formula POV.
    length = road["length"]
    r = np.asarray(road["road"])
    t = lap["s"]
    offsets = lap["offset"]
    hw = 0.95 if old else 1.0
    widths = np.array(
        [np.interp(t, r[:, 0], r[:, col], period=length) for col in [4, 5]]
    )
    extent = np.where(offsets >= 0, widths[0], widths[1]) - hw
    v = offsets / extent
    lane = np.array([LABELS[r["lane"]] for r in labels])
    s = np.array([float(r["stationM"]) for r in labels])
    sign = np.sign(lane)
    s_near = s[:, None] + np.arange(-20, 21)
    u = np.interp(s_near, t, v, period=length)
    match_side = u * sign[:, None] > 0
    threshold = np.where(abs(lane) == 2, 0.60, 0.18)
    margin = np.where(
        lane[:, None] == 0, 0.45 - np.abs(u), u * sign[:, None] - threshold[:, None]
    )
    hit = margin >= 0
    known = sign != 0
    edge = abs(lane) == 2
    return dict(
        sideFrames=int(known.sum()),
        correctSide=int(match_side[known, 20].sum()),
        sidePct=100 * np.mean(match_side[known, 20]) if known.any() else np.nan,
        edgeFrames=int(edge.sum()),
        nearEdge=int(hit[edge, 20].sum()),
        nearEdgePct=100 * np.mean(hit[edge, 20]) if edge.any() else np.nan,
        frames=len(labels),
        correctBand=int(hit[:, 20].sum()),
        bandPct=100 * np.mean(hit[:, 20]),
        within20M=int(hit.any(axis=1).sum()),
        bandWithin20MPct=100 * np.mean(hit.any(axis=1)),
        meanShortfall=np.maximum(0, -margin[:, 20]).mean(),
    )


def score(work, report, previous, other=None):
    labels = read_labels(report)
    results = []
    for key, frames in labels.items():
        layout = frames[0]["layout"]
        paths = [
            ("previous", previous, previous),
            ("current", work / "laps", work / "roads"),
        ]
        if other is not None:
            paths.append(("development", other, work / "roads"))
        for model, laps, roads in paths:
            file = laps / (layout + "-forward-aeroFormula.json")
            if not file.exists() and model == "development":
                continue
            road = json.loads((roads / (layout + "-forward-road.json")).read_bytes())
            out = test(load_lap(file), road, frames, model == "previous")
            results.append(
                dict(
                    layout=layout, clip=key, role=frames[0]["role"], model=model, **out
                )
            )
    save_csv(report / "onboard-scores.csv", results)
    for group in ["guide", "check", "newRules"]:
        for model in ["previous", "current", "development"]:
            match = [r for r in results if r["role"] == group and r["model"] == model]
            if not match:
                continue
            print(group, model, len(match), end=" ")
            for num, den in [
                ("correctSide", "sideFrames"),
                ("nearEdge", "edgeFrames"),
                ("correctBand", "frames"),
                ("within20M", "frames"),
            ]:
                a = sum(r[num] for r in match)
                b = sum(r[den] for r in match)
                print("%d/%d (%.1f)" % (a, b, 100 * a / b), end=" ")
            print()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=REPORT)
    parser.add_argument("--previous", type=Path, required=True)
    parser.add_argument("--other", type=Path)
    args = parser.parse_args()
    score(args.workspace, args.report, args.previous, args.other)
