"""Q2 consistency check for the 20 new layouts. Q2 never enters a guide or search.

Use the six quickest classified Q2 laps on slicks with no rain reported
during the window at meetings with a Q3 reference. Do not replace missing channels with slower cars.
A session uses its existing Q3 timing shift, applied without re-fitting.
"""
import argparse
from pathlib import Path
import csv
import json
from collections import defaultdict

import numpy as np
from pull import ROOT, Access, samples, INDEX

REPORT=ROOT/'docs/pace/season26'
WORK=ROOT/'qa/pace'


def rows(filename):
    with (REPORT/filename).open() as f:return list(csv.DictReader(f))


def sample_set(raw):
    sources=sorted({(l['layout'],int(l['year']),int(l['session'])) for l in rows('laps.csv')
                    if l['layout'] in INDEX})
    assert len(sources)==67 and {s[0] for s in sources}==set(INDEX)
    seen={(int(l['session']),int(l['number']),int(l['lap'])) for l in rows('laps.csv')}
    for circuit,year,session in sources:
        order=sorted((lap for lap in samples(raw,session,segment=2) if lap['dry']),
                     key=lambda row:(row['lap_duration'],row['driver_number']))
        for i,lap in enumerate(order[:6],1):
            assert (session,lap['driver_number'],lap['lap_number']) not in seen
            yield circuit,year,i,lap


def fetch(raw):
    cache=raw/'q2'
    cache.mkdir(exist_ok=True)
    api=Access(cache)
    for circuit,year,index,lap in sample_set(raw):
        if index==1:print('Q2',circuit,year,lap['session_key'],flush=True)
        try:api.lap(lap,channels=('car_data',))
        except FileNotFoundError as missing:
            print('Channel unavailable',missing,flush=True)

def validate(car,lap,length,year,gates):
    from alignment import register
    from telemetry import lap_channels
    when=np.array([lap[f'duration_sector_{i}'] for i in [1,2,3]],float)
    if not np.isfinite(when).all() or abs(sum(when)-lap['lap_duration'])>.035:
        raise ValueError('incomplete sectors')
    ch=lap_channels(car,lap,length)
    s,t=ch['station'],ch['time']
    measured=np.interp(np.cumsum(when[:2]),t,s)
    if max(abs(measured-gates))>58:raise ValueError('inconsistent sectors')
    if np.max(ch['speed'])<230 or np.min(ch['speed'])<25:raise ValueError('speed range')
    if not .025<np.mean(ch['brake'])<.45 or not .18<np.mean(ch['throttle']>=98)<.92:
        raise ValueError('pedal coverage')
    if np.min(ch['gear'])<1 or np.max(ch['gear'])>8:raise ValueError('invalid gear')
    if year<2026 and not .035<np.mean(ch['open'])<.63:raise ValueError('incomplete DRS signal')
    dist=np.interp(s,[0,*measured,length],[0,*gates,length])
    # Q2 data never enter the map. Use the complete Q3 field for this meeting.
    dist=register(dist,lap['session_key'],length,gates)
    bins=stations(length)
    def readings(name):return np.interp(bins,dist[:-1],ch[name][:-1],period=length)
    return np.array([readings('speed').mean(1),readings('throttle').mean(1),
                 100*(readings('brake')>.5).mean(1)]),float(max(ch['speed']))


def stations(length):
    n=round(length/20)
    return (np.arange(n)[:,None]+(np.arange(20)-9.5)/20)*length/n


def paired(results):
    """Estimate a change in error, resampling whole circuits with all their
    seasons together. Keep the headline meeting-weighted within each draw.
    """
    rng=np.random.default_rng(510926)
    eligible=[r for r in results if r['era']=='reference']
    by_place=defaultdict(list)
    for r in eligible:
        by_place[r['layout']].append(r)
    names=sorted(by_place)
    sample=rng.integers(0,len(names),size=(10000,len(names)))
    count=np.array([len(by_place[k]) for k in names])
    rows=[]
    for unit,before,after in [('s','neutralDeltaS','deltaS'),
                              ('km/h','neutralSpeedMAE','speedMAE')]:
        gain=lambda r: abs(r[before])-abs(r[after])
        changes=np.array([sum(map(gain,by_place[k])) for k in names])
        means=changes[sample].sum(axis=1)/count[sample].sum(axis=1)
        lo,hi=np.percentile(means,[2.5,97.5])
        rows.append(dict(unit=unit,venues=len(names),events=len(eligible),
                    improvedVenues=int((changes>0).sum()),improvedEvents=sum(gain(r)>0 for r in eligible),
                    initial=np.mean([abs(r[before]) for r in eligible]),final=np.mean([abs(r[after]) for r in eligible]),
                    reduction=changes.sum()/count.sum(),low=lo,high=hi))
    return rows


