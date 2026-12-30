"""Audit apparent wheel rotation independently of road-side annotations.

Measurements are in the camera's image plane. The results conflate timing,
wheel gearing, tyre slip, projection, mechanics and line choice. No steering
sensor or individual car setup is available.
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np
from compare import grid, load_lap, records
from film import INPUT, REPORT, ROOT
from scipy.optimize import least_squares
from telemetry import save_csv


def observations(report):
    by_clip = defaultdict(list)
    for row in records(report / "wheel-observations.csv"):
        by_clip[row["clip"]].append(
            [float(row[k] or "nan") for k in ("clockS", "stationM", "angleImageDeg")]
        )
    return {key: np.array(pts).T for key, pts in by_clip.items()}


def prior(t, angle, params):
    delta = params["intervalS"]
    jump = round(delta / np.median(np.diff(t)))
    assert np.max(np.abs(t[jump:] - t[:-jump] - delta)) < 1e-6
    rate = np.abs(angle[jump:] - angle[:-jump]) / delta
    p95 = np.nanpercentile(rate, 95)
    print(
        f"Apparent wheel rate p95 {p95:.3f}°/s in {np.isfinite(rate).sum()} overlapping windows"
    )
    if round(p95) != params["p95DegS"]:
        raise ValueError("Review the wheel-rate prior")


def display(t, s, angle, L, n, offset):
    """Same bins as the field charts. Avoid joining obscured turns to zero."""
    bins = np.round(s * n / L).astype(int) % n
    out = []
    for j in range(n):
        members = bins == j
        valid = members & np.isfinite(angle)
        # Avoid assigning one visible frame to an entire masked corner.
        if not valid.any() or valid.sum() < members.sum() / 2:
            out.append(None)
            continue
        idx = np.flatnonzero(valid)
        k = idx[np.abs(s[idx] - L * j / n).argmin()]
        out.append(
            [int(np.round(np.median(angle[valid]))), round(10 * (t[k] + offset))]
        )
    return out


def comparison(trajectory, s, L, angle, car):
    base = car["steeringRatio"] * np.degrees(
        np.arctan(trajectory["k"] * car["wheelbaseM"])
    )
    steer = grid(trajectory, "steer", s, L)
    geometric = np.interp(s, trajectory["s"], base, period=L)
    g = (steer - geometric) / car["understeerDegPerG"]
    speed = grid(trajectory, "v", s, L)
    visible = np.isfinite(angle)
    for name, mask in (
        ("visible", visible),
        ("turning", visible & (abs(angle) >= 10)),
        ("quick bends", visible & (speed >= 135) & (abs(geometric) > 6)),
    ):

        def residual(k, mask=mask):
            return (geometric + k * g - angle)[mask]

        fit = least_squares(residual, [0.2], loss="soft_l1", f_scale=6)
        error = abs(steer[mask] - angle[mask])
        yield {
            "subset": name,
            "frames": len(s),
            "used": int(mask.sum()),
            "geometricMaeDeg": np.mean(abs(residual(0))),
            "modelMaeDeg": np.mean(error),
            "modelP90Deg": np.percentile(error, 90),
            "correlation": np.corrcoef(steer[mask], angle[mask])[0, 1],
            "directionPct": 100 * np.mean((angle[mask] * steer[mask]) > 0)
            if name == "turning"
            else None,
            "impliedDegPerG": fit.x[0],
        }


def run(work, report, bins_only):
    clips = json.loads(INPUT.read_bytes())
    curves = json.loads((ROOT / "src/data/qualifying-curves.json").read_bytes())
    car = json.loads((work / "vehicles.json").read_bytes())["aeroFormula"]
    params = json.loads((report / "wheel-prior.json").read_bytes())
    stats, client = [], defaultdict(list)
    for key, (t, s, angle) in observations(report).items():
        clip = clips[key]
        layout = clip["layout"]
        if key == params["clip"]:
            assert clip["role"] == "guide"
            prior(t, angle, params)
        else:
            assert clip["role"] == "check"
        L = json.loads((work / "roads" / (layout + "-forward-road.json")).read_bytes())[
            "length"
        ]
        values = display(t, s, angle, L, len(curves[layout]["speed"][1]), clip["clock"])
        client[layout].append(
            {"year": clip["year"], "driver": clip["driver"], "values": values}
        )
        if bins_only:
            continue
        lp = load_lap(work / "laps" / (layout + "-forward-aeroFormula.json"))
        for result in comparison(lp, s, L, angle, car):
            stats.append(dict(clip=key, layout=layout, role=clip["role"], **result))
    if report.resolve() == REPORT:
        (ROOT / "src/data/visible-steering.json").write_text(
            json.dumps(client, separators=(",", ":")) + "\n"
        )
    if stats:
        save_csv(report / "wheel-checks.csv", stats)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=REPORT)
    parser.add_argument("--bins-only", action="store_true")
    args = parser.parse_args()
    run(args.workspace, args.report, args.bins_only)
