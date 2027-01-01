"""Build forward one-metre study guides and the compact SmartRace road sources.

Measurements are deliberately kept separate. Geographic traced coordinates
establish map position. FIA diagrams cross-check the local shape, numbered
turns, gates and timing marks. Published width/bank anchors override the
symbolic (often perfectly constant) thickness of the diagram. Use broadcast XY/Z for smoothed
relative elevation where terrain observations are unavailable. Such positions
are never lateral racing-line targets.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline,PchipInterpolator
from scipy.ndimage import median_filter
from scipy.optimize import least_squares
from scipy.spatial import cKDTree

from plans import INDEX, DATA, PLANS, geo, basis, blur, close, arc, tangent
from pull import ROOT
from registration import reference
from fair import fair
from texts import name as place_name

REV=json.loads((DATA/'calendar.json').read_bytes())['revision']
OUT=ROOT/'src'/'data'/'tracks-season26.json'
MEASUREMENTS=DATA/'registration.json'


def read(file):
    return json.loads(file.read_bytes())


def dump(file,content,pretty=False):
    options=dict(indent=2) if pretty else dict(separators=(',',':'))
    file.write_text(json.dumps(content,ensure_ascii=False,allow_nan=False,**options)+'\n')


def unit(index,n):
    return math.floor(float(index%n)/n*1e9+.5)/1e9


def periodic(keys,stations,length):
    if not keys:return np.zeros_like(stations,dtype=float)
    s,v=np.array(keys).T
    s=s%length
    s,i=np.unique(s,return_index=True)
    v=v[i]
    return PchipInterpolator(np.r_[s-length,s,s+length],np.tile(v,3))(stations%length)


def measure(t,source):
    """Reduce the plan cross-checks to sparse signed normal corrections.

    A 2D similarity accounts for the fitted drawing's arbitrary offset, scale
    and heading. Reject intersections and double ribbons. Corrections are
    bounded and estimated every 10 m. No PDF vectors go into the web asset.
    """
    p=basis(geo(t)[0])
    with np.load(source/(t+'.npz')) as page:
        w,offset,ok=(page[k].copy() for k in ['width','offset','valid'])
        checksum=str(page['sha256'])
    median=float(np.median(w[ok]))
    if t!='singapore-gp':
        ok&=abs(w-median)<1.8
    centre=p.mean()
    z=(p-centre)/1000
    normal=1j*tangent(p)
    design=np.array([normal.real,normal.imag,(z*normal.conj()).real,(1j*z*normal.conj()).real]).T
    result=least_squares(lambda v: (design@v-offset)[ok],np.zeros(4),loss='soft_l1',f_scale=1.35)
    delta=offset-design@result.x
    keep=ok&(abs(delta)<8.5)
    assert keep.mean()>.78,(t,keep.mean())
    clean=np.interp(np.arange(len(p)),np.flatnonzero(keep),delta[keep],period=len(p))
    smooth=blur(median_filter(clean,7,mode='wrap'),4.)
    # Newer broad maps can be stylised. Retain most of the geographic
    # centre on disagreement and use the diagram as a local stabiliser.
    changes=np.clip(.58*smooth,-3.8,3.8)
    count=int(round(len(p)/10))
    dr=np.interp(np.arange(count)*len(p)/count,np.arange(len(p)),changes,period=len(p))
    return dict(measuredSections=int(keep.sum()),planSha256=checksum,
                medianSymbolWidthM=round(median,2),validFraction=round(float(keep.mean()),3),
                residualP90M=round(float(np.percentile(abs(delta[ok]),90)),2),
                correctionsDm=np.rint(dr*10).astype(int).tolist())


def layout(track,overlay):
    t=track['id']
    length=track['lengthM']
    raw,project,epsg=geo(t)
    p=basis(raw)
    q=np.array(overlay['correctionsDm'],float)/10
    delta=CubicSpline(np.linspace(0,len(p),len(q)+1),close(q),bc_type='periodic')(np.arange(len(p)))
    p+=delta*1j*tangent(p)
    # Area alone cannot establish the direction of a figure of eight.
    indices=cKDTree(np.c_[p.real,p.imag]).query(np.array([project(track['anchors']).real,project(track['anchors']).imag]).T)[1]
    if np.median(np.diff(indices))<0:p=p[::-1]
    # Light smoothing on kerb radii and broader smoothing on the straights.
    k=np.abs(np.angle(np.roll(tangent(blur(p,5)),-1)/tangent(blur(p,5))))
    weight=blur(np.clip((k-.002)/.012,0,1),7)
    p=blur(p,6.)*(1-weight)+blur(p,1.45)*weight
    sf=project(track['finish'])
    start=int(np.argmin(np.abs(p-sf)))
    p=np.roll(p,-start)
    s=arc(close(p))
    ds=(tangent(p)[0].conj()*(sf-p[0])).real
    scale=length/s[-1]
    sample=CubicSpline(s,close(p),bc_type='periodic')
    org=sample(ds).item()
    path=(sample(np.arange(length)/scale+ds)-org)*scale
    # Large realignments can double back in the old normal frame at
    # a removed chicane. Fit east/north corrections in the old distance
    # coordinate, then recover the arc length and the map transform.
    if 'routeOffsetsXY' in track:
        last=-1
        for block in track['routeOffsetsXY']:
            knots,east,north=np.asarray(block,dtype=float).T
            assert last<knots[0]<knots[-1]<length and np.all(knots==np.round(knots))
            assert not np.any([east[[0,-1]],north[[0,-1]]])
            idx=np.arange(int(knots[0]),int(knots[-1])+1)
            path[idx]+=CubicSpline(knots,east+1j*north,bc_type='clamped')(idx)
            last=knots[-1]
        ss=arc(close(path))
        assert np.min(np.diff(ss))>.35 and np.max(np.diff(ss))<1.75
        factor=length/ss[-1]
        path=CubicSpline(ss,close(path),bc_type='periodic')(np.arange(length)/factor)*factor
        scale*=factor
    if 'medianOffsets' in track:
        path+=1j*tangent(path)*periodic(track['medianOffsets'],np.arange(length),length)
        ss=arc(close(path))
        assert abs(ss[-1]-length)<8
        path=CubicSpline(ss,close(path),bc_type='periodic')(np.arange(length)*ss[-1]/length)
    if track['width']:
        fixed=fair(path,periodic(track['width'],np.arange(length),length))
        if fixed is not path:
            ss=arc(close(fixed))
            # Limit the length *change* from easing near-cusps. The input
            # may already include a signed median correction in surveyed
            # metres, with a separate 8 m bound above.
            assert abs(ss[-1]-arc(close(path))[-1])<.75
            path=CubicSpline(ss,close(fixed),bc_type='periodic')(np.arange(length)*ss[-1]/length)

    def locate(a):
        q=(project(a)-org)*scale
        dx=abs(path-q)
        return int(dx.argmin()),float(dx.min())

    crs=dict(horizontalCrs=f'EPSG:{epsg}',localToProjected=[1/scale,0,0,1/scale,org.real,org.imag],
             registration='estimated',sourceIds=[t+'-trace',t+'-plan'])
    return path,locate,crs,arc(close(raw))[-1],scale


def angle(path):
    h=tangent(path)
    return blur(np.angle(np.roll(h,-1)/h),1.3)


def turns(spec,path,locate):
    n=len(path)
    items=[]
    assert len(spec['corners'])==len(spec['anchors'])
    for i,((side,label),where) in enumerate(zip(spec['corners'],spec['anchors'])):
        d,err=locate(where)
        assert err<32,(spec['id'],i+1,err)
        items.append((d,1 if side=='L' else -1,f'T{i+1}',place_name(spec['id'],i+1,'en',label)))
    for tag,hand,lon,lat in spec.get('extraTurns',[]):
        station,_=locate([lon,lat])
        items.append((station,1 if hand=='L' else -1,tag.lower().replace('t','T'),tag))
    items.sort()
    curve=angle(blur(path,5.3))
    out=[]
    for j,(m,hand,name,label) in enumerate(items):
        before=(m-items[j-1][0])%n
        after=(items[(j+1)%len(items)][0]-m)%n
        # Anchor to a nearby, same-handed geometric bend. Keep the
        # diagram's chosen centre for long constant-radius corners.
        idx=np.arange(-min(44,int(before*.43)),min(44,int(after*.43))+1)
        cur=hand*curve[(idx+m)%n]
        mass=np.maximum(0,cur-.3*max(.0002,cur.max()))*np.exp(-.5*(idx/23)**2)
        if mass.sum()>.001:
            m2=m+round(float(idx@mass/mass.sum()))
        else:m2=m
        pk=float(max(.0001,cur.max()))
        if cur.max()<.0002:
            print('  Check hand',spec['id'],name,m,round(cur.max(),5))
        before,after=before+(m2-m),after-(m2-m)
        span=[]
        for sign,dist in [(-1,before),(1,after)]:
            limit=min(340,int(dist*.445))
            xx=np.arange(1,limit+1)
            values=curve[(m2+sign*xx)%n]*hand
            usable=(values>max(.00048,pk*.105))
            end=0
            for i,g in enumerate(usable):
                if i-end>15 or values[i]<-max(.001,pk*.14):break
                if g:end=i+1
            span.append(min(limit,max(16,end+19)))
        radius=1/pk
        kind='hairpin' if radius<25 else 'slow' if radius<55 else 'medium' if radius<130 else 'fast' if radius<400 else 'kink'
        out.append(dict(id=name,label=label,startU=unit(m2-span[0],n),apexU=unit(m2,n),endU=unit(m2+span[1],n),
                        handedness='left' if hand==1 else 'right',kind=kind,sourceIds=[spec['id']+'-plan']))
    # Keep successive study controls disjoint in very tightly spaced chicanes.
    for i,c in enumerate(out):
        nxt=out[(i+1)%len(out)]
        apex,then=c['apexU'],nxt['apexU']
        if (c['endU']-apex)%1+(then-nxt['startU'])%1>(then-apex)%1-.2/n:
            mid=apex+(then-apex)%1/2
            c['endU']=unit(mid*n-.25,n)
            nxt['startU']=unit(mid*n+.25,n)
    return out


def elevation(t,raw,corners):
    # Relative z only. A few reference high/low points have public heights.
    # Typical position intervals are 8–25 m. Suppress isolated spikes and
    # the influence of kerbs, banking and divergent lateral position.
    h=blur(median_filter(raw,11,mode='wrap'),19)
    h-=h[0]
    if t=='suzuka-gp':
        # The location feed sags briefly above the underpass, losing the
        # two-level structure. Interpolate the continuous upper deck, then
        # use the operator profile's approximate 6–7 m level separation.
        s=np.arange(len(h))
        bridge=4932
        flat=(h[bridge-68]+h[bridge+68])/2
        deck=max(flat,h[2559]+6.6)
        h+=(deck-h)*np.clip((100-abs(s-bridge))/68,0,1)
        h=blur(h,8)
        h-=h[0]
    if t=='madrid-gp':
        h*=26/np.ptp(h)
    if t=='hungaroring-gp':
        h*=35/np.ptp(h)
    return h


def measured_surface(spec,stations,width,z):
    """Normal sections of registered, bare-earth LiDAR in model metres.

    Height is relative to the finish. Bank is the slope at the road datum,
    not the angle at the outside edge. A positive second derivative gives
    greater bank towards the outside on both left and right bends.
    """
    n=len(stations)
    bank=periodic(spec['bank'],stations,n)
    rate=np.zeros(n)
    terrain=spec.get('terrain')
    if not terrain:
        return z,bank,rate
    height=terrain.get('heightM')
    change=terrain.get('heightAdjustmentM')
    assert bool(height)!=bool(change),spec['id']
    for series in (spec['bank'],height or change,terrain.get('crossfallRate1pm',[])):
        assert all(0<=s<n and np.isfinite(x) for s,x in series)
        assert all(a[0]<b[0] for a,b in zip(series,series[1:]))
    profile=periodic(height or change,stations,n)
    smoothing=terrain.get('heightSmoothingM',0)
    if smoothing:profile=blur(profile,smoothing)
    z=profile if height else z+profile
    z-=z[0]
    if 'bankSmoothingM' in terrain:
        bank=blur(bank,terrain['bankSmoothingM'])
    if 'crossfallRate1pm' in terrain:
        # Two distinct banked turns. Outside these windows the sections
        # are planar, including the measured 6° section at Turn 12.
        assert spec['id']=='zandvoort-gp'
        rate=blur(periodic(terrain['crossfallRate1pm'],stations,n),2)
        limit=np.radians(np.where((stations>735)&(stations<1000),19.,18.))
        room=np.tan(limit)-np.abs(np.tan(np.radians(bank)))
        rate=np.clip(rate,0,2*np.maximum(0,room)/width)
    assert np.max(abs(np.diff(close(z))))<.155
    return z,bank,rate


def sources(spec,lap):
    t=spec['id']
    short=INDEX[t]['map']
    src=[]
    def cite(key,title,url,keys,notes):
        src.append(dict(id=t+'-'+key,title=title,url=url,accessed='2026-12-31',supports=keys,notes=notes))
    cite('trace','Tomislav Bacinger · F1 circuits · '+short,
         'https://github.com/bacinger/f1-circuits/blob/'+REV+'/circuits/'+short+'.geojson',
         ['layout'],'MIT. Projected, registered, smoothed and scaled to the published lap length.')
    cite('plan','FIA · '+spec['shortName']+' · circuit diagram',PLANS[t]['url'],['layout','corners','direction'],
         'Local shape checks, handedness and timing stations. Diagram strokes are symbolic.')
    for i,s in enumerate(spec['sources']):
        if s['url']==PLANS[t]['url']:
            src[1]['notes']+=' '+s['notes']
            continue
        lower=s['notes'].lower()
        keys=[role for role in ['length','direction','corners','width','elevation','banking'] if role in lower]
        prefix='terrain' if s.get('terrain') else 'ref'
        cite(prefix+str(i+1),s['title'],s['url'],keys or ['layout'],s['notes'])
    cite('height',f"OpenF1 · {lap['year']} qualifying · {lap['name']}",
         f"https://api.openf1.org/v1/location?session_key={lap['session_key']}&driver_number={lap['driver_number']}",
         ['elevation'],f"Lap {lap['lap_number']}. Smoothed relative profile after longitudinal registration. Position data have limited resolution.")
    return src


def make(spec,overlay,folder):
    t=spec['id']
    n=spec['lengthM']
    path,locate,crs,raw_length,scale=layout(spec,overlay)
    corners=turns(spec,path,locate)
    lap,obs=reference(folder,t,path)
    src=sources(spec,lap)
    z=elevation(t,obs['z'],corners)
    s=np.arange(n)
    width=periodic(spec['width'],s,n) if spec['width'] else s*0.+spec['widthM']
    z,bank,cf=measured_surface(spec,s,width,z)
    # Positive shifts place both painted edges further to the driver's
    # left at the same surveyed chainage. Retain the timing datum and its
    # tangent through short irregularities at islands and apron openings.
    paint=periodic(spec.get('paintOffsets'),s,n)
    left=width/2+paint
    right=width/2-paint
    assert min(left.min(),right.min())>2.2,t
    curvature=angle(blur(path,4))
    delta=np.maximum(left*curvature,-right*curvature)
    print(t,n,'scale',round(scale,5),'phase',round(obs['phase'],1),'p50/95',obs['xy'].round(1),
          'Δs',np.rint(obs['sectors']-spec['sectors']).astype(int),'z',np.round([np.ptp(z),max(abs(np.diff(z)))*100],1),
          'edge',round(delta.max(),2),int(delta.argmax()))
    assert .94<scale<1.06 and width.min()>6.0 and np.ptp(z)>.25,t
    result={k:spec[k] for k in ('name','shortName','country','description','id','lengthM','gridBeforeFinishM')}
    result.update(schemaVersion=1,canonicalDirection='counterclockwise' if spec['direction']=='ccw' else 'clockwise',
                  georeference=crs,corners=corners,sources=src,quality=dict(geometry='traced',width='estimated',elevation='estimated',banking='estimated'),
                  modelNotes=[*spec['notes'],
                        f'Geographic trace {raw_length:.1f} m. Local map corrections and a uniform scale of {scale:.7f} register the modeled road to the lap distance.',
                        'Corner intervals, surface widths, camber and relative heights are reconstructed estimates. Reverse laps are hypothetical.'])
    # Sampling count shared with the production delta encoder.
    count=math.ceil(n/4)
    idx=np.arange(count)*n/count
    p=CubicSpline(np.arange(n+1),close(path),bc_type='periodic')(idx)
    h,w,b,r,offset=[np.interp(idx,s,v,period=n) for v in (z,width,bank,cf,paint)]
    # JSON normalizes a signed zero. Emit +0 for level surfaces so
    # the exact column codec can round-trip a road through JavaScript.
    result['centerline']=[dict(u=unit(i,count),x=round(a.real,5),y=round(a.imag,5),elevationM=round(d,4),
                               widthLeftM=round(f/2+shift,4),widthRightM=round(f/2-shift,4),bankDeg=round(e,4) or 0.0,
                               **({'crossfallRate1pm':round(g,7)} if round(g,7) else {}))
                          for i,(a,d,f,e,g,shift) in enumerate(zip(p,h,w,b,r,offset))]
    k=int(np.ceil(n/8))
    result['elevationProfile']=dict(format='smartrace-elevation',schemaVersion=1,trackId=t,canonicalLengthM=n,
            samples=[dict(u=unit(i,k),elevationM=round(y,4)) for i,y in enumerate(np.interp(np.arange(k)*n/k,s,z,period=n))],
            metadata=dict(datum=dict(type='local',name='Timing line at 0 m'),quality='estimated',resolutionM=20,
                          registration=dict(method='georeferenced-centerline',verified=True,notes='Position registered along this exact configuration with a timing prior and local branch search. Heights are smoothed.')),
            sources=[src[-1]])
    if 'terrain' in spec:
        settings=spec['terrain']
        profile=result['elevationProfile']
        profile['metadata']['resolutionM']=settings['resolutionM']
        profile['metadata']['registration']['notes']=settings['registration']
        profile['sources']=[s for s in src if '-terrain' in s['id']]
        assert profile['sources'] and all('elevation' in s['supports'] for s in profile['sources'])
        if 'heightAdjustmentM' in settings or settings.get('partialHeight'):
            profile['sources'].append(src[-1])
    a,b=spec['sectors']
    assert 0<a<b<n,t
    result['timingSectors']=[dict(id=f'S{i+1}',label=f'Sector {i+1}',startU=unit(x,n),endU=unit(y,n),quality='estimated',
                note='Timing gates registered to the modeled forward lap. See circuit sources for the reference edition.')
                    for i,(x,y) in enumerate([(0,a),(a,b),(b,n)])]
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--measure',action='store_true')
    parser.add_argument('--draft',action='store_true')
    parser.add_argument('--pilot',action='store_true',help='omit atmosphere and Formula calibration for the initial pilot')
    parser.add_argument('--only',nargs='+')
    args=parser.parse_args()
    folder=args.folder
    if args.measure:
        overlay={t:measure(t,folder/'source') for t in INDEX}
        dump(MEASUREMENTS,overlay)
    overlay=read(MEASUREMENTS)
    conditions=None if args.pilot or args.draft else read(ROOT/'docs/pace/season26/conditions.json')
    out=[]
    for t in args.only or INDEX:
        fn=DATA/(t+'.json')
        if not fn.exists() and args.draft:continue
        spec=read(fn)
        assert spec['id']==t and spec['lengthM']==INDEX[t]['length'],t
        try:
            body=make(spec,overlay[t],folder/'raw')
            if conditions is not None:body['conditions']=conditions[t]
            out.append(body)
        except Exception as e:
            if not args.draft:raise
            print('FAILED',t,repr(e))
    if args.only:dump(folder/'db'/'subset.json',out)
    else:dump(OUT,out)


if __name__=='__main__':
    main()
