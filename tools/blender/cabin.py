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
