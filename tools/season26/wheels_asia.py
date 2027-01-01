"""Recover apparent handwheel angles from local, silent 640×360 onboard films.

Adapted from tools/pace/wheel_video.py. No map, lane code, simulated angle
or car telemetry enters the image analysis. The files in the two supplied directories
must match the exact edit and on-screen clock of the linked sources.
"""

from __future__ import annotations

import argparse
import csv
import json
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data-sources/season26"
CROP = (slice(225, 360), slice(268, 470))
STEP = 0.1
MARK = "Two-colour wheel emblem, circle fit with major-axis and colour checks"
TYPE = "Upper panel, polar template with two-sided checks and direct ridge tilt"


@dataclass(frozen=True)
class Panel:
    """Neutral feature centre x, y and projected radii in source pixels."""

    x: float
    y: float
    rx: float
    ry: float
    half_angle: float
    half_height: float
    reference: tuple[float, ...]


# Camera-specific image calibration. Values in MARKERS are approximate
# neutral locations for seeking the McLaren driver's two-tone wheel badge.
MARKERS = {
    ("shanghai-gp", 2025): (377, 263),
    ("bahrain-gp", 2025): (365, 282),
    ("lusail-gp", 2025): (367, 284),
}
PANELS = {
    ("suzuka-gp", 2025): Panel(371, 262, 47, 42, 27, 5, (5, 13)),
    ("jeddah-gp", 2025): Panel(371, 264, 47, 42, 27, 5, (0, 20, 32)),
    ("singapore-gp", 2025): Panel(360, 257.5, 44, 41, 33, 7, (0, 4, 42)),
    ("baku-gp", 2024): Panel(361, 259.5, 47, 43, 32, 7, (18.5, 23, 42)),
    ("shanghai-gp", 2024): Panel(362, 307.5, 47, 42, 29, 5.5, (0, 0.8, 4)),
    ("suzuka-gp", 2024): Panel(361, 307.5, 47, 42, 28, 5.5, (0.8, 4)),
    ("singapore-gp", 2024): Panel(365, 268, 47, 42, 35, 6.5, (0, 4, 42)),
    ("bahrain-gp", 2023): Panel(356, 307, 47, 42, 28, 5.5, (0.8, 4, 7)),
    ("lusail-gp", 2024): Panel(376, 277.5, 47, 42, 28, 5.5, (0, 4, 7)),
    ("jeddah-gp", 2023): Panel(364, 309.5, 47, 42, 28, 5.5, (0, 0.8, 4)),
    ("baku-gp", 2023): Panel(375, 286.5, 47, 43, 32, 7, (0, 0.8, 7)),
}


