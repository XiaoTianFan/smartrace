"""Trim for the inside of the closed-car cockpit. All parts use materials
already bound to the dashboard. Coordinates are in local metres."""
def forward_trim(ceiling,windshield,q,z):
    use('Interior')
    for s in both:
        # Sheetmetal pillar, return into the cowl and inner weatherstrip.
        foot=V((s*X*.81,windshield-.04,.734))
        brow=V((s*(X*.69),eyey+.361,ceiling-.036))
        def edge(t,d=0,lift=0):
            return foot.lerp(brow,t)+V((s*d,.034*sin(pi*t),lift))
        tube([(*edge(t/15),.045+.016*abs(2*t/15-1)**2) for t in range(16)],.047,'Alcantara',16)
        tube([edge(t/14,-.038,-.016) for t in range(15)],.009,C,10)
        tube([edge(t/14,.009,-.058) for t in range(14)],.004,S,9)
        # Boot seats at the dash seam even with the shorter hatch overhang.
        joint_z=z+.074
        t=remap(joint_z,foot.z,brow.z)
        root=edge(t)
        block(root-V((0,0,.022)),(.164,.193,.052),C,b=.023,k=4)
        for offset in [.041,.189,.66]:
            tube([edge(t+offset),edge(t+offset+.024)],.049,C,14)
        # Exposed roll tube separated from the pillar. A flared bolted
        # gusset joins the two, and the forward tube passes into the vent.
        post=[(s*X*.822,windshield-.252,.621),(s*X*.786,windshield-.261,joint_z+.028),
              (s*X*.706,eyey+.354,ceiling-.134),(s*X*.691,eyey+.246,ceiling-.079),
              (s*X*.665,eyey+.165,ceiling-.04),(s*X*.74,eyey-.386,ceiling-.019)]
        tube(post,.026,'Ceramic' if H else S,16,6)
        path=spline(post,8)
        for i,j in [(5,6),(8,9),(13,14),(16,17)]:
            tube(path[i:j+1],.0285,C,16)
        tube(path[9:14],.031,'Alcantara',16)
        tube(path[10:11]+[V(path[10]).lerp(V(path[11]),.18)],.0313,Y,16)
        tube([(s*X*.763,windshield-.221,joint_z+.018),root],.021,S,12)
        for k in [-1,1]:
            disk(root+V((k*.066,-.046,.006)),.006,.006,S,12,'z')
        # Flocked door top, mirror adjustment wire and side-window seal.
        tube([(s*X*.829,windshield-.043,joint_z-.019),(s*X*.914,.202,joint_z-.016),
              (s*X*.945,eyey-.242,joint_z-.047)],.019,C,10,5)
        if H:
            tube([(s*X*.922,.265,.939),(s*X*.89,.294,.926),(s*X*.925,.256,.875),
                  (s*X*.919,.147,.836)],.005,B,7,4)
        else:
            tube([(s*.901,.012,.906),(s*.861,.046,.888),(s*.838,.063,.849),
                  (s*.866,.037,.804)],.004,B,7,4)
        for t in [-.02,.07,.16]:
            disk((s*X*.893,t,.902),.006,.006,S,10,'z')
    # Curve the dashboard's top edge down to meet the cowl with a smooth
    # radius. A raised seam links the separate lip on the roll-tube mounts.
    def surface(x,y):
        return z+.084-.043*(x/.93)**4+.003*sin(y*8)-.036*smooth(remap(y,.369,.57))
    rows=[]
    for j in range(23):
        a=j/22
        row=[]
        for i in range(-24,25):
            t=i/24
            y=mix(.015+.029*t*t,.598-.14*t*t,a)
            x=t*w*.452
            row.append((x,q+y,surface(x,y)-.029*(1-a)**16))
        rows.append(row)
    grid(rows,'Alcantara')
    tube(rows[1],.0025,C,8)
    tube(rows[-1],.008,C,8)
    for s in both:
        # Recessed demister grilles and their fasteners.
        for i in range(6):
            y=.276+.016*i
            tube([(s*x,q+y-.045*x*x,surface(x,y)+.0009)
                  for x in [.121,.18,.27,.38,.45,.51]],.0038,B,8,3)
        for x in [.097,.524]:
            disk((s*x,q+.307-.045*x*x,surface(x,.307)+.0021),.006,.002,S,8,'z')
    # Driver's binnacle rim and data plate, with backlit console legends.
    tube([(eyex+x,q-.11,z+height) for x,height in [(-.218,.033),(-.186,.101),
          (-.146,.123),(.146,.123),(.186,.101),(.218,.033)]],.006,C,12,5)
    for s in both:
        disk((eyex+s*.145,q-.123,z+.074),.005,.005,S,12,'y')
        disk((eyex+s*.145,q-.126,z+.074),.002,.001,B,6,'y')
    if not H:
        # The GT has one sweep registered to the outer glass, visible
        # from either camera. Close the small gap at the dashboard seal.
        for s in both:
            tube([(s*.793,.297,.822),(s*.751,.354,.833),(s*.586,.431,.828),
                  (s*.343,.47,.834),(0,.501,.837)],.022,'Alcantara',12,6)
        return
    # The Cup wipers are attached to the same glass in both views.
    for s in both:
        tube([(s*.744,.777,.843),(s*.685,.846,.856),(s*.574,.921,.864),
              (s*.318,.998,.878),(0,1.041,.883)],.021,'Alcantara',10,5)

