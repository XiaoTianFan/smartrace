"""Calibrate from one session's speed profile on an already frozen line.

The speed distribution spans many kinds of bend and avoids treating a timing
offset as a grip difference. Local profile error still carries some weight.
Neither lap duration, target corner times nor GPS coordinates enter selection.
"""
from __future__ import annotations
import argparse
import json
import csv
from pathlib import Path
import numpy as np
from collections import defaultdict
from pull import ROOT,INDEX

REPORT=ROOT/'docs/pace/season26'


def read(file):return json.loads(file.read_bytes())


def write_csv(file,rows):
    with open(file,'w',newline='') as f:
        out=csv.DictWriter(f,rows[0],lineterminator='\n')
        out.writeheader()
        for row in rows:out.writerow({k:round(float(v),4) if isinstance(v,(float,np.floating)) else v for k,v in row.items()})


def metrics(speed,truth,power=1.5):
    assert len(speed)==len(truth) and np.all(truth>0)
    # A fixed speed error has greater consequences in a slow bend.
    # Relative error has sensitivity 1/v. Time to traverse a short, fixed
    # section has sensitivity 1/v². Take their geometric mean. Normalize
    # within a session so the loss and regularization stay in km/h.
    w=(220./truth)**power
    w/=np.mean(w)
    e=np.sort(speed)-np.sort(truth)
    local=np.mean(abs(speed-truth))
    tail=abs(np.mean(e[-max(3,len(e)//30):]))
    transport=np.mean(abs(e))
    weightedLocal=np.mean(w*abs(speed-truth))
    weightedTransport=np.mean(np.sort(w)[::-1]*abs(e))
    return dict(profileMAE=local,distributionMAE=transport,upperTailError=tail,
                loss=.26*weightedLocal+.56*weightedTransport+.18*tail)

def trial_key(t):return (t['g'],t['w'])


def select_setup(costs):
    # The coordinate-wise median gives every circuit one vote.
    winners=[min(c,key=c.get) for c in costs.values()]
    anchor=np.median(winners,axis=0)
    def penalty(pair):
        g,w=pair
        return .65*((g-anchor[0])/.06)**2+.45*((w-1.)/.09)**2
    pairs=list(next(iter(costs.values())))
    common=min(pairs,key=lambda pair:np.mean([c[pair] for c in costs.values()])+penalty(pair))
    picks={key:min(pairs,key=lambda pair:c[pair]+penalty(pair)) for key,c in costs.items()}
    return picks,anchor,common


def sensitivity(targets,sources,fit_year,records,out,selected):
    """Change only the speed weighting. All cars run the same pilot path.
    Summaries use plain errors regardless of the weights used for fitting.
    """
    tests=[]
    setups=[]
    for p in [0,.5,1,1.5,2]:
        costs={}
        for key,year in fit_year.items():
            truth=np.asarray(targets[key][year]['speed'])
            costs[key]={trial_key(t):metrics(np.asarray(t['speed']),truth,p)['loss']
                        for t in sources[key]['trials']}
        picks,_,common=select_setup(costs)
        if p==1.5:assert picks==selected
        for key,pair in picks.items():
            setups.append(dict(layout=key,power=p,grip=pair[0],aero=pair[1],
                               commonGrip=common[0],commonAero=common[1]))
        for role in ('training','comparison'):
            errors=[]
            for key,pair in picks.items():
                winner,=[t for t in sources[key]['trials'] if trial_key(t)==pair]
                speed=np.array(winner['speed'])
                for year,y in targets[key].items():
                    if year=='2026' or (year==fit_year[key])!=(role=='training'):continue
                    truth=np.asarray(y['speed'])
                    slow=max(5,len(truth)//7)
                    vals=metrics(speed,truth)
                    errors.append([abs(winner['time']-np.median(records[key,year])),
                        vals['profileMAE'],vals['distributionMAE'],vals['upperTailError'],
                        abs(np.mean(np.sort(speed)[:slow]-np.sort(truth)[:slow]))])
            tests.append(dict(power=p,role=role,meetings=len(errors),
                **dict(zip(('absTimeS','speedMAE','sortedMAE','topErrorKph','bottomErrorKph'),
                            np.mean(errors,axis=0)))))
    write_csv(out/'speed-weights.csv',tests)
    write_csv(out/'speed-choices.csv',setups)


def fit(work,out,partial=False):
    out.mkdir(exist_ok=True,parents=True)
    targets=read(REPORT/'annual-speeds.json')
    weather=read(REPORT/'air.json')
    sources={}
    all_trials=[]
    fit_year={}
    costs=defaultdict(dict)
    for key in INDEX:
        file=work/(key+'.json')
        if not file.exists() and partial:continue
        row=sources[key]=read(file)
        if key=='madrid-gp':continue
        year=fit_year[key]='2024' if '2024' in targets[key] else '2025'
        obs=targets[key][year]
        y=np.asarray(obs['speed'])
        for t in row['trials']:
            assert t['rho']==weather[key]
            record=metrics(np.asarray(t['speed']),y)
            all_trials.append(dict(layout=key,year=year,n=obs['n'],grip=t['g'],aero=t['w'],
                rho=t['rho'],simS=t['time'],peakKph=t['peak'],**record))
            costs[key][trial_key(t)]=record['loss']
        assert len(costs[key])==81
    assert partial or len(fit_year)==19
    chosen_pairs,anchor,common=select_setup(costs)
    environment={}
    report=[]
    tests=[]
    records=defaultdict(list)
    with open(REPORT/'laps.csv') as f:
        for r in csv.DictReader(f):
            records[r['layout'],r['year']].append(float(r['lapS']))
    print('Median grip and trim',anchor,'Pooled pair',common)
    for key,row in sources.items():
        if key=='madrid-gp':
            chosen=common
        else:
            chosen=chosen_pairs[key]
        year=fit_year.get(key,'')
        table={trial_key(t):t for t in row['trials']}
        opt=table[chosen]
        environment[key]=dict(airDensityKgM3=weather[key],formulaGrip=chosen[0],formulaAero=chosen[1])
        report.append(dict(layout=key,fitYear=year,n=targets[key][year]['n'] if year else 0,
            **environment[key],initialS=row['initial']['time'],initialPeakKph=row['initial']['peak'],
            selectedS=opt['time'],selectedPeakKph=opt['peak']))
        print(key,chosen,*(round(v,2) for v in
          [row['initial']['time'],opt['time'],np.median(records[key,year or '2026']),opt['peak']]))
        for season,obs in targets[key].items():
            role=('new-rules' if season=='2026' else 'training' if season==year else 'comparison')
            truth=np.asarray(obs['speed'])
            time=np.median(records[key,season])
            for label,t in [('standard',row['initial']),('weather',table[(1,1)]),('pooled',table[common]),('venue',opt)]:
                tests.append(dict(layout=key,year=season,n=obs['n'],role=role,method=label,simS=t['time'],fieldS=time,
                    deltaS=t['time']-time,deltaPct=100*(t['time']/time-1),**metrics(np.asarray(t['speed']),truth)))
    for role in ('training','comparison'):
        for label in ('standard','weather','pooled','venue'):
            subset=[r for r in tests if r['method']==label and r['role']==role]
            if not subset:continue
            print(role,label,len(subset),*[round(np.mean([abs(r[m]) for r in subset]),3) for m in
                ('deltaS','deltaPct','profileMAE','distributionMAE','upperTailError')])
    if not partial:sensitivity(targets,sources,fit_year,records,out,chosen_pairs)
    write_csv(out/'setup-grid.csv',all_trials)
    write_csv(out/'setup-selection.csv',report)
    write_csv(out/'setup-transfer.csv',tests)
    (out/'conditions.json').write_text(json.dumps(environment,indent=2)+'\n')


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--work',type=Path,default=ROOT/'qa/pace/conditions')
    ap.add_argument('--out',type=Path,default=REPORT)
    ap.add_argument('--partial',action='store_true')
    args=ap.parse_args()
    fit(args.work,args.out,args.partial)
