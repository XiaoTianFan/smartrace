"""Dry Q3 samples, independently registered by session. Reproduce with pull.py
and a local OpenF1 cache. Derive grouped distributions and optional distance-aligned lap clocks.
"""
from __future__ import annotations

import argparse
import csv
from functools import lru_cache
from collections import defaultdict
from pathlib import Path
import json

import numpy as np
from registration import Window, project
from alignment import register
from pull import ROOT, DATA, INDEX, sessions, samples
from telemetry import save_csv, gear_changes, lap_channels
from stops import collect_events, summarize_stops
from envelopes import summarize
from wing import spans
from elapsed import export as export_clocks

PUBLIC=ROOT/'src'/'data'
REPORT=ROOT/'docs'/'pace'/'season26'
WORK=ROOT/'qa'/'pace'
ROAD=WORK/'roads'
FREEZE=DATA/'cohorts.json'
REFERENCE=json.loads((DATA/'reference.json').read_bytes())
LIVE=[*INDEX,'sepang-gp']


def load(p):
    return json.loads(p.read_bytes())


def dump(path,d,style=None):
    if style=='lines':
        body='{\n'+',\n'.join('  '+json.dumps(k)+':'+json.dumps(v,separators=(',',':'),allow_nan=False) for k,v in d.items())+'\n}'
    elif style=='indent':
        body=json.dumps(d,indent=2,ensure_ascii=False,allow_nan=False)
    else:
        body=json.dumps(d,separators=(',',':'),allow_nan=False)
    path.write_text(body+'\n')


def road_for(key):
    return load(ROAD/(key+'-forward-road.json'))


def gates(key,year=None):
    spec=load(DATA/(key+'.json')) if key in INDEX else None
    return spec.get('eventSectors',{}).get(str(year),spec['sectors']) if spec else None


@lru_cache(None)
def clocks():
    with (REPORT/'clock-sensors.csv').open() as f:
        return {r['session']:float(r['fittedS']) for r in csv.DictReader(f)}


@lru_cache(None)
def boundary_offsets():
    with (REPORT/'clock-boundaries.csv').open() as f:
        return {(r['session'],int(r['number']),int(r['lap'])):float(r['correctionS'])
                for r in csv.DictReader(f)}


def lap_offset(lap):
    key=str(lap['session_key']),lap['driver_number'],lap['lap_number']
    return round(clocks()[key[0]]+boundary_offsets().get(key,0.),6)


