"""Strip skyline, illuminated spectator districts and circuit furniture."""
from math import sin, cos, pi, sqrt
import numpy as np
from mesh import rgb, up
from structures import Station, WHITE, METAL
from landmarks import cylinder, pylon
from americas26_arch import place as local_place, lake, tower, floodlights, palms


def place(c, x, y, *args, **kwargs):
    # The skyline survey used the earlier local origin. Retain its projected
    # positions when the timing datum moves back 20.72 m along the road.
    return local_place(c, x+13.416, y+15.789, *args, **kwargs)


def _sphere(c):
    # A real segmented spherical envelope. Its ~157 m diameter reaches a
    # 112 m crown above grade. Individual vertex colours form an original
    # ribbon of cobalt, coral and turquoise light across the exosphere.
    q = place(c,1,1340,'Sphere',z=-5.35)
    q.reserve(0,0,95)
    cylinder(q,0,0,1.,69.,9.,'273044','Tower',48)
    cylinder(q,0,0,6.1,71.5,1.5,'de395b','Neon',48)
    cylinder(q,0,0,7.5,72.,1.,'22273c','Tower',48)
    az, lat = np.meshgrid(np.linspace(0.,2*pi,81), np.linspace(-.345,pi*.5,41))
    points = q.base + 78.5*np.stack((np.cos(az)*np.cos(lat),np.sin(az)*np.cos(lat),np.sin(lat)),-1)+up*33.5
    wave = np.sin(az * 3 + .6*np.cos(az*6)) * np.cos(lat)**2
    v = lat + .18 * wave
    col = rgb('1d306b') + np.expand_dims(.29+.22*np.cos(8*v),2) * rgb('184cc8')
    for level, width, hue in [(.38,.12,'145acb'),(.17,.064,'0ac3df'),(.91,.12,'9f1692'),
                              (.66,.017,'f9a6b0'),(.71,.035,'f93b51'),(-.15,.025,'bc3e93')]:
        f = np.exp(-((v-level)/width)**2)[:,:,None]
        col = col*(1-f)+f*rgb(hue)
    def cells(v):
        return np.stack((v[:-1,:-1],v[:-1,1:],v[1:,1:],v[1:,:-1]),2).reshape(-1,4,3)
    q.b.add('Neon',cells(points),cells(col),zone=q.zone)
    # Service bridge and low podium below the LED wrap.
    q.box(-88,7,11,54,58,22,'555969','Tower')
    q.box(-87,7,22,56,60,1.03,'939dac','Roof')
    q.box(-114,1,16,1.14,34,5.5,'5f2081','Neon')
    q.box(-176,5,15,126,9,5,'404458','Bridge')
    q.box(-176,5,18,126,11,.84,'b9bcb5','Roof')
    for x in (-131,-213):
        q.box(x,5,6,6,8,17,'a0a1a7','Tower')


def _high_roller(c):
    # Two independent tangential chords and 28 spherical cabins. The rim
    # stands above the LINQ promenade, west of Koval Lane.
    q = place(c,-528,973,'HighRoller',63,z=1.)
    q.reserve(0,0,88)
    axis, radius = 85.1, 79.8
    for side in (-1,1):
        for j in (-1,1):
            q.rod((side*29,j*19,-5),(0,j*5,axis),1.35,'b4b5b0',n=8)
        q.rod((side*18,-18,26),(side*18,18,26),.69,WHITE)
    q.rod((0,-7,axis),(0,7,axis),5.4,'abb2ba',n=12)

    def pt(i,y):
        t = i*pi/28
        return radius*cos(t),y,axis+radius*sin(t)
    for i in range(56):
        for side in (-1,1):
            q.rod(pt(i,side*.62),pt(i+1,side*.62),.54,'bb74f2','Neon',6)
            q.rod((0,side*5,axis),pt(i,0),.091,'959ea6')
        if i%2 == 0:
            x,_,z = pt(i,0)
            q.rod((x,-2.21,z),(x,2.21,z),2.7,'3c4159','Glass',10)
            for side in (-1,1):
                q.rod((x,side*2.12,z),(x,side*2.28,z),2.68,'f0a4f4','Neon',10)
                q.box(x,side*2.2,z,3.62,.13,3.62,'3a4f67','Glass')
            q.box(x,0,z-2.55,3.65,4.28,.45,'949ba0','Tower')


