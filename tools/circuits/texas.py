"""COTA T19. Register the temporary stand separately from the corner tangent.
The star field uses the station/lateral plane, in metres. A single constrained
triangulation partitions the asphalt into paint colours with no z offsets.
"""
from math import sin,cos,pi
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from mesh import rgb

STAND=np.array([187.4,247.3,5.2])
OUT=np.array([.781,.625,0.])
ALONG=np.array([-.625,.781,0.])

def stars(c,start,end,mask):
    points={}
    faces=[];palette=[]
    def submit(coords,color):
        face=[]
        for xy in coords:
            k=points.setdefault(tuple(round(v,5) for v in xy),len(points))
            if k not in face:face.append(k)
        if len(face)>=3:
            faces.append(face)
            palette.append(rgb(color))
    target=0.
    stops=np.array([0,2.9,6.8,10.6,11.8,15.6,17,20.5])
    colors=['c52332','eeeae4','193069','eeeae4','213369','f1efeb','c72532','73787b']
    def cuts(i):
        scale=min(1,(end[i]-start[i])/stops[-1])
        return [*list(start[i]+stops*scale),end[i]]
    for i in np.flatnonzero(mask):
        a=c.s[i]-4800;b=c.s[i+1]-4800
        u=cuts(i);v=cuts(i+1)
        target+=(b-a)*(u[-1]-u[0]+v[-1]-v[0])*.5
        for j,col in enumerate(colors):
            submit([(a,u[j]),(b,v[j]),(b,v[j+1]),(a,u[j+1])],col)
    last=len(faces)
    # Original stylised stars informed by overhead imagery. Nested faces
    # let the outline cross an arbitrary number of stripe boundaries.
    for s,d,r,angle in [(4897,17.7,10.0,.34),(4951,30.,18.,.59),(4986,21.,6.,.15)]:
        for size,col in [(1.,'fbf7ea'),(.88,'b72029'),(.80,'ee7931')]:
            poly=[]
            for j in range(10):
                radius=r*size*(.415 if j%2 else 1)
                a=angle+j*pi/5
                poly.append((s-4800+cos(a)*radius,d+sin(a)*radius))
            submit(poly,col)
    xy,_,tris,_,_,src=delaunay_2d_cdt([Vector(p) for p in points],[],faces,1,1e-5)
    clipped=[(f,palette[max(ids)]) for f,ids in zip(tris,src) if ids and min(ids)<last]
    indices,tints=zip(*clipped)
    triangles=np.asarray(xy,dtype=float)[np.array(indices)]
    u,v=(triangles[:,1:]-triangles[:,:1]).transpose(1,0,2)
    area=np.sum(np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0]))*.5
    if abs(area-target)>.01:raise ValueError(f'Texas paint coverage {area} != {target}')
    s=triangles[:,:,0]+4800;d=triangles[:,:,1,None]
    j=np.searchsorted(c.s,s)
    blend=((s-c.s[j-1])/(c.s[j]-c.s[j-1]))[:,:,None]
    def at(i):return c.path[i]+d*c.normal[i]
    xyz=at(j-1)*(1-blend)+at(j)*blend
    xyz=xyz[:,[0,1,2,2]]
    c.builder.add('Paint',xyz,tints,xyz[:,:,:2]/5.,(0.,.5))

def hospitality(c):
    """Seasonal marquees seen across 19 and in the paddock beyond the apex.
    All dimensions are visual estimates. Continuous bays share their rafters."""
    from structures import Station,WHITE,METAL,DARK
    from paddock import spectators
    for k,(cx,cy,level,across,length,depth,deck,bays) in enumerate([
            (81.,248.,2.7,(-.40,.91652),72,17,4.3,8),
            (128.,172.,3.35,(-.80,-.60),34,17,4.6,4)]):
        q=Station(c,5080,-1,'TrackClub'+str(k))
        q.x=np.array([*across,0.]);q.y=np.array([-q.x[1],q.x[0],0])
        origin=np.array([cx,cy,level])
        q.base=origin
        if not q.clear(0,0,depth,length,4):raise ValueError('Club footprint')
        x=-depth/2;size=length/bays
        for j in range(bays):
            q.base=origin+q.y*((j+.5)*size-length/2)
            q.reserve(0,0,depth*.66)
            b=q.box
            b(0,0,-2.3,depth,size,5.34,'55585c')
            b(0,0,deck,depth,size,.42,WHITE)
            for z in [.44,deck+.23]:
                b(1.8,0,z+1.69,depth-3.7,size,3.38,'5a6e75','Glass')
                for y in [-.5*size,.5*size]:
                    b(x,y,z+1.86,.18,.18,3.96,WHITE,'Steel')
                    b(x+3.57,y,z+1.93,.19,.18,4.11,METAL)
                if z>1:
                    spectators(q,x+.65,z,size,j)
                    b(x,0,z+.94,.09,size,.063,WHITE,'Steel')
                    b(x,0,z+.34,.09,size,.68,'6a7789','Glass')
            h=deck+4.25
            for a in (-1,1):
                q.panel([(0,-size/2,h+2.75),(0,size/2,h+2.75),
                    (a*(depth*.5+.5),size/2,h),(a*(depth*.5+.5),-size/2,h)],WHITE,'Roof')
                q.rod((0,-size/2,h+2.64),(a*depth/2,-size/2,h-.05),.087,METAL)
                b(a*depth/2,0,h-.22,.24,size,.55,WHITE)
                if j==0 or j==bays-1:
                    y=(1 if j else -1)*size/2
                    q.panel([(0,y,h+2.75),(a*(depth*.5+.5),y,h),(0,y,h),(0,y,h+2.75)],'d5d9d8')
        if k:
            q.base=origin
            # Service compound fence, timing screen and mast.
            b(x,24,4.2,1.3,9.2,5.4,'333a46')
            b(x-.72,24,4.36,.14,8.5,4.5,'536577','Glass')
            for y in (21.8,26.2):b(x,y,-.4,.28,.32,5.0,METAL)
            b(4,29,5.1,.23,.23,21.0,WHITE)
            for y in (-1,0,1):b(4,y*.46+29,15.67,.51,.41,.46,METAL)
