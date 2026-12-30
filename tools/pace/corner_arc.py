"""Search for an alternative that carries more speed in an individual bend.

Start with the accepted global line. Minimize the largest absolute curvature
on a short editable arc, leaving all distant controls fixed. This is a second
objective, deliberately independent of the measured speeds and the clock.
The TypeScript engine will decide how much speed the car can actually carry
and whether to retain a result. No trajectory, speed or gain is trusted here.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
from pathlib import Path

from solve import ROOT, basis, sample, unit
import casadi as ca
import numpy as np


def unpack(record):
    raw = base64.b64decode(record["setup"]["spline"]["knots"], validate=True)
    b = np.frombuffer(raw, dtype="u1").reshape(-1, 3).astype(int)
    u = b[:, 0] + 256 * b[:, 1] + 65536 * b[:, 2]
    return ((u + 2**23) % 2**24 - 2**23) / 1e5


class Arc:
    def __init__(self, road, values, width):
        self.length = road["length"]
        self.raw = np.asarray(road["road"])
        self.width = width
        self.n = n = len(values)
        self.step = self.length / n
        center = sample(self.raw, np.arange(n)/n)
        self.axes = unit(center[:, 7:9])
        self.controls = center[:, 1:3] + values[:, None]*self.axes
        self.values = values
        u, a = [basis(n, np.arange(n), order) @ self.controls for order in (1, 2)]
        self.curvature = (u[:, 0]*a[:, 1]-u[:, 1]*a[:, 0]) / np.linalg.norm(u,axis=1)**3

    def area(self, corner):
        """Restrict the altered region to the corner and a 36 m lead on
        both sides. Avoid targeting a local peak belonging to a neighbour."""
        n = self.n
        length = self.length
        start = corner["startM"]
        span = (corner["endM"]-start) % length
        first = int(np.ceil((start-36)/self.step))
        last = int(np.floor((start+span+36)/self.step))
        if last-first < 10 or last-first+7 >= n:
            return
        indices = np.arange(first,last+1)
        sign = 1 if corner["handedness"] == "left" else -1
        k = self.curvature[indices % n]
        inside = (indices*self.step >= start) & (indices*self.step < start+span)
        peak = np.max(sign*k[inside])
        if peak < 1/300 or peak < .94*np.max(abs(k)):
            return
        return indices

    def minimize(self, indices):
        n = self.n
        # One-eighth knot intervals for the road and the curvature tests.
        f = np.arange(indices[0]-3, indices[-1]+3.01, .125)
        r = sample(self.raw, (f % n)/n)
        r[:, 7:9] = unit(r[:, 7:9])
        slots = indices % n
        change = ca.MX.sym("move",len(slots))
        peak = ca.MX.sym("bend")
        var = ca.vertcat(change,peak)

        def deriv(order):
            B = basis(n, f, order)
            A = ca.DM(B[:,slots].tocsc())
            ref = B @ self.controls
            return [ref[:,i] + ca.mtimes(A,self.axes[slots,i]*change) for i in [0,1]]

        x,y = deriv(0)
        u,v = deriv(1)
        uu,vv = deriv(2)
        forward = u*r[:,8] - v*r[:,7]
        along = (x-r[:,1])*r[:,8] - (y-r[:,2])*r[:,7]
        off = (x-r[:,1])*r[:,7] + (y-r[:,2])*r[:,8]
        z = off - along*(u*r[:,7]+v*r[:,8])/forward
        bend = 60*(u*vv-v*uu)/(u*u+v*v)**1.5
        prior = ca.Function("prior",[change],[z,bend])
        z0,k0 = [np.asarray(t).ravel() for t in prior(np.zeros(len(slots)))]
        # Where a boundary control already sits closer to the road edge than
        # this proposal buffer, forbid moving any closer. Never relax 0.25 m
        # in the independent two-resolution trajectory audits.
        reserve = self.width/2 + .28
        lo = np.minimum(z0,-r[:,5]+reserve)
        hi = np.maximum(z0,r[:,4]-reserve)
        m = len(f)
        lower = np.r_[np.full(m,.33),lo,np.full(2*m,-np.inf)]
        upper = np.r_[np.full(m,1.65),hi,np.zeros(2*m)]
        bounds = ca.vertcat(forward/self.step,z,bend-peak,-bend-peak)
        regular = 10*ca.sumsqr(bend[1:]-bend[:-1]) + ca.sumsqr(change)/len(slots)
        # Peak radius in units of 60 m, with a small cost for sharp changes.
        program = ca.nlpsol("corner","ipopt",dict(x=var,g=bounds,f=peak+.001*regular),
            {"ipopt.print_level":0,"ipopt.tol":1e-8,"ipopt.sb":"yes","print_time":False,
             "ipopt.max_iter":100,"ipopt.mu_strategy":"adaptive"})
        before = np.max(abs(k0))
        result = program(x0=np.r_[np.zeros(len(slots)),1.1*before],lbg=lower,ubg=upper)
        if not program.stats()["success"]:
            return None
        values = np.array(result["x"]).ravel()
        if values[-1] >= .99*before:
            return None
        points = self.values[slots]+values[:-1]
        if np.max(abs(points))>13:
            return None
        return dict(start=int(slots[0]),controls=np.round(points,7).tolist(),
                    priorRadius=60/before,trialRadius=60/values[-1])


def run(args):
    root = args.workspace
    out = root/"arcs"
    out.mkdir(exist_ok=True,parents=True)
    catalog = json.loads(args.catalog.read_bytes())
    vehicles = json.loads((root/"vehicles.json").read_bytes())
    code = hashlib.sha256(Path(__file__).read_text().encode()).hexdigest()
    for record in catalog["records"]:
        key = record["id"]
        if args.only and key not in args.only:
            continue
        name, car, direction = key.split("/")
        dest = out/f"{name}-{direction}-{car}.json"
        source = record["setup"]["spline"]["knots"]
        road = json.loads((root/"roads"/f"{name}-{direction}-road.json").read_bytes())
        assert road["fingerprint"] == record["trackFingerprint"]
        assert vehicles[car]["fingerprint"] == record["vehicleFingerprint"]
        inputs = [code, record["trackFingerprint"], record["vehicleFingerprint"],
                  record["search"]["spatial"]["authoringId"]]
        if args.reuse and dest.exists():
            cached = json.loads(dest.read_bytes())
            if cached["source"] == source and cached.get("inputs") == inputs:
                continue
        arc = Arc(road,unpack(record),vehicles[car]["widthM"])
        proposals = []
        for corner in road["corners"]:
            indices = arc.area(corner)
            if indices is None:
                continue
            result = arc.minimize(indices)
            if result:
                proposals.append(dict(turn=corner["id"],**result))
        print(key,len(proposals),"proposals",flush=True)
        dest.write_text(json.dumps(dict(source=source,inputs=inputs,proposals=proposals),allow_nan=False)+"\n")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--catalog",type=Path,default=ROOT/"src/data/optimized-setups.json")
    ap.add_argument("--only",action="append")
    ap.add_argument("--reuse",action="store_true")
    run(ap.parse_args())
