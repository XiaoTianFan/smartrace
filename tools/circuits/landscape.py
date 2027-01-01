"""Backdrop, embankments and an obstacle-aware vegetation survey for instancing."""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from mesh import ROOT,rgb,up
from os import environ
from road import smooth

def landscape(c):
    a=c.a;id=c.id;r=c.rng
    registered=not c.name.startswith(('indy-','yas-marina'))
    if c.region and environ.get('DRAFT'):
        registered=all((ROOT/'qa'/'relief'/(c.name+ext)).exists() for ext in ('.npz','-annual.npy'))
    padding=426 if registered else 856
    lo=c.xy.min(0)-padding;hi=c.xy.max(0)+padding
    # Adaptive resolution. The pace of falloff varies for the airfields,
    # the Ardennes, the Laurentians and the Alpine valley.
    step=23. if a.hills>30 else 31.
    y,x=np.mgrid[lo[1]:hi[1]:step,lo[0]:hi[0]:step]
    xy=np.stack([x,y],2)
    ds,j=c.tree.query(xy)
    off=((xy-c.xy[j])*c.normal[j,:2]).sum(axis=-1)
    edge=np.where(off>=0,c.away[1]['end'][j],-c.away[-1]['end'][j])
    behind=np.maximum(0,ds-edge)
    z0=c.path[j,2]+np.clip(off,-14,14)*c.normal[j,2]
    w=gaussian_filter(z0,3.42)
    ridge=(.65+.14*np.sin(x*.013+y*.007)+.12*np.cos(y*.019-x*.003)+.095*np.sin(x*.035+y*.017)+.032*np.cos(x*.055-y*.048))
    fade=smooth((behind-42)/346)
    z=w-1.25+fade*a.hills*ridge*.84
    if registered:
        from relief import terrain
        z,distant,cover=terrain(c,x,y,w-1.25,behind)
    near=cKDTree(c.xy[::3])
    dist,k=near.query(xy,k=15)
    # Hold every grid corner under the lowest nearby piece of road, including
    # the outside of a cambered turn. This bounds both triangle diagonals.
    low=c.path[::3,2][k].min(-1)-.83
    z=np.minimum(z,(np.minimum(low,z0-1.3))*(1-smooth((behind-31)/62))+(z+3)*smooth((behind-31)/62))
    z=gaussian_filter(z,.49)
    z=np.where(behind<37,np.minimum(z,np.minimum(low,z0-1.4)),z)
    if hasattr(c.region,'bed'):c.region.bed(c,x,y,z,behind)
    vertices=np.stack([x,y,z],2)
    if registered:distant(vertices)
    tile=np.stack([vertices[:-1,:-1],vertices[:-1,1:],vertices[1:,1:],vertices[1:,:-1]],axis=2).reshape(-1,4,3)
    shade=rgb({'cool':'76cc89','meadow':'99d778','parched':'f3ddac','desert':'e9e1ce'}[a.turf])
    if c.urban:shade=rgb('bbb9b8')
    tint=shade*(.92+.077*np.sin(x*.032)+.046*np.cos(y*.053))[:,:,None]
    if registered:
        m=smooth((behind-25)/94)[:,:,None]
        tint=tint*(1-m)+np.clip(cover*np.array([2.5,2.12,2.46]),.08,1)*m
    color=np.stack([tint[:-1,:-1],tint[:-1,1:],tint[1:,1:],tint[1:,:-1]],axis=2).reshape(-1,4,3)
    c.builder.add('Ground',tile,color,tile[:,:,:2]/21.)
    # Scatter behind the barrier on both sides. Test the closest road section
    # again after scatter, otherwise a tree can grow in an adjacent hairpin.
    count=int(c.L*a.density*1.23)
    ids=r.integers(0,c.n,count)
    sides=r.choice([-1,1],count)
    wall=np.where(sides>0,c.away[1]['end'][ids],-c.away[-1]['end'][ids])
    radius=wall+4.8+np.clip(r.exponential(37,count),0,210)
    forest=c.xy[ids]+c.normal[ids,:2]*(radius*sides)[:,None]+r.normal(size=(count,2))*2
    hidden=r.random(count)<.23
    forest[hidden]=r.uniform(c.xy.min(0)-315,c.xy.max(0)+315,(np.sum(hidden),2))
    ds,j=c.tree.query(forest)
    side=np.sign(((forest-c.xy[j])*c.normal[j,:2]).sum(1))
    width=np.where(side>0,c.away[1]['end'][j],-c.away[-1]['end'][j])
    h=r.uniform(7,19,count)+a.density*4
    if a.tree in ('pine_tree_01','fir_tree_01'):h+=3.
    if a.turf=='desert':h*=.62
    ok=(ds-width>np.maximum(6,h*.56))
    if a.rails=='marina' and (not c.region or c.urban):
        ok&=(ds>85)
    # Preserve spectator sightlines, garage roofs, lake and tower setbacks.
    if c.obstacles:
        points=np.array([p[:2] for p,_ in c.obstacles])
        radius=np.array([s for _,s in c.obstacles])
        distances,index=cKDTree(points).query(forest,k=min(6,len(points)))
        if distances.ndim==1:ok&=(distances>radius[index]+5)
        else:ok&=(distances>radius[index]+5).all(axis=1)
    ok&=(abs(c.start[j])>max(a.pit[2],-a.pit[1])+77)|(ds>88)
    if id=='cota':ok&=(ds>52)|((c.s[j]>1800)&(c.s[j]<3760))
    if id=='silverstone':ok&=ds>61
    if id=='mont-tremblant':ok&=~((abs(c.start[j])<370)&(side==1)&(ds<135))
    if c.name.startswith('indy-'):ok&=ds>59
    h=h[ok];f=forest[ok];q=(f-lo)/step
    k,l=q.astype(int).T
    u,v=(q-np.floor(q)).T
    base=(z[l,k]*(1-u)+z[l,k+1]*u)*(1-v)+(z[l+1,k]*(1-u)+z[l+1,k+1]*u)*v
    # Contact follows the actual exported triangulation. Sink the footer by
    # the maximum diagonal interpolation error in saddle-shaped cells.
    base=np.minimum(base,np.minimum(z[l,k]*(1-v)+z[l+1,k]*v,z[l,k+1]*(1-v)+z[l+1,k+1]*v)+1.65)
    w=h*r.uniform(.83,1.31,len(h))
    if a.tree=='tree_small_02':w*=.72
    data=np.column_stack([f,base-.8,h,w]).round(2).ravel()
    if hasattr(c.region,'grove'):
        data=np.asarray(c.region.grove(c,data)).round(2).ravel()
        assert len(data)%5==0 and np.isfinite(data).all()
    if len(data):c.meta['grove']=data.tolist()
    c.meta['canopyCount']=len(data)//5
    print('Planted',len(data)//5,'tree groups')
