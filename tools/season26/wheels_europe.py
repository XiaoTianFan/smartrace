"""Read apparent steering-wheel orientation from selected European F1 onboards.

Requires the locally supplied silent 640 x 360, 50 fps broadcasts named by
layout ID. The output contains numeric observations only. No network access or
car data is needed. See docs/reference/wheels-europe.md for the measurement
convention, independent image checks and command line.
"""

from __future__ import annotations

import argparse
import json
import math
import os
from dataclasses import dataclass, replace
from pathlib import Path

if __name__ == "__main__":
    os.environ["OMP_NUM_THREADS"] = "1"
    os.environ["OPENBLAS_NUM_THREADS"] = "1"

import cv2
import numpy as np

DATA = Path(__file__).resolve().parents[2] / "data-sources/season26"
STEP = 0.1
ARC_STEP = 0.8
LEFT, TOP = 280, 226
WIDTH, HEIGHT = 168, 116


@dataclass(frozen=True)
class Panel:
    driver: str
    duration: float
    x: float  # approximate centre of upper panel at neutral, in crop pixels
    y: float
    rx: float  # search ellipse, also in crop pixels
    ry: float
    span: float  # half-width of the distinctive strip, degrees
    refs: tuple[float, ...]  # visually chosen reference exposures, lap seconds

    @property
    def limit(self):
        half = round(self.span / ARC_STEP)
        return round(self.rx * math.sin(math.radians(half * ARC_STEP)))


# Each set of image coordinates is specific to the 640 x 360 broadcast crop.
# Starting offsets are read from the two existing video manifests.
PANELS = {
    ("barcelona-gp", 2025): Panel(
        "PIA", 71.546, 84.5, 55.5, 44, 42, 31, (2, 4, 6, 20, 42, 46, 50)
    ),
    ("barcelona-gp", 2024): Panel("NOR", 71.383, 94, 53, 47, 42, 36, (0, 2, 4)),
    ("hungaroring-gp", 2025): Panel("LEC", 75.372, 79, 15, 48, 42, 27, (0,)),
    ("hungaroring-gp", 2024): Panel("NOR", 75.227, 81, 51, 43, 40, 34, (0, 4, 5, 15, 25)),
    ("imola-gp", 2025): Panel("PIA", 74.67, 84, 53, 44, 42, 31, (5, 18.5, 56)),
    ("imola-gp", 2024): Panel("VER", 74.746, 90, 55, 47, 42, 29, (5, 18.5, 28, 56, 0)),
    ("madrid-gp", 2026): Panel("NOR", 91.824, 85.5, 31.5, 44, 42, 31, (13, 15, 57)),
    ("monaco-gp", 2025): Panel("NOR", 69.954, 88, 57.5, 44, 42, 31, (2, 5, 7, 18.5, 34)),
    ("monaco-gp", 2024): Panel("LEC", 70.27, 82, 33, 48, 42, 33, (0, 2, 5, 7, 34)),
    ("monza-gp", 2025): Panel("VER", 78.792, 90, 36.5, 47, 42, 29, (15, 26, 62, 65)),
    ("monza-gp", 2024): Panel("NOR", 79.327, 67, 41, 44, 42, 33, (0, 47, 62)),
    ("zandvoort-gp", 2025): Panel("PIA", 68.662, 83, 58, 44, 42, 31, (0, 46, 56)),
    ("zandvoort-gp", 2024): Panel("NOR", 69.673, 84, 51, 45, 41, 35, (0, 1, 2)),
}


# Different light in the tunnel, and a second position for the broad grey
# strip as the top of the wheel moves relative to the camera in Hungary.
ALTERNATES = {
    ("monaco-gp", 2025): replace(PANELS["monaco-gp", 2025], refs=(2, 5, 7, 18.5, 34, 35, 39)),
    ("hungaroring-gp", 2024): replace(
        PANELS["hungaroring-gp", 2024], x=85, y=52, rx=45, ry=41, span=31
    ),
}


# Crops reviewed with the adjacent frames. In both clips an arm crosses
# the top panel and the glove briefly resembles a rotated steering mark.
# Intervals are inclusive elapsed lap seconds. Review can only reject data.
OCCLUDED = {
    ("monaco-gp", 2024): (63.5, 65.2),
    ("zandvoort-gp", 2025): (12.9, 15.0),
}


