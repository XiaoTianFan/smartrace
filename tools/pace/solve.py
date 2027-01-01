"""Offline periodic racing-line optimizer for SmartRace.

1. A sequence of sparse convex fits initializes an in-bounds world-space curve.
2. A single constrained nonlinear program optimizes the entire closed circuit,
   its kinetic energy and front/rear force allocation. Several driver regularizers
   explore braking, steering and exit trade-offs on the same physical problem.
3. Only the spatial control polygons leave this process. TypeScript evaluates
   and validates all contenders on the continuous surface before publication.
"""

from __future__ import annotations
import os

# Keep the number of workers, not BLAS, in charge of concurrency.
for var in ("OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "OMP_NUM_THREADS"):
    os.environ[var] = "1"

import argparse
from hashlib import sha256
import json
from pathlib import Path
from time import perf_counter

import casadi as ca
import numpy as np
import osqp
from scipy import sparse
from scipy.interpolate import BSpline

G = 9.80665
Q = 0.5 * 1.225
DEGREE = 5


# Three control profiles, a light positional preference and a stronger one.
# Max profile influence is smaller for transferred cues or a different class.
def profiles(guidance, vehicle):
    direct = guidance["kind"] == "observed"
    limit = (
        (0.20 if direct else 0.09)
        if vehicle == "aeroFormula"
        else (0.045 if direct else 0.018)
    )
    return [(1.0, 0.0), (0.35, 0.0), (2.8, 0.0), (1.0, limit * 0.20), (1.0, limit)]


ROOT = Path(__file__).resolve().parents[2]


def prev(x):
    return np.roll(x, 1, axis=0)


def nxt(x):
    return np.roll(x, -1, axis=0)


def dot(a, b):
    return np.sum(a * b, axis=1)


def norm(a):
    return np.linalg.norm(a, axis=1)


def unit(a):
    return a / np.maximum(norm(a)[:, None], 1e-8)


def left(a):
    return np.stack((-a[:, 1], a[:, 0]), axis=1)


def basis(n, stations, derivative=0):
    """Six control points per evaluation. The wrap has no special endpoint."""
    cardinal = BSpline.basis_element(np.arange(DEGREE + 2.0), extrapolate=False)
    i = np.floor(stations).astype(int)
    j = i[:, None] + np.arange(-2, 4)
    v = cardinal(stations[:, None] - j + 3, derivative)
    matrix = sparse.csr_matrix(
        (v.ravel(), (np.repeat(np.arange(len(i)), 6), j.ravel() % n)), (len(i), n)
    )
    matrix.eliminate_zeros()
    return matrix


def sample(a, t):
    u = t * len(a)
    i = np.floor(u).astype(int)
    f = u - i
    if a.ndim == 2:
        f = f[:, None]
    return (1 - f) * a[i % len(a)] + f * a[(i + 1) % len(a)]


def project(operator, direction, axes):
    """Jacobian of a projected derivative wrt signed lateral control offsets."""
    return (
        operator.multiply(direction[:, 0, None]).multiply(axes[:, 0])
        + operator.multiply(direction[:, 1, None]).multiply(axes[:, 1])
    ).tocsr()


class Plan:
    def __init__(self, road, vehicle, step, pad):
        self.length = road["length"]
        self.vehicle = vehicle
        self.n = n = int(np.ceil(self.length / step))
        self.step = self.length / n
        self.radius = vehicle["widthM"] / 2 + pad
        self.raw = raw = np.asarray(road["road"])
        self.center = raw[:, 1:3]
        self.normals = raw[:, 7:9]
        t = np.arange(n) / n
        self.base = sample(self.center, t)
        self.axes = unit(sample(self.normals, t))
        self.d1, self.d2 = [basis(n, np.arange(n), order) for order in (1, 2)]
        self.dofs = 2 * n
        s = np.arange(self.dofs) / 2
        self.eval, self.first, self.second = [basis(n, s, k) for k in (0, 1, 2)]
        self.road = sample(raw, s / n)
        self.road[:, 7:9] = unit(self.road[:, 7:9])
        self.road[:, 9] = raw[(s * len(raw) / n).astype(int), 9]
        self.corridor = self.road[:, 4:6] - self.radius
        if np.min(self.corridor) <= 0:
            raise ValueError("Insufficient road width")

    def polygon(self, z):
        return self.base + self.axes * z[:, None]

    def smooth(self, passes=5, budget=8000):
        """Iteratively linearize k sqrt(ds), not the lateral offsets' second derivative.

        Including the changing arc length in this residual prevents the shorter
        inside path from winning just because its parameter moves more slowly.
        """
        z = np.zeros(self.n)
        n = self.road[:, 7:9]
        edge = project(self.eval, n, self.axes).tocsc()
        bias = dot(self.eval @ self.base - self.road[:, 1:3], n)
        count = 0
        for j in range(passes):
            q = self.polygon(z)
            d = self.d1 @ q
            dd = self.d2 @ q
            h = np.maximum(self.step * 0.48, norm(d))
            t = unit(d)
            normal = left(t)
            bend = dot(normal, dd)
            J = project(self.d2, normal, self.axes)
            if j:
                J -= project(self.d1, normal, self.axes).multiply(
                    (dot(t, dd) / h)[:, None]
                )
                J -= project(self.d1, t, self.axes).multiply((1.5 * bend / h)[:, None])
            H = J.T @ J.multiply(h[:, None] ** -3)
            g = J.T @ ((bend - J @ z) * h**-3)
            # Weak length preference prevents drift/sawteeth in the straights.
            for k in range(2):
                M = self.d1.multiply(self.axes[:, k])
                H += 0.000085 * (M.T @ M.multiply((1 / h)[:, None]))
                g += 0.000085 * (M.T @ ((self.d1 @ self.base[:, k]) / h))
            prior = 1e-7 if j else 1e-9
            H += sparse.eye(self.n) * prior
            solver = osqp.OSQP()
            solver.setup(
                sparse.triu(H, format="csc") * 1e4,
                (g - prior * z) * 1e4,
                edge,
                -self.corridor[:, 1] - bias,
                self.corridor[:, 0] - bias,
                verbose=False,
                eps_abs=2e-5,
                eps_rel=3e-6,
                max_iter=budget,
                polishing=True,
            )
            solver.warm_start(x=z)
            r = solver.solve(raise_error=False)
            if r.info.status_val not in (1, 2) and r.info.prim_res > 0.002:
                raise RuntimeError(
                    f"Warm start failed: {r.info.status}, residual {r.info.prim_res}"
                )
            z = r.x
            count += r.info.iter
        return z, count

    def seed(self, z):
        """Cyclic forward/backward envelope initializes the collocation states."""
        v = self.vehicle
        poly = self.polygon(z)
        points = self.eval @ poly
        d = self.first @ poly
        k = np.abs(dot(left(d), self.second @ poly)) / np.maximum(norm(d) ** 3, 0.1)
        ds = norm(nxt(points) - points)
        lift = Q * self.cl / v["massKg"]
        hi = np.full_like(k, (v["maxSpeedKph"] / 3.6) ** 2)
        lo = hi * 0
        for _ in range(28):
            e = (lo + hi) / 2
            up = (G + lift * e) * v["frictionCoefficient"] / (
                1 + v["tireLoadSensitivity"] * lift * e / G
            ) > e * k
            hi = np.where(up, hi, e)
            lo = np.where(up, e, lo)
        e = hi
        n = len(e)
        for _ in range(2):
            for i in range(n):
                j = (i + 1) % n
                drag = Q * self.cd[i] * e[i] / v["massKg"] + 0.18
                ax = (
                    min(
                        v["frictionCoefficient"] * (G + lift[i] * e[i]) * 0.53,
                        v["wheelPowerKw"] * 1000 / v["massKg"] / max(1.0, e[i] ** 0.5),
                    )
                    - drag
                )
                e[j] = min(e[j], e[i] + 2 * ds[i] * ax)
            for i in range(n - 1, -1, -1):
                j = (i + 1) % n
                ax = (
                    min(
                        v["maxBrakeDecelMps2"],
                        v["frictionCoefficient"] * (G + lift[j] * e[j]) * 0.83,
                    )
                    + Q * self.cd[j] * e[j] / v["massKg"]
                )
                e[i] = min(e[i], e[j] + 2 * ds[i] * ax)
        e *= 0.94
        ax = (nxt(e) - prev(e)) / (2 * (ds + prev(ds)))
        return np.r_[z, e / 1000, ax / 10, np.maximum(0, -0.5 * ax) / 10]

    def prepare(self, priors, guidance, iterations=160, *, inferred_bands=(0.42, 0.72)):
        v = self.vehicle
        n = self.dofs
        r = self.road
        self.cd = cd = v["dragCoefficientAreaM2"] * (
            1 - v["straightDragReduction"] * r[:, 9]
        )
        self.cl = cl = v["downforceCoefficientAreaM2"] * (
            1 - v["straightDownforceReduction"] * r[:, 9]
        )
        z = ca.MX.sym("controls", self.n)
        e0, ax0, b0 = [
            ca.MX.sym(name, n) for name in ("energy", "acceleration", "brake")
        ]
        scale = ca.MX.sym("smoothness")
        variables = ca.vertcat(z, e0, ax0, b0)
        e = e0 * 1000
        speed = ca.sqrt(e)
        ax = ax0 * 10
        brake = b0 * 10

        def plus(a):
            return ca.vertcat(a[1:], a[0])

        def minus(a):
            return ca.vertcat(a[-1], a[:-1])

        def evaluate(mat):
            B = ca.DM(mat.tocsc())
            return [
                ca.mtimes(B, self.base[:, i] + self.axes[:, i] * z) for i in range(2)
            ]

        g = []
        lo = []
        hi = []

        def limit(f, l, u):
            g.append(f)
            lo.append(np.broadcast_to(l, (f.numel(),)))
            hi.append(np.broadcast_to(u, (f.numel(),)))

        px, py = evaluate(self.eval)
        dx, dy = evaluate(self.first)
        ddx, ddy = evaluate(self.second)
        k = (dx * ddy - dy * ddx) / (dx * dx + dy * dy) ** 1.5
        forward = dx * r[:, 8] - dy * r[:, 7]
        off = (px - r[:, 1]) * r[:, 7] + (py - r[:, 2]) * r[:, 8]
        along = (px - r[:, 1]) * r[:, 8] - (py - r[:, 2]) * r[:, 7]
        # Linear intersection correction. Publication uses the exact root.
        cross = off - along * (dx * r[:, 7] + dy * r[:, 8]) / forward
        limit(forward / self.step, 0.325, 1.70)
        limit(cross, -self.corridor[:, 1], self.corridor[:, 0])
        height = r[:, 3] - cross * np.tan(r[:, 6])
        # Crossfall is the local derivative of the same surface used for
        # elevation, so moving across the track changes both load and grade.
        if r.shape[1] > 10:
            height += 0.5 * r[:, 10] * cross**2
            slope = np.tan(r[:, 6]) - r[:, 10] * cross
            cos_bank = 1 / ca.sqrt(1 + slope**2)
            sin_bank = slope * cos_bank
        else:
            cos_bank, sin_bank = np.cos(r[:, 6]), np.sin(r[:, 6])
        dz = plus(height) - height
        ds = ca.sqrt((plus(px) - px) ** 2 + (plus(py) - py) ** 2 + dz**2)
        sin_grade = (dz / ds + minus(dz / ds)) / 2
        cos_grade = ca.sqrt(1 - sin_grade**2)
        dt = 2 * ds / (speed + plus(speed))
        # Integrate d(v²)/ds = 2a on all segments, including the closing one.
        limit((plus(e) - e - ds * (ax + plus(ax))) / 100, 0, 0)
        aero = Q * cl * e / v["massKg"]
        lateral = e * k * cos_grade**2
        ay = lateral * cos_bank - G * cos_grade * sin_bank
        load = G * cos_grade * cos_bank + lateral * sin_bank + aero
        rolling = v["rollingResistanceCoefficient"] * load
        tire = ax + Q * cd * e / v["massKg"] + rolling + G * sin_grade
        mu = v["frictionCoefficient"] / (1 + v["tireLoadSensitivity"] * aero / G)
        front_fraction = v["staticFrontWeightFraction"]
        front = (
            (load - aero) * front_fraction
            + aero * v["frontAeroFraction"]
            - (tire - rolling) * v["cgHeightM"] / v["wheelbaseM"]
        )
        rear = load - front
        # The non-driven axle may only brake. Signed force on the other axle is
        # free to brake too. Only positive drive draws the propulsion reserve.
        driven = tire + brake
        driven2 = driven**2 + ca.fmax(0, driven) ** 2 * (
            v["driveGripFraction"] ** -2 - 1
        )
        fx2, rx2 = (
            (driven2, brake**2) if v["drivetrain"] == "FWD" else (brake**2, driven2)
        )
        limit((fx2 + (ay * front_fraction) ** 2 - (mu * front) ** 2) / 100, -np.inf, 0)
        limit(
            (rx2 + (ay * (1 - front_fraction)) ** 2 - (mu * rear) ** 2) / 100,
            -np.inf,
            0,
        )
        limit(
            tire / 10,
            -v["maxBrakeDecelMps2"] / 10,
            v["maxDriveForceN"] / v["massKg"] / 10,
        )
        limit(tire * speed / 1000, -np.inf, v["wheelPowerKw"] / v["massKg"])

        # Inputs from the training seasons are population scales for soft
        # penalties. There are no target speeds or lap times in this problem.
        def q(key, p):
            return priors[key][priors["quantiles"].index(p)]

        sr = np.radians(q("proxyRateDegS", 95))
        # A marker on the 2024 Yas wheel gives a second rate scale at
        # 200 ms. Occlusion at large lock precludes a hard limit from it.
        if v["id"] == "aeroFormula":
            sr = max(sr, np.radians(priors["wheel"]["p95DegS"] / v["steeringRatio"]))
        js = q("jerkMps3", 99) * np.sqrt(v["maxBrakeDecelMps2"] / 36)
        jr = v["maxBrakeDecelMps2"] / q("releaseBeforeMin", 50)
        steer = (
            ca.atan(v["wheelbaseM"] * k)
            + np.radians(v.get("understeerDegPerG", 0)) * ay / G
        )
        rate = (plus(steer) - steer) / dt
        jx = (plus(tire) - tire) / dt
        jy = (plus(ay) - ay) / dt
        limit(
            rate,
            -4.0 * np.radians(q("proxyRateDegS", 99)),
            4.0 * np.radians(q("proxyRateDegS", 99)),
        )
        # Allow slightly more slew here than in the final forward/backward
        # solve. These collocation states represent force, not acceleration.
        limit(jx / v["maxBrakeDecelMps2"], -5.25, 6.5)
        # Include both rapid brake applications and sharper-than-usual
        # brake releases. Weight by dt so a longer straight earns no bonus.
        reg = (
            0.42 * (rate / sr) ** 2
            + (jx / js) ** 2
            + 0.4 * (ca.fmax(jx, 0) / jr) ** 2
            + 0.55 * (jy / js) ** 2
        )
        obj = ca.sum1(
            dt * (1 + scale * 0.0026 * reg + 0.00035 * (ay / G) ** 2 + 0.00014 * b0**2)
        )
        # Video yields broad lanes in uncertain windows, never prescribed
        # offsets. Treat the outer car width as unavailable. Disagreeing
        # frames near a crossing must not overpower a fast, smooth path.
        side = np.zeros(n)
        band = np.zeros(n)
        middle = np.zeros(n)
        for a, b, cue in guidance["zones"]:
            mask = (r[:, 0] >= a) & (r[:, 0] < b)
            if cue:
                side[mask] = np.sign(cue)
                band[mask] = (
                    (0.76 if abs(cue) == 2 else 0.30)
                    if guidance["kind"] == "observed"
                    else inferred_bands[abs(cue) - 1]
                )
            else:
                middle[mask] = 1
        edge = np.where(side > 0, self.corridor[:, 0], self.corridor[:, 1])
        short = ca.fmax(0, band - side * cross / edge)
        short += middle * (
            ca.fmax(0, cross / self.corridor[:, 0] - 0.34)
            + ca.fmax(0, -cross / self.corridor[:, 1] - 0.34)
        )
        influence = ca.MX.sym("side")
        robust = 2 * 0.35**2 * (ca.sqrt(1 + (short / 0.35) ** 2) - 1)
        obj += influence * ca.sum1(dt * robust)
        self.profiles = profiles(guidance, v["id"])
        self.time = ca.Function("elapsed", [variables], [ca.sum1(dt)])
        self.solver = ca.nlpsol(
            "ocp",
            "ipopt",
            dict(x=variables, p=ca.vertcat(scale, influence), f=obj, g=ca.vertcat(*g)),
            {
                "print_time": False,
                "ipopt.print_level": 0,
                "ipopt.sb": "yes",
                "ipopt.tol": 1e-7,
                "ipopt.acceptable_tol": 5e-5,
                "ipopt.max_iter": iterations,
                "ipopt.mu_strategy": "adaptive",
                "ipopt.acceptable_iter": 5,
                "ipopt.bound_relax_factor": 1e-9,
            },
        )
        counts = [self.n, n, n, n]
        self.bounds = dict(
            lbx=np.repeat([-13, 0.055, -7.0, 0.0], counts),
            ubx=np.repeat([13, (v["maxSpeedKph"] / 3.6) ** 2 / 1000, 3.0, 4.0], counts),
            lbg=np.concatenate(lo),
            ubg=np.concatenate(hi),
        )

    def solve(self, z):
        initial = seed = self.seed(z)
        params = None
        candidates = []
        for weight, influence in self.profiles:
            target = np.array([weight, influence])
            iterations = evaluations = 0

            def attempt(start, p):
                nonlocal iterations, evaluations
                result = self.solver(x0=start, p=p.tolist(), **self.bounds)
                stats = self.solver.stats()
                iterations += stats["iter_count"]
                evaluations += stats["n_call_nlp_f"]
                if stats["success"]:
                    return np.asarray(result["x"]).ravel()
                print(self.vehicle["id"], *p, stats["return_status"], flush=True)
                return None

            values = attempt(seed, target)
            # A sudden change in penalty can stall the active-set transition
            # on a narrow street course. Continue via a halfway penalty or
            # restart from the original geometric line. An intermediate solve
            # is never eligible for ranking. Keep the original bounds, final
            # objective and convergence criteria for every retry.
            if values is None and params is not None:
                bridge = attempt(seed, .5 * (params + target))
                if bridge is not None:
                    values = attempt(bridge, target)
            if values is None and seed is not initial:
                values = attempt(initial, target)
            if values is None:
                slower = initial.copy()
                slower[self.n:self.n + self.dofs] *= .96
                values = attempt(slower, target)
            if values is None:
                raise RuntimeError(f"Could not converge profile {weight}, {influence}")
            if weight == 1:
                seed, params = values, target
            lap = float(self.time(values))
            print(
                self.vehicle["id"],
                weight,
                influence,
                iterations,
                round(lap, 3),
                flush=True,
            )
            candidates.append(
                dict(
                    weight=weight,
                    side=influence,
                    controls=values[: self.n].tolist(),
                    iterations=iterations,
                    evaluations=evaluations,
                    timeS=lap,
                )
            )
        if not candidates:
            raise RuntimeError("No time solve converged")
        return candidates


def generate(work, layout, direction, vehicle, step, padding, output, reuse=False):
    t0 = perf_counter()
    road = json.loads((work / "roads" / f"{layout}-{direction}-road.json").read_bytes())
    v = json.loads((work / "vehicles.json").read_bytes())[vehicle]
    # Effective tyre coefficient and density-adjusted areas are calculated
    # once by the same TypeScript implementation used during playback.
    if "effective" in road:
        v.update(road["effective"][vehicle])
    priors = json.loads((ROOT / "docs/pace/priors.json").read_bytes())
    priors["wheel"] = json.loads((ROOT / "docs/pace/wheel-prior.json").read_bytes())
    dest = output or work / "solutions" / f"{layout}-{direction}-{vehicle}.json"
    guidance = json.loads((ROOT / "docs/pace/lanes.json").read_bytes())[
        layout + "/" + direction
    ]
    identity = sha256(Path(__file__).read_bytes())
    identity.update(
        json.dumps([road, v, priors, guidance, step, padding], sort_keys=True).encode()
    )
    if reuse and dest.exists():
        cached = json.loads(dest.read_bytes())
        if cached.get("inputs") == identity.hexdigest() and len(
            cached["candidates"]
        ) == len(profiles(guidance, vehicle)):
            print(layout, direction, vehicle, "reused", flush=True)
            return
    plan = Plan(road, v, step, padding)
    smooth, count = plan.smooth()
    print(
        layout,
        direction,
        vehicle,
        plan.n,
        "knots",
        "warm",
        round(perf_counter() - t0, 2),
        flush=True,
    )
    plan.prepare(priors, guidance)
    print("assembled", round(perf_counter() - t0, 2), flush=True)
    candidates = plan.solve(smooth)
    dest.parent.mkdir(exist_ok=True, parents=True)
    payload = dict(
        model=road["model"],
        inputs=identity.hexdigest(),
        guidance=guidance,
        track=layout,
        direction=direction,
        vehicle=vehicle,
        trackFingerprint=road["fingerprint"],
        vehicleFingerprint=v["fingerprint"],
        step=plan.step,
        knots=plan.n,
        collocation=plan.dofs,
        padding=padding,
        warmIterations=count,
        warm=smooth.tolist(),
        candidates=candidates,
        elapsedMs=round(1000 * (perf_counter() - t0)),
    )
    tmp = dest.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, separators=(",", ":")))
    tmp.replace(dest)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("track")
    ap.add_argument("direction", choices=["forward", "reverse"])
    ap.add_argument("vehicle", choices=["aeroFormula", "touringRWD", "momentumFWD"])
    ap.add_argument("--step", type=float, default=5.65)
    ap.add_argument("--padding", type=float, default=0.325)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--output", type=Path)
    ap.add_argument(
        "--reuse",
        action="store_true",
        help="Reuse a complete solution matching all inputs and this solver",
    )
    a = ap.parse_args()
    generate(
        a.workspace,
        a.track,
        a.direction,
        a.vehicle,
        a.step,
        a.padding,
        a.output,
        a.reuse,
    )
