"""Permanent venues. Local meter anchors are measured along the GP lap."""
from math import cos,sin,pi
import numpy as np
from mesh import up,rgb
from road import between
from layouts import L,R,RED,GREEN
from structures import Station,WHITE,METAL,ROCK,DARK,INK
from landmarks import pylon,tents,cylinder
from europe26 import WALKS
from europe26_parts import clear,crossing,flag,lattice,nameplate,pivot,screen


def site(c):
    for station,label,hue in WALKS[c.id]:
        crossing(c,station,label,hue,37 if c.id=='imola' else 48,glass=c.id!='imola')


def control(q,x,y,w,d,floors,edge,glass='456071'):
    if not clear(q,x,y,w+3,d+3):return
    q.reserve(x,y,max(w,d)*.71)
    b=q.box
    b(x,y,-.84,w,d,9.34,'abaead','Tower')
    for k in range(floors):
        z=3.71+3.44*k
        b(x,y,z+1.54,w+.45,d+.42,3.06,glass,'Glass')
        b(x-.52,y,z,w+2.96,d+1.73,.81,edge)
        b(x-.32,y,z+.49,w+2.48,d+1.76,.12,WHITE)
        for j in range(6):b(x-w/2-.34,y+d*(j/5-.5),z+1.83,.21,.14,3.27,METAL,'Steel')
    h=3.68+floors*3.44
    b(x-.5,y,h,w+3.61,d+2,.56,edge,'Tower')
    b(x,y,h+1.43,w*.57,d*.57,2.71,'989d9e')
    for j in (-1,1):
        q.rod((x+1,y+j*2,h+1),(x+1,y+j*2,h+8.41+j*2.1),.092,METAL)
    return h


def club(c,station,side,dist,n,facade='e0dddd'):
    for j in range(n):
        q=Station(c,station,side,'Hospitality')
        y=10.3*(j-(n-1)*.5)
        x=dist
        if not clear(q,x,y,16,10.2,4):continue
        q.reserve(x,y,10)
        q.box(x,y,.64,14.87,10.26,8,facade)
        q.box(x+.68,y,6.05,12.75,10.26,2.94,'526370','Glass')
        q.box(x-7.39,y,4.43,1.53,10.36,.48,facade)
        q.box(x-7.78,y,5.16,.13,10.36,1.1,'395566','Glass')
        for k in (-1,1):
            q.panel([(x-8,y+5.17*k,7.89),(x+8,y+5.17*k,7.89),
                     (x+8,y,10.39),(x-8,y,10.39)],WHITE,'Roof')
            q.rod((x-7.35,y+5.1*k,4.49),(x-7.35,y+5.1*k,7.98),.088,METAL)


def house(c,station,side,dist,angle=0.,wide=12.,depth=16.,elevation=0.,color='c78352'):
    """Low terracotta farm buildings at the edge of the Imola park."""
    q=Station(c,station,side,'Farmhouses')
    q.base=q.pos(dist,0,elevation)
    pivot(q,angle)
    if not clear(q,0,0,wide+2,depth+2,4,True):return
    q.reserve(0,0,max(wide,depth)*.65)
    x=wide*.5
    y=depth*.5
    q.box(0,0,-.46,wide,depth,14.79,color)
    for j in [-1,1]:
        q.panel([(j*(x+.6),-y-.63,6.88),(0,-y-.63,9.85),(0,y+.63,9.85),(j*(x+.6),y+.63,6.88)],'965035','Roof')
        q.panel([(-x,j*y,6.87),(x,j*y,6.87),(0,j*y,9.72),(0,j*y,9.72)],color)
        q.box(j*(x+.42),0,6.87,.32,depth+1.35,.25,'745044')
        for k in range(3):
            for l in range(2):
                xx=(k-1)*wide*.29
                z=1.74+l*3.25
                q.box(xx,j*(y+.04),z,1.45,.22,1.98,'3b484a','Glass')
                q.box(xx,j*(y+.12),z-1,1.73,.28,.18,'d3c7ab')
                q.box(j*(x+.07),(k-1)*depth*.29,z,.18,1.45,2.02,'424747','Glass')
    q.box(1.87,y*.47,9.64,1.04,.89,2.8,'ad775c')
    q.box(1.87,y*.47,11.07,1.27,1.12,.29,'6f5b50')


