"""Recover timing, braking and power envelopes from publicly reported Q3 laps.

Historical OpenF1 requests are opt-in and cached outside git. No raw positions or car
channels are shipped to the browser, and a reported speed never becomes a lap constraint.
"""

from __future__ import annotations

import argparse
import csv
import json
import time
from datetime import datetime
from pathlib import Path

import numpy as np
from scipy.integrate import cumulative_trapezoid
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import least_squares, minimize_scalar

YAS = "yas-marina-gp"
RING = "red-bull-ring-gp"
COTA = "cota-gp"
SPA = "spa-francorchamps-gp"
SILVERSTONE = "silverstone-gp"
GROUPS = {
    9193: (YAS, 2023),
    9658: (YAS, 2024),
    9835: (YAS, 2025),
    11432: (YAS, 2026),
    9541: (RING, 2024),
    9951: (RING, 2025),
    9608: (COTA, 2024),
    9884: (COTA, 2025),
    9943: (SILVERSTONE, 2025),
    9935: (SPA, 2025),
}
# Extra new-regulation comparisons use their own registration. They cannot
# move the map, driver envelope, wing schedule or solver for earlier cars.
EXTRA = {11311: (RING, 2026), 11322: (SILVERSTONE, 2026), 11330: (SPA, 2026), 11392: (COTA, 2026)}
GROUPS.update(EXTRA)
# Physical corner groups used for comparison in study metres. The switch can
# be released before the minimum speed and the exact event may fall in a gap.
ZONES = [(1, 269), (5, 1325), (6, 2526), (9, 3606), (12, 4240), (16, 4987)]
G = 9.80665


class Feed:
    def __init__(self, path, fetch):
        self.path = path
        self.fetch = fetch
        self.path.mkdir(parents=True, exist_ok=True)

    def get(self, channel, key, number=None):
        suffix = "" if number is None else f"_driver_number{number}"
        file = self.path / f"{channel}_session_key{key}{suffix}.json"
        if not file.exists() and self.fetch:
            import requests

            params = {"session_key": key}
            if number is not None:
                params["driver_number"] = number
            print("Reading", channel, params, flush=True)
            for _ in range(3):
                time.sleep(2.2)
                r = requests.get(f"https://api.openf1.org/v1/{channel}", params=params, timeout=90)
                if r.status_code == 429:
                    time.sleep(60)
                    continue
                r.raise_for_status()
                if not isinstance(r.json(), list) or not r.json():
                    raise ValueError(f"Empty channel {file}")
                file.write_bytes(r.content)
                break
        if not file.exists():
            raise FileNotFoundError(f"{file} missing. Use --fetch for historical data.")
        return json.loads(file.read_bytes())

    def selected(self, key):
        times = self.get("laps", key)
        results = self.get("session_result", key)
        drivers = {r["driver_number"]: r["name_acronym"] for r in self.get("drivers", key)}
        n = 6 if GROUPS[key][0] == YAS else 4
        for rank in range(1, n + 1):
            (r,) = [r for r in results if r["position"] == rank]
            num = r["driver_number"]
            # Tie to the classified Q3 time. Taking the fastest recorded lap can
            # accidentally select Q1, Q2 or an invalidated attempt.
            laps = [
                lap
                for lap in times
                if lap["driver_number"] == num
                and lap["lap_duration"]
                and abs(lap["lap_duration"] - r["duration"][2]) < 0.0011
                and lap["date_start"]
                and not lap["is_pit_out_lap"]
            ]
            if not laps:
                raise ValueError(f"No Q3 match for {key}/{num}")
            yield dict(**laps[-1], name=drivers[num], rank=rank)

    def rows(self, lap, kind):
        start = datetime.fromisoformat(lap["date_start"])
        for record in self.get(kind, lap["session_key"], lap["driver_number"]):
            t = (datetime.fromisoformat(record["date"]) - start).total_seconds()
            if -1 < t < lap["lap_duration"] + 1:
                yield t, record


