"""Qualifying speed sensors. Match the exact timed lap and all three sectors.
An official intermediate and the whole-lap speed peak are different readings.
Use the mapped sensor station without fitting it to our car's speed.
"""
from __future__ import annotations
import argparse
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import requests
import numpy as np
from fields import DATA, PUBLIC, REPORT, INDEX, road_for, load, dump, samples, gates as split_positions
from pull import sessions as meetings, parse_stamp
from archive import Archive
from telemetry import save_csv

SLUG=dict(zip([10,49,46,63,149,151,6,22,15,23,4,55,39,153,144,61,65,14,152,150],
    'australian chinese japanese bahrain saudi-arabian miami emilia-romagna monaco spanish canadian hungarian dutch italian spanish azerbaijan singapore mexico-city sao-paulo las-vegas qatar'.split(), strict=True))


def event(track,year):
    if track=='sepang-gp' and year==2026:return '2026/bahrain'
    return f"{year}/"+('barcelona' if year==2026 and track=='barcelona-gp' else SLUG[INDEX[track]['circuit']])


def station(track,year):
    if track=='sepang-gp' and year==2026:
        return load(REPORT/'sepang.json')['gates']
    spec=load(DATA/(track+'.json'))
    trap=spec.get('eventSpeedTrapM',{}).get(str(year),spec.get('speedTrapM'))
    if trap is None:
        number,before=spec.get('eventSpeedTrapBeforeTurn',{}).get(str(year),spec['speedTrapBeforeTurn'])
        turn=next(c for c in road_for(track)['corners'] if c['id']=='T'+str(number))
        trap=round(turn['apexM']-before)%spec['lengthM']
    assert 0<=trap<spec['lengthM']
    a,b=split_positions(track,year)
    return dict(finish=0,int1=a,int2=b,trap=trap)


def study(raw,fetch=False):
    archive=Archive(raw,fetch)
    sessions=defaultdict(list)
    cohort=load(DATA/'cohorts.json')
    for key,year,session in meetings(raw):
        if str(session) not in cohort:continue
        for lap in samples(raw,session):
            if lap['driver_number'] not in cohort[str(session)]:continue
            sessions[key,year,session].append(dict(driver=lap['name'],number=str(lap['driver_number']),
                lap=lap['lap_number'],lapS=lap['lap_duration'],
                **{'s'+str(i):lap['duration_sector_'+str(i)] for i in range(1,4)}))
        assert len(sessions[key,year,session])==len(cohort[str(session)])
    tests=[]
    boundaries=[]
    sensors=defaultdict(list)
    for (track,year,session),entries in sorted(sessions.items()):
        name=event(track,year)
        try:
            official=archive.get(name,'laps')
        except (FileNotFoundError,ValueError,requests.RequestException) as err:
            print('Archive missing',name,str(err))
            official=[]
        qualified={v['name']:v for v in samples(raw,session)}
        start_deltas={}
        key=track+(f'-{year}' if year in (2023,2026) else '')
        n=0
        for line in entries:
            lap=qualified[line['driver']]
            assert lap['dry'] and lap['lap_number']==int(line['lap'])
            match=[r for r in official if r['driver']==line['number'] and r['lap_time_ns']
                   and not r['deleted'] and not r['pit_in_ns'] and not r['pit_out_ns']
                   and abs(r['lap_time_ns']*1e-9-float(line['lapS']))<.0011
                   and all(r[k+'_ns'] and abs(r[k+'_ns']*1e-9-float(line[k]))<.0011 for k in ('s1','s2','s3'))]
            assert len(match)<=1
            if match:
                n+=1
                if match[0].get('start_ns') and match[0].get('end_ns'):
                    # Only differences *within* a session are comparable.
                    time=(parse_stamp(lap['date_start'])-datetime(1970,1,1)).total_seconds()
                    start_deltas[line['number']]=1e-9*match[0]['start_ns']-time
            readings={}
            for ident,field in zip(('finish','int1','int2','trap'),('fl','i1','i2','st')):
                a=lap.get(field+'_speed')
                b=match[0].get('speed_'+field) if match else None
                if a and b and abs(a-b)>1:print('Conflict',name,ident,line['driver'],a,b)
                speed=a or b
                readings[ident]=speed if speed and 0<speed<380 else None
            tests.append(dict(sample=key,layout=track,year=year,session=session,driver=line['driver'],number=line['number'],lap=line['lap'],
               sameLap=int(bool(match)),lapS=line['lapS'],**readings))
            if year!=2023 and (track in INDEX or key=='sepang-gp-2026'):sensors[key].append(readings)
        # Separate audit file. Clock and position alignment never use it.
        if len(start_deltas)>=4:
            for line in entries:
                number=line['number']
                if number not in start_deltas:continue
                others=[t for num,t in start_deltas.items() if num!=number]
                boundaries.append(dict(layout=track,year=year,session=session,driver=line['driver'],
                    number=number,lap=line['lap'],peers=len(others),
                    relativeStartS=start_deltas[number]-np.median(others)))
        print(name,session,len(entries),n,flush=True)
    if boundaries:save_csv(REPORT/'archive-starts.csv',boundaries)
    plans=load(DATA/'plans.json')
    table=load(PUBLIC/'q3-gates.json')
    for key,group in sensors.items():
        track=key.removesuffix('-2026')
        values={}
        gates=station(track,2026 if key.endswith('-2026') else None)
        for point in gates:
            nums=[s[point] for s in group if s[point]]
            if nums:
                values[point]=[len(nums),float(np.median(nums)),float(max(nums))]
        urls=['https://openf1.org/docs/']
        if 'finish' in values:urls.append('https://f1archive.org/docs')
        url=(load(REPORT/'sepang.json') if track=='sepang-gp' else plans[track])['url']
        if key.endswith('-2026') and track in INDEX:
            urls26=load(DATA/(track+'.json'))['sources']
            url=next((s['url'] for s in urls26 if '2026_' in s['url'] and 'circuit_map' in s['url']),url)
        urls.append(url)
        if not values:raise ValueError('No timing point readings for '+key)
        table[key]=dict(n=len(group),gates=gates,speeds=values,pro=False,sources=urls)
    save_csv(REPORT/'sensors.csv',tests)
    dump(PUBLIC/'q3-gates.json',dict(sorted(table.items())))


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('raw',type=Path)
    ap.add_argument('--fetch',action='store_true')
    args=ap.parse_args()
    study(args.raw,args.fetch)
