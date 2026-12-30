"""A separate image-based check on the straight between Yas T5 and T6.

From the apparent inclinations of BOTH edge markings we can estimate the
camera's position as a fraction of the full road half-width. Only useful
on an approximately flat, straight strip with limited camera roll. Lens
distortion, yaw, paint, width, camera offset and timing remain uncertain.
Never feed this diagnostic to the time optimizer or the driver fits.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import json

import cv2
import numpy as np

from film import REPORT
from compare import grid, load_lap, records
from telemetry import save_csv

# Estimate of horizon and bottom crop in a 480-pixel-wide camera view.
# Exclude most of the front wheels, arm and antenna.
CAMERAS = {"yas21":(38,110),"yas22":(50,106),"yas23":(40,86),
           "yas24":(10,66),"yas25":(40,86),"yas26":(35,90)}
YAS = "yas-marina-gp-forward-"

def inner_line(frame,horizon,sign):
    f=frame[:,:240][:,::-1] if sign<0 else frame[:,240:]
    b,g,r=(x.astype('f') for x in cv2.split(f))
    gray=.25*b+.45*g+.3*r
    cyan=(b-r>16)&(g-r>8)&(b>95)
    energy=gray-np.roll(gray,-2,axis=0)
    flat=(np.maximum.reduce([b,g,r])-np.minimum.reduce([b,g,r]))<37
    brush=(np.roll(cyan,1,axis=0)|np.roll(cyan,2,axis=0)|np.roll(cyan,3,axis=0))
    hit=((energy>14)&(gray>100)&(flat|brush)&np.roll(flat,-3,axis=0))|(cyan&np.roll(flat,-3,axis=0)&(energy>2))
    hit[0:horizon-6]=False;hit[-4:]=False
    H,_=hit.shape
    hit&=np.arange(H)[:,None]==np.max(np.where(hit,np.arange(H)[:,None],-1),axis=0)
    y,x=np.where(hit)
    region=(x>=36)&(x<188)&(y>horizon+.065*x-5)&(y<horizon+1.8*x+5)
    x=x[region];y=y[region]
    weights=(.65+.5*brush[y,x]+np.minimum(energy[y,x],60)/100)
    # one hypothesis per allowed rise and intersect
    c=np.arange(-12,14,1.0)+horizon
    slopes=((y[:,None]-c[None,:])/x[:,None]/.005).round().astype(int)
    agg=np.zeros((len(c),400))
    valid=(slopes>=14)&(slopes<360)
    i,j=np.where(valid)
    np.add.at(agg,(j,slopes[i,j]),weights[i])
    ext=cv2.GaussianBlur(agg,(9,1),1.5)
    row,col=np.unravel_index(ext.argmax(),ext.shape)
    a,b=col*.005,c[row]
    for it in range(3):
        keep=abs(a*x+b-y)<(2.35 if it<1 else 1.75)
        if keep.sum()<14:return [np.nan]*4
        B=np.c_[x[keep],np.ones(keep.sum())]
        w=weights[keep]
        a,b=np.linalg.lstsq(B*w[:,None],y[keep]*w,rcond=None)[0]
    return [a,b+1,len(np.unique(x[keep])),np.ptp(x[keep])]
def pair(frame,horizon):
    a,c,n,w=inner_line(frame,horizon,-1)
    b,d,p,z=inner_line(frame,horizon,1)
    if not np.isfinite(a+b) or min(a,b)<.04:return [np.nan]*9
    return [(a-b)/(a+b),a,b,(c-d)/(a+b),(c*b+d*a)/(a+b),1/a+1/b,min(n,p),min(w,z),n+p]

def frames(folder, key, observations):
    video = cv2.VideoCapture(str(folder/(key+".mp4")), cv2.CAP_FFMPEG,
                             [cv2.CAP_PROP_N_THREADS,2])
    try:
        if not video.isOpened():
            raise FileNotFoundError(folder/(key+".mp4"))
        height=round(video.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps=video.get(cv2.CAP_PROP_FPS)
        at=0
        for q in observations:
            k=int(round(float(q["videoS"])*fps))
            if at==0:
                video.set(cv2.CAP_PROP_POS_FRAMES, k)
                at=k
            while at<k:
                if not video.grab():
                    raise ValueError((key,k))
                at+=1
            ok,f=video.read()
            at+=1
            if not ok:
                raise ValueError((key,k))
            yield cv2.resize(f[28*height//720:415*height//720],(480,145),interpolation=cv2.INTER_AREA)
    finally:
        video.release()


def extract(folder, report, provider=frames):
    cv2.setNumThreads(1)
    out=[]
    labels=records(report/"onboards.csv")
    for key,(h,crop) in CAMERAS.items():
        obs=[r for r in labels if r["clip"]==key and 1540<=float(r["stationM"])<=2080]
        measures=[pair(f[:crop],h) for f in provider(folder,key,obs)]
        # Sum of reciprocal slopes should be nearly constant for one camera
        # over a fixed width. A guardrail picked up instead of paint breaks it.
        median=np.nanmedian(np.array(measures)[:,5])
        for q,m in zip(obs,measures,strict=True):
            v,a,b,x,y,scale,n,w,_=m
            ok=bool(abs(scale/median-1)<.10 and abs(x)<24 and abs(y-h)<10 and n>=48 and w>=68)
            # Change in the inferred fraction for +/- 0.75 deg of camera roll.
            roll=np.deg2rad(.75)
            da=np.tan(np.arctan(a)+np.array([-roll,roll]))
            db=np.tan(np.arctan(b)-np.array([-roll,roll]))
            spread=max(abs((da-db)/(da+db)-v))
            out.append(dict(clip=key,videoS=q["videoS"],stationM=q["stationM"],use=int(ok),
                            leftSlope=a,rightSlope=b,relativeWidth=scale/median,
                            columns=n,spanPx=w,focusX=x,focusY=y,
                            cameraFraction=v if ok else None,
                            rollSensitivity=spread if ok else None))
    save_csv(report/"sightlines.csv",out)


def measure(report,work,previous):
    observations=records(report/"sightlines.csv")
    rows=[]
    marks = {}
    name=YAS+"aeroFormula.json"
    for key in CAMERAS:
        used=[r for r in observations if r["clip"]==key and int(r["use"])]
        obs=np.asarray([float(r["cameraFraction"]) for r in used])
        pos=np.asarray([float(r["stationM"]) for r in used])
        marks["20"+key[-2:]] = [[round(float(s),1),float(v)] for s,v in zip(pos,obs,strict=True)]
        for mode,file,roads in [("previous",previous/name,previous),
                                ("default",work/"laps"/name,work/"roads")]:
            data=load_lap(file)
            road=json.loads((roads/(YAS+"road.json")).read_bytes())
            L=road["length"]
            r=np.array(road["road"])
            x=grid(data,"offset",pos,L)
            left,right=[np.interp(pos,r[:,0],r[:,i],period=L) for i in [4,5]]
            fraction=(2*x+right-left)/(left+right)
            diff=abs(obs-fraction)
            # Compare movement as well as absolute placement. Demeaning removes
            # a constant bias, e.g. a camera not centered on the driver's axis.
            demeaned=(fraction-fraction.mean())-(obs-obs.mean())
            rows.append(dict(clip=key,mode=mode,usable=len(diff),total=sum(r["clip"]==key for r in observations),
                             meanCamera=obs.mean(),meanCar=fraction.mean(),mae=diff.mean(),
                             centeredMae=abs(demeaned).mean(),spanCamera=np.ptp(obs),spanCar=np.ptp(fraction)))
            print(key,mode,len(obs),round(diff.mean(),3),round(abs(demeaned).mean(),3))
    save_csv(report/"straight-checks.csv",rows)
    if report.resolve() == REPORT.resolve():
        (REPORT.parents[1]/"src/data/camera-lanes.json").write_text(
            json.dumps(marks,separators=(",",":"))+"\n"
        )


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--films",type=Path)
    p.add_argument("--previous",type=Path)
    p.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    p.add_argument("--report",type=Path,default=REPORT)
    a=p.parse_args()
    if a.films:
        extract(a.films,a.report)
    if a.previous:
        measure(a.report,a.workspace,a.previous)
