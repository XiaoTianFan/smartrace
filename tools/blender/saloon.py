"""Closed shells and cockpit trim, executed by cars.py with its car profile."""
def saloon():
    nose=A+(.826 if H else 1.026);tail=-A-(.692 if H else .939)
    sill=.105
    # Body stations control front taper, shoulder, belt line and surface crown.
    stations=([ (tail,.802,.797,.761),(tail+.123,.863,.846,.803),(-1.21,.886,.839,.807),(-.61,.842,.828,.804),(.28,.832,.852,.787),(.75,.856,.821,.767),(1.31,.887,.773,.706),(1.78,.859,.69,.64),(nose-.059,.793,.599,.597),(nose,.687,.541,.554)] if H else
    [(tail,.825,.704,.682),(tail+.142,.932,.788,.739),(-1.57,.97,.83,.757),(-1.31,.968,.851,.789),(-.66,.903,.781,.771),(.13,.889,.785,.769),(.739,.917,.776,.761),(1.35,.972,.844,.681),(1.74,.961,.767,.642),(2.063,.922,.661,.594),(nose-.067,.808,.546,.51),(nose,.725,.46,.479)])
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
        joint('Interior')
        grid([row for row in rows if row[0][1]>(.70 if H else .48)],L,reverse=s<0)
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
        for y in [-.812 if H else -.857,.426 if H else .66]:
            tube([(s*query(y)[0]*.963,y,.735),(s*query(y)[0]*.994,y,.581),(s*query(y-.012)[0]*.981,y-.012,.446),(s*query(y-.032)[0]*.975,y-.032,.211)],.004,B,7,4)
        y=-.621;block((s*(query(y)[0]*.99),y,.669),(.026,.171,.033),C,b=.012)
        if not H:
            for j in range(4):
                y=.642-j*.047
                block((s*(query(y)[0]*.989),y,.531),(.039,.019,.196),B,(-.34,0,0),.009)
        # Engine lid louvers, inner flow vanes and hood latches.
        for j in range(6):
            y=A+.135-.047*j;z=query(y)[2]
            block((s*(.363 if H else .334),y,z-.007),(.188,.031,.017),C,(.11,s*.034,0),.005)
        tube([(s*(query(y)[0]*.586),y,query(y)[2]+.33*(query(y)[1]-query(y)[2])+.004) for y in [mix(.74,nose-.14,i/31) for i in range(32)]],.003,C,7)
        for y in [.89,nose-.278]:
            disk((s*.259,y,query(y)[2]+.002),.026,.007,S,16,'z')
    block((0,0,.119),(X*1.17,wb+.874,.095),B,b=.035)
    # Rounded front fascia with contoured headlight bezels, individual DRL projectors,
    # deep radiator grilles and a thin splitter.
    skin([(nose-.401,0,.326,X*.87,.209),(nose-.225,0,.316,X*.943,.228),(nose-.037,0,.314,X*.849,.196),(nose+.005,0,.303,X*.737,.173)],L,52,5,.41)
    skin([(nose-.565,0,.091,X*.984,.039),(nose-.165,0,.081,X*1.01,.032),(nose+.052,0,.08,X*.913,.027),(nose+.143,0,.074,X*.45,.026)],C,32,4,.32)
    ell((0,nose+.008,.302),(.492,.043,.154),B,n=36,k=16,power=.46)
    for i in range(-10,11):
        if H:block((0,nose+.048,.30+i*.011),(.862,.007,.004),S,b=0)
        else:block((i*.043,nose+.046,.305),(.011,.014,.25-.027*(i/10)**6),S,(0,-i*.012,0),.003)
    for s in both:
        ell((s*.658,nose-.031,.236),(.161,.055,.113),B,power=.54)
        for j in range(3):block((s*.656,nose+.017,.172+.061*j),(.25,.023,.014),C,(0,s*.066,0),.003)
        # Projector lenses sit inside a swept band that turns up over the fender.
        points=[(.449,.034,.048,.006),(.491,.003,.069,.039),(.563,.004,.078,.056),(.661,.012,.081,.067),(.744,.065,.11,.053),(.806,.159,.14,.034),(.842,.24,.161,.007)] if H else [(.463,.018,.029,.004),(.519,-.006,.034,.034),(.598,-.012,.057,.052),(.71,.013,.074,.06),(.8,.072,.088,.048),(.863,.182,.125,.026),(.866,.288,.151,.004)]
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
    for n in range(-4,5):block((n*.14,tail-.082,.155),(.016,.471,.144),C,(.14,0,0))
    block((0,tail-.113,.317),(.119,.022,.065),'Ruby')
    for s in both:
        block((s*X*.623,tail-.022,.59 if not H else .645),(.43,.085,.124),'Glass',(0,-s*.083,-s*.081),.039,5)
        for j in range(2):
            tube([(s*x,tail-.073+(x-.5)*.06,(.555 if not H else .61)+.051*j+(x-.36)*.092) for x in [.395,.457,.655,.764]],.014,'Ruby',12,4)
        lathe((s*.716,tail-.132,.253),[(-.05,.059),(-.052,.071),(.205,.071),(.205,.059)],M,36,'y')
        disk((s*.716,tail-.14,.253),.06,.016,B,24,'y')
    label('S M A R T P L A Y',(0,tail-.03,.561),.047,P)
    # Wrap-around cabin. Separate exterior glass avoids looking through a second opaque shell.
    windshield=.921 if H else .701
    roofFront=.162 if H else -.079;roofRear=-1.254 if H else -.953
    rearFoot=-1.672 if H else -1.842
    top=1.382 if H else 1.296
    roofW=X*(.794 if H else .67)
    joint('Exterior')
    skin([(rearFoot,0,.773,X*.816,.048),(roofRear,0,1.029,roofW+.037,top-1.01),(roofFront,0,1.031,roofW+.031,top-1.024),(windshield,0,.801,X*.815,.051)],'Glass',44,9,.36)
    # Painted roof with a smooth arc over the windshield corners.
    skin([(roofRear-.16,0,top-.035,roofW*.91,.028),(roofRear,0,top,roofW+.01,.045),((roofFront+roofRear)/2,0,top+.036,roofW,.046),(roofFront,0,top,roofW,.032),(roofFront+.088,0,top-.032,roofW*.95,.022)],L,34,8,.48)
    for s in both:
        tube([(s*(X*.783),windshield,.782),(s*(roofW+.045),roofFront+.096,top-.038),(s*roofW,roofFront,top),(s*roofW,roofRear,top),(s*(roofW+.035),roofRear-.11,top-.04),(s*(X*.805),rearFoot,.779)],.036,L,12,5)
        tube([(s*roofW,roofRear+.183,top),(s*(X*.81),roofRear+.155,.779)],.046,C,10)
        tube([(s*(X*.842),windshield,.776),(s*(X*.865),-.213,.798),(s*(X*.842),rearFoot,.774)],.019,L,10,6)
        for z in [.03,-.03]:
            tube([(s*(roofW+.033),roofRear-.058,top+z),(s*(X*.87),rearFoot-.163,.774+z)],.048,L,11)
    # Window seals and side glass edging follow the pillars.
        tube([(s*(X*.801),windshield-.067,.812),(s*(roofW+.055),roofFront+.032,top-.054),(s*(roofW+.04),roofRear+.06,top-.051),(s*(X*.813),rearFoot+.153,.808)],.014,C,9,5)
    tube([(-roofW,roofFront+.053,top-.028),(0,roofFront+.092,top-.017),(roofW,roofFront+.053,top-.028)],.026,L,13,8)
    # Big rear aerofoil. Uprights carry straight into the deck.
    use('Coachwork')
    wingZ=1.314 if H else 1.154;wingY=tail-.032
    for s in both:
        base=(s*.514,tail+.252,top-.04) if H else (s*.474,tail+.308,.723)
        tube([base,(s*.468,tail+.129,wingZ-.099),(s*.466,wingY,wingZ)],.039,C,10,5,aspect=.34)
        block((s*(X-.072),wingY,wingZ-.021),(.025,.333,.222),L,(.16,0,0),.011)
        block((s*(X-.072),wingY,wingZ+.079),(.03,.331,.027),Y,(.16,0,0))
        tube([(s*(X*.737),.301,.81),(s*(X*.96),.238,.886),(s*(X+.027),.196,.933)],.026,C,10,5)
        ell((s*(X+.034),.227,.949),(.137,.11,.072),L,power=.76)
        block((s*(X+.034),.132,.945),(.211,.022,.086),'Mirror',(0,0,s*.166),.011)
    wing(0,wingY,wingZ,2*X-.14,.283,.028,C,0,.013,-.029)
    wing(0,wingY-.109,wingZ+.041,2*X-.14,.066,.012,Y)
    # Driver-only trim with padded tubular roll cage, split dash, vents and toggles.
    joint('Interior')
    ceiling=eyez+.263
    block((0,eyey,.0+ceiling),(w,.947,.054),'Alcantara',b=.021)
    block((0,eyey+.369,ceiling-.03),(w,.138,.064),C,b=.03)
    for s in both:
        foot=(s*(X*.786),windshield-.082,.832)
        p=(s*(X*.69),eyey+.361,ceiling-.036)
        tube([foot,p],.047,'Alcantara',16)
        tube([(s*X*.828,windshield-.199,.665),(s*X*.714,eyey+.281,ceiling-.096),(s*X*.667,eyey+.165,ceiling-.04),(s*X*.74,eyey-.386,ceiling-.015)],.027,S,16,6)
        rod((s*X*.918,eyey+.754,.925),(s*X*.944,eyey-.266,.604),.027,S)
        rod((s*X*.926,eyey+.736,.528),(s*X*.944,eyey-.235,.884),.03,S)
        block((s*X*.919,eyey+.238,.573),(.156,1.222,.602),'Alcantara',b=.032)
        block((s*X*.953,eyey+.301,.884),(.085,1.232,.04),C,b=.012)
        block((s*.597,.489,.806),(.189,.113,.089),B,b=.027)
    rod((-.652,eyey+.272,ceiling-.069),(.752,eyey+.272,ceiling-.069),.025,S)
    # Upper windscreen dark sun strip and cross-car reinforcement.
    tube([(-.706,eyey+.466,ceiling-.081),(-.407,eyey+.49,ceiling-.085),(.0,eyey+.5,ceiling-.086),(.711,eyey+.466,ceiling-.081)],.029,C,12,7)
    # Rear-view mirror mount.
    rod((.031,eyey+.47,ceiling-.083),(.014,eyey+.437,ceiling-.139),.013,C)
    block((.015,eyey+.444,ceiling-.142),(.259,.043,.083),C,b=.017)
    block((.015,eyey+.422,ceiling-.142),(.234,.007,.066),'Mirror',(0,0,-.096),.003)
    q=steery+.236;z=steerz-.034
    block((0,q+.054,z-.406),(w*.903,.412,.548),'Alcantara',b=.055)
    block((0,eyey+.28,.197),(w*.902,1.61,.112),C,b=.035)
    block((eyex+.291,q-.197,z-.319),(.13,1.03,.232),C,b=.045)
    for s in both:
        tube([(eyex+s*.214,eyey-.2,z-.229),(eyex+s*.25,eyey+.177,z-.318),(eyex+s*.238,eyey+.52,z-.368)],.065,'Alcantara',16,6)
    block((0,q+.242,z-.117),(w*.908,.522,.314),'Alcantara',b=.066,k=6)
    block((0,q+.293,z+.034),(w*.939,.512,.084),'Alcantara',b=.033)
    block((0,q+.031,z+.029),(w*.918,.026,.008),Y,b=.002)
    block((eyex,q,z+.047),(.471,.2,.157),C,b=.068,k=7)
    block((eyex,q-.092,z+.026),(.315,.056,.136),B,b=.02)
    for i in range(16):
        block((eyex+(i-7.5)*.016,q-.124,z+.073),(.012,.008,.008),['ButtonGreen','Yellow','ButtonRed'][min(i//6,2)],b=.002)
    for x in [-.672,.446,.646]:
        disk((x,q-.011,z-.043),.069,.088,B,36,'y')
        ring((x,q-.058,z-.043),.064,.006,S,36,8,'y')
        for i in range(-3,4):
            block((x,q-.058,z-.043+i*.014),(.114-.006*i*i,.009,.005),S,b=.001)
    block((.058,q-.022,z-.147),(.254,.082,.331),C,(-.22,0,0),.021)
    for j in range(5):
        for i in range(4):
            x=.058+(i-1.5)*.053;zz=z-.026-j*.052
            disk((x,q-.048-.012*j,zz),.021,.04,B,22,'y')
            disk((x,q-.071-.012*j,zz),.014,.014,['ButtonRed','Yellow','Ice','ButtonGreen',M][(i+j)%5],22,'y')
    block((.058,eyey+.482,.475),(.304,1.223,.196),C,b=.031)
    rod((.012,eyey+.447,.539),(.022,eyey+.379,z-.14),.018,M)
    ell((.022,eyey+.379,z-.14),(.036,.035,.052),D,n=24,k=11)
    # Pivot and swept windshield wiper.
    tube([(-.18,q+.546,z+.081),(.075,q+.552,z+.102),(.482,q+.516,z+.126)],.008,C,8,5)
    rod((-.207,q+.525,z+.081),(.132,q+.544,z+.102),.009,S,8)
    rod((-.303,q+.329,z+.049),(-.171,q+.531,z+.083),.012,B,8)
