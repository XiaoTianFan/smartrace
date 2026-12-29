"""Cup hatch greenhouse, rear door pulls, roof vent and short spoiler."""
def canopy():
    joint('Exterior')
    # The front pane and rear hatch glass use their own inclination. The
    # side glass, roof and pillars all meet these same edge curves.
    def glass(u,t,back=False):
        a=u*u
        if back:
            x=mix(.711,.596,t)
            y=mix(-1.836+.212*a,-1.448+.117*a,t)-.029*sin(pi*t)
            z=mix(.965+.031*a,1.291-.052*a,t)+.008*sin(pi*t)
        else:
            x=mix(.749,.617,t)
            y=mix(1.044-.214*a,.093-.134*a,t)+.058*sin(pi*t)
            z=mix(.874-.018*a,1.319-.061*a,t)+.053*sin(pi*t)
        return V((u*(x-.009*sin(pi*t)),y,z))
    def roof(u,t):
        p=glass(u,1,True).lerp(glass(u,1),t)
        p.z+=(.058-.008*u*u)*sin(pi*t)
        p.x+=u*.018*sin(pi*t)
        return p
    def side(s,t,v):
        p=glass(s,v,True).lerp(glass(s,v),t)
        p.x+=s*(.063-.049*v)*sin(pi*t)
        p.z+=(.057*v-.042*(1-v))*sin(pi*t)
        # The edge of the rear quarter glass rises towards the hidden pull.
        p.z+=(1-v)*.025*exp(-((t-.165)/.14)**2)
        return p
    def surface(fn,m,n=28,k=15,flip=False):
        grid([[fn(i/n,j/k) for i in range(n+1)] for j in range(k+1)],m,reverse=flip)
    def sheet(fn,m,n=28,k=15,flip=False):
        surface(lambda u,v:fn(2*u-1,v),m,n,k,flip)
    sheet(roof,L,40,23)
    sheet(lambda u,v:roof(u,v)-V((0,0,.026)),C,18,12,True)
    for sign in both:
        for u,d,m in [(.919,.005,B),(.93,.009,L)]:
            tube([roof(sign*u,i/27)+V((0,0,.002)) for i in range(28)],d,m,7)
    for back in (False,True):
        k=-1 if back else 1
        def pane(u,v):return glass(u,v,back)
        sheet(pane,'Window',40,19,not back)
        # Ceramic borders on the inside of the glass and rolled screen seal.
        for v,k2 in [(0,1),(1,-1)]:
            path=[pane(i/20,v) for i in range(-20,21)]
            tube(path,.017,L if back or v else C,10)
            sheet(lambda x,t:pane(x,v+k2*.054*t)+V((0,k*.004,.003)),C,36,2,not back)
        for s in both:
            for u,r,m in [(1,.043 if back else .033,L),(.947,.009,C)]:
                tube([pane(s*u,i/19) for i in range(20)],r,m,12)
            surface(lambda t,v:pane(s*(.943+.053*t),v)+V((0,k*.003,.002)),B,4,15)
    # Continuous side glass with a sloping B pillar. Front pull handles are
    # on the doors. The small rear pulls sit high within the black triangle.
    for s in both:
        def at(t,v,d=0):return side(s,t,v)+V((s*d,0,0))
        surface(at,'Window',40,14,s<0)
        rail=[at(i/39,0) for i in range(40)]
        sill=[]
        for q in rail:
            y=q.y
            sill.append([q,cpDeck(s*.898,y),cpDeck(s*.969,y),cpDeck(s*.999,y)])
        grid(sill,L,reverse=s>0)
        tube(rail,.011,B,9)
        tube([p+V((s*.011,0,-.004)) for p in rail],.0036,S,7)
        tube([at(i/34,1) for i in range(35)],.026,L,11)
        tube([at(i/34,.959,.004) for i in range(35)],.009,C,8)
        # Painted return from the hatch skin to the rear door's hidden pull.
        def border(t):return .122+.11*(t-.334)**2+.061*t
        surface(lambda u,v:at(u*border(v),v,.012),L,9,16,s<0)
        surface(lambda u,v:at(border(v)+.086*u,v,.018),C,6,16,s<0)
        tube([at(border(i/20)+.082,i/20,.021) for i in range(21)],.006,C,8)
        tube([at(border(i/17),i/17,.024) for i in range(18)],.003,B,7)
        tube([at(border(t)+.037,t,.024) for t in [.198,.262,.414,.562,.622]],.014,'Alcantara',10,4)
        def pillar(v):return mix(.535,.645,v)
        surface(lambda u,v:at(pillar(v)+(u-.5)*(.065+.028*v),v,.009),C,4,13,s<0)
        tube([at(pillar(i/16),i/16,.014) for i in range(17)],.003,B,7)
        for j in range(5):
            disk(at(.29+.135*j,.064,.009),.0048,.009,S,10)
        # A-pillar return to the first edge of the hood. The small reveal
        # below the triangular side light is where the mirror is mounted.
        surface(lambda u,v:at(.912+.088*u,v,.005),C,6,14,s<0)
        tube([at(.912,i/14,.009) for i in range(15)],.008,C,8)
        # Exposed pale roll cage tubes and welded rear bracing.
        hoops=[glass(s*.9,.04),glass(s*.935,.831),at(.744,.892),at(.344,.908),
              glass(s*.891,.82,True),glass(s*.864,.036,True)]
        tube([p-V((s*.057,0,.025)) for p in hoops],.023,'Shell',11,4)
        rod(at(.54,.898,-.086),at(.552,.0,-.14),.025,'Shell')
        rod(at(.54,.889,-.084),glass(-s*.763,.02,True),.022,'Shell')
        rod(at(.46,.03,-.106),at(.923,.282,-.089),.024,'Shell')
        rod(at(.519,.513,-.093),at(.881,.005,-.09),.022,'Shell')
    # Dashboard behind the exterior windshield. The inner camera uses the
    # higher-detail dashboard with the same upper outline.
    block((0,-.328,.778),(1.435,1.475,.073),B,b=.031)
    skin([(.51,0,.808,.664,.087),(.625,0,.829,.699,.081),(.73,0,.854,.721,.052),
          (.916,0,.872,.698,.026),(1.03,0,.872,.507,.014)],'Alcantara',28,4,.54)
    # Sunstrip follows the curved windscreen instead of a rectangular plane.
    sheet(lambda u,v:glass(u,.832+.168*v)+V((0,.008,.007)),C,40,4,True)
    sheet(lambda u,v:glass(u,.817+.018*v)+V((0,.008,.007)),Y,40,2,True)
    for text,mid,height,m in [('S M A R T R A C E',0,.12,'Shell'),(number,-.77,.122,Y)]:
        pts,faces,shade=parts.setdefault(('Exterior',m),([],[],[]))
        start=len(pts)
        label(text,(0,0,0),height,m,(0,0,0))
        for i in range(start,len(pts)):
            x,y,z=pts[i]
            pts[i]=tuple(glass(mid-x/.633,.908+y/1.045)+V((0,.013,.013)))
    # Narrow cooling scoop, seal and sculpted overhang on the hatch.
    skin([(-.602,0,1.354,.057,.004),(-.496,0,1.362,.127,.013),
          (-.364,0,1.368,.158,.026),(-.257,0,1.369,.173,.031),
          (-.215,0,1.366,.17,.033)],C,32,5,.49)
    ell((0,-.209,1.377),(.142,.009,.015),B,n=24,k=9,power=.52)
    for x in [-.092,0,.092]:
        block((x,-.206,1.377),(.006,.014,.028),S,b=.002)
    lip=[]
    for i in range(-22,23):
        u=i/22
        seat=roof(u,0)
        lip.append([seat+V((u*.016*t,y,z+.031*u*u*t)) for y,z,t in [
            (.098,.0,0),(.021,.023,.4),(-.12,.035,1),(-.186,.048,1),
            (-.197,.034,1),(-.177,.005,1),(-.121,-.021,.6),(.017,-.061,0)]])
    grid(lip,L,True,True)
    tube([row[4] for row in lip],.006,C,8)
    tube([row[5]-V((0,0,.005)) for row in lip[12:33]],.005,'Ruby',8)
    # Driver and outside views share the same wiper position.
    use('Coachwork')
    for x in [-.49,.274]:
        p=glass(x,0)+V((0,.008,.014))
        disk(p,.018,.02,C,20,'z')
        tube([p,glass(x+.12,.012)+V((0,.009,.019)),glass(x+.215,.053)+V((0,.009,.019))],.007,C,8,4)
        tube([glass(x+.251+t*.321,.051+.029*t)+V((0,.007,.012)) for t in
              [-1,-.66,-.33,0,.33,.67,1]],.008,C,8,4)
