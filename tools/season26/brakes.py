"""Verify optional single-turn fits against the complete Formula envelope.

The telemetry exercise cannot change a default lap. Report unsuccessful
searches too. Only the current, approved patches enter the per-track bundle.
"""
from pathlib import Path
import argparse
import json
import numpy as np
from fields import REFERENCE, WORK, REPORT, load, road_for, dump, save_csv
from footprint import audit


def main(partial):
    out=WORK/'braking-trials'
    ok={}
    report=[]
    summary=[]
    for key,clip in REFERENCE.items():
        if clip['year']>=2026:continue
        name=key.removesuffix('-gp')+'-'+str(clip['year'])
        path=out/(name+'.json')
        if partial and not path.exists():continue
        data=load(path)
        assert (key,clip['year'],clip['driver'],name)==tuple(data[x] for x in ['layout','year','driver','clip'])
        road=road_for(key)
        length=road['length']
        car=load(WORK/'vehicles.json')['aeroFormula']
        matches={r['turn']:r for r in data['selected']}
        assert len(matches)==len(data['selected'])
        valid=[]
        for screen in data['screened']:
            turn=screen['turn']
            before=screen['before']
            trial=matches.pop(turn,None)
            assert before['minimum']-screen['observed']>=15
            row=dict(layout=key,clip=name,turn=turn,evaluations=screen['trials'],guideMinKph=screen['observed'],
                      priorMinKph=before['minimum'],priorSpeedMAE=before['speed'],priorThrottleMAE=before['throttle'],
                      priorBrakeDisagreement=before['brake'],retained=0,minKph=None,speedMAE=None,throttleMAE=None,
                      brakeDisagreement=None,deltaS=None,lapS=None,denseS=None,clearanceM=None,boxM=None,reason='no joint improvement')
            summary.append(row)
            if not trial:continue
            assert screen['approved'] and trial['before']==before
            xy=np.fromfile(out/(name+'-'+turn+'.f64'),dtype='<f8').reshape(length,2)
            assert np.isfinite(xy).all()
            path=dict(s=np.arange(length),x=xy[:,0],y=xy[:,1])
            check=audit(road,path,car['id'],car['widthM'])
            report.append(dict(layout=key,clip=name,turn=turn,**check))
            if check['boxOffRoad'] or check['axleOffRoad']:
                row['reason']='body leaves road'
                continue
            after=trial['after']
            observed=trial['observed']
            assert after['speed']<before['speed'] and not after['missed']
            assert after['throttle']<=before['throttle']+.01 and after['brake']<=before['brake']+.01
            assert abs(after['minimum']-observed)<abs(before['minimum']-observed)
            assert trial['clearanceM']>=.25 and trial['delay']<=1.2
            row.update(retained=1,minKph=after['minimum'],speedMAE=after['speed'],throttleMAE=after['throttle'],
                        brakeDisagreement=after['brake'],deltaS=trial['delay'],lapS=trial['seconds'],denseS=trial['denseS'],
                        clearanceM=trial['clearanceM'],boxM=check['rectangleM'],reason='verified')
            valid.append(dict(turn=turn,fit=trial['fit'],change=trial['change'],
                before=round(before['minimum'],1),after=round(after['minimum'],1),observed=round(observed,1),
                seconds=round(trial['seconds'],3),delay=round(trial['delay'],3)))
        assert not matches
        ok[name]=dict(base=data['base'],signature=data['signature'],zones=valid)
    if not partial:
        assert len(ok)==19 and report and summary
        dump(out/'verified.json',ok)
        save_csv(REPORT/'braking-trials.csv',summary)
        save_csv(REPORT/'braking-bodies.csv',report)
    print(len(ok),'guides,',len(summary),'shallow braking events,',len(report),'audited,',sum(i['retained'] for i in summary),'verified')
    if partial:
        for row in summary:
            print(row['layout'],row['turn'],round(row['guideMinKph']),round(row['priorMinKph']),row['minKph'],row['boxM'])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--partial',action='store_true')
    main(parser.parse_args().partial)
