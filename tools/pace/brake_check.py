"""Separate registration sensitivity from braking behaviour in Formula laps.

One registered lap, one shift. Additional shifts below are diagnostics only.
No corrected observation, per-turn adjustment or reference speed enters the
production lap. Distances are centreline metres. Bias is model minus observed.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from compare import load_lap, records, braking as simulated_stop
from telemetry import Feed, braking, lap_channels, save_csv


def shift_diagnostics(source, lap, length, delta, anchor):
    # A positive phase moves a sample earlier in the model's coordinates.
    s = source["s"]
    real = source["speed"]
    switch = source["brake"] > .5
    shifts = np.r_[delta, anchor, np.arange(-25, 26)]
    predicted = np.interp(s[None, :] - shifts[:, None], lap["s"], lap["v"], period=length)
    error = predicted - real
    whole = np.mean(abs(error), axis=1)
    under_brakes = np.mean(abs(error[:, switch]), axis=1)
    best = 2 + np.argmin(whole[2:])
    best_brake = 2 + np.argmin(under_brakes[2:])
    fixed = np.where(shifts[2:] == 0)[0][0]+2
    return dict(mapOffsetM=delta, gateOffsetM=anchor, base=whole[fixed], byMap=whole[0], byGates=whole[1],
                minError=whole[best], bestOffsetM=shifts[best],
                brake=under_brakes[fixed], brakeBias=error[fixed, switch].mean(),
                brakeByMap=under_brakes[0], brakeByGates=under_brakes[1], brakeAtBestOffset=under_brakes[best],
                minBrakeError=under_brakes[best_brake], bestBrakeOffsetM=shifts[best_brake])


def braking_profile(car, sampled, actual, sim, length, phase):
    """Compare a finite broadband signal, never differentiate raw samples.

    Only for this diagnostic, start each clock at the rising brake edge.
    Average over a common time window up to the earlier minimum. A second
    comparison starts at the same physical station for both speed traces.
    """
    u = (actual["station"]+phase) % length
    t0 = np.interp(u, sampled["station"], sampled["time"])-actual["seconds"]
    start = np.interp(sim["onset"], car["s"], car["t"])
    common = min(actual["seconds"], sim["seconds"])
    t = np.linspace(0, common, max(3, 1+round(common/.025)))
    obs = np.interp(t0+t, sampled["time"], sampled["speed"])
    fixed = np.interp(t0+t, sampled["time"], sampled["station"])-phase
    raw = np.interp(fixed, car["s"], car["v"], period=length)
    model = np.interp(start+t, car["t"], car["v"], period=car["time"])

    # A second pair of curves sampled at the actual broadcast timestamps.
    # The native 1 m model can retain sharper peaks than a 3–4 Hz feed.
    timestamps = sampled["time"]-t0
    model_coarse = np.interp(t, timestamps, np.interp(start+timestamps, car["t"], car["v"], period=car["time"]))

    def peak(v):
        if common < .6:
            return np.nan
        k = t[t <= common-.6+1e-8]
        return np.max(np.interp(k,t,v)-np.interp(k+.6,t,v))/(3.6*.6*9.80665)

    return dict(commonS=common, observedPeakG=peak(obs), modelPeakG=peak(model),
                sampledPeakG=peak(model_coarse), sampledErrorKph=np.mean(abs(model_coarse-obs)),
                modelAtOnset=model[0], realAtOnset=obs[0],
                stationErrorKph=np.mean(abs(raw-obs)), onsetErrorKph=np.mean(abs(model-obs)),
                shapeErrorKph=np.mean(abs((model-model[0])-(obs-obs[0]))))


def paired_events(car, sampled, length, row, corners, phase, profiles):
    # Match substantial real braking events by the location of the low point.
    # Report unmatched events explicitly. Never let a second touch count the
    # same sustained simulated stop twice.
    used = set()
    for actual in sorted(braking(sampled), key=lambda e: e["minKph"]-e["approachKph"]):
        if actual["approachKph"]-actual["minKph"] < 65:
            continue
        nearest = min(corners, key=lambda c: abs((c["apexM"]-actual["station"]+.5*length)%length-.5*length))
        event = dict(**row, turn=nearest["id"], onset=actual["onset"],
                     approach=actual["approachKph"], minimum=actual["minKph"])
        try:
            sim = simulated_stop(car, nearest["id"], actual["station"])
        except ValueError:
            sim = None
        if sim is not None and sim["onset"] in used:
            sim = None
        if sim:
            used.add(sim["onset"])
            profiles.append(dict(**event, **braking_profile(car, sampled, actual, sim, length, phase)))
        event["matched"] = int(sim is not None)
        for key in ["onset", "lead", "station", "approachKph", "minKph", "releaseBeforeMin", "recovery"]:
            value = sim[key]-actual[key] if sim else np.nan
            if key in ["onset", "station"]:
                value = (value+.5*length)%length-.5*length
            event["d"+key[0].upper()+key[1:]] = value
        yield event


def analyze(work, report, signals, fetch):
    phase = json.loads((report/"alignment.json").read_text())
    phase.update(json.loads((report/"era-alignment.json").read_text()))
    phase = {k: v["phase"] for k, v in phase.items()}
    registration = {(r["layout"], int(r["year"]), r["driver"]): float(r["phaseM"])
                    for r in records(report/"registration.csv")}
    # The clock correction derived from finish speed is independent of
    # the simulated lap. Use the median of all three marker discrepancies.
    # Without a finish reading the test is missing, not a zero shift.
    loops = {(r["sample"].removesuffix("-2026"), int(r["year"]), r["driver"]):
             np.median([float(r[k]) for k in ("finishDiffM", "i1DiffM", "i2DiffM")])
             if r["clockS"] else np.nan for r in records(report/"q3-laps.csv")}
    entries = records(report/"qualifying.csv")
    feed = Feed(work/"raw", fetch)
    cases, events, profiles = [], [], []
    for layout in sorted({r["layout"] for r in entries}):
        road = json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())
        length = road["length"]
        lap = load_lap(work/"laps"/(layout+"-forward-aeroFormula.json"))
        for r in entries:
            if r["layout"] != layout:
                continue
            year, key, rank = int(r["year"]), int(r["session"]), int(r["rank"])
            offset = phase.get(layout+"-2026", phase[layout]) if year == 2026 else phase[layout]
            delta = registration[layout, year, r["driver"]]-offset
            anchor = delta + loops[layout, year, r["driver"]]
            row = dict(layout=layout, year=year, driver=r["driver"], group=r["role"])
            with np.load(signals/f"{key}-{rank}.npz") as source:
                cases.append(dict(**row, **shift_diagnostics(source, lap, length, delta, anchor)))
            observed = next(q for q in feed.selected(key) if q["rank"] == rank)
            ch = lap_channels(feed, observed, length)
            ch["track"] = (ch["station"] - offset) % length
            events.extend(paired_events(lap, ch, length, row, road["corners"], offset, profiles))
    assert len(cases) == 64
    save_csv(report/"brake-phase.csv", cases)
    save_csv(report/"brake-pairs.csv", events)
    save_csv(report/"brake-shape.csv", profiles)
    for group in ("comparison", "train", "new-rules"):
        shots = [r for r in cases if r["group"] == group]
        layouts = sorted({r["layout"] for r in shots})
        tests = [r for r in events if r["group"] == group]
        near = [r for r in tests if r["matched"]]
        print(group, len(shots), "laps", len(near), "/", len(tests), "stops")
        rows = [r for r in profiles if r["group"] == group]
        assert len(rows)==len(near)
        for k in ("observedPeakG","modelPeakG","sampledPeakG","stationErrorKph","onsetErrorKph","shapeErrorKph"):
            print(k, np.round(np.nanpercentile([r[k] for r in rows], [10,50,90]), 2), end="  ")
        print()
        for key in list(shots[0])[5:]:
            mean = np.nanmean([np.nanmean([r[key] for r in shots if r["layout"] == layout]) for layout in layouts])
            print(key, round(float(mean), 3), end="  ")
        print()
        for key in list(near[0])[9:]:
            v = np.array([r[key] for r in near])
            print(key, np.round(np.nanmedian(v), 2), np.round(np.nanmean(abs(v)), 2), end="  ")
        print()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--signals", type=Path)
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args()
    analyze(args.workspace, args.report, args.signals or args.workspace, args.fetch)
