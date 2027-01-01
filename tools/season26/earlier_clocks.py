"""Elapsed estimates for existing Formula circuits, including the 2026 return
to Sepang. Use the independently registered maps and raw data from tools/pace.
This stage leaves the solver, its inputs and the original channel pages alone.
"""
from __future__ import annotations

from collections import defaultdict
import csv
import json
from pathlib import Path
import sys

import numpy as np
from fields import PUBLIC, REPORT, WORK, align_lap, road_for, samples, sessions, load, FREEZE
from archive import Archive, collect, GUIDE_SESSIONS
from film import FilmArchive
from telemetry import Feed, GROUPS, lap_channels
from timing_maps import registrations, finish_offset

BASE=REPORT.parent


def laps(work):
    feed=Feed(work/'raw',False)
    for key,(layout,year) in GROUPS.items():
        for item in feed.selected(key):
            yield layout,year,feed,item,True
    archive=Archive(work,False)
    for _,layout,year,item in collect(archive):
        yield layout,year,archive,item,True
    for _,layout,year,item in collect(archive,GUIDE_SESSIONS):
        yield layout,year,archive,item,False
    for year in [2021,2022]:
        named=FilmArchive(work,False)
        named.driver='VER'
        item,=named.selected(year,'abu-dhabi')
        yield 'yas-marina-gp',year,named,item,False


def encode(row,speed,points,length):
    """Anchor elapsed times at the historical control line. Some existing
    maps use the grid for study distance zero, up to 200 m later. Rotate
    the cumulative clock onto the road exactly once, before binning.
    """
    finish=points[0]
    target=np.r_[0,(np.asarray(points[1:])-finish)%length,length]
    assert np.all(np.diff(target)>0)
    t=speed['time']
    end=t[-1]
    stamp=np.r_[0,row['s1'],row['s1']+row['s2'],end]
    assert abs(end-row['lapS'])<.0011
    # One temporal offset for the whole speed trace, independent of the
    # simulator. Keep a complete flying lap on either side of the join.
    shift=row['offsetS']
    times=np.r_[t[:-1]-end,t[:-1],t[:-1]+end]-shift
    stations=speed['station'][:-1]
    dist=np.r_[stations-length,stations,stations+length]
    travel=np.interp(stamp,times,dist)
    assert min(np.diff(travel))>0
    moving=np.interp(dist,travel,target)
    # Include the controls themselves so interpolation passes through each
    # split exactly prior to the final 20 m resampling.
    # Archive and broadcast timestamps use nanoseconds and floating point
    # seconds. Coalesce coincident samples to the exact timing anchor.
    valid=(times>0)&(times<end)&(np.abs(times[:,None]-stamp).min(axis=1)>1e-7)
    x=np.r_[target,moving[valid]]
    y=np.r_[stamp,times[valid]]
    idx=x.argsort()
    assert min(np.diff(x[idx]))>0 and min(np.diff(y[idx]))>0,row
    bins=np.linspace(0,length,round(length/20)+1)
    phase=bins-finish
    elapsed=np.interp(phase%length,x[idx],y[idx])+np.floor(phase/length)*end
    ms=np.rint(1000*(elapsed-elapsed[0])).astype(int)
    delta=np.diff(ms)
    assert min(delta)>0 and sum(delta)==round(end*1000)
    ctrl=np.interp(points,bins,ms)
    errors=(ctrl[1:]-ctrl[0])%ms[-1]-1000*stamp[1:3]
    return dict(year=row['year'],driver=row['driver'],dt=delta.tolist()),dict(
        finishM=finish,int1M=points[1],int2M=points[2],bins=len(delta),
        warpM=round(float(max(abs(travel-travel[0]-target))),3),
        int1ErrorMs=round(float(errors[0]),3),int2ErrorMs=round(float(errors[1]),3))


