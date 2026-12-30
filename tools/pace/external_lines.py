"""Compare with TUMFTM's published minimum-curvature lines independently.

This is a shape/line comparison, not a velocity benchmark on different
maps. No TUM trajectory, geometry or width data is part of the optimizer
or shipped client. The upstream repository retains its own licensing.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.optimize import minimize_scalar
from scipy.spatial import cKDTree

from benchmarks import REPORT
from compare import load_lap
from film import read_labels
from film_score import test
from telemetry import save_csv

REV="e59595d1f3573b30d1ded6a08984935b957688e0"
LAYOUTS={
    "Austin":["cota-gp"], "BrandsHatch":["brands-hatch-gp"],
    "Hockenheim":["hockenheim-gp"], "Sepang":["sepang-gp"],
    "Silverstone":["silverstone-gp"], "Spa":["spa-francorchamps-gp"],
    "Spielberg":["red-bull-ring-gp"], "YasMarina":["yas-marina-gp-2009","yas-marina-gp"],
    "IMS":["indy-f1-2000","indy-gp-historic","indy-scca-runoffs","indy-sport-historic"],
}


def read(store, folder, name, fetch):
    key=f"{folder}/{name}.csv"
    path=store/key
    if fetch and not path.exists():
        import requests
        source=f"https://raw.githubusercontent.com/TUMFTM/racetrack-database/{REV}/{key}"
        r=requests.get(source,timeout=45)
        r.raise_for_status()
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(r.content)
    return np.loadtxt(path,delimiter=",")


def spline(s,z,length):
    return CubicSpline(np.r_[s,length]/length,np.r_[z,z[0]],bc_type="periodic")


def arclength(xy):
    ds=np.abs(xy-np.roll(xy,-1))
    return np.r_[0,ds.cumsum()[:-1]],ds.sum()


def register(base, target):
    """Free phase, rotation, origin and uniform scale. No local warping."""
    n=4096
    p=np.arange(n)/n
    b,y=base(p),target(p)
    x=b-b.mean()
    y0=y-y.mean()
    direction=lambda a:np.sign(np.imag(np.vdot(a,np.roll(a,-1))))
    forward=direction(x)==direction(y0)
    if not forward:
        x=x[(-np.arange(n))%n]
    # Index k maximizes absolute dot(target, roll(base,-k)).
    shift=np.argmax(np.abs(np.fft.ifft(np.fft.fft(x)*np.fft.fft(y0).conj())))
    slope=1 if forward else -1

    def transform(delta):
        z=base((p+delta)*slope)
        z0=z-z.mean()
        a=np.vdot(z0,y0)/np.vdot(z0,z0)
        return a, y.mean()-a*z.mean(), a*z0-y0

    best=minimize_scalar(lambda d:np.mean(abs(transform(d)[2])**2),
        method="bounded",bounds=((shift-1)/n,(shift+1)/n),options={"xatol":1e-10})
    delta=best.x%1
    a,b,error=transform(delta)
    return forward,delta,a,b,abs(error)


def lateral(base,line,length):
    # Intersect each centre normal with the separate minimum-curvature
    # path. A line can cut out distance without changing the corner order.
    count=8192
    r=np.arange(count)/count
    center=base(r)
    z=line(r)
    _,index=cKDTree(np.c_[z.real,z.imag]).query(np.c_[center.real,center.imag])
    q=np.unwrap(index/count,period=1)
    # Use the chord across the adjacent original 5 m samples for the
    # direction. Differentiating the interpolant in very tight hairpins
    # can intersect the same part of the line twice.
    tangent=base(r+5/length)-base(r-5/length)
    normal=1j*tangent/np.abs(tangent)
    for _ in range(12):
        d=line(q)-center
        rate=(line(q,1)*normal.conj()).imag
        step=(d*normal.conj()).imag/np.where(abs(rate)>1e-6,rate,1)
        q-=np.clip(step,-.005,.005)
    error=(line(q)-center)*normal.conj()
    assert np.max(abs(error.imag))<.02 and np.min(np.diff(q))>0, (
        np.max(abs(error.imag)), np.min(np.diff(q)),np.max(abs(q-r)))
    return r,error.real


def compare(work, report, store, fetch):
    labels=read_labels(report)
    traces,films=[],[]
    for name,layouts in LAYOUTS.items():
        t=read(store,"tracks",name,fetch)
        c=t[:,0]+1j*t[:,1]
        s,dist=arclength(c)
        base=spline(s,c,dist)
        widths=spline(s,t[:,2]+1j*t[:,3],dist)
        w=widths(np.arange(4096)/4096)
        quantiles=np.percentile(w.real+w.imag,[10,50,90])
        for layout in layouts:
            road=json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())
            r=np.array(road["road"])
            length=road["length"]
            target=spline(r[:,0],r[:,1]+1j*r[:,2],length)
            forward,delta,a,_,errors=register(base,target)
            p50,p95=np.percentile(errors,[50,95])
            ok=forward and p95<15 and np.max(errors)<35 and abs(abs(a)-1)<.02
            record=dict(layout=layout,source=name,baseLength=dist,nominalLength=length,
                sameDirection=int(forward),phaseM=delta*dist,scale=abs(a),
                medianErrorM=p50,p95ErrorM=p95,maxErrorM=max(errors),
                sourceWidthP10=quantiles[0],sourceWidthMedian=quantiles[1],
                sourceWidthP90=quantiles[2],studyWidthMedian=np.median(r[:,4]+r[:,5]),
                accepted=int(ok),lineLength=None,meanOffsetDiff=None,corr=None)
            print(layout,forward,round(delta*dist,1),*[round(v,2) for v in (abs(a),p50,p95,max(errors))],ok,flush=True)
            traces.append(record)
            if not ok:
                continue

            data=read(store,"racelines",name,fetch)
            xy=data[:,0]+1j*data[:,1]
            u,track_length=arclength(xy)
            stations,offset=lateral(base,spline(u,xy,track_length),dist)
            # Normalize each trajectory against its own two road edges,
            # using the same 1 m vehicle half-width as the film check.
            q=(r[:,0]/length+delta)%1
            w=widths(q)
            d=np.interp(q,stations,offset,period=1)
            relative=(d-.5*(w.imag-w.real))/(.5*(w.imag+w.real)-1)
            current=load_lap(work/"laps"/(layout+"-forward-aeroFormula.json"))
            actual=current["offset"]/(np.where(current["offset"]>0,current["left"],current["right"])-1)
            record.update(lineLength=track_length,meanOffsetDiff=np.mean(abs(relative-actual)),
                          corr=np.corrcoef(relative,actual)[0,1])
            # film_score converts meters to fractions of available lane.
            # Map dimensionless positions to the local normalization only.
            pos=relative*(np.where(relative>0,r[:,4],r[:,5])-1)
            reference=dict(offset=pos,s=r[:,0])
            for clip,frames in labels.items():
                if frames[0]["layout"]!=layout:
                    continue
                for model,path in [("minimum curvature",reference),("SmartRace",current)]:
                    films.append(dict(layout=layout,clip=clip,role=frames[0]["role"],model=model,
                                      **test(path,road,frames)))
    save_csv(report/"external-registration.csv",traces)
    save_csv(report/"external-lines.csv",films)


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=REPORT)
    ap.add_argument("--store",type=Path,default=Path("qa/pace/tum"))
    ap.add_argument("--fetch",action="store_true")
    args=ap.parse_args()
    compare(args.workspace,args.report,args.store,args.fetch)
