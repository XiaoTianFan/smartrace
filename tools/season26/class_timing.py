"""Pair same-lap observations with those in classes.py.

All gates use distance from the timing line in the direction of racing.
Uncertain timing origins are retained for reading, never for scoring.
"""
import csv
import json
from decimal import Decimal

import numpy as np

from pull import DATA, INDEX


def attach(records, fields, laps=None, report=None):
    results=[]
    measurements=json.loads((DATA/'series-timing.json').read_bytes())
    for row in measurements:
        layout,vehicle=row['layout'],row['vehicle']
        key=layout+'/'+vehicle
        primary=records[key]
        length=INDEX[layout]['length']
        extra=row['pairedWith']=='additional'
        if extra:
            assert row['classificationUrl'].startswith('https://')
            assert row['lengthM']==length and 'other' not in primary
            times=[r[1] for r in row['laps']]
            entry=dict(year=str(row['year']),group=row['group'],n=len(times),
                lapS=np.percentile(times,[0,25,50,75,100]).round(3).tolist(),
                event=row['event'],url=row['classificationUrl'])
            assert entry['year']!=primary['year']
            primary['other']=entry
        else:
            assert row['pairedWith']=='primary'
            assert [r[:2] for r in row['laps']]==fields[key]['laps'],key
            entry=primary
        assert 'analysis' not in entry and row['page'] and row['note']
        assert row['url'].startswith('https://')
        entry['analysis']=row['url']
        if row.get('speedSource'):
            assert row['speedSource'].startswith('https://')
            entry['speedSource']=row['speedSource']
        if row['gateSource']:
            assert row['gateSource'].startswith('https://')
            entry['plan']=row['gateSource']
        if row['stationsM']:
            assert row['gateSource'] and 0<row['stationsM'][0]<row['stationsM'][1]<length
        seen=set()
        speeds=[]
        for number,total,s1,s2,s3,speed in row['laps']:
            assert number not in seen and min(s1,s2,s3)>0
            seen.add(number)
            assert sum(Decimal(str(x)) for x in (s1,s2,s3))==Decimal(str(total)),(key,number)
            if speed is not None:
                assert 120<speed<325
                speeds.append(speed)
        assert len(seen)==entry['n']>=3
        assert speeds
        durations=np.array([r[2:5] for r in row['laps']])
        medians=np.median(durations,axis=0)
        speed=[len(speeds),round(float(np.median(speeds)),2),max(speeds)]
        aligned=row['finishM'] is not None
        projection=row.get('diagramTrapM')
        assert not (row['trapM'] and projection)
        trap=row['trapM'] or projection
        if aligned:
            # Never substitute Formula stations for another series' markers.
            finish=row['finishM']
            i1,i2=row['stationsM']
            assert 0<=finish<length
            gates=dict(finish=finish,int1=(finish+i1)%length,int2=(finish+i2)%length)
            entry['splits']=medians.round(4).tolist()
            if trap:
                assert 0<trap<length
                gates['trap']=(finish+trap)%length
            entry['timing']=dict(gates=gates,speeds=dict(trap=speed) if trap else {},
                estimated=projection is not None)
        else:
            assert not trap
            entry['unlocated']=medians.round(4).tolist()
        if not trap:entry['speedSample']=speed
        if laps is None:continue
        sim=json.loads((laps/(layout+'-forward-'+vehicle+'.json')).read_bytes())
        data=np.array(sim['data'])
        x=np.r_[data[:,0],length]
        assert x[0]==0 and np.min(np.diff(x))>0
        result=dict(layout=layout,vehicle=vehicle,year=entry['year'],session=entry['group'],
            field=row['pairedWith'],entries=entry['n'],timeS=sim['time'],medianS=entry['lapS'][2],
            fastestS=entry['lapS'][0],finishM=row['finishM'])
        if aligned:
            positions=[gates[name] for name in ('finish','int1','int2')]
            # Pace-results stores the same station samples as the baked replay.
            t=np.interp(positions,x,np.r_[data[:,6],sim['time']])
            segments=(np.roll(t,-1)-t)%sim['time']
            assert abs(sum(segments)-sim['time'])<1e-5
        else:
            positions=segments=[None]*3
        best=int(np.argmin([lap[1] for lap in row['laps']]))
        for index in range(3):
            a='s'+str(index+1)
            result[a+'StartM']=positions[index]
            result[a+'MedianS']=medians[index]
            result[a+'FastestLapS']=durations[best,index]
            result[a+'ModelS']=segments[index]
            result[a+'DeltaS']=segments[index]-medians[index] if aligned else None
        result.update(speedN=speed[0],speedMedianKph=speed[1],speedOnBestLapKph=row['laps'][best][5],
            speedBasis='diagram' if projection else 'published' if trap else 'unlocated',
            trapM=gates['trap'] if trap else None)
        if trap:
            at=np.interp((gates['trap']+np.arange(-40,41))%length,x,np.r_[data[:,7],data[0,7]])
        result.update(speedModelKph=at[40] if trap else None,
            speedDeltaKph=at[40]-speed[1] if trap else None,
            speedMin40mKph=min(at) if trap else None,speedMax40mKph=max(at) if trap else None)
        results.append(result)
    print('Class split fields',len(measurements),'laps',sum(len(r['laps']) for r in measurements),
          'aligned',sum(len(r['laps']) for r in measurements if r['finishM'] is not None))
    if report is not None:
        with open(report/'class-splits.csv','w',newline='') as f:
            writer=csv.DictWriter(f,results[0],lineterminator='\n')
            writer.writeheader()
            for r in results:
                writer.writerow({k:round(v,4) if isinstance(v,(float,np.floating)) else v for k,v in r.items()})