def sources(work,raw):
    with (BASE/'q3-laps.csv').open() as f:
        refs=list(csv.DictReader(f))
    with (BASE/'guide-fields.csv').open() as f:
        checks=list(csv.DictReader(f))
    refs_by_key={(r['sample'],int(r['year']),r['driver']):r for r in refs}
    guides={(r['layout'],int(r['year']),r['driver']):r for r in checks}
    maps=registrations(BASE)
    for layout,year,feed,item,primary in laps(work):
        sample=layout+('-2026' if year==2026 else '')
        length=road_for(layout)['length']
        ch=lap_channels(feed,item,length)
        code=item['name']
        key=(sample,year,code)
        timing=refs_by_key.pop(key,None)
        if primary:
            assert timing and abs(float(timing['lapS'])-item['lap_duration'])<.0006
            s1,s2=[float(timing[x]) for x in ['s1','s2']]
            if timing['clockS']:
                offset=float(timing['clockS'])
                method='finish'
            else:
                offset=float(np.median([float(r['clockS']) for r in refs
                    if r['sample']==sample and int(r['year'])==year and r['clockS']]))
                method='session'
        else:
            if layout!='yas-marina-gp':
                assert abs(float(guides.pop(key)['lapS'])-item['lap_duration'])<.0006
            s1,s2=[item[x+'_ns']*1e-9 for x in ['s1','s2']]
            offset=finish_offset(ch,item['speed_fl'])
            method='finish'
        pt=[int(maps[sample][x]) for x in ('finish','int1','int2')]
        row=dict(track=layout,year=year,driver=code,lapS=round(item['lap_duration'],3),
            s1=round(s1,3),s2=round(s2,3),field=primary and year<2026,
            offsetS=round(float(offset),5),anchor=method)
        yield row,ch,pt,length
    assert not refs_by_key and not guides
    layout='sepang-gp'
    length=road_for(layout)['length']
    gates=load(REPORT/'sepang.json')['gates']
    pt=[gates[x] for x in ('finish','int1','int2')]
    frozen=load(FREEZE)
    for key,year,session in sessions(raw):
        if key!=layout or str(session) not in frozen:continue
        for lap in samples(raw,session):
            if lap['driver_number'] not in frozen[str(session)]:continue
            r,_,_,ch=align_lap(raw,layout,road_for(layout),year,lap)
            # Sepang's feed is already aligned in fields.py.
            yield dict(track=layout,year=year,driver=r['driver'],lapS=r['lapS'],
                s1=r['s1'],s2=r['s2'],field=False,offsetS=0,anchor='season26'),ch,pt,length


def build(raw):
    pages={}
    rows=[]
    years=defaultdict(set)
    keys=set()
    for r,ch,points,length in sources(WORK,raw):
        key=r['track']
        id=(key,r['year'],r['driver'])
        assert id not in keys
        keys.add(id)
        rec,check=encode(r,ch,points,length)
        if r['field']:years[key].add(r['year'])
        pages.setdefault(key,dict(length=length,laps=[]))['laps'].append(rec)
        rows.append({**r,**check})
    assert len(rows)==132 and len(pages)==10
    for key,page in pages.items():
        page['pooledYears']=sorted(years[key])
        page['laps'].sort(key=lambda v:(v['year'],v['driver']))
        (PUBLIC/'elapsed'/(key+'.json')).write_text(json.dumps(page,separators=(',',':'))+'\n')
    (PUBLIC/'elapsed-earlier.json').write_text(json.dumps(sorted(pages))+'\n')
    with (BASE/'clock-stations.csv').open('w',newline='') as stream:
        table=csv.DictWriter(stream,rows[0],lineterminator='\n')
        table.writeheader()
        table.writerows(rows)
    residuals=[abs(r['int'+str(i)+'ErrorMs']) for r in rows for i in (1,2)]
    print('Earlier clocks',len(rows),'gate interpolation p50/p95/max ms',np.percentile(residuals,[50,95,100]).round(2))
    print('Max distance adjustment m',max(r['warpM'] for r in rows))


if __name__=='__main__':
    build(Path(sys.argv[1]))
