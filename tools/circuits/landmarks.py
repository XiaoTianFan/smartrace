"""Original silhouettes referenced to operator photos, aerials and station notes.
Distances are estimates except for explicitly documented reference dimensions.
"""
import numpy as np
from math import pi,cos,sin,sqrt
from structures import Station,WHITE,ROCK,METAL,DARK,INK
from mesh import up,rgb

def cylinder(q,x,y,z,r,h,col,mat='Tower',n=24):
    q.rod((x,y,z-h/2),(x,y,z+h/2),r,col,mat,n)
    # Cap in paired triangles.
    for k in range(0,n,2):
        pts=[(x+r*cos(j*2*pi/n),y+r*sin(j*2*pi/n),z+h*.5) for j in (k,k+1,k+2)]
        q.panel([(x,y,z+h*.5),*pts],col,mat)

def pylon(q,x,y,h):
    q.box(x,y,h*.45,1.9,2.19,h*1.16,INK,'Tower')
    q.box(x,y,h*.93,2.59,2.91,h*.14,DARK,'Tower')
    q.box(x,y,h-.31,2.78,3.,.14,WHITE)
    q.box(x,y,h*.87,2.85,2.98,.23,q.accent)
    for side in [-1,1]:
        for j in range(20):
            z=h*(.83-j*.031)
            for k,col in enumerate(['ffb62d','eff1e8','cff1f6']):
                q.box(x-.586+k*.559,y+side*1.12,z,.37,.045,h*.014,col)
    q.reserve(x,y,3)

def austin(c):
    q=Station(c,370,1,'AustinTower');q.base[:2]=[351.6,-149.5]
    q.reserve(0,0,52);b=q.box;r=q.rod
    # Tapered lattice supports and two helical stair flights.
    for side in [-1,1]:
        for j in [-1,1]:
            r((side*4,j*3.6,-3.5),(side*3.7,j*2.95,70.5),.26,WHITE,n=8)
        for k in range(12):
            z=k*5.66
            for j in [-1,1]:
                r((side*3.75,j*3.25,z),(side*3.75,-j*3.25,z+5.6),.112,WHITE)
                r((j*3.75,side*3.25,z),(0,side*3.25,z+5.66),.088,WHITE)
        for k in range(72):
            a=k*pi/6;b1=a+pi/6
            r((side*1.68+cos(a)*1.41,sin(a)*1.41,k*.9),(side*1.68+cos(b1)*1.41,sin(b1)*1.41,(k+1)*.9),.27,METAL)
    b(0,0,33,1.3,2.1,73,'a6acb0','Tower')
    b(-1.1,0,67.3,12.7,13.4,1.4,WHITE,'Tower')
    b(-1.1,0,69.6,11.8,12.6,3.26,'608090','Glass')
    # Red steel ribbons wrap over the viewing deck and flare over the amphitheatre.
    for i in range(-9,10):
        y=i*.687
        points=[(-8.2,y,74.6),(-4.8,y,75.9),(1,y,76.5),(4,y,75.9),(5.9,y,74),(6.27,y,71.4),
           (6.42,y,24.4),(7.2,y,20),(8.6,y*1.14,17.7),(11,y*1.53,15.6),(16,y*2.5,13.9),(26,y*3.4,13.3),(42,y*4.5,12.6)]
        for p1,p2 in zip(points,points[1:]):r(p1,p2,.198,'ca1d2c','Tower',6)
    b(24,0,11.95,31,47,.59,'833339','Roof')
    b(29,0,3.5,26,34,15.78,'6c7274')
    pylon(Station(c,3919,1,'AustinScoring'),43,0,25)
    # Rim, hubs, spokes and suspended gondolas at T19.
    q=Station(c,5053,-1,'ObservationWheel')
    # Beyond the far corner of the temporary stand. The rim is almost
    # edge-on on the exit from 18, then opens up as the car turns.
    q.base=np.array([114.5,345.5,5.2])
    q.x=np.array([-.395,.9187,0.])
    q.y=np.array([.9187,.395,0.])
    radius=17.4;axis=20.85
    x=0
    q.reserve(x,0,27)
    for a in [-1,1]:
        for j in [-1,1]:q.rod((x+7*a,j*6,-6),(x,a*1.57,axis),.34,WHITE)
    for k in range(28):
        a=k*2*pi/28;d=a+pi/14
        x1=x+cos(a)*radius;z1=axis+sin(a)*radius
        for side in [-1,1]:
            q.rod((x1,side*1.16,z1),(x+cos(d)*radius,side*1.16,axis+sin(d)*radius),.156,WHITE)
            q.rod((x,side*1.16,axis),(x1,side*1.16,z1),.061,METAL)
        q.box(x1,0,z1-.84,1.68,2.14,1.39,'243a4a','Glass')
        q.box(x1,0,z1-1.6,1.72,2.29,.39,'d9d8d4')
        q.box(x1,0,z1-.15,1.82,2.35,.16,WHITE)
    q.rod((x,1.54,axis),(x,-1.54,axis),1.98,'d3c5aa',n=24)
    from texas import hospitality
    hospitality(c)

