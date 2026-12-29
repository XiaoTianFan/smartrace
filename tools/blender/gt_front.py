"""GT front clip, fixed datum at bumper Y=2212 mm.
The splitter extends 73.5 mm beyond it. The grille is an opening in
the body, with a rolled edge, infill, radiator and individual curved ribs.
"""
def gtFace(x,z,d=0):
    return V((x,gtSweep(x,gtNose,z)+d,z))

def gtMouth():
    joint('Exterior')
    xmax=gtSection(gtNose)[0]
    # Map the rounded rectangular aperture to the boundary of the clip.
    # The first and last spans of this curve meet the centreline exactly.
    path=[(0,.124),(.34,.127),(.491,.129),(.582,.134),(.622,.142),
          (.65,.158),(.665,.176),(.674,.203),(.67,.241),(.651,.282),
          (.617,.335),(.571,.391),(.512,.44),(.45,.473),
          (.388,.491),(.305,.502),(.191,.506),(0,.509)]
    for s in both:
        # Follow the perimeter of the actual body. A coarser, unrelated
        # curve here used to leave a thin daylight gap at the lamp corner.
        boundary=[(gtFace(s*xmax*j/25,gtSill),5*j/25) for j in range(26)]
        for j in range(1,gtSideSteps+1):
            t=j/gtSideSteps
            z=mix(gtSill,gtSection(gtNose)[3],t)
            boundary.append((gtSide(s,gtNose,z),mix(5,12.8,t)))
        boundary.extend((gtDeck(s*u,gtNose),mix(17,12.8,u)) for u in reversed(gtUs[:-1]))
        curve=spline(path,12)
        rows=[]
        rim=[]
        for end,f in boundary:
            j=min(len(curve)-2,int(12*f))
            x,z=(mix(a,b,12*f-j) for a,b in zip(curve[j],curve[j+1]))
            # A bevel flares forwards slightly as the shell rolls into
            # the black surround. The aperture stays curved in plan.
            outside=gtFace(s*x,z)
            loop=[]
            for k in range(17):
                t=k/16
                v=outside.lerp(end,t)
                v.y=gtSweep(v.x,gtNose,v.z)
                loop.append(v if k<16 else end)
            rows.append(loop)
            rim.append([gtFace(s*x*u,.317+(z-.317)*u,d) for u,d in [
                 (1,.0),(.997,-.005),(.983,-.01),(.977,-.022),(.971,-.085)]])
        gtPanel(rows,reverse=s>0)
        grid([r[:3] for r in rim],L,reverse=s<0)
        grid([r[2:] for r in rim],B,reverse=s<0)
        # Recess a metallic heat exchanger behind the black aperture.
        # Its crossed cooling fins catch the light between the upright bars.
        grid([[r[-1].lerp(V((0,gtNose-.124,.317)),k/11) for k in range(12)] for r in rim],B,reverse=s<0)
        tube([r[2] for r in rim],.005,C,8)
        for i in range(26):
            z=.148+i*.0133
            half=.684-.241*remap(z,.15,.488)**1.47-.037*exp(-((z-.15)/.023)**2)
            tube([gtFace(s*half*k/12,z,-.067) for k in range(13)],.0026,'Ceramic',6)
        for k in range(16):
            x=(k+.5)*.04
            h=.478-.166*(x/.645)**6
            # Curve the vertical members to meet the horizontal fins.
            tube([gtFace(s*x,mix(.157,h,j/12),-.066) for j in range(13)],.0031,S,6)
        # Long curved slats have a dark cast spine and narrow metal face.
        for i in range(6):
            x=.052+.099*i
            zHigh=[.502,.501,.499,.489,.467,.41][i]
            zLow=.212+.012*(x/.56)**2
            rows=[]
            for j in range(15):
                t=j/14
                z=mix(zLow,zHigh,t)
                a=x+.017*(1-t)*(x/.56)
                d=-.017+.013*sin(t*pi)-.01*(1-t)
                rows.append([gtFace(s*(a+dx),z,d+dy) for dx,dy in [
                    (-.008,-.051),(-.009,-.003),(-.005,0),(.004,0),
                    (.008,-.006),(.009,-.05)]])
            grid(rows,C,True,True,s>0)
            grid([[r[1]+V((0,.004,0)),r[4]+V((0,.007,0))] for r in rows],M,reverse=s>0)
            tube([r[2]+V((0,.003,0)) for r in rows],.0046,'Ceramic',7)
        for z,r in [(.207,.011),(.331,.006)]:
            tube([gtFace(s*.664*k/22,z,-.047) for k in range(23)],r,S,8)
        for z in [.152,.169,.186]:
            tube([gtFace(s*.59*k/22,z,-.058) for k in range(23)],.004,S,7)
        for x in [.396,.585]:
            tube([gtFace(s*x,.131,-.029),gtFace(s*x,.209,-.043)],.008,C,9)
        for x in [.317,.56]:
            tube([gtFace(s*x,.136,-.027),gtFace(s*x,.209,-.049)],.008,C,7)
        gtLamp(s)
        # Side inlet and curved twin dive planes at the outer corners.
        for k in range(2):
            edge=[]
            for j in range(24):
                a=j/23
                x=.725+.255*a
                z=.13+.071*k+(.046+.039*k)*a**2-.014*sin(pi*a)
                edge.append([gtFace(s*(x+v*.022*a),z+.023*v*a,
                            v*(.023+.069*sin(pi*.795*a))-.003) for v in (i/5 for i in range(6))])
            grid(edge,C,reverse=s>0)
            tube([r[-1] for r in edge],.004,C,9)
        def duct(u,t,d):
            x=.684+.298*u
            h=.077+.121*u**4+.028*(1-u)**3
            return gtFace(s*x,.094+h*t,d)
        grid([[duct(j/25,h,.005) for j in range(26)]
              for h in [0,.1,.3,.5,.7,.9,1]],B,reverse=s>0)
        tube([duct(j/25,.978,.009) for j in range(26)],.005,C,9)
        for i in range(3):
            tube([duct(j/25,.19+.226*i,.009) for j in range(1,25)],.0037,S,7)
        for j in range(9):
            tube([duct(.104*j+.05,u,.013) for u in [.03,.48,.93]],.0026,C,7)
        # Removable front bumper seam and fasteners against the arch.
        tube([gtFace(s*(.852+.127*j/18),.537+.009*j/18,.004) for j in range(19)],.0017,C,7)
        for z in [.51,.56]:
            disk(gtFace(s*.943,z,.002),.006,.005,S,12,'y')
    # No production marque or sponsor graphics. Three tilted machined
    # strokes stand proud of a circular centre lock on the grille.
    p=V((0,gtNose-.001,.346))
    disk(p,.112,.026,B,56,'y')
    ring(p+V((0,.014,0)),.104,.0065,'Ceramic',64,8,'y')
    disk(p+V((0,.015,0)),.096,.006,'Glass',48,'y')
    for k in [-1,0,1]:
        x=.043*k
        rod(p+V((x-.021,.021,-.052+.015*k)),
            p+V((x+.018,.021,.058+.013*k)),.009,Y if k==1 else 'Ceramic',11)
    disk(gtFace(0,.548,.003),.021,.006,S,22,'y')
    disk(gtFace(0,.548,.007),.017,.005,B,22,'y')
    # Red tow point and a triangular locator on the shell.
    hook=V(gtFace(.504,.361,-.006))
    ring(hook,.029,.006,'ButtonRed',22,7,'y')
    rod(hook+V((.029,0,0)),hook+V((.031,-.113,0)),.008,'ButtonRed',10)
    # Contoured splitter, rolled edge, thin blade and stiffening rods.
    sections=[]
    for i in range(-42,43):
        u=i/42
        x=u*1.016
        lead=2.2855-.15*u*u-.124*u**6-.207*u**14
        lift=.016*u**4
        sections.append([(x,y,z+lift) for y,z in [(1.745,.05),(lead-.038,.047),
            (lead-.01,.048),(lead,.058),(lead-.004,.068),(lead-.039,.075),
            (lead-.101,.105),(1.744,.104)]])
    grid(sections,C,True,True)
    tube([r[4] for r in sections],.0032,S,8)
    for s in both:
        rod((s*.813,1.989,.232),(s*.871,2.034,.087),.005,C,9)
        tube([sections[42+s*i][5] for i in range(24,40)],.004,Y,9)

