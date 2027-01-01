"""Sample apparent steering angles from public, local video-only onboard clips.

The only inputs are cockpit images, clip identifiers and the lap clock.
Each estimator is specific to its camera, wheel markings and resolution. See docs/reference/wheels-americas.md for calibration and limitations.
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
from pathlib import Path

os.environ["OMP_NUM_THREADS"] = "1"
os.environ["OPENBLAS_NUM_THREADS"] = "1"

import cv2
import numpy as np

cv2.setNumThreads(1)

SOURCE = Path(__file__).resolve().parents[2] / "data-sources" / "season26"
STEP = 0.1
CROP_X, CROP_Y = 279, 208


def panels(filename, clock, lap):
    """Use the frame nearest the requested lap time, preserving the source fps."""
    cap = cv2.VideoCapture(str(filename), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])
    try:
        if not cap.isOpened():
            raise FileNotFoundError(filename)
        fps = cap.get(cv2.CAP_PROP_FPS)
        if (
            cap.get(cv2.CAP_PROP_FRAME_WIDTH),
            cap.get(cv2.CAP_PROP_FRAME_HEIGHT),
            fps,
        ) != (640, 360, 50):
            raise ValueError(f"Expected 640x360 at 50 fps: {filename}")
        count = int(np.ceil(lap / STEP))
        frames = np.empty((count, 141, 167, 3), np.uint8)
        current = 0
        for i in range(count):
            target = round((clock + i * STEP) * fps)
            while current < target:
                if not cap.grab():
                    raise ValueError(f"Missing frame {current} in {filename}")
                current += 1
            ok, frame = cap.read()
            if not ok:
                raise ValueError(f"Missing frame {current} in {filename}")
            current += 1
            frames[i] = frame[CROP_Y:349, CROP_X:446]
        return frames
    finally:
        cap.release()


def supported(values, limit=32, minimum=3):
    """Only reject. Never smooth, bridge a gap, or copy a previous angle."""
    theta = values.copy()
    jumps = np.flatnonzero(abs(np.diff(theta)) > limit)
    theta[jumps] = np.nan
    theta[jumps + 1] = np.nan
    ends = np.diff(np.r_[0, 1 * np.isfinite(theta), 0])
    for lo, hi in zip(np.flatnonzero(ends == 1), np.flatnonzero(ends == -1)):
        if hi - lo < minimum:
            theta[lo:hi] = np.nan
    return theta


def unwrap(frames, center, mode, spread=115, bands=11):
    """Turn apparent rotation into a horizontal image shift in half degrees."""
    cx, cy, radius = center
    azimuth = np.deg2rad(np.arange(-spread, spread + 0.25, 0.5))
    rho = radius + np.arange(-bands, bands + 1)[:, None]
    x = (cx - rho * np.sin(azimuth)).astype("f")
    y = (cy - rho * np.cos(azimuth)).astype("f")
    maps = cv2.convertMaps(x, y, cv2.CV_16SC2)
    views = np.empty((len(frames), *x.shape), "f")
    for i, frame in enumerate(frames):
        patch = cv2.remap(frame, *maps, cv2.INTER_LINEAR)
        if mode == "red":
            b, g, r = patch.astype("f").transpose(2, 0, 1)
            views[i] = np.maximum(0, r - 0.4 * g - 0.6 * b)
        else:
            views[i] = np.sqrt(cv2.cvtColor(patch, cv2.COLOR_BGR2GRAY).astype("f"))
    return views


def match(views, neutral, span=34, offset=0, border=5, margin=13):
    """Match an annular strip against neutral. Keep a competing-peak score."""
    n, h, w = views.shape
    # Each column spans half a degree. Coordinates increase counter-clockwise.
    a = w // 2 + 2 * (offset - span)
    b = w // 2 + 2 * (offset + span) + 1
    ref = np.median(views[neutral, border : h - border, a:b], axis=0).astype("f")
    out = np.empty((n, 4))
    for i, frame in enumerate(views):
        score = cv2.matchTemplate(frame, ref, cv2.TM_CCOEFF_NORMED)
        _, peak, _, (x, y) = cv2.minMaxLoc(score)
        left = score[y, max(0, x - 1)]
        right = score[y, min(score.shape[1] - 1, x + 1)]
        # Quadratic refinement, then suppress the main lobe before testing alternatives.
        fraction = 0.5 * (right - left) / max(2 * peak - left - right, 1e-5)
        score[:, max(0, x - 2 * margin) : x + 2 * margin + 1] = -2
        out[i] = ((x + fraction - a) * 0.5, peak, peak - np.max(score), y - border)
    return np.round(out, 4)


def clear(result, score, margin, drift=3, bound=73):
    angle, peak, lead, radial_shift = result.T
    return (
        (peak >= score)
        & (lead >= margin)
        & (abs(radial_shift) <= drift)
        & (abs(angle) < bound)
    )


def components(frame):
    """Locate elongated papaya decals with the wheel's red-to-yellow gradient."""
    b, g, r = frame.astype("f").transpose(2, 0, 1)
    color = (r > 82) & (r > g + 20) & (r > b + 27)
    _, label, bbox, pts = cv2.connectedComponentsWithStats(color.astype("B"))
    for j in np.flatnonzero((bbox[1:, 4] >= 28) & (bbox[1:, 4] <= 310)) + 1:
        xmin, ymin, width, height, area = bbox[j]
        x, y = pts[j]
        if max(width, height) < 8:
            continue
        yy, xx = np.nonzero(label[ymin : ymin + height, xmin : xmin + width] == j)
        yy += ymin
        xx += xmin
        z = xx - x + 1j * (yy - y)
        # A component's complex second moment encodes twice its long-axis angle.
        moment = np.mean(z * z)
        theta = 0.5 * np.angle(moment)
        aa = 0.5 * np.mean(z.real * z.real + z.imag * z.imag)
        major = np.sqrt(aa + 0.5 * abs(moment))
        minor = np.sqrt(max(0.0, aa - 0.5 * abs(moment)))
        if major < 2.8 or minor < 0.8 or major < 1.5 * minor:
            continue
        axis = (z.real * np.cos(theta) + z.imag * np.sin(theta)) / major
        # Test the direction of the green gradient along the component.
        green = g[yy, xx]
        grad_green = np.mean(axis * green)
        grad_gb = np.mean(axis * (green - b[yy, xx]))
        yield x, y, -np.rad2deg(theta), float(area), major, minor, grad_gb, grad_green


