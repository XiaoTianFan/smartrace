"""Check deployment against pre-2026 qualifying channels around the full lap.

DRS at more than half travel is compared with the interpolated broadcast
switch. Also report open-interval overlap so long closed stretches do not
dominate agreement. Distances below use the study station, not path length.
"""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path
import numpy as np

from telemetry import Feed, GROUPS, lap_channels, save_csv
from wing import measured, PUBLISHED, spans


def wing_state(zones, n, s=None):
    if s is None:
        s = np.arange(n)
    active = np.zeros(len(s), dtype=bool)
    for start, end in zones:
        # Same threshold as the 15 m and 20 m smoothstep ramps in straightMode.ts.
        active |= (
            ((s - start) % n > 7.5)
            & ((end - s) % n > 10)
            & ((s - start) % n < (end - start) % n)
        )
    return active


def estimate(work, release):
    with (work / "wing.csv").open() as f:
        records = defaultdict(list)
        for r in csv.DictReader(f):
            if int(r["year"]) < 2025:
                records[r["layout"]].append(r)
    for key, windows in records.items():
        n = len(release[key]["state"])
        zones = [
            (round(a / 5) * 5 % n, round(b / 5) * 5 % n)
            for a, b in measured(windows, n)
        ]
        release[key]["earlier"] = wing_state(zones, n)


def simulated(work):
    zones = json.loads(Path("src/data/straight-zones.json").read_bytes())
    model = {}
    for key, config in zones.items():
        for direction, windows in config.items():
            data = np.asarray(
                json.loads(
                    (work / "laps" / f"{key}-{direction}-aeroFormula.json").read_bytes()
                )["data"]
            )
            n = float(data[1, 0] * len(data))
            if abs(n - len(data)) > 1 or not np.allclose(
                data[:, 0],
                np.linspace(0, n, len(data), endpoint=False),
                rtol=0,
                atol=1e-4,
            ):
                raise ValueError(f"Non-metre grid for {key} {direction}")
            state = wing_state(windows, n, data[:, 0])
            overlap = state & (data[:, 9] >= 1)
            if direction == "forward":
                model[key] = dict(state=state, overlap=int(overlap.sum()))
            for start, end in windows:
                seg = overlap & ((data[:, 0] - start) % n < (end - start) % n)
                yield dict(
                    layout=key,
                    direction=direction,
                    start=start,
                    end=end,
                    source=(
                        "geometry"
                        if direction == "reverse"
                        or key not in OBSERVED | set(PUBLISHED)
                        else "broadcast"
                        if key in OBSERVED
                        else "event-notes"
                    ),
                    brakeOverlapM=int(seg.sum()),
                    peakBrakePct=data[seg, 9].max(initial=0.0),
                )
    yield model


OBSERVED = {key for key, year in GROUPS.values() if year < 2026}


def observations(work, report, model):
    feed = Feed(work / "raw", False)
    phase = json.loads((report / "alignment.json").read_bytes())
    for session, (key, year) in GROUPS.items():
        if year >= 2026:
            continue
        for lap in feed.selected(session):
            ch = lap_channels(feed, lap, len(model[key]["state"]))
            yield (
                key,
                year,
                lap["rank"],
                lap["name"],
                ch["station"] - phase[key]["phase"],
                ch["open"],
                ch["brake"],
            )
    with (report / "historical.csv").open() as f:
        for row in csv.DictReader(f):
            if row["phaseM"]:
                with np.load(
                    work / "archive" / f"{row['event']}-{row['year']}-{row['rank']}.npz"
                ) as trace:
                    yield (
                        row["layout"],
                        int(row["year"]),
                        int(row["rank"]),
                        row["driver"],
                        trace["s"],
                        trace["open"],
                        trace["brake"],
                    )


def compare(work, report):
    *windows, model = simulated(work)
    estimate(work, model)
    rows = []
    for key, year, rank, driver, s, opened, brake in observations(work, report, model):
        car = model[key]
        active = car["state"]
        n = len(active)
        actual = np.interp(np.arange(n), s, opened, period=n) > 0.5
        braking = np.interp(np.arange(n), s, brake, period=n) > 0.5
        earlier = car.get("earlier") if year == 2025 else None

        def diff(sim):
            return 100 * np.mean(sim != actual)

        def overlap(sim):
            union = (sim | actual).sum()
            return 100 * (sim & actual).sum() / union if union else np.nan

        # Exclude isolated transitions shorter than a typical data interval
        # only from the event pairing. Never exclude them from error rates.
        observed = [(a, b) for a, b in spans(actual) if (b - a) % n >= 40]

        def gap(t):
            return abs((t + n / 2) % n - n / 2)

        pairs = [
            (x, y, a, b)
            for x, y in spans(active)
            for a, b in observed
            if gap(x - a) < 150 and gap(y - b) < 150
        ]
        rows.append(
            dict(
                layout=key,
                year=year,
                rank=rank,
                driver=driver,
                lengthM=n,
                simOpenM=int(active.sum()),
                actualOpenM=int(actual.sum()),
                simBrakeOverlapM=car["overlap"],
                actualBrakeOverlapM=int((braking & actual).sum()),
                disagreePct=diff(active),
                intersectionPct=overlap(active),
                simEvents=len(spans(active)),
                actualEvents=len(observed),
                pairs=len(pairs),
                openMAEM=np.mean([gap(x - a) for x, y, a, b in pairs]) if pairs else "",
                closeMAEM=np.mean([gap(y - b) for x, y, a, b in pairs])
                if pairs
                else "",
                priorDisagreePct=diff(earlier) if earlier is not None else "",
                priorIntersectionPct=overlap(earlier) if earlier is not None else "",
            )
        )
    save_csv(report / "wing-check.csv", rows)
    save_csv(report / "wing-windows.csv", windows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    args = ap.parse_args()
    compare(args.workspace, args.report)
