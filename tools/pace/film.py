"""Align visual road-use annotations to a study without the simulated path.

All film scores are computed after generation. Only role=guide can supply
a training cue. Never infer the width of a gap from the broadcast map.
"""

from __future__ import annotations

import argparse
from collections import defaultdict
import csv
import json
from pathlib import Path

import numpy as np

from archive import Archive
from telemetry import Feed, GROUPS, align, lap_channels, save_csv

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / "docs/pace"
INPUT = Path(__file__).with_name("onboards.json")


class FilmArchive(Archive):
    """Use a named driver, including Bottas on pole after a grid penalty."""

    def get(self, name, item):
        result = super().get(name, item)
        if item == "results":
            return [p for p in result if p["abbreviation"] == self.driver]
        return result


def channels(key, clip, work, feed, archive, *, timing_report=None):
    event, layout, year, driver = (
        clip[k] for k in ("event", "layout", "year", "driver")
    )
    if isinstance(event, int):
        assert GROUPS[event] == (layout, year)
        source = feed
        lap = next(p for p in feed.selected(event) if p["name"] == driver)
    else:
        source = archive
        archive.driver = driver
        (lap,) = source.selected(year, event)
    road = json.loads((work / "roads" / (layout + "-forward-road.json")).read_bytes())
    L = road["length"]
    ch = lap_channels(source, lap, L)
    # In 2019 Hockenheim the XY signal fails registration. Fit the visual
    # pass directly to the numbered turns. For the separate speed and
    # pedal comparison use the independently mapped control-line clock.
    if key == "hok19":
        phase = 0.0
        if timing_report is not None:
            from timing_maps import registrations, historic_phase
            phase = historic_phase(ch, lap, registrations(timing_report)[layout], L)
    else:
        phase = align(source, lap, ch, np.asarray(road["road"]), L)[0]
    corners = {k["id"][1:]: L * k["apexU"] for k in road["corners"]}
    return ch, L, phase, corners


def registration(clip, ch, length, phase, corners):
    marks = clip["landmarks"].split()
    if len(marks) % 2 or len(marks) < 12:
        raise ValueError("Use at least six whole-lap landmarks")
    ref = np.array([corners[t] for t in marks[::2]])
    frame = np.array(marks[1::2], float)
    projected = np.interp((ref + phase) % length, ch["station"], ch["time"])
    lag = projected - frame
    offset = np.median(lag)
    mad = np.median(abs(lag - offset))
    return offset, mad, lag


# These are broad categories as seen between the painted edges. No measured
# widths or steering angles are available from these cameras.
LABELS = {"L": 2, "l": 1, "c": 0, "r": -1, "R": -2}
NAMES = {v: k for k, v in LABELS.items()}


def samples(clip):
    events = []
    for stream, offset in [("samples", 0.0), ("halves", 0.5)]:
        for i, value in enumerate(clip.get(stream, "").replace(" ", "")):
            if value != "-":
                events.append((i + offset, LABELS[value]))
    return sorted(events)