def points(frames):
    marks = [(i, *row) for i, f in enumerate(frames) for row in components(f)]
    if not marks:
        raise ValueError("Wheel stripe was not visible in this clip")
    return np.asarray(marks)


def ridge_visible(frames, center, angles):
    """Check for a coherent line of bright lettering in the original image."""
    ids = np.flatnonzero(np.isfinite(angles))
    theta = np.deg2rad(angles[ids, None, None])
    cx, cy, radius = center
    c, s = np.cos(theta), np.sin(theta)
    v = np.arange(-9, 10)[None, :, None]
    u = np.arange(-19, 20)[None, None, :]
    x = (cx - (radius - v) * s + u * c).astype("f")
    y = (cy - (radius - v) * c - u * s).astype("f")
    patch = np.empty_like(x)
    for j, i in enumerate(ids):
        pix = cv2.remap(frames[i], x[j], y[j], cv2.INTER_LINEAR)
        patch[j] = cv2.cvtColor(pix, cv2.COLOR_BGR2GRAY)
    # Estimate each column's lettering height using high contrast relative to the dark rim.
    base = np.median(patch[:, [0, 1, 2, -3, -2, -1], :], axis=1)
    weight = np.maximum(0, patch - base[:, None, :] - 6)
    # Give each column one vote, preventing a single highlight from owning the fit.
    valid = np.max(weight, axis=1) > 6
    weight = weight**2
    height = (v * weight).sum(1) / np.maximum(1.0, weight.sum(1))

    def slope(mask):
        count = np.maximum(mask.sum(1, keepdims=True), 1)
        delta = u[0] - (u[0] * mask).sum(1, keepdims=True) / count
        a = (delta * height * mask).sum(1) / np.maximum((delta**2 * mask).sum(1), 1)
        b = ((height - a[:, None] * u[0]) * mask).sum(1) / count[:, 0]
        return a, b

    ok = valid.copy()
    for tol in [4, 2.8]:
        a, b = slope(ok)
        ok = valid & (abs(height - a[:, None] * u[0] - b[:, None]) < tol)
    a, b = slope(ok)
    accepted = np.zeros(len(angles), bool)
    left = ok[:, :14].sum(1)
    right = ok[:, -14:].sum(1)
    accepted[ids] = (
        (abs(np.rad2deg(np.arctan(a))) < 8.5)
        & (abs(b) < 4.5)
        & (ok.sum(1) >= 19)
        & (left >= 4)
        & (right >= 4)
    )
    return accepted


