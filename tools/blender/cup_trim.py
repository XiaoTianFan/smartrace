"""Wrapped bumper faces, optical elements and shell returns for the hatch."""
def cpFace(k,x,z,d=0):
    y=cpFront if k==1 else cpRear
    u=abs(x)/cpSection(y)[0]
    q=cpSweep(u,y,z)
    if k==1:
        # Top aperture rolls back into the hood. The lower radiator has
        # its own inset with a painted bridge in between.
        q-=.045*smooth(remap(z,.388,.462))*(1-smooth(remap(u,.59,.96)))
        q-=.034*(1-smooth(remap(z,.313,.372)))*(1-smooth(remap(u,.507,.71)))
    else:
        q+=.019*(1-smooth(remap(abs(x),.26,.318)))*smooth(remap(z,.361,.408))*(1-smooth(remap(z,.525,.573)))
        q+=.032*smooth(remap(z,.57,.66))*(1-smooth(remap(u,.72,1)))
        q+=.043*(1-smooth(remap(z,.19,.338)))*(1-smooth(remap(u,.694,.938)))
    return V((x*(1-cpTuck(y,z)/cpSection(y)[0]),q+k*d,z))

def cpBand(k,s,path,m,depth=.007,rounded=.003,n=4):
    # Curves contain section X, lower Z and upper Z. A convex sweep catches
    # the sky reflection on the lamp lens at grazing angles.
    pts=spline(path,n)
    rows=[[cpFace(k,s*x,mix(bottom,top,j/6),depth+rounded*sin(pi*j/6)) for j in range(7)]
         for x,bottom,top in pts]
    grid(rows,m,reverse=s*k<0)
    # Fold the bezel into the cover. The paired halves of a centre grille
    # share an edge. Closing it twice would produce a bright centre seam.
    lip=[r[0] for r in rows]+rows[-1][1:]+[r[-1] for r in reversed(rows[:-1])]
    centre=abs(pts[0][0])<.0001
    if not centre:lip+=rows[0][-2:0:-1]
    base=.005 if m=='Glass' else -.009
    grid([lip,[p+V((0,k*(base-depth),0)) for p in lip]],C,not centre,reverse=s*k<0)

def cpTrace(k,s,path,r,m,depth=.014,n=5):
    tube([cpFace(k,s*x,z,depth) for x,z in spline(path,n)],r,m,8)