def annotate(work, report, fetch):
    feed, archive = Feed(work / "raw", fetch), FilmArchive(work, fetch)
    clips = json.loads(INPUT.read_bytes())
    data, checks, landmarks = [], [], []
    display = defaultdict(list)
    for key, clip in clips.items():
        ch, L, phase, corners = channels(key, clip, work, feed, archive)
        lag, mad, delta = registration(clip, ch, L, phase, corners)
        # Constant shift for the entire lap. It absorbs clock offsets,
        # front-axle vs antenna timing, and where the road study starts.
        # Never stretch an individual corner to improve the score.
        T = ch["time"][-1]
        if abs(lag) > 3 or mad > 0.65:
            raise ValueError(f"Review video alignment for {key}")

        def station(t):
            return (np.interp(t + lag, ch["time"], ch["station"]) - phase) % L

        marks = clip["landmarks"].split()
        residuals = []
        for marker, sec, local in zip(marks[::2], marks[1::2], delta):
            projected = station(float(sec))
            err = projected - corners[marker]
            residuals.append(abs(err))
            landmarks.append(
                dict(
                    clip=key,
                    turn="T" + marker,
                    clockS=sec,
                    roadM=corners[marker],
                    projectedM=projected,
                    residualM=err,
                    clockDifferenceS=local,
                )
            )
        meta = dict(
            clip=key,
            layout=clip["layout"],
            year=clip["year"],
            driver=clip["driver"],
            role=clip["role"],
        )
        shown = []
        for t, lane in samples(clip):
            if not 0 <= t + lag <= T:
                continue
            s = station(t)
            video = t + clip["clock"]
            pace = np.interp(t + lag, ch["time"], ch["speed"])
            data.append(
                dict(
                    **meta,
                    videoS=video,
                    clockS=t,
                    telemetryS=t + lag,
                    stationM=s,
                    speedKph=pace,
                    lane=NAMES[lane],
                )
            )
            shown.append([round(float(s)), lane, round(video * 10)])
        checks.append(
            dict(
                **meta,
                lapS=T,
                frames=len(shown),
                phaseM=phase,
                landmarks=len(marks) // 2,
                clockCorrectionS=lag,
                clockMadS=mad,
                medianResidualM=np.median(residuals),
                p90ResidualM=np.quantile(residuals, 0.90),
                source=clip["url"],
            )
        )
        display[clip["layout"]].append(
            dict(
                year=clip["year"],
                driver=clip["driver"],
                role=clip["role"],
                url=clip["url"],
                points=sorted(shown),
            )
        )
    save_csv(report / "onboards.csv", data)
    save_csv(report / "clock-checks.csv", checks)
    save_csv(report / "landmarks.csv", landmarks)
    if report.resolve() == REPORT:
        (ROOT / "src/data/visual-laps.json").write_text(
            json.dumps(display, separators=(",", ":")) + "\n"
        )
    print(
        len(clips),
        "onboards",
        len(display),
        "layouts",
        len(data),
        "labels",
        len(landmarks),
        "landmarks",
    )


def read_labels(report):
    with (report / "onboards.csv").open() as f:
        data = defaultdict(list)
        for row in csv.DictReader(f):
            data[row["clip"]].append(row)
    return data


def coalesce(bins, L, size=5, minimum=15):
    chunks = []
    for i, lane in enumerate(bins):
        if not np.isfinite(lane):
            continue
        if chunks and chunks[-1][1] == i * size and chunks[-1][2] == lane:
            chunks[-1][1] = min((i + 1) * size, L)
        else:
            chunks.append([i * size, min((i + 1) * size, L), int(lane)])
    return [entry for entry in chunks if entry[1] - entry[0] >= minimum]


def direct(traces, L):
    """Use short windows. Only bridge consecutive labels that agree.
    Drop opposing/uncertain votes, even for a single discrepant lap."""
    grid = np.arange(0, L, 5) + 2.5
    votes = []
    for rows in traces:
        t = np.array([float(q["clockS"]) for q in rows])
        s = np.array([float(q["stationM"]) for q in rows])
        labels = np.array([LABELS[q["lane"]] for q in rows])
        speed = np.array([float(q["speedKph"]) / 3.6 for q in rows])
        d = abs((grid[:, None] - s + L / 2) % L - L / 2)
        nearest = d.argmin(axis=1)
        radius = np.clip(0.35 * speed, 10, 22)
        vote = np.where(d.min(axis=1) <= radius[nearest], labels[nearest], np.nan)
        # Consecutive visible observations only. Do not extend trends
        # through a transition, a skipped second or a camera cut.
        for j in range(len(t) - 1):
            a, b = labels[j : j + 2]
            if t[j + 1] - t[j] <= 1.01 and a == b:
                zone = (grid - s[j]) % L <= ((s[j + 1] - s[j]) % L)
                vote[zone] = a
        votes.append(vote)
    v = np.stack(votes)
    finite = np.isfinite(v)
    lo = np.min(np.where(finite, v, 10), axis=0)
    hi = np.max(np.where(finite, v, -10), axis=0)
    choice = np.where(lo > 0, lo, np.where(hi < 0, hi, np.where(hi == lo, 0, np.nan)))
    choice[~finite.any(axis=0)] = np.nan
    return coalesce(choice, L)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=REPORT)
    parser.add_argument("--fetch", action="store_true")
    args = parser.parse_args()
    annotate(args.workspace, args.report, args.fetch)


if __name__ == "__main__":
    main()
