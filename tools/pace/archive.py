"""Historical lap and distance checks for four further layouts.

Keep qualifying in earlier cars separate from the vehicle and power fit.
Only well-aligned maps can contribute to a distance plot. Lane evidence
is handled independently in film.py. Exclude wet 2020 Istanbul qualifying.
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path
import time

import numpy as np
import requests

from telemetry import align, lap_channels, save_csv

SESSIONS = {
    "abu-dhabi": ("yas-marina-gp-2009", [2018, 2019, 2020]),
    "german": ("hockenheim-gp", [2018, 2019]),
    "portuguese": ("portimao-gp", [2020, 2021]),
    "turkish": ("istanbul-gp", [2021]),
}

# A separate cohort for testing the single-lap fits. In particular, a
# 2020 Spa grid must not change the modern power and timing reference.
GUIDE_SESSIONS = {
    "belgian": ("spa-francorchamps-gp", [2020]),
    "british": ("silverstone-gp", [2024]),
}


def archive_rows(report, guides=False):
    names = ["historical.csv"] + (["guide-fields.csv"] if guides else [])
    for name in names:
        with (report/name).open() as f:
            yield from csv.DictReader(f)


class Archive:
    def __init__(self, work, fetch):
        self.root = work / 'archive'
        self.root.mkdir(parents=True, exist_ok=True)
        self.fetch = fetch

    def get(self, name, item):
        path = self.root / (name.replace('/', '-')+'-'+item.replace('/', '-')+'.json')
        if not path.exists():
            if not self.fetch:
                raise FileNotFoundError(f'{path} missing. Use --fetch.')
            url = f'https://f1archive.org/api/v1/sessions/{name}/qualifying/{item}'
            time.sleep(1)
            res = requests.get(url, timeout=50)
            res.raise_for_status()
            if not res.json():
                raise ValueError('No session data at '+url)
            path.write_bytes(res.content)
        return json.loads(path.read_bytes())

    def selected(self, year, name):
        session = f"{year}/{name}"
        laps = self.get(session, 'laps')
        out = []
        for result in self.get(session, 'results'):
            rank = result['position']
            if not rank or rank > 6 or not result['q3_ns']:
                continue
            match = [
                q for q in laps
                if q['driver']==result['driver_number'] and q['lap_time_ns']==result['q3_ns'] and
                q['start_ns'] and not q['deleted'] and not q['pit_in_ns'] and not q['pit_out_ns']
            ]
            if not match:
                print('No matching lap', session, rank, result['abbreviation'])
                continue
            lap = max(match, key=lambda q:q['start_ns'])
            if not lap['compound'] or any(key in lap['compound'] for key in ('WET','INTER')):
                continue
            item = self.get(session, f"laps/{lap['driver']}/{lap['lap']}/telemetry")
            assert item['driver']==lap['driver'] and item['lap']['lap_time_ns']==result['q3_ns']
            assert item['lap']['lap_no']==lap['lap'] and item['lap']['start_ns']==lap['start_ns']
            out.append(dict(**lap, rank=int(rank), name=result['abbreviation'],
                            lap_duration=lap['lap_time_ns']*1e-9, samples=item['samples']))
        return sorted(out, key=lambda x:x['rank'])

    def rows(self, lap, kind):
        # Repeated rows carry the last value of the other channel. Use only
        # real updates. Equal-valued samples are immaterial for linear
        # interpolation unless a whole plateau repeats. Preserve plateaux.
        stream = lap['samples']
        t = (np.asarray(stream['ts_ns'])-lap['start_ns'])*1e-9
        xy = np.array([stream['x'],stream['y']],float).T
        pos = np.r_[True,np.any(np.diff(xy,axis=0)!=0,axis=1)]
        for i,ts in enumerate(t):
            if kind=='location':
                if pos[i] and (abs(xy[i,0])+abs(xy[i,1])>0):
                    yield ts, dict(x=xy[i,0], y=xy[i,1])
            elif not pos[i] or not i or i==len(t)-1:
                yield ts, dict(speed=stream['speed'][i], throttle=stream['throttle'][i],
                               brake=100*bool(stream['brake'][i]), n_gear=stream['gear'][i],
                               drs=stream['drs'][i])


def collect(feed, sessions=SESSIONS):
    for venue, (layout, years) in sessions.items():
        for year in years:
            laps = feed.selected(year,venue)
            print(layout,year,len(laps),[(lap['name'],round(lap['lap_duration'],3),lap['compound']) for lap in laps],
                  flush=True)
            for lap in laps:
                yield venue,layout,year,lap


def compare_archive(feed,work,report,*,sessions=SESSIONS,filename='historical.csv'):
    from timing_maps import registrations, historic_phase
    markers=registrations(report)
    summaries = []
    for venue, layout, year, lap in collect(feed, sessions):
        j=json.loads((work/'roads'/f'{layout}-forward-road.json').read_bytes())
        L=j['length']
        ch=lap_channels(feed,lap,L)
        t=ch['time']
        stats=dict(layout=layout,event=venue,year=year,rank=lap['rank'],driver=lap['name'],
                   number=lap['driver'],lap=lap['lap'],compound=lap['compound'],lapS=lap['lap_duration'],
                   s1=lap["s1_ns"]*1e-9, s2=lap["s2_ns"]*1e-9, s3=lap["s3_ns"]*1e-9,
                   peakKph=ch['speed'].max(),trapKph=lap['speed_st'],minKph=ch['speed'].min(),
                   fullPct=100*np.trapezoid((ch['throttle']>=98)*1.,t)/t[-1],
                   brakePct=100*np.trapezoid(ch['brake']*1.,t)/t[-1],
                   speedSamples=len(t),speedGapS=np.diff(t).max(),integratedM=ch['distance'][-1])
        # Pre-2020 broadcast XY cannot support a turning estimate. Use the
        # mapped timing station only if both intervening splits agree.
        detail=dict(phaseM='',medianXYErrorM='',p95XYErrorM='',samples='')
        if year>=2020:
            phase,median,p95=align(feed,lap,ch,np.asarray(j['road']),L)
            count=sum(1 for t,_ in feed.rows(lap,'location') if 0<=t<=lap['lap_duration'])
            detail=dict(phaseM=phase,medianXYErrorM=median,p95XYErrorM=p95,samples=count)
            if detail['p95XYErrorM']>20:
                raise ValueError(f'Check historical position quality on {layout}')
        else:
            detail["phaseM"]=historic_phase(ch,lap,markers[layout],L)
        detail["registration"]="map" if year>=2020 else "timing"
        s=(ch['station']-detail['phaseM'])%L
        grid=np.arange(0,L,5.)
        curves={k:np.interp(grid,s,ch[k],period=L)
                for k in ('speed','throttle','brake','gear','proxy','open') if k in ch}
        np.savez_compressed(work/'archive'/f"{venue}-{year}-{lap['rank']}.npz",s=grid,**curves)
        summaries.append(dict(**stats,**detail))
    save_csv(report/filename,summaries)


if __name__=='__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--workspace',type=Path,default=Path('qa/pace'))
    ap.add_argument('--report',type=Path,default=Path('docs/pace'))
    ap.add_argument('--fetch',action='store_true')
    ap.add_argument('--guides',action='store_true',help='Also build the two independent earlier fields.')
    a = ap.parse_args()
    arc = Archive(a.workspace,a.fetch)
    compare_archive(arc,a.workspace,a.report)
    if a.guides:
        compare_archive(arc,a.workspace,a.report,sessions=GUIDE_SESSIONS,filename="guide-fields.csv")
