"""Rear bumper, optical strips, diffuser and upper plane in the GT frame."""
def gtTailPanel():
    joint('Exterior')
    w=gtSection(gtTail)[0]
    def face(x,z,d=0):
        # The centre of the valance steps into the diffuser. Only the outer
        # blade has the full plan length of the rear bumper.
        fold=(1-smooth(remap(z,.196,.468)))*(1-smooth(remap(abs(x),.578,w)))
        return V((x,gtSweep(x,gtTail,z)+fold*.161-d,z))
    rows=[]
    for j in range(gtSideSteps+1):
        t=j/gtSideSteps
        row=[]
        for u in [-x for x in reversed(gtUs[1:])]+gtUs:
            z=gtHeight(u,gtTail)
            start=gtSill+.244*(1-smooth(remap(abs(u),.586,.942)))
            p=face(u*w,mix(start,z,t))
            if abs(u)==1:p=gtSide(u,gtTail,p.z)
            row.append(p if j<gtSideSteps else gtDeck(u,gtTail))
        rows.append(row)
    gtPanel(rows)
    tube([gtDeck(i/38,gtTail,.001) for i in range(-38,39)],.005,C,8)
    tube([face(i*w/40,.499+.009*(i/40)**6,.002) for i in range(-40,41)],.0028,C,7)
    for s in both:
        # Recessed teardrop lamp wraps around the fastback shoulder.
        def lamp(u,t,d):
            x=.391+.517*u
            z=.667+.026*u**2
            h=.043*(1-.748*abs(2*u-1)**6)
            return face(s*x,z+h*t,d)
        grid([[lamp(i/31,t,.007+.006*(1-t*t)) for t in [-1,-.89,-.4,0,.4,.89,1]]
              for i in range(32)],'Glass',reverse=s>0)
        for sign in both:
            tube([lamp(i/30,sign,.009) for i in range(31)],.006,C,8)
            tube([lamp(i/30,.59*sign,.015) for i in range(1,30)],.007 if sign>0 else .004,'Ruby',9)
        for i in range(23):
            p=.067+.039*i
            tube([lamp(p,-.19,.015),lamp(p+.006,.1,.015)],.0032,'Ruby',7)
        tube([face(s*x,.514+.016*x*x,.003) for x in [j*w/28 for j in range(29)]],.004,Y,8)
        for h in [.501,.731]:
            tube([face(s*x,h+.012*x*x,.002) for x in (j*.87/41 for j in range(42))],.0024,B,7)
        # Two small quarter-turn latches and an exhaust temperature port.
        for x,z in [(.293,.663),(.377,.709)]:
            pos=face(s*x,z,.003)
            disk(pos,.022,.014,C,20,'y')
            disk(pos-V((0,.011,0)),.013,.006,S,13,'y')
            rod(pos+V((-.008,-.014,0)),pos+V((.008,-.014,0)),.0025,B,8)
    disk(face(0,.664,.007),.05,.008,B,38,'y')
    for j in [-1,0,1]:
        rod(face(-.008+.019*j,.649+.005*j,.018),face(.008+.019*j,.683+.005*j,.018),.0036,Y if j==1 else M,7)
    tube([face(.055*cos(i*pi/24),.664+.055*sin(i*pi/24),.012) for i in range(49)],.004,M,7)
    # Curve the lettering onto the return of the bumper at both ends.
    vertices=parts.setdefault(('Exterior',P),([],[],[]))[0]
    first=len(vertices)
    label('S M A R T P L A Y',(0,gtTail,.564),.073,P)
    for i in range(first,len(vertices)):
        x,y,z=vertices[i]
        vertices[i]=face(x,z,.0024)
    # A separate rising tunnel surface and thin, cambered vertical fences.
    def diffuserEdge(x):
        # Return the tunnel into the bumper corners. Pull the floor and
        # side fins in with the bumper, leaving a recessed panel on top.
        a=abs(x)
        y=-2.298+.184*smooth(remap(a,.536,.91))
        z=mix(.186,.089,smooth(remap(a,.547,.824)))
        return V((x,y,z))
    def valance(x,v,d=0):
        curve=smooth(remap(abs(x),.478,.812))
        z=mix(.321-.008*x*x,.149,curve)
        a=face(x,z,.014)
        end=diffuserEdge(x)
        return a.lerp(end,v)-V((0,d+.011*sin(v*pi),0))
    run=[.883*j/45 for j in range(-45,46)]
    grid([[valance(x,v) for x in run] for v in [0,.13,.32,.59,.84,1]],C)
    for v in [.062,.97]:tube([valance(x,v,.003) for x in run],.005,B,8)
    for s in both:
        rows=[]
        for t in [0,.23,.51,.72,.9,1]:
            rows.append([V((s*x,-1.687,.069)).lerp(diffuserEdge(s*x),t**1.32) for x in
                         [0,.22,.35,.54,.61,.655,.691,.718,.75,.79,.818,.844,.875,.907]])
        grid(rows,C,reverse=s>0)
        tube(rows[-1],.011,C,10)
        for x in [.098,.34,.546,.698]:
            _,y,z=diffuserEdge(x)
            gtPlate(s*x,[(-1.868,.087),(mix(-1.868,y,.64),z*.776),(y,z+.009),
                         (y-.007,z-.029),(y-.005,.073),(-2.118,.051),(-1.983,.047)],.012,C)
        # The broad wrap at the lower outer corner joins an upright
        # carbon fence. Its near-vertical face closes the side of the tunnel.
        gtPlate(s*.804,[(-1.798,.098),(-1.816,.208),(-1.943,.245),
                (-2.103,.201),(-2.152,.136),(-2.15,.079),(-2.092,.062),
                (-1.821,.063)],.015,C)
        # The vertical tyre relief opens just below the shoulder. Its
        # upper edge joins the return towards the tail lights.
        outlet=[]
        for i in range(20):
            t=i/19
            surf=[]
            for j in range(13):
                u=j/12
                x=mix(.801-.063*t,.894+.013*t,u)
                z=.145+t*.261-.016*(1-u)**3+.027*(1-u)*t
                surf.append(face(s*x,z,.012+.015*sin(u*pi)))
            outlet.append(surf)
        grid(outlet,B,reverse=s>0)
        tube([r[0] for r in outlet],.009,C,10)
        tube([r[-1] for r in outlet],.007,C,10)
        tube(outlet[0],.009,C,10)
        tube(outlet[-1],.008,L,10)
        # The outer sill ties the rear corner to the floor.
        tube([(s*.944,-1.789,.081),(s*.927,-1.918,.079),
              (s*.887,-2.064,.091),(s*.786,-2.159,.117)],.015,C,10,4,aspect=.58)
        # Duct lips and slats conform to the angled valance. The folded
        # return joins the rear shoulder without closing the tunnel.
        grid([[valance(s*x,v,.004) for x in run[51:74]] for v in [.204,.46,.788]],B,reverse=s>0)
        for v in [.274,.49,.717]:
            tube([valance(s*x,v,.008) for x in run[51:74]],.0034,S,7)
        for x in [.178,.356,.483]:
            rod(valance(s*x,.19,.012),valance(s*x,.788,.012),.004,C,7)
        grid([[valance(s*.883,v).lerp(face(s*.911,.092+.113*(1-v)),j/5)
              for j in range(6)] for v in [0,.21,.66,.86,1]],C)
        tube([face(s*x,.422-.042*x*x,.0025) for x in run[52:83]],.0032,B,7)
    offset=valance(-.472,.52,.045)
    ring(offset,.024,.0055,'ButtonRed',22,7,'y')
    rod(offset+V((0,0,.024)),valance(-.472,.202),.008,'ButtonRed',9)
    pos=valance(0,.47,.029)
    block(pos,(.158,.05,.064),B,b=.009,k=4)
    for i in range(-4,5):
        for h in [-.011,.011]:disk(pos+V((i*.014,-.026,h)),.005,.006,'Ruby',8,'y')
    gtSpoiler()

