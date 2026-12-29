"""Loft the single-seater's slotted wings, roll hoop and intake in body space.
The curves below are design stations (metres), independent of the physics.
Positive Y is the leading edge. The short radial section at each tip rolls up
into the endplate. This module uses the coachwork materials from cars.py.
"""

def blade(material, section, span, res=18):
    # Cosine-spaced chord samples concentrate points at the nose. The sharp
    # trailing edge has a small physical thickness, avoiding coplanar faces.
    rows=[]
    for i in range(-res,res+1):
        t=i/res
        rows.append([section(span*t,.5-.5*cos(pi*n/13),sign)
                     for sign in [1,-1]
                     for n in (range(14) if sign>0 else range(13,0,-1))])
    grid(rows,material,True,True)

def foil(x,lead,chord,base,rise,u,sign,thickness,camber):
    h=(.297*sqrt(u)-.126*u-.352*u*u+.284*u**3-.101*u**4)*10
    if u==1:h=.075
    return (x,lead-u*chord,base+rise*u-4*camber*u*(1-u)+sign*thickness*h)

def endplate(x,outline,thickness,material,rad=.003):
    n=len(outline)
    verts=[(x+offset,y,z) for offset in [-thickness/2,thickness/2] for y,z in outline]
    faces=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    mesh(verts,faces,material,False,rad,3,True)

def aero():
    def plane(index):
        def section(x,u,sign):
            f=abs(x)/.916
            # Sweep the leading edge back, then reduce the chord behind
            # the tips. There is room for the forward-turned front tyres.
            tip=smooth(remap(f,.62,.998))
            root=smooth(remap(f,.02,.46))
            sweep=.128*f**1.7+.016*sin(f*pi)**2
            pinch=1-.104*f*f-.125*tip
            drop=1-.39*tip
            dish=.017*root-.027*tip+.044*f**8
            lead,chord,z,rise,thickness,bow=[
               (0,.215,.085,.041,.014,.008),
               (.176,.129,.132,.046,.008,.006),
               (.277,.117,.181,.049,.007,.007),
               (.368,.109,.231,.051,.007,.005)
            ][index]
            return foil(x,2.453-sweep-lead*pinch,chord*pinch,
                        .085+(z-.085)*drop+dish,rise*drop,u,sign,thickness,bow)
        return section
    for index,paint in enumerate([C,L,L,Y]):
        sec=plane(index)
        blade(paint,sec,.916,30)
        if index==3:
            # Narrow carbon Gurney flap across each trailing lip.
            for s in both:
                tube([V(sec(s*(.099+.806*j/25),1,1))+V((0,0,.003)) for j in range(26)],.004,C,7,1,aspect=.58)
        if index==0:
            tube([sec(k*.914/24,.015,1) for k in range(-24,25)],.0034,P,7)
        else:
            for s in both:
                for width in [.234,.587,.801]:
                    a=V(plane(index-1)(s*width,.923,-1))
                    b=V(sec(s*width,.157,1))
                    tube([a,b],.006,C,8,aspect=.56)
                    disk(b,.005,.002,S,8,'z')
    for s in both:
        side=s*.918
        # Swept foot, outwash blade and radiused trailing notch.
        edge=[(2.348,.093),(2.346,.124),(2.333,.162),(2.316,.182),
              (2.245,.225),(2.16,.266),(2.084,.28),(2.008,.277),
              (1.971,.258),(1.976,.218),(2.014,.174),(2.047,.093),
              (2.12,.073),(2.255,.065),(2.328,.072)]
        endplate(side,edge,.018,L)
        tube([(side,y,z) for y,z in edge[2:9]],.007,Y,9,4,aspect=1.39)
        tube([(side,y,z) for y,z in edge[11:]+edge[:2]],.012,C,9,4,aspect=1.79)
        tube([(s*.925,2.304,.113,.002),(s*.943,2.199,.143,.009),
              (s*.943,2.078,.166,.011),(s*.922,2.03,.177,.003)],.01,C,10,4,aspect=2.49)
        for i in range(3):
            tube([(s*.928,2.218-.043*i,.191+.015*i),(s*.928,2.19-.043*i,.162+.012*i)],.005,P,8)
        for y,z in [(2.307,.113),(2.042,.239),(2.081,.122)]:
            disk((s*.928,y,z),.006,.002,S,12)

    def rear(index):
        def section(x,u,sign):
            t=abs(x)/.517
            turn=1-sqrt(max(.008,1-t**6))
            lead,chord,z,rise,gauge,camber=[
                (-1.802,.264,.67,.128,.015,.018),
                (-1.999,.176,.785,.14,.011,.012),
                (-1.811,.288,.479,.055,.013,.011)
            ][index]
            return foil(x,lead-.025*t**2,chord*(1-.17*turn),
                        z+.023*t*t+(.074 if index!=1 else .03)*turn,
                        rise*(1-.13*turn),u,sign,gauge,camber)
        return section
    main,flap,beam=[rear(i) for i in range(3)]
    for sec,finish in [(main,C),(flap,L),(beam,C)]:
        blade(finish,sec,.517,24)
    tube([flap(k*.517/24,.99,1) for k in range(-24,25)],.008,Y,9,1,aspect=1.25)
    for s in both:
        side=s*.518
        edge=[(-1.797,.628),(-1.795,.739),(-1.819,.796),(-1.864,.858),
              (-1.967,.939),(-2.045,.973),(-2.142,.978),(-2.179,.962),
              (-2.176,.836),(-2.156,.79),(-2.15,.673),(-2.138,.557),
              (-2.083,.51),(-1.949,.497),(-1.872,.522),(-1.834,.557)]
        endplate(side,edge,.024,L)
        tube([(side,y,z) for y,z in edge[2:8]],.008,Y,10,4,aspect=1.61)
        tube([(side,y,z) for y,z in edge[10:]],.016,C,9,3)
        for i in range(4):
            y=-1.909-.041*i
            tube([(s*.53,y+.024,.546,.004),(s*.53,y,.605,.009),
                  (s*.53,y-.011,.656,.002)],.006,B,8,3)
        for y,z in [(-1.865,.773),(-2.102,.914),(-2.084,.639),(-2.122,.792)]:
            disk((s*.532,y,z),.007,.004,S,12)
        for offset in [.139,.367]:
            x=s*offset
            rod(main(x,.931,1),flap(x,.257,1),.007,C,8)
        # Swan necks and strakes underneath the main plane.
        tube([(s*.087,-1.63,.303,.039),(s*.113,-1.802,.574,.034),
              (s*.104,-1.861,.693,.027),(s*.104,-1.974,.733,.018)],.03,C,12,6,aspect=.54)
        for i in range(3):
            x=s*(.217+.117*i)
            endplate(x,[(-1.889,.514),(-2.124,.554),(-2.076,.446),(-2.005,.434)],.006,C,.0015)
    # Centre slot adjuster with a narrower sliding piston.
    skin([(-2.06,0,.83,.014,.014),(-1.99,0,.846,.026,.02),
          (-1.859,0,.838,.021,.018),(-1.828,0,.82,.011,.011)],C,18,4,.65)
    tube([(0,-1.856,.692),(0,-1.835,.765),(0,-1.868,.831)],.014,C,10,3)
    rod((0,-2.008,.833),(0,-2.101,.881),.006,M)
    # Shape brand lettering to the actual curved upper and lower flap faces.
    for sign in [1,-1]:
        v,_,_=parts['Coachwork',P]
        start=len(v)
        label('S M A R T P L A Y',(0,0,0),.135,P,(0,0,0),.95)
        for i in range(start,len(v)):
            x,y,z=v[i]
            face=V(flap(-x*sign,.55+y/.222,sign))
            v[i]=tuple(face+V((0,.0024*sign,.003*sign)))

