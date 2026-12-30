"""Project a finite car onto the road separately from the point-mass solve.

At every study station test the outer envelope at the axle rows, the nose,
the tail and intervening sections. Dimensions match the Blender measurement
frame in tests/vehicle-reference.test.ts. This planar rectangular check is
deliberately conservative at the tapered ends. It does not model suspension,
lateral tyre deformation, slip angle, kerb legality or a swept 3D collision.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline

from compare import load_lap
from telemetry import save_csv

# Axle midpoint to nose, midpoint to tail, and wheelbase. All units metres.
EXTENTS = {
    "aeroFormula": (3.141, 2.475, 3.600),
    "touringRWD": (2.2855, 2.460, 2.630),
    "momentumFWD": (2.1195, 1.9305, 2.579),
}


def spline(xy):
    return CubicSpline(np.arange(len(xy)+1), np.r_[xy,xy[0]], bc_type="periodic")


def audit(road,lap,car,width):
    r=np.asarray(road["road"])
    xy=lap["x"]+1j*lap["y"]
    n=len(xy)
    assert n==len(r)
    k=np.arange(n)
    center=spline(r[:,1]+1j*r[:,2])
    tangent=spline(xy)(k,1)
    tangent=tangent/abs(tangent)
    front,tail,base=EXTENTS[car]
    # Use both sides and include the exact axle locations.
    stations=np.unique(np.r_[np.linspace(-tail,front,13),0,-base/2,base/2])
    body=stations[:,None,None]+1j*width/2*np.array([-1,1])[None,:,None]
    outer=xy+tangent*body
    u=k+stations[:,None,None]*n/road["length"]
    # Solve the local orthogonality equation. Stay in the vicinity of
    # the current station so a neighbouring hairpin cannot mask a breach.
    for _ in range(5):
        dp=outer-center(u)
        d=center(u,1)
        u=u+np.real(dp*np.conj(d))/(abs(d)**2-np.real(dp*np.conj(center(u,2))))
    dp=outer-center(u)
    d=center(u,1)
    pos=dp*np.conj(d)/abs(d)
    residual=np.max(abs(pos.real))
    distance=np.max(abs(u-k))*road["length"]/n
    if residual>.0001 or distance>12:
        raise ValueError(f"Bad envelope projection, {residual:.6g} m residual, {distance:.6g} m from car station")
    offset=pos.imag
    side=np.minimum(np.interp(u,k,r[:,4],period=n)-offset,np.interp(u,k,r[:,5],period=n)+offset)
    a,b,c=np.unravel_index(side.argmin(),side.shape)
    axle=side[np.abs(stations)==base/2]
    return dict(samples=n,sectionPairs=len(stations),axleClearanceM=axle.min(),rectangleM=side.min(),
                stationM=lap["s"][c],relativeLongitudinalM=stations[a],side="left" if b else "right",
                axleOffRoad=int((axle<0).any(axis=(0,1)).sum()),boxOffRoad=int((side<0).any(axis=(0,1)).sum()))


def arc_checks(work,dest,directory="bodies"):
    """Use the same independent projection as the production replay test.
    The manifest enumerates only present arc fingerprints and stock paths.
    """
    src=work/directory
    rows=[]
    for case in json.loads((src/"index.json").read_bytes()):
        track,car,direction,n=(case[k] for k in ("track","car","direction","n"))
        label=track+"-"+direction
        pts=np.fromfile(src/(label+".f64"),dtype="<f8").reshape((n,6))
        paths=np.fromfile(src/(label+"-"+car+".f64"),dtype="<f8").reshape((-1,n))
        s=np.arange(n)*case["length"]/n
        road=dict(road=np.column_stack([s,pts[:,:2],s*0,pts[:,2:4]]),length=case["length"])
        for variant,d in zip(case["variants"],paths,strict=True):
            lap=dict(x=pts[:,0]+d*pts[:,4],y=pts[:,1]+d*pts[:,5],s=s)
            try:
                r=audit(road,lap,car,case["width"])
            except ValueError as exc:
                raise ValueError((track,direction,car,variant["turn"])) from exc
            rows.append(dict(track=track,car=car,direction=direction,variant=variant["turn"],
                             fit=variant["fit"],**r))
    summarize(rows,dest)


def report(work,dest):
    vehicles=json.loads((work/"vehicles.json").read_bytes())
    results=[]
    for folder in (work/"laps",work/"fastest",*sorted((work/"fits").glob("*"))):
        key=str(folder.relative_to(work))
        for path in sorted(folder.glob("*.json")):
            layout, direction, car=path.stem.rsplit("-",2)
            road=json.loads((work/"roads"/f"{layout}-{direction}-road.json").read_bytes())
            lap=load_lap(path)
            r=audit(road,lap,car,vehicles[car]["widthM"])
            results.append(dict(track=layout,car=car,direction=direction,variant=key,**r))
    summarize(results,dest)


def summarize(results,dest):
    save_csv(dest,results)
    print(len(results),"laps. Worst at axle and end sections:",
          min(r["axleClearanceM"] for r in results),min(r["rectangleM"] for r in results))
    for r in results:
        if r["boxOffRoad"]:
            print(r["track"],r["direction"],r["car"],r["variant"],r["rectangleM"],r["stationM"])
    if any(r["axleOffRoad"] or r["boxOffRoad"] for r in results):
        raise ValueError("Car envelope leaves study road")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--output",type=Path)
    ap.add_argument("--arcs",action="store_true")
    ap.add_argument("--times",action="store_true")
    args=ap.parse_args()
    if args.times:
        arc_checks(args.workspace,args.output or Path("docs/pace/time-bodies.csv"),"time-bodies")
    elif args.arcs:
        arc_checks(args.workspace,args.output or Path("docs/pace/arc-bodies.csv"))
    else:
        report(args.workspace,args.output or Path("docs/pace/footprint.csv"))
