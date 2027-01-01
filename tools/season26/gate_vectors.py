"""Check adopted stations against the hash-pinned FIA circuit drawings.

Run gate_vectors.py <plan cache> with the pinned PyMuPDF version. Only
drawing ordinals and derived measurements leave the cache. Gate projections are
independent of the model centreline and of timing data. The separate control
check registers the plan to the reconstructed road, using no recorded laps.
Projected metres use the model lap length for comparison. The published
length is retained as an independent check against each track definition.
turnOffsetTrapM is a separate model comparison using the named turn apex.
Repeated road strips test extraction consistency on the same drawing.
They cannot establish the drawing's real-world accuracy.
"""
import argparse
from collections import defaultdict
import csv
import hashlib
from itertools import combinations
import json
from pathlib import Path

import fitz
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data-sources/season26"

# Printed metres, then zero-based get_cdrawings() indices for control, S1,
# S2 and T (Baku instead uses control, DRS2 detection and activation). Each
# following tuple selects half-open ranges of road triangles in a separate
# strip. Skip clipping slivers, pit lanes and bridge overlays.
PLANS = {
    "albert-park": (5278, (4092,4096,4094,4098), (0,528,531,715,716,992,993,1109), (1109,1825,1826,2102,2103,2219)),
    "bahrain": (5412, (3253,3251,3263,3249), (0,630), (630,1260)),
    "baku": (6003, (2538,3976,5794), (320,500,501,505,506,834,835,885,886,888,890,892,895,1143,1146,1410),
             (1410,1590,1591,1981,1982,1986,1987,2505)),
    "barcelona": (4657, (1378,1348,3044,3042), (2,706)),
    "hungaroring": (4381, (5015,5010,4970,5005), (334,1896), (3398,4970)),
    "imola": (4909, (4440,4460,4462,4442), (472,1880), (1880,3288)),
    "interlagos": (4309, (6279,6283,6285,6281), (0,1880,1881,2137), (2137,4017,4018,4274)),
    "jeddah": (6174, (6771,6769,6767,6765), (512,2410), (2410,4308)),
    "las-vegas": (6201, (3927,3929,3931,3933), (1669,2797), (2797,3927)),
    "lusail": (5419, (3657,3649,3651,3647), (0,1416), (2222,3638)),
    "madrid": (5414, (9222,9224,9226,9214), (4906,7058), (7058,9210)),
    "mexico-city": (4304, (3018,3016,3013,3074), (230,1250)),
    "miami": (5412, (6521,7027,7033,7025), (2098,3422,3423,3695), (3695,4113,4114,5290,5291,5293)),
    "monaco": (3337, (3790,2298,3798,3796), (0,410,418,620,626,988), (1312,1722,1726,1728,1729,1931,1933,1935,1936,2298)),
    "montreal": (4361, (2692,4079,4071,4073), (238,1190,1191,1351), (1351,2303,2304,2464)),
    "monza": (5793, (4033,4027,4029,4031), (273,1561), (1561,2849)),
    "shanghai": (5451, (3553,3559,3555,3557), (382,1390,1394,1402,1403,1539), (1539,2547,2550,2696)),
    "singapore": (4927, (7996,8008,8010,8016)),
    "suzuka": (5807, (6642,6644,6646,6648), (0,926,931,2349), (2772,3320,3325,3355,3356,3364,3365,5115)),
    "zandvoort": (4259, (4250,4266,4268,4261), (302,1498), (1498,2694)),
}
FLAGSTAFF = {"baku", "barcelona", "miami", "montreal"}


def triangles(content, page):
    with fitz.open(stream=content, filetype="pdf") as pdf:
        drawings = pdf[page-1].get_cdrawings()
    p = np.full((len(drawings), 3), np.nan, dtype=complex)
    for i, path in enumerate(drawings):
        items = path["items"]
        if len(items) == 2 and items[0][0] == items[1][0] == "l":
            p[i] = [complex(*z) for z in (items[0][1], items[0][2], items[1][2])]
    return p