def main_roof(c,solar,wrap):
    """Skylights, photovoltaic strips and the barrel return at Montmeló."""
    a,b,style=c.a.seating
    n=round((b-a)/20)
    d=(b-a)/n
    for i in range(n):
        q=Station(c,a+d*(i+.5),L,'GrandstandRoof')
        x=q.wall+4.7
        z=1.45+(17.8*.45+1.7)+(17.8*.51+1.7)+3.3
        if solar:
            for offset in (4.54,10.97):
                q.box(x+offset,0,z+.27,4.94,d-.66,.12,'445469','Glass')
                for j in (-1,0,1):q.box(x+offset,d*.256*j,z+.35,5,.042,.04,'9aa0a6')
        if wrap:
            # Return the aluminium skin in a quarter circle at the rear.
            def pt(j,v):
                angle=j*pi/12
                return x+19.94+2.38*sin(angle),v,z-2.18+2.38*cos(angle)
            for j in range(6):
                q.panel([pt(j,-.512*d),pt(j,.512*d),pt(j+1,.512*d),pt(j+1,-.512*d)],'cccecc','Roof')
            q.rod((x+22.11,-.45*d,-5),(x+22.11,-.45*d,z-2.28),.26,WHITE)
        else:
            q.rod((x+19.8,-.42*d,6),(x+23.1,-.42*d,-3.4),.32,'949b9d','Steel')
            q.rod((x+17.3,-.42*d,-3.4),(x+20.7,-.42*d,z-.09),.31,'c1c5c4','Steel')


def rooftop(c):
    # Red cantilever across the approach to T10, with projecting glass
    # returns and the occupied upper lookout at its paddock end.
    q=Station(c,3368,L,'CircuitRooftop')
    a=max(q.wall+3.6,24)
    b=max(abs(c.away[R]['end'][q.i])+3.6,32)
    mid=(a-b)*.5
    w=a+b
    crimson='ba2531'
    for x in (a,-b):
        q.reserve(x,0,12)
        q.box(x,0,1.34,5.3,9.8,17.13,'b1aeaa','Bridge')
        q.box(x,0,8.22,9.6,11,.86,'969a9d','Bridge')
        for j in (-1,1):q.rod((x,4.06*j,3.6),(x+(7 if x>0 else -7),5.02*j,9.68),.19,METAL)
    q.box(mid,0,9.1,w+13.5,11,1.81,'9ea3a2','Bridge')
    q.box(mid,0,10.18,w+18.4,13.2,1.28,crimson,'Bridge')
    q.box(mid,0,12.52,w+16.4,12.57,3.43,'355467','Glass')
    q.box(mid,0,14.77,w+19.2,14.8,1.29,crimson,'Bridge')
    q.box(mid,0,15.39,w+20.6,15.8,.19,WHITE,'Roof')
    for x in np.arange(-b-8,a+8,3.1):q.rod((x,-6.39,10.51),(x+.43,-6.39,14.27),.078,METAL)
    q.box(-b-1.4,0,17.1,9.5,9.14,3.37,'425968','Glass')
    q.box(-b-1.4,0,18.83,14.32,11.53,.36,WHITE,'Roof')
    for k in range(4):
        for j in (-1,1):q.box(-b-5.6+k*2.61,4.96*j,17.24,.48,.91,4.03,crimson)
    q.box(-b-2,0,16.02,14.97,12.97,.91,'517388','Glass')
    q.sign('C A T A L U N Y A',(0,-5.57,9.08),1.53,True,WHITE)


