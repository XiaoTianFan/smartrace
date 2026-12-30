"""A comparison on an additional circuit with no training footage.

The 2017 clip has no synchronized speed feed in this study. Use elapsed
fraction of the entire published lap and the two visible crossings. No
individual turn is shifted to line up with the simulation. The apparent
lateral movement of the distant scene is a timing proxy for yaw, never
a calibrated steering angle, speed measurement or GPS position.
"""
import argparse
import csv
import json
from pathlib import Path

import cv2 as cv
import numpy as np
from scipy.ndimage import gaussian_filter1d

from compare import load_lap
from film import REPORT
from film_score import test
from telemetry import save_csv

# https://www.formula1.com/en/video/onboard-pole-position-lap-lewis-hamilton-malaysia-2017.6060952005001
# Video time of the chequered stripe on the two passes is approximately
# 6.40 s and 96.48 s. The official Q3 classification gives the lap time.
START, DURATION = 6.40, 90.076
# Projection of the control line on p. 2 of the FIA Malaysian GP preview
# (2017). The lap origin in the study lies roughly 9 m beyond this point.
FINISH = 5534
FPS = 25
# L/R close to edge, l/r that half, c centre, '-' obscured or ambiguous.
# One observation per integer second, 7 through 96. Do not infer where
# the car passed the apex of T15 from a kerb hidden behind the driver.
LANES = "r---LLL-RR R-L--RrrRR -LLLL-RLl- r-LL-RRLLL RlR-Ll-RR- L-RR-LLR-L -RL-R---R- LLl-ccccrR R----RRRrr".replace(" ", "")


def measurements(file):
    """Track the background close to the vanishing point over adjacent frames."""
    cv.setNumThreads(1)
    cap = cv.VideoCapture(str(file), cv.CAP_FFMPEG, [cv.CAP_PROP_N_THREADS, 1])
    if not cap.isOpened():
        raise FileNotFoundError(file)
    try:
        assert (cap.get(3), cap.get(4), cap.get(5)) == (1280, 720, FPS)
        out = []
        prev = None
        i = 0
        while True:
            ok, rgb = cap.read()
            if not ok:
                break
            image = cv.cvtColor(cv.resize(rgb[:252], (800, 158),
                                          interpolation=cv.INTER_AREA), cv.COLOR_BGR2GRAY)
            t = (i - .5)/FPS
            i += 1
            if t > START + DURATION + 1:
                break
            if prev is not None and t >= START - 1:
                count, dx = displacement(prev, image)
                out.append(dict(clipS=t, points=count, horizontalPx=dx))
            prev = image
        assert out[-1]["clipS"] > START + DURATION
        return out
    finally:
        cap.release()


def displacement(prev, image):
    p = cv.goodFeaturesToTrack(prev, maxCorners=160, qualityLevel=.003,
                               minDistance=8, blockSize=5)
    if p is None:
        return 0, np.nan
    q, state, err = cv.calcOpticalFlowPyrLK(prev, image, p, None,
                                            winSize=(17, 17), maxLevel=3)
    x, y = (.5*(p[:, 0] + q[:, 0])).T
    dx = q[:, 0, 0] - p[:, 0, 0]
    keep = ((state[:, 0] == 1) & (err[:, 0] < 13) &
            (x > 202) & (x < 604) & (y < 102) & (abs(dx) < 55))
    n = int(keep.sum())
    if n < 5:
        return n, np.nan
    # Reduce the weight of large displacements away from frame centre
    # using an approximate 500 px focal length at the reduced resolution.
    flow = dx[keep] / (1 + ((x[keep]-400)/500)**2)
    return n, float(np.median(flow))


def compare(work, report):
    with (report / "sepang-motion.csv").open() as f:
        rows = list(csv.DictReader(f))
    t = np.array([float(row["clipS"]) for row in rows])
    dx = np.array([float(row["horizontalPx"] or "nan") for row in rows])
    ok = np.isfinite(dx)
    valid = (t >= START) & (t < START + DURATION) & ok
    # Fill short gaps only for filtering. Discard them from scoring.
    observed = gaussian_filter1d(np.interp(t,t[ok],dx[ok]), 3.1)[valid]
    phase = (t[valid]-START)/DURATION
    assert len(LANES) == 90 and valid.sum() > 2100
    scores = []
    name = "sepang-gp-forward-"
    for model in ["previous", "current"]:
        base = work / ("previous" if model == "previous" else "laps")
        spec = work / ("previous" if model == "previous" else "roads")
        road = json.loads((spec / (name+"road.json")).read_bytes())
        lap = load_lap(base / (name+"aeroFormula.json"))
        duration = lap["time"]
        origin = np.interp(FINISH, lap["s"], lap["t"]) - duration
        for shift in [-.2, -.1, 0., .1, .2]:
            times = (phase*duration + origin + shift) % duration
            yaw = np.interp(times, lap["t"], lap["k"]*lap["v"]/3.6, period=duration)
            predicted = gaussian_filter1d(yaw, .12*FPS, mode="wrap")
            strong = abs(observed) > 5
            labels = []
            for sec, lane in enumerate(LANES, 7):
                if lane == "-":
                    continue
                time = ((sec-START)/DURATION*duration + origin + shift) % duration
                s = np.interp(time, np.r_[lap["t"],duration], np.r_[lap["s"],road["length"]])
                labels.append(dict(stationM=s, lane=lane))
            hits = test(lap, road, labels, model == "previous")
            scores.append(dict(
                model=model, lapS=duration, clockShiftS=shift, pairs=len(phase),
                correlation=np.corrcoef(observed, predicted)[0, 1],
                strongPairs=int(strong.sum()), sameSign=int((observed[strong]*predicted[strong]>0).sum()),
                **{k:hits[k] for k in ("frames","correctBand","edgeFrames","nearEdge","sideFrames","correctSide")}
            ))
    save_csv(report / "sepang-checks.csv", scores)
    for row in scores:
        if not row["clockShiftS"]:
            print(row)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--clip", type=Path, help="Optional original video-only file at 1280 × 720, 25 fps.")
    cli.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    cli.add_argument("--report", type=Path, default=REPORT)
    args = cli.parse_args()
    if args.clip:
        save_csv(args.report / "sepang-motion.csv", measurements(args.clip))
    compare(args.workspace, args.report)
