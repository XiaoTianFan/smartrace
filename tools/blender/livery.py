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
    def paint(m,side,draw,extra=.002,min_height=0):
        v,f,sh=parts.setdefault(('Coachwork',m),([],[],[]));a=len(v);b=len(f)
        draw()
        # Refine only new triangles before draping the flat stencil.
        points=v[a:];faces=[[i-a for i in face] for face in f[b:]]
        del v[a:];del f[b:];del sh[b:]
        crop=[]
        def split(p,q,r,lev):
            if lev>9 or max((p-q).length,(p-r).length,(r-q).length)<(.026 if H else .019):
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
                    if hit is None or hit.z<min_height or (side and hit.x*side<(.064 if F else .16)):indices[key]=None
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
            # Paired accent rails travel along the upper nose shoulder.
            paint(Y,0,stripe(Y,[(s*.16,.951,.003),(s*.159,1.119,.012),
                  (s*.126,1.768,.024),(s*.101,2.32,.027),
                  (s*.088,2.764,.046),(s*.039,2.976,.008)]),.004)
            paint(P,0,stripe(P,[(s*.15,1.075,.003),(s*.116,1.293,.006),
                  (s*.098,1.74,.005),(s*.082,2.297,.003)]),.002)
            # Keep the three flashes ahead of both possible end letters
            # even where the pod curves away under the cooling outlet.
            paint(P,s,letters(P,-.146*s,.463,.196,'SMARTPLAY',.056*s,.79),.004)
            paint(Y,s,stripe(Y,[(-1.152,.261,.004),(-.91,.267,.031),
              (-.625,.269,.066),(-.226,.311,.051),(.165,.363,.021),(.455,.403,.003)],s),.004)
            paint(P,s,stripe(P,[(-.936,.294,.003),(-.595,.316,.007),(-.442,.326,.006),
                               (-.178,.354,.003)],s),.0033)
            # Keep the engine cover graphics independent of the sidepod.
            paint(Y,s,stripe(Y,[(-1.63,.555,.011),(-1.354,.722,.083),
                    (-.962,.875,.096),(-.687,.92,.05),(-.244,1.028,.006)],s),.004)
            paint(P,s,letters(P,-.467*s,.905,.145,'A R C',.02*s,.92),.004)
            paint(P,s,letters(P,-1.278*s,.555,.191,number),.003)
            paint(P,s,letters(P,1.286*s,.539,.074,'S P',0,.98),.003)
            # The race panel follows the rear wing as it turns inboard.
            def fence(p):return V((s*(wingFence(p.z)+.015),p.y,p.z))
            label('SR',(0,-2.239,.662),.16,P,(pi/2,0,s*pi/2),project=fence)
            for j in range(3):
                y=-2.37+j*.054
                grid([[V((s*(wingFence(z)+.012),y+d+.46*(z-.46),z))
                     for d in [-.014,.014]] for z in [.47,.499,.525,.55]],Y,reverse=s<0)
            label('ARC',(s*.986,2.446,.329),.107,P,(pi/2,0,s*pi/2))
            for k in range(3):
                paint(Y,s,stripe(Y,[(.217+k*.044,.456,.019),(.251+k*.044,.506,.021),
                                     (.276+k*.044,.565,.005)],s),.003)

        elif not H:
            # A two-tone shoulder band sweeps upwards from the front axle
            # to the rear haunch. The door carries a separate race panel.
            paint(Y,s,stripe(Y,[(-1.752,.761,.011),(-1.456,.827,.061),
                  (-1.093,.828,.076),(-.549,.774,.089),(-.035,.769,.037),
                  (.334,.794,.007)],s),.005)
            paint(P,s,stripe(P,[(-1.622,.746,.007),(-1.385,.777,.016),
                  (-1.123,.771,.017),(-.844,.746,.012),(-.533,.726,.004)],s),.006)
            paint(Y,s,stripe(Y,[(-.936,.58,.009),(-.715,.463,.104),(-.492,.401,.128),
                  (-.216,.369,.116),(.107,.338,.089),(.357,.294,.046),(.521,.271,.004)],s),.006)
            paint(P,s,stripe(P,[(-.609,.555,.003),(-.43,.496,.027),
                  (-.208,.459,.018),(.124,.403,.005)],s),.005)
            for j in range(3):
                paint(Y,s,stripe(Y,[(-.778-.068*j,.579,.02),(-.719-.067*j,.637,.034),
                                     (-.655-.064*j,.699,.019)],s),.005)
            paint(P,s,letters(P,-.362*s,.609,.148,'SMARTPLAY',.057*s,.914),.005)
            paint(P,s,letters(P,-.252*s,.537,.068,'C I R C U I T   L A B',.068*s,1.04),.004)
            paint(P,s,letters(P,.766*s,.312,.075,'SR',.015*s,.93),.006)
            # Keep number and column internally registered when mirroring.
            def panel(m,lo,hi):
                return lambda:grid([[(s*(.058+i*.273/16),mix(lo,hi,k/12),0) for i in range(17)]
                                    for k in range(13)],m,reverse=s<0)
            paint(P,s,panel(P,.413,.724),.0022)
            paint(B,s,panel(B,.65,.711),.0041)
            paint(Y,s,panel(Y,.418,.469),.0041)
            paint(B,s,letters(B,.192*s,.561,.294,number,0,1.005),.0045)
            paint(P,s,letters(P,.192*s,.68,.052,'S M A R T',0,1),.0066)
            paint(B,s,letters(B,.194*s,.442,.052,'PRO',0,.99),.0066)
            for j in range(2):
                m=Y if j==0 else P
                path=[(.296,2.09,.013),(.408,1.943,.045),(.448,1.584,.124),
                      (.474,1.139,.142),(.525,.729,.082),(.605,.494,.012)]
                paint(m,0,stripe(m,[(s*(x-w*.79*j),y,w*(.184 if j else 1)) for x,y,w in path]),.004)
            paint(P,0,letters(P,s*.481,1.287,.092,'A R C',pi/2*s,1.01),.008)
            # A roof stencil that misses the transparent windscreen must
            # not project through it onto the underlying cockpit surfaces.
            paint(Y,0,stripe(Y,[(s*.546,-.386,.011),(s*.524,-.52,.052),
                  (s*.438,-.819,.094),(s*.387,-.936,.021)]),.005,min_height=1.11)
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
    paint(P,0,letters(P,0,1.68 if F else 1.236,.257 if F else .177,number,pi),.006)
    if F:
        paint(P,0,letters(P,0,1.189,.091,'S M A R T',pi),.003)
        paint(P,0,letters(P,0,1.422,.081,'E S',pi),.003)
        paint(P,0,letters(P,0,1.934,.074,'− • −',pi),.003)
        paint(P,0,letters(P,0,2.142,.111,'A R C',pi),.003)
        paint(P,0,letters(P,0,2.361,.065,'S M A R T',pi),.003)
        paint(P,0,letters(P,0,2.615,.115,'SR',pi),.003)
    if not F:
        paint(P,0,letters(P,0,1.655 if H else 1.522,.099,'S M A R T P L A Y',pi))
        if not H:paint(P,0,letters(P,0,-.64,.497,number,pi),.0012)
decals()