def read_video(path, clock, panel):
    stream = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])
    try:
        if not stream.isOpened():
            raise FileNotFoundError(path)
        video = (
            stream.get(cv2.CAP_PROP_FRAME_WIDTH),
            stream.get(cv2.CAP_PROP_FRAME_HEIGHT),
            stream.get(cv2.CAP_PROP_FPS),
        )
        if video != (640, 360, 50):
            raise ValueError(f"Unexpected size or frame rate for {path}")
        seq = np.empty((math.ceil(panel.duration / STEP), HEIGHT, WIDTH), np.uint8)
        cursor = 0
        for i in range(len(seq)):
            target = round((clock + i * STEP) * 50)
            while cursor < target:
                if not stream.grab():
                    raise ValueError(f"Short clip {path} at frame {cursor}")
                cursor += 1
            ok, frame = stream.read()
            if not ok:
                raise ValueError(f"Missing frame {target} of {path}")
            cursor += 1
            roi = frame[TOP : TOP + HEIGHT, LEFT : LEFT + WIDTH]
            seq[i] = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
        return seq
    finally:
        stream.release()


def peak(scores):
    """Refine a correlation maximum by three-point parabolic interpolation."""

    def offset(a, b, c):
        d = a - 2 * b + c
        return 0.5 * (a - c) / d if d < -1e-5 else 0

    _, p, _, (x, y) = cv2.minMaxLoc(scores)
    dx = offset(scores[y, x - 1], p, scores[y, x + 1]) if 0 < x < scores.shape[1] - 1 else 0
    dy = offset(scores[y - 1, x], p, scores[y + 1, x]) if 0 < y < scores.shape[0] - 1 else 0
    return x + dx, y + dy, p


def chassis(frames):
    """Remove the Zandvoort 2024 broadcast's pan and roll from the cockpit.

    A small template bank localises the fixed central halo foot. The two
    outboard decals refine the roll. Neither search uses the wheel.
    """
    cx, cy = 81, 21
    ref = frames[0]
    u, v = np.meshgrid(np.arange(-22, 23, dtype="f"), np.arange(-10, 11, dtype="f"))
    patterns = []
    for degrees in range(-27, 28, 3):
        q = math.radians(degrees)
        c, s = math.cos(q), math.sin(q)
        pattern = cv2.remap(ref, cx + c * u - s * v, cy + s * u + c * v, cv2.INTER_LINEAR)
        patterns.append((q, pattern))

    def level(img, x, y, q):
        c, s = math.cos(q), math.sin(q)
        matrix = np.array([[c, s, x - c * cx - s * cy], [-s, c, y + s * cx - c * cy]])
        return cv2.warpAffine(
            img,
            matrix,
            (img.shape[1], img.shape[0]),
            flags=cv2.WARP_INVERSE_MAP | cv2.INTER_LINEAR,
        )

    result = np.zeros_like(frames)
    for i, img in enumerate(frames):
        best = -2
        for q, pattern in patterns:
            scores = cv2.matchTemplate(img[:52], pattern, cv2.TM_CCOEFF_NORMED)
            if cv2.minMaxLoc(scores)[1] > best:
                dx, dy, best = peak(scores)
                x, y, angle = dx + 22, dy + 10, q
        if best < 0.70:
            continue
        view = level(img, x, y, angle)
        offsets = []
        for side in (-1, 1):
            start = cx + side * 34 - 16
            # The crop can clip the outside mark on the steep banking.
            mark = ref[6:23, start : start + 33]
            search = view[0:29, start - 6 : start + 39]
            a, b, score = peak(cv2.matchTemplate(search, mark, cv2.TM_CCOEFF_NORMED))
            if score >= 0.62 and max(abs(a - 6), abs(b - 6)) < 5.5:
                offsets.append((34 * side + a - 6, b - 6))
        if not offsets:
            continue
        dx, dy = offsets[-1]
        if len(offsets) == 2:
            dx -= offsets[0][0]
            dy -= offsets[0][1]
        correction = math.atan(-dy / dx)
        if abs(correction) > math.radians(6):
            continue
        angle += correction
        result[i] = level(img, x, y, angle)
    return result


