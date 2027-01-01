"""Four urban park circuits, with distinct water, architecture and terrain."""
from math import sin, cos, pi, radians, sqrt
import numpy as np
from mesh import rgb, up
from structures import Station, WHITE, ROCK, METAL, INK
from landmarks import cylinder, pylon, tents
from americas26_arch import place, lake, tower, footprint


def _sail(q, x, y, heading, scale):
    # Sails are individually cut triangles, with a separate boom and hull.
    a = radians(heading)
    def pt(u, v, h):
        return x+scale*(cos(a)*u-sin(a)*v), y+scale*(sin(a)*u+cos(a)*v), h*scale
    for side in [-1, 1]:
        q.panel([pt(-3,0,.08),pt(-2,side*.87,.69),pt(2.35,side*.8,.66),pt(3.9,0,.3)], WHITE)
        q.panel([pt(-3,0,.1),pt(-2,side*.87,.69),pt(2.35,side*.8,.66),pt(2,0,0)], '648295')
    q.rod(pt(0,0,0),pt(0,0,9.2),.056,METAL)
    q.panel([pt(0,0,9),pt(-2.9,0,1.5),pt(0,0,1.5),pt(0,0,1.5)],'f6f2db','Roof')
    q.panel([pt(.21,0,8),pt(.21,0,1.12),pt(3.36,0,.89),pt(3.36,0,.89)],'f2f6f8','Roof')


def _office_district(c, zone, blocks):
    palette = [('adb3b0','4c6572'),('aab5c3','385263'),('d2c5b4','4f6163'),
               ('c9ccca','68848f'),('a1abae','456575')]
    for j, (x,y,w,d,h,a) in enumerate(blocks):
        q = place(c,x,y,zone,a)
        wall,glass = palette[(j*3)%len(palette)]
        tower(q,w,d,h,wall,glass,ribs=4 if h>86 else 0,band=5.8)
        if h>104:
            q.rod((0,0,h),(0,0,h+16),.34,WHITE)
            q.box(0,0,h+16,.64,.64,.72,'f8caaa','Lamp')


def _slipstream(c):
    """Three viewing levels along the right of Albert Park T9."""
    from paddock import spectators
    q=Station(c,3380,-1,'Slipstream')
    if not q.clear(40,0,18,52,gap=4):raise ValueError('Slipstream clearance')
    for y in (-16.,0.,16.):
        q.reserve(40,y,12.6)
    q.box(40,0,-.88,16.9,48.,4.2,'c3c6bf','Tower')
    # Deep setback behind the white balconies keeps the track face in shade.
    for i,z in enumerate((1.2,5.55,9.9)):
        q.box(40,0,z,17.45,48.57,.46,WHITE,'Tower')
        q.box(31.43,0,z+.57,.16,48.54,.62,'c6cccb','Tower')
        q.box(31.42,0,z+1.17,.09,48.55,.09,WHITE,'Tower')
        for y in [-24.1,24.1]:
            q.box(40,y,z+.72,17.36,.13,1.07,'d9dad6','Tower')
        if i<2:
            q.box(41.1,0,z+2.17,13.25,46.84,3.93,'334c57','Glass')
            for y in np.linspace(-22.8,22.8,25):
                q.box(34.46,y,z+2.27,.09,.074,3.75,'747d7d','Tower')
        spectators(q,32.06,z+.51,45.9,i+1,.78 if i<2 else .93)
    for y in range(-24,25,6):
        q.box(31.57,y,6.71,.4,.41,11.42,WHITE,'Tower')
        for z in (5.43,9.78,12.37):
            q.box(39.96,y,z,16.69,.37,.27,WHITE,'Tower')
    q.box(31.57,0,12.37,.4,48.4,.26,WHITE,'Tower')
    q.box(43.74,0,11.35,8.3,45.42,2.52,'45545b','Glass')
    q.box(42.11,0,12.79,13.66,47.44,.48,WHITE,'Roof')


