"""Miami Gardens. Roof tensile stays, marina and grade-separated Turnpike."""
from math import sin, cos, pi
import numpy as np
from mesh import up
from structures import Station, WHITE, INK, METAL, ROCK
from landmarks import cylinder, pylon, tents
from americas26_arch import place, lake, palms, walkway


def _stadium(c):
    # Rectangular roof opening fixed above an oval seating bowl. The four
    # corner pylons and the cables stay visible over the garage terraces.
    q = place(c,-36,-192,'MiamiStadium',-31,z=-.5)
    q.reserve(0,0,176)
    b, r, p = q.box, q.rod, q.panel
    b(0,0,-1.4,141,88,4,'448358')
    def rim(i,a,b,h):
        t = (i-.5)*2*pi/48
        return a*cos(t), b*sin(t), h
    for j in range(48):
        for k in range(3):
            z = 3+k*12.9
            a, d = 72+k*18, 47+k*17
            p([rim(j,a,d,z),rim(j+1,a,d,z),rim(j+1,a+20,d+19,z+11),rim(j,a+20,d+19,z+11)],
              '306d77','Seats',[(0,0),(1,0),(1,1.45),(0,1.45)])
            p([rim(j,a+20,d+19,z+11),rim(j+1,a+20,d+19,z+11),
               rim(j+1,a+20,d+19,z+12.9),rim(j,a+20,d+19,z+12.9)],
              '00a59e' if k == 2 else 'e0ddd1')
            a, d = 116+k*7, 89+k*6
            p([rim(j,a,d,z-6),rim(j+1,a,d,z-6),rim(j+1,a,d,z+6),rim(j,a,d,z+6)],
              ('597b86','67737a','465d68')[k],'Glass')
            p([rim(j,a+1,d+1,z+6),rim(j+1,a+1,d+1,z+6),
               rim(j+1,a+1,d+1,z+8),rim(j,a+1,d+1,z+8)],WHITE)
        r(rim(j,116,89,-4),rim(j,132,103,41),.68,'c9c8c4')
    for sx in (-1,1):
        for sy in (-1,1):
            x, y = 121*sx, 99*sy
            b(x,y,27,16,16,61,'d9dcdb','Tower')
            b(x,y,79,9,9,52,'e1e2df','Tower')
            b(x,y,105,10,10,3,'b5babb','Tower')
            for k in (-1,1):
                r((x+5*k,y-4,-4),(x+3*k,y,104),1.27,WHITE)
            for v in np.linspace(.18,.83,4):
                r((x,y,97+6*v),(x*v,sy*111,51),.23,WHITE)
                r((x,y,97+6*v),(sx*136,y*v,51),.23,WHITE)
            b(82*sx,64*sy,36,28,4,14,INK,'Tower')
            b(x,y+8.3*sy,42,12,.79,22,'117d85','Tower')
            b(x,y+8.8*sy,43,3,.82,18,'de6842','Tower')
    # Soft corrugations travel out to a free edge beam. All four corners
    # share the same height at the diagonal seams.
    for a, d0 in ((137.,111.),(111.,137.)):
        for sign in (-1,1):
            def knot(t,v):
                x = t*(a-(65 if a>120 else 67)*v)
                y = sign*(d0-(67 if d0<120 else 65)*v)
                z = 51+.95*v+.55*sin(t*12*pi)
                return (x,y,z) if a>120 else (y,x,z)
            for j in range(24):
                m, n = j/12-1, (j+1)/12-1
                edge = [knot(m,0),knot(n,0),knot(n,1),knot(m,1)]
                p(edge, 'f4f2e8' if j%2 else 'e1e2de','Roof')
                below = [np.array(v)-up*3.3 for v in edge]
                p([edge[0],edge[1],below[1],below[0]],'d2d5d4','Roof')
                r(below[0],below[3],.41,WHITE)
                if j%3 == 0:
                    r(below[0],np.array(knot(m,.3))-up*17,.52,METAL)
    q.sign('M I A M I', (0,-112,49.8), 3.3, True,'14647b')


