"""2023 open-wheel reference study. Axle origins +/- 1800 mm.
The visual model has its own hard points. Y is forward in Blender.
See docs/reference/coachwork.md for measurements and projections.
"""

def formula():
    use('Coachwork')
    # Nose top from the crash structure to the first wing element. The
    # shoulder line tapers twice, at the front wishbones and the tip.
    skin([(.865,0,.405,.218,.229),(.976,0,.404,.213,.242),
          (1.166,0,.436,.197,.207),(1.435,0,.457,.173,.162),
          (1.73,0,.432,.158,.135),(2.002,0,.389,.147,.112),
          (2.373,0,.348,.135,.095),(2.744,0,.294,.124,.076),
          (2.936,0,.247,.11,.058),(2.994,0,.216,.091,.05),
          (3.009,0,.201,.034,.029)],L,44,7,.636)
    # Narrow footbox under the nose, with an air gap to the keel.
    skin([(.883,0,.286,.208,.178),(1.107,0,.312,.16,.142),
          (1.338,0,.355,.105,.11),(1.521,0,.411,.069,.051)],C,30,4,.67)
    # End the closed tub behind the seat. A solid pontoon all the way
    # to the front bulkhead would put a surface through both thighs.
    skin([(-2.13,0,.248,.103,.071),(-1.676,0,.253,.18,.142),
          (-.788,0,.297,.272,.233),(-.177,0,.327,.29,.248),
          (-.043,0,.262,.292,.188),(.034,0,.223,.288,.14)],L,38,7,.67)
    floor()
    # Curved keel joins the floor vane roots and tub. The full skin behind
    # the driver's knees prevents daylight leaking through the undercut.
    skin([(-.32,0,.161,.213,.098),(-.069,0,.162,.261,.103),
          (.227,0,.149,.256,.099),(.552,0,.151,.234,.103),
          (.895,0,.176,.193,.122),(1.111,0,.193,.137,.094),
          (1.242,0,.256,.075,.059),(1.334,0,.306,.036,.027)],C,32,5,.62)
    engine_cover()
    # Ray the pickup points against the finished centre sections before
    # fitting outboard parts. This also checks the rear gearbox shoulders.
    from mathutils.bvhtree import BVHTree
    verts,faces,_=parts['Coachwork',L]
    hull=BVHTree.FromPolygons(verts,faces)
    for s in both:
        sidepod(s)
        suspension(s,hull)
        mirrors(s)
    # Locate the pressure probe on top of the crash structure. The
    # shorter antenna is beside the service cover, outside the sightline.
    for x,y,height in [(0,2.012,.099),(-.063,1.256,.099)]:
        p=hull.ray_cast(V((x,y,.8)),V((0,0,-1)),.52)[0]
        if p is None:raise ValueError('Missing top surface under sensor')
        ell(p,(.013,.027,.007),C,n=14,k=7,power=.7)
        # Keep the pitot on the centreline. In the clear-view setting its
        # stalk and tubes disappear with the central post. The fixed base
        # remains on the nose and the radio antenna stays on the left.
        if x==0:joint('HaloPost')
        tube([(*p,.0045),(p.x,p.y-.011,p.z+height*.85,.003),
              (p.x,p.y-.014,p.z+height,.0018)],0,S if x==0 else B,9)
        if x==0:
            for z in [.069,height]:
                rod(p+V((0,-.014,z)),p+V((0,.041,z)),.0028,S,9)
            use('Coachwork')
    aero()
    cockpit()