def indy(c):
    side=c.a.pit[0]
    q=Station(c,0,side,'Pagoda')
    x=42.5;b=q.box
    q.reserve(x,0,25)
    b(x,0,19.25,13.3,13.4,48.5,'989d9a','Tower')
    for j in range(10):
        z=3.3+4.35*j
        w=24-j*.87;d=36.8-j*1.56
        b(x-1.09,0,z,w,d,3.6,'304a5d','Glass')
        b(x-1.42,0,z+1.94,w+4.7,d+5.2,.69,'c5ccd1','Tower')
        b(x-1.5,0,z-1.55,w+2.6,d+2.6,.32,'727f88')
        for i in range(9):b(x-w/2-1.24,(i/8-.5)*d,z,.16,.19,3.8,METAL,'Steel')
    b(x-1.56,0,45.67,13.48,21.84,3.23,DARK,'Tower')
    b(x-1.56,0,47.26,19.5,25.6,.68,WHITE,'Roof')
    cylinder(q,x-1.56,0,53.59,.128,14.14,WHITE,n=8)
    for k in range(8):b(x-1.59,2.58,60.4-k*.365,.14,4.83,.378,'c74a49' if k%2==0 else 'eeeeea')
    pylon(Station(c,76*side,side,'Scoring'),18.42,0,28.14)
    # Parallel service lane, flags and oval infield barriers.
    for j in range(18):
        q=Station(c,-194+23.2*j,side,'IndyFlags')
        q.box(14.24,0,4.4,.075,.075,8.87,WHITE,'Steel')
        q.panel([(14.24,0,8.87),(14.24,2.25,8.72),(14.24,2.25,7.3),(14.24,0,7.47)],['dc3830','204480','eeeeec'][j%3])

def tents(q,x,y,r=4.32):
    if not q.clear(x,y,2*r,2*r):return
    q.reserve(x,y,1.41*r)
    q.box(x,y,.81,2*r,2*r,4.76,'e5e2de')
    posts=[(x+u*r,y+v*r,3.18) for u,v in [(-1,-1),(-1,1),(1,1),(1,-1)]]
    for j,a in enumerate(posts):
        top=(x,y,3.18+r*.66)
        q.panel([a,posts[(j+1)%4],top,top],'f6f2e8','Roof')
        q.rod(a,(a[0],a[1],-.78),.051,METAL)

