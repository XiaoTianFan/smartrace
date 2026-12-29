"""Closed-car door returns, race controls and transmission hardware.
Dimensions are in metres in the vehicle's frame. The handles, air hose and
switches have no animation channels in the lap data and stay in neutral.
"""

def door_cards():
    # Close the space between the inner door skin, sill and corner of the
    # dash. The GT narrows at the side exhaust, inside the outer skin.
    for s in both:
        x=.759 if H else .794
        high=.808 if H else .847
        a=eyey+.483
        block((s*(x+.053),a-.197,high-.283),(.11,1.142,.588),C,b=.032,k=5)
        block((s*(x+.026),a-.218,high-.28),(.068,1.03,.43),'Alcantara',b=.031,k=4)
        tube([(s*(x-.002),a+t,high-.088) for t in [-.746,-.572,-.24,.096,.305]],.011,C,10)
        tube([(s*(x-.004),a+t,high-.093) for t in [-.626,-.572,-.24,.096,.283]],.0027,'Ceramic',8)
        # A small grab strap hangs between the two aluminium inserts.
        t=a+.045
        for y in [t-.099,t+.094]:
            disk((s*(x-.012),y,high-.17),.016,.013,S,15)
            disk((s*(x-.02),y,high-.17),.007,.007,B,7)
        path=spline([(x-.014,t-.104,high-.17),(x-.039,t-.076,high-.189),
                   (x-.074,t-.026,high-.219),(x-.078,t+.026,high-.213),
                   (x-.035,t+.082,high-.189),(x-.014,t+.097,high-.17)],6)
        rows=[[(s*(xx+p),y,z+h) for p,h in [(-.002,-.014),(-.002,.014),
              (.002,.014),(.002,-.014)]] for xx,y,z in path]
        grid(rows,'ButtonRed',True,True,s<0)
        for h in [-.01,.01]:
            tube([(s*(xx-.0024),y,z+h) for xx,y,z in path],.0008,'Shell',5)
        for y in [a-.374,a-.154,a+.166,a+.238]:
            for h in [-.068,-.294]:
                disk((s*(x-.012),y,high+h),.006,.008,'Ceramic',12)
                disk((s*(x-.017),y,high+h),.003,.004,B,6)
        # Tie the side intrusion tube into the dashboard and the rear hoop.
        end=V((s*(x-.037),a+.26,high-.237))
        start=V((s*(x-.045),a-.769,high-.368))
        rod(start,end,.022,'Ceramic' if H else S,20)
        rod(start.lerp(end,.124),start.lerp(end,.736),.034,'Alcantara',18)
        for v in [.144,.681,.711]:
            rod(start.lerp(end,v),start.lerp(end,v+.012),.035,S,20)
        rod(end,end+V((s*.015,.074,-.29)),.025,S,14)
        # Clip both ends into solid fittings, without exposing bright
        # surfaces of the exterior livery in an oblique driver view.
        block(end,(.082,.13,.078),C,b=.015)
        block(start,(.102,.14,.111),C,b=.017)