def floor():
    # Radiused floor and tunnels. The sides narrow behind the sidepods so
    # the rear slicks have running clearance to the shoulders of the floor.
    stations=[(-2.228,.498,.213,.295),(-2.184,.507,.194,.275),
              (-2.012,.513,.103,.217),(-1.826,.519,.059,.143),
              (-1.472,.521,.038,.121),(-1.33,.617,.033,.113),
              (-1.242,.739,.034,.133),(-1.098,.791,.032,.104),
              (-.367,.799,.031,.094),(.35,.799,.037,.097),
              (.826,.791,.046,.151),(1.013,.752,.064,.168),
              (1.151,.629,.082,.178),(1.198,.419,.082,.151)]
    for s in both:
        rows=[]
        for y,w,low,high in spline(stations,3):
            rows.append([(s*x*w,y,z) for x,z in [
              (.018,low+.011),(.17,low),(.31,low+.023),(.53,high-.017),
              (.8,high-.018),(.969,low+.038),(.999,low+.027),(1.,low+.015),
              (.956,low+.014),(.767,high+.002),(.294,high+.022),(.018,high+.01)]])
        grid(rows,C,True,True,s<0)
        for j in range(4):
            # Vanes under the leading edge leave through openings between
            # their roots. Each curls outwards before turning down the floor.
            x=.369+.122*j
            tube([(s*(x+.019),1.202-.038*j,.219-.013*j,.007),
                  (s*(x+.012),1.114-.037*j,.202-.013*j,.018),
                  (s*(x-.018),.88-.029*j,.143,.016),
                  (s*(x+.031),.625,.09,.005)],0,C,10,5,aspect=.52)
            q=[]
            for r in range(11):
                t=r/10
                q.append([(s*(x+.022*cos(t*pi)),1.201-.036*j-.62*t,
                           mix(.061,.218-.104*t-.011*j,h)) for h in [0,1]])
            grid(q,C,reverse=s>0)
        tube([(s*.65,1.13,.184,.004),(s*.778,.928,.17,.016),
              (s*.814,.66,.115,.016),(s*.819,.04,.081,.008),
              (s*.824,-.67,.085,.008),(s*.795,-1.239,.129,.006)],0,C,10,6,aspect=.92)
        # Rolled floor-edge strip and three small vanes in the front notch.
        ribbon([(s*.807,.816,.154,.021),(s*.818,.495,.119,.042),
                (s*.83,.195,.106,.019),(s*.828,-.122,.095,.008),
                (s*.81,-1.14,.109,.036)],.022,C)
        for y in [.38,.48,.58]:
            tube([(s*.812,y,.108),(s*.832,y-.044,.101),(s*.82,y-.101,.091)],.006,S,8,3)
        tube([(s*.81,.824,.161),(s*.813,.617,.136),(s*.828,.383,.114)],.0038,Y,8,4)
        # Sloped deflector with a narrow daylight slot above the floor.
        fin=[(s*.757,1.008,.214),(s*.8,.846,.248),(s*.825,.584,.171),
             (s*.831,.311,.132),(s*.823,.072,.112)]
        grid([[V(p)+V((s*.009,0,-h)),p] for p,h in zip(spline(fin,5),
              [q[0] for q in spline([(.062,),(.113,),(.076,),(.04,),(.015,)],5)])],C,reverse=s<0)
        tube(fin,.006,C,8,5)
        # A pair of thin tunnel fences trail the diffuser. They are
        # almost edge-on from behind, just inside the rear contact patches.
        endplate(s*.337,[(-1.758,.051),(-1.978,.128),(-2.211,.293),(-2.221,.196),
                         (-2.214,.061),(-2.041,.051),(-1.872,.042)],.008,C,.001)
    tube([(.497*t,-2.228,.291+.016*(1-t*t)) for t in (j/17 for j in range(-17,18))],.006,C,9)
    block((0,-.211,.032),(.227,2.924,.021),C,b=.007,k=2)

