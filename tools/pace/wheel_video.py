"""Optional extraction of apparent wheel orientation in four onboard views.

Input is lawfully available video-only material supplied locally. This repository
contains numerical observations and source links only. These estimators use
image coordinates, no racing line, curvature or simulated controls. They are
camera and livery specific, not calibrated steering telemetry.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from film import INPUT, REPORT, Feed, FilmArchive, channels, registration
from telemetry import save_csv

# Clip key, sample spacing in seconds, visual crop x, y. These coordinates
# refer to the 1280x720 stream without letterboxing or time resampling.
CROPS = {
    "yas24": (0.04, 518, 409),
    "yas25": (0.1, 525, 408),
    "rbr25": (0.08, 520, 451),
    "spa25": (0.08, 524, 451),
}


def frames(filename, clock, times, x, y):
    cap = cv2.VideoCapture(str(filename), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])
    try:
        if not cap.isOpened():
            raise FileNotFoundError(filename)
        if (cap.get(3), cap.get(4)) != (1280, 720):
            raise ValueError(f"Wrong resolution in {filename}")
        fps = cap.get(cv2.CAP_PROP_FPS)
        current = 0
        for t in times:
            target = round((t + clock) * fps)
            if target < current:
                raise ValueError("Input frame rate below sampling rate")
            while current < target:
                if not cap.grab():
                    raise ValueError(f"Clip ends before {target / fps}")
                current += 1
            ok, f = cap.read()
            if not ok:
                raise ValueError(f"Missing frame at {current / fps}")
            current += 1
            yield f[y : y + 250, x : x + 399]
    finally:
        cap.release()


def blobs(frame, early):
    """Principal axis and centroid of each elongated orange mark."""
    x0, y0 = 106, 80
    b, g, r = frame[y0:200, x0:333].astype("f").transpose(2, 0, 1)
    if early:
        mask = (r > 105) & (r > 0.75 * b + 62) & (r > g + 23) & (r > b + 28)
        lower, upper = 40, 1110
    else:
        mask = (r > 95) & (r > g + 21) & (r > b + 30)
        lower, upper = 70, 1000
    _, labels, stats, centers = cv2.connectedComponentsWithStats(mask.astype("B"))
    for j in np.flatnonzero((stats[1:, 4] > lower) & (stats[1:, 4] < upper)) + 1:
        i = labels == j
        ym, xm = np.nonzero(i)
        x, y = centers[j]
        u, v = xm - x, ym - y
        moment = np.mean((u + 1j * v) ** 2)
        z = np.angle(moment) * 0.5
        long, short = np.sqrt(
            0.5 * np.mean(u * u + v * v) + np.array([0.5, -0.5]) * abs(moment)
        )
        # Signed colour gradient disambiguates the neutral reference stripe
        # from other orange features on these steering wheels.
        colour = (g - b)[i]
        drift = np.mean(
            (u * np.cos(z) + v * np.sin(z)) * (colour - colour.mean())
        ) / max(long, 1)
        precision = 1 if early else 3
        yield (
            round(x + x0, precision),
            round(y + y0, precision),
            stats[j, 4],
            round(-np.degrees(z), 2 if early else 3),
            round(long, 2 if early else 3),
            round(short, 2 if early else 3),
            round(drift, 3),
        )


def stripe_angles(stream, n, early):
    rows = np.asarray(
        [(i, *pt) for i, f in enumerate(stream) for pt in blobs(f, early)]
    )
    idx, x, y, area, theta, major, minor, drift = rows.T
    if early:
        dx, dy = (216.0 - x) / 96, (198.0 - y) / 84
        limit, a, b, aspect, error, lock = 120, 6, 1.7, 1.9, 10, 77
        radius = (0.89, 1.09)
    else:
        flat = (
            (abs(theta) < 8)
            & (area > 200)
            & (major > 8)
            & (major > 1.8 * minor)
            & (drift > 10)
            & (x > 155)
            & (x < 250)
            & (y > 92)
            & (y < 131)
        )
        if flat.sum() < 50:
            raise ValueError("No neutral reference for this crop")
        x0, y0, tilt = np.median(rows[flat], axis=0)[[1, 2, 4]]
        theta = theta - tilt
        dx, dy = (x0 - x) / 92, (y0 + 82 - y) / 82
        limit, a, b, aspect, error, lock = 110, 5, 1.4, 1.65, 13, 75
        radius = (0.86, 1.16)
    # Cross-check orientation against an independent angle from the position
    # on the projected wheel ellipse. Avoid the ambiguity near vertical.
    angle = np.degrees(np.arctan2(dx, dy))
    dist = np.hypot(dx, dy)
    valid = (
        (dist >= radius[0])
        & (dist <= radius[1])
        & (area >= limit)
        & (major > a)
        & (minor > b)
        & (major > aspect * minor)
        & (abs(theta - angle) <= error)
        & (abs(theta) < lock)
    )
    values = np.full(n, np.nan)
    best = np.zeros(n)
    for i in np.flatnonzero(valid):
        j = int(idx[i])
        if area[i] >= best[j]:
            values[j] = theta[i]
            best[j] = area[i]
    return values


def template_angles(stream):
    """Unwrap the second car's button panel to scan rotations as translations."""
    phi = np.deg2rad(np.arange(-96, 96, 0.4) - 4)
    radius = np.arange(0.68, 1.28, 0.01)[:, None]
    x = (201 - 96 * np.sin(phi) * radius).astype("f")
    y = (186 - 97 * np.cos(phi) * radius).astype("f")

    def panel(f):
        img = cv2.cvtColor(f[:222, :340], cv2.COLOR_BGR2GRAY)
        roi = cv2.remap(img, x, y, cv2.INTER_LINEAR)[:, ::-1]
        return np.sqrt(roi.astype("f"))

    views = [panel(f) for f in stream]
    neutral = [views[i] for i in (0, 20, 30, 32, 40, 150, 320)]
    ref = np.median(np.stack(neutral), axis=0).astype("f")[16:46, 161:306]
    values = np.full(len(views), np.nan)
    for i, view in enumerate(views):
        m = cv2.matchTemplate(view, ref, cv2.TM_CCOEFF_NORMED)
        _, peak, _, (col, row) = cv2.minMaxLoc(m)
        m[:, max(col - 35, 0) : col + 36] = 0
        if peak > 0.54 and peak - m.max() > 0.075 and abs(row - 16) < 13:
            values[i] = (161 - col) * 0.4
    return values


