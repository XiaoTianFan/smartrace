"""Cross-check FIA timing bars against the reconstructed road, in model metres.

Run python tools/season26/gate_check.py <plan-cache> after exporting the roads.
This diagnostic leaves the track definitions and recorded laps untouched.
"""

import argparse
import csv
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline

import gate_vectors as gv


def signed(distance, length):
    """Shortest signed displacement around the lap, positive in driving order."""
    return (distance + length / 2) % length - length / 2


def register(axis, line, start, direction, fractions, omit):
    """Fit one planar similarity using perpendicular road errors only."""
    length = len(axis)
    road = CubicSpline(np.arange(length + 1), np.r_[axis, axis[0]], bc_type="periodic")
    tangent = road.derivative()
    station = np.arange(0.0, length, 4.0)
    if omit:
        marks = np.r_[0, fractions] * length
        distances = signed(station[:, None] - marks, length)
        station = station[np.min(abs(distances), axis=1) >= 100]

    # The drawing uses page coordinates with positive y downwards.
    loop = np.r_[line, line[0]].conj()
    arc = np.r_[0, np.cumsum(abs(np.diff(loop)))]
    sample = np.interp((start + direction * station / length) % 1, arc / arc[-1], loop)
    centre = sample.mean()
    x = sample - centre
    target = road(station)
    scale = np.vdot(x, target) / np.vdot(x, x)
    offset = target.mean()

    # Reproject each point along the tangent before fitting the normal errors.
    # A smooth loss with a 1.2 m scale limits the influence of local deviations.
    for _ in range(15):
        delta = (x * scale + offset - road(station)) / tangent(station)
        station += np.clip(delta.real, -12, 12)
        normal = 1j * tangent(station)
        normal /= abs(normal)
        z = x * normal.conj()
        matrix = np.c_[z.real, -z.imag, normal.real, normal.imag]
        y = (road(station) * normal.conj()).real
        weight = (1 + (delta.imag / 1.2) ** 2) ** (-0.25)
        coef, _, rank, _ = np.linalg.lstsq(matrix * weight[:, None], y * weight, rcond=None)
        if rank != 4 or not np.isfinite(coef).all():
            raise ValueError("Road registration is underdetermined")
        scale = complex(*coef[:2])
        offset = complex(*coef[2:])
    return scale, offset - centre * scale


def model_stations(axis, line, points, bars, extended):
    """Intersect the transformed bar axes with the model's one-metre segments."""
    fractions, _, start, direction = gv.datum(line, points, bars, extended)
    arc = np.r_[0, np.cumsum(abs(np.diff(np.r_[axis, axis[0]])))]
    for omit in (False, True):
        scale, offset = register(axis, line, start, direction, fractions, omit)
        fitted = points.conj() * scale + offset
        gates, _, control, sign = gv.datum(axis, fitted, bars, extended)
        if sign != 1:
            raise ValueError("Gate order disagrees with the forward road")
        # Arc distance along the model polyline can differ from station labels.
        positions = ((control + np.r_[0, gates]) % 1) * arc[-1]
        result = np.interp(positions, arc, np.arange(len(axis) + 1))
        result[0] = signed(result[0], len(axis))
        yield result


def measure(track, plan, content):
    key = track.removesuffix("-gp")
    length, bars, *strips = gv.PLANS[key]
    extended = key in gv.FLAGSTAFF
    year = plan["url"].rsplit("/", 1)[1][:4]
    spec = json.loads((gv.DATA / (track + ".json")).read_bytes())
    path = gv.ROOT / "qa/pace/roads" / (track + "-forward-road.json")
    data = json.loads(path.read_bytes())
    road = np.asarray(data["road"])
    if (data["track"] != track or data["direction"] != "forward"
            or data["length"] != length or spec["lengthM"] != length
            or len(road) != length or not np.allclose(road[:, 0], np.arange(length), atol=1e-6, rtol=0)):
        raise ValueError("Review forward road and official length for " + track)
    axis = road[:, 1] + 1j * road[:, 2]
    adopted, _ = gv.adopted(spec, year, data["corners"])
    points = gv.triangles(content, plan["page"])
    lines = [gv.midline(points, r) for r in strips] if strips else gv.singapore_edges(points)
    fractions, lengths = zip(*(gv.stations(line, points, bars, extended) for line in lines))
    # The arc column repeats the normalized drawing measurement in gate-vectors.csv.
    arc = np.average(np.asarray(fractions) * length, axis=0, weights=None if strips else lengths)
    note = "Drawing strip"
    if not strips:
        # The two Singapore flanks bound one road, not two centreline surveys.
        lines = [gv.centre_of_ribbon(*lines)]
        note = "Centre of drawing flank pair"
    fits = np.array([r for line in lines for r in model_stations(axis, line, points, bars, extended)])
    control = np.median(fits[:, 0])
    estimates = fits[:, 1:]
    if key == "baku":
        # The 2025 plan marks neither split nor the trap. Both DRS2 activation
        # and the trap have printed offsets from the same turn.
        if abs((arc[1] - 347) - arc[0]) > 4:
            raise ValueError("Baku DRS2 bars disagree with the published offsets")
        arc = np.array([np.nan, np.nan, arc[1] - 347 + 210])
        estimates = np.c_[np.full((len(fits), 2), np.nan), fits[:, 2] - 347 + 210]
        note = "S1 and S2 absent. T inferred from DRS2 activation and the published offsets."

    record = dict(layout=track, year=year, length=length, controlM=round(control, 3))
    for i, label in enumerate(("S1", "S2", "T")):
        projected = np.median(estimates[:, i])
        shift = signed(projected - adopted[i], length)
        values = dict(adopted=adopted[i], arc=round(arc[i], 2), bar=projected, shift=shift,
                      relativeShift=signed(shift - control, length), totalSpread=np.ptp(estimates[:, i]))
        for field, value in values.items():
            record[label + "_" + field] = round(float(value), 3) if np.isfinite(value) else ""
    record.update(source=plan["url"] + "#page=" + str(plan["page"]), note=note)
    return record


def audit(cache):
    plans = json.loads((gv.DATA / "plans.json").read_bytes())
    hashes = json.loads((gv.DATA / "registration.json").read_bytes())
    if set(plans) != {key + "-gp" for key in gv.PLANS}:
        raise ValueError("Review circuit map selections")
    for track, plan in plans.items():
        content = (cache / (track + ".pdf")).read_bytes()
        if hashlib.sha256(content).hexdigest() != hashes[track]["planSha256"]:
            raise ValueError("Unexpected PDF hash for " + track)
        yield measure(track, plan, content)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--output", type=Path, default=gv.ROOT / "docs/pace/season26/gate-audit.csv")
    args = parser.parse_args()
    records = list(audit(args.cache))
    with args.output.open("w", newline="", encoding="utf-8") as out:
        writer = csv.DictWriter(out, fieldnames=list(records[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(records)