def sidepod(s):
    # Hand-shaped transverse controls, from the cooling exit at the rear
    # to the mouth beside the mirror. A hollow upper channel and the lower
    # waist have independent widths. Avoid an inflated elliptical section.
    keys=[
      (-1.48,.202,.329,.175,.278,.027),(-1.244,.219,.426,.176,.296,.057),
      (-1.084,.245,.513,.181,.327,.084),(-.813,.231,.639,.196,.399,.127),
      (-.507,.208,.729,.216,.487,.163),(-.209,.189,.77,.236,.559,.179),
      (.084,.19,.776,.26,.604,.158),(.325,.199,.761,.299,.625,.129),
      (.544,.206,.728,.364,.642,.073),(.683,.219,.656,.439,.646,.039),
      (.776,.228,.563,.503,.636,.013)]
    def row(y,x0,w,low,high,trough):
        h=high-low
        # A continuous loop starts inboard and travels over the ramp.
        p=[(x0,high+.007), (mix(x0,w,.155),high-.43*trough),
           (mix(x0,w,.282),high-.94*trough),(mix(x0,w,.435),high-trough),
           (mix(x0,w,.618),high-.72*trough),(mix(x0,w,.767),high-.116*trough),
           (mix(x0,w,.91),high+.002),(mix(x0,w,.971),high-.044*h),
           (w,high-.163*h),(w-.003,high-.375*h),(w-.027,high-.591*h),
           (mix(x0,w,.679),low+.174*h),(mix(x0,w,.501),low+.037*h),
           (mix(x0,w,.24),low),(x0,low+.023)]
        return [(x*s,y,z) for x,z in spline(p,3,True)[:-1]]
    stations=spline(keys,6)
    bodyrows=[row(*s0) for s0 in stations]
    # Wrap the exposed flank, with a bare-carbon gutter down the valley.
    grid([r[11:]+r[:6] for r in bodyrows],L,reverse=s<0)
    grid([r[5:12] for r in bodyrows],C,reverse=s<0)
    for pos in [0,-1]:
        r=bodyrows[pos]
        mesh(r,[tuple(range(len(r)))],B,False)
    for k in (5,11):
        tube([r[k] for r in bodyrows[6:-8]],.0031,Y if k==11 else S,8)
    for i in range(27,51,3):
        tube([V(bodyrows[i][k])+V((0,0,.003)) for k in range(5,11)],.003,S,7)
    # Intake lip rolls into a recessed carbon throat. Flare the bottom edge
    # forward and retain a dark inner passage even on a very bright paint.
    def opening(t,w,h,y):
        q=sgn(sin(t),.62)
        a=sgn(cos(t),.57)
        return V((s*(.396+w*a+.009*q),y-.038*q-.021*a,.574+h*q+.01*a))
    path=[(.17,.068,.743),(.174,.071,.791),(.177,.071,.812),
          (.174,.068,.83),(.167,.063,.837),(.162,.056,.832),
          (.159,.05,.814),(.157,.048,.792)]
    shell=[[opening(i*TAU/48,*q) for i in range(48)] for q in path]
    grid(shell[:5],L,True,False,s>0)
    grid(shell[4:],C,True,False,s>0)
    grid([shell[-1],[V((.396*s,.787,.574))]*48],B,True,False,s>0)
    tube([opening(-pi*j/24,.171,.064,.832) for j in range(25)],.0048,Y,9)
    for j in range(5):
        x=s*(.283+j*.055)
        tube([(x,.843,.528),(x,.806,.576),(x,.779,.619)],.0024,S,7)
    # Small external lip and separation edge below the mouth.
    tube([(s*.236,.871,.484,.004),(s*.392,.9,.496,.012),
          (s*.547,.856,.521,.01),(s*.663,.649,.529,.007),
          (s*.756,.321,.487,.003)],0,L,11,6,aspect=1.44)
    # Rolled undertray between the protruding lip and the lower inlet.
    grid([[V(opening(-pi*j/26,.172,.065,.83)).lerp(
              V((s*(.397+.17*cos(pi*j/26)),.9-.025*cos(pi*j/26),
                 .505+.018*cos(pi*j/26))),u/5)
           for j in range(27)] for u in range(6)],C,reverse=s>0)