def _paris(c):
    # Riveted tower silhouette, with tapering lattice, arch and two decks.
    q = place(c,-871,411,'ParisTower',11,z=6.)
    q.reserve(0,0,61)
    tiers = [(0,32),(14,26),(28,20),(35,17),(47,13),(63,9),
             (78,6),(92,4.9),(104,4.15),(118,3.2),(133,2.6),(142,2.3)]
    for x in (-1,1):
        for y in (-1,1):
            for j,((a,r),(b,t)) in enumerate(zip(tiers,tiers[1:])):
                col = 'd68941' if j%2 else 'e79a4b'
                q.rod((x*r,y*r,a),(x*t,y*t,b),.83 if j<4 else .45,col,'Neon',6)
                if j < 3:
                    # Open arcade below the observation platform. Frame the
                    # four individual feet, leaving the central arch clear.
                    for sx, sy in ((x,0),(0,y)):
                        u, v = x*t-5*sx, y*t-5*sy
                        q.rod((x*r-5*sx,y*r-5*sy,a),(u,v,b),.43,col,'Neon')
                        q.rod((x*r,y*r,a),(u,v,b),.32,col,'Steel')
                        q.rod((x*r-5*sx,y*r-5*sy,a),(x*t,y*t,b),.32,col,'Neon')
                else:
                    q.rod((x*r,y*r,a),(-x*t,y*t,b),.33,'d7914a','Steel')
                    q.rod((x*r,y*r,a),(x*t,-y*t,b),.27,'ebb658','Neon')
                    q.rod((x*t,y*t,b),(x*t,-y*t,b),.35,'eb9b4a','Neon')
        for j in range(12):
            def knot(k, swap):
                u = k/6-1
                z = 13+16*sqrt(max(0,1-u*u))
                p = (u*26,x*(32-.428*z))
                return (*p[::-1],z) if swap else (*p,z)
            for swap in (False,True):
                q.rod(knot(j,swap),knot(j+1,swap),.73,'e39d54','Neon')
    for h,w in ((33,44),(60,25),(139,11)):
        q.box(0,0,h,w,w,3.6,'9a5431','Tower')
        q.box(0,0,h+2,w+1,w+1,.63,'f2c172','Neon')
    cylinder(q,0,0,144.,2.32,7.3,'f39c57','Neon')
    q.rod((0,0,147),(0,0,165),.32,'fde899','Neon')


def _crescent(c,x,y,angle,h,tint,stripe):
    # The Strip has several deep curved glass wings. Horizontal illuminated
    # bands and narrow rim returns replace a forest of individual floor boxes.
    q = place(c,x,y,'Boulevard',angle)
    q.reserve(0,0,110)
    def point(t,z,side):
        return 193*t, side*18 - 28*(1-4*t*t), z
    for i in range(18):
        a, b = i/18-.5, (i+1)/18-.5
        for side in (-1,1):
            p, u = point(a,0,side), point(b,0,side)
            def span(low, high, color, material, off=0):
                q.panel([(p[0],p[1]+off,low),(u[0],u[1]+off,low),
                         (u[0],u[1]+off,high),(p[0],p[1]+off,high)],color,material)
            span(-12,h,tint,'Glass')
            for z in np.arange(5,h-1,8.):
                span(z,z+.54,stripe,'Neon',side*.16)
            span(h-2,h,stripe,'Neon',side*.16)
        q.panel([point(a,h,-1),point(a,h,1),point(b,h,1),point(b,h,-1)],'766c64','Roof')
    for t in (-.5,.5):
        q.panel([point(t,-10,-1),point(t,-10,1),point(t,h,1),point(t,h,-1)],tint,'Tower')
        q.box(t*193,0,h*.5,1.6,39,h,'e7b781','Tower')