def barcelona(c):
    site(c)
    main_roof(c,True,True)
    rooftop(c)
    q=Station(c,-87,R,'TimingTower')
    h=control(q,30,0,14,17,5,'b82635')
    if h:
        q.box(19.81,0,h-.53,1.15,20.82,3.97,'b72435')
        nameplate(q,'B A R C E L O N A',19.18,0,h-.39,1.49)
        q.box(31,0,h+1.13,5.8,6.25,3.43,'42606d','Glass')
    pylon(Station(c,331,R,'Scoring'),24,0,25.6)
    for s,side in [(751,R),(926,L),(1603,L),(2884,R),(3512,R),(4295,R)]:
        screen(c,s,side,dist=8,angle=.61)
    for j in range(6):
        q=Station(c,305+j*9.3,L,'Flags')
        flag(q,q.wall+2.1,0,0,('b82735','f4bc32','b82735'),7.9)
    club(c,115,R,67,8)
    club(c,4194,L,77,5)
    # Between Campsa and La Caixa the back of the T12 stand faces the
    # approaching car. Steel stairs, a low screen and a folded fascia soften
    # the otherwise blank concrete rear wall.
    q=Station(c,3768,L,'StadiumRear')
    x=max(abs(c.away[L]['end'][c.pt(3768+k*9)]) for k in (-1,0,1))+20.31
    for i in range(9):
        y=(i-4)*15.95
        if not clear(q,x,y,2.08,16.28):continue
        q.box(x,y,5.76,.57,16.07,2.82,'9b2632')
        q.box(x+.17,y,7.26,.39,16.09,.23,'e7c259')
        q.box(x+.24,y,1.86,.63,16.04,.64,'a5938e')
        for d in (-1,1):
            q.rod((x+.33,y+7.59*d,-3.81),(x+.33,y-7.59*d,5.51),.122,'747c82')
            q.rod((x+.53,y+7.79*d,-5.61),(x+.53,y+7.79*d,7.59),.163,'767984')
    # The distant paddock factories leave the stadium and the T3 banks open.
    for st,side,off in [(418,L,148),(775,L,181),(1840,L,199),(4269,L,158)]:
        q=Station(c,st,side,'IndustrialPark')
        for j in (-1,0,1):
            if not clear(q,off,75*j,48,66,8):continue
            q.reserve(off,75*j,42)
            q.box(off,75*j,1.22,48,65,20,'bdbeb6')
            q.box(off,75*j,11.41,49.4,66,.89,'dee1dc','Roof')
            q.box(off-24.26,75*j,8.92,.62,60,1.44,'495961','Glass')


def hungaroring(c):
    from asia26 import _wheel
    site(c)
    main_roof(c,True,False)
    # The fan zone shows up on the left on both approaches to the bowl.
    q=Station(c,3500,L,'FanWheel')
    q.base=q.pos(67,-8,0)
    pivot(q,1.39)
    if not q.clear(0,0,46.,19.,gap=3):raise ValueError('Fan zone clearance')
    _wheel(q,21,23.8,24,'e9e8e2')
    # Striped, faceted race control on the infield side of the T1 bowl.
    q=Station(c,655,R,'Mogyorod')
    x=q.wall+19.6
    if clear(q,x,0,20,26):
        q.reserve(x,0,16.6)
        q.box(x,0,3.5,15.15,20.63,16.6,'d4d3ce')
        q.box(x,0,13.2,15.53,20.92,11.11,'3d4c55','Glass')
        q.box(x,0,18.9,16.04,21.46,.53,WHITE,'Roof')
        for j in range(10):
            for k in range(3):
                for side in [-1,1]:
                    if (2*j+k+side)%5 in (0,1,4):
                        q.box(x+7.92*side,2.09*(j-4.5),8.2+4.23*k,.54,1.76,4.22,'dad8d2')
                        q.box(x+1.59*(j-4.5),10.61*side,8.2+4.23*k,1.41,.49,4.22,'d4d3cc')
        q.box(x+12,0,4.74,19,31,1.06,WHITE)
        q.box(x+11,0,2.1,18.4,30.45,4.3,'344556','Glass')
    for s in (460,1877):
        q=Station(c,s,L,'Broadcast')
        x=q.wall+41
        if not clear(q,x,0,16,16):continue
        q.reserve(x,0,8)
        lattice(q,x,0,-4,26,4.7,'8a3435')
        for z in [21.3,23.9]:
            cylinder(q,x,0,z,5.42,.61,'9b3239',n=12)
        cylinder(q,x,0,22.7,4.09,2.51,'4e636c','Glass',12)
        for j in [-1,1]:
            q.rod((x+2*j,0,22),(x+2*j,0,30),.103,WHITE)
    pylon(Station(c,361,R,'Scoring'),25,0,23.1)
    club(c,-113,L,50,7)
    club(c,93,R,63,11)
    for s,side in [(329,R),(550,R),(1126,L),(2419,L),(3617,R),(4077,R)]:
        screen(c,s,side,dist=7.5,angle=.52)
    for j in range(8):
        q=Station(c,-161+j*11.2,L,'Flags')
        flag(q,q.wall+2.2,0,0,('c12c38',WHITE,'26744c'),7.2)
    for j in range(4):
        house(c,2740+j*44,L,142,.46,11,17,4,'ddc29e')