def score(raw,laps,work,output):
    from fields import clocks, gates
    from registration import Window
    from telemetry import save_csv
    cache=raw/'q2'
    groups=defaultdict(list)
    manifest=[]
    stages=[]
    settings=json.loads((REPORT/'conditions.json').read_bytes())
    # Madrid receives the common settings across the older generation.
    common=settings['madrid-gp']
    drivers={(int(l['session']),int(l['number'])) for l in rows('laps.csv')}
    offsets=clocks()
    for name,year,index,lap in sample_set(raw):
        session=lap['session_key']
        lag=offsets[str(session)]
        row=dict(layout=name,year=year,session=session,dryOrder=index,number=lap['driver_number'],
            driver=lap['name'],lap=lap['lap_number'],tyre=lap['tyre'],
            alsoQ3=int((session,lap['driver_number']) in drivers),
            lapS=lap['lap_duration'],peakKph='',clockOffsetS=lag,status='accepted')
        manifest.append(row)
        try:
            channels,peak=validate(Window(cache,lag),lap,INDEX[name]['length'],year,gates(name,year))
        except FileNotFoundError:
            row['status']='missing channel'
            continue
        except ValueError as reason:
            row['status']=str(reason)
            continue
        row['peakKph']=peak
        groups[name,year,session].append((row['lapS'],peak,channels))
    results=[]
    for (name,year,session),records in groups.items():
        if len(records)<4:continue
        L=INDEX[name]['length']
        section=stations(L)
        T,peak=np.median([r[:2] for r in records],axis=0)
        reference=np.median([r[2] for r in records],axis=0)
        sweep=json.loads((work/'conditions'/(name+'.json')).read_bytes())
        pilot=sweep['initial']
        model=json.loads((laps/(name+'-forward-aeroFormula.json')).read_bytes())
        trace=np.array(model['data'])
        def average(channel):return np.interp(section,trace[:,0],channel,period=L).mean(1)
        speed=average(trace[:,7])
        brake=average(100.*(trace[:,9]>1))
        throttle=average(trace[:,8])
        params=dict(layout=name,year=year,session=session,era='new-rules' if year==2026 else 'reference',
            n=len(records),medianS=T,neutralS=pilot['time'],simS=model['time'],
            neutralDeltaS=pilot['time']-T,deltaS=model['time']-T,
            medianPeakKph=peak,simPeakKph=model['max'],peakDeltaKph=model['max']-peak,
            neutralSpeedMAE=np.abs(pilot['speed']-reference[0]).mean(),
            speedMAE=np.abs(speed-reference[0]).mean(),throttleMAE=np.abs(throttle-reference[1]).mean(),
            brakeGapPP=np.abs(brake-reference[2]).mean())
        results.append(params)
        # Change the air or grip/trim while keeping the pilot line fixed,
        # then compare with the line re-solved at those exact settings.
        grid={(r['g'],r['w']):r for r in sweep['trials']}
        def frozen(entry):return grid[entry['formulaGrip'],entry['formulaAero']]
        venue=frozen(settings[name])
        assert venue['rho']==settings[name]['airDensityKgM3']
        resolved=dict(time=model['time'],speed=speed,peak=model['max'])
        for method,r in [('standard',pilot),('weather',grid[1,1]),('pooled',frozen(common)),
                         ('venue',venue),('resolved',resolved)]:
            stages.append(dict(layout=name,year=year,session=session,era=params['era'],method=method,
                medianS=T,simS=r['time'],deltaS=r['time']-T,
                speedMAE=np.mean(abs(r['speed']-reference[0])),peakDeltaKph=r['peak']-peak))
    output.mkdir(exist_ok=True,parents=True)
    save_csv(output/'q2-laps.csv',manifest)
    save_csv(output/'q2-check.csv',results)
    save_csv(output/'q2-paired.csv',paired(results))
    save_csv(output/'q2-stages.csv',stages)
    print('Second segment',len(manifest),'selections',sum(r['status']=='accepted' for r in manifest),
        'accepted',sum(r['n'] for r in results),'scored',len(results),'sessions')
    compatible=[r for r in results if r['era']=='reference']
    for k in ['neutralDeltaS','deltaS','neutralSpeedMAE','speedMAE','peakDeltaKph','throttleMAE','brakeGapPP']:
        print(k,round(float(np.mean([abs(r[k]) for r in compatible])),3))


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('raw',type=Path)
    ap.add_argument('--fetch',action='store_true')
    ap.add_argument('--work',type=Path,default=WORK)
    ap.add_argument('--laps',type=Path,default=WORK/'laps')
    ap.add_argument('--output',type=Path,default=REPORT)
    args=ap.parse_args()
    if args.fetch:fetch(args.raw)
    else:score(args.raw,args.laps,args.work,args.output)