def lap_channels(feed, lap, length):
    rows = [
        [s, f["speed"], f["throttle"], f["brake"], f["n_gear"], f["drs"] or 0]
        for s, f in feed.rows(lap, "car_data")
    ]
    ts, v, p, b, g, w = np.asarray(sorted(rows), float).T
    T = lap["lap_duration"]
    if len(ts) < T * 2 or ts[0] > 0.5 or ts[-1] < T - 0.5 or np.diff(ts).max() > 2:
        raise ValueError(f"Insufficient coverage for {lap['name']} {lap['session_key']}")
    t = np.unique(np.r_[0, ts[(ts > 0) & (ts < T)], T])
    v, p, b, g, w = [np.interp(t, ts, c) for c in (v, p, b, g, w)]
    d = cumulative_trapezoid(v / 3.6, t, initial=0)
    if abs(d[-1] - length) > length * 0.03:
        raise ValueError("Inconsistent lap and integrated speed")
    return dict(
        time=t,
        distance=d,
        station=d * length / d[-1],
        speed=v,
        throttle=np.clip(p, 0, 100),
        brake=(b >= 50).astype(float),
        gear=g,
        open=(w >= 10).astype(float),
    )


def align(feed, lap, channels, road, length):
    """Estimate *one* longitudinal phase by a whole-lap similarity fit.

    Do not infer lateral offsets or tyre position from OpenF1's approximate XY.
    Use a broad heading change only as a steering-direction cross-check.
    """
    a = np.array(
        [(t, r["x"], r["y"]) for t, r in feed.rows(lap, "location") if 0 <= t <= lap["lap_duration"]]
    )
    time, x, y = a.T
    s = np.interp(time, channels["time"], channels["station"])
    z = x + 1j * y
    z -= z.mean()

    def fit(shift):
        r = np.interp(s - shift, road[:, 0], road[:, 1] + 1j * road[:, 2], period=length)
        r -= r.mean()
        scale = np.vdot(z, r) / np.vdot(z, z)
        return scale, np.abs(scale * z - r)

    shift = minimize_scalar(lambda u: np.mean(fit(u)[1] ** 2), bounds=(-320, 320), method="bounded").x
    scale, err = fit(shift)
    if np.median(err) > 12:
        raise ValueError("Unreliable location alignment")
    # Only orientation over ~60 m is interpretable at the broadcast sample rate.
    # Use the wheelbase to express it as a geometric road-wheel proxy. The driver
    # steering wheel angle, tyre slip, yaw dynamics and pressure are unobserved.
    grid = np.arange(0, length, 2.0)
    pos = np.interp(grid, s, scale * z, period=length)
    sm = gaussian_filter1d(pos, 7.5, mode="wrap")
    d1 = (np.roll(sm, -1) - np.roll(sm, 1)) / 4
    d2 = (np.roll(sm, 1) + np.roll(sm, -1) - 2 * sm) / 4
    k = (d1.conj() * d2).imag / np.maximum(abs(d1), 0.55) ** 3
    channels["proxy"] = np.interp(channels["station"], grid, np.degrees(np.arctan(k * 3.6)), period=length)
    return shift, np.median(err), np.quantile(err, 0.95)


def gear_changes(ch):
    return np.count_nonzero(np.diff(np.round(ch["gear"])) > 0)


def intervals(series):
    events = np.diff(np.r_[0, series.astype(int), 0])
    return zip(np.where(events == 1)[0], np.where(events == -1)[0] - 1)


def braking(ch):
    """Half-sample boundaries. Never infer pressure from a binary channel."""
    t = ch["time"]
    v = ch["speed"]
    s = ch["track"]
    p = ch["throttle"]
    for i, j in intervals(ch["brake"]):
        if i == 0 or j == len(t) - 1:
            continue
        start = (t[i - 1] + t[i]) * 0.5
        release = (t[j] + t[j + 1]) * 0.5
        if release - start < 0.24:
            continue
        stop = np.searchsorted(t, release + 1.05)
        slow = i + v[i:stop].argmin()
        trough = t[slow]
        picks = np.where((t >= trough) & (t <= trough + 4) & (p >= 98))[0]
        recovery = t[picks[0]] - trough if len(picks) else np.nan
        entry = max(v[max(0, i - 3) : i + 1])
        if entry - v[slow] < 12:
            continue
        # Unwrap the seam before interpolating station.
        onset = (ch["station"][i - 1] + ch["station"][i]) * 0.5
        lead = ch["station"][slow] - onset
        yield dict(
            onset=(s[slow] - lead) % ch["station"][-1],
            lead=lead,
            seconds=trough - start,
            brakeSeconds=release - start,
            releaseBeforeMin=trough - release,
            recovery=recovery,
            minKph=v[slow],
            approachKph=entry,
            station=s[slow],
            gear=round(ch["gear"][slow]),
        )


