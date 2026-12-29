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
    # The mainplane spans two metres. Sweep the nose and the outboard
    # portion independently to keep the wing clear of a steered tyre.
    def front(which):
        def section(x,u,sign):
            t=abs(x)/.974
            tip=smooth(remap(t,.68,1))
            peak=smooth(remap(t,.1,.53))
            # FIA 2023 Appendix 1, section 21. The slotted region drops
            # towards the shoulder of the tyre and curls up at the tip.
            # The bottom of the central section is above the nose skid.
            up=.019*peak-.059*tip+.027*t**11
            offset,chord,start,lift,gauge,camber=[
                (.0,.282,.159,.026,.011,.007),
                (.226,.16,.196,.035,.0082,.009),
                (.365,.155,.242,.036,.0065,.0065),
                (.501,.145,.286,.027,.006,.006)
            ][which]
            lead=2.997-.260*t**1.21-.021*sin(pi*t)**2
            spread=.905-.207*t**4+.058*sin(pi*t)**2
            height=.848+.13*peak-.508*tip
            return foil(x,lead-offset*spread,spread*chord,.159+up+(start-.159)*height,
                        lift*height,u,sign,gauge,camber)
        return section
    for i,m in enumerate([C,L,C,L]):
        section=front(i)
        blade(m,section,.974,40)
        for s in both:
            if i in [0,3]:
                contour=[V(section(s*(.089+.876*j/32),.02 if i==0 else .982,1))+V((0,0,.0025))
                         for j in range(33)]
                tube(contour,.003 if i==0 else .0063,P if i==0 else Y,9,1,aspect=.86)
            if i:
                for x in [.172,.471,.786,.917]:
                    a,b=V(front(i-1)(s*x,.966,1)),V(section(s*x,.158,-1))
                    rod(a,b,.0051,C,8)
                    disk(b,.005,.003,S,8,'z')
        if i==2:
            for s in both:
                for x in [.632,.82]:
                    a=V(section(x*s,.582,1))
                    tube([a,a+V((0,0,.037)),a+V((.018*s,-.021,.064))],.006,S,8,3)
    for s in both:
        # Narrow triangular foot, outwash slot and returning carbon lip.
        plate=[(2.756,.144),(2.728,.223),(2.694,.297),(2.647,.356),
               (2.536,.398),(2.385,.424),(2.282,.427),(2.279,.358),
               (2.281,.299),(2.303,.266),(2.36,.221),(2.327,.177),
               (2.297,.143),(2.336,.123),(2.614,.116),(2.722,.122)]
        endplate(s*.976,plate,.017,L,.004)
        tube([(s*.977,y,z) for y,z in plate[1:7]],.006,Y,10,5,aspect=1.52)
        tube([(s*.982,y,z) for y,z in plate[11:]+plate[:1]],.011,C,11,4,aspect=1.41)
        tube([(s*.982,2.661,.184,.003),(s*.987,2.524,.213,.012),
              (s*.986,2.412,.241,.011),(s*.978,2.314,.284,.003)],0,C,10,4,aspect=1.03)
        # Dark lower return and external dive plane below the race number.
        rows=[]
        for j in range(24):
            t=j/23
            y=mix(2.653,2.313,t)
            z=.205+.071*t*t
            rows.append([(s*x,y,z+h) for x,h in [(.981,.006),(.993,.003),
                         (.999,.0),(.994,-.006),(.981,-.012)]])
        grid(rows,C,True,True,s<0)
        for y,z in [(2.65,.248),(2.311,.393),(2.42,.158)]:
            disk((s*.984,y,z),.005,.003,S,10)
        # Small foot plates and end fences beneath the upper flaps.
        for x in [.88,.694]:
            p=front(0)(s*x,.72,-1)
            endplate(x*s,[(p[1]+.063,p[2]),(p[1]+.018,.122),
                           (p[1]-.063,.118),(p[1]-.16,.17)],.005,C,.001)
        for j in range(3):
            tube([(s*.985,2.582-.042*j,.235+.007*j),
                  (s*.985,2.559-.042*j,.212+.007*j)],.0032,P,8)

    # The curved upper rear wing spans 1.22 m. A short span beam wing
    # lives between the wheels and runs just above the diffuser throat.
    def rear(which):
        def section(x,u,sign):
            t=abs(x)/.597
            turn=1-sqrt(max(.003,1-t**8))
            y,chord,z,rise,gauge,bow=[
              (-2.075,.338,.643,.139,.016,.022),
              (-2.343,.206,.776,.155,.010,.018),
              (-2.082,.277,.399,.093,.010,.009),
              (-2.215,.172,.475,.065,.007,.008)
            ][which]
            d=.046*t*t+.098*turn if which==0 else (.012*t*t+.008*turn)
            return foil(x,y-.011*t*t,chord*(1-.126*turn),z+d,rise*(1-.32*turn),u,sign,gauge,bow)
        return section
    main,flap,beam,small=[rear(q) for q in range(4)]
    for surface,m,half in [(main,L,.597),(flap,C,.597),(beam,C,.538),(small,C,.527)]:
        blade(m,surface,half,28)
    tube([flap(k*.591/38,.992,1) for k in range(-38,39)],.0064,Y,8,1,aspect=1.28)
    for s in both:
        # The beam wing consists of two separate elements. Bridge the
        # slot at four pickup points, leaving the rest of the gap open.
        for x in [.164,.451]:
            root=V(beam(x*s,.775,1))
            tip=V(small(x*s,.316,-1))
            tunnel=V((0,0,.005))
            tube([root-tunnel,root.lerp(tip,.54),tip+tunnel],.006,C,10,2,aspect=1.62)
            disk(tip+tunnel,.007,.004,S,10,'z')
        # A swan-neck carries the wing clear of the upper engine fairing.
        tube([(s*.082,-1.842,.281,.029),(s*.082,-2.041,.464,.034),
              (s*.078,-2.09,.686,.039),(s*.066,-2.154,.727,.035),
              (s*.061,-2.248,.683,.026)],0,C,14,6,aspect=.447)
        edge=[(-2.053,.456),(-2.056,.64),(-2.087,.762),(-2.137,.812),
              (-2.291,.912),(-2.407,.952),(-2.534,.965),(-2.548,.954),
              (-2.548,.615),(-2.53,.515),(-2.478,.456),(-2.373,.391),
              (-2.318,.384),(-2.188,.389),(-2.094,.412)]
        endplate(s*.599,edge,.018,L,.004)
        tube([(s*.599,y,z) for y,z in edge[2:8]],.0064,P,8,4,aspect=1.22)
        tube([(s*.594,y,z) for y,z in edge[8:]+edge[:1]],.017,C,9,4)
        # Vertical rain lights, endplate louvres and external fasteners.
        block((s*.599,-2.554,.686),(.021,.011,.154),B,b=.005,k=3)
        for j in range(7):
            block((s*.599,-2.561,.629+.019*j),(.013,.004,.009),'Ruby',b=.001)
        for j in range(3):
            endplate(s*.611,[(-2.124-.059*j,.467),(-2.18-.059*j,.475),
                             (-2.207-.059*j,.545),(-2.177-.059*j,.542)],.005,B,.0015)
        for y,z in [(-2.159,.726),(-2.472,.886),(-2.455,.604),(-2.122,.454)]:
            disk((s*.611,y,z),.006,.003,S,10)
        for x in [.14,.447]:
            rod(main(x*s,.941,1),flap(x*s,.331,1),.006,C,9)
        # Rounded returns at the wing tips leave the slot open.
        for u in [.185,.76]:
            a=V(main(.552*s,u,-1))
            b=V(main(.596*s,u,-1))
            tube([a,b,b+V((0,0,-.077))],.014,L,9,4)
    skin([(-2.49,0,.862,.011,.012),(-2.397,0,.855,.026,.022),
          (-2.237,0,.834,.021,.019),(-2.159,0,.801,.013,.011)],C,20,4,.62)
    tube([(0,-2.16,.651),(0,-2.154,.767),(0,-2.191,.821)],.014,C,10,3)
    rod((0,-2.431,.867),(0,-2.482,.887),.007,M,10)
    # Wrap lettering around both faces of the moving plane.
    for sign in [1,-1]:
        v,_,_=parts['Coachwork',P]
        start=len(v)
        label('S M A R T P L A Y',(0,0,0),.154,P,(0,0,0),1.04)
        for i in range(start,len(v)):
            x,y,z=v[i]
            face=V(flap(-x*sign,.57+y/.264,sign))
            v[i]=tuple(face+V((0,.002*sign,.004*sign)))
