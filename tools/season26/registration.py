"""Lap selection, longitudinal timing registration and elevation references."""
from __future__ import annotations
from datetime import datetime
import json
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.optimize import minimize_scalar
from pull import sessions, samples, ROOT, DATA
from plans import close, blur, xy, tangent

sys.path.insert(0,str(ROOT/'tools'/'pace'))
from telemetry import lap_channels, braking


class Window:
    def __init__(self,path,car_clock=0.0):
        self.path=path
        self.car_clock=car_clock

    def rows(self,lap,kind):
        source=self.path/f"{kind}-{lap['session_key']}-{lap['driver_number']}.json"
        t0=datetime.fromisoformat(lap['date_start'])
        for r in json.loads(source.read_bytes()):
            t=(datetime.fromisoformat(r['date'])-t0).total_seconds()
            if kind=='car_data':t-=self.car_clock
            if -1<t<lap['lap_duration']+1:
                yield t,r


def available(folder,name,dry=True):
    for circuit,year,key in sessions(folder):
        if name!=circuit:continue
        try:
            laps=list(samples(folder,key))
        except FileNotFoundError:
            continue
        for lap in laps:
            if dry and not lap['dry']:continue
            if all((folder/f"{q}-{key}-{lap['driver_number']}.json").exists() for q in ('location','car_data')):
                yield dict(**lap,year=year)


def project(feed,lap,path):
    length=len(path)
    ch=lap_channels(feed,lap,length)
    points=np.array([(t,r['x'],r['y'],r['z']) for t,r in feed.rows(lap,'location')
                     if 0<=t<=lap['lap_duration']],float)
    if len(points)<lap['lap_duration']*1.5 or np.max(np.diff(points[:,0]))>2.5:
        raise ValueError('Insufficient position data')
    t,x,y,h=points.T
    time=np.interp(t,ch['time'],ch['station'])
    p=(x+1j*y)/10
    p-=p.mean()
    grid=np.arange(length)
    # Fit one longitudinal phase, one rotation, one uniform scale and one
    # translation. No stretch of individual corners or timing sectors.
    def fit(shift):
        q=np.interp((time-shift)%length,np.arange(length+1),close(path))
        z=p*np.vdot(p,q-q.mean())/np.vdot(p,p)+q.mean()
        return z,abs(q-z)
    phase=minimize_scalar(lambda s:np.mean(fit(s)[1]**2),bounds=(-340,340),method='bounded').x
    pos,err=fit(phase)
    # A local search around the temporal match avoids jumping between
    # adjacent straights or between the two branches at Suzuka.
    neighbourhood=(np.rint(time-phase).astype(int)[:,None]+np.arange(-54,55))%length
    residual=np.abs(path[neighbourhood]-pos[:,None])
    best=residual.argmin(axis=1)
    nearest=neighbourhood[np.arange(len(pos)),best]
    local_error=residual.min(axis=1)
    station=time-phase
    along=station+(nearest-station+length/2)%length-length/2
    along+=((pos-path[nearest])*tangent(path)[nearest].conj()).real.clip(-.6,.6)
    # z is relative to a source-specific datum. Only the shape survives.
    z=h/10
    keep=(local_error<15)&(best>0)&(best<108)&(abs(z-np.median(z))<125)
    if keep.mean()<.8 or np.median(err)>15 or abs(phase)>120:
        raise ValueError('Unreliable registration '+str(np.round([phase,np.median(err),np.mean(keep)],2)))
    elevation=np.interp(grid,along[keep],z[keep],period=length)
    dt=np.cumsum([lap['duration_sector_1'],lap['duration_sector_2']])
    # Read sector distances from speed integration independently of XY latency.
    sectors=np.interp(dt,ch['time'],ch['station'])
    # Direction only. The broadcast position feed does not measure steering,
    # chassis slip, tyre location, hydraulic pressure or edge clearance.
    posgrid=blur(np.interp(grid,station,pos,period=length),16)
    k=np.angle(np.roll(tangent(posgrid),-1)/tangent(posgrid))
    ch['proxy']=np.interp(ch['station']-phase,grid,np.degrees(np.arctan(3.6*k)),period=length)
    return dict(phase=phase,xy=np.percentile(err,[50,95]),normal=np.percentile(local_error,[50,95]),
                z=elevation,sectors=sectors,ch=ch)


def reference(folder,name,path):
    # Freeze one reliably registered dry trace per venue for the road datum.
    # Extra drivers and years test the result without altering it.
    fixed=json.loads((DATA/'reference.json').read_bytes())[name]
    for lap in available(folder,name):
        if (lap['session_key'],lap['driver_number'],lap['lap_number'])!=(fixed['session'],fixed['number'],fixed['lap']):
            continue
        try:
            result=project(Window(folder),lap,path)
            return lap,result
        except ValueError as err:
            print('  Excluding',name,lap['name'],lap['session_key'],err)
    raise ValueError('Missing position reference for '+name)