def laurentians(c):
    # Open paddock with a freestanding starter's box, corner stairs,
    # white tent on top and a separate slender service shaft.
    q=Station(c,19,1,'QuebecTiming')
    x=q.wall+.9
    q.reserve(x+4,0,11.2)
    q.box(x+8,-6.6,5.2,3.44,3.11,15.22,'e1e4e0','Tower')
    for j in range(3):
        z=j*3.31
        q.box(x+4,0,z+1.14,8.01,15.1,2.82,'aeb6b3','Tower')
        q.box(x+3.92,0,z+1.86,8.42,15.46,1.52,'506778','Glass')
        q.box(x+3.52,0,z+2.76,10.35,16.36,.37,'f1f2ed','Roof')
        for k in range(9):q.box(x-.31,1.91*(k-4),z+1.83,.17,.15,1.67,WHITE)
        for d in [-8.23,8.23]:
            top=z+2.95 if d>0 else z-.32
            bot=z-.32 if d>0 else z+2.95
            q.rod((x-1.17,d,bot),(x+3.82,d,top),.34,ROCK)
            q.rod((x-1.17,d,bot+.98),(x+3.82,d,top+.98),.064,WHITE)
    q.box(x-1.58,0,9.33,.39,14.46,.99,'e0bc32')
    corners=[(x+3+4.72*a,5.91*b,12.13) for a,b in [(-1,-1),(-1,1),(1,1),(1,-1)]]
    for j,v in enumerate(corners):
        q.rod(v,(v[0],v[1],9.11),.091,WHITE)
        q.panel([v,corners[(j+1)%4],(x+3,0,15.06),(x+3,0,15.06)],WHITE,'Roof')
    for s in range(-91,100,14):
        q=Station(c,s,1,'Quebec')
        for x in (28,41):
            if x!=28 or abs(s-19)>16:tents(q,x,0,5.76)
    for side in (-1,1):
        q=Station(c,3430,side,'QuebecFootbridge')
        for k in range(7):q.box(q.wall+1.5,.6*k,4.7-.5*k,2.1,.66,.5,'a19578')
    water(c,-19,1,53,58,109,-3.6,'Lake')

def water(c,s,side,x,w,d,z,id):
    q=Station(c,s,side,id)
    # Quays are bounded by the measured road corridor, including nearby streets.
    for i in range(0,int(d),8):
        y=i-d/2
        if not q.clear(x+w*.5,y,w,8,1.9):continue
        q.reserve(x+w*.41,y,w*.55)
        q.panel([(x,y,z),(x+w,y,z),(x+w,y+8,z),(x,y+8,z)],'397889','Water',[(0,i/12),(w/6,i/12),(w/6,(i+8)/12),(0,(i+8)/12)])
        if id!='Lake':
            q.box(x,y+4,z,.77,8.15,1.24,METAL)
            if i%16==0:
                hull=x+10+(i%48)*.2
                q.box(hull,y,z+.37,15.4,4.2,1.95,WHITE)
                q.box(hull-.84,y,z+1.56,12.8,4.33,.58,DARK,'Glass')
                q.box(hull-1.52,y,z+2.36,10.6,3.94,1.19,WHITE)
                q.box(hull-2.58,y,z+3.27,6.31,3.65,.69,'50636e','Glass')
                q.box(hull-2.58,y,z+3.78,7.22,3.98,.39,WHITE)
                q.rod((hull-4.3,y,z+3.84),(hull-3.75,y,z+9.02),.066,WHITE)
                q.panel([(hull+7.6,y-2.1,z+1.22),(hull+7.6,y+2.1,z+1.22),(hull+12,y,z+1.48),(hull+12,y,z+1.48)],WHITE)
                for a in [-1,1]:q.panel([(hull+7.6,y+a*2.1,z+1.22),(hull+7.6,y+a*2.1,z),(hull+10,y,z),(hull+12,y,z+1.48)],'c8cfca')
    return q