def gtLamp(s):
    # Optical layers conform to the swept plan rather than sitting on a
    # board perpendicular to travel. Individual LED projectors, brow and
    # return strokes remain separate from the black optical cavity.
    shape=[(.578,.475),(.576,.507),(.588,.538),(.652,.585),(.778,.664),
           (.819,.67),(.84,.639),(.841,.578),(.828,.527),
           (.804,.505),(.735,.481),(.661,.459),(.617,.451)]
    def cover(x,z,d):
        return gtFace(s*x,z,.003+.505*d+.006*max(0,1-((x-.735)/.151)**2-((z-.565)/.17)**2))
    def path(points,d):
        return [cover(x,z,d) for x,z in spline(points,5)]
    def outline(u,d):
        return [cover(mix(.713,x,u),mix(.56,z,u),d) for x,z in spline(shape,5,True)[:-1]]
    grid([outline(r,d) for r,d in [(1.083,-.013),(1.068,.0),(1,.006),(.96,.008)]],C,True,False,s<0)
    grid([outline(1-i*.11,.005) for i in range(10)],'Glass',True,True,s<0)
    tube(outline(1.046,.006),.0039,B,8,1,True)
    tube(outline(.985,.009),.0028,S,8,1,True)
    # A single curved light blade curls back under the three projector pods.
    strip=[(.817,.65),(.765,.636),(.688,.591),(.607,.53),(.597,.51),
           (.61,.491),(.642,.49),(.74,.52),(.793,.543)]
    tube(path(strip,.013),.0133,M,10)
    tube(path(strip,.031),.0082,'Lamp',10)
    tube(path([(.603,.521),(.656,.558),(.744,.611),(.806,.643)],.024),.0031,M,7)
    tube(path([(.63,.466),(.718,.485),(.79,.512),(.817,.546),(.828,.597)],.018),.0035,S,8)
    tube(path([(.823,.562),(.818,.59),(.809,.61),(.787,.607)],.019),.0048,'Ice',8)
    for j in range(3):
        x=.65+.059*j
        z=.53+.031*j
        axis=V((s*(.59+j*.8),1,.37)).normalized()
        start=cover(x,z,.008)
        right=axis.cross(V((0,0,1))).normalized()
        up=right.cross(axis).normalized()
        def projector(h,r,a):
            return start+axis*h+r*(cos(a)*right+sin(a)*up)
        # Rolled metal bezels around the convex glass. Reflections move
        # across the outer rings independently of the small emissive core.
        def optic(profile,m):
            grid([[projector(h,r,i*pi/14) for i in range(28)] for h,r in profile],
                 m,True,False)
        optic([(-.007,.025),(.004,.026),(.011,.023),(.013,.021),(.012,.018)],S)
        optic([(.011,.022),(.014,.021),(.014,.0195),(.011,.018)],M)
        optic([(.012,.018),(.015,.016),(.017,.012),(.018,.006),(.018,0)],'Glass')
        tube([projector(.016,.018,a*pi/15) for a in range(31)],.0026,'Ceramic',8)
        rod(start+axis*.017,start+axis*.019,.009,'Lamp',18)
        tube([projector(.016,.016,a*pi/18) for a in range(14,23)],.0013,'Ice',6)
    for j in range(6):
        x=.653+.027*j
        z=.477+.042*(j/5)**1.52
        p=cover(x,z,.014)
        rod(p,p+V((s*.006,.008,0)),.01,S,10)
        rod(p+V((s*.006,.008,0)),p+V((s*.008,.011,0)),.006,'Lamp',10)
    tube(path([(.623,.53),(.676,.566),(.73,.598),(.771,.616)],.018),.0022,M,8)