def read_frames(path: Path, clock: float, duration: float) -> np.ndarray:
    """Take exactly one source frame per sample in the original edit."""
    cap = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])
    try:
        if not cap.isOpened():
            raise FileNotFoundError(path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        resolution = (cap.get(cv2.CAP_PROP_FRAME_WIDTH), cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if resolution != (640, 360) or fps != 50:
            raise ValueError(f"Expected 640x360 at 50 fps, got {resolution} at {fps} in {path}")
        samples = np.arange(0, duration, STEP)
        out = np.empty((len(samples), 135, 202, 3), np.uint8)
        cursor = 0
        for i, t in enumerate(samples):
            target = round((clock + t) * fps)
            while cursor < target:
                if not cap.grab():
                    raise ValueError(f"Clip ends before frame {target} in {path}")
                cursor += 1
            ok, f = cap.read()
            if not ok:
                raise ValueError(f"Missing frame {target} in {path}")
            cursor += 1
            out[i] = f[CROP]
        return out
    finally:
        cap.release()


@dataclass(frozen=True)
class BadgeCut:
    red: int
    over_green: int
    over_blue: int
    min_area: int
    max_area: int
    min_major: float
    min_minor: float
    radial_error: float


# A second exposure range recovers dimmer colours, with stricter
# agreement on the projected orbit to reject highlights on the helmet.
BRIGHT = BadgeCut(86, 18, 35, 36, 195, 3, 0.9, 2.25)
DIM = BadgeCut(66, 5, 24, 28, 235, 2.8, 0.8, 1.9)


def coloured_features(frame, cut):
    """Find the badge without confusing the orange stitching on the gloves."""
    b, g, r = frame.astype("f").transpose(2, 0, 1)
    mask = (r > cut.red) & (r > g + cut.over_green) & (r > b + cut.over_blue)
    _, labels, stats, centres = cv2.connectedComponentsWithStats(mask.astype("B"))
    for j in np.flatnonzero((stats[1:, 4] >= cut.min_area) & (stats[1:, 4] <= cut.max_area)) + 1:
        x, y = centres[j]
        if not (34 <= x <= 160 and 28 <= y <= 116):
            continue
        left, top, w, h, _ = stats[j]
        yy, xx = np.nonzero(labels[top : top + h, left : left + w] == j)
        xx += left
        yy += top
        u, v = xx - x, yy - y
        moment = np.mean((u + 1j * v) ** 2)
        phi = np.angle(moment) / 2
        major, minor = np.sqrt((np.mean(u * u + v * v) + np.array([1, -1]) * abs(moment)) / 2)
        if major < cut.min_major or minor < cut.min_minor or major < 1.5 * minor:
            continue
        # The red and amber discs must be in the right order. A signed
        # colour moment rejects highlights, stitches and helmet lettering.
        along = (u * np.cos(phi) + v * np.sin(phi)) / major
        tint = np.mean(along * (g[yy, xx] - b[yy, xx]))
        green = np.mean(along * g[yy, xx])
        yield (x + CROP[1].start, y + CROP[0].start, -np.degrees(phi), major, minor, tint, green)


def badge_angles(frames, neutral, cut):
    """Cross-check the centroid's rotation against the independent badge axis."""
    rows = np.array([(i, *p) for i, f in enumerate(frames) for p in coloured_features(f, cut)])
    if not len(rows):
        raise ValueError("No coloured wheel features in this edit")
    i, x, y, theta, major, minor, tint, green = rows.T
    flat = (
        (abs(theta) < 7)
        & (abs(x - neutral[0]) < 9)
        & (abs(y - neutral[1]) < 4)
        & (major > 4)
        & (minor > 1.2)
        & (tint > 4)
        & (green > 10)
    )
    if flat.sum() < 30:
        raise ValueError("Cannot identify the neutral wheel badge")
    x0, y0, tilt = np.median(rows[flat], axis=0)[1:4]
    dx, dy = x0 - x, y - y0
    good = (
        (tint > 2)
        & (green > 7)
        & (minor > cut.min_minor)
        & (major > cut.min_major)
        & (major > 1.6 * minor)
        & (abs(theta - tilt) < 73)
    )

    # Robust circle in image coordinates. Only the badge motion determines
    # the pivot. Use an approximate 46 px orbit to reject outlying blobs.
    initial = np.degrees(np.arctan2(dx, 46 - dy))
    use = good & (abs(theta - tilt - initial) < 10) & (abs(np.hypot(dx, 46 - dy) - 46) < 4.5)
    if np.count_nonzero(use & (abs(initial) > 17)) < 15:
        raise ValueError("Insufficient visible rotation for a circle fit")
    A = np.c_[2 * dx, 2 * dy, np.ones_like(dx)]
    b = dx * dx + dy * dy
    w = np.ones_like(b)
    for _ in range(4):
        cx, cy, _ = np.linalg.lstsq(A[use] * w[use, None], b[use] * w[use], rcond=None)[0]
        residual = np.hypot(dx - cx, dy - cy) - np.hypot(cx, cy)
        w = 1 / np.sqrt(1 + residual**2)
    if not (34 <= cy <= 57 and abs(cx) <= 7):
        raise ValueError("Implausible badge orbit in this crop")
    angle = np.degrees(np.arctan2(dx - cx, cy - dy) - np.arctan2(-cx, cy))
    valid = good & (abs(theta - tilt - angle) < 9) & (abs(residual) < cut.radial_error)
    # Reject multiple plausible markers rather than selecting a glove logo.
    idx = i[valid].astype(int)
    unique = np.bincount(idx, minlength=len(frames))[idx] == 1
    out = np.full(len(frames), np.nan)
    out[idx[unique]] = angle[valid][unique]
    return out


def supported(a):
    """Retain only runs of 3+ direct measurements, with no gap filling."""
    near = abs(np.diff(a)) <= 14
    centre = np.r_[False, near] & np.r_[near, False]
    accept = (
        centre
        | (np.r_[False, centre[:-1]] & np.r_[False, near])
        | (np.r_[centre[1:], False] & np.r_[near, False])
    )
    return np.where(accept, a, np.nan)


DANGLE = 0.5
DR = 0.5


def polar_map(p):
    """Project the orbit of the upper wheel rim onto a horizontal strip."""
    t = -np.deg2rad(np.arange(-110, 110.01, DANGLE))
    dr = np.arange(-13, 13.01, DR)[:, None]
    x = p.x - CROP[1].start - (p.rx - dr * p.rx / p.ry) * np.sin(t)
    y = p.y - CROP[0].start + p.ry - (p.ry - dr) * np.cos(t)
    return cv2.convertMaps(x.astype("f"), y.astype("f"), cv2.CV_16SC2)


def correlation(a, b):
    return np.mean((a - a.mean()) * (b - b.mean())) / max(a.std() * b.std(), 0.01)


def seek(panel, template, col0, row0):
    """Reject similar peaks, large radial excursions or a hidden end."""
    scores = cv2.matchTemplate(panel, template, cv2.TM_CCOEFF_NORMED)
    _, score, _, (col, row) = cv2.minMaxLoc(scores)
    angle, shift = (col0 - col) * DANGLE, (row - row0) * DR
    if score < 0.64 or abs(angle) > 76 or abs(shift) > 3.5:
        return
    other = round(15 / DANGLE)
    scores[:, max(0, col - other) : col + other + 1] = 0
    if score - scores.max() < 0.1:
        return
    h, w = template.shape
    patch = panel[row : row + h, col : col + w]
    for half in (slice(0, w // 2), slice(w // 2, None)):
        if correlation(patch[:, half], template[:, half]) < 0.52:
            return
    return angle, shift


def read_strip(gray, p, pose):
    """Measure the slope of the upper panel or its lettering in the source image.

    A polar match supplies the search window only. Fit the actual ridge on
    a rotated copy of the original image, then rotate its slope back into
    image space. This allows for perspective and a curved wheel lip.
    """
    angle, shift = pose
    t = np.deg2rad(angle)
    x = p.x - CROP[1].start - (p.rx - shift * p.rx / p.ry) * np.sin(t)
    y = p.y - CROP[0].start + p.ry - (p.ry - shift) * np.cos(t)
    tangent = np.arctan2(p.ry * np.sin(t), p.rx * np.cos(t))
    u = np.arange(-18, 19, dtype="f")
    v = np.arange(-7, 7.1, 0.5, dtype="f")[:, None]
    xm = (x + u * np.cos(tangent) + v * np.sin(tangent)).astype("f")
    ym = (y - u * np.sin(tangent) + v * np.cos(tangent)).astype("f")
    if (
        xm.min() < 0
        or xm.max() >= gray.shape[1] - 1
        or ym.min() < 0
        or ym.max() >= gray.shape[0] - 1
    ):
        return np.nan
    patch = cv2.remap(gray, xm, ym, cv2.INTER_LINEAR).astype("f")
    contrast = np.mean(patch.max(axis=0) - patch[[0, -1]].mean(axis=0))
    if contrast < 23:
        return np.nan
    strength = np.maximum(0, patch - patch.min(axis=0) - 4)
    strength *= 1 - (v / 7.1) ** 4
    mass = np.maximum(strength.sum(axis=0), 1)
    height = (strength * v).sum(axis=0) / mass
    w = mass**0.6
    w /= w.sum()
    uc, vc = w @ u, w @ height
    if min(w[u < 0].sum(), w[u > 0].sum()) < 0.32 or abs(uc) > 3.5 or abs(vc) > 1.75:
        return np.nan
    slope = ((u - uc) * w) @ (height - vc) / max((w * (u - uc)) @ (u - uc), 1)
    residual = np.sqrt((height - vc - slope * (u - uc)) ** 2 @ w)
    direct = np.degrees(tangent - np.arctan(slope))
    if residual > 0.75 or abs(direct - angle) > 9:
        return np.nan
    return direct


def strip_angles(frames, p):
    warp = polar_map(p)

    def unwrap(gray):
        return np.sqrt(cv2.remap(gray, *warp, cv2.INTER_LINEAR).astype("f"))

    neutral = np.array([round(t / STEP) for t in p.reference])
    ref = np.median(
        [unwrap(cv2.cvtColor(frames[i], cv2.COLOR_BGR2GRAY)) for i in neutral], axis=0
    ).astype("f")
    w, h = round(p.half_angle / DANGLE), round(p.half_height / DR)
    x, y = ref.shape[1] // 2 - w, ref.shape[0] // 2 - h
    template = ref[y : y + 2 * h + 1, x : x + 2 * w + 1].copy()
    out = np.full(len(frames), np.nan)
    for i, frame in enumerate(frames):
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        pose = seek(unwrap(gray), template, x, y)
        if pose is not None:
            out[i] = read_strip(gray, p, pose)
    tilt = np.nanmedian(out[neutral])
    if not np.isfinite(tilt) or abs(tilt) > 6:
        raise ValueError("Missing or tilted neutral panel")
    return out - tilt


# These panels change appearance across sun, shade and artificial light.
# Demand agreement where both exposures give a fit.
SHADOW = {
    ("baku-gp", 2023): Panel(375, 286, 47, 43, 32, 7, (12.5, 18.5, 42)),
    ("singapore-gp", 2024): Panel(365, 267.5, 47, 42, 36, 6.5, (32.5, 60, 74)),
    ("baku-gp", 2024): Panel(363, 259.5, 47, 43, 31, 6.5, (0, 7, 9)),
}


def combine(main, extra):
    merged = np.where(np.isfinite(main), main, extra)
    merged[abs(main - extra) > 5] = np.nan
    return merged


# Human review exclusions in lap seconds (inclusive). The top edge is briefly
# visible in Singapore's dark section but the lettering cannot be confirmed.
REVIEW_MASKS = {
    ("singapore-gp", 2025): ((56.3, 56.5),),
}


def checked(key, values):
    for first, last in REVIEW_MASKS.get(key, ()):
        values[round(first / STEP) : round(last / STEP) + 1] = np.nan
    return supported(values)


# The bare Singapore 2024 rim can vanish in shadow while its red and blue
# LED groups remain legible. These constants refer to the visible LED row.

LED_METHOD = TYPE + " plus red and blue shift light slope"


def led_tilt(f):
    """Read a collinear sequence of lights against a dark background.

    Use the measured position of the row at rest and its projected radius
    to search for a plausible row. Require a red group preceding the blue,
    both large enough for a slope, and reject conflicting slopes.
    """
    patch = f[42:95, 38:160]
    b, g, r = patch.astype("f").transpose(2, 0, 1)
    value = np.maximum(np.maximum(patch[:, :, 0], patch[:, :, 1]), patch[:, :, 2])
    highlights = value.astype("f") - cv2.medianBlur(value, 7) > 32
    warm = highlights & (r > 98) & (r > g + 30) & (r > b + 28)
    cool = highlights & (b > 100) & (b > r + 30) & (b > g + 20)
    if warm.sum() < 5 or cool.sum() < 4:
        return np.nan
    iy, ix = np.nonzero(warm | cool)
    red = warm[iy, ix]
    angles = np.arange(-65, 66, 5)
    t = np.deg2rad(angles[:, None])
    dx = ix - 60 + 39 * np.sin(t)
    dy = iy - 10 - 34 * (1 - np.cos(t))
    u = dx * np.cos(t) - dy * np.sin(t)
    v = dx * np.sin(t) + dy * np.cos(t)
    keep = (abs(v) < 4) & (u >= -13) & (u <= 24)
    candidates = np.flatnonzero((keep[:, red].sum(axis=1) >= 5) & (keep[:, ~red].sum(axis=1) >= 4))
    hits = []
    for j in candidates:
        for offset in (-2.5, -1, 0, 1, 2.5):
            selection = keep[j] & (abs(v[j] - offset) < 1.45)
            if selection.sum() < 10:
                continue
            left = u[j, selection & red]
            right = u[j, selection & ~red]
            if (
                len(left) < 5
                or len(right) < 4
                or left.mean() >= 7
                or right.mean() <= 7
                or right.min() <= left.max() - 1
                or right.mean() - left.mean() <= 8
                or np.ptp(left) <= 6
                or np.ptp(right) <= 3
                or right.max() - left.min() < 16
            ):
                continue
            x, y = u[j, selection], v[j, selection]
            if np.diff(np.sort(x)).max() > 6:
                continue
            x = x - x.mean()
            slope = (x @ y) / (x @ x)
            error = (y - slope * x).std()
            tilt = angles[j] - np.degrees(np.arctan(slope))
            if abs(tilt - angles[j]) <= 7 and error <= 1.1:
                hits.append((len(x), tilt))
    if not hits:
        return np.nan
    best, tilt = max(hits, key=lambda x: x[0])
    if any(abs(a - tilt) > 5 and n >= 0.85 * best for n, a in hits):
        return np.nan
    return tilt


def observe(frames, key):
    if key in MARKERS:
        method = MARK
        bright = badge_angles(frames, MARKERS[key], BRIGHT)
        dim = badge_angles(frames, MARKERS[key], DIM)
        angles = combine(supported(bright), supported(dim))
    else:
        method, angles = TYPE, strip_angles(frames, PANELS[key])
    if key in SHADOW:
        other = strip_angles(frames, SHADOW[key])
        angles = combine(supported(angles), supported(other))
    if key == ("singapore-gp", 2024):
        leds = np.array([led_tilt(f) for f in frames])
        tilt = np.median(leds[[round(t / STEP) for t in (60, 70)]])
        if not np.isfinite(tilt) or abs(tilt) > 5:
            raise ValueError("Missing or tilted reference LED strip")
        angles = combine(supported(angles), supported(leds - tilt))
        method = LED_METHOD
    return method, checked(key, angles)


def record(year, driver, method, a):
    angles = [(round(float(v), 1) or 0.0) if np.isfinite(v) else None for v in a]
    return {"year": year, "driver": driver, "method": method, "step": STEP, "angles": angles}


def sources():
    """Read only edit offsets, film identities and sample durations."""
    metadata = json.loads((DATA / "reference.json").read_bytes())
    offsets = json.loads((DATA / "lanes.json").read_bytes())
    comparison = json.loads((DATA / "validation-asia.json").read_bytes())
    with (ROOT / "docs/pace/season26/clock-checks.csv").open() as handle:
        laps = {(r["layout"], int(r["year"])): r for r in csv.DictReader(handle)}
    todo = set(MARKERS) | set(PANELS)
    for layout in comparison:
        for guide in (True, False):
            info = metadata[layout] if guide else comparison[layout]
            year, driver = info["year"], info["driver"]
            key = (layout, year)
            if key not in todo:
                continue
            todo.remove(key)
            clock = offsets[layout]["clock"] if guide else info["clock"]
            lap = laps[key]
            if lap["driver"] != driver or lap["source"] != info["onboard"]:
                raise ValueError(f"Mismatched onboard edit for {key}")
            yield key, driver, guide, clock, float(lap["lapS"])
    if todo:
        raise ValueError(f"Missing source metadata for {todo}")


def export(data):
    """Keep one row per second as in wheels_americas.py."""
    lines = ["{"]
    for track, films in data.items():
        lines.append(f'  "{track}": [')
        for row in films:
            lines.append("    {")
            for key in ("year", "driver", "method", "step"):
                lines.append(f'      "{key}": {json.dumps(row[key], ensure_ascii=False)},')
            lines.append('      "angles": [')
            a = row["angles"]
            for i in range(0, len(a), 10):
                lines.append("        " + json.dumps(a[i : i + 10], allow_nan=False)[1:-1] + ",")
            lines[-1] = lines[-1][:-1]
            lines.extend(("      ]", "    },"))
        lines[-1] = lines[-1][:-1]
        lines.append("  ],")
    lines[-1] = lines[-1][:-1]
    lines.append("}")
    text = "\n".join(lines) + "\n"
    assert json.loads(text) == data
    return text


def extract(args):
    cv2.setNumThreads(1)
    data = {}
    for key, driver, guide, clock, duration in sources():
        layout, year = key
        path = (args.guides if guide else args.comparisons) / f"{layout}.mp4"
        method, a = observe(read_frames(path, clock, duration), key)
        visible = np.isfinite(a).sum()
        if not visible:
            raise ValueError(f"No visible wheel in {path}")
        sample = record(year, driver, method, a)
        print(
            layout,
            year,
            driver,
            visible,
            "of",
            len(a),
            "visible,",
            np.sum(abs(np.array(sample["angles"], float)) >= 10),
            "at least 10 degrees",
            flush=True,
        )
        data.setdefault(layout, []).append(sample)
    if args.check:
        if json.loads(args.out.read_bytes()) != data:
            raise ValueError("Regenerated measurements differ")
    else:
        args.out.write_text(export(data), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--guides", type=Path, required=True)
    parser.add_argument("--comparisons", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=DATA / "wheels-asia.json")
    parser.add_argument("--check", action="store_true")
    extract(parser.parse_args())