def melbourne(c):
    _slipstream(c)
    # The east bank bends with Lakeside Drive and opens up beside T9.
    # Preserve the narrow strip of park between the water and the fence.
    q = place(c,0,0,'AlbertLake',z=-.68)
    lake(q,[(-64,250,326),(-18,110,419),(44,47,444),(132,-39,357),
            (218,-111,263),(325,-155,133),(443,-180,84),(571,-197,71),
            (713,-218,78),(814,-270,97),(928,-253,155),(1013,-227,129),
            (1082,-162,66),(1120,-88,-40)], '367881')
    for x,y,a,s in [(233,69,70,.83),(281,40,81,1.14),(-27,835,105,1.1),
                    (-105,667,64,1.),(3,395,53,.94),(-38,365,23,.73)]:
        _sail(q,x,y,a,s)
    # Boat club pier, two rowing pontoons and orange course buoys.
    for x in (35, 47):
        q.box(x,116,.63,3.6,81.,1.19,'987758')
        for y in range(83,154,9):
            q.rod((x-1.75,y,0),(x-1.75,y,1.96),.13,WHITE)
    for i in range(17):
        cylinder(q, 9-4*i, 215+42*i, .14, .57, .51, 'e67937', 'Tower', 8)
    # Melbourne Sports and Aquatic Centre beyond the braking lane for T3.
    q = place(c,-740,704,'AquaticCentre',36)
    if footprint(q,128,102):
        q.reserve(0,0,98)
        q.box(0,0,4,127,101,15,'536877','Glass')
        for j in range(3):
            x = 42*(j-1)
            for t in np.linspace(-1,.8,10):
                def arc(u,y):
                    return x+21*u, y, 12+7*(1-u*u)
                q.panel([arc(t,-54),arc(t+.2,-54),arc(t+.2,54),arc(t,54)],'dedfd8','Roof')
                q.rod(arc(t,54),arc(t+.2,54),.24,WHITE)
        for x in range(-62,63,9):
            q.rod((x,51,-3),(x,51,12),.21,METAL)
    _office_district(c,'StKildaRoad',[
        (395,1310,57,36,56,-16),(444,1204,45,40,92,-14),(427,1078,50,42,62,-9),
        (504,929,46,40,84,-9),(523,848,61,40,117,-12),(546,757,45,55,66,-11),
        (610,682,48,55,87,-12),(636,574,83,47,44,-12),(689,503,66,72,113,-8),
        (757,373,60,42,72,-19),(868,186,58,33,41,-9),(970,-128,52,36,63,-14),
        (970,-265,45,48,85,-5),(1034,-384,61,54,47,-1)])
    _office_district(c,'MelbourneCBD',[
        (-808,1781,74,69,109,7),(-637,1814,54,58,134,7),(-434,1950,55,61,184,7),
        (-382,1870,41,47,114,7),(-245,1983,49,42,232,7),(-152,2092,63,58,170,7),
        (-111,1965,46,40,142,4),(58,1954,72,61,212,7),(148,2055,52,60,126,9),
        (232,1862,71,44,112,7),(193,1682,51,47,73,7),(-391,1551,93,46,75,7)])
    for s in (284,919,1739,3400,4443,4790):
        q = Station(c,s,1,'ParkTents')
        for dy in (-10,0,10):
            tents(q,q.wall+36,dy,4.65)
    pylon(Station(c,85,-1,'Timing'),20,0,20.6)


def _biosphere(c):
    # A clipped triangular geodesic lattice, open to the sky. The staggered
    # rings reduce the pole density without billboarding the dome.
    q = place(c,-673,1582,'Biosphere',z=3)
    q.reserve(0,0,40)
    cylinder(q,0,0,5,14,19,'9daab1','Tower')
    def point(j,i):
        a = 2*pi*(i+.5*(j%2))/30
        theta = 2.36*(1-j/15)
        return 37.5*sin(theta)*cos(a),37.5*sin(theta)*sin(a),25.7+37.5*cos(theta)
    for j in range(15):
        for i in range(30):
            p = point(j,i)
            q.rod(p,point(j,i+1),.22,'d5d6cc',n=4)
            q.rod(p,point(j+1,i),.22,WHITE,n=4)
            if j<14:
                q.rod(p,point(j+1,i+(1 if j%2 else -1)),.2,'dadfdc',n=4)