def closed_interior(windshield):
    # Driver-only trim with padded tubular roll cage, split dash, vents and toggles.
    joint('Interior')
    ceiling=eyez+(.205 if H else .171)
    block((0,eyey,.0+ceiling),(w,.947,.054),'Alcantara',b=.021)
    block((0,eyey+.369,ceiling-.03),(w,.138,.064),C,b=.03)
    for s in both:
        rod((s*X*.918,eyey+.754,.778 if H else .925),(s*X*.944,eyey-.266,.604),.027,S)
        rod((s*X*.926,eyey+.736,.528),(s*X*.944,eyey-.235,.884),.03,S)
        block((s*X*.919,eyey+.238,.573),(.156,1.222,.518 if H else .602),'Alcantara',b=.032)
        block((s*X*.953,eyey+.301,.841 if H else .884),(.085,1.232,.04),C,b=.012)
        if not H:block((s*.597,.489,.806),(.189,.113,.089),B,b=.027)
    rod((-.652,eyey+.272,ceiling-.069),(.752,eyey+.272,ceiling-.069),.025,'Ceramic' if H else S)
    # A split high-density foam sleeve and retention bands on the upper
    # cage. Keep the joins and the safety tape out of the mirror opening.
    for side in both:
        def cross_at(x):return (side*x,eyey+.272,ceiling-.069)
        rod(cross_at(.002),cross_at(.557),.033,'Alcantara',24)
        for x in [.018,.163,.451,.536]:
            disk(cross_at(x),.0342,.013,C,28)
        for x in [.182,.193]:
            disk(cross_at(x),.0335,.006,Y,28)
        disk(cross_at(.56),.033,.007,S,24)
    # Upper windscreen dark sun strip and cross-car reinforcement.
    tube([(-.706,eyey+.466,ceiling-.081),(-.407,eyey+.49,ceiling-.085),(.0,eyey+.5,ceiling-.086),(.711,eyey+.466,ceiling-.081)],.029,C,12,7)
    # Headliner closes the sun strip. Tilt the mirror glass and its surround
    # together, with a constant offset along the assembly's local normal.
    block((0,eyey+.473,ceiling-.018),(1.48,.085,.128),'Alcantara',b=.016)
    center=(eyex+.283,eyey+.564,eyez+.053) if H else (eyex+.329,eyey+.553,eyez+.043)
    x,y,z=center
    rod((x,eyey+.47,ceiling-.083),(x,y,z+.032),.013,C)
    block(center,(.261,.036,.086),C,(0,0,-.177),.015)
    block((x-.0039,y-.0218,z),(.239,.007,.068),'Mirror',(0,0,-.177),.003)
    for s in both:
        disk((x+s*.124-.0035,y-.02-s*.022,z),.003,.003,S,9,'y')
    q=steery+.236;z=steerz-.034
    block((0,q+.054,z-.406),(w*.903,.412,.548),'Alcantara',b=.055)
    block((0,eyey+.28,.197),(w*.902,1.61,.112),C,b=.035)
    block((eyex+.291,q-.197,z-.319),(.13,1.03,.232),C,b=.045)
    for s in both:
        tube([(eyex+s*.214,eyey-.2,z-.229),(eyex+s*.25,eyey+.177,z-.318),(eyex+s*.238,eyey+.52,z-.368)],.065,'Alcantara',16,6)
    block((0,q+.242,z-.117),(w*.908,.522,.314),'Alcantara',b=.066,k=6)
    block((0,q+.273,z+.017),(w*.909,.492,.078),'Alcantara',b=.025)
    block((0,q+.031,z+.029),(w*.918,.026,.008),Y,b=.002)
    dash_panel()
    if H:cup_switchgear(q,z)
    else:endurance_switchgear(q,z)
    forward_trim(ceiling,windshield,q,z)
    door_cards()
    if H:shift_lever(q,z)
    else:endurance_hardware(q,z)