def dune(c,a,b,side,peak,depth):
    """Coastal ridges rise just behind the barrier, with sand in the hollows."""
    s=c.s
    f=between(s,a,b,min(33,(b-a)/4))
    wall=abs(c.away[side]['end'])
    # Flat field coordinates beyond the tilted bank. Meeting the tilt at
    # the wall avoids the 18-degree surface being extended through a dune.
    width=np.clip(c.away[side]['limit']-wall-1.3,0,depth)
    h=c.path[:,2]+side*wall*c.normal[:,2]
    active=(f>.01)&(width>1)
    ridge=(.71+.16*np.sin(.071*s)+.12*np.cos(.023*s))
    t=peak*ridge*f*np.minimum(1,width/14)
    x0=wall+.42
    def p(frac,z):
        pt=c.path+c.normal*(side*(x0+width*frac))[:,None]
        pt[:,2]=h+z
        return pt
    line=[p(0,-4),p(.06,-.16),p(.33,t*.69),p(.54,t),p(.65,t*.94),p(.96,-6.3)]
    for j,(lo,hi) in enumerate(zip(line,line[1:])):
        ids=np.flatnonzero(active)
        nxt=(ids+1)%c.n
        pts=np.stack([lo[ids],hi[ids],hi[nxt],lo[nxt]],1)
        sand=(np.cos(s[ids]*.112+j*.51)+np.sin(s[ids]*.053-j*.45)+np.sin(s[ids]*.012))>.94
        colors=np.where(sand[:,None],rgb('f1d1a0'),rgb('b3c577'))
        c.builder.add('Pasture',pts,colors,pts[:,:,:2]/6.,zone='Dune')
    for i in np.flatnonzero((f>.5)&(width>11))[::4]:
        q=Station(c,s[i],side,'SandFence')
        x=x0[i]+width[i]*.54
        q.base=line[3][i]
        q.box(0,0,.37,.09,.13,1.56,'736859')
        q.rod((0,-4.04,.86),(0,4.04,.86),.041,'796d5b',n=4)