def suspension(s,hull):
    # Chord runs fore/aft. A rounded leading edge and a thin trailing
    # edge give each link one continuous carbon reflection.
    def link(p,q,chord,thickness):
        e=(q-p).normalized()
        u=V((0,1,0));u=(u-e*e.dot(u)).normalized()
        n=e.cross(u).normalized()
        rows=[]
        for t,k in [(0,1.01),(.11,1.),(.84,.83),(.962,.72),(1.,.60)]:
            axis=p.lerp(q,t)
            row=[]
            for j in range(16):
                a=TAU*j/16
                v=.5*cos(a)
                # Rounded nose at +Y, full depth forward of mid-chord.
                h=sin(a)*(1+.71*v)
                row.append(axis+k*(u*(chord*v)+n*(thickness*h)))
            rows.append(row)
        grid(rows,C,True,True)

    def mount(y,z):
        # Cast inwards from outside the central body. A miss means that
        # a pickup has drifted beyond the nose or above the transmission.
        p=hull.ray_cast(V((s*.32,y,z)),V((-s,0,0)),.286)[0]
        if p is None or abs(p.x)<.052:
            raise ValueError('No suspension hard point at '+str((s,y,z)))
        return p

    for front in (True,False):
        y=A if front else -A
        tx=axleWidths[0 if front else 1]*.5
        end=tx-(.165 if front else .212)
        # First pair is the lower wishbone, second pair the upper.
        roots=(((1.337,.324),(2.074,.316)),((1.418,.526),(2.055,.441))) if front else (
            ((-2.052,.214),(-1.487,.206)),((-2.009,.41),(-1.529,.513)))
        for i,pair in enumerate(roots):
            z=.238 if not i else .476
            for sign,(py,pz) in zip(both,pair):
                base=mount(py,pz)
                foot=V((s*end,y+sign*.025,z))
                start=base-V((s*.024,0,0))
                link(start,foot,.071 if i else .057,.0115 if i else .010)
                # A bevelled clevis at the skin, with a recessed pin.
                ell(base,(.035,.048,.019),C,n=12,k=6,power=.74)
                disk(base+V((s*.017,0,.016)),.006,.005,S,9,'z')
                rod(start.lerp(foot,.939),foot,.013,S,10)
        # Pushrod at front, pull rod and exposed drive shaft at rear.
        spring=mount(1.595,.512) if front else mount(-1.613,.209)
        link(spring-V((s*.018,0,0)),V((s*end,y,.238 if front else .476)),.038,.009)
        tie=mount(1.955,.409) if front else mount(-1.683,.334)
        link(tie-V((s*.018,0,0)),V((s*end,y+.096,.371)),.041,.008)
        if not front:
            rod((s*.1,y,.36),(s*end,y,.36),.021,C,14)
        # A vertical carrier connects the two outboard ball joints. Its
        # upper and lower ears seat against the brake bell inside the rim.
        disk((s*end,y,.36),.178,.032,C,32)
        for h in [.238,.476]:
            tube([(s*(end-.014),y-.05,h),(s*(end-.024),y,h),(s*(end-.014),y+.05,h)],.017,C,10,3)
        tube([(s*(end-.025),y,.237),(s*(end-.035),y-.007,.365),
              (s*(end-.025),y,.478)],.019,C,10,3)

def mirrors(s):
    # Pitch the 200 mm mirror inwards on a swept stay ahead of the
    # radiator throat. The glass and its seat use exactly the same plane.
    tube([(s*.228,.729,.59),(s*.301,.752,.626),(s*.374,.805,.679)],.011,C,11,6,aspect=.71)
    tube([(s*.673,.603,.567),(s*.607,.729,.633),(s*.513,.81,.669)],.011,L,12,5)
    def skew(x,y,z):return (x,y-(x*s-.426)*.179,z)
    skin([(.795,s*.426,.706,.114,.04),(.831,s*.426,.708,.122,.049),
          (.873,s*.425,.71,.104,.036),(.894,s*.422,.71,.052,.018)],L,28,4,.6,skew)
    block((s*.426,.792,.705),(.222,.011,.078),B,(0,0,-s*.177),b=.005,k=4)
    block((s*.426,.784,.706),(.201,.006,.065),'Mirror',(0,0,-s*.177),b=.0025,k=3)
    tube([(s*.307,.832,.707,.007),(s*.333,.824,.752,.007),(s*.506,.809,.763,.007),
          (s*.546,.79,.739,.007),(s*.551,.758,.69,.005),
          (s*.52,.734,.662,.006)],.007,C,10,5)
    tube([(s*.347,.89,.706),(s*.419,.9,.705),(s*.503,.865,.703)],.005,Y,8,4)