def cupEnds():
    joint('Exterior')
    for k,y in [(1,cpFront),(-1,cpRear)]:
        w0=cpSection(y)[0]
        rows=[]
        for i in range(-56,57):
            u=sin(i*pi/112)
            p=cpDeck(u,y)
            row=[]
            for j in range(28):
                t=j/27
                q=cpFace(k,p.x,mix(cpSill,p.z,t))
                q.y=mix(q.y,p.y,smooth(remap(t,.825,1)))
                row.append(q)
            rows.append(row)
        grid(rows,L,reverse=k<0)
    # Upper V-shaped intake, dark honeycomb texture and metal lower trim.
    for s in both:
        cpBand(1,s,[(0,.407,.612),(.094,.412,.618),(.247,.477,.623),(.443,.499,.637),
                (.601,.533,.642),(.748,.579,.639),(.829,.646,.647)],B,.006,.001)
        for j in range(4):
            path=[]
            for i in range(22):
                x=.064+.019*i
                z=.442+.022*j+.079*smooth(remap(x,.051,.379))
                path.append(cpFace(1,s*x,z,.009+.002*(i%2)))
            tube(path,.0033,C,6)
        cpTrace(1,s,[(0,.402),(.107,.42),(.279,.483),(.472,.5)],.008,S,.011)
        # Light signature hugs the outer lens, turns below the reflector
        # and runs back under the projector. Both emitters sit in bezels.
        lamp=[(.368,.53,.577),(.425,.514,.621),(.547,.525,.655),(.698,.544,.67),
              (.783,.577,.661),(.824,.629,.651)]
        cpBand(1,s,lamp,C,.014,.006)
        cpBand(1,s,[(.393,.542,.571),(.462,.532,.614),(.597,.546,.641),
                 (.745,.577,.649),(.799,.624,.64)],'Glass',.022,.009)
        cpTrace(1,s,[(.409,.556),(.485,.609),(.578,.628),(.694,.648),(.795,.648)],
                 .007,'Lamp',.033)
        cpTrace(1,s,[(.804,.649),(.805,.619),(.788,.582),(.751,.554),(.664,.535),
                      (.642,.522),(.61,.497),(.567,.49)],.008,'Lamp',.034)
        cpTrace(1,s,[(.478,.542),(.558,.558),(.626,.571),(.697,.604)],.006,M,.032)
        for x,z in [(.501,.566),(.583,.589),(.677,.61)]:
            p=cpFace(1,s*x,z,.033)
            ell(p,(.031,.012,.017),S,n=16,k=8,power=.75)
            ell(p+V((0,.008,0)),(.023,.008,.012),'Lamp',n=16,k=8)
        # Central trapezoidal radiator opening. Small raised ribs indicate
        # the diamond mesh without hundreds of individual honeycomb cells.
        cpBand(1,s,[(0,.139,.349),(.319,.144,.346),(.414,.149,.316),(.532,.153,.195),
                   (.543,.161,.174)],C,.006,.002)
        cpBand(1,s,[(0,.158,.328),(.298,.162,.326),(.389,.168,.299),(.506,.172,.179)],B,.011,.001)
        for r in range(7):
            z=.166+.023*r
            forward=.491-.016*r
            path=[cpFace(1,s*forward*i/35,z+.006*((i+r)%2),.013) for i in range(36)]
            tube(path,.002,C,5)
        for x in (.053,.218,.36):
            tube([cpFace(1,x*s,.164+j*.012,.012) for j in range(13)],.0029,C,6)
        cpTrace(1,s,[(0,.351),(.312,.348),(.404,.326),(.472,.252),(.551,.165),(.694,.164)],.011,P,.016)
        cpBand(1,s,[(.544,.345,.391),(.616,.212,.407),(.764,.203,.428),
                  (.818,.238,.457),(.828,.392,.437)],C,.015,.002)
        cpBand(1,s,[(.59,.33,.362),(.642,.23,.382),(.768,.228,.408),
                  (.791,.251,.415)],B,.021)
        for j in range(4):
            z=.249+.035*j
            cpTrace(1,s,[(.637-.007*j,z),(.722,z+.009),(.789,z+.022)],.007,C,.028)
        cpTrace(1,s,[(.721,.416),(.737,.473),(.77,.538),(.796,.601)],.006,C,.021)
        cpTrace(1,s,[(0,.111),(.275,.113),(.589,.125),(.78,.117),(.843,.111)],.013,C,.024)
        # Rear lamp recesses wrap into the quarter panel below the window.
        cpBand(-1,s,[(.285,.805,.821),(.356,.764,.841),(.552,.715,.851),
               (.76,.7,.863),(.834,.738,.868),(.85,.79,.824)],C,.009,.006)
        cpBand(-1,s,[(.331,.809,.812),(.469,.773,.832),(.602,.741,.836),
               (.715,.731,.841),(.802,.748,.85),(.838,.793,.834)],'Glass',.017,.007)
        cpTrace(-1,s,[(.319,.812),(.46,.826),(.616,.826),(.75,.836),(.821,.84)],
                .011,'Ruby',.026)
        cpTrace(-1,s,[(.598,.788),(.665,.754),(.759,.75),(.819,.783),(.829,.819)],
                .009,'Ruby',.028)
        for j in range(6):
            x=.605+.026*j
            cpTrace(-1,s,[(x,.782),(x+.026,.812)],.004,'Ruby',.029,2)
        cpTrace(-1,s,[(.465,.797),(.525,.79),(.564,.787)],.005,'Shell',.024)
        cpTrace(-1,s,[(.77,.91),(.742,.879),(.61,.855),(.601,.742),(.689,.678),
                    (.656,.612),(.552,.589),(0,.582)],.0035,B,.0045)
        cpBand(-1,s,[(0,.112,.197),(.503,.105,.183),(.726,.12,.218),
                   (.83,.17,.246),(.844,.204,.229)],C,.014)
        cpBand(-1,s,[(.496,.207,.212),(.696,.228,.251),(.78,.252,.268)],'Ruby',.012)
        cpBand(-1,s,[(.721,.395,.454),(.778,.296,.489),(.829,.335,.544)],C,.011)
        cpTrace(-1,s,[(.754,.393),(.781,.412),(.817,.484)],.008,S,.022)
        cpTrace(-1,s,[(0,.353),(.531,.371),(.695,.446),(.804,.58)],.003,L,.004)
    # Original emblems. The broken arc is embossed in black and satin metal.
    for k,z in [(1,.535),(-1,.765)]:
        p=cpFace(k,0,z,.021)
        disk(p,.068 if k==1 else .052,.018,B,36,'y')
        for s in both:
            a=[.38+i*.112 for i in range(21)]
            tube([p+V((s*.051*sin(t),k*.012,.051*cos(t))) for t in a],.004,S,8)
        tube([p+V((s*.016,k*.013,s*.03)) for s in both],.0045,Y,8)
    label('S M A R T P L A Y',(0,-1.862,.658),.046,S)
    block((0,-1.89,.461),(.502,.068,.112),B,b=.01)
    block((0,-1.926,.461),(.513,.008,.119),C,b=.003)
    label('C U P    /    1 9',(0,-1.930,.459),.066,P)
    # Short single tailpipe, a rolled polished lip and a dark bore.
    p=(-.431,-1.863,.146)
    disk(p,.056,.098,S,30,'y')
    ring((-.431,-1.913,.146),.052,.005,M,34,8,'y')
    disk((-.431,-1.914,.146),.047,.006,B,28,'y')
    ring((-.393,cpFront-.039,.389),.027,.0045,'ButtonRed',22,7,'y')
    rod((-.393,cpFront-.09,.389),(-.393,cpFront-.04,.389),.011,S)

def cupMirrors():
    use('Coachwork')
    for s in both:
        p=V((s*.902,.632,.952))
        tube([(s*.762,.595,.789),(s*.825,.605,.847),
             (s*.87,.614,.894),(s*.909,.632,.932)],.024,C,11,4)
        ell(p,(.092,.063,.063),L,n=30,k=13,power=.75)
        ell(p-V((0,.008,.04)),(.088,.055,.033),C,n=24,k=11,power=.74)
        block((s*.902,.574,.946),(.177,.034,.109),C,(0,0,-s*.16),.015,k=5)
        block((s*.902,.554,.946),(.161,.007,.088),'Mirror',(0,0,-s*.16),.003)
        tube([p+V((s*.089*sin(t),.062*cos(t),-.012)) for t in [.41,.73,1,1.22,1.47]],.004,P,6,3)
