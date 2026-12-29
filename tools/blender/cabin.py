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
        tube(post,.026,S,16,6)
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
        tube([(s*X*.922,.265,.939),(s*X*.89,.294,.926),(s*X*.925,.256,.875),
              (s*X*.919,.147,.836)],.005,B,7,4)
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
    # Toggle guards and screws on the recessed centre panel.
    for side in both:
        x=.058+side*.117
        tube([(x,q-.082,z-.011),(x,q-.093,z-.072),(x,q-.143,z-.261)],.0024,S,8)
        for j in [0,2,4]:
            disk((x,q-.087-j*.0135,z-.032-j*.061),.005,.004,S,10,'y')
    if not H:
        # The GT has one sweep registered to the outer glass, visible
        # from either camera. Close the small gap at the dashboard seal.
        for s in both:
            tube([(s*.793,.297,.822),(s*.751,.354,.833),(s*.586,.431,.828),
                  (s*.343,.47,.834),(0,.501,.837)],.022,'Alcantara',12,6)
        return
    # Anchored wiper arm and blade. The hinge sits on top of the cowl.
    pivot=(-.268,q+.402,z+.09)
    disk(pivot,.022,.013,B,18,'z')
    disk((pivot[0],pivot[1],pivot[2]+.009),.012,.012,S,6,'z')
    tube([pivot,(-.179,q+.463,z+.104),(-.075,q+.516,z+.115),
          (.077,q+.553,z+.122)],.008,S,10,4)
    tube([(-.226,q+.439,z+.103),(-.104,q+.508,z+.128),
          (.057,q+.549,z+.12)],.004,B,8,4)
    blade=[(-.186,q+.546,z+.087),(.075,q+.552,z+.122),(.482,q+.516,z+.135)]
    tube(blade,.006,C,10,7)
    tube([(x,y+.002,h+.008) for x,y,h in blade],.003,B,8,7)
    for x,y,h in [blade[1],(-.075,q+.516,z+.115)]:
        disk((x,y-.009,h),.008,.006,S,12,'y')

def closed_interior(windshield):
    # Driver-only trim with padded tubular roll cage, split dash, vents and toggles.
    joint('Interior')
    ceiling=eyez+(.263 if H else .171)
    block((0,eyey,.0+ceiling),(w,.947,.054),'Alcantara',b=.021)
    block((0,eyey+.369,ceiling-.03),(w,.138,.064),C,b=.03)
    for s in both:
        rod((s*X*.918,eyey+.754,.925),(s*X*.944,eyey-.266,.604),.027,S)
        rod((s*X*.926,eyey+.736,.528),(s*X*.944,eyey-.235,.884),.03,S)
        block((s*X*.919,eyey+.238,.573),(.156,1.222,.602),'Alcantara',b=.032)
        block((s*X*.953,eyey+.301,.884),(.085,1.232,.04),C,b=.012)
        block((s*.597,.489,.806),(.189,.113,.089),B,b=.027)
    rod((-.652,eyey+.272,ceiling-.069),(.752,eyey+.272,ceiling-.069),.025,S)
    # Upper windscreen dark sun strip and cross-car reinforcement.
    tube([(-.706,eyey+.466,ceiling-.081),(-.407,eyey+.49,ceiling-.085),(.0,eyey+.5,ceiling-.086),(.711,eyey+.466,ceiling-.081)],.029,C,12,7)
    # Headliner closes the sun strip. Tilt the mirror glass and its surround
    # together, with a constant offset along the assembly's local normal.
    block((0,eyey+.473,ceiling-.018),(1.48,.085,.128),'Alcantara',b=.016)
    center=(eyex+.283,eyey+.512,eyez+.114) if H else (eyex+.329,eyey+.553,eyez+.043)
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
    block((eyex,q,z+.047),(.471,.2,.157),C,b=.068,k=7)
    block((eyex,q-.092,z+.026),(.315,.056,.136),B,b=.02)
    joint('DashLeds',(eyex,q-.13,z+.073),'Interior')
    for i in range(15):
        block(((i-7)*.016,.007,0),(.014,.009,.011),B,b=.002)
    use('Interior')
    for x in [-.672,.446,.646]:
        disk((x,q-.011,z-.043),.069,.088,B,36,'y')
        ring((x,q-.058,z-.043),.064,.006,S,36,8,'y')
        for i in range(-3,4):
            block((x,q-.058,z-.043+i*.014),(.114-.006*i*i,.009,.005),S,b=.001)
    # Flush switches on an inclined carbon centre console.
    block((.058,q-.038,z-.147),(.254,.079,.34),C,(-.22,0,0),.018)
    rows=[('PIT','RAD','ABS','IGN'),('WIP','FAN','AUX','MAP'),('FUEL','DEM','TC','DRK'),('LIM','NAV','RST','REV'),('OIL','AIR','RUN','OFF')]
    for j in range(5):
        for i in range(4):
            x=.058+(i-1.5)*.057;zz=z-.022-j*.061
            y=q-.083-.0135*j
            disk((x,y,zz),.018,.014,B,20,'y')
            ring((x,y-.007,zz),.015,.0018,S,18,6,'y')
            disk((x,y-.009,zz),.012,.009,['ButtonRed','Yellow','Ice','ButtonGreen',M][(i+j)%5],18,'y')
            label(rows[j][i],(x,y-.009,zz+.024),.016,'Shell',(pi/2-.22,0,0))
    block((.058,eyey+.482,.475),(.304,1.223,.196),C,b=.031)
    rod((.012,eyey+.447,.539),(.022,eyey+.379,z-.14),.018,M)
    ell((.022,eyey+.379,z-.14),(.036,.035,.052),'Alcantara',n=24,k=11)
    forward_trim(ceiling,windshield,q,z)
