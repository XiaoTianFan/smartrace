"""Register map measurements to a licensed geographic centreline.

Read the grey road fill from the cited FIA technical drawings in memory.
Only estimated widths, centre corrections and registration checks survive.
The maps are diagrams, not homologation survey files. In particular their
fill sometimes includes a pit entry, kerbs or non-racing shoulders.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import cv2
import fitz
import numpy as np
import requests
from pyproj import Transformer
from scipy.interpolate import CubicSpline
from scipy.ndimage import gaussian_filter1d, median_filter, map_coordinates
from scipy.optimize import least_squares, minimize
from scipy.spatial import cKDTree

from pull import INDEX, DATA

PLANS = json.loads((DATA/'plans.json').read_text())


def cpx(x):
    x=np.asarray(x)
    return x[...,0] + 1j*x[...,1]


def xy(z):
    return np.stack((z.real,z.imag),axis=-1)


def close(p):
    return np.r_[p,p[:1]]


def arc(p):
    return np.r_[0,np.cumsum(np.abs(np.diff(p)))]


def blur(p,sigma):
    return gaussian_filter1d(p,sigma,mode='wrap')


def tangent(p):
    v=np.roll(p,-1)-np.roll(p,1)
    return v/np.maximum(1e-8,abs(v))


def geo(t):
    meta=INDEX[t]
    trace=json.loads((DATA/(meta['map']+'.geojson')).read_bytes())['features'][0]
    p=np.asarray(trace['geometry']['coordinates'])[:,:2]
    lon,lat=p.mean(axis=0)
    epsg=(32600 if lat>=0 else 32700)+int((lon+180)//6)+1
    tr=Transformer.from_crs(4326,epsg,always_xy=True)

    def project(p):
        p=np.asarray(p)
        x,y=tr.transform(p[...,0],p[...,1])
        return x+1j*y

    raw=project(p)
    raw=raw[np.abs(raw-np.roll(raw,1))>.025]
    return raw,project,epsg


def basis(raw):
    # Avoid cubic overshoot across long straight chords, especially on streets.
    points=[]
    for a,b in zip(raw,np.roll(raw,-1)):
        n=max(1,int(np.ceil(abs(a-b)/30)))
        points.extend(a+(b-a)*(np.arange(n)/n))
    path=close(np.array(points))
    s=arc(path)
    g=CubicSpline(s,path,bc_type='periodic')(np.arange(int(s[-1]))*s[-1]/int(s[-1]))
    g=blur(g,2.7)
    leg=arc(close(g))
    return np.interp(np.linspace(0,leg[-1],int(leg[-1]),endpoint=False),leg,close(g))


def ink(src,t):
    page=PLANS[t]
    doc=fitz.open(src)
    tris=[]
    for r in doc[page['page']-1].get_drawings():
        it=r['items']
        if len(it)!=2 or not r['fill'] or np.max(np.abs(np.array(r['fill'])-page['ink']))>.006:continue
        if it[0][0]!='l' or it[1][0]!='l':continue
        tris.append([list(p) for p in (it[0][1],it[0][2],it[1][2])])
    assert tris, t
    doc.close()
    return np.array(tris)*[1,-1]


def image(tris,scale,origin):
    coord=np.rint((tris-xy(origin))*scale).astype(np.int32)
    w,h=coord.max(axis=(0,1))+10
    mask=np.zeros((h,w),np.uint8)
    for tri in coord:cv2.fillConvexPoly(mask,tri,255)
    return mask


def fit(path,tris):
    # Coarse global azimuth and scale from the dominant closed contours,
    # then robust point-to-curve alignment of both boundaries simultaneously.
    origin=cpx(tris.min(axis=(0,1)))-2-2j
    z0=path.mean()
    z=path-z0
    img=image(tris,7.,origin)
    outlines,_=cv2.findContours(img,cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)
    outlines=sorted(outlines,key=lambda c:-len(c))
    selected=[c for c in outlines if len(c)>.10*len(outlines[0])]
    boundary=np.concatenate([cpx(p[:,0]) for p in selected])/7.+origin
    boundary=boundary[::max(1,len(boundary)//2500)]
    ctr=boundary.mean()
    q=boundary-ctr
    scale=np.linalg.norm(q)/np.linalg.norm(z)*np.sqrt(len(z)/len(q))
    tree=cKDTree(xy(z))

    def dist(v,step=1):
        a,x,y,f=v
        d=(q[::step]/scale-(x+1j*y))*np.exp(-1j*a)/f
        return tree.query(xy(d))[0]

    scores=[np.mean(np.log1p(dist((r,0.,0.,1.),6))) for r in np.arange(144)*np.pi/72]
    init=[np.argmin(scores)*np.pi/72,0.,0.,1.]
    for f in [92.,20.,7.]:
        init=least_squares(dist,init,loss='soft_l1',f_scale=f,max_nfev=80).x
    a,x,y,f=init
    alpha=scale*f*np.exp(1j*a)
    pivot=ctr+(x+1j*y)*scale
    return alpha,pivot,z0,np.percentile(dist(init),[25,50,90,99])


def section(path,tris,alpha,pivot,z0):
    # Sample every 1 m along and 0.1 m across the diagram. Keep only a single
    # contiguous ribbon per transect. Interrupted paint and bridges get no vote.
    local=xy((cpx(tris)-pivot)/alpha)
    scale=6.
    origin=cpx(local.min((0,1)))-2-2j
    mask=image(local,scale,origin)
    center=path-z0
    delta=np.linspace(-24,24,481)
    normal=1j*tangent(center)
    all_pts=(center[:,None]+normal[:,None]*delta-origin)*scale
    strip=cv2.remap(mask,all_pts.real.astype('f'),all_pts.imag.astype('f'),cv2.INTER_LINEAR)>100
    transitions=np.diff(strip.astype(int),axis=1)
    # First footprint containing the nearest pixel to the original trace.
    near=np.argmin(np.where(strip,np.abs(delta),np.inf),axis=1)
    lo=np.max(np.where((transitions==1)&(np.arange(480)<near[:,None]),delta[:-1],-24.),axis=1)
    hi=np.min(np.where((transitions==-1)&(np.arange(480)>=near[:,None]),delta[:-1],24.),axis=1)
    widths=hi-lo-1/scale
    offsets=.5*(lo+hi+.1)
    valid=(lo>-23.9)&(hi<23.9)&(widths>5.5)&(widths<25.)&(abs(offsets)<17)
    return widths,offsets,valid


def measure(t,cache,fetch=False):
    src=cache/(t+'.pdf')
    if fetch and not src.exists():
        r=requests.get(PLANS[t]['url'],timeout=90)
        r.raise_for_status()
        src.write_bytes(r.content)
    raw,_,_=geo(t)
    path=basis(raw)
    tris=ink(src,t)
    alpha,pivot,z0,dist=fit(path,tris)
    width,offset,valid=section(path,tris,alpha,pivot,z0)
    print(t,len(path),'alpha',round(abs(alpha),3),'error',dist.round(1),
          'valid',round(valid.mean(),3),'width',np.round(np.percentile(width[valid],[5,50,95]),1),
          'dev',np.round(np.percentile(offset[valid],[5,50,95]),1),flush=True)
    np.savez_compressed(cache/(t+'.npz'),width=width,offset=offset,valid=valid,alpha=alpha,pivot=pivot,z0=z0,
                        sha256=hashlib.sha256(src.read_bytes()).hexdigest())


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('circuits',nargs='*')
    parser.add_argument('--fetch',action='store_true')
    args=parser.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    for t in args.circuits or INDEX:
        measure(t,args.cache,args.fetch)


if __name__=='__main__':
    main()