def extract(films, work, report):
    cv2.setNumThreads(1)
    feed = Feed(work / "raw", False)
    archive = FilmArchive(work, False)
    clips = json.loads(INPUT.read_bytes())
    rows = []
    for key, (step, x, y) in CROPS.items():
        clip = clips[key]
        ch, L, phase, turns = channels(key, clip, work, feed, archive)
        lag = registration(clip, ch, L, phase, turns)[0]
        t = np.arange(0, ch["time"][-1], step)
        stream = frames(films / (key + ".mp4"), clip["clock"], t, x, y)
        theta = (
            template_angles(stream)
            if key == "yas25"
            else stripe_angles(stream, len(t), key == "yas24")
        )
        ok = np.isfinite(theta)
        theta[~(np.r_[False, ok[:-1]] | np.r_[ok[1:], False])] = np.nan
        station = (np.interp(t + lag, ch["time"], ch["station"]) - phase) % L
        for clock, s, angle in zip(t, station, theta):
            if 0 <= clock + lag <= ch["time"][-1]:
                rows.append(
                    {
                        "clip": key,
                        "clockS": clock,
                        "stationM": s,
                        "angleImageDeg": angle,
                    }
                )
        print(key, len(t), np.isfinite(theta).sum(), flush=True)
    save_csv(report / "wheel-observations.csv", rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--films", required=True, type=Path)
    parser.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    parser.add_argument("--report", type=Path, default=REPORT)
    args = parser.parse_args()
    extract(args.films, args.workspace, args.report)