def align_lap(raw,key,road,year,lap,*,mapped=True):
    """Use the actual control line and splits as anchors for speed integration.
    Between gates, use a smooth correction from other Q3 drivers' positions.
    No dynamic warping to an optimized trajectory, apex speed or brake event.
    """
    n=road['length']
    assert len(road['road'])==n
    line=np.asarray(road['road'])
    when=np.array([lap[f'duration_sector_{i}'] for i in [1,2,3]],float)
    if abs(sum(when)-lap['lap_duration'])>.035 or not np.isfinite(when).all():
        raise ValueError('incomplete sectors')
    result=project(Window(raw),lap,line[:,1]+1j*line[:,2])
    # Sensor readings identify one shared car-channel time offset per
    # meeting. The separately timestamped XY position feed and the map
    # reconstruction retain their own coordinate transform.
    lag=lap_offset(lap)
    ch=lap_channels(Window(raw,lag),lap,n)
    s=ch['station']
    t=ch['time']
    measured=np.interp(np.cumsum(when[:2]),t,s)
    target=gates(key,year)
    origin=0
    if key=='sepang-gp':
        # Printed FIA 2026 sector lengths, projected F1 control line.
        assert year==2026
        sepang=load(REPORT/'sepang.json')['gates']
        origin=sepang['finish']-n
        target=[sepang[point]-origin for point in ('int1','int2')]
    if max(abs(measured-target))>58:raise ValueError('inconsistent sectors')
    distance=np.interp(s,[0,*measured,n],[0,*target,n])
    # The sensor clock remains fixed. Use no position samples from this
    # driver to correct their own speed, brake or throttle placement.
    if mapped and key in INDEX:
        distance=register(distance,lap['session_key'],n,target,lap['driver_number'])
    station=origin+distance
    # The separate heading proxy uses its own whole-lap fit.
    position=result['ch']
    ch['proxy']=np.interp(station,position['station'][:-1]-result['phase'],position['proxy'][:-1],period=n)
    ch['station']=distance
    ch['track']=station%n
    if np.max(ch['speed'])<230 or np.min(ch['speed'])<25:
        raise ValueError('speed range')
    if not .025<np.mean(ch['brake'])<.45 or not .18<np.mean(ch['throttle']>=98)<.92:
        raise ValueError('pedal coverage')
    if np.min(ch['gear'])<1 or np.max(ch['gear'])>8:
        raise ValueError('invalid gear')
    if year<2026 and not .035<np.mean(ch['open'])<.63:
        raise ValueError('incomplete DRS signal')
    at=lambda a:100*np.trapezoid(a.astype(float),t)/t[-1]
    idx=dict(layout=key,year=year,session=lap['session_key'],rank=lap['rank'],driver=lap['name'],
             number=lap['driver_number'],lap=lap['lap_number'])
    role='new-rules' if year==2026 else 'holdout' if year==2023 else 'reference'
    if key=='madrid-gp':role='new-venue'
    row=dict(**idx,tyre=lap['tyre'],role=role,lapS=t[-1],s1=when[0],s2=when[1],s3=when[2],
        peakKph=max(ch['speed']),minKph=min(ch['speed']),trapKph=lap.get('st_speed'),
        fullPct=at(ch['throttle']>=98),brakePct=at(ch['brake']),upshifts=gear_changes(ch),
        integratedM=ch['distance'][-1],samples=len(t),maxGapS=np.diff(t).max(),
        clockOffsetS=lag,integratedS1M=measured[0],integratedS2M=measured[1],xyPhaseM=result['phase'],
        xyP50M=result['xy'][0],xyP95M=result['xy'][1],crossP95M=result['normal'][1])
    m=round(n/20)
    bins=(np.arange(m)[:,None]+(np.arange(20)-9.5)/20)*n/m
    def values(k):return np.interp(bins,station[:-1],ch[k][:-1],period=n)
    band=dict(speed=values('speed').mean(1), throttle=values('throttle').mean(1),
              braking=100*(values('brake')>.5).mean(1),gear=np.median(values('gear'),axis=1),
              turning=values('proxy').mean(1))
    active=[]
    if year<2026:
        band['wing']=100*(values('open')>.5).mean(1)
        used=np.interp(np.arange(n),station[:-1],ch['open'][:-1],period=n)>.5
        for a,b in spans(used):
            if (b-a)%n>=80:active.append(dict(**idx,start=int(a),end=int(b)))
    return row,band,active,ch


def collect(raw,freeze):
    manifest={}
    rejected=[]
    groups=defaultdict(list)
    for key,year,session in sessions(raw):
        if key not in LIVE: continue
        if freeze is not None and str(session) not in freeze:continue
        road=road_for(key)
        try:
            pool=list(samples(raw,session))
        except FileNotFoundError:
            if freeze is not None:raise
            print('No result',key,year)
            continue
        for lap in pool:
            if not lap['dry']:continue
            num=lap['driver_number']
            if freeze is not None and num not in freeze[str(session)]:continue
            try:
                payload=align_lap(raw,key,road,year,lap,mapped=freeze is not None)
            except FileNotFoundError:
                if freeze is not None:raise
                continue
            except ValueError as e:
                if freeze is not None:raise
                rejected.append(dict(layout=key,year=year,session=session,number=num,reason=str(e)))
                print('Excluded',key,year,lap['name'],str(e),flush=True)
                continue
            groups[key,year].append(payload)
            manifest.setdefault(str(session),[]).append(num)
        print(key,year,len(groups[key,year]),flush=True)
    if freeze is not None and manifest!=freeze:
        raise ValueError('Cached Q3 cohort differs from frozen driver list')
    return groups,manifest,rejected


def quantile(rows,key,levels=(0,25,50,75,100)):
    # Four laps can put the quartile between adjacent milliseconds.
    # Preserve quarter-ms steps until the gap is calculated in the viewer.
    digits=5 if key=='lapS' else 3
    return np.percentile([r[key] for r in rows],levels).round(digits).tolist()


def year_label(years):
    years=sorted(set(years))
    if len(years)==1:return str(years[0])
    if years[-1]-years[0]+1==len(years):return str(years[0])+'–'+str(years[-1])[-2:]
    return ', '.join(map(str,years))


def summary(rows):
    return dict(year=year_label(r['year'] for r in rows),n=len(rows),group='Q3',
                **{k:quantile(rows,k) for k in ('lapS','peakKph','fullPct','brakePct')},
                splits=[quantile(rows,'s'+str(i))[2] for i in (1,2,3)])