def palm(q,x,y,height):
    # A separate seed keeps the positions of trees and distant buildings
    # stable when adjusting leaf density or stipe details.
    rng=np.random.default_rng(round(height*1.e6))
    q.reserve(x,y,5.9)
    trees=q.b.instances[q.zone]
    turn=rng.uniform(0,2*pi)
    trees.append((q.pos(x,y,0.),turn,(rng.uniform(.83,1.18),rng.uniform(.85,1.17),height/11)))
    if len(trees)>1:return
    # One local-space master shared by all of the editable Blender copies.
    right=np.array([1.,0.,0.])
    ahead=np.array([0.,1.,0.])
    rng=np.random.default_rng(583149)
    phase=1.6
    lean=.5
    shift=np.array([cos(phase),sin(phase)])*lean
    def center(t):
        a,b=shift*max(t,0.)**1.41
        return np.array([a,b,11*t])
    # The scaly root collar and remnant leaf bases thicken the crown.
    levels=[(-.4,.32,'756454'),(.16,.246,'97836c'),(.54,.201,'85725b'),(.9,.19,'736049'),
            (.921,.243,'564431'),(.935,.348,'856c4b'),(.964,.329,'503a2c'),(.98,.405,'695435'),(1.021,.21,'543920')]
    def ring(t,r):
        a=phase+np.linspace(0,2*pi,9)[:,None]
        return center(t)+r*(np.cos(a)*right+np.sin(a)*ahead)
    prev=ring(*levels[0][:2])
    for t,r,color in levels[1:]:
        edge=ring(t,r)
        pts=np.stack((prev[:-1],prev[1:],edge[1:],edge[:-1]),axis=1)
        q.b.add('Bark',pts,rgb(color)*rng.uniform(.90,1.1,(8,1)),zone=q.zone)
        prev=edge
    # Successive leaves spiral about the crown. Emerging leaves point up,
    # older ones curl down. A small torsion keeps edge-on views legible.
    size=1.06
    leaves=26
    for j in range(leaves):
        rank=j/(leaves-1)
        a=phase+j*2.39996+rng.uniform(-.14,.14)
        ray=right*cos(a)+ahead*sin(a)
        side=ahead*cos(a)-right*sin(a)
        root=center(1.015-.068*rank)
        length=size*rng.uniform(3.9,4.67)*(.72+.28*sin(rank*pi*.91))
        half=.1875*length
        pitch=1.41-1.26*rank+rng.uniform(-.155,.155)
        curve=.74+1.65*rank+rng.uniform(-.25,.2)
        twist=rng.uniform(-.72,.72)
        u=np.linspace(0.,1.,6)[:,None]
        theta=pitch-u*curve
        # Integral of ray*cos(theta) + up*sin(theta).
        middle=root+length*((sin(pitch)-np.sin(theta))*ray+(np.cos(theta)-cos(pitch))*up)/curve
        lateral=half*(side*np.cos(twist*u)+up*np.sin(twist*u))
        port=middle-lateral;starboard=middle+lateral
        points=np.stack((port[:-1],starboard[:-1],starboard[1:],port[1:]),axis=1)
        if np.abs(points).max()>16:raise ValueError('Oversize palm prototype')
        start=.5*int(rng.uniform()<.23 or rank>.8)
        lo,hi=start+.003,start+.497
        uv=[[(lo,v),(hi,v),(hi,v+.198),(lo,v+.198)] for v in .005+np.arange(5)*.198]
        tint=rgb('dbe6da' if rank<.82 else 'edc796')*rng.uniform(.85,1.0)
        intensity=(.53+.39*u**.42+.12*(1-rank)).reshape(-1)
        q.b.add('Fronds',points,intensity[np.arange(5)[:,None]+[0,0,1,1]][:,:,None]*tint,uv,zone=q.zone)

def palms(c):
    for s in np.arange(0,c.L,22):
        for side in [1,-1]:
            q=Station(c,s,side,'Palms')
            x=q.wall+5.+c.rng.uniform(0,3.)
            if not q.clear(x,0,6,6) or abs(c.start[q.i])<296:continue
            if c.a.rails=='marina' and .72<s/c.L<.88:continue
            if c.id=='sepang' and s>.79*c.L and side==1:continue
            if not c.rng.random()<.61:continue
            if any(np.linalg.norm(q.pos(x,0,0)-p)<d+3. for p,d in c.obstacles):continue
            palm(q,x,0,c.rng.uniform(8,14))