def _casino(c):
    # The former France pavilion's flared white louvres and a round annex.
    q = place(c,-259,606,'Casino',16,z=1)
    q.reserve(0,0,77)
    q.box(0,0,10,66,46,29,'425467','Glass')
    for tier in range(8):
        w = 66+3.8*tier
        d = 50+2.7*tier
        z = 12+tier*3.5
        q.box(0,0,z,w,d,3.47,'415467','Glass')
        q.box(0,0,z+1.57,w+3.6,d+3.7,.92,WHITE,'Tower')
        for sign in (-1,1):
            for j in range(-4,5):
                q.rod((j*w*.105,sign*d*.5,z-1.74), (j*w*.108,sign*(d*.5+1.8),z+1.8),.18,WHITE)
    q.box(0,0,40.2,19.1,14.1,3.,'c7c8c0')
    q.rod((0,0,39),(0,0,57),.36,WHITE)
    for j in range(5):
        cylinder(q,-48,28,5.7*j,21+j*1.44,6.5,'375163','Glass',28)
        cylinder(q,-48,28,5.7*j+3,24+j*1.44,1.1,'dedfd6','Tower',28)


def montreal(c):
    # Basin to the east of the Casino straight. Open St Lawrence side of
    # the island on the approach to the hairpin, with the Biosphere beyond.
    q = place(c,0,0,'OlympicBasin',z=-.6)
    lake(q,[(-183,125,248),(0,93,243),(260,34,183),(450,-8,138),
            (740,-72,76),(1100,-148,-6),(1300,-187,-53),(1420,-200,-110)], '3c7281')
    lake(q,[(-256,-1099,-398),(18,-963,-505),(353,-915,-669),(717,-942,-662),
            (942,-858,-614),(1240,-760,-501),(1359,-719,-488)], '376875')
    lake(q,[(-136,-161,-121),(-74,-226,-87),(100,-310,-145),
            (150,-270,-163),(194,-186,-171)],'45868c')
    for y in np.arange(-70,1340,51):
        for k in range(4):
            cylinder(q,113-.214*y+27*k,y,.03,.52,.5,'ecad51','Tower',8)
    _biosphere(c)
    _casino(c)
    # North-east river truss beyond the hairpin. Restrained silhouette,
    # with open triangular bays between the elevated cross-beams.
    q = place(c,-533,2106,'CartierBridge',-29,z=5)
    q.box(0,0,51,1190,21,6,'5e8480','Bridge')
    for j in range(-10,10):
        x = j*57
        if j%4 == 1:
            q.box(x,0,16,13,21,71,'928e83')
        for y in (-9,9):
            def crown(x):
                return x,y,55+45*max(0,1-abs(abs(x)-178)/222)
            q.rod(crown(x),crown(x+57),1.04,'69958c')
            q.rod(crown(x),(x+28,y,53),.94,'577e78')
            q.rod((x+28,y,53),crown(x+57),.94,'577e78')
    pylon(Station(c,45,1,'Timing'),18,0,25)
    _office_district(c,'SaintLawrence',[
        (-1619,751,69,55,129,14),(-1578,901,41,52,91,6),(-1626,1188,76,60,162,8),
        (-1450,1103,56,43,81,8),(-1583,1448,67,49,134,16),(-1758,627,65,57,97,21),
        (-1700,440,63,71,121,10)])