def _yacht(c, x, y, a, length):
    q = place(c,x,y,'Yachts',a,z=.22)
    k = length/22
    # Paired chines, a sharp bow, shaded flybridge and low radar arch.
    def pt(x,y,z):
        return (x*k,y*k,z*k)
    shape = [(-10,2.4),(-7,2.9),(3,3.05),(8,1.78),(12,0)]
    for side in (-1,1):
        for (u,w),(v,h) in zip(shape,shape[1:]):
            p = [pt(u,w*side,1.57),pt(v,h*side,1.57),pt(v,h*.81*side,-.39),pt(u,w*.81*side,-.39)]
            q.panel(p,'efefed','Tower')
            q.panel([p[0],p[1],pt(v,0,1.57),pt(u,0,1.57)],'ede7d0','Roof')
            q.rod(pt(u,w*side,2),pt(v,h*side,2),.051,WHITE)
    q.box(-2*k,0,2.17*k,13*k,5.34*k,1.61*k,'ecede6')
    for j in range(2):
        z = 3.38+j*1.78
        q.box(-1.66*k,0,z*k,(12-j*4)*k,(5-j)*k,1.37*k,'40535e','Glass')
        q.box(-2.1*k,0,(z+.76)*k,(14-j*4)*k,(5.69-j)*k,.35*k,WHITE,'Roof')
    q.rod(pt(-1,0,5.87),pt(-2,0,8),.15,WHITE)
    q.rod(pt(-2,-1.24,7.69),pt(-2,1.24,7.69),.22,WHITE)
    q.rod(pt(3,0,6),pt(2.7,0,9.7),.037,METAL)


def _marina(c):
    # Stage water sits slightly above the ground surrounded by a low quay.
    q = place(c,-495,-347,'Marina',z=.06)
    rows = [(-52,-30,27),(-41,-52,64),(-13,-65,74),(12,-51,59),(38,-34,18),(46,-16,0)]
    lake(q,rows,'328f9d')
    for a,b in zip(rows, rows[1:]):
        for side in (1,2):
            q.rod((a[side],a[0],.32),(b[side],b[0],.32),.53,'e5ddcb')
    q.box(0,-2,.4,112,3.1,.9,'ac8864')
    for j,x in enumerate((-539,-528,-510,-499,-487,-475,-463,-451)):
        _yacht(c,x,-367,78+(j%2)*5,23+(j%3)*2)
    for j,x in enumerate((-530,-511,-498,-484)):
        _yacht(c,x,-330,98,21+j%2*3)
    q = place(c,-440,-368,'MarinaBeacon',z=.2)
    for i in range(5):
        cylinder(q,0,0,1.91*i,2.75-.18*i,1.96,'d15043' if i%2 else WHITE)
    cylinder(q,0,0,8.87,3.6,.55,WHITE)
    cylinder(q,0,0,10.4,2.66,2.64,'375263','Glass')
    cylinder(q,0,0,11.8,3.45,.39,WHITE)


def _turnpike(c):
    from americas26 import TURNPIKE
    # Parallel expressway decks above the rising curb sequence. Keep the
    # entire span above the highest point, even on the cambered approach.
    for j,(s,w) in enumerate(TURNPIKE):
        _,y,z = c.path[c.pt(s)]
        q = place(c,880,y,'Turnpike',-2.,z=0.)
        b = q.box
        h = 7.65 + .32*j
        b(0,0,h,631,w,.83,'989a99','Bridge')
        b(0,0,h+.44,631,w-1,.12,'595f66','Bridge')
        for dy in (-1,1):
            b(0,dy*w*.5,h+.68,631,.47,1.49,'c2beb6','Bridge')
            b(0,dy*(w*.5-.43),h+1.34,631,.2,.21,METAL,'Steel')
        for dy in np.linspace(-w*.43,w*.43,6):
            b(0,dy,h-.73,630,1.1,.85,'777c7b','Bridge')
        for x in range(-288,300,48):
            if not x or not q.clear(x,0,7.2,w-1.8,4):
                continue
            b(x,0,1.75,2.2,5.5,8.65,'acaeaa','Bridge')
            b(x,0,h-1.95,3.4,w-1.75,1.9,'b5b5ab','Bridge')
            q.reserve(x,0,9.)
        for x in range(-271,315,61):
            q.rod((x,w*.5,h+1),(x,w*.5,h+8),.098,ROCK)
            q.rod((x,w*.5,h+8),(x,w*.5-3,h+8.5),.103,ROCK)
            b(x,w*.5-3,h+8.3,.49,1.12,.34,WHITE,'Lamp')