def distribution(key,entries,road,proof=None):
    events=defaultdict(lambda:defaultdict(list))
    for _,_,_,ch in entries:
        collect_events(events,key,road,ch)
    stops,records=summarize_stops(events,{key:len(entries)})
    if proof is not None:proof.extend(records)
    curves=summarize({key:[entry[1] for entry in entries]})[key]
    return curves,stops.get(key,{})


def write(groups,report,update):
    report.mkdir(exist_ok=True,parents=True)
    rows=[r for vals in groups.values() for r,*_ in vals]
    wing=[w for vals in groups.values() for _,_,windows,_ in vals for w in windows]
    save_csv(report/'laps.csv',rows)
    save_csv(report/'wing.csv',wing)
    if not update:return
    export_clocks(groups,INDEX,gates,report,PUBLIC)
    # Keep an auditable session median for sensitivity tests, including
    # three dry laps in Montréal that are too few for the year selector.
    annual={key:{str(year):dict(n=len(rows),speed=np.median(
        [band['speed'] for _,band,*_ in rows],axis=0).round(2).tolist())
        for (track,year),rows in sorted(groups.items()) if track==key and rows}
        for key in INDEX}
    dump(report/'annual-speeds.json',annual,'lines')
    curves=load(PUBLIC/'qualifying-curves.json')
    stops=load(PUBLIC/'qualifying-stops.json')
    stats=load(PUBLIC/'qualifying.json')
    idx=set(load(PUBLIC/'qualifying-year-index.json'))
    proof=[]
    for k in LIVE:
        rd=road_for(k)
        early=[e for (name,year),laps in groups.items() if name==k and year in (2024,2025) for e in laps]
        modern=groups.get((k,2026),[])
        separate=len(early)>=4 and len(modern)>=4
        drivers=[e[0] for e in early or modern]
        assert len(drivers)>=4,(k,len(drivers))
        item=summary(drivers)
        base=k+'/aeroFormula'
        if not early:
            assert k in ('madrid-gp','sepang-gp')
            item['newGeneration']=True
            # Use this sole cohort as the default view, without DRS.
        for name in (k,k+'-2026'):
            curves.pop(name,None)
            stops.pop(name,None)
        group=k if early else k+'-2026'
        curves[group],stops[group]=distribution(group,early or modern,rd,proof)
        if separate:
            item['era2026']=summary([e[0] for e in modern])
            curves[k+'-2026'],stops[k+'-2026']=distribution(k+'-2026',modern,rd,proof)
        stats[base]=item
        detail={}
        for (name,year),laps in sorted(groups.items()):
            if name!=k or year==2026 or len(laps)<4:continue
            curve,events=distribution(k,laps,rd)
            cohort=[e[0] for e in laps]
            detail[year]=dict(profile=curve,stops=events,lapS=quantile(cohort,'lapS',(25,50,75)),
               peakKph=quantile(cohort,'peakKph',(25,50,75)),activations=int(np.median([len(e[2]) for e in laps])),
               **({'separate':True} if year==2023 else {}))
        if len(detail)>1:
            idx.add(k)
            dump(PUBLIC/'qualifying-years'/(k+'.json'),detail)
        print('Fields',k,len(early),len(modern),list(detail),flush=True)
    dump(PUBLIC/'qualifying-year-index.json',sorted(idx))
    dump(PUBLIC/'qualifying.json',stats,'indent')
    dump(PUBLIC/'qualifying-curves.json',curves,'lines')
    dump(PUBLIC/'qualifying-stops.json',stops)
    save_csv(report/'stops.csv',proof)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('raw',type=Path)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--record',action='store_true',help='freeze accepted session and driver identifiers')
    mode.add_argument('--audit',action='store_true',help='generate diagnostics only, outside git')
    args=parser.parse_args()
    frozen=load(FREEZE) if not (args.audit or args.record) else None
    groups,manifest,rejected=collect(args.raw,frozen)
    report=args.raw.parent/'audit' if args.audit else REPORT
    if not args.audit:
        for k,v in REFERENCE.items():
            if v['number'] not in manifest.get(str(v['session']),[]):raise ValueError('Missing visual driver '+k)
        if args.record:
            # Selection has no between-gate correction yet. Do not let
            # unregistered laps replace the measured public references.
            dump(FREEZE,manifest,'indent')
            if rejected:save_csv(report/'excluded.csv',rejected)
            return
    write(groups,report,not args.audit)
    if rejected:save_csv(report/'excluded.csv',rejected)


if __name__=='__main__':main()