def power_points(ch):
    """Central difference on full-throttle intervals. Exclude lifts, openings and long gaps."""
    t = ch["time"]
    h = 0.32
    u = np.arange(h, t[-1] - h, 0.24)

    def at(name, delta=0):
        return np.interp(u + delta, t, ch[name])

    v = at("speed")
    a = (at("speed", h) - at("speed", -h)) / (7.2 * h)
    stable = np.minimum.reduce([at("throttle", d) for d in (-h, 0, h)]) >= 98
    wing = at("open")
    stable &= np.maximum.reduce([abs(wing - at("open", d)) for d in (-h, h)]) < 0.1
    stable &= (t[np.searchsorted(t, u)] - t[np.searchsorted(t, u) - 1]) < 0.55
    keep = stable & (wing > 0.95) & (v > 200) & (a > 0)
    # Acceleration/jerk references use the whole lap. A broad difference
    # window suppresses speed quantization and still captures brake onset.
    jerk = np.gradient(a, u)
    return np.c_[v[keep] / 3.6, a[keep]], jerk


def save_csv(path, rows):
    with path.open("w", newline="") as f:
        out = csv.DictWriter(f, rows[0].keys(), lineterminator="\n")
        out.writeheader()
        for row in rows:
            out.writerow(
                {
                    k: ("" if not np.isfinite(v) else round(float(v), 3))
                    if isinstance(v, (float, np.floating))
                    else v
                    for k, v in row.items()
                }
            )