def _bowl(q, a, b, side, hue, depth=32., terraces=2):
    """Straight concrete grandstand sections of a baseball diamond."""
    a, b = np.array(a), np.array(b)
    axis = b-a
    length = np.linalg.norm(axis)
    normal = np.array([-axis[1],axis[0]])*side/length
    bays = max(1,round(length/11))
    def point(t,d,z):
        x,y = a+axis*t+normal*d
        return x,y,z
    for j in range(bays):
        u, v = j/bays, (j+1)/bays
        span = (v-u)*.45
        m = (u+v)/2
        q.reserve(*point(m,depth/2,0)[:2],depth*.61)
        for tier in range(terraces):
            step = depth/terraces
            x, y = tier*step, (tier+1)*step
            h = 1.85+tier*(step*.53+2.54)
            top = h+step*.53
            q.panel([point(u,x,h-4.6),point(v,x,h-4.6),point(v,x,h),point(u,x,h)],
                    '303647' if tier else hue)
            q.panel([point(u,x,h),point(v,x,h),point(v,y,top),point(u,y,top)],
                    hue,'Seats',[(0,0),(.87,0),(.87,1.25),(0,1.25)])
            for r in range(13):
                d = x+step*(r+.32)/13
                z = h+(d-x)*.53
                lo = ((j*7+r*3)%4)/4+.016
                t = ((j*3+r*17)%13)/31
                q.panel([point(m-span,d,z),point(m+span,d,z),point(m+span,d+.12,z+1.38),point(m-span,d+.12,z+1.38)],
                        'd8d3d4','Crowd',[(t,lo),(t+.57,lo),(t+.57,lo+.216),(t,lo+.216)])
            q.panel([point(u,x,h+.14),point(u+.044/bays,x,h+.14),
                     point(u+.044/bays,y,top+.14),point(u,y,top+.14)],'cacbc5')
            if tier:
                tint = ('24725c','efebdf','b23944')[j%3]
                q.panel([point(u,x-.06,h-2.54),point(v,x-.06,h-2.54),
                         point(v,x-.06,h-.59),point(u,x-.06,h-.59)],tint)
            q.rod(point(u,x-.08,h+1),point(v,x-.08,h+1),.067,WHITE)
            q.rod(point(u,x-.08,h+1),point(u,x-.08,h-.13),.067,WHITE)
        q.panel([point(u,depth,-4),point(v,depth,-4),point(v,depth,top),point(u,depth,top)],'a5a6a1')
        q.rod(point(u,depth,-4),point(u,depth,top+2.2),.28,WHITE)
        q.panel([point(u,depth,top),point(v,depth,top),
                 point(v,depth,top+2.15),point(u,depth,top+2.15)],'253142')
        if j%4 == 1:
            q.rod(point(m,depth,top),point(m,depth,top+7.),.15,METAL)
            for k, tint in enumerate(('148756','ecece5','ba3647')):
                p = m+k*.15/bays
                q.panel([point(p,depth,top+4.5),point(p+.15/bays,depth,top+4.5),
                         point(p+.15/bays,depth,top+7.),point(p,depth,top+7.)],tint)
    for t in (0.,1.):
        q.panel([point(t,depth,-3),point(t,0,-3),point(t,0,1.8),point(t,depth,top)],'838890')


def _palacio(c):
    # Copper hyperbolic-paraboloid tiles above an octagonal concrete drum.
    q = place(c,-423,-127,'Palacio',-8)
    q.reserve(0,0,102)
    cylinder(q,0,0,4.8,86,19,'ad8f77','Tower',48)
    n = 14
    def knot(j,i):
        x,y = j*2/n-1,i*2/n-1
        u = x*sqrt(1-y*y*.5)
        v = y*sqrt(1-x*x*.5)
        return 87*u,87*v,14+34*(1-u*u-v*v)
    for i in range(n):
        for j in range(n):
            tile = [knot(j,i),knot(j+1,i),knot(j+1,i+1),knot(j,i+1)]
            high = np.mean(tile,axis=0)+up*1.62
            for k in range(4):
                q.panel([tile[k],tile[(k+1)%4],high,high],('b16d46','b7764a','c6895b','996543')[k],'Roof')
    for k in range(28):
        a = k*pi/14.
        q.rod((96*cos(a),96*sin(a),-3.5),(85*cos(a),85*sin(a),16.2),1.38,'c9af8e')