def white_axes(frame, center):
    """Measure the slope of an elongated white mark on the dark wheel rim."""
    cx, cy, radius = center
    crop = frame[28:122, 17:150].astype("f")
    high, low = crop.max(2), crop.min(2)
    dark = cv2.dilate((high < 90).astype("B"), np.ones((7, 7), "B"))
    white = (dark > 0) & (low > 0.66 * high)
    for level in (75, 105, 135, 165):
        core = (white & (low > level)).astype("B")
        joined = cv2.dilate(core, np.ones((4, 4), "B"))
        _, labels, stats, _ = cv2.connectedComponentsWithStats(joined)
        for j in np.flatnonzero((stats[1:, 4] > 115) & (stats[1:, 4] < 900)) + 1:
            x, y, w, h, _ = stats[j]
            if max(w, h) < 25:
                continue
            roi = np.s_[y : y + h, x : x + w]
            yy, xx = np.nonzero((core[roi] > 0) & (labels[roi] == j))
            if len(xx) < 42:
                continue
            xx += x + 17
            yy += y + 28
            z = xx - xx.mean() + 1j * (yy - yy.mean())
            theta = -0.5 * np.angle(np.sum(z * z))
            s, c = np.sin(theta), np.cos(theta)
            along = c * (xx - cx) - s * (yy - cy)
            normal = s * (cx - xx) + c * (cy - yy)
            # Both sides of the expected brow must appear in one clean line.
            if (
                abs(np.rad2deg(theta)) < 65
                and abs(normal.mean() - radius) < 4
                and abs(along.mean()) < 12
                and np.std(normal) < 2.5
                and np.std(along) > 8.5
                and np.ptp(along) >= 32
                and along.min() < -11
                and along.max() > 11
            ):
                yield level, np.rad2deg(theta)


def lettering(frames, center):
    """An extra camera-specific check where reflections obscure individual glyphs."""
    direct = np.full(len(frames), np.nan)
    for i, frame in enumerate(frames):
        axes = list(white_axes(frame, center))
        if len({level for level, _ in axes}) < 2:
            continue
        slopes = [angle for _, angle in axes]
        if np.ptp(slopes) <= 4.5:
            direct[i] = np.median(slopes)
    return supported(direct)


def observed_center(points, seed):
    """Fit the projected marker locus. Oblique views get more leverage."""
    _, x, y, axis, area, _, _, chroma, green = points.T
    cx, top, radius = seed
    for _ in range(4):
        a = np.rad2deg(np.arctan2(cx - x, top + radius - y))
        d = np.hypot(x - cx, y - top - radius) - radius
        ok = (area > 29) & (green > 2) & (chroma > 2) & (abs(d) < 2.8)
        ok &= (abs(a) < 80) & (abs(a - axis) < 17)
        if ok.sum() < 100 or np.ptp(a[ok]) < 45:
            raise ValueError("Insufficient visible steering range for calibration")
        design = np.column_stack((2 * x[ok], 2 * y[ok], np.ones(ok.sum())))
        target = x[ok] ** 2 + y[ok] ** 2
        weight = 0.3 + np.sin(np.deg2rad(a[ok])) ** 2
        cx, cy, c = np.linalg.lstsq(
            design * weight[:, None], target * weight, rcond=None
        )[0]
        radius = np.sqrt(c + cx**2 + cy**2)
        top = cy - radius
    if abs(cx - seed[0]) > 5 or abs(radius - seed[2]) > 6:
        raise ValueError("Unexpected camera or marker position")
    return cx, cy, radius


def bearings(points, center, count):
    """Locate the reference patch, reject competing round buttons and gloves."""
    i, x, y, axis, area, major, minor, chroma, green = points.T
    cx, cy, radius = center
    a = np.rad2deg(np.arctan2(cx - x, cy - y))
    residual = abs(np.hypot(x - cx, y - cy) - radius)
    ok = (area > 30) & (green > 6) & (chroma > 2.5) & (residual < 1.8)
    ok &= (major > 1.6 * minor) & (abs(a) < 74) & (abs(a - axis) < 13)
    values = np.full(count, np.nan)
    ids, multiplicity = np.unique(i[ok].astype(int), return_counts=True)
    values[i[ok].astype(int)] = a[ok]
    values[ids[multiplicity > 1]] = np.nan
    return values