def miami(c):
    _stadium(c)
    _turnpike(c)
    _marina(c)
    _campus(c)
    # The pool club occupies the pocket between T11 and T13.
    q = place(c,809,-208,'BeachClub',-9,z=-.15)
    lake(q,[(-20,-22,20),(-16,-30,25),(13,-30,30),(18,-21,25)],'46b4c4')
    for i in (-1,1):
        for j in range(-3,4):
            x,y = j*9,i*26
            q.rod((x,y,-2),(x,y,3),.07,WHITE)
            for k in range(8):
                def tip(v):
                    return x+3.45*cos(pi*v/4),y+3.45*sin(pi*v/4),2.41
                q.panel([tip(k),tip(k+1),(x,y,3.44),(x,y,3.44)], WHITE if k%2 else 'ea7053','Roof')
    for s in (864, 1200, 2010, 2470, 2810, 4440, 4660):
        q = Station(c,s,-1,'Pavilions')
        for j in range(-3,4):
            tents(q,q.wall+28,15*j,7.25)
    palms(c,[(536,790,-1,18,8),(610,1136,1,22,10),(932,1380,-1,23,7),
             (1470,1690,-1,17,5),(1798,2831,-1,32,7),(1870,2310,1,41,13),
             (2690,3060,1,29,9),(3090,3430,-1,16,8),(3710,4450,-1,42,9),
             (3910,4450,1,31,7),(4690,5100,-1,29,11),(5230,5381,1,18,7)])
    pylon(Station(c,258,-1,'Scoring'),23,0,23.9)


def _campus(c):
    from americas26 import CAMPUS
    # The marina walkway follows the bearing between two road stations.
    for a,b in CAMPUS:
        span=212
        p,t = c.path[c.pt(a)],c.path[c.pt(b)]
        delta = t-p
        centre = .5*(t+p)
        q = place(c,*centre[:2],'Walkways',np.degrees(np.arctan2(delta[1],delta[0])),z=centre[2])
        walkway(q,span,'bfced4')
        if q.clear(0,0,3.6,4.3):
            q.box(0,0,1.78,2.9,3.45,8.4,'a9a79d','Tower')
            q.box(0,0,5.23,5.3,4.2,1.08,'c4ccc9','Bridge')
            q.reserve(0,0,3.)
    # The track-facing decks of the promoter's temporary hospitality stock.
    for s,side,gap,bays,levels in [(595,-1,14,4,2),(1169,-1,19,6,3),(1857,1,14,4,2),
                                  (2106,1,19,5,2),(2469,1,12,4,2),(2865,-1,26,4,2),
                                  (3093,1,13,5,2),(4973,1,18,4,2)]:
        q = Station(c,s,side,'Hospitality')
        x = q.wall+gap
        for k in range(bays):
            y = 9.44*(k-(bays-1)*.5)
            if not q.clear(x,y,16.6,9.47,3.5):
                continue
            q.reserve(x,y,10.)
            q.box(x,y,-.8,13,9.44,3.1,'708789','Tower')
            for j in range(levels):
                z = 1.12+j*3.66
                q.box(x+1.,y,z+1.5,10,9.44,3.5,'456680','Glass')
                q.box(x,y,z,15,9.44,.37,WHITE,'Roof')
                q.box(x-7.31,y,z+.7,.31,9.44,1.21,'177389' if j else 'db6d50','Tower')
                q.box(x-7.31,y,z+1.26,.4,9.45,.15,WHITE)
                for d in (-3.,0,3.):
                    q.rod((x-7.26,y+d,z),(x-7.26,y+d,z+3.64),.071,WHITE)
            q.box(x,y,z+3.57,16.3,9.44,.45,WHITE,'Roof')
            q.box(x-8.1,y,z+3.46,.22,9.44,.47,'40aaa9','Tower')
            if k%2 == 0:
                q.rod((x,y,z+3.6),(x,y,z+7),.061,METAL)
                q.panel([(x,y,z+5.14),(x,y+2.6,z+5.07),(x,y+2.6,z+6.85),(x,y,z+7.0)],
                        'ed7a5d' if k%4 else '42b5ce')
