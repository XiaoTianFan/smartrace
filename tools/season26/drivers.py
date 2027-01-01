"""Match each official onboard with its own timed qualifying lap.

Publish only 20 m channel summaries. Keep 5 m fit targets in the offline
workspace. Never fit the second video, the 2023 comparison sessions or
the different Formula 1 generation introduced in 2026.
"""
from __future__ import annotations
import argparse
from pathlib import Path

import numpy as np
from fields import ROOT, REFERENCE, DATA, PUBLIC, align_lap, road_for, load, dump
from pull import samples
from driver_charts import summarize
from driver_inputs import brake_targets


def manifest():
    check={}
    codes=load(DATA/'lanes.json')
    for file in sorted(DATA.glob('validation-*.json')):
        for layout,spec in load(file).items():
            assert layout not in check and layout in REFERENCE
            check[layout]=spec
    for name,guide in REFERENCE.items():
        yield name,'guide',{**codes[name],**guide}
        if name in check:yield name,'check',check[name]


def clips(raw):
    for name,role,meta in manifest():
        slug=name.removesuffix('-gp')+'-'+str(meta['year'])
        lap=next(l for l in samples(raw,meta['session']) if l['name']==meta['driver'])
        assert lap['dry']
        if role=='guide':assert lap['lap_number']==meta['lap']
        road=road_for(name)
        _,_,_,ch=align_lap(raw,name,road,meta['year'],lap)
        yield name,slug,meta,role,road,ch


def guide_index(stats):
    """Three compact readings from the selected lap for each turn.

    Follow the same sampling convention as the distance chart. The video
    observations cover at most 18 m on each side of a registered frame.
    Never fill a gap with the model's expected lane.
    """
    from math import floor
    roads={v['id']:v for src in ['tracks','tracks-grandprix','tracks-season26']
           for v in load(PUBLIC/(src+'.json'))}
    movies=load(PUBLIC/'visual-laps.json')
    index={}
    for name,laps in stats.items():
        guides=[lap for lap in laps if lap['role']=='guide']
        if not guides:continue
        lap=max(guides,key=lambda row:row['year'])
        film,=[f for f in movies[name] if f['role']=='guide' and (f['year'],f['driver'])==(lap['year'],lap['driver'])]
        road=roads[name]
        n=len(lap['speed'])
        length=road['lengthM']
        def at(u):
            j=floor(u*n+.5)%n
            at=j*length/n
            def gap(frame):return abs((frame[0]-at+length/2)%length-length/2)
            near=min(film['points'],key=gap)
            side=near[1] if gap(near)<=18 else None
            return [lap[k][j] for k in ('speed','gear','throttle','braking')]+[side]
        readings={c['id']:[at(c[k]) for k in ('startU','apexU','endU')] for c in road['corners']}
        index[name]=dict(driver=lap['driver'],year=lap['year'],turns=readings)
    assert all((index[k]['driver'],index[k]['year'])==(v['driver'],v['year']) for k,v in REFERENCE.items())
    dump(PUBLIC/'turn-references.json',index,'lines')


def describe(raw,work):
    output=work/'drivers'
    output.mkdir(exist_ok=True,parents=True)
    films=load(PUBLIC/'visual-laps.json')
    stats=load(PUBLIC/'onboard-sections.json')
    for name in REFERENCE:stats.pop(name,None)
    for name,key,meta,role,road,ch in clips(raw):
        n=road['length']
        corners={c['id'][1:]:c['apexM'] for c in road['corners']}
        year=meta['year']
        driver=meta['driver']
        assert np.allclose(ch['track'],ch['station']%n)
        stats.setdefault(name,[]).append(dict(year=year,driver=driver,role=role,archive=False,landmarks=True,
            **summarize(ch,n,0,corners,year,omit_terminal=True)))
        print(key,driver,role,len(stats[name][-1]['stops']),'braking events')
        if role!='guide' or year>=2026:continue
        assert year in (2024,2025)
        onboard=next(f for f in films[name] if f['role']=='guide')
        assert (year,driver)==(onboard['year'],onboard['driver'])
        stations=np.arange(0,n,5)
        trace=np.column_stack([np.interp(stations,ch['track'][:-1],ch[k][:-1],period=n)
            for k in ['speed','throttle','brake']])
        # Wheel image estimates are independent, never targets here.
        sample=dict(layout=name,key=key,year=year,driver=driver,time=ch['time'][-1],phase=0,length=n,
            trace=trace.round(3).tolist(),stops=brake_targets(ch,corners,n),
            lanes=[[v[0],v[1]] for v in onboard['points']],wheel=[])
        dump(output/(key+'.json'),sample)
    assert sum(len(stats[k]) for k in REFERENCE)==39
    dump(PUBLIC/'onboard-sections.json',stats)
    guide_index(stats)


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('raw',type=Path)
    ap.add_argument('--workspace',type=Path,default=ROOT/'qa/pace')
    args=ap.parse_args()
    describe(args.raw,args.workspace)