def midline(p, ranges, *, tolerance=.01):
    # Two triangles with a common diagonal form a road quad. Average
    # opposite endpoints of each transverse edge to recover the strip axis.
    i = np.concatenate([np.arange(a, b, 2) for a, b in zip(ranges[::2], ranges[1::2])])
    i = i[np.max(abs(p[i, 1:] - p[i+1, :2]), axis=1) < tolerance]
    start = p[i, :2].mean(axis=1)
    end = (p[i, 2] + p[i+1, 2]) / 2
    cuts = np.r_[0, np.flatnonzero(abs(end[:-1]-start[1:]) > .08)+1, len(i)]
    parts = []
    for a, b in zip(cuts, cuts[1:]):
        part = np.r_[start[a:b], end[b-1]]
        if parts and abs(part[-1]-parts[-1][-1]) < abs(part[0]-parts[-1][-1]):
            part = part[::-1]  # Some contiguous CAD strokes run backwards.
        parts.append(part)
    gaps = [abs(x[-1]-y[0]) for x, y in zip(parts, parts[1:]+parts[:1])]
    if max(gaps) > 4:
        raise ValueError("Disconnected road strips (>4 PDF points)")
    return np.concatenate([x if gap > .08 else x[:-1] for x, gap in zip(parts, gaps)])


def singapore_edges(p):
    # This drawing uses a scan-filled mesh. Cancel shared edges, then
    # remove seams where one long scan edge overlaps two shorter ones.
    mesh = p[:6530]
    vertices, ids = np.unique(mesh[np.isfinite(mesh[:, 0])].round(3), return_inverse=True)
    ids = ids.reshape(-1, 3)
    pairs = np.sort(np.c_[ids.ravel(), np.roll(ids, 1, axis=1).ravel()])
    edges, n = np.unique(pairs, axis=0, return_counts=True)
    graph = defaultdict(set)
    for a, b in edges[n == 1]:
        graph[a].add(b)
        graph[b].add(a)
    seams = {i for i in graph if len(graph[i]) == 4}
    remove = [(i, j) for i in seams for j in graph[i] & seams if graph[i] & graph[j] & seams]
    for i, j in remove:
        graph[i].remove(j)
    for i, adjacent in graph.items():
        if len(adjacent) == 4:
            def angle(pair):
                a, b = vertices[list(pair)] - vertices[i]
                return abs(np.angle(a/b))
            a, b = min(combinations(sorted(adjacent), 2), key=angle)
            if angle((a, b)) > .01:
                raise ValueError("Ambiguous scan seam")
            adjacent.difference_update((a, b))
            graph[a].remove(i)
            graph[b].remove(i)
            graph[a].add(b)
            graph[b].add(a)
    if set(map(len, graph.values())) != {2}:
        raise ValueError("Road boundaries do not close")
    loops = []
    while graph:
        path = [next(iter(graph))]
        while True:
            j = next(k for k in graph.pop(path[-1]) if len(path) == 1 or k != path[-2])
            if j == path[0]:
                break
            path.append(j)
        loops.append(vertices[path])
    if len(loops) != 2:
        raise ValueError("Expected two boundaries")
    return loops


def datum(line, p, bars, extend):
    # Intersect each finite painted bar's long axis with the polyline.
    # A control flagstaff may end beside the road. Extend only that axis.
    def cross(a, b):
        return (a.conjugate()*b).imag

    step = np.roll(line, -1) - line
    s = np.r_[0, np.cumsum(abs(step))]
    points = []
    for index in bars:
        a, b, c = p[index]
        d = p[index+1, 2]
        if abs(a-b) > abs(a-c):
            b, c = c, b
        offset, axis = (a+b)/2 - line, (c+d-a-b)/2
        det = cross(step, axis)
        with np.errstate(divide="ignore", invalid="ignore"):
            t, u = cross(offset, axis)/det, cross(offset, step)/det
        limit = 2 if extend and not points else 1
        i, = np.flatnonzero((t >= 0) & (t < 1) & (u >= 0) & (u <= limit))
        points.append((s[i] + t[i]*abs(step[i])) / s[-1])
    finish, first, second = points[:3]
    direction = 1 if (first-finish) % 1 < (second-finish) % 1 else -1
    return (direction * (np.array(points[1:])-finish)) % 1, s[-1], finish, direction