def engine_cover():
    # The broad shoulder and the narrow plenum are separate surfaces.
    # A low, long taper leaves an exposed strip of floor at the rear wheel.
    skin([(-2.044,0,.354,.122,.105),(-1.736,0,.407,.163,.174),
          (-1.386,0,.462,.196,.225),(-1.002,0,.526,.217,.256),
          (-.69,0,.545,.249,.273),(-.295,0,.568,.292,.261),
          (-.047,0,.585,.261,.211),(.079,0,.565,.229,.173)],L,44,6,.708)
    skin([(-1.95,0,.482,.051,.061),(-1.615,0,.582,.081,.111),
          (-1.199,0,.695,.102,.165),(-.824,0,.773,.122,.201),
          (-.571,0,.806,.144,.225),(-.361,0,.854,.159,.189),
          (-.173,0,.899,.157,.151),(-.098,0,.936,.131,.117)],L,46,7,.74)
    endplate(0,[(-.178,1.016),(-.368,1.05),(-.569,1.036),
                (-.787,1.006),(-1.506,.845),(-1.767,.783),(-1.955,.529),
                (-1.401,.622),(-.478,.816)],.018,L,.004)
    for s in both:
        # Cooling gills are individually recessed in the two long outlets.
        def bank(t):
            return (s*mix(.222,.173,t),mix(-.345,-1.06,t),.778-.116*t-.064*t*t)
        for j in range(14):
            t=j/14
            x,y,z=bank(t)
            tube([(x-s*.061,y+.008,z+.048),(x,y,z-.009),
                  (x+s*.061,y-.013,z-.083)],.017,B,8,3,aspect=.64)
            tube([(x-s*.058,y+.018,z+.048),(x,y+.005,z-.009),
                  (x+s*.063,y-.008,z-.083)],.0042,C,8,3)
        tube([(s*.134,-.121,.922),(s*.17,-.356,.848),(s*.172,-.688,.794),
              (s*.163,-.938,.703),(s*.142,-1.298,.58),(s*.098,-1.817,.47)],.005,P,9,6)
    # Three-lobed air intake with a carbon duct and splitter behind its rim.
    outline=[(0,1.045),(.073,1.042),(.121,1.016),(.144,.949),(.146,.902),
             (.119,.869),(.052,.864),(0,.866),(-.052,.864),(-.119,.869),
             (-.146,.902),(-.144,.949),(-.121,1.016),(-.073,1.042)]
    def loop(y,scale):
        return [(x*scale,y-(z-.95)*.174,.951+(z-.951)*scale) for x,z in spline(outline,4,True)[:-1]]
    throat=[loop(y,r) for y,r in [(-.186,.941),(-.113,1.074),(-.071,1.064),
                                   (-.061,1.012),(-.062,.932),(-.085,.898),(-.119,.864)]]
    grid(throat[:4],Y,True,False,False)
    grid(throat[3:],C,True,False,False)
    ell((0,-.101,.947),(.134,.024,.083),B,n=32,k=12,power=.56)
    for s in both:
        tube([(s*.082,-.058,.873),(s*.068,-.055,.92),(s*.038,-.094,1.033)],.005,C,9,4)
    tube([(0,-.181,1.031),(0,-.193,1.076),(0,-.204,1.109)],.017,C,12,3)
    block((0,-.21,1.123),(.251,.056,.039),C,b=.016,k=4)
    for s in both:
        disk((s*.096,-.182,1.123),.014,.008,S,18,'y')
        disk((s*.096,-.177,1.123),.009,.006,'Glass',16,'y')
        block((s*.121,-.209,1.123),(.017,.045,.027),Y,b=.006)
    tube([(0,-.314,1.034,.004),(0,-.33,1.094,.002)],0,C,9)
    # Exhaust casing and ceramic-lined pipe. The outer seam ends 557 mm
    # aft of the rear axle, past the two beam planes (2023 art. 3.8.2).
    outlet=(0,-2.357,.472)
    lathe(outlet,[(.0,.056),(.0,.059),(.005,.0595),(.028,.059),(.327,.059),
                 (.431,.063),(.455,.063)],S,56,'y')
    lathe(outlet,[(.151,.056),(.0,.056)],B,56,'y')
    disk((0,-2.205,.472),.056,.002,B,56,'y')
    ring(outlet,.058,.00185,'Ceramic',56,8,'y')
    for y in [-2.329,-2.144,-2.108]:
        ring((0,y,.472),.0595,.0025,M,56,7,'y')
    # Rear impact structure tapers towards the central rain light.
    skin([(-2.395,0,.339,.061,.052),(-2.294,0,.321,.083,.068),
          (-2.192,0,.316,.098,.086),(-2.072,0,.313,.113,.091)],C,18,4,.53)
    block((0,-2.408,.338),(.127,.069,.119),C)
    block((0,-2.443,.338),(.107,.009,.113),B,b=.004,k=3)
    for i in range(5):
        for x in [-.0345,-.0115,.0115,.0345]:
            p=(x,-2.448,.295+i*.021)
            disk(p,.0091,.006,S,14,'y')
            disk((x,-2.452,p[2]),.0072,.004,'Ruby',14,'y')
    for x in [-.056,.056]:
        for z in [.3,.376]:disk((x,-2.446,z),.003,.005,M,8,'y')

