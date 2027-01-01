"""Register coded video observations. No video, images or audio are distributed.
Each string is half-second samples, grouped in 5 s rows. L/R indicate the
visibly outer bands, l/r the matching half, c the middle, - no judgement.
A marker is a turn number and the time its apex kerb passes the front axle.

Only the guide film informs the objective. The other films have a separate
manifest and can be omitted entirely while solving. Both are aligned to a
specific driver's measured speed integral between physical timing gates.
"""
from __future__ import annotations
import argparse
from pathlib import Path
import json

import numpy as np

from fields import REFERENCE, DATA, PUBLIC, REPORT, align_lap, road_for, load, dump
from pull import samples
from film import LABELS, direct
from telemetry import save_csv


def clock_fit(spec,ch,road):
    """Regularised longitudinal correction for the camera only.

    Project observations onto the registered speed integral. Estimate slow
    image-clock drift from the named apex landmarks. Proximity weights avoid
    a map bend pulling the line across a whole straight. Pin both ends, bound
    stretch and report leave-one-landmark-out errors. Never bend the speed
    profile, choose a faster trace or optimise alignment against a simulation.
    """
    n=road['length']
    T=ch['time'][-1]
    anchor=spec['landmarks'].split()
    assert len(anchor)>=16 and len(anchor)%2==0
    d={c['id'][1:]:c['apexM'] for c in road['corners']}
    corners=np.array([d[k] for k in anchor[::2]])
    t=np.asarray(anchor[1::2],float)
    s=np.interp(t,ch['time'],ch['station'])
    assert np.all(np.diff(s)>0) and np.all(np.diff(corners)>0)
    def line(use):
        x=s[use]
        err=corners[use]-x
        base=np.median(err)
        # One global longitudinal phase plus a local, softly bounded
        # correction. The physical clock remains pinned at 0 and L.
        residual=np.clip(err-base,-30,30)
        centre=base+.84*residual
        knots=np.r_[0,x,n]
        diff=np.r_[0,centre,0]
        for _ in range(7):
            for order in (range(1,len(diff)-1),range(len(diff)-2,0,-1)):
                for i in order:
                    a=diff[i-1];b=diff[i+1]
                    u=.33*(knots[i]-knots[i-1])
                    v=.33*(knots[i+1]-knots[i])
                    diff[i]=np.clip(diff[i],max(a-u,b-v),min(a+u,b+v))
        assert np.all(np.diff(knots+diff)>0)
        return lambda p:np.interp(p,knots,knots+diff)
    ids=np.arange(len(s))
    project=line(ids)
    blind=[line(ids[ids!=i])(station) for i,station in enumerate(s)]
    residuals=np.abs(corners-np.asarray(blind))
    landmarks=[dict(turn='T'+k,apexM=c,clockS=b,integralM=a,registeredM=project(a),omittedM=leave)
          for k,c,b,a,leave in zip(anchor[::2],corners,t,s,blind)]
    assert max(abs(corners-s))<90
    metrics=dict(landmarks=len(s),medianOffsetM=np.median(corners-s),
           rawP50M=np.median(abs(corners-s)),omittedP50M=np.median(residuals),
           omittedP90M=np.percentile(residuals,90),omittedMaxM=max(residuals))
    return project,landmarks,metrics


def run(raw,validate):
    data=load(DATA/'lanes.json')
    if validate:
        extra={}
        for src in sorted(DATA.glob('validation-*.json')):
            for name,entry in load(src).items():
                assert name not in extra and entry['session']!=REFERENCE[name]['session']
                extra[name]=entry
    else:
        extra={}
    table=[]
    checks=[]
    details=[]
    display=load(PUBLIC/'visual-laps.json')
    for name,meta in REFERENCE.items():
        road=road_for(name)
        guides=[]
        charts=[]
        for role,spec in [('guide',dict(**data[name],**meta)),('check',extra.get(name))]:
            if spec is None:continue
            key=spec['session']
            lap=next(l for l in samples(raw,key) if l['name']==spec['driver'])
            year=spec['year']
            if role=='guide':
                assert lap['dry'] and lap['lap_number']==spec['lap']
            _,_,_,ch=align_lap(raw,name,road,year,lap)
            project,landmarks,metrics=clock_fit(spec,ch,road)
            tag=name.removesuffix('-gp')+'-'+str(year)
            info=dict(clip=tag,layout=name,year=year,driver=spec['driver'],role=role)
            details.extend(dict(**info,**mark) for mark in landmarks)
            T=ch['time'][-1]
            codes=spec['halfSeconds'].replace(' ','')
            assert len(codes)>=int(2*T)-2,(tag,T,len(codes))
            records=[]
            points=[]
            for j,label in enumerate(codes):
                at=j*.5
                if label=='-' or at>=T:continue
                station=float(project(np.interp(at,ch['time'],ch['station'])))
                speed=np.interp(at,ch['time'],ch['speed'])
                video=at+spec['clock']
                records.append(dict(**info,videoS=video,clockS=at,stationM=station,speedKph=speed,lane=label))
                points.append([round(station),LABELS[label],round(10*video)])
            if role=='guide':guides.append(records)
            table.extend(records)
            checks.append(dict(**info,session=key,lap=lap['lap_number'],lapS=T,frames=len(points),
                               **metrics,source=spec['onboard']))
            print(tag,role,len(points),round(metrics['omittedP90M'],1),flush=True)
            charts.append(dict(year=year,driver=spec['driver'],role=role,url=spec['onboard'],points=points))
        assert guides and direct(guides,road['length'])
        display[name]=charts
    REPORT.mkdir(parents=True,exist_ok=True)
    save_csv(REPORT/'onboards.csv',table)
    save_csv(REPORT/'clock-checks.csv',checks)
    save_csv(REPORT/'landmarks.csv',details)
    dump(PUBLIC/'visual-laps.json',display)


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('raw',type=Path)
    ap.add_argument('--validate',action='store_true')
    args=ap.parse_args()
    run(args.raw,args.validate)