def stations(line, p, bars, extend):
    return datum(line,p,bars,extend)[:2]


def centre_of_ribbon(first, second):
    """Recover an axis when the drawing gives only the two road edges.

    The inside and outside have different lengths. Match by proximity to
    both boundaries instead of pairing equal fractions of their lengths.
    """
    from scipy.ndimage import gaussian_filter1d
    from scipy.spatial import cKDTree

    def sample(edge, count):
        closed = np.r_[edge, edge[0]]
        s = np.r_[0, np.cumsum(abs(np.diff(closed)))]
        return np.interp(np.arange(count)/count, s/s[-1], closed)

    def xy(z):
        return np.c_[z.real, z.imag]

    points = sample(first, 5140)
    edges = [sample(points, 90000), sample(second, 90000)]
    trees = [cKDTree(xy(edge)) for edge in edges]
    for _ in range(4):
        a, b = (edge[tree.query(xy(points))[1]] for edge, tree in zip(edges, trees))
        points = (a+b)/2
    return gaussian_filter1d(sample(points, 5000), 1.3, mode='wrap')


def line_check(road, line, start, direction, *, window=None, profiles=None):
    """Register road shapes without fixing a coordinate at the control line.

    Use one similarity for the entire drawing. Closest-normal residuals allow
    different local arc lengths. The final signed distance is measured back
    along the tangent of the reconstructed road, without moving any vertices.
    """
    from scipy.spatial import cKDTree
    from scipy.optimize import least_squares

    model = road[:, 1] + 1j*road[:, 2]
    n = len(model)
    model -= model.mean()
    u = np.arange(n)
    drawing = np.r_[line, line[0]].conj()
    arc = np.r_[0, np.cumsum(abs(np.diff(drawing)))]
    z = np.interp((start + direction*u/n) % 1, arc/arc[-1], drawing)
    z -= z.mean()
    z *= np.vdot(z, model)/np.vdot(z, z)
    adjusted = z.copy()
    basis = z/1000
    origin, scale = 0j, 1+0j
    for _ in range(12):
        tree = cKDTree(np.c_[adjusted.real, adjusted.imag])
        index = tree.query(np.c_[model.real, model.imag])[1]
        normal = 1j*(np.roll(adjusted, -1)-np.roll(adjusted, 1))[index]
        normal /= abs(normal)
        offset = ((model-adjusted[index])*normal.conj()).real
        along = basis[index]*normal.conj()
        matrix = np.array([normal.real, normal.imag, along.real, -along.imag]).T
        step = least_squares(lambda x: matrix@x-offset, np.zeros(4), jac=lambda x: matrix.copy(),
                             loss="soft_l1", f_scale=1.25).x
        origin += complex(*step[:2])
        scale += complex(*step[2:])/1000
        adjusted = z*scale+origin
        if np.linalg.norm(step)<1e-4:
            break
    local = np.arange(-65, 66)
    at = local[np.argmin(abs(model[local]-adjusted[0]))]
    tangent = model[at+1]-model[at-1]
    diff = (adjusted[0]-model[at])*tangent.conjugate()/abs(tangent)
    if profiles is not None:
        # Measure the usable corridor's midpoint against the same map
        # transform. Positive paint offsets shift it to the driver's left.
        mid = (road[:, 4] - road[:, 5]) / 2
        paved = model + mid*(road[:, 7] + 1j*road[:, 8])
        near = tree.query(np.c_[paved.real, paved.imag])[1]
        axis = 1j*(np.roll(adjusted, -1) - np.roll(adjusted, 1))[near]
        axis /= abs(axis)
        profiles.append(abs(((paved - adjusted[near])*axis.conj()).real))
    segment = offset if window is None else offset[window]
    return [-at-diff.real, diff.imag, *np.percentile(abs(segment), [50,90])]