def marina(c):
    old=c.name.endswith('2009')
    crossing=.844 if old else .837
    q=Station(c,c.L*crossing,1,'MarinaHotel')
    q.reserve(37,0,47);q.reserve(-47,0,54)
    # Elliptical hotel drums, silver horizontal lips and panoramic glazing.
    for cx,cy,h,rx,ry in [(38.,-6.5,28.7,18.8,35.75),(-48.,9.,31.5,22.,48.)]:
        def xy(j,r=1,z=0):
            a=j*2*pi/36
            return (cx+r*cos(a)*rx,cy+r*sin(a)*ry,z)
        for j in range(36):
            for k in range(8):
                z=h*k/8
                q.panel([xy(j,1,z-.15),xy(j+1,1,z-.15),xy(j+1,1,z+h/8),xy(j,1,z+h/8)],'304c64' if k%2 else '455e78','Glass')
                q.panel([xy(j,1.034,z-.16),xy(j+1,1.034,z-.16),xy(j+1,1.034,z+.24),xy(j,1.034,z+.24)],'dbd8ed','Tower')
                if j%3==0:q.panel([xy(j,1.012,z+1.1),xy(j+1,1.012,z+1.1),xy(j+1,1.012,z+1.58),xy(j,1.012,z+1.58)],'ffd7ac','Lamp')
        # Open woven envelope with alternating diamond panels.
        def knot(j,k):
            t=k/10.;a=(j+.5*(k%2))*pi/22
            r=1.18+.057*sin(t*pi)-.39*t**4
            return (cx+rx*r*cos(a),cy+ry*r*sin(a),5+t*(h+4)+2.3*cos(a+.7))
        for j in range(44):
            q.rod(knot(j,0),knot(j+1,0),.24,'b5c3ce','Tower',6)
            if j%3==0:
                q.rod(knot(j,0),xy(j*36/44,1.001,2.1),.24,WHITE,'Tower',6)
                q.rod(knot(j,0),xy(j*36/44,1.001,10.1),.21,WHITE,'Tower',6)
            for k in range(10):
                a=knot(j,k)
                for d in [0,1 if k%2 else -1]:
                    q.rod(a,knot(j+d,k+1),.11,'d4d3ee','Tower',4)
                if k in [3,6,9] and j%2==0:q.rod(a,knot(j+1,k),.08,'c4a8fb','Lamp',4)
            q.panel([knot(j,10),knot(j+1,10),(cx,cy,h+11),(cx,cy,h+11)],'a2a3b0','Roof')
        for j in range(36):
            q.rod(xy(j,1.009,.1),xy(j,1.009,h),.147,'afaeba','Tower',5)
    # Suspended bridge with a swept double-diagonal canopy.
    q.box(0,0,14.3,60,13,4.34,'466079','Glass')
    for z in (12.24,16.45):q.box(0,0,z,62,14.1,.54,WHITE,'Bridge')
    def bridge(i,j):
        a=j*pi/12
        t=(i+.5*(j%2))/18
        return (-29.+56*t,-10*cos(a),10.85+(10+5.25*abs(2*t-1))*sin(a))
    for j in range(12):
        for i in range(18):
            for k in [0,1 if j%2 else -1]:
                q.rod(bridge(i,j),bridge(i+k,j+1),.13,'dccde8','Bridge',4)
            if j%3==0:q.rod(bridge(i,j),bridge(i+1,j),.096,'b39fff','Lamp',5)
    water(c,c.L*(.793 if old else .78),-1,19.,42.,114.,-.54,'Marina')
    water(c,c.L*crossing,-1,74.,63.,105.,-.54,'Marina')
    # Light poles and arrays follow the evening venue on both sides.
    for index,s in enumerate(np.arange(0,c.L,44.)):
        for side in [-1,1]:
            q=Station(c,s,side,'Floodlights'+str(int(s//720)))
            x=q.wall+.84
            if .824<s/c.L<.853 or not q.clear(x,0,1,1) or abs(c.start[q.i])<211:continue
            h=17.6 if index%2 else 15.5
            q.box(x,0,h/2-.75,.226,.226,h+2.2,METAL,'Steel')
            q.box(x-.63,0,h,.6,3.34,1.3,'64627a')
            q.box(x-1.,0,h,.11,3.12,1.12,WHITE,'Lamp')
            q.box(x-1.06,0,h,.35,.095,1.26,DARK)
    # Distant stepped tower blocks beyond the harbour, with roof crowns.
    for i in range(17):
        q=Station(c,c.L*(.713+i*.012),-1,'Skyline')
        x=c.rng.uniform(197,311)
        if not q.clear(x,0,64,49,24):continue
        h=c.rng.uniform(21,69)
        # Midrise apartment blocks and hotel wings have different setbacks,
        # slab projections and vertical service cores. Keep them out of the
        # protected road corridor, and leave gaps between adjacent silhouettes.
        rng=np.random.default_rng(7963+i*23)
        floors=max(5,round(h/3.9));h=3.9*floors
        dx,dy=rng.uniform(19,32),rng.uniform(24,39)
        tone=['a09984','bcb8a6','7593a3','d4c5bc'][i%4]
        glass=['536775','66717a','739aa6','536f84'][i%4]
        q.box(x,0,h/2-4,dx,dy,h+8,glass,'Glass')
        q.box(x+.19*dx,-.13*dy,h+1,dx*.36,dy*.46,4.7,tone)
        q.box(x+.16*dx,-.11*dy,h+2,dx*.23,dy*.33,4.73,'788286')
        q.box(x,-dy*.36,h/2,dx+.94,dy*.18,h+3.7,tone)
        q.box(x+dx*.29,0,h/2,dx*.22,dy+.72,h+.8,tone)
        for k in [-1,1]:
            q.box(x+k*dx*.5,0,h/2,.98,dy*.19,h+1.5,tone)
            q.box(x,dy*k*.5,h/2,.74*dx,.86,h+1.5,tone)
            for m in range(-5,6):
                q.box(x+k*dx*.51,dy*m*.087,h/2,.82,.23,h+.16,'b5b7ac')
        for j in range(floors+1):
            step=j*3.9
            lip=.45 if i%2==1 else (1.62 if j<floors*.69 else .76)
            q.box(x,0,step,dx+lip,dy+lip,.28 if j%3 else .61,tone)
            for k in [-1,1]:
                for m in [-4,-3,-2,1,2,3,4]:
                    if rng.random()>.39:continue
                    q.box(x+k*dx*.5,dy*(m+.5)*.087,step-1.97,.147,dy*.077,2.81,
                          'e0cf95' if rng.random()>.5 else '354d5e','Glass')
        if i%3==0:
            q.rod((x,0,h),(x,0,h+7.66),.163,METAL)
            q.box(x,0,h+7.7,.23,.23,.38,'ee4538','Lamp')
    palms(c)

def lotus(c):
    q=Station(c,c.L*.928,1,'Lotus')
    x=55.
    q.reserve(x,0,30)
    cylinder(q,x,0,6,4.65,21,METAL)
    cylinder(q,x,0,13,10.4,4.5,'517088','Glass')
    for j in range(18):
        a=j*2*pi/18;d=pi/18
        def leaf(s,t):
            angle=a+d*s
            radius=t*(28.7+1.25*cos(pi*s*.5))
            return (x+radius*cos(angle),radius*sin(angle),17.1+3.6*sin(t*pi*.8)+t*3.88*cos(s*pi*.5))
        for k in range(4):
            for i in range(4):
                p=k*.25;u=i*.5-1
                q.panel([leaf(u,p),leaf(u+.5,p),leaf(u+.5,p+.25),leaf(u,p+.25)],'f1f2e9' if i in (1,2) else 'cfdcda','Roof')
            q.rod(leaf(-1,k/4),leaf(-1,(k+1)/4),.22,'748a86')
        q.rod((x,0,9),leaf(0,.8),.21,WHITE)
    cylinder(q,x,0,19.7,1.78,6,WHITE)
    palms(c)

def landmarks(c):
    if c.region:return c.region.landmarks(c)
    if c.name.startswith('indy-'):indy(c)
    elif c.id=='cota':austin(c)
    elif c.id=='mont-tremblant':laurentians(c)
    elif c.id=='yas-marina':marina(c)
    elif c.id=='sepang':lotus(c)
    else:europe(c)

def lounge(q,x,depth,n=4):
    if not q.clear(x,0,13,depth):return
    q.reserve(x,0,depth*.65)
    q.box(x,0,4.,12.,depth,15.4,'94928b','Tower')
    for k in range(n):
        z=4.1+3.27*k
        q.box(x,0,z,14.,depth,3.39,'385369','Glass')
        q.box(x,0,z+1.58,15.8,depth+2.1,.53,'e5e7e3','Tower')
        q.box(x-7.1,0,z-.22,.33,depth+.4,.23,ROCK)
        for j in range(-4,5):q.box(x-7.1,depth*j/9,z,.14,.14,3.36,WHITE,'Steel')
    q.box(x,0,z+2.1,10,depth*.86,.58,METAL,'Roof')
    q.rod((x-2,0,z+1.8),(x-2,0,z+9.77),.071,METAL)
    q.panel([(x-2,0,z+9.7),(x-2,3.2,z+9.6),(x-2,3.2,z+7.88),(x-2,0,z+7.62)],q.color)

def round_tower(q,x,r,n):
    q.reserve(x,0,1.33*r)
    cylinder(q,x,0,1,5.,12.6,ROCK)
    for j in range(n):
        cylinder(q,x,0,7.12+j*3.34,r,3.29,'344e5c','Glass',32)
        cylinder(q,x,0,8.76+j*3.34,r+1.66,.52,'e0e4e1','Tower',32)
    cylinder(q,x,0,9.01+(n-1)*3.34,r*.82,1.78,'9b9d9a')
    q.rod((x,0,7+3.34*n),(x,0,18+3.34*n),.135)

def europe(c):
    name=c.id
    if name=='jarama':
        q=Station(c,c.L*.448,1,'PegasoArch')
        # A 62.2 metre cambered arch cresting 12.5 metres above the circuit.
        def point(a,d,h):return (31.1*cos(a),d,(12.5-h)*sin(a)-2*abs(cos(a))**4)
        for j in range(38):
            a=j*pi/38;b=a+pi/38
            for y in [-2.12,2.12]:
                q.panel([point(a,y,0),point(a,y,3.69),point(b,y,3.69),point(b,y,0)],'232428','Bridge')
                q.rod(point(a,y,.49),point(b,y,.49),.081,'e4d8bc')
            for h in [0,3.69]:
                q.panel([point(a,-2.12,h),point(a,2.12,h),point(b,2.12,h),point(b,-2.12,h)],'272a2e','Bridge')
        q.sign('J A R A M A',(0,-2.18,10.49),2.27)
        q=Station(c,103,-1,'JaramaControl')
        q.box(34,0,6,7.33,8.47,17.6,'c6c7c4','Tower')
        for i in range(3):
            z=13.81+i*3.82
            q.box(33,0,z,15.6,14.58,3.62,'243949','Glass')
            q.box(33,0,z+1.79,16.2,15.1,.44,WHITE)
            for j in range(-4,5):q.box(25.14,j*1.73,z,.125,.09,3.45,METAL,'Steel')
        q.box(33,0,24.83,15.83,14.96,2.96,'b4b8be','Tower')
        q.reserve(34,0,13)
    elif name=='portimao':
        round_tower(Station(c,.423*c.L,1,'Algarve'),53.,11.72,5)
        lounge(Station(c,55,-1,'Media'),41,24)
        for j in range(13):
            q=Station(c,1012+213*j,-1 if j%2 else 1,'Village')
            if not q.clear(121,0,18,12):continue
            q.box(121,0,7.1,18.4,12,16,WHITE)
            q.box(121,0,15.2,19.6,13,.82,'c47849','Roof')
    elif name=='istanbul':
        for i,m in enumerate([-24,338]):
            q=Station(c,m,1,'IstanbulTowers')
            x=34.
            lounge(q,x,29.,5)
            for side in [-1,1]:
                cylinder(q,x+side*4.61,6,10.2,1.77,27.8,'eeeae3')
                cylinder(q,x+side*4.61,6,24.,2.42,1.8,'387e97')
            q.box(x,0,21.,14.97,31.,1.23,'e7e6e1','Roof')
        for m in [2784,3462,4812]:
            q=Station(c,m,-1,'Marshal')
            tents(q,q.wall+10,0,5)
    elif name=='red-bull-ring':
        # Steel ring above the infield. The team livery and signs are original.
        q=Station(c,693,-1,'Spielberg')
        x=102.;radius=12.1
        if q.clear(x,0,31,33):
            q.reserve(x,0,19)
            for j in range(44):
                def rim(k):
                    a=k*2*pi/44
                    return (x+radius*cos(a)*.38,radius*cos(a),radius*sin(a)+10.18)
                q.rod(rim(j),rim(j+1),.57,'c5c9c6',n=8)
            q.box(x,0,.93,12.63,28.,6.84,ROCK)
        lounge(Station(c,-109,-1,'RingControl'),35,17.68,4)
        for j in range(13):
            q=Station(c,1138+13.1*j,1,'CrestVillage')
            tents(q,q.wall+27.,0,5.6)
    elif name=='hockenheim':
        round_tower(Station(c,-127,-1,'MotiveTower'),43.5,10.6,6)
        for m in [3404,3650,3916,4120,4395]:
            q=Station(c,m,-1 if m>3540 and m<4030 else 1,'Stadium')
            x=q.wall+21.
            if q.clear(x,0,19,26):lounge(q,x,24,3)
    elif name=='brands-hatch':
        q=Station(c,-107,-1,'Kent')
        x=24.23;q.reserve(x,0,10.8)
        q.box(x+1,0,4.62,9.28,12.58,14.9,'c4c9c4','Tower')
        for j in range(4):
            z=2.46+3.28*j
            cylinder(q,x-1.77,0,z,5.31,3.18,'36535a','Glass',28)
            cylinder(q,x-1.77,0,z+1.43,5.92,.56,'be2928' if j==3 else 'bdbfbf','Tower',28)
            for i in range(11):
                t=pi*(.5+i/10)
                q.box(x-1.77+5.26*cos(t),5.26*sin(t),z,.19,.17,3.1,ROCK)
        q.box(x+1,0,15.37,3.2,3.83,2.12,WHITE)
        q.rod((x-1.91,0,13.44),(x-1.91,0,22.12),.102,WHITE)
        round_tower(Station(c,938,1,'Kent'),32.,7.85,2)
        for j in range(9):
            q=Station(c,104-13.23*j,-1,'Kent')
            tents(q,43,0,5.54)
    elif name=='silverstone':
        q=Station(c,-172,-1,'TheWing')
        lounge(q,39,42.5,3)
        # Former pit straight and long low airfield hangars behind Woodcote.
        for j in range(23):
            q=Station(c,2430+12.83*j,-1,'OldPits')
            x=q.wall+16
            if not q.clear(x,0,18,14):continue
            q.reserve(x,0,14)
            q.box(x,0,1.11,15,13.8,9.8,'acb5b8')
            q.box(x-7.6,0,2.1,.31,10.33,4.2,'64686e')
            q.box(x,0,7.1,15.23,13.24,3.1,'4a5861','Glass')
            q.box(x,0,8.98,17.4,14.39,.78,'ebf1ec','Roof')
        for m in [1330,1491,1905,3214]:
            q=Station(c,m,1,'Airfield')
            if not q.clear(100,0,45,64,15):continue
            q.box(100,0,2.,45,64,16.54,'949b9e')
            for k in range(2):
                q.panel([(77.5+k*22.5,-32,10+3*k),(77.5+k*22.5,32,10+3*k),
                        (100+k*22.5,32,13-3*k),(100+k*22.5,-32,13-3*k)],'6b7479','Roof')
    elif name=='spa-francorchamps':
        # Old endurance garages beside the downhill chute.
        for j in range(20):
            q=Station(c,442+j*13.2,-1,'EndurancePits')
            x=q.wall+10.2
            if not q.clear(x,0,15,13):continue
            q.reserve(x,0,14.)
            q.box(x,0,.94,14.7,14.,10.5,'a39d8f')
            q.box(x-7.43,0,2.1,.32,10.8,4.15,'55585d')
            q.box(x-7.32,0,5.1,1.27,13.44,1.65,'31404b','Glass')
            q.box(x,0,6.32,17.54,14,.55,WHITE,'Roof')
        lounge(Station(c,98,-1,'Control'),36,19,4)
        q=Station(c,954,1,'Chalet')
        x=q.wall+28
        if q.clear(x,0,14,26):
            q.box(x,0,8.6,14,24,21,'dad8c5')
            for side in [-1,1]:
                q.panel([(x,-13,24.7),(x+side*8,-13,19),(x+side*8,13,19),(x,13,24.7)],'994e43','Roof')
