"""Distance-aligned clocks for the time-gap chart, independent of the solver.

Use the same speed-integral registration as the reference channels, with
the published split times as anchors. The wire format stores differences of
rounded cumulative milliseconds to prevent accumulation of rounding errors.
"""
from __future__ import annotations

import csv
import json
import numpy as np


def encode_clock(row,ch,length,intermediates):
    seconds=np.asarray(ch['time'])
    distance=np.asarray(ch['station'])
    assert np.all(np.diff(distance)>0) and abs(distance[-1]-length)<.001
    assert abs(seconds[0])<.0001 and abs(seconds[-1]-row['lapS'])<.0001
    gates=np.asarray(intermediates,float)
    splits=np.cumsum([row['s1'],row['s2']])
    # Sector boundaries may fall between broadcast samples. Keep both the
    # crossing and its time, even when the interval straddles a speed change.
    valid=np.ones(len(distance),bool)
    for station,stamp in zip(gates,splits):
        valid&=(distance-station)*(seconds-stamp)>0
    idx=np.argsort(np.r_[distance[valid],gates])
    d=np.r_[distance[valid],gates][idx]
    t=np.r_[seconds[valid],splits][idx]
    assert np.all(np.diff(t)>0)
    bins=np.linspace(0,length,round(length/20)+1)
    clock=np.interp(bins,d,t)
    # A second interpolation occurs in the chart. A fractional gate can
    # otherwise lose its exact time when speed varies within a 20 m bin.
    # Translate both ends of that bin together, retaining its duration.
    # A three-bin half-cosine spreads the correction smoothly on each side.
    before=np.interp(gates,bins,np.rint(clock*1000))-1000*splits
    shifts=np.zeros_like(clock)
    for station,stamp in zip(gates,splits):
        j=int(np.searchsorted(bins,station))
        if j<4 or j+3>=len(bins) or np.any(shifts[j-3:j+3]):
            raise ValueError('Timing anchors need separate interior grid neighbourhoods')
        delta=stamp-np.interp(station,bins,clock)
        shifts[j-3:j+3]=delta*np.array([.25,.75,1,1,.75,.25])
    clock+=shifts
    if not np.allclose(np.interp(gates,bins,clock),splits,rtol=0,atol=1e-10):
        raise ValueError('Sector interpolation failed')
    ms=np.rint(clock*1000).astype(int)
    pieces=np.diff(ms)
    assert ms[0]==0 and min(pieces)>0 and sum(pieces)==round(1000*row['lapS'])
    residual=np.interp(gates,bins,ms)-1000*splits
    assert max(abs(residual))<.500001
    return dict(year=row['year'],driver=row['driver'],dt=pieces.tolist()),residual,before


def distance_checks(report):
    """Missing crossings are explicit. Older circuits omit this field."""
    with (report/'position-validation.csv').open() as stream:
        return {(r['layout'],int(r['year']),r['driver']):
                float(r['mappedMAE']) if r['position']=='ok' else None
                for r in csv.DictReader(stream)}


def export(groups,index,gates,report,public):
    checks=distance_checks(report)
    folder=public/'elapsed'
    folder.mkdir(exist_ok=True)
    audit=[]
    for key,info in index.items():
        length=info['length']
        rows=[]
        for (name,year),laps in sorted(groups.items()):
            if name!=key:continue
            points=gates(key,year)
            for r,_,_,ch in laps:
                encoded,errors,before=encode_clock(r,ch,length,points)
                encoded['positionMAEM']=checks.pop((name,year,r['driver']))
                rows.append(encoded)
                audit.append(dict(track=name,year=year,driver=r['driver'],lapS=r['lapS'],
                    bins=len(encoded['dt']),int1M=points[0],int2M=points[1],
                    int1ErrorMs=round(float(errors[0]),3),int2ErrorMs=round(float(errors[1]),3),
                    beforeInt1Ms=round(float(before[0]),3),beforeInt2Ms=round(float(before[1]),3)))
        assert len(rows)==len({(r['year'],r['driver']) for r in rows})>0
        (folder/(key+'.json')).write_text(json.dumps(dict(length=length,laps=rows),separators=(',',':'))+'\n')
    if checks:
        raise ValueError('Unmatched qualifying distance checks')
    (public/'elapsed-index.json').write_text(json.dumps(sorted(index))+'\n')
    with open(report/'elapsed-checks.csv','w',newline='') as f:
        writer=csv.DictWriter(f,audit[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(audit)
    residuals=[abs(r['int'+str(i)+'ErrorMs']) for r in audit for i in (1,2)]
    print('Elapsed clocks',len(audit),'gate interpolation error ms, p50 / p95 / max',
          np.percentile(residuals,[50,95,100]).round(2))