def cup_switchgear(q,z):
    # A small switch pod stands proud of the bare central fascia. Two
    # blank covers underneath take the place of the road-car radio.
    x=.009
    block((x,q-.039,z-.127),(.286,.115,.343),'Leather',b=.046,k=7)
    block((x,q-.094,z-.03),(.247,.019,.09),B,b=.009,k=4)
    for j in range(2):
        for s in both:
            block((x+s*.0605,q-.096,z-.133-.091*j),(.115,.004,.071),S,b=.002)
            block((x+s*.0605,q-.098,z-.133-.091*j),(.111,.004,.067),B,b=.002)
    for s in both:
        for t in both:cap(x+s*.115,q-.104,z-.03+t*.036,.003)
    # Mix of mechanical toggles and push buttons, with a pull cut-out.
    for i,(k,n) in enumerate([('IGN','FAN'),('PIT','PUMP'),('ON','OFF'),('RAIN','FOG'),('AUX','FIRE')]):
        xx=x+.047*(i-2)
        for j,mark in enumerate([k,n]):
            zz=z-.013-j*.037
            label(mark,(xx,q-.104,zz+.012),.008,'Shell')
            disk((xx,q-.104,zz),.0083,.005,S,12,'y')
            if (i,j) in [(1,0),(2,0)]:
                ell((xx,q-.108,zz),(.007,.005,.007),'ButtonRed' if i==1 else 'ButtonGreen',n=10,k=5)
            elif (i,j)==(4,1):
                disk((xx,q-.111,zz),.011,.012,'ButtonRed',16,'y')
                ring((xx,q-.117,zz),.008,.0025,B,16,6,'y')
            else:
                rod((xx,q-.107,zz),(xx,q-.119,zz-.005),.0024,S,8)
                disk((xx,q-.12,zz-.005),.004,.006,B,8,'y')
    # The hatch retains road-car eyeball vents and light tubular steel.
    for xx in [-.651,.642]:
        disk((xx,q-.011,z-.043),.064,.088,B,36,'y')
        ring((xx,q-.054,z-.043),.062,.005,'Ceramic',36,8,'y')
        ring((xx,q-.058,z-.043),.051,.0025,Y,36,6,'y')
        for j in range(-2,3):
            block((xx,q-.057,z-.043+j*.017),(.092-.005*j*j,.009,.005),S,b=.001)
    # Curve the door bar up into the A-pillar tube, with a protective boot.
    leg=[(-.627,eyey+.211,.346),(-.67,eyey+.47,.712),(-.696,eyey+.605,.799),
         (-X*.786,.708,z+.102)]
    tube(leg,.027,'Ceramic',16,6)
    path=spline(leg,8)
    tube(path[7:17],.031,'Alcantara',16)
    for j in (6,14,17):tube(path[j:j+2],.0325,S,16)
    tube(path[8:9]+[V(path[8]).lerp(V(path[9]),.28)],.032,Y,16)
    block((x,eyey+.47,.349),(.197,.945,.114),'Ceramic',b=.021)

def endurance_switchgear(q,z):
    # Wide carbon dashboard, air feed with spun aluminium mouth,
    # guarded master cut-off and a separate row of rocker switches.
    block((.082,q-.026,z-.013),(.435,.105,.123),C,b=.039,k=6)
    xx=.174
    lathe((xx,q-.038,z-.021),[(0,.043),(-.047,.046),(-.106,.048),
           (-.111,.046),(-.112,.04),(-.106,.037),(-.011,.028)],S,32,'y')
    ring((xx,q-.148,z-.021),.041,.003,'Ceramic',32,7,'y')
    disk((xx,q-.109,z-.021),.04,.008,B,24,'y')
    for k in range(-3,4):
        a=.009*k
        b=.029-.0016*k*k
        rod((xx+a,q-.117,z-.021-b),(xx+a,q-.117,z-.021+b),.0014,S,7)
        rod((xx-b,q-.115,z-.021+a),(xx+b,q-.115,z-.021+a),.0014,S,7)
    block((.016,q-.081,z-.014),(.057,.029,.082),B,b=.007)
    block((.016,q-.097,z-.014),(.027,.023,.053),'ButtonRed',(-.16,0,0),.004)
    block((.016,q-.103,z+.011),(.029,.028,.009),'ButtonRed',b=.002)
    label('MASTER',(.016,q-.096,z-.045),.009,'Shell')
    block((.07,q-.061,z-.119),(.399,.098,.091),C,b=.014)
    for i,mark in enumerate(['FAN','FOG','WIP','AUX','HAZ','PUMP','IGN','DEM']):
        x=.07+.044*(i-3.5)
        block((x,q-.113,z-.112),(.034,.012,.05),B,b=.004)
        block((x,q-.12,z-.112),(.024,.013,.039),'ButtonRed' if i==4 else S,((.19 if i%4 else -.19),0,0),.002)
        block((x,q-.127,z-.117),(.012,.002,.002),'Shell',b=0)
        label(mark,(x,q-.112,z-.149),.009,'Shell')
    for x in [-.117,.257]:
        for dz in [-.092,-.143]:cap(x,q-.112,z+dz,.0036)
    # Inclined transmission tunnel and accessible centre key pad.
    block((.066,eyey+.482,.414),(.326,1.223,.212),'Alcantara',b=.041)
    block((.066,q-.319,.511),(.286,.394,.052),C,(.17,0,0),.021)
    # Fire extinguisher pull near the door and the A-pillar gusset.
    p=V((-.707,eyey+.514,z+.014))
    rod(p+V((0,.082,-.051)),V((-.856,eyey+.604,z+.053)),.028,C,14)
    block(p+V((0,.111,-.055)),(.088,.153,.111),C,b=.012)
    rod(p+V((0,.087,-.054)),p,.039,C,24)
    disk(p,.036,.03,'ButtonRed',24,'y')
    ring(p-V((0,.016,0)),.028,.0025,'Shell',24,6,'y')
    label('E',p-V((0,.016,0)),.039,'Shell')
