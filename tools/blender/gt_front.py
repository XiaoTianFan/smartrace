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
        # Keep the shoulders of the duct dark. Only the centre of the
        # opening has a heat exchanger behind the stone guard.
        grid([[r[-1].lerp(V((0,gtNose-.124,.317)),k/11) for k in range(12)] for r in rim],B,reverse=s<0)
        tube([r[2] for r in rim],.005,C,8)
        for l,h,w in [(.145,.194,.30),(.225,.298,.414),(.335,.451,.443)]:
            grid([[gtFace(s*w*j/20,mix(l,h,i/5),-.077) for j in range(21)] for i in range(6)],S,reverse=s>0)
            for i in range(round((h-l)/.009)):
                z=l+i*.009
                grid([[gtFace(s*w*j/19,z+q,d) for j in range(20)] for q,d in
                      [(0,-.076),(.003,-.071),(.005,-.075)]],C,reverse=s>0)
        # Build the square mesh as shallow folded strips. The wires recede
        # into the rim instead of sticking out over the painted shell.
        for i in range(36):
            z=.143+i*.0098
            half=.652-.315*remap(z,.205,.489)**1.91-.045*exp(-((z-.143)/.024)**2)
            grid([[gtFace(s*half*j/25,z+q,d) for j in range(26)] for q,d in
                  [(-.001,-.058),(0,-.056),(.001,-.058)]],B,reverse=s>0)
        for i in range(66):
            x=(i+.5)*.0098
            l=.141+.041*remap(x,.58,.653)**3
            h=.488-.043*(x/.648)**2-.205*remap(x,.36,.652)**2
            grid([[gtFace(s*(x+q),mix(l,h,k/8),d) for q,d in
                  [(-.001,-.059),(0,-.057),(.001,-.059)]] for k in range(9)],B,reverse=s>0)
        # Long curved slats have a dark cast spine and narrow metal face.
        for i in range(6):
            x=.092+.092*i
            zHigh=[.502,.501,.499,.485,.462,.403][i]
            zLow=.212+.012*(x/.56)**2
            rows=[]
            for j in range(15):
                t=j/14
                z=mix(zLow,zHigh,t)
                a=x+.004*(1-t)*(x/.56)
                d=-.017+.013*sin(t*pi)-.01*(1-t)
                rows.append([gtFace(s*(a+dx),z,d+dy) for dx,dy in [
                    (-.008,-.051),(-.009,-.003),(-.005,0),(.004,0),
                    (.008,-.006),(.009,-.05)]])
            grid(rows,C,True,True,s>0)
            grid([[r[1]+V((0,.0035,0)),r[4]+V((0,.0065,0))] for r in rows],S,reverse=s>0)
            tube([r[2]+V((0,.002,0)) for r in rows],.00291,M,8)
            tube([r[3]+V((0,.001,0)) for r in rows],.00245,'Ceramic',7)
        for z,r in [(.207,.011),(.331,.006)]:
            tube([gtFace(s*.664*k/22,z,-.047) for k in range(23)],r,S,8)
        for x in [.317,.56]:
            tube([gtFace(s*x,.136,-.027),gtFace(s*x,.209,-.049)],.012,C,9)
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
            h=.101+.141*u**4+.044*(1-u)**3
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
    hook=V(gtFace(.505,.385,-.006))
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
    # Laminated eyebrow and lower return. The return clears the three
    # compact reflectors along the lower edge of the projector.
    strip=[(.819,.648),(.805,.649),(.761,.629),(.689,.584),(.608,.527),
           (.602,.512),(.612,.494),(.654,.493),(.735,.52),(.781,.54)]
    tube(path(strip,.024),.0118,M,10)
    tube(path(strip,.047),.0076,'Lamp',10)
    tube(path([(.604,.538),(.652,.574),(.738,.627),(.801,.659)],.014),.0026,S,7)
    # The upper light module is divided into fluted, tapered cells.
    # Follow the compound lens curvature in both directions.
    def unit(u,t,d):
        x=.623+.186*u-.002*t
        bottom=.508+.046*u+.012*u*u
        top=.521+.126*u-.026*u*u
        return cover(x,mix(bottom,top,t),d)
    grid([[unit(i/22,t,d) for i in range(23)] for t,d in
          [(0,.022),(.09,.028),(.44,.031),(.96,.026),(1,.022)]],'Glass',reverse=s>0)
    for i in range(13):
        u=i/12
        tube([unit(u,t,d) for t,d in [(.02,.026),(.18,.031),(.7,.033),(.99,.025)]],
             .0019 if i%4==0 else .00081,M if i%4==0 else S,6)
    tube([unit(i/24,.116,.033) for i in range(25)],.0017,M,6)
    tube([unit(i/24,.945,.035) for i in range(25)],.0015,M,6)
    tube(path([(.812,.549),(.817,.565),(.814,.602)],.025),.0035,S,8)
    tube(path([(.817,.568),(.812,.597),(.8,.608)],.025),.0014,'Ice',6)
    # Facets on the three lower polished bowls reflect the sky and road
    # from different directions. Keep the emitter smaller than each cup.
    for j in range(3):
        x=.677+.053*j
        z=.48+.017*j
        def cup(r,h,a):
            q=.0189*r*cos(a)
            return cover(x+q,z+.28*q+.0129*r*sin(a),h)
        def bowl(profile,m):
            grid([[cup(r,h,i*pi/11) for i in range(22)] for r,h in profile],
                 m,True,False,s<0,False)
        bowl([(1.055,.009),(1.045,.025),(.989,.034),(.892,.039)],S)
        bowl([(.895,.039),(.787,.038),(.62,.026),(.3,.019),(.01,.018)],M)
        for i in range(8):
            a=i*pi/4
            tube([cup(r,h,a) for r,h in [(.94,.04),(.66,.032),(.33,.021)]],.00091,'Ceramic',5)
        rod(cover(x,z,.021),cover(x,z,.03),.0051,'Lamp',10)
        tube([cup(.849,.041,i*pi/16) for i in range(1,14)],.00155,'Ceramic',6)
    # The lens shares the exterior glass pass and reflection probes.
    # Closed rings converge before the centre cap, leaving the bezel
    # within the gasket. Its reflection changes with the viewing angle.
    grid([outline(u,d) for u,d in [(1.034,.008),(1.02,.027),(.99,.049),
          (.952,.069),(.88,.083),(.78,.095),(.65,.102),(.48,.109),
          (.33,.112),(.20,.114),(.1,.115),(.02,.1155)]],'Window',True,False,s<0)
    centre=outline(.02,.1155)
    mesh(centre,[tuple(range(len(centre))) if s>0 else tuple(reversed(range(len(centre))))],'Window')