def road_sections(track, data, profiles):
    """Describe the implemented racing surface, including localised errors.

    Map strips can be symbolic. A residual is a diagnostic against the
    registered drawing, never a measurement of real-life track limits.
    The edge progress check uses no artwork and detects reversed edges.
    """
    road = np.asarray(data["road"])
    n = len(road)
    s = np.arange(n)
    assert np.allclose(road[:, 0], s)
    left, right = road[:, 4], road[:, 5]
    mid = (left - right) / 2
    width = left + right
    normal = road[:, 7] + 1j*road[:, 8]
    centre = road[:, 1] + 1j*road[:, 2]
    direction = np.roll(centre, -1) - centre
    direction /= abs(direction)
    edges = np.array([centre + normal*left, centre - normal*right])
    progress = ((np.roll(edges, -1, axis=1) - edges)*direction.conj()).real.min(axis=0)
    if progress.min() <= 0:
        raise ValueError(f"{track} has a folded pavement at {progress.argmin()} m")
    differences = np.mean(profiles, axis=0)
    def describe(idx, name, at):
        residual = differences[idx]
        peak = idx[np.argmax(residual)]
        return [track, name, at, len(idx), *np.round([width[idx].min(), width[idx].max(),
                np.max(abs(mid[idx])), progress[idx].min(), *np.percentile(residual, [50,90,99]),
                residual.max()], 3), peak]
    yield describe(s, "lap", "")
    for turn in data["corners"]:
        start, apex, end = (round(turn[k+"M"]) for k in ("start", "apex", "end"))
        idx = (np.arange((end-start) % n + 1) + start) % n
        assert apex % n in idx
        yield describe(idx, turn["id"], apex % n)


def check_controls(cache, sections=None):
    plans = json.loads((DATA/"plans.json").read_bytes())
    for track, plan in plans.items():
        key = track.removesuffix("-gp")
        page = (cache/(track+".pdf")).read_bytes()
        _, bars, *strips = PLANS[key]
        points = triangles(page, plan["page"])
        if strips:
            lines = [midline(points, r) for r in strips]
        else:
            assert key == 'singapore'
            left, right = singapore_edges(points)
            lines = [centre_of_ribbon(left, right), centre_of_ribbon(right, left)]
        file = ROOT/"qa/pace/roads"/(track+"-forward-road.json")
        data = json.loads(file.read_bytes())
        road = np.asarray(data["road"])
        profiles = [] if sections is not None else None
        readings = []
        for line in lines:
            start, sign = datum(line, points, bars, key in FLAGSTAFF)[2:]
            readings.append(line_check(road,line,start,sign,profiles=profiles))
        if sections is not None:
            sections.extend(road_sections(track, data, profiles))
        checks = np.array(readings)
        yield [track, len(lines), *np.mean(checks, axis=0).round(3), round(np.ptp(checks[:,0]),3)]


def adopted(spec, year, corners):
    s1, s2 = spec.get("eventSectors", {}).get(year, spec["sectors"])
    trap = spec.get("eventSpeedTrapM", {}).get(year, spec.get("speedTrapM"))
    offset = spec.get("eventSpeedTrapBeforeTurn", {}).get(year, spec.get("speedTrapBeforeTurn"))
    turn_trap = ""
    if offset:
        turn, before = offset
        apex = next(c["apexU"] for c in corners if c["id"] == f"T{turn}")
        estimate = apex*spec["lengthM"] - before
        turn_trap = round(estimate % spec["lengthM"], 2)
        if trap is None:
            trap = round(estimate) % spec["lengthM"]
    return np.array([s1, s2, trap]), turn_trap


