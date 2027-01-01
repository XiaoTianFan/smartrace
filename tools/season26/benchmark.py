"""Score the decoded SmartRace lap at physical track stations.

Inputs come from scripts/pace-results.ts, the UI's qualifying distributions
and the film observations. No clock adjustment is made against the model.
The 2023 sessions and 2026 comparison years remain separate throughout.
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np

from fields import ROOT, INDEX, PUBLIC, REPORT, load, road_for, save_csv


def positions(x,lap,n):
    return np.interp(x,lap[:,0],lap[:,7],period=n)


def lane_checks(key,lap,films,scenario):
    use=lap[:,4]
    available=np.where(use>=0,lap[:,16],lap[:,17])-lap[:,18]/2
    yield from match_lanes(key,lap[:,0],use/available,lap[:,14],films,scenario)


def within_lane(fraction,lane):
    """Adjacent visual categories have overlapping acceptance ranges."""
    return np.where(lane!=0,fraction*np.sign(lane)>=np.where(abs(lane)==2,.6,.18),abs(fraction)<=.45)


def match_lanes(key,station,depth,clearance,films,scenario):
    n=INDEX[key]['length']
    for clip in films:
        points=np.asarray(clip['points'])
        fraction=np.interp(points[:,0],station,depth,period=n)
        lane=points[:,1]
        outer=np.abs(lane)==2
        side=lane!=0
        directed=fraction*np.sign(lane)
        hit=within_lane(fraction,lane)
        yield dict(track=key,scenario=scenario,year=clip['year'],driver=clip['driver'],role=clip['role'],
            labels=len(lane),matches=int(hit.sum()),matchPct=100*np.mean(hit),
            sides=int(side.sum()),sameSide=int(sum(directed>0)),sameSidePct=100*np.mean(directed[side]>0),
            edgeCount=int(outer.sum()),edgeMatches=int(hit[outer].sum()),edgePct=100*np.mean(hit[outer]),
            distanceNearEdgePct=100*np.mean(clearance<1),distanceOuterPct=100*np.mean(abs(depth)>=.6))


def summary(key,item,sample,band,reference,stations):
    n=INDEX[key]['length']
    lap=np.asarray(item['data'])
    time=item['time']
    count=len(band['speed'][1])
    points=(np.arange(count)[:,None]+(np.arange(20)-9.5)/20)*n/count
    def average(values):return np.interp(points,lap[:,0],values,period=n).mean(1)
    target=np.array(band['speed'][1])
    speed=average(lap[:,7])
    error=speed-target
    brake=average(100.*(lap[:,9]>1))
    throttle=average(lap[:,8])
    dt=np.diff(lap[:,6],append=time)
    dy=average(np.degrees(np.arctan(3.6*lap[:,5])))
    lateral=np.array(band['turning'][1])
    bends=abs(lateral)>=.8
    ratio=100*(time/reference['lapS'][2]-1)
    row=dict(track=key,sample=sample,n=band['count'],pathM=item['length'],lapS=time,
             fieldS=reference['lapS'][2],fastestS=reference['lapS'][0],
             deltaMedianS=time-reference['lapS'][2],deltaBestS=time-reference['lapS'][0],deltaMedianPct=ratio,
             peakKph=item['max'],fieldPeakKph=reference['peakKph'][2],speedBiasKph=error.mean(),
             speedMAEkph=abs(error).mean(),speedP90kph=np.percentile(abs(error),90),
             throttleMAEpoints=abs(throttle-np.asarray(band['throttle'][1])).mean(),
             brakeDisagreePct=abs(brake-np.asarray(band['braking'][1])).mean(),
             headingSignPct=100*np.mean((dy*lateral)[bends]>0),
             fullPct=100*sum(dt[lap[:,8]>=98])/time,fullFieldPct=reference['fullPct'][2],
             brakePct=100*sum(dt[lap[:,9]>1])/time,brakeFieldPct=reference['brakePct'][2])
    gates=stations.get('gates',{})
    if gates:
        t=np.interp([gates['int1'],gates['int2']],lap[:,0],lap[:,6])
        splits=np.diff([0,*t,time])
    for i in range(3):
        row[f's{i+1}DeltaS']=splits[i]-reference['splits'][i] if gates else None
    for point in ('finish','int1','int2','trap'):
        field=stations.get('speeds',{}).get(point)
        row[point+'DeltaKph']=positions(gates[point],lap,n)-field[1] if field else None
    return row


def sections(key,item,band):
    n=INDEX[key]['length']
    lap=np.asarray(item['data'])
    speed=band['speed'][1]
    m=len(speed)
    s=np.arange(m)*n/m
    for c in road_for(key)['corners']:
        a,b,p=c['startM'],c['endM'],c['apexM']
        m0=(a-p+n/2)%n-n/2
        m1=(b-p+n/2)%n-n/2
        d=(s-p+n/2)%n-n/2
        rows=np.flatnonzero((d>=m0)&(d<=m1))
        if not len(rows):rows=[int(np.argmin(abs(d)))]
        at=s[rows]
        # Both minima on the same broadcast-scale grid, with no search
        # outside the turn boundaries.
        target=np.asarray(speed)[rows]
        predicted=positions(at[:,None]+(np.arange(20)-9.5)*(n/m/20),lap,n).mean(1)
        mid=np.argmin(predicted)
        yield dict(track=key,turn=c['id'],apexM=p,samples=len(at),simMinKph=predicted[mid],
           fieldMinKph=min(target),minDeltaKph=predicted[mid]-min(target),
           speedMAEkph=np.mean(abs(target-predicted)),modelMinM=at[mid],
           fieldMinM=at[np.argmin(target)])


def study(laps,out,scenario,partial=False):
    curves=load(PUBLIC/'qualifying-curves.json')
    films=load(PUBLIC/'visual-laps.json')
    stats=load(PUBLIC/'qualifying.json')
    timing=load(PUBLIC/'q3-gates.json')
    main=[]
    checks=[]
    turns=[]
    with open(REPORT/'laps.csv') as f:
        archive=list(csv.DictReader(f))
    for key in INDEX:
        path=laps/(key+'-forward-aeroFormula.json')
        if not path.is_file() and partial:continue
        item=load(path)
        years=stats[key+'/aeroFormula']
        q=key+('-2026' if years.get('newGeneration') else '')
        main.append(summary(key,item,years['year'],curves[q],years,timing[q]))
        print(key,'model vs field %6.2f / %6.2f  bias %+4.2f%%  speed MAE %4.1f  peak %3.0f / %3.0f'%(
            item['time'],years['lapS'][2],main[-1]['deltaMedianPct'],main[-1]['speedMAEkph'],item['max'],years['peakKph'][2]))
        turns.extend(sections(key,item,curves[q]))
        checks.extend(lane_checks(key,np.asarray(item['data']),films[key],scenario))
        if 'era2026' in years:
            q=key+'-2026'
            main.append(summary(key,item,'2026',curves[q],years['era2026'],timing[q]))
        source=PUBLIC/'qualifying-years'/(key+'.json')
        if source.exists():
            year=load(source).get('2023')
            if year:
                assert year['separate']
                held=[r for r in archive if r['layout']==key and r['role']=='holdout']
                record={k:np.percentile([float(r[k]) for r in held],[0,25,50,75,100])
                        for k in ('lapS','peakKph','fullPct','brakePct')}
                main.append(summary(key,item,'2023',year['profile'],record,{}))
    out.mkdir(exist_ok=True,parents=True)
    assert len(checks)==39 or partial
    # A half-ms field median must survive the three-decimal CSV writer.
    save_csv(out/'comparisons.csv',[dict(r,fieldS=f"{r['fieldS']:.4f}") for r in main])
    save_csv(out/'lane-checks.csv',checks)
    save_csv(out/'corner-speeds.csv',turns)
    for name in ('guide','check'):
        rows=[r for r in checks if r['role']==name]
        if not rows:continue
        total=lambda col:sum(r[col] for r in rows)
        print(name,'matches',total('matches'),'/',total('labels'),'side',total('sameSide'),'/',total('sides'))


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--laps',type=Path,default=ROOT/'qa/pace/laps')
    ap.add_argument('--out',type=Path,default=REPORT)
    ap.add_argument('--scenario',default='optimized')
    ap.add_argument('--partial',action='store_true')
    args=ap.parse_args()
    study(args.laps,args.out,args.scenario,args.partial)