def mexico(c):
    q = place(c,0,0,'ForoSol',-8,z=.1)
    _bowl(q,(-144,-93),(-66,-86),1,'525d75',32)
    _bowl(q,(-66,-86),(24,-76),1,'455775',32)
    _bowl(q,(-158,-172),(-48,-173),-1,'b34747',39)
    _bowl(q,(-48,-173),(-20,-196),-1,'ae3747',32)
    _bowl(q,(-21,-196),(-17,-244),-1,'a93647',32)
    for x,y,z in [(-138,-67,31),(-90,-54,32),(-76,-209,31),(-32,-202,33)]:
        q.rod((x,y,-3),(x,y,z),.51,WHITE)
        q.box(x,y,z,10,.7,3.8,'445060')
        for j in range(7):
            q.box(x+(j-3)*1.31,y,z,1.,.93,2.85,WHITE,'Lamp')
    # Large stage cut into the south end of the venue. Frame the tricolour
    # display and its two auxiliary panels with a triangulated lighting rig.
    x,y,z = q.pos(-223.9,-122,0)
    screen = place(c,x,y,'ForoSol',82,z=z)
    screen.reserve(0,0,35)
    screen.box(0,5.6,7,64,5,19,'262e3e')
    screen.box(0,4.1,12.2,45,8,14,'257566')
    screen.box(0,1.91,6.,43,4,1.,'1a343f')
    screen.box(0,3.4,20.8,66,11,.57,'35353d','Roof')
    screen.sign('M É X I C O',(0,-.09,12.5),7.,True,'faf4da')
    for k,tint in enumerate(('238c65','efeadd','cb3940')):
        screen.box((k-1)*14.8,.0,7.61,14.79,.36,.85,tint)
        screen.box((k-1)*14.8,.0,17.75,14.79,.36,.75,tint)
    for side in (-1,1):
        for j in range(4):
            x = side*(24.45+1.87*j)
            h = 4.+j*2.
            screen.box(x,.3,12.56,1.73,2.83,h,('bd3741','d7814c','2f8067','edcf81')[j])
        for y in (-1.,7.):
            screen.rod((31*side,y,-5),(31*side,y,20.8),.4,METAL)
            if side == -1:
                continue
            screen.rod((-32,y,19.22),(32,y,19.22),.21,METAL)
            for j in range(12):
                x = -32+64*j/12.
                screen.rod((x,y,19.22),(x+2.66,y,20.77),.11,METAL)
                screen.rod((x+2.66,y,20.77),(x+5.33,y,19.22),.11,METAL)
                screen.box(x+.8,y,18.9,.73,.55,.49,WHITE,'Lamp')
    _palacio(c)
    # Swept triangular roof blades of the second baseball park at T1–3.
    q = place(c,962,-353,'BaseballPark',-16,z=0)
    q.reserve(0,0,122)
    cylinder(q,0,0,2,107,12,'b8b1a8','Tower',32)
    cylinder(q,0,0,8.15,88,.48,'5a8a54','Tower',32)
    for j in range(12):
        a = pi*(.21+.105*j)
        b = a+.315
        def pt(t,r,z):
            return r*cos(t),r*sin(t),z
        tip = pt(a-.14,132,31+7*sin(j*pi/11))
        ridge = pt(a+.12,89,22)
        for s in (a,b):
            q.panel([pt(s,57,14),pt(s,107,11),tip,ridge],WHITE,'Roof')
            q.rod(pt(s,98,3),tip,.37,WHITE)
    _office_district(c,'Iztacalco',[
        (-372,158,96,45,42,-13),(-69,286,52,51,64,-8),(411,137,79,41,45,-8),
        (674,131,44,54,59,-7),(917,158,45,46,68,-7),(1172,17,75,68,36,-7),
        (1350,-390,79,42,51,23),(1389,-725,83,50,47,19)])
    for s in (418,969,1388,1830,2490,3215):
        q = Station(c,s,1,'Hospitality')
        for y in (-12,0,12):
            tents(q,q.wall+42,y,5.55)
    pylon(Station(c,448,-1,'Timing'),18,0,28)