def shift_lever(q,z):
    # The Cup has a tall mechanical sequential lever. The blue anodised
    # sleeve is a separate turned section over the ball and splined collar.
    x=-.038
    y=steery-.095
    foot=V((x+.035,y+.123,.409))
    block((foot.x,foot.y,.396),(.153,.211,.071),'Ceramic',b=.018,k=4)
    block((foot.x,foot.y,.431),(.132,.173,.014),S,b=.006)
    for s in both:
        for j in both:
            disk((foot.x+s*.056,foot.y+j*.075,.439),.006,.006,B,8,'z')
    boot=[(.435,.052),(.45,.061),(.464,.033),(.472,.042),(.479,.024),
          (.486,.035),(.495,.024),(.504,.029),(.51,.018)]
    lathe((foot.x,foot.y,0),boot,'Alcantara',30,'z')
    top=V((x,y,z+.076))
    bore=V((foot.x,foot.y,.497))
    elbow=V((foot.x-.004,foot.y-.014,.629))
    tube([bore,elbow,(x,y+.028,z+.002),top],.013,S,20,5)
    rod(bore,elbow,.015,C,18)
    for h in [.518,.612]:disk((foot.x,foot.y-(h-.497)*.102,h),.017,.005,S,16,'z')
    lathe((x,y,z+.035),[(-.024,.014),(-.021,.017),(-.012,.018),(-.007,.017),
        (-.005,.019),(.001,.022),(.016,.023),(.057,.021),(.064,.019),
        (.068,.015),(.069,.007),(.0695,.0004)],'Ice',36,'z')
    for h,r in [(.026,.0185),(.041,.0224),(.045,.0225),(.095,.0203)]:
        ring((x,y,z+h),r,.00086,S,36,6,'z')
    label('S',(x,y-.0235,z+.068),.020,'Shell')
    # A Bowden cable disappears under the operator panel.
    tube([bore,(foot.x+.073,foot.y,.492),(.092,q-.223,.475),(.1,q-.102,.517)],.006,C,8,5)
    # Three tactile rotary controls recessed in the lower switch pod.
    for n in range(3):
        a=.009+.078*(n-1);h=z-.132
        disk((a,q-.112,h),.034,.023,B,24,'y')
        disk((a,q-.13,h),.026,.034,C,24,'y')
        ring((a,q-.144,h),.023,.0018,S,28,7,'y')
        for j in range(8):
            r=(j-3.5)*.598
            disk((a+.03*sin(r),q-.126,h+.03*cos(r)),.0017,.004,
                 'Ice' if n==0 and j<3 else 'ButtonRed' if n==0 and j>4 else 'Shell',6,'y')
        block((a,q-.149,h+.008),(.0024,.004,.012),'Shell')
    # Slender separation in the dash between the crash pad and fascia.
    for k,l in [(.17,.564),(.735,.796)]:
        tube([(x,q-.022,z+.011) for x in [k,l]],.006,B,8)
        tube([(x,q-.029,z+.011) for x in [k,l]],.0026,'ButtonRed',8)
    # Scrutineering tab, hinged cutoff and the passenger harness lead.
    block((.341,q-.027,z-.058),(.194,.012,.063),C,b=.004)
    label('CUP  /  19',(.342,q-.034,z-.056),.036,'Shell')
    for s in both:cap(.341+s*.084,q-.034,z-.056,.0035)
    disk((.483,q-.027,z-.074),.017,.022,S,16,'y')
    disk((.483,q-.04,z-.074),.008,.013,B,10,'y')
    tube([(.483,q-.048,z-.074),(.47,q-.067,z-.188),(.441,q-.024,z-.309)],.0045,'Yellow',9,5)