def mclaren(frames, seed):
    """Require agreement between two of patch shape, colour and upper panel."""
    landmarks = points(frames)
    center = observed_center(landmarks, seed)
    direct = bearings(landmarks, center, len(frames))
    neutral = np.flatnonzero(abs(direct) < 1.2)
    if len(neutral) < 16:
        raise ValueError("No stable near-neutral wheel image")
    panel = match(unwrap(frames, center, "grey"), neutral)
    patch = match(unwrap(frames, center, "red"), neutral, span=22)
    a, b = panel[:, 0], patch[:, 0]
    panel_ok = clear(panel, 0.61, 0.11)
    patch_ok = clear(patch, 0.68, 0.095)
    both = panel_ok & patch_ok & (patch[:, 1] > 0.75) & (abs(a - b) < 4)
    hue = patch_ok & (abs(direct - b) < 4)
    grey = panel_ok & (panel[:, 1] > 0.74) & (abs(direct - a) < 3)
    observations = np.where(both | hue, b, np.where(grey, direct, np.nan))
    return supported(observations)


def printed(frames, center, neutral, emblem=False):
    """Locate the lettering and verify it against the high-contrast details."""
    span, offset = 31, 0
    if emblem:
        direct = lettering(frames, center)
        # The red helmet in the 2023 Las Vegas footage often hides the right
        # half of the rim. Favour the white emblem to the left of centre and
        # reduce red glare before applying the same acceptance criteria.
        mono = np.minimum(frames[..., 0:1], frames[..., 1:2])
        frames = np.repeat(mono, 3, axis=-1)
        span, offset = 28, 11
    views = unwrap(frames, center, "grey")
    panel = match(views, neutral, span, offset)
    for patch in views:
        patch[:] = np.maximum(patch - cv2.GaussianBlur(patch, (0, 0), 3), 0)
    glyphs = match(views, neutral, span - 2, offset)
    good = clear(panel, 0.69, 0.12) & clear(glyphs, 0.47, 0.065)
    good &= abs(panel[:, 0] - glyphs[:, 0]) <= 3
    provisional = supported(np.where(good, panel[:, 0], np.nan))
    visible = ridge_visible(frames, center, provisional)
    aligned = supported(np.where(visible, provisional, np.nan))
    if not emblem:
        return aligned
    direct[~ridge_visible(frames, center, direct)] = np.nan
    direct = supported(direct)
    agree = np.where(np.isfinite(aligned), aligned, direct)
    agree[abs(aligned - direct) > 5] = np.nan
    return supported(agree)


def repeats(frames):
    # Melbourne's central timing graphic can update while the onboard image stalls.
    # Ignore its rectangle in all views and reject both neighbours of a frozen pair.
    region = np.full(frames.shape[1:3], 255, np.uint8)
    region[89:, :116] = 0
    count = int(np.count_nonzero(region)) * 3
    error = np.array(
        [
            cv2.norm(f, g, cv2.NORM_L1, region) / count
            for f, g in itertools.pairwise(frames)
        ]
    )
    positions = np.flatnonzero(error < 1)
    freeze = np.zeros(len(frames), bool)
    freeze[positions] = True
    freeze[positions + 1] = True
    return freeze


# Coordinates use the 167x141 cockpit crop. Stripe seeds give x and y of
# the mark at neutral, plus a radius estimate. Printed-panel cameras instead
# use the centre, radius and a list of near-level wheel frames at 10 Hz.
STRIPE = "Wheel stripe and upper-panel tracking with paired visual checks"
PRINT = "Wheel lettering and contrast matching with a line fit"
EMBLEM = "Wheel emblem and lettering with red glare suppression and a line fit"

