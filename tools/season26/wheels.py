"""Register masked camera measurements with the matching individual lap.

Source arrays contain apparent image-plane angles in degrees, positive left,
at fixed elapsed lap times. Camera perspective, ratio, tyre slip, different
lines and timing error all affect this comparison. No angles inferred from
map geometry, timing or the simulation are used to fill missing observations.
"""
from __future__ import annotations
import argparse
from pathlib import Path

import numpy as np
from drivers import clips
from fields import DATA, PUBLIC, REFERENCE, REPORT, WORK, dump, load, save_csv
from video import clock_fit
from steering import display
from compare import load_lap, grid


def observations():
    by_clip={}
    for path in sorted(DATA.glob('wheels-*.json')):
        for layout,films in load(path).items():
            assert layout in REFERENCE
            for film in films:
                tag=(layout,film['year'],film['driver'])
                assert tag not in by_clip and film['method']
                by_clip[tag]=film
    if not by_clip:raise ValueError('Missing wheel observations')
    return by_clip


def study(raw,laps):
    targets=observations()
    client=load(PUBLIC/'visible-steering.json')
    curves=load(PUBLIC/'qualifying-curves.json')
    for layout in REFERENCE:client.pop(layout,None)
    rows=[]
    report=[]
    for layout,key,meta,role,road,ch in clips(raw):
        year=meta['year']
        tag=(layout,year,meta['driver'])
        if tag not in targets:continue
        film=targets.pop(tag)
        length=road['length']
        n=len(curves[layout+('-2026' if year==2026 else '')]['speed'][1])
        dt=film['step']
        assert 0<dt<=.5
        angles=np.asarray(film['angles'],float)
        at=np.arange(len(angles))*dt
        T=ch['time'][-1]
        assert abs(at[-1]-T)<=max(.51,dt*2),key
        angles=angles[at<T]
        at=at[at<T]
        good=np.isfinite(angles)
        assert np.nanmax(abs(angles))<=360 and good.any()
        project,*_=clock_fit(meta,ch,road)
        s=project(np.interp(at,ch['time'],ch['station']))
        assert np.all(np.diff(s)>0) and s[-1]<length
        values=display(at,s,angles,length,n,meta['clock'])
        client.setdefault(layout,[]).append(dict(year=year,driver=meta['driver'],values=values))
        info=dict(clip=key,layout=layout,role=role,driver=meta['driver'])
        for t,p,angle in zip(at,s,angles):
            rows.append(dict(**info,clockS=t,videoS=t+meta['clock'],stationM=p,angleImageDeg=angle))
        print(key,int(good.sum()),'/',len(angles),'visible frames,',sum(v is not None for v in values),'/',n,'chart bins')
        if laps is None:continue
        lap=load_lap(laps/(layout+'-forward-aeroFormula.json'))
        steer=grid(lap,'steer',s,length)
        for subset,mask in [('visible',good),('turning',good&(abs(angles)>=10))]:
            err=abs(steer[mask]-angles[mask])
            if len(err)<3:continue
            report.append(dict(**info,subset=subset,frames=len(s),used=int(mask.sum()),
                 coveragePct=100*mask.mean(),modelMAEDeg=err.mean(),modelP90Deg=np.percentile(err,90),
                 correlation=np.corrcoef(steer[mask],angles[mask])[0,1],
                 directionPct=100*np.mean(steer[mask]*angles[mask]>0) if subset=='turning' else None))
    assert not targets,list(targets)
    dump(PUBLIC/'visible-steering.json',client)
    save_csv(REPORT/'wheel-observations.csv',rows)
    if report:save_csv(REPORT/'wheel-checks.csv',report)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw',type=Path)
    parser.add_argument('--laps',type=Path,default=WORK/'laps')
    parser.add_argument('--bins-only',action='store_true')
    args=parser.parse_args()
    study(args.raw,None if args.bins_only else args.laps)