def rows(cache):
    plans = json.loads((DATA/"plans.json").read_bytes())
    hashes = json.loads((DATA/"registration.json").read_bytes())
    tracks = json.loads((ROOT/"src/data/tracks-season26.json").read_bytes())
    corners = {track["id"]: track["corners"] for track in tracks}
    if set(plans) != {key+"-gp" for key in PLANS}:
        raise ValueError("Review circuit map selections")
    for track, plan in plans.items():
        content = (cache/(track+".pdf")).read_bytes()
        if hashlib.sha256(content).hexdigest() != hashes[track]["planSha256"]:
            raise ValueError("Unexpected PDF hash for "+track)
        key = track.removesuffix("-gp")
        length, bars, *strips = PLANS[key]
        year = plan["url"].rsplit("/", 1)[1][:4]
        spec = json.loads((DATA/(track+".json")).read_bytes())
        target, turn_trap = adopted(spec, year, corners[track])
        meta = [track, year, length, spec["lengthM"]]
        p = triangles(content, plan["page"])
        lines = [midline(p, r) for r in strips] if strips else singapore_edges(p)
        extended = key in FLAGSTAFF
        values, lengths = zip(*(stations(line, p, bars, extended) for line in lines))
        metres = np.array(values)*spec["lengthM"]
        # Average actual arc lengths along Singapore's two flanks before
        # normalizing. These flanks are not two independent centre axes.
        estimate = np.average(metres, axis=0, weights=lengths if not strips else None)
        spread = np.ptp(metres, axis=0).max() if len(strips) == 2 else None
        if spread is not None and spread > 1:
            raise ValueError("Road strips disagree by more than a metre for "+track)
        method = ("edge pair", "single strip", "double strip")[len(strips)]
        control = "flagstaff axis" if extended else "bar"
        if key == "baku":
            # No S1, S2 or T bars. The 2025 legend places DRS2 activation
            # 347 m and T 210 m after T20. Its other marker "On Turn 20"
            # is less specific, but independently checks this transfer.
            # S1 and S2 offsets lack a second marked datum at T5 or T16.
            # Neither guessed apices nor letter centres are measurements.
            detection, activation = estimate
            trap = activation - 347 + 210
            if abs(trap - (detection+210)) > 4:
                raise ValueError("Baku DRS2 bars disagree with the published offsets")
            projected = ["DRS2 offsets", "", "", round(trap, 2)]
            delta = abs(trap-target[2])
        else:
            projected = ["bar", *estimate.round(2)]
            delta = max(abs(estimate-target))
        yield [*meta, method, control, *projected, *target, turn_trap,
               "" if spread is None else round(spread, 2), round(delta, 2)]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("--controls",action="store_true")
    args = parser.parse_args()
    result = list(rows(args.cache))
    if args.controls:
        sections = []
        checks = list(check_controls(args.cache, sections))
        with (ROOT/"docs/pace/season26/road-fit.csv").open("w", newline="") as out:
            writer = csv.writer(out, lineterminator="\n")
            writer.writerow(["layout", "section", "apexM", "stations", "widthMinM", "widthMaxM", "maxPaintShiftM",
                             "minEdgeProgressM", "mapP50M", "mapP90M", "mapP99M", "mapPeakM", "atM"])
            writer.writerows(sections)
        with (ROOT/"docs/pace/season26/control-checks.csv").open("w", newline="") as out:
            writer = csv.writer(out, lineterminator="\n")
            writer.writerow(["layout","outlines","offsetAlongM","offsetAcrossM","normalP50M","normalP90M","outlineSpreadM"])
            writer.writerows(checks)
    with (ROOT/"docs/pace/season26/gate-vectors.csv").open("w", newline="") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(["layout", "planYear", "planLengthM", "modelLengthM", "road", "control", "trapProjection",
                         "projectedS1M", "projectedS2M", "projectedTrapM", "adoptedS1M", "adoptedS2M",
                         "adoptedTrapM", "turnOffsetTrapM", "maxStripSpreadM", "maxAbsDeltaM"])
        writer.writerows(result)
