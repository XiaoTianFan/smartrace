"""Project original signwriting onto painted skins with Blender's BVH.
The solid, stripe, and pinstripe materials remain adjustable in the viewer."""
from mathutils.bvhtree import BVHTree
def decals():
    use('Coachwork')
    vv,ff,_=parts[('Coachwork',L)]
    if not F:
        more,faces,_=parts['Exterior',L]
        ff=ff+[tuple(len(vv)+idx for idx in face) for face in faces]
        vv=vv+more
    tree=BVHTree.FromPolygons(vv,ff)
    def paint(m,side,draw,extra=.002):
        v,f,sh=parts.setdefault(('Coachwork',m),([],[],[]));a=len(v);b=len(f)
        draw()
        # Refine only new triangles before draping the flat stencil.
        points=v[a:];faces=[[i-a for i in face] for face in f[b:]]
        del v[a:];del f[b:];del sh[b:]
        crop=[]
        def split(p,q,r,lev):
            if lev>7 or max((p-q).length,(p-r).length,(r-q).length)<.026:
                crop.append((p,q,r));return
            if (p-q).length>=max((p-r).length,(r-q).length):p,q,r=r,p,q
            elif (p-r).length>=(q-r).length:p,q,r=q,r,p
            mid=(q+r)*.5
            split(p,q,mid,lev+1);split(p,mid,r,lev+1)
        for face in faces:
            for i in range(1,len(face)-1):split(V(points[face[0]]),V(points[face[i]]),V(points[face[i+1]]),0)
        indices={};pos=[];faces=[]
        for tri in crop:
            face=[]
            for p in tri:
                key=tuple(round(x,6) for x in p)
                if key not in indices:
                    origin=V((p.x,p.y,1.8)) if not side else V((side*1.5,p.x*side,p.y))
                    direct=V((0,0,-1)) if not side else V((-side,0,0))
                    hit=tree.ray_cast(origin,direct)[0]
                    if hit is None or (side and abs(hit.x)<.16):indices[key]=None
                    else:
                        indices[key]=len(pos);pos.append(hit-direct*extra)
                face.append(indices[key])
            if None not in face and len(set(face))==3 and max((pos[face[i]]-pos[face[(i+1)%3]]).length for i in range(3))<.15:faces.append(face)
        mesh(pos,faces,m,True)
    def letters(m,x,y,h,s,rot=0,width=1):
        return lambda:label(s,(x,y,0),h,m,(0,0,rot),width)
    def stripe(m,path,side=0):
        return lambda:ribbon([(x*(-1 if side==-1 else 1),y,0,w) for x,y,w in path],.03,m)
    for s in both:
        if F:
            # Project both stripes onto the curved body. Freestanding flat
            # ribbons disappeared below the paint at several viewing angles.
            paint(Y,0,stripe(Y,[(s*.175,.545,.008),(s*.168,1.075,.024),
                  (s*.112,1.574,.041),(s*.057,2.01,.032),(s*.019,2.262,.009)]),.003)
            paint(P,0,stripe(P,[(s*.137,.893,.003),(s*.113,1.234,.007),
                  (s*.069,1.623,.006),(s*.03,1.997,.003)]),.003)
            paint(P,s,letters(P,-.279*s,.455,.149,'SMARTPLAY',.028*s,.81),.004)
            paint(Y,s,stripe(Y,[(-1.219,.409,.035),(-.89,.386,.115),(-.629,.356,.127),(-.408,.328,.06),(.019,.358,.017),(.217,.409,.006)],s))
            paint(P,s,stripe(P,[(-1.246,.513,.009),(-.847,.521,.014),(-.402,.572,.017),(-.079,.593,.009),(.256,.557,.004)],s),.004)
            for k in range(3):
                paint(Y,s,stripe(Y,[(-.703-k*.091,.438,.05),(-.837-k*.091,.536,.047),(-.928-k*.091,.592,.016)],s))
            paint(P,s,letters(P,-.737*s,.771,.149,number))
            label('SR',(s*.532,-1.993,.756),.141,P,(pi/2,0,s*pi/2))
        else:
            paint(Y,s,stripe(Y,[(-1.06,.72,.024),(-.815,.568,.166),(-.617,.329,.146),(-.287,.235,.087),(.352,.234,.04),(.796,.3,.01)],s))
            paint(P,s,stripe(P,[(-.94,.747,.014),(-.67,.531,.042),(-.545,.369,.023),(-.223,.278,.017),(.459,.272,.004)],s))
            paint('Ceramic',s,letters('Ceramic',-.098*s,.523,.151,'SMARTPLAY',0,1),.005)
            paint(P,s,letters(P,.0,.394,.071,'CIRCUIT   LAB',0,1.1),.004)
            for j in range(3):
                paint(Y,s,stripe(Y,[(.36+j*.094,.337,.038),(.61+j*.078,.689,.089),(.78+j*.069,.755,.026)],s))
            paint(P,s,letters(P,-1.17*s,.736,.103,number))
            for j in range(2):
                m=Y if j==0 else P;x=s*(.191+j*.074)
                paint(m,0,stripe(m,[(x*.4,A+.719,.031/(j+1)),(x*.59,A+.35,.09/(j+1)),(x*.91,A+.01,.078/(j+1)),(x,.82,.027/(j+1))]))
    paint(P,0,letters(P,0,1.402 if F else 1.236,.152 if F else .177,number,pi),.006)
    if not F:paint(P,0,letters(P,0,1.655,.099,'S M A R T P L A Y',pi))
decals()