def _strip(c):
    _high_roller(c)
    _paris(c)
    _crescent(c,-450,2045,64,179,'764139','ffa057')
    _crescent(c,-578,2354,61,163,'744237','fda45b')
    _crescent(c,-686,1456,63,122,'957251','edc376')
    # Recess the long Bellagio basin beside the grandstand, then grade a
    # soft arc of fountain jets against the warm colonnaded hotel behind it.
    q = place(c,-1148,451,'Bellagio',z=6.9)
    lake(q,[(-175,41,93),(-151,-23,125),(-125,-63,137),(-55,-74,137),
            (45,-73,139),(119,-40,118),(154,-4,102),(171,36,59)],'285364')
    for j in range(71):
        t = j/70-.5
        x, y = 51-38*cos(t*5.4),t*246
        h = 6.+13.*cos(13*t)**4+11.*cos(3*t)**4
        q.rod((x,y,.28),(x+6*sin(t*7),y,h),.35,'b2d3da','Neon',4)
        q.rod((x+3,y,.18),(x+10,y,h*.51),.23,'9fbad8','Neon',4)
    blocks = [
        (-604,1620,112,42,140,8,'c59e69','ffcb79'),(-666,1549,42,109,135,8,'ba9e78','ffc46a'),
        (-642,1295,138,40,101,25,'c0976a','ffcd8a'),(-586,1251,42,120,99,16,'bd9367','ffca8e'),
        (-1041,1722,54,153,111,-23,'9c7771','f3af6c'),(-1190,1492,149,48,98,1,'bb996e','f6ca89'),
        (-776,1103,123,33,118,-16,'bb9373','eac38d'),(-1118,1115,127,36,87,22,'bb9380','f8a765'),
        (-806,908,128,43,106,7,'875463','f45d83'),(-683,835,44,114,117,7,'876071','fe7cab'),
        (-1170,865,146,44,129,-5,'b09b82','f1c27e'),(-1228,785,42,141,119,25,'b2a084','f7d494'),
        (-808,691,92,43,96,-8,'4b536b','929dea'),(-758,536,82,50,104,22,'ccb092','e8b779'),
        (-704,424,61,114,126,32,'c69975','e8ad6d'),(-771,317,83,46,105,-38,'a77b5c','fbb187'),
        (-1337,481,45,143,152,0,'c6ad8b','f0db9d'),(-1304,573,153,44,150,-17,'c6ad8b','eeca8d'),
        (-1304,364,153,44,148,23,'c6ad8b','eeca8d'),(-824,146,102,38,106,0,'434a55','4b98f4'),
        (-1107,95,126,47,183,1,'33455a','576eff'),(-1156,187,161,46,180,4,'36485a','969cfe'),
        (-848,-233,147,40,129,2,'474d5c','6bd0eb'),(-740,-338,115,48,112,0,'9a785c','fbc66c'),
        (-290,608,43,78,75,0,'656371','f39363'),(-256,954,101,47,45,0,'615952','ea8258'),
        (-326,1074,85,58,43,0,'464c57','6689ee'),(-221,1367,66,198,29,0,'636775','8f96ed'),
        (322,882,63,62,64,0,'74665b','e9c488'),(301,512,102,46,81,0,'645867','e691ae')]
    for x,y,w,d,h,a,wall,accent in blocks:
        tower(place(c,x,y,'Boulevard',a),w,d,h,wall,'354153',accent,ribs=6,band=5.7)
    for side in (-1,1):
        # Backlit stacked marquees sit behind the line of lamp poles.
        for s in range(3491+(71 if side>0 else 0),5081,164):
            q = Station(c,s,side,'Marquees')
            x = q.wall+12.
            if 4521 < s < 4836 and side == -1:
                continue
            q.reserve(x,0,8.)
            q.box(x,0,10,4.9,3.9,26,'313240','Tower')
            for j in range(4):
                z = 10+j*3.8
                tint = ('38c4c1','af5be2','e8ba73','e85880')[(s+j)%4]
                q.box(x,0,z,8.5-j*.47,5,3.27,'262536','Tower')
                q.box(x,0,z+1.56,8.67-j*.47,5.22,.22,tint,'Neon')
                for k in range(5):
                    q.box(x-1.21+.66*k,-2.52,z,.36,.11,1.06+.61*sin(j+k),tint,'Neon')



