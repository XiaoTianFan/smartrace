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
    path=[(0,.124),(.34,.127),(.491,.129),(.599,.134),(.64,.142),
          (.676,.159),(.691,.177),(.7,.201),(.696,.239),(.677,.286),
          (.639,.34),(.598,.394),(.543,.444),(.474,.48),
          (.404,.501),(.318,.512),(.191,.517),(0,.519)]
    for s in both:
        b=spline(path,5)
        rows=[]
        rim=[]
        for j,(x,z) in enumerate(b):
            # A bevel flares forwards slightly as the shell rolls into
            # the black surround. The aperture stays curved in plan.
            if j<=25:
                end=gtFace(s*xmax*j/25,gtSill)
            elif j<=64:
                end=gtFace(s*xmax,mix(gtSill,gtSection(gtNose)[3],(j-25)/39))
            else:
                end=gtDeck(s*remap(j,len(b)-1,64),gtNose)
            outside=gtFace(s*x,z)
            loop=[]
            for k in range(17):
                t=k/16
                v=outside.lerp(end,t)
                v.y=gtSweep(v.x,gtNose,v.z)
                loop.append(v)
            rows.append(loop)
            rim.append([gtFace(s*x*u,.317+(z-.317)*u,d) for u,d in [
                 (1,.0),(.997,-.005),(.983,-.01),(.977,-.022),(.971,-.085)]])
        grid(rows,L,reverse=s>0)
        grid([r[:3] for r in rim],L,reverse=s<0)
        grid([r[2:] for r in rim],B,reverse=s<0)
        # Back the opening with a charcoal core, then add radiator fins.
        grid([[r[-1].lerp(V((0,gtNose-.124,.317)),k/11) for k in range(12)] for r in rim],B,reverse=s<0)
        tube([r[2] for r in rim],.005,C,8)
        for i in range(26):
            z=.148+i*.0133
            half=.684-.241*remap(z,.15,.488)**1.47-.037*exp(-((z-.15)/.023)**2)
            tube([gtFace(s*half*k/8,z,-.072) for k in range(9)],.0016,C,5)
        for k in range(16):
            x=(k+.5)*.04
            h=.478-.166*(x/.645)**6
            tube([gtFace(s*x,.157,-.067),gtFace(s*x,h,-.067)],.0024,C,5)
        # Long curved slats have a dark cast spine and narrow metal face.
        for i in range(6):
            x=.052+.099*i
            zHigh=[.511,.51,.506,.496,.478,.429][i]
            zLow=.18+.022*(x/.56)**2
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
            tube([r[2]+V((0,.003,0)) for r in rows],.0032,'Ceramic',6)
        for z,r in [(.181,.009),(.319,.006)]:
            tube([gtFace(s*.688*k/22,z,-.047) for k in range(23)],r,B,8)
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
        grid([[gtFace(s*x,.102+(.082+.127*t**4)*h,.005) for x,t in
               [(.705+.277*j/25,j/25) for j in range(26)]] for h in [0,.1,.3,.5,.7,.9,1]],B,reverse=s>0)
        # Removable front bumper seam and fasteners against the arch.
        tube([gtFace(s*(.889+.09*j/18),.537+.009*j/18,.002) for j in range(19)],.0021,C,7)
        for z in [.51,.56]:
            disk(gtFace(s*.943,z,.002),.006,.005,S,12,'y')
    # No production marque or sponsor graphics. Three tilted machined
    # strokes stand proud of a circular centre lock on the grille.
    p=V((0,gtNose-.001,.346))
    disk(p,.112,.026,B,56,'y')
    ring(p+V((0,.014,0)),.108,.005,M,64,8,'y')
    disk(p+V((0,.015,0)),.096,.006,'Glass',48,'y')
    for k in [-1,0,1]:
        x=.043*k
        rod(p+V((x-.021,.021,-.052+.015*k)),
            p+V((x+.018,.021,.058+.013*k)),.0075,Y if k==1 else M,11)
    disk(gtFace(0,.548,.003),.021,.006,S,22,'y')
    disk(gtFace(0,.548,.007),.017,.005,B,22,'y')
    # Red tow point and a triangular locator on the shell.
    ring(gtFace(.504,.361,-.006),.029,.006,'ButtonRed',22,7,'y')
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
    shape=[(.596,.48),(.59,.507),(.601,.543),(.668,.589),(.815,.677),
           (.848,.681),(.868,.668),(.877,.629),(.869,.551),
           (.851,.508),(.809,.481),(.743,.464),(.631,.445)]
    def cover(x,z,d):
        return gtFace(s*x,z,.003+.505*d+.006*max(0,1-((x-.735)/.151)**2-((z-.565)/.17)**2))
    def path(points,d):
        return [cover(x,z,d) for x,z in spline(points,5)]
    def outline(u,d):
        return [cover(mix(.734,x,u),mix(.57,z,u),d) for x,z in spline(shape,4,True)[:-1]]
    grid([outline(r,d) for r,d in [(1.083,-.013),(1.068,.0),(1,.006),(.96,.008)]],C,True,False,s<0)
    grid([outline(1-i*.11,.005) for i in range(10)],'Glass',True,True,s<0)
    tube(outline(1.046,.006),.0039,B,8,1,True)
    tube(outline(.985,.009),.0028,S,8,1,True)
    # A single curved light blade curls back under the three projector pods.
    strip=[(.838,.674),(.711,.593),(.617,.527),(.61,.506),
           (.622,.482),(.658,.483),(.744,.51),(.809,.538)]
    tube(path(strip,.012),.0114,S,9)
    tube(path(strip,.03),.0068,'Lamp',10)
    tube(path([(.622,.523),(.679,.562),(.748,.606),(.839,.66)],.024),.0031,M,7)
    tube(path([(.648,.466),(.728,.478),(.814,.508),(.852,.561)],.018),.0035,S,8)
    for j in range(3):
        x=.682+.058*j
        z=.536+.031*j
        axis=V((s*(.392+j*.15),1,.072)).normalized()
        start=cover(x,z,.008)
        rod(start-axis*.006,start+axis*.007,.0247,S,18)
        rod(start+axis*.006,start+axis*.012,.0195,M,18)
        rod(start+axis*.012,start+axis*.014,.0145,'Glass',17)
        rod(start+axis*.014,start+axis*.015,.009,'Lamp',14)
    for j in range(6):
        x=.688+.026*j
        z=.478+.039*(j/5)**1.52
        p=cover(x,z,.014)
        rod(p,p+V((s*.006,.008,0)),.0069,'Lamp',9)
    tube(path([(.623,.53),(.676,.566),(.73,.598),(.771,.616)],.018),.0022,M,8)