def intake():
    # Oval inlet formed from sections that turn back into the duct.
    skin([(-1.77,0,.488,.027,.045),(-1.388,0,.658,.086,.113),
          (-1.026,0,.842,.139,.19),(-.789,0,.951,.164,.224),
          (-.634,0,1.034,.141,.158),(-.592,0,1.078,.127,.099)],L,40,6,.76)
    # A thin vertical fin blends the plenum into the rear body.
    endplate(0,[(-1.716,.507),(-1.39,.864),(-.967,1.06),(-.747,1.14),
                (-.869,.796),(-1.38,.569)],.026,L,.006)
    def section(y,z,w,h):
        return [(w*sgn(cos(a),.79),y-.021*max(0,sin(a)),z+h*sgn(sin(a),.86))
                for a in [TAU*i/44 for i in range(44)]]
    stations=[(-1.21,.863,.036,.046),(-.994,.993,.084,.079),
              (-.796,1.119,.119,.102),(-.638,1.149,.137,.109),
              (-.582,1.151,.131,.098),(-.556,1.152,.122,.093),
              (-.551,1.152,.111,.081),(-.562,1.152,.104,.074)]
    grid([section(*p) for p in spline(stations,4)],Y,True,False,True)
    grid([section(*p) for p in [stations[-1],(-.58,1.152,.098,.07),(-.595,1.15,.091,.065)]],B,True,False,True)
    ell((0,-.59,1.15),(.097,.008,.071),B,n=36,k=10,power=.7)
    for s in both:
        tube([(s*.057,-.569,1.082),(s*.04,-.574,1.149),(s*.026,-.591,1.228)],.005,C,8,4)
    rod((0,-.703,1.226),(0,-.727,1.298),.018,C,14)
    block((0,-.731,1.303),(.257,.065,.035),Y,b=.014,k=5)
    for s in both:
        disk((s*.087,-.698,1.303),.014,.008,B,18,'y')
        disk((s*.087,-.692,1.303),.009,.006,'Glass',16,'y')
    tube([(-.054,-.899,1.019,.007),(-.054,-.927,1.186,.002)],.004,C,8)