def estimates(frames, g):
    """Match one upper panel, then independently locate its left and right halves."""
    unit = ARC_STEP
    mid = 144
    half = round(g.span / unit)
    arc = np.deg2rad(np.arange(-mid, mid + 1) * unit)[None, :]
    radii = (1 + np.arange(-16, 24) / g.ry)[:, None]
    x = g.x + g.rx * np.sin(arc) * radii
    y = g.y + g.ry - g.ry * np.cos(arc) * radii
    maps = cv2.convertMaps(x.astype("f"), y.astype("f"), cv2.CV_16SC2)
    limit = g.limit
    dx, dy = np.meshgrid(
        np.arange(-limit - 6, limit + 7, dtype="f"), np.arange(-14, 15, dtype="f")
    )

    def strip(img):
        return cv2.remap(img, *maps, cv2.INTER_LINEAR)

    def tangent(img, q, h):
        # Inspect the panel in a locally flat coordinate frame, allowing for
        # the ellipse's apparent foreshortening. q is positive towards the left.
        s, c = math.sin(q), math.cos(q)
        xx = g.x + dx * c - s * g.rx / g.ry * (g.ry + h - dy)
        yy = g.y + g.ry - dx * s * g.ry / g.rx - c * (g.ry + h - dy)
        return cv2.remap(img, xx.astype("f"), yy.astype("f"), cv2.INTER_LINEAR)

    reference = np.median(frames[[round(t / STEP) for t in g.refs]], axis=0)
    reference = np.sqrt(reference.astype("f") + 3)
    pattern = strip(reference)[8:30, mid - half : mid + half + 1].copy()
    bar = tangent(reference, 0, 0)

    def locate(region, i):
        search = region[:, i : i + limit + 11]
        mark = bar[6:-6, i + 6 : i + limit + 5]
        a, b, conf = peak(cv2.matchTemplate(search, mark, cv2.TM_CCOEFF_NORMED))
        return a - 6, b - 6, conf

    vals = []
    for raw in frames:
        img = np.sqrt(raw.astype("f") + 3)
        scores = cv2.matchTemplate(strip(img), pattern, cv2.TM_CCOEFF_NORMED)
        u, v, score = peak(scores)
        # Require separation from the next plausible alignment.
        gap = round(17 / unit)
        scores[:, max(0, round(u) - gap) : round(u) + gap + 1] = -2
        margin = score - scores.max()
        angle = (mid - half - u) * unit
        h = v - 8
        q = math.radians(angle)
        region = tangent(img, q, h)

        lx, ly, ls = locate(region, 0)
        rx, ry, rs = locate(region, limit + 2)
        slope = math.atan2(ly - ry, limit + 2 + rx - lx)
        vals.append((angle, h, score, margin, lx, ly, ls, rx, ry, rs, math.degrees(slope)))
    return np.array(vals, dtype=float)


def screen(frames, g, vals):
    """Measure the line between image matches. Reject low-quality observations."""
    angle, h, score, margin, lx, ly, ls, rx, ry, rs, slope = vals.T
    half = (g.limit + 2) / 2
    q = np.deg2rad(angle)
    s, c = np.sin(q), np.cos(q)
    windows = np.lib.stride_tricks.sliding_window_view(frames, (13, 13), axis=(1, 2))

    def patch(dx, dy):
        # Return to original image coordinates, with the left and right peaks
        # free to shift independently around their nominal 2 * half spacing.
        x = g.x + dx * c - s * g.rx / g.ry * (g.ry + h - dy)
        y = g.y + g.ry - dx * s * g.ry / g.rx - c * (g.ry + h - dy)
        ix, iy = np.rint(x).astype(int) - 6, np.rint(y).astype(int) - 6
        valid = (ix >= 0) & (iy >= 0) & (ix < windows.shape[2]) & (iy < windows.shape[1])
        contrast = np.zeros(len(x))
        contrast[valid] = windows[np.where(valid)[0], iy[valid], ix[valid]].std(axis=(1, 2))
        return x, y, contrast

    left_x, left_y, left_std = patch(lx - half, ly)
    right_x, right_y, right_std = patch(rx + half, ry)
    apparent = np.rad2deg(np.arctan2(left_y - right_y, right_x - left_x))
    ok = (
        (np.abs(angle) < 71)
        & (np.abs(h) <= 6)
        & (score >= 0.55)
        & (margin >= 0.08)
        & (np.minimum(ls, rs) >= 0.53)
        & (np.minimum(left_std, right_std) >= 6)
        & (np.abs(slope) < 7)
        & (np.abs(lx - rx) < 6.5)
        & (np.maximum(np.abs(ly), np.abs(ry)) < 4)
    )
    # Neighbour checks only remove observations. They never smooth or fill gaps.
    valid = np.where(ok, apparent, np.nan)
    pairs = np.abs(np.diff(valid)) < 23
    triple = pairs[:-1] & pairs[1:] & (np.abs(np.diff(valid, 2)) < 16)
    keep = np.zeros(len(valid), bool)
    for offset in range(3):
        keep[offset : offset + len(triple)] |= triple
    return [round(float(v)) if yes else None for v, yes in zip(valid, keep)]


