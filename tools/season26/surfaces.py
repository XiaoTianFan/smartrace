"""Check signed cross sections for both directions and export stock line readings.

Recompute the local tyre-plane slope from the physical road. The display
uses the equivalent expression in src/model/crossfall.ts. Run after
'pace:calendar -- compare' or pass --geometry to skip all lap inputs.
"""
from __future__ import annotations

import argparse
import numpy as np

from fields import INDEX, PUBLIC, REPORT, WORK, load, save_csv

CARS=('aeroFormula','touringRWD','momentumFWD')


def samples(layout, direction):
    road=load(WORK/'roads'/f'{layout}-{direction}-road.json')
    a=np.asarray(road['road'])
    if a.shape[1]==10: # Planar roads omit the optional quadratic term.
        a=np.column_stack((a,np.zeros(len(a))))
    assert a.shape==(road['length'],11) and np.isfinite(a).all(),layout
    assert np.allclose(a[:,0],np.arange(len(a)))
    # Keep the normalized table for every lap in this direction.
    road['road']=a
    return road


def slope(a,offset):
    return np.degrees(np.arctan(np.tan(a[:,6])-offset*a[:,10]))


def elevation(a,offset):
    return a[:,3]-np.tan(a[:,6])*offset+.5*a[:,10]*offset**2


def verify(layout):
    f=samples(layout,'forward')
    r=samples(layout,'reverse')
    a=f['road']
    b=r['road'][-np.arange(len(a))]
    # The road itself must be unchanged under reversal. Sign flips
    # apply to the first derivative, never to the quadratic coefficient.
    for j,k in [(3,3),(4,5),(5,4),(10,10)]:
        assert np.max(abs(a[:,j]-b[:,k]))<1e-5,(layout,j)
    for u in [a[:,4],0,-a[:,5]]:
        assert np.max(abs(elevation(a,u)-elevation(b,-u)))<1e-5,layout
        assert np.max(abs(slope(a,u)+slope(b,-u)))<1e-4,layout
    assert max(np.max(abs(slope(a,s))) for s in (a[:,4],-a[:,5]))<=19.1,layout
    assert np.max(abs(np.roll(a[:,3],1)-a[:,3]))<.155,layout
    if layout=='zandvoort-gp':
        assert 9<slope(a,0)[850]<11 and 17<slope(a,-a[:,5])[850]<=19.1
        assert np.all(a[3100:3250,10]==0)
    else:
        assert np.all(a[:,10]==0),layout
    if layout=='monaco-gp':
        # The terrain model at the tunnel is the roof.
        assert np.ptp(a[1570:1860,3])<4 and np.max(abs(slope(a,0)[1570:1860]))<2
    if layout=='imola-gp':
        assert np.ptp(a[4155:4168,3])<2
    if layout=='interlagos-gp':
        assert 6<slope(a,0)[3698]<9
    return f,r


def collect(layout,road,car,record):
    direction=road['direction']
    a=road['road']
    lap=load(WORK/'laps'/f'{layout}-{direction}-{car}.json')
    assert abs(lap['time']-record['optimizedTimeS'])<1.e-6
    assert record['trackFingerprint']==road['fingerprint']
    data=np.asarray(lap['data'])
    assert len(a)==len(data)
    assert np.max(abs(a[:,0]-data[:,0]))<1.e-5
    assert np.max(abs(a[:,4:6]-data[:,16:18]))<1.e-5
    left,right,offset=a[:,4],-a[:,5],data[:,4]
    on_line=slope(a,offset)
    turns=[(c['id'],round(c['apexM'])%len(a)) for c in road['corners']]
    turns.append(('peak',int(np.argmax(abs(on_line)))))
    angle_left,angle_right=slope(a,left),slope(a,right)
    edge_difference=elevation(a,right)-elevation(a,left)
    def fixed(v,digits=3):
        return float(round(v,digits)) or 0
    for turn,i in turns:
        url=f'https://smartrace.xiaotianfanx.com/?track={layout}&car={car}&dir={direction}&at={i}&panel=surface'
        yield dict(layout=layout,direction=direction,car=car,turn=turn,stationM=i,
          widthM=fixed(left[i]-right[i]),rightMinusLeftM=fixed(edge_difference[i]),
          bankLeftDeg=fixed(angle_left[i]),bankRightDeg=fixed(angle_right[i]),
          offsetLeftM=fixed(offset[i]),bankLineDeg=fixed(on_line[i]),speedKph=fixed(data[i,7],2),url=url)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--geometry',action='store_true')
    args=parser.parse_args()
    count=stations=0
    rows=[]
    if not args.geometry:
        catalog={r['id']:r for r in load(PUBLIC/'optimized-setups.json')['records']}
    for key in INDEX:
        forward,reverse=verify(key)
        count+=1
        stations+=forward['length']
        if args.geometry:continue
        for road in [forward,reverse]:
            for car in CARS:
                id='/'.join([key,car,road['direction']])
                rows.extend(collect(key,road,car,catalog[id]))
    print('Inspected',stations,'sections in both directions on',count,'roads')
    if rows:
        assert len(rows)==(344+20)*6
        save_csv(REPORT/'cross-sections.csv',rows)
        print('Saved',len(rows),'road cross sections at apexes and peak bank')
