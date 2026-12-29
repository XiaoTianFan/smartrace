"""Short-wheelbase hatchback, with separate closed-cockpit trim."""
def saloon():
    nose=A+(.826);tail=-A-(.692)
    sill=.105
    # Body stations control front taper, shoulder, belt line and surface crown.
    stations=[(tail,.802,.797,.761),(tail+.123,.863,.846,.803),(-1.21,.886,.839,.807),(-.61,.842,.828,.804),(.28,.832,.852,.787),(.75,.856,.821,.767),(1.31,.887,.773,.706),(1.78,.859,.69,.64),(nose-.059,.793,.599,.597),(nose,.687,.541,.554)]
    def query(y):
        for j in range(1,len(stations)):
            a,b=stations[j-1],stations[j]
            if b[0]>=y:
                t=remap(y,a[0],b[0]);aa=stations[max(0,j-2)];bb=stations[min(j+1,len(stations)-1)]
                return tuple(a[q]+t*(b[q]-a[q])+t*(1-t)*.5*((a[q]-aa[q]-(b[q]-a[q]))*(1-t)-(bb[q]-b[q]-(b[q]-a[q]))*t) for q in [1,2,3])
        return stations[-1][1:]
    rr=R+.046
    # Skins are cut around actual wheel paths. The underside follows the seal.
    ys=sorted(set([mix(tail,nose,i/110) for i in range(111)]+[q*A+rr*sin(j*pi/60) for q in both for j in range(-30,31)]))
    for s in both:
        rows=[];inner=[]
        for y in ys:
            w0,sh,crown=query(y);e=abs(abs(y)-A)
            arch=R+sqrt(max(0,rr*rr-e*e)) if e<=rr else mix(R,sill,smooth(remap(e,rr,rr+.061)))
            sh=max(sh,arch+.05)
            arc=exp(-((e/.51)**4))
            widths=[(.0,crown),(.24,crown-.005),(.459,crown-.018),(.598,crown+.3*(sh-crown)),(.711,sh-.023),(.825,sh+.012),(.904,sh+.006),(.961,sh-.024),(.985,sh-.041),(.996,mix(arch,sh,.741)),(1,mix(arch,sh,.64)),(.985,mix(arch,sh,.52)),(.966,mix(arch,sh,.28)),(.975,arch+.038),(.998,arch+.012),(.997,arch),(.953,arch-.002)]
            rows.append([(s*w0*x,y,z) for x,z in widths])
            inner.append([(s*w0*.953,y,arch-.002),(s*(w0-.305),y,arch-.033)])
        # Keep the front clip visible from inside without a painted surface
        # spanning the footwell and intersecting the driver's knees.
        joint('Exterior')
        grid(rows,L,reverse=s<0)
        # Close the full outline at each end. The sculpted bumpers, lights
        # and intake overlap these caps, including the raised hatch belt line.
        for end,k in [(rows[0],-1),(rows[-1],1)]:
            pts=[*end,(0,end[0][1],sill-.002)]
            face=list(range(len(pts)))
            mesh(pts,[face if k==s else face[::-1]],L,False)
        joint('Interior')
        grid([row for row in rows if row[0][1]>(.70)],L,reverse=s<0)
        use('Coachwork')
        grid(inner,B,reverse=s>0)
        for ax in both:
            points=[]
            for j in range(47):
                a=pi*j/46
                y=ax*A+rr*cos(a)
                points.append((s*query(y)[0],y,R+rr*sin(a)+.012))
            tube(points,.011,C,9)
            for a in [-1.2,-.71,-.32,0,.32,.71,1.2]:
                y=ax*A+rr*sin(a);z=R+rr*cos(a)
                disk((s*(query(y)[0]+.006),y,z+.018),.008,.007,S,8)
        y1=-A+rr+.075;y2=A-rr-.075
        block((s*(X-.08),0,.108),(.192,y2-y1+.046,.072),C,b=.024)
        tube([(s*(X+.001),y1,.13),(s*(X+.013),0,.097),(s*(X+.004),y2,.122)],.012,Y,8,8)
        # Recessed doors, sill inlets and rear brake intake.
        for y in [-.812,.426]:
            tube([(s*query(y)[0]*.963,y,.735),(s*query(y)[0]*.994,y,.581),(s*query(y-.012)[0]*.981,y-.012,.446),(s*query(y-.032)[0]*.975,y-.032,.211)],.004,B,7,4)
        y=-.621;block((s*(query(y)[0]*.99),y,.669),(.026,.171,.033),C,b=.012)
        # Engine lid louvers, inner flow vanes and hood latches.
        for j in range(6):
            y=A+.135-.047*j;z=query(y)[2]
            block((s*(.363),y,z-.007),(.188,.031,.017),C,(.11,s*.034,0),.005)
        tube([(s*(query(y)[0]*.586),y,query(y)[2]+.33*(query(y)[1]-query(y)[2])+.004) for y in [mix(.74,nose-.14,i/31) for i in range(32)]],.003,C,7)
        for y in [.89,nose-.278]:
            disk((s*.259,y,query(y)[2]+.002),.026,.007,S,16,'z')
    block((0,0,.119),(X*1.17,wb+.874,.095),B,b=.035)
    # Rounded front fascia with contoured headlight bezels, individual DRL projectors,
    # deep radiator grilles and a thin splitter.
    skin([(nose-.401,0,.326,X*.87,.209),(nose-.225,0,.316,X*.943,.228),(nose-.037,0,.314,X*.849,.196),(nose+.005,0,.303,X*.737,.173)],L,52,5,.41)
    skin([(nose-.565,0,.091,X*.984,.039),(nose-.165,0,.081,X*1.01,.032),(nose+.052,0,.08,X*.913,.027),(nose+.143,0,.074,X*.45,.026)],C,32,4,.32)
    ell((0,nose+.008,.302),(.492,.043,.154),B,n=36,k=16,power=.46)
    tube([(.495*sgn(cos(a*pi/32),.49),nose+.039,.304+.156*sgn(sin(a*pi/32),.49)) for a in range(64)],.008,C,9,1,True)
    for i in range(-10,11):
        block((0,nose+.055,.30+i*.011),(.862,.007,.004),S,b=0)
    for s in both:
        ell((s*.658,nose-.031,.236),(.161,.055,.113),B,power=.54)
        for j in range(3):block((s*.656,nose+.017,.172+.061*j),(.25,.023,.014),C,(0,s*.066,0),.003)
        # Projector lenses sit inside a swept band that turns up over the fender.
        points=[(.449,.034,.048,.006),(.491,.003,.069,.039),(.563,.004,.078,.056),(.661,.012,.081,.067),(.744,.065,.11,.053),(.806,.159,.14,.034),(.842,.24,.161,.007)]
        rows=[]
        for x,d,z,h in spline(points,6):
            rows.append([(s*x,nose+.027-d-.054*(1-cos(a*pi/15))-.048*sin(a*pi/15),.43+z+h*sin(a*pi/15)) for a in range(30)])
        grid(rows,'Glass',True,True,s<0)
        for j in range(3):
            x,d,z,h=points[2+j]
            disk((s*x,nose+.024-d,.421+z),.025,.021,S,24,'y')
            disk((s*x,nose+.035-d,.421+z),.016,.006,'Lamp',21,'y')
        tube([(s*x,nose+.013-d,.43+z+.47*h) for x,d,z,h in points[1:-1]],.007,'Lamp',10,6)
        for j in range(2):
            block((s*(X-.041),nose-.237,.206+j*.112),(.089,.333,.017),C,(-.182,0,s*.104),.003)
    # Wide rear haunches, rear valance, floating lamps, rainlight and split exhaust.
    skin([(tail-.018,0,.443,X*.79,.221),(tail+.071,0,.434,X*.94,.255),(tail+.21,0,.405,X*.96,.242),(tail+.42,0,.371,X*.89,.215)],L,40,6,.31)
    block((0,tail-.005,.236),(X*1.69,.186,.231),C,b=.063)
    block((0,tail-.088,.171),(X*1.44,.171,.146),B,b=.026)
    block((0,tail-.17,.121),(X*1.49,.314,.022),C,(.107,0,0),.01)
    block((0,tail-.083,.335),(1.216,.04,.025),B,b=.008)
    for n in range(-4,5):block((n*.14,tail-.082,.155),(.016,.471,.144),C,(.14,0,0))
    block((0,tail-.113,.317),(.119,.022,.065),'Ruby')
    for s in both:
        block((s*X*.623,tail-.022,.645),(.43,.085,.124),'Glass',(0,-s*.083,-s*.081),.039,5)
        for j in range(2):
            tube([(s*x,tail-.073+(x-.5)*.06,(.61)+.051*j+(x-.36)*.092) for x in [.395,.457,.655,.764]],.014,'Ruby',12,4)
        lathe((s*.716,tail-.132,.253),[(-.05,.059),(-.052,.071),(.205,.071),(.205,.059)],M,36,'y')
        disk((s*.716,tail-.14,.253),.06,.016,B,24,'y')
    label('S M A R T P L A Y',(0,tail-.03,.565),.059,P)
    block((0,tail-.039,.421),(.401,.012,.092),B,b=.005)
    label('CIRCUIT   LAB',(0,tail-.047,.423),.052,'Shell')
    for s in both:
        rod((s*.169,tail-.142,.18),(s*.291,tail-.257,.127),.011,S,8)
    for x in [.284,.304,.324]:
        block((x,tail-.036,.454),(.011,.012,.084),Y,(0,.235,0),.003)
    # Wrap-around cabin. Separate exterior glass avoids looking through a second opaque shell.
    windshield=.921
    roofFront=.162;roofRear=-1.421
    rearFoot=-1.832
    top=1.382
    roofW=X*(.794)
    canopy(windshield,roofFront,roofRear,rearFoot,top,roofW)
    # Big rear aerofoil. Uprights carry straight into the deck.
    use('Coachwork')
    wingZ=1.314;wingY=tail-.032
    for s in both:
        base=(s*.514,roofRear-.031,top-.017)
        tube([base,(s*.511,roofRear-.242,top+.03),(s*.509,wingY+.107,wingZ+.04),(s*.508,wingY,wingZ)],.035,C,10,5,aspect=.41)
        block((s*(X-.072),wingY,wingZ-.021),(.025,.333,.222),L,(.16,0,0),.011)
        block((s*(X-.072),wingY,wingZ+.079),(.03,.331,.027),Y,(.16,0,0))
        tube([(s*(X*.737),.301,.81),(s*(X*.96),.238,.886),(s*(X+.027),.196,.933)],.026,C,10,5)
        ell((s*(X+.034),.227,.949),(.137,.11,.072),L,power=.76)
        block((s*(X+.033),.121,.945),(.229,.03,.102),C,(0,0,-s*.208),.013)
        block((s*(X+.029),.104,.945),(.208,.009,.084),'Mirror',(0,0,-s*.208),.004)
    wing(0,wingY,wingZ,2*X-.14,.283,.028,C,0,.013,-.029)
    wing(0,wingY-.109,wingZ+.041,2*X-.14,.066,.012,Y)
    closed_interior(windshield)