def collect(work, report, fetch):
    cache = Feed(work / "raw", fetch)
    report.mkdir(exist_ok=True, parents=True)
    data = []
    phases = {}
    registration = []
    for key, (layout, year) in GROUPS.items():
        source = json.loads((work / "roads" / f"{layout}-forward-road.json").read_bytes())
        road = np.asarray(source["road"])
        print("Extracting", layout, year, flush=True)
        for lap in cache.selected(key):
            ch = lap_channels(cache, lap, source["length"])
            # The registration sample is fixed before scoring. Evaluate the
            # geometric steering proxy for every lap, including those excluded
            # from phase estimation and from training the wheel-rate prior.
            shift, err, p95 = align(cache, lap, ch, road, source["length"])
            calibration = key in EXTRA or lap["rank"] <= (3 if layout == YAS else 1)
            if calibration:
                phases.setdefault(layout+"-2026" if key in EXTRA else layout, []).append(shift)
            registration.append(
                dict(
                    layout=layout,
                    year=year,
                    driver=lap["name"],
                    phaseM=shift,
                    fitSample=int(calibration),
                    medianXYErrorM=err,
                    p95XYErrorM=p95,
                )
            )
            data.append((layout, year, key, lap, ch))
    origins = {layout: round(np.median(values)) for layout, values in phases.items()}
    rows = []
    turns = []
    sectors = {}
    events = []
    power = []
    rates = []
    wing = []
    proxies = []
    for layout, year, key, lap, ch in data:
        t = ch["time"]
        length = ch["station"][-1]
        origin = layout+"-2026" if key in EXTRA else layout
        s = ch["track"] = (ch["station"] - origins[origin]) % length
        group = "train" if year < 2025 else "comparison" if year == 2025 else "new-rules"
        idx = dict(
            layout=layout,
            year=year,
            session=key,
            rank=lap["rank"],
            driver=lap["name"],
            number=lap["driver_number"],
            lap=lap["lap_number"],
        )
        splits = np.array([lap[f"duration_sector_{n}"] for n in [1, 2, 3]])
        s1, s2 = np.interp(np.cumsum(splits)[:2], t, ch["station"]) - origins[origin]
        sectors.setdefault(origin, []).append([s1, s2])
        pct = lambda a: 100 * np.trapezoid(a.astype(float), t) / t[-1]
        rows.append(
            dict(
                **idx,
                role=group,
                lapS=t[-1],
                s1=splits[0],
                s2=splits[1],
                s3=splits[2],
                peakKph=ch["speed"].max(),
                minKph=ch["speed"].min(),
                trapKph=lap["st_speed"],
                fullPct=pct(ch["throttle"] >= 98),
                brakePct=pct(ch["brake"]),
                upshifts=gear_changes(ch),
                integratedM=ch["distance"][-1],
                samples=len(t),
                maxGapS=np.diff(t).max(),
            )
        )
        bs = list(braking(ch))
        if layout == YAS:
            for corner, a in ZONES:
                z = [b for b in bs if abs(b["station"] - a) < 77]
                if z:
                    turns.append(
                        dict(**idx, turn=corner, **max(z, key=lambda b: b["approachKph"] - b["minKph"]))
                    )
        if group == "train":
            events += bs
            p, j = power_points(ch)
            power.append(p)
            rates.append(j)
            if lap["rank"] <= (3 if layout == YAS else 1):
                proxies.append(np.gradient(ch["proxy"], t))
        if group != "new-rules":
            for lo, hi in intervals(ch["open"]):
                start = (ch["station"][lo] + ch["station"][lo - 1]) * 0.5 if lo else 0
                end = (ch["station"][hi] + ch["station"][hi + 1]) * 0.5 if hi < len(t) - 1 else length
                if end - start > 40:
                    wing.append(
                        dict(
                            **idx,
                            start=(start - origins[origin]) % length,
                            end=(end - origins[origin]) % length,
                            spanM=end - start,
                        )
                    )
        # Local, uniform distance data for comparisons only. Never distributed to a client.
        grid = np.arange(0, length, 5.0)
        curve = {
            k: np.interp(grid, s, ch[k], period=length)
            for k in ("speed", "throttle", "brake", "gear", "proxy")
            if k in ch
        }
        np.savez_compressed(work / f"{key}-{lap['rank']}.npz", s=grid, **curve)
    save_csv(report / "qualifying.csv", rows)
    save_csv(report / "braking.csv", turns)
    save_csv(report / "registration.csv", registration)
    save_csv(work / "wing.csv", wing)
    # Robustly identify effective wheel output and total quadratic road loss
    # from the observed open-wing envelope. Road grade is unobserved and a
    # source of error. No claim of measured engine torque or wind-tunnel data.
    v, a = np.concatenate(power).T

    def residual(p):
        return (p[0] * 1000 / v - 0.6125 * p[1] * v * v) / 805 - 0.014 * G - a

    kw, area = least_squares(residual, [620, 1.28], loss="soft_l1", f_scale=0.35).x

    def q(c):
        return [round(float(x), 3) for x in np.nanquantile(c, [0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99])]

    heavy = [e for e in events if e["approachKph"] - e["minKph"] > 65]
    stats = dict(
        laps=sum(row["role"] == "train" for row in rows),
        heavyStops=len(heavy),
        fit=dict(points=len(v), wheelKw=round(float(kw), 2), effectiveDragArea=round(float(area), 4)),
        quantiles=[10, 25, 50, 75, 90, 95, 99],
        jerkMps3=q(abs(np.concatenate(rates))),
        proxyRateDegS=q(abs(np.concatenate(proxies))),
        **{k: q([b[k] for b in heavy]) for k in ("releaseBeforeMin", "recovery", "brakeSeconds", "lead")},
    )
    alignment = {
        k: dict(phase=ou, splits=np.round(np.median(sectors[k], axis=0)).astype(int).tolist())
        for k, ou in origins.items()
    }
    extra_alignment = {k: alignment.pop(k) for k in list(alignment) if k.endswith("-2026")}
    for name, record in [("priors", stats), ("alignment", alignment), ("era-alignment", extra_alignment)]:
        (report / f"{name}.json").write_text(json.dumps(record, indent=2) + "\n")
    print(stats, alignment)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--fetch", action="store_true", help="Fetch missing historical channels from OpenF1")
    args = ap.parse_args()
    collect(args.workspace, args.report, args.fetch)