def zandvoort(c):
    site(c)
    for side,a,b,h,w in [(L,447,693,6,25),(R,977,1130,4,15),(L,960,1420,7,30),
        (L,1829,2122,9,34),(R,1810,1940,5,20),(L,2200,2448,7,31),(R,2387,2649,5,18),
        (R,2679,2892,5,22),(L,3695,3896,4,21),(R,3711,3998,5,31)]:
        dune(c,a,b,side,h,w)
    # Dune-side retention pond at the section before Turn 13.
    q=Station(c,3393,L,'DunePond')
    x=73
    if clear(q,x,0,82,117,5):
        q.reserve(x,0,64)
        z=-.68
        def edge(i):
            a=i*2*pi/22
            return x+39*cos(a)*(1+.08*cos(5*a)),55*sin(a),z
        for i in range(22):
            pts=[(x,0,z),edge(i),edge(i+1),(x,0,z)]
            q.panel(pts,'436668','Water',[(p[0]/7,p[1]/7) for p in pts])
    # Low coastal apartment blocks visible beyond the outside of T14.
    for j in range(8):
        q=Station(c,3795,L,'Seafront')
        x=174+27*(j%3)
        y=(j-3.5)*56
        h=15+5*(j%4)
        if not clear(q,x,y,21,41,15):continue
        q.reserve(x,y,25)
        q.box(x,y,(h-10)*.5,20,41,h+10,'c2ad8f')
        for k in range(h//3):
            q.box(x-10.21,y,k*3.02+1,.74,39.7,1.9,'586977','Glass')
            q.box(x-10.82,y,k*3.02+2.17,2.16,41,.27,'e3e2dd')
    pylon(Station(c,232,R,'Scoring'),19,0,22.9)
    club(c,253,R,47,5)
    club(c,47,L,48,8)
    for st,side in [(269,R),(814,L),(1552,R),(2185,R),(2930,R),(3460,R)]:
        screen(c,st,side,dist=6.1,angle=.5)
    for j in range(17):
        q=Station(c,-129+j*18.1,L,'Oranje')
        flag(q,q.wall+1.87,0,0,('df7029',) if j%3 else ('b52931',WHITE,'1d4482'),7.67)
    for j in range(8):
        q=Station(c,4045+j*11,R,'PaddockVillage')
        tents(q,45,0,4.56)


def old_oval(c):
    # Raised concrete parabola crossing the GP road before Ascari. It
    # recedes into the trees on slender ribs. Only the crossing is modelled.
    q=Station(c,3627,L,'Sopraelevata')
    def point(x,k,z=0):
        return x,.18*x+.0018*x*x+6.91*k,8.62+2.25*k+.00004*x*x+z
    for x in np.arange(-110,110,10):
        f=x+10
        for z,mat,col in [(0,'Bridge','767874'),(-.82,'Bridge','8c8c81')]:
            q.panel([point(x,-1,z),point(x,1,z),point(f,1,z),point(f,-1,z)],col,mat)
        for k in [-1,1]:
            q.panel([point(x,k,-.82),point(x,k,.42),point(f,k,.42),point(f,k,-.82)],'aaa896','Bridge')
            for z in (.68,1.04):q.rod(point(x,k,z),point(f,k,z),.085,'888879',n=4)
            q.rod(point(x,k,.2),point(x,k,1.12),.09,'817d70',n=4)
        if abs(x)<=q.wall+2:continue
        q.reserve(x,.18*x+.0018*x*x,9)
        for k in [-.78,.8]:
            u,v,h=point(x,k)
            q.box(u,v,(h-9)*.5,1.1,1.38,h+8.44,'a7a694','Bridge')
            q.rod((u,v,h-3.95),point(x+3,k,-.73),.39,'a19d89','Bridge',4)
            q.rod((u,v,h-3.95),point(x-3,k,-.73),.39,'a19d89','Bridge',4)
        q.rod(point(x,-1,-1.07),point(x,1,-1.07),.49,'8f8c7e','Bridge',4)
    q.box(0,-7.22,6.12,31,.33,1.57,'2e5344','Bridge')
    q.sign('M O N Z A',(0,-7.48,6.19),1.33)


def podium(c):
    q=Station(c,74,R,'Podium')
    x=2.66
    # Cantilevered walkway from the garages. The drum is open towards
    # the crowd and its lower fascia curves around the live surface.
    q.box(13.5,0,7.65,23.2,4.26,.77,'777d7c','Bridge')
    for side in (-1,1):
        q.box(14.41,side*2.1,8.44,22.73,.17,1.18,'65818c','Glass')
        q.box(14.41,side*2.1,9.03,22.73,.15,.13,'b4bec1','Steel')
        q.rod((6.25,side*1.98,7.42),(21.75,side*1.98,6.47),.33,METAL,'Bridge',5)
    for z,h,r,col in [(6.52,.59,3.54,'686f73'),(7.06,.64,4.25,'bbbfc0'),
                       (7.49,.76,4.78,'d4d7d5'),(7.96,.24,4.89,'a72c35')]:
        cylinder(q,x,0,z,r,h,col,'Bridge',28)
    for k in range(22):
        a,b=[pi*(.27+.066*j) for j in [k,k+1]]
        def arc(t,z):
            return x+4.68*cos(t),4.68*sin(t),z
        q.panel([arc(a,8.08),arc(b,8.08),arc(b,8.92),arc(a,8.92)],'5c7681','Glass')
        q.rod(arc(a,8.99),arc(b,8.99),.066,WHITE,n=4)
    q.box(x+.8,1.71,9.82,6.14,.42,3.45,'29343c')
    q.box(x+.8,1.43,11.21,6.07,.19,.56,'9b2430')
    q.sign('M O N Z A',(x+.8,1.42,9.96),1.05)


def monza(c):
    site(c)
    old_oval(c)
    podium(c)
    control(Station(c,-24,R,'MonzaControl'),30,0,14,26,5,'a5aaa9')
    pylon(Station(c,486,R,'Scoring'),25.2,0,27.41)
    # Green, white and red panels trace the perimeter of the Parabolica.
    s=c.s
    use=(s>5110)&(s<5487)
    edge=c.away[L]['end']-.77
    for j,col in enumerate(('258362',WHITE,'c72836')):
        c.stripe(edge,edge,j*.325,.325*(j+1),'Enamel',col,mask=use,step=2)
    for station,side,dist in [(909,R,8),(1007,L,11),(2173,R,8),(2512,L,13),
                              (3923,L,12),(4204,R,13),(5152,R,10),(5428,R,11)]:
        screen(c,station,side,dist,angle=.42)
    for j in range(13):
        q=Station(c,-177+j*17,L,'Tricolore')
        flag(q,q.wall+1.07,0,0,('238454',WHITE,'c72d39'),8.49,2.58,vertical=True)
    club(c,55,R,76,12)
    club(c,211,R,68,11)
    club(c,4843,R,84,9)
    house(c,1655,L,73,.31,14.,28.,1.,'ccad84')
    house(c,3987,R,79,-.37,12.,20.,0.,'be996e')


def race_tower(c):
    # The open loggias, deep ruby arch piers and four corner turrets
    # distinguish the Imola clock tower from rectangular paddock towers.
    q=Station(c,235,R,'TorreImola')
    x=20.9
    q.reserve(x,0,19)
    b=q.box
    b(x+1,0,.23,10.19,25.7,6.88,'524f4d','Tower')
    b(x+3.18,0,11.22,4.54,25.1,25.42,'dad9d5')
    for j in range(7):
        z=2.3+j*3.27
        b(x,0,z,12.1,26,.77,'d8d9d3','Tower')
        b(x-5.97,0,z+.36,.4,25.94,.99,WHITE)
        b(x-6.14,0,z+.96,.12,25.89,.13,'b62b36')
        if j<3:
            b(x-.27,0,z+1.85,10.72,25.6,2.45,'364b55','Glass')
            b(x-6.02,0,z+2.59,.74,26.1,.28,'505951','Steel')
        for k in range(8):
            b(x-5.75,(k-3.5)*3.59,z+1.78,.17,.14,3.38,'dfdfdb')
    b(x+1,0,23.17,8.55,19.47,2.87,'526675','Glass')
    b(x+.49,0,24.81,11.3,20,.46,'ad2630','Roof')
    scarlet='ae2632'
    for a in (-1,1):
        for v in (-1,1):
            u=x+1.68+3.24*a
            y=9.27*v
            b(u,y,22,3.86,3.81,6.35,'deded9')
            for j in (-1,1):
                for k in (-1,1):
                    b(u+1.95*j,y+1.94*k,25.49,.43,.42,10.24,scarlet)
                    b(u+1.95*j,y+1.94*k,30.62,.52,.51,.27,'3e4346')
            b(u,y,29.29,4.42,4.4,.49,scarlet)
            if a<0:
                q.box(u-1.92,y,27.3,.08,3.34,3.59,'e4b835')
                q.rod((u-2.13,y,27.32),(u-2.13,y-.44,28.51),.096,INK)
                q.rod((u-2.13,y,27.32),(u-2.13,y+.79,27.06),.098,INK)
            for k in range(9):
                lo,hi=k*pi/9,(k+1)*pi/9
                def arc(t):
                    return u-2.04,y+1.76*cos(t),27.05+1.99*sin(t)
                q.panel([arc(lo),arc(hi),(u-2.04,y+1.76*cos(hi),29.31),
                         (u-2.04,y+1.76*cos(lo),29.31)],scarlet)
    nameplate(q,'I M O L A',x-6.27,0,12.52,1.04,'206843')


def imola(c):
    site(c)
    race_tower(c)
    # The Santerno runs behind the paddock, well below the embankment.
    q=Station(c,512,R,'Santerno')
    def bank(y,d):
        return 121+14*sin(y*.011)+d*(13+4*sin(y*.023)),-y,-4.3
    for y in range(-300,450,18):
        pts=[bank(y,-1),bank(y+18,-1),bank(y+18,1),bank(y,1)]
        q.panel(pts,'538380','Water',[(x/7,u/7) for x,u,_ in pts])
        q.reserve(121+14*sin(y*.011),-y,18)
    house(c,1945,L,69,.67,13.6,19,2,'bd7d55')
    house(c,1930,L,89,.67,10.6,14,2,'c08c60')
    house(c,2892,L,71,-.52,13,19,1.4,'c9956e')
    house(c,3455,R,61,.28,12,16,.6,'d5ae77')
    house(c,3912,R,104,.38,14,20,4,'e1c799')
    house(c,4297,R,87,.28,11,23,3,'c69773')
    for s,side in [(810,L),(942,R),(1512,L),(1928,L),(2533,R),(2990,R),(3648,L),(4428,L)]:
        screen(c,s,side,dist=16.8 if s==1928 else 7.5,angle=.63)
    for j in range(9):
        q=Station(c,-314+j*21,L,'Tricolore')
        flag(q,q.wall+1.2,0,0,('238454',WHITE,'c72d39'),7.9,2.39,vertical=True)
    # The open access road continues to the edge of the paddock.
    club(c,91,R,59,8)
    club(c,4740,R,49,5)
    pylon(Station(c,216,R,'Scoring'),13,0,15.4)