def interlagos(c):
    q = place(c,0,0,'Lago',z=-37.)
    lake(q,[(492,620,661),(512,558,729),(558,492,832),(615,476,874),
            (694,524,881),(727,615,803),(748,667,749)], '34646a')
    # A long TV deck on the bank above the outside of the Senna S.
    q = Station(c,336,-1,'SennaBox')
    x = q.wall+31
    if q.clear(x,0,13,55):
        q.reserve(x,0,34)
        q.box(x,0,6,13,54,19,'b2bbb9')
        for k in range(2):
            z = 15+3.96*k
            q.box(x-1,0,z,14,54,3.85,'446473','Glass')
            q.box(x-2,0,z+2,17,55,.59,'d7dad2','Roof')
        for j in range(-3,4):
            q.rod((x-8,j*8,-5),(x-8,j*8,21),.15,METAL)
    # The low red hospitality block comes into view as the car drops
    # over the lip of T1. Its viewing gallery looks back up the Senna S.
    q = place(c,264,-238,'Camarote',41,z=-12.)
    q.reserve(0,0,36)
    q.box(0,0,-3.4,18,52,12,'a82336','Tower')
    for level in range(2):
        z = 3.34+4.7*level
        q.box(0,0,z+1.5,17.3,52,4.9,'861c32','Tower')
        q.box(-1.4,0,z+1.4,15.3,45,3.2,'3e4455','Glass')
        q.box(-2,0,z+3.47,20.8,54,.62,WHITE,'Roof')
        q.box(-12.1,0,z+.01,.52,53,1.56,'cc1b34','Tower')
        for y in np.arange(-22.4,23,5.6):
            q.rod((-11.8,y,z-.5),(-11.8,y,z+3.3),.122,WHITE)
    q.box(-.71,-18.3,13,18.51,22.,3.3,'d12b3b','Tower')
    q.box(-.1,14.,12.6,13.,18.8,2.3,'576673','Glass')
    q.box(0,14.,14.,15.,20.,.42,WHITE,'Roof')
    for y in (32.,46.,60.):
        tents(q,0.,y,6.6)
    # Hillside apartment blocks around the park. Keep the infield clear
    # so the cross-track view from the top of the Esses survives.
    rng = np.random.default_rng(1973)
    for row in range(2):
        for k in range(19):
            x = -310-row*162+rng.uniform(-42,42)
            y = -604+82*k+rng.uniform(-15,15)
            h = rng.uniform(22,78)
            q = place(c,x,y,'Cidade',rng.uniform(-28,16),z=-10)
            wall = ('d4c6ac','bc947d','bfc5c9','cabbb2')[k%4]
            tower(q,39,26,h,wall,'59626b',band=5.4)
    for j in range(18):
        x = -182+j*71
        y = -628-rng.uniform(0,93)
        q = place(c,x,y,'Cidade',-13,z=-26)
        tower(q,42,28,rng.uniform(34,91),'cfbfa8','586773',band=5.5)
    # The southern approach to the park has staggered blocks of low-rise
    # masonry in front of the towers. Give these deep plinths as the ground
    # drops away behind T1. Narrow window courses fit a single facade batch.
    for j in range(27):
        x = -142 + 32*j
        y = -513+rng.uniform(-41,7)
        h = rng.uniform(9,20)
        q = place(c,x,y,'Cidade',rng.uniform(-16,16),z=-12.)
        tint = ('b06d50','bd9778','cabda7','a8b0b6','d8ce9e')[j%5]
        q.box(0,0,h/2-23,28,18,h+46,tint,'Tower')
        q.box(0,0,h,29,19,.87,'817572','Roof')
        q.box(7,2,h+1.2,9,6,1.81,'a7a69d','Tower')
        for z in np.arange(3,h-1,3.42):
            for k in range(7):
                x = -12.+4*k
                q.panel([(x,9.07,z),(x+2,9.07,z),(x+2,9.07,z+1.7),(x,9.07,z+1.7)],
                        '505765','Glass')
        if j%3:
            cylinder(q,-8,2,h+1.1,1.63,2.2,'466790','Tower',8)
    q = Station(c,1150,-1,'Descida')
    for j in range(-4,5):
        tents(q,q.wall+40,17*j,7.8)
    # Low plateau above Mergulho and the long wing of hospitality stalls.
    for s in (1690,1774,1858):
        q = Station(c,s,1,'Infield')
        q.reserve(q.wall+27,0,37)
        if q.clear(q.wall+27,0,16,66):
            for j in range(5):
                tents(q,q.wall+27,14*(j-2),6.87)
    pylon(Station(c,260,1,'Timing'),19,0,24)