CLIPS = {
    "albert-park-gp": [
        (2025, "NOR", 75.096, STRIPE, (82, 45, 41), []),
        (
            2024,
            "VER",
            75.915,
            PRINT,
            (83, 156, 53),
            [19, 20, 21, 380, 381, 438, 439, 440, 441, 540, 600, 601],
        ),
    ],
    "mexico-city-gp": [
        (2025, "NOR", 75.586, STRIPE, (90, 63, 49), []),
        (
            2024,
            "SAI",
            75.946,
            PRINT,
            (99, 90, 44),
            [20, 35, 40, 52, 60, 86, 100, 110, 120, 240, 276, 420, 560, 580],
        ),
    ],
    "interlagos-gp": [
        (2025, "NOR", 69.511, STRIPE, (83, 78, 43), []),
        (
            2023,
            "VER",
            70.727,
            PRINT,
            (79, 139, 45),
            [0, 10, 20, 149, 156, 160, 180, 275, 280, 699, 700],
        ),
    ],
    "las-vegas-gp": [
        (
            2024,
            "RUS",
            92.312,
            PRINT,
            (89, 118, 47),
            [160, 180, 200, 411, 420, 560, 580, 600, 620, 640, 660, 680],
        ),
        (
            2023,
            "LEC",
            92.726,
            EMBLEM,
            (87, 100, 43),
            [159, 160, 420, 560, 600, 620, 640, 720, 760, 900],
        ),
    ],
    "miami-gp": [
        (
            2025,
            "VER",
            86.204,
            PRINT,
            (93, 102, 46),
            [19, 20, 21, 159, 160, 401, 402, 600, 620, 640, 660, 680, 700],
        ),
        (
            2024,
            "VER",
            87.241,
            PRINT,
            (89, 97, 46),
            [19, 20, 21, 159, 160, 398, 400, 401, 402, 620, 640, 660, 680, 700],
        ),
    ],
    "montreal-gp": [
        (
            2025,
            "RUS",
            70.899,
            PRINT,
            (85, 97, 43),
            [19, 20, 21, 278, 280, 283, 380, 399, 541, 543, 550, 573, 603, 620, 680],
        ),
        (
            2024,
            "RUS",
            72.0,
            PRINT,
            (80, 111, 47),
            [20, 285, 311, 557, 577, 588, 601, 675, 700],
        ),
    ],
}


def estimate(frames, spec):
    _, _, _, method, pose, neutral = spec
    if method == STRIPE:
        angles = mclaren(frames, pose)
    elif method in (PRINT, EMBLEM):
        angles = printed(frames, pose, neutral, emblem=method == EMBLEM)
    else:
        raise ValueError(method)
    angles[repeats(frames)] = np.nan
    return supported(angles)


def record(spec, angles):
    year, driver, seconds, method, _, _ = spec
    if len(angles) != int(np.ceil(seconds / STEP)):
        raise ValueError("Unexpected lap duration")
    return {
        "year": year,
        "driver": driver,
        "method": method,
        "step": STEP,
        "angles": [round(float(x)) if np.isfinite(x) else None for x in angles],
    }


def export(recordings):
    """One row per second for compact, inspectable data."""
    lines = ["{"]
    for track, drivers in recordings.items():
        lines.append(f'  "{track}": [')
        for row in drivers:
            lines.append("    {")
            for key, value in row.items():
                if key != "angles":
                    lines.append(
                        f'      "{key}": {json.dumps(value, ensure_ascii=False)},'
                    )
            values = row["angles"]
            lines.append('      "angles": [')
            for start in range(0, len(values), 10):
                lines.append(
                    "        "
                    + json.dumps(values[start : start + 10], allow_nan=False)[1:-1]
                    + ","
                )
            lines[-1] = lines[-1][:-1]
            lines.extend(["      ]", "    },"])
        lines[-1] = lines[-1][:-1]
        lines.append("  ],")
    lines[-1] = lines[-1][:-1]
    lines.append("}")
    text = "\n".join(lines) + "\n"
    assert json.loads(text) == recordings
    return text


def run(args):
    guide = json.loads((SOURCE / "reference.json").read_bytes())
    clocks = json.loads((SOURCE / "lanes.json").read_bytes())
    companion = json.loads((SOURCE / "validation-americas.json").read_bytes())
    result = {}
    for track, clips in CLIPS.items():
        result[track] = []
        for spec in clips:
            year, driver, duration, _, _, _ = spec
            primary = guide[track]["year"] == year
            source = guide[track] if primary else companion[track]
            if (source["year"], source["driver"]) != (year, driver):
                raise ValueError(f"Unexpected clip for {year} {track}")
            clock = (clocks[track] if primary else source)["clock"]
            folder = args.guides if primary else args.comparisons
            crop = panels(folder / (track + ".mp4"), clock, duration)
            angles = estimate(crop, spec)
            result[track].append(record(spec, angles))
            print(
                track,
                year,
                driver,
                np.isfinite(angles).sum(),
                "/",
                len(angles),
                flush=True,
            )
            del crop
    text = export(result)
    if args.check:
        if json.loads(args.out.read_bytes()) != result:
            raise ValueError("Regenerated measurements differ")
    else:
        args.out.write_text(text, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--guides", type=Path, required=True)
    parser.add_argument("--comparisons", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=SOURCE / "wheels-americas.json")
    parser.add_argument("--check", action="store_true")
    run(parser.parse_args())