def _suits(c):
    # Small card-suit inlays on the flat red/white kerbs, generated in
    # the surface coordinates of each actual panel. Keep them off the ribs.
    diamond = [(0,.30),(.22,0),(0,-.30),(-.22,0)]
    heart = [(0,.17),(.115,.25),(.207,.23),(.25,.11),(.218,-.01),
             (0,-.26),(-.218,-.01),(-.25,.11),(-.207,.23),(-.115,.25)]
    spade = [(x,-y) for x,y in heart]
    clover = [(.145*cos(k*pi/9)*(1+.46*cos(3*(k*pi/9-pi/2))),
               .145*sin(k*pi/9)*(1+.46*cos(3*(k*pi/9-pi/2)))) for k in range(18)]
    stem = [(-.034,-.08),(.034,-.08),(.088,-.27),(-.088,-.27)]
    symbols = [[diamond],[heart],[spade,stem],[clover,stem]]
    for side in (-1,1):
        buf, colors = [], []
        bands = c.away[side]['bands']
        width = bands['kerb']
        inside = c.coord(side*c.edges[side])
        mid = c.coord(side*(c.edges[side]+.79*width),bands['crest'])
        for i in range(0,c.n-1,2):
            if min(width[i:i+2]) < .92 or bands['profile'][i]!='low':
                continue
            def point(p):
                t, v = .5+p[1]/2, .51+p[0]/(.79*width[i])
                front = (1-t)*inside[i]+t*inside[i+1]
                back = (1-t)*mid[i]+t*mid[i+1]
                return front+(back-front)*v+up*.01
            tint = rgb('bb2030' if bands['paint'][i,1]>.6 else 'f9f7eb')
            for poly in symbols[(i//2)%4]:
                centre = point((0, -.17 if poly is stem else 0))
                for j, p in enumerate(poly):
                    buf.append([centre,point(p),point(poly[(j+1)%len(poly)]),centre])
                    colors.append(tint)
        if buf:
            c.builder.add('Enamel',buf,colors,zone='CardInlay')


def vegas(c):
    _sphere(c)
    _strip(c)
    _boulevard(c)
    _fashion_show(c)
    _city_center(c)
    _suits(c)
    palms(c,[(766,1511,-1,30,8),(1731,2016,1,19,10),(2301,2571,-1,25,9),
              (2681,3171,1,25,11),(2711,3171,-1,24,9),(3341,4941,1,22,8),
              (3481,4421,-1,24,9),(3511,3831,-1,19,28),(4911,5121,-1,24,10),
              (5471,5961,1,29,8)])
    # Put the five standards nearest the skywalks and overhead signs
    # just downstream so neither their poles nor the lamp heads cross a deck.
    for side, spacing, shift in [(1,32,{3200,5472,5632}),(-1,37,{4403,6068})]:
        lights=[s+5 if s in shift else s for s in range(0,6201,spacing)]
        floodlights(c, [(s,s+1,side) for s in lights], spacing=spacing)
    q = Station(c,5631,1,'Harmon')
    q.box(0,0,8.9,27,2.76,2.44,'212130','Bridge')
    for k in (-1,1):
        q.box(k*13.5,0,3.,.84,2.4,11.,'485268','Steel')
        q.box(k*13.5,0,9.1,.91,2.8,2.51,'ff4354','Neon')
    q.sign('L A S   V E G A S',(0,-1.43,8.9),1.8,True,'f26072')
    pylon(Station(c,196,-1,'Scoring'),14.1,0,23)


def _boulevard(c):
    # Human-scale frontage, distinct from the hotel wings. The boulevard
    # has podiums up to the pavement, galleries on Koval and utility blocks
    # on Harmon. Keep openings around the viewing decks and cross streets.
    rows = [
        # station, side, length, setback from wall, height, facade
        (871,-1,116,35,11,0), (1036,1,135,27,14,1), (1181,-1,126,32,13,0),
        (1393,-1,139,33,17,1), (1669,-1,138,67,14,0), (2186,-1,129,72,9,0),
        (2456,-1,138,41,10,0), (2751,1,89,22,18,1), (2875,1,96,22,16,1),
        (2922,-1,119,45,17,3), (3052,-1,126,51,16,1), (3179,-1,85,28,13,3),
        (3035,1,115,32,18,3), (3158,1,88,29,19,3),
        (3354,1,90,38,27,3), (3539,1,118,30,21,3), (3513,-1,93,52,17,1),
        (3652,-1,107,40,14,3), (3821,1,94,29,18,3), (3842,-1,130,26,17,2),
        (3970,1,95,39,21,3), (4116,1,106,25,15,2), (4148,-1,120,39,13,3),
        (4232,1,89,39,21,2), (4311,-1,97,35,18,3), (4470,1,75,27,14,1),
        (4823,1,89,26,19,3), (4975,1,86,34,26,2), (5039,-1,142,32,30,2),
        (5404,1,94,29,21,2), (5522,-1,101,40,11,0),
        (5613,1,102,27,9,1), (5745,-1,94,64,14,0), (5904,1,123,31,11,1)]
    for offset, side, length, gap, h, style in rows:
        q = Station(c,offset,side,'Boulevard')
        x = q.wall+gap
        if not q.clear(x+9,0,30,length+2,3):
            continue
        wall = ('968779','645462','655565','c7a988')[style]
        hue = ('d58d68','f24766','5fb4ef','ffce82')[style]
        for y in np.arange(-length/2+14,length/2,28):
            q.reserve(x+11,y,21.)
        q.box(x+12,0,h/2-4,24,length,h+8,wall,'Tower')
        q.box(x+10,0,h,30,length+1.52,.9,wall,'Roof')
        q.box(x+12,0,h+1.6,16,length*.68,3,'777577','Tower')
        n = round(length/8)
        for i in range(n):
            y0 = length*(i/n-.5)
            y1 = y0+length/n-.82
            for j in range(1, round(h/5)):
                z = j*4.4
                col = '344051' if (j+3*i)%8 else hue
                q.panel([(x-.05,y0,z),(x-.05,y1,z),(x-.05,y1,z+3.49),(x-.05,y0,z+3.49)],
                        col,'Glass' if col == '344051' else 'Neon')
            if style == 3:
                q.rod((x-3,y0,-5),(x-3,y0,h),.78,'e1c39a',n=6)
                q.box(x-3,y0,h-1.1,2.2,2.2,1.61,'ecd2ab','Tower')
            elif style == 2 and i%3 == 1:
                q.box(x-.27,y0,h/2,.65,.71,h,hue,'Neon')
        if style:
            for z in (5.,h-.09):
                q.box(x-2.59,0,z,5.33,length+1,.66,wall,'Tower')
                q.box(x-5.32,0,z,.17,length+1,.36,hue,'Neon')
        if style == 3:
            for side in (-1,1):
                y = (length/2-6)*side
                q.box(x+1,y,h*.6,10,11,h*1.2,wall,'Tower')
                q.box(x+1,y,h*1.2,11,12,1.,hue,'Neon')
    # Venetian bell tower with a pyramidal copper spire and an illuminated
    # belfry facing the southern run toward the public promenade.
    q = Station(c,3713,1,'Boulevard')
    x = q.wall+38
    q.reserve(x,0,11)
    q.box(x,0,17,11,11,46,'aa5d45','Tower')
    q.box(x,0,41,13,13,3.3,'dac8aa','Tower')
    q.box(x,0,46,9,9,10,'ffda9b','Neon')
    q.box(x,0,51,14,14,1.92,'f1d7ac','Tower')
    for j in range(4):
        def corner(i):
            return (x+6.3*(-1 if i%4 in (0,1) else 1),6.3*(-1 if i%4 in (0,3) else 1),52)
        a,b = np.array(corner(j)),np.array(corner(j+1))
        for t in np.arange(4)/4:
            u,v,z = a*(1-t)+b*t
            q.rod((u,v,42),(u,v,51),.65,'e3c499')
        q.panel([a,b,(x,0,72),(x,0,72)],'527972','Roof')
    q.rod((x,0,72),(x,0,75),.28,'ffce73','Neon')
    # Colosseum at the base of the Caesars towers.
    q = place(c,-1069,1198,'Boulevard',z=6.2)
    q.reserve(0,0,51)
    cylinder(q,0,0,10.7,45,34,'a98267','Tower',40)
    for z in (7.,16.,25.):
        cylinder(q,0,0,z+3.2,46,.6,'ffc685','Neon',40)
        for i in range(40):
            def arc(t,h):
                return 45.2*cos(t*pi/20),45.2*sin(t*pi/20),z+h
            q.panel([arc(i+.18,-4.),arc(i+.82,-4.),arc(i+.82,1.),arc(i+.18,1.)],'6c4e4b','Tower')
            q.rod(arc(i,-5.65),arc(i,3.2),.68,'edc190',n=6)
    cylinder(q,0,0,28.84,47,1.2,'e4bd8e','Roof',40)


def _fashion_show(c):
    # The oval of the Fashion Show entrance comes into view at the
    # end of Sands. Principal dimensions and inclination follow ASI's
    # 'Making of the Cloud Structure', converted from feet to metres.
    q = place(c,-687,1962,'Boulevard',64)
    q.reserve(0,0,77)
    q.box(0,99,8,209,112,33,'927a6d','Tower')
    q.box(0,84,24,212,88,2,'c9c3b5','Roof')
    for y, w, h in ((40,158,19), (34,106,12)):
        q.box(0,y,6,w,12,2*h,'536779','Glass')
        q.box(0,y,h+6,w+1,13,.69,'e2cd9d','Neon')
        for j in range(-6,7):
            q.box(w*j/12.7,y-6,6,1,1,2*h,'ae9880','Tower')
    # A lens-shaped envelope with a tilted underside and open support bay.
    def point(t,r,side):
        x,y = 72.85*cos(t)*r, 24.38*sin(t)*r
        return x,y,32-.07*x+.2126*y+3.05*side*sqrt(1-r*r)
    for j in range(36):
        a,b = pi*j/18,pi*(j+1)/18
        for side in (-1,1):
            for u,v in ((0.,.6),(.6,.9),(.9,1.)):
                q.panel([point(a,u,side),point(b,u,side),point(b,v,side),point(a,v,side)],
                        'c6c9cb' if side>0 else 'a69cc5','Roof')
        q.rod(point(a,1,0),point(b,1,0),.24,'c4b5fc','Neon',5)
    for k in (-1,1):
        x = 38*k
        q.rod((x,4.8,-6),(x,4.8,41-.07*x),1.44,'afb1b7',n=8)
        for j in range(7):
            t = pi*(j/8+(.125 if k>0 else 1.125))-.5*pi
            q.rod((x,4.8,41-.07*x),point(t,.96,1),.076,'cfd1d4',n=4)
    # A low round tower anchors the outside of T12 at the far kerb.
    q = place(c,-761,1794,'Boulevard')
    cylinder(q,0,0,5,22,22,'605370','Tower',20)
    for z in (6.,14.):
        cylinder(q,0,0,z,22.12,.54,'a180eb','Neon',20)
    cylinder(q,0,0,16,22.38,1.46,'ae9696','Roof',20)


def _city_center(c):
    # Silver, folded retail buildings frame the T14 escape. The adjoining
    # offset towers keep the skyline behind them visible at driver height.
    for x,y,w,d,h,a in ((-1214,-129,68,127,160,17),(-1252,-230,148,48,162,-12),
                        (-1076,-324,49,98,145,6),(-1171,-349,43,73,151,32)):
        tower(place(c,x,y,'Boulevard',a),w,d,h,'5e6270','273e53','82cde7',4)
    q = place(c,-1053,-148,'Boulevard')
    q.reserve(0,0,86)
    q.box(1,0,2,122,85,23,'5d6671','Tower')
    q.box(0,0,14.9,120,82,5,'708da0','Glass')
    for j in range(7):
        x = 20*j-60
        y = 41-9*(j%3)
        h = (28,21,31,27,39,29,34)[j]
        u = x+7-((j*7)%11)
        tip = (u+11,y+12,h)
        root = (x-13,y+13,11), (x+15,y+14,12)
        ridge = (x+8,-44,21+j%3*4)
        a = (x-12,-24,14)
        b = (x+12,-30,16)
        for i,(p,r) in enumerate(((root[0],root[1]),(root[1],b),(b,ridge),
                                  (ridge,a),(a,root[0]))):
            q.panel([p,r,tip,tip],('c1c6cb','919ca2','8493a4','c5c7c6','91989f')[i],'Roof')
        q.rod(root[1],tip,.18,'eedbc1','Neon',5)
        q.box(x,y+6,3,17.6,13.6,16,'44566a','Glass')
        q.box(x,y+13,10.6,17.4,.53,.42,'80bef0','Neon')
    for j in range(6):
        x = 24*j-60
        q.rod((x,51,-3),(x+4,45,12),.44,'b4b8bc',n=5)
        q.box(x,46,-4,19,4,11,'a19a8e','Tower')