def cockpit():
    # Driver's shoulders lie forward of the wheelbase centre. The open
    # footbox continues up into the narrow nose between the suspension.
    joint('Exterior')
    ell((0,.408,.333),(.288,.511,.078),B,power=.61)
    for s in both:
        tube([(s*.208,-.072,.543,.054),(s*.237,.158,.532,.051),
              (s*.219,.417,.512,.04),(s*.201,.727,.491,.038),
              (s*.142,.838,.504,.031)],0,'Alcantara',14,5)
    joint('Interior')
    block((0,.425,.102),(.427,1.018,.045),B,b=.017)
    block((0,.895,.49),(.418,.103,.246),C,b=.026,k=5)
    for s in both:
        tube([(s*.227,-.07,.53),(s*.264,.166,.497),(s*.248,.509,.478),
              (s*.203,.842,.475)],.064,'Alcantara',16,6)
        tube([(s*.198,.197,.54),(s*.208,.481,.522),(s*.177,.765,.531)],.018,C,14,7)
        tube([(s*.207,.799,.579),(s*.175,.867,.586),
              (s*.039,.898,.602)],.008,Y,8,5)
    use('Coachwork')
    for s in both:
        # Rigid outer cell and a rolled lip around the opening. Flush
        # inserts meet the floor instead of floating outside the seat.
        knots=[(-.064,.234,.659),(.11,.29,.633),(.389,.301,.607),
               (.635,.287,.608),(.775,.239,.609),(.877,.159,.622),
               (.912,.084,.618)]
        sections=[]
        for y,w,z in spline(knots,5):
            sections.append([(x*s,y,h) for x,h in [
              (w-.119,.168),(w-.124,.393),(w-.061,z-.115),(w-.062,z-.032),
              (w-.047,z-.006),(w-.012,z+.003),(w+.002,z-.015),(w+.005,z-.114),
              (w+.024,.308),(w,.194)]])
        grid(sections,L,True,True,s<0)
        rail=spline([(s*(x-.036),y,z+.001) for y,x,z in knots],5)
        tube(rail,.019,C,14)
        for x,y,z in rail[7:25:3]:
            disk((x,y,z+.018),.006,.003,M,10,'z')
            disk((x,y,z+.02),.002,.0012,B,7,'z')
    # The crown rolls down toward the rear feet alongside the helmet.
    # Its front and the mirror mounts are measured from the same eye.
    left=[(-.242,-.065,.65),(-.272,-.013,.697),(-.286,.098,.77),
          (-.299,.283,.818),(-.292,.458,.845),(-.228,.626,.863),
          (-.117,.726,.87),(-.051,.751,.869)]
    halo=left+[(0,.758,.868)]+[(-x,y,z) for x,y,z in left[::-1]]
    tube(halo,.027,C,24,8)
    tube([(x,y,z+.028) for x,y,z in halo[1:-1]],.004,L,11,8)
    for s in both:
        tube([(s*.273,.091,.778),(s*.281,.249,.827),(s*.277,.479,.862),
              (s*.193,.665,.882)],.0056,Y,10,8)
    joint('HaloPost')
    tube([(0,.866,.587,.027),(0,.844,.676,.0135),
          (0,.799,.803,.013),(0,.756,.868,.029)],.017,C,20,7,aspect=.79)
    skin([(.792,0,.609,.017,.013),(.857,0,.637,.035,.021),
          (.909,0,.632,.017,.011)],C,18,5,.64)
    for s in both:
        disk((s*.024,.846,.65),.005,.004,M,10,'z')
    use('Coachwork')