def endurance_hardware(q,z):
    # The driver's air feed has a bell mouth, centre adjustment and
    # hardware on the face of the recessed ventilation grille.
    x=.174
    h=z-.021
    for j in range(8):
        a=TAU*j/8
        def vane(r,b,d):
            return (x+r*cos(a+b),q-.133+d,h+r*sin(a+b))
        grid([[vane(r,b,d) for b,d in [(-.045,-.003),(.21,.005),(.26,.009)]]
              for r in [.007,.017,.024,.038]],S,reverse=True)
    disk((x,q-.136,h),.009,.027,S,20,'y')
    disk((x,q-.151,h),.006,.007,'Ceramic',20,'y')
    ring((x,q-.146,h),.047,.0018,S,36,7,'y')
    for j in range(6):
        ring((x,q-.073-.01*j,h),.046+j*.0007,.0024,C,32,7,'y')
    block((.016,q-.077,z-.013),(.078,.018,.095),S,b=.006,k=5)
    for s in both:
        for t in both:cap(.016+s*.032,q-.088,z-.013+.039*t,.0035)
    tube([(-.008,q-.088,z+.006),(-.006,q-.12,z+.023),
          (.038,q-.12,z+.023),(.041,q-.088,z+.006)],.0035,'ButtonRed',10,5)
    label('CUT',(.016,q-.119,z-.048),.012,'Shell')
    # Rocker bank with a milled alloy surround. Keep the legends forward
    # of the visible face, with a small inset above each switch.
    block((.07,q-.105,z-.119),(.384,.014,.081),'Ceramic',b=.006,k=4)
    for i in range(8):
        x=.07+.044*(i-3.5)
        tube([(x-.011,q-.115,z-.082),(x+.011,q-.115,z-.082)],.0017,
             'ButtonRed' if i==4 else 'Shell' if i in (0,3,6) else B,7)
    # Small series plate and ventilation intake over the passenger shelf.
    block((.409,q-.024,z-.011),(.196,.008,.065),C,b=.003)
    block((.314,q-.029,z-.011),(.009,.002,.052),Y)
    label('GT   64',(.407,q-.029,z-.009),.044,'Shell')
    for x in [.328,.491]:cap(x,q-.03,z-.012,.004)
    # Reinforced connection of the tunnel to the lower fascia.
    for s in both:
        tube([(.066+s*.137,q-.117,z-.17),(.066+s*.139,q-.165,.558),
              (.066+s*.14,q-.478,.501)],.008,C,10,4)
    n=V((0,-sin(.17),cos(.17)))
    def surface(x,y,h=0):
        return V((x,y,.5374+(y-q+.319)*math.tan(.17)))+n*h
    # The two thumb wheels and the switches sit in a satin face plate.
    block(surface(.066,q-.319,.002),(.257,.357,.005),S,(.17,0,0),.002)
    for i in range(3):
        for j in range(4):
            x=.066+(i-1)*.077
            y=q-.195-.077*j
            p=surface(x,y,.005)
            key=('FAN','MAP','IGN','MAIN','PIT','PUMP','WET','AUX','DATA','RAD','TC','ABS')[j*3+i]
            mat=['Yellow','Ice','ButtonRed'][i] if j<2 else 'Shell' if j==2 else S
            if j==0 or (j==1 and i==0):
                tube([surface(x-.033,y+.032,.006),surface(x+.033,y+.032,.006),
                      surface(x+.033,y-.032,.006),surface(x-.033,y-.032,.006),
                      surface(x-.033,y+.032,.006)],.0017,mat,7)
            rod(p,p+n*.008,.024,B,18)
            if j<2:
                rod(p+n*.006,p+n*.018,.015,C,22)
                rod(p+n*.017,p+n*.02,.012,mat,19)
                if i==0 and j==1:
                    for k in both:
                        block(surface(x+k*.024,y,.016),(.007,.067,.018),'ButtonRed',(.17,0,0),.002)
                    tube([surface(x-.025,y+.024,.02),surface(x-.021,y+.024,.034),
                          surface(x+.021,y+.024,.034),surface(x+.025,y+.024,.02)],.005,'ButtonRed',10,5)
            else:
                d=.45*(i-1)+.41*(j-3)
                rod(p+n*.008,p+n*.023,.018,C,24)
                rod(p+n*.021,p+n*.024,.016,S,24)
                rod(p+n*.025,p+n*.025+V((.013*sin(d),.013*cos(d),.0022)),.002,'Shell',7)
            label(key,surface(x,y-.027,.006),.009,'Shell',(.17,0,0))
    for side in both:
        for j in [-1,0,1]:
            disk(surface(.066+.119*side,q-.319+j*.162,.005),.0036,.005,B,7,'z')
    # Coiled team radio cord from the tunnel to the switch loom.
    path=[(.189,q-.118,.608),(.196,q-.146,.576)]
    for i in range(143):
        t=i/142
        path.append((.198+.007*cos(28*pi*t),q-.161-.23*t,.567-.041*t+.007*sin(28*pi*t)))
    path.append((.209,q-.438,.509))
    tube(path,.0026,B,7,2)
