"""Paired line and setup comparisons with independent video labels.

Use the same sample set for each stage within each circuit. The two proposals we compare for
guidance are 'time' vs 'strong-guidance'. Both have weight 1
on the driver regularizers and use sequential warm starts. The final selection also includes refinements.
"""
from __future__ import annotations
import argparse
import csv
from pathlib import Path

import numpy as np
from fields import INDEX, PUBLIC, REPORT, WORK, load, save_csv
from benchmark import match_lanes, within_lane
from fit import metrics


def rows(file):
    with file.open() as source:return list(csv.DictReader(source))


def station_checks(track,station,depth,films,stage):
    """Keep curves and labels fixed. Never select a shift to improve the score."""
    guide=next(f for f in films if f['role']=='guide')
    n=INDEX[track]['length']
    for film in films:
        if film['role']!='check':continue
        points=np.array(film['points'])
        lane=points[:,1]
        for shift in [-30,-10,0,10,30]:
            x=np.interp(points[:,0]+shift,station,depth,period=n)
            # A stricter diagnostic with one prediction per frame. The
            # boundaries here are fixed symmetric fractions of available road.
            bucket=np.sign(x)*np.where(abs(x)>=.6,2,abs(x)>=.3)
            yield dict(track=track,stage=stage,year=film['year'],driver=film['driver'],
                sameDriver=int(guide['driver']==film['driver']),shiftM=shift,labels=len(x),
                matches=int(within_lane(x,lane).sum()),bins=int((bucket==lane).sum()))


def compare(folder,output,only=None):
    films=load(PUBLIC/'visual-laps.json')
    curves=load(PUBLIC/'qualifying-curves.json')
    q3=load(PUBLIC/'qualifying.json')
    yearly=load(REPORT/'annual-speeds.json')
    # Includes short dry sessions missing from the UI's year menu.
    transfer={(r['layout'],r['year']):r for r in rows(REPORT/'setup-transfer.csv') if r['method']=='standard'}
    data=[]
    detail=[]
    sensitivity=[]
    years=[]
    for key,spec in INDEX.items():
        if only and key not in only:continue
        n=spec['length']
        new=(key=='madrid-gp')
        band=curves[key+('-2026' if new else '')]
        field=q3[key+'/aeroFormula']
        chart=np.array(band['speed'][1])
        m=len(chart)
        # Same 20 m station windows as in the UI.
        grid=(np.arange(m)[:,None]+(np.arange(20)-9.5)/20)*n/m
        trials=load(folder/(key+'.json'))
        assert len(trials)==9 and trials['selected'] and trials['time'] and trials['strong-guidance']
        centre=np.asarray(trials['time']['data'])[:,4]
        stock=trials['selected']['time']
        for stage,trial in trials.items():
            row=dict(track=key,stage=stage,feasible=int(trial is not None))
            data.append(row)
            if trial is None:continue
            samples=np.array(trial['data'])
            s,v,t,b,x,depth,gap=samples.T
            def estimate(y):return np.interp(grid,s,y,period=n).mean(axis=1)
            duration=trial['time']
            speed=estimate(v)
            row.update(lapS=duration,deltaSelectedS=duration-stock,
                medianS=field['lapS'][2],deltaMedianS=duration-field['lapS'][2],
                speedMAE=np.mean(abs(speed-chart)),peakKph=trial['peak'],
                throttleMAE=np.mean(abs(estimate(t)-band['throttle'][1])),
                brakeDisagreePct=np.mean(abs(estimate(100*b)-band['braking'][1])),
                distanceNearEdgePct=100*np.mean(gap<1),distanceOuterPct=100*np.mean(abs(depth)>=.6),
                shiftFromTimeMeanM=np.mean(abs(x-centre)),shiftFromTimeP95M=np.percentile(abs(x-centre),95))
            detail.extend(match_lanes(key,s,depth,gap,films[key],stage))
            if stage in ('time','light-guidance','strong-guidance','selected'):
                sensitivity.extend(station_checks(key,s,depth,films[key],stage))
            if stage=='selected':
                for year,observed in yearly[key].items():
                    base=transfer[key,year]
                    target=float(base['fieldS'])
                    years.append(dict(track=key,year=year,role=base['role'],n=observed['n'],
                        initialS=float(base['simS']),initialDeltaS=float(base['deltaS']),fieldS=target,
                        selectedS=duration,selectedDeltaS=duration-target,initialProfileMAE=float(base['profileMAE']),
                        **metrics(speed,np.asarray(observed['speed']))))
    assert len(years)==len(transfer) or only
    output.mkdir(exist_ok=True,parents=True)
    save_csv(output/'line-stages.csv',data)
    save_csv(output/'line-observations.csv',detail)
    save_csv(output/'annual-checks.csv',years)
    if sensitivity:save_csv(output/'lane-sensitivity.csv',sensitivity)
    for role in ('guide','check'):
        for stage in ('reference','minimum-curvature','time','light-guidance','strong-guidance','fastest','selected'):
            rows_=[r for r in detail if r['role']==role and r['scenario']==stage]
            if not rows_:continue
            total=lambda name:sum(r[name] for r in rows_)
            print(role,stage,len(rows_),'bands %d/%d, side %d/%d, edges %d/%d'%tuple(total(k)
                for k in ('matches','labels','sameSide','sides','edgeMatches','edgeCount')))
    for role in ('training','comparison','new-rules'):
        hold=[r for r in years if r['role']==role]
        if not hold:continue
        print(role,len(hold),'mean absolute lap error, profile MAE',
              *[round(float(np.mean([abs(r[m]) for r in hold])),3) for m in (
                  'initialDeltaS','selectedDeltaS','initialProfileMAE','profileMAE')])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder',type=Path,default=WORK/'line-comparisons')
    parser.add_argument('--output',type=Path,default=REPORT)
    parser.add_argument('--only',nargs='+',choices=list(INDEX))
    args=parser.parse_args()
    if args.only and args.output.resolve()==REPORT:
        parser.error('Use a scratch output directory for a subset')
    compare(args.folder,args.output,args.only)