def gtPlate(x,edge,h,material):
    n=len(edge)
    f=[tuple(range(n)),tuple(range(n,2*n))]
    f.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    mesh([(x+d,y,z) for d in [-h*.5,h*.5] for y,z in edge],f,material,False,.0024,3,True)

def gtSpoiler():
    joint('Exterior')
    # The measured span is 1,832 mm excluding the end fences. Each section
    # returns with a very narrow trailing edge, rather than a solid block.
    def aero(u,t,s):
        chord=.334-.021*u*u
        y=-2.113-.017*u*u-chord*t
        z=1.12+.083*t-.047*sin(pi*t)+.006*u*u
        gauge=.023*max(.001,sin(pi*t))**.552*(1-.648*t)+.0013
        return V((.916*u,y,z+s*gauge))
    blade=[[aero(i/33,t,sign) for sign in [1,-1] for t in
           [(.5-.5*cos(pi*j/16)) for j in (range(17) if sign>0 else range(16,-1,-1))]]
           for i in range(-33,34)]
    grid(blade,C,True,True)
    tube([aero(i/28,.997,1)+V((0,0,.006)) for i in range(-28,29)],.0057,Y,9,aspect=.66)
    for s in both:
        # Two folded ribs join each foot to the top element. Leave the
        # openings between them visible from the side and from behind.
        x=s*.453
        block((x,-2.146,.824),(.071,.211,.035),C,b=.01,k=4)
        for px in [s*.427,s*.481]:
            for j in range(2):
                y=-2.062-.123*j
                gtPlate(px,[(y,.84),(y-.049,.849),(y-.103,.951),(y-.055,1.003),
                    (y-.032,1.147),(y+.004,1.143),(y-.016,.997),(y-.059,.953)],.013,C)
            gtPlate(px,[(-2.236,.829),(-2.291,.84),(-2.233,.962),
                        (-2.173,.998),(-2.174,.953),(-2.196,.936)],.013,C)
            for y,z in [(-2.109,.856),(-2.158,.957),(-2.213,.856),(-2.215,1.095)]:
                disk((px+s*.007,y,z),.008,.007,S,10)
        rod((s*.421,-2.168,.953),(s*.489,-2.168,.953),.009,S,10)
        plate=[(-2.06,1.196),(-2.078,1.209),(-2.438,1.218),(-2.46,1.202),
               (-2.46,1.058),(-2.414,1.035),(-2.073,.989),(-2.06,1.006)]
        gtPlate(s*.919,plate,.014,L)
        tube([(s*.919,y,z) for y,z in plate[:3]],.005,Y,9)
        label('SR / '+number,(s*.928,-2.247,1.118),.079,P,(pi/2,0,s*pi/2))
    vv=parts['Exterior',P][0]
    a=len(vv)
    label('S M A R T P L A Y',(0,0,0),.246,P,(0,0,0),1.047)
    for j in range(a,len(vv)):
        x,y,_=vv[j]
        vv[j]=tuple(aero(x/.916,.519-y/.318,1)+V((0,0,.006)))