def measure(frames, g, alternate=None):
    angles = screen(frames, g, estimates(frames, g))
    if alternate is None:
        return angles
    # Both templates are screened independently. Mask conflicting rotations.
    # There is no averaging or interpolation between the two.
    other = screen(frames, alternate, estimates(frames, alternate))
    for i, (a, b) in enumerate(zip(angles, other)):
        if a is None:
            angles[i] = b
        elif b is not None and abs(a - b) > 7:
            angles[i] = None
    return angles


def formatted(result):
    """Ten samples per line, so a full line represents exactly one second."""
    routes = []
    for route, laps in result.items():
        films = []
        for lap in laps:
            samples = lap["angles"]
            lines = [
                json.dumps(samples[i : i + 10], allow_nan=False)[1:-1]
                for i in range(0, len(samples), 10)
            ]
            metadata = [f'      "{k}": {json.dumps(v)}' for k, v in lap.items() if k != "angles"]
            metadata.append(
                '      "angles": [\n        ' + ",\n        ".join(lines) + "\n      ]"
            )
            films.append("    {\n" + ",\n".join(metadata) + "\n    }")
        routes.append(f'  "{route}": [\n' + ",\n".join(films) + "\n  ]")
    return "{\n" + ",\n".join(routes) + "\n}\n"


def run(guide_dir, check_dir, output, check=False):
    cv2.setNumThreads(1)
    primary, lanes, checks = [
        json.loads((DATA / f"{name}.json").read_text())
        for name in ("reference", "lanes", "validation-europe")
    ]
    result = {}
    for (route, year), g in PANELS.items():
        guide = primary[route]["year"] == year
        folder = guide_dir if guide else check_dir
        source = primary[route] if guide else checks[route]
        if (source["year"], source["driver"]) != (year, g.driver):
            raise ValueError(f"Unexpected driver or year for {route} {year}")
        driver = g.driver
        clock = lanes[route]["clock"] if guide else source["clock"]
        frames = read_video(folder / f"{route}.mp4", clock, g)
        if (route, year) == ("zandvoort-gp", 2024):
            frames = chassis(frames)
        angles = measure(frames, g, ALTERNATES.get((route, year)))
        if (route, year) in OCCLUDED:
            begin, end = OCCLUDED[route, year]
            for index in range(round(begin / STEP), round(end / STEP) + 1):
                angles[index] = None
        if all(a is None for a in angles):
            raise ValueError(f"No reliable steering measurements for {route} {year}")
        print(route, year, driver, len(angles) - angles.count(None), len(angles), flush=True)
        result.setdefault(route, []).append(
            {
                "year": year,
                "driver": driver,
                "method": "Optical rotation of the upper steering-wheel panel",
                "step": STEP,
                "angles": angles,
            }
        )
    if check:
        if json.loads(output.read_text()) != result:
            raise ValueError("Regenerated steering observations differ")
    else:
        output.write_text(formatted(result), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--guides", required=True, type=Path)
    parser.add_argument("--comparisons", required=True, type=Path)
    parser.add_argument("--out", type=Path, default=DATA / "wheels-europe.json")
    parser.add_argument(
        "--check", action="store_true", help="Compare against --out without writing"
    )
    args = parser.parse_args()
    run(args.guides, args.comparisons, args.out, args.check)
