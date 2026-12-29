"""Exterior driver and a separate, light steering assembly for high viewpoints.
The helmet uses different horizontal sections from chin bar to crown. Keep the
visor seal on the shell and all hard points clear of the halo and roof.
Executed in the vehicle definition's coordinate system.
"""

def occupant():
    joint('Exterior')
    cx=eyex;cy=eyey-(.096 if F else .034);cz=eyez-(.032 if F else .031)
    def at(x,y,z): return (cx+x,cy+y,cz+z)
    # Center Z, longitudinal shift, half-width, longitudinal radius, power.
    shell=[
       (-.148,.032,.103,.120,.64),(-.136,.035,.119,.141,.63),
       (-.112,.031,.126,.159,.67),(-.076,.026,.132,.165,.77),
       (-.052,.018,.135,.166,.80),(-.026,.010,.138,.161,.82),
       (.036,.004,.139,.155,.88),(.072,-.005,.132,.149,.93),
       (.115,-.012,.108,.123,.96),(.145,-.014,.073,.085,1),
       (.161,-.015,.04,.047,1),(.166,-.016,.009,.010,1)]
    # Evaluate the true section at a specific height for conformal detailing.
    def surface(z,a,offset=0):
        for first,second in zip(shell,shell[1:]):
            if z<=second[0]:break
        t=remap(z,first[0],second[0])
        dz,y,w,h,ex=[mix(p,q,t) for p,q in zip(first,second)]
        return at((w+offset)*sgn(sin(a),ex),y+(h+offset)*sgn(cos(a),ex),dz)
    grid([[surface(row[0],j*pi/24) for j in range(48)] for row in shell],'Shell',True,True,True)
    def band(material,a1,a2,z1,z2,offset=.003,res=40,rows=5):
        path=[]
        for i in range(rows):
            section=[]
            for j in range(res+1):
                a=mix(a1,a2,j/res)
                lo,hi=(f(a) if callable(f) else f for f in (z1,z2))
                z=mix(lo,hi,i/(rows-1))
                section.append(surface(z,a,offset))
            path.append(section)
        grid(path,material,reverse=True)
    def arc(material,z,thick,ofs=.003):
        band(material,-pi,pi,z,lambda a:z(a)+thick,ofs,64,3)
    # Neck seal and original two-colour speed lines. Crown chevrons follow the curvature.
    arc('Alcantara',lambda a:-.148,.017)
    arc(L,lambda a:-.123+.016*cos(a*2),.026)
    arc(Y,lambda a:-.096+.016*cos(a*2),.007)
    band(L,-pi,pi,lambda a:.063+.021*cos(a),.148,.002,64,10)
    arc(Y,lambda a:.075+.021*cos(a),.012,.005)
    for s in both:
        aa=sorted([s*.12,s*.43])
        band(P,*aa,.094,.162,.005,9,8)
        aa=sorted([s*1.25,s*2.91])
        band(Y,*aa,lambda a:-.066-.011*cos(a*3), lambda a:-.043-.044*cos(a*3),.005,21)
    def low(a):return -.024+.026*(abs(a)/1.44)**3
    def high(a):return .063-.012*(abs(a)/1.44)**4
    band('Void',-1.55,1.55,lambda a:low(a)-.009,lambda a:high(a)+.009,.005)
    band('Visor',-1.52,1.52,low,high,.008,46,6)
    band('Carbon',-1.48,1.48,lambda a:high(a)-.01,lambda a:high(a)+.009,.011,39,3)
    band(P,-1.46,1.46,lambda a:high(a)+.007,lambda a:high(a)+.009,.012,38,2)
    # Rotary pivots, ear ports and radio hose.
    for s in both:
        for x,r,material in [(.14,.026,B),(.148,.017,M),(.153,.009,C)]:
            disk(at(s*x,.019,.023),r,.009,material,20)
        for x,r,material in [(.135,.015,S),(.142,.009,B)]:
            disk(at(s*x,-.045,-.075),r,.009,material,14)
        tube([at(s*.136,-.047,-.072),at(s*.147,-.059,-.11),at(s*.149,-.081,-.173)],.006,C,7,4)
        for a in [.21,.36,.51]:
            aa=sorted([s*a,s*(a+.068)])
            band(B,*aa,-.068,-.049,.004,4,3)
        # Raised top cooling scoop and the dark opening at the forward edge.
        ell(at(s*.055,.038,.143),(.022,.054,.013),Y,(-.24,-s*.24,0),n=14,k=6)
        ell(at(s*.055,.078,.132),(.016,.008,.006),B,n=12,k=6)
    # Head surround, seat, shoulders and HANS yoke. The high sides of the
    # headrest taper away toward the wrists.
    bottom=cz-.208
    block((cx,cy-.127,bottom-.075),(.433,.138,.388),C,(-.18,0,0),.058,5)
    block((cx,cy-.135,bottom+.125),(.317,.101,.173),'Alcantara',(-.13,0,0),.04,5)
    ell(at(0,.033,-.246),(.228,.159,.103),'Suit',n=28,k=12,power=.71)
    ell(at(0,-.002,-.161),(.117,.118,.064),B,n=20,k=9)
    for s in both:
        tube([(*at(s*.15,-.139,-.116),.055),(*at(s*.187,-.071,-.11),.056),
             (*at(s*.191,.068,-.132),.045),(*at(s*.21,.135,-.201),.035)],0,'Alcantara',12,5)
        tube([at(s*.12,-.052,-.184),at(s*.133,.053,-.156),at(s*.126,.147,-.18),at(s*.111,.192,-.25)],.025,Y,10,6,aspect=.48)
        tube([at(s*.159,.061,-.191),at(s*.201,.118,-.226),(cx+s*.21,cy+.186,steerz-.122),
              (cx+s*.159,steery-.04,steerz-.014)],.047,'Suit',14,6)
        tube([at(s*.168,.057,-.149),at(s*.222,.136,-.183),(cx+s*.232,cy+.187,steerz-.087)],.006,P,6,5)
    # Outside the car the rim shares each wheel's silhouette and pivot.
    # The screen stays on the car on both fixed-dash vehicles.
    joint('RimOutside',(eyex,steery,steerz),'Exterior',(radians(-13),0,0)).scale=(rimScale,)*3
    if F:
        block((0,0,0),(.243,.036,.132),C,b=.014)
    elif H:
        ring((0,0,0),.154,.018,'Alcantara',56,9,'y')
        block((0,0,-.009),(.298,.027,.062),C,b=.011)
        block((0,0,-.082),(.044,.024,.142),C,b=.009)
        tube([(.154*sin(i/20),0,.154*cos(i/20)) for i in range(-6,7)],.019,Y,9)
    else:
        block((0,0,-.013),(.254,.035,.081),C,b=.015)
        for s in both:
            block((s*.11,0,.0),(.052,.036,.133),C,b=.015)
    if not F:
        use('Exterior')
        block((eyex,steery+.128,steerz+(.038 if H else .066)),
              (.206,.082,.127),C,(-.24,0,0),.016)
        use('RimOutside')
    for s in both:
        if not H:tube([(s*.079,0,.049),(s*.135,0,.084),(s*.154,0,.011),(s*.131,0,-.079),(s*.085,0,-.049)],.018,'Alcantara',10,6)
        ell((s*.155,-.017,0),(.041,.052,.062),'Leather',n=18,k=10,power=.71)
        tube([(s*.135,-.048,-.018),(s*.166,-.056,-.01),(s*.191,-.031,0)],.006,Y,8,5)
    use('Exterior')
