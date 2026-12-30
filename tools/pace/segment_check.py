"""Split footage comparisons into corners and the links between them.

Use one partition for all models, including the previous release. Report
counts to support summing across cases without averaging percentages.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from compare import load_lap
from film import REPORT, read_labels
from film_score import test
from telemetry import save_csv


def regions(labels, road):
    # Same sector definition as compare.edge. Divide links into the last
    # 100 m before a turn and the remaining distance, so late positioning
    # is distinct from crossing the track early or staying in the middle.
    s = np.array([float(row["stationM"]) for row in labels])
    length = road["length"]
    inside = np.zeros(len(labels), dtype=bool)
    approach = np.zeros(len(labels), dtype=bool)
    for corner in road["corners"]:
        a, b = corner["startM"], corner["endM"]
        inside |= (s - a) % length < (b - a) % length
        approach |= (a - s) % length <= 100
    zone = np.where(inside, "turn", np.where(approach, "approach", "link"))
    for name in ["turn", "approach", "link"]:
        frames = [f for f, kind in zip(labels, zone) if name == kind]
        if frames:
            yield name, frames


def variants(work, track, road):
    prior = work / "previous"
    old = json.loads((prior / f"{track}-forward-road.json").read_bytes())
    assert abs(old["length"] - road["length"]) < .01
    yield "previous", load_lap(prior / f"{track}-forward-aeroFormula.json"), old
    stations = np.asarray(road["road"])[:, 0]
    for case in json.loads((work / "transfer" / f"{track}-paths.json").read_bytes()):
        assert case["passed"]
        offsets = np.asarray(case["offset"])
        assert offsets.shape == stations.shape
        yield case["model"], dict(s=stations, offset=offsets), road


def run(work, report):
    records = []
    for clip, labels in read_labels(report).items():
        track = labels[0]["layout"]
        road = json.loads((work / "roads" / f"{track}-forward-road.json").read_bytes())
        areas = list(regions(labels, road))
        assert sum(len(frames) for _, frames in areas) == len(labels)
        for name, lap, spec in variants(work, track, road):
            for zone, frames in areas:
                scores = test(lap, spec, frames, old=name == "previous")
                records.append(dict(track=track, clip=clip, role=labels[0]["role"],
                                    model=name, section=zone, **scores))
    save_csv(report / "section-scores.csv", records)
    for sample in ["yas25", "check", "newRules", "guide"]:
        for section in ["turn", "between", "approach", "link"]:
            rows = [row for row in records if sample in [row["clip"], row["role"]]
                    and (row["section"] == section or
                         section == "between" and row["section"] != "turn")]
            for name in ["previous", "unconstrained", "transfer", "local", "default"]:
                cell = [row for row in rows if row["model"] == name]
                print(sample, section, name, *(f"{sum(q[a] for q in cell)}/{sum(q[b] for q in cell)}"
                      for a, b in [("correctBand", "frames"), ("nearEdge", "edgeFrames"),
                                   ("correctSide", "sideFrames")]))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    cli.add_argument("--report", type=Path, default=REPORT)
    args = cli.parse_args()
    run(args.workspace, args.report)
