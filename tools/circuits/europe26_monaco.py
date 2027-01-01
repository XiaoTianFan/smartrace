"""Circuit de Monaco. Actual street levels, enclosed tunnel and port.
Buildings are individually placed studies of the local silhouette. Their
façades are original, generic and free of event and commercial artwork.
"""
from math import sin,cos,pi
import numpy as np
from mesh import rgb,up
from layouts import L,R
from landmarks import cylinder,palm
from structures import Station,WHITE,METAL,ROCK,DARK
from paddock import spectators
from europe26 import TUNNELS,WALKS
from europe26_parts import clear,crossing,flag,nameplate,pivot,pole_lights,screen,tunnel
from europe26_port import harbour,place

BONE='e1d6be'
CREAM='ebdfca'
GLASS='536676'
TILE='b36449'
OAK='65564a'
TINTS=['ddbf9b','d7c6ad','ca9275','deb892','e6d8be','d3d0c3','e4d2bc','c4bdac']


def pit(q,d,i,n):
    """Garages between the racing road and the working lane behind them."""
    x=q.edge+3.28
    w=8.24
    if not clear(q,x+w*.5,0,w+1.9,d):return
    b=q.box
    q.reserve(x+w*.5,0,d)
    b(x+w*.5,0,.8,w,d+.24,6.46,'878788')
    b(x+w*.5,0,4.09,w+1.72,d+.39,.51,'d8d5cf')
    for f in (0,1):
        xx=x+w*f
        s=2*f-1
        for j in [-1,1]:
            y=.24*d*j
            b(xx+s*.07,y,1.77,.16,d*.454,3.36,'384754' if f else '56585e','Glass')
            b(xx+s*.17,y,3.47,.38,d*.465,.33,'9e2533')
            b(xx+s*.29,y,3.74,.72,d*.47,.15,WHITE)
            if i%3==0 and not f:
                for k in range(5):
                    b(xx-.18,y,1.39+.27*k,.11,d*.377,.14,'81909d','Steel')
        b(xx+s*.3,.486*d,2.17,.61,.32,4.52,METAL,'Steel')
        b(xx+s*.84,0,4.18,.18,d+.25,.37,'c02736')
    b(x+w*.5,0,5.95,w-.48,d+.16,3.46,'3d5364','Glass')
    b(x+w*.5,0,7.83,w+1.78,d+.31,.51,'d6d4cc')
    for t in [-.48,-.27,.02,.3,.48]:
        b(x-.32,t*d,6,.31,.17,3.33,'dddcd6')
        b(x+w+.49,t*d,6,.17,.17,3.4,'b2b4b2')
    for xx in [x-.84,x+w+.54]:
        spectators(q,xx,8.09,d,i,.88)
        b(xx,0,8.41,.22,d+.39,.82,'d2d1cf')
        b(xx,0,9.01,.11,d+.25,.087,METAL,'Steel')
        for t in (-.44,.44):
            b(xx,t*d,8.75,.12,.11,1.37,METAL,'Steel')
    if i%3!=0:
        b(x+w*.5,0,11.08,w+.92,d-.69,.2,'e7e4db','Roof')
        b(x-.71,0,10.96,.41,d-.71,.46,'c62b33')
        for xx in (x+.4,x+w-.56):
            for y in (-.43*d,.43*d):
                b(xx,y,9.5,.13,.13,3.47,'dedcd9','Steel')
    else:
        flag(q,x+w-.84,0,8,[q.color,WHITE],5.12,2.36)


def armco(c):
    # The steel is offset a few centimetres from the concrete retaining core.
    for side in [L,R]:
        end=c.away[side]['end']
        s=c.s
        openpit=(side==R)&(c.start>-252)&(c.start<-29)
        mask=~openpit&((s<67)|((s>213)&(s<282))|((s>801)&(s<835))|
                        ((s>1124)&(s<1179))|((s>1418)&(s<1444))|((s>2387)&(s<2448))|
                        ((s>2672)&(s<2727))|(s>3290))
        boards=~(mask|openpit|((s>=1504)&(s<1896)))
        strip=end-side*.041
        c.stripe(strip,strip,.115,.146,'Enamel','dbd8ce',mask=boards)
        c.stripe(strip,strip,.99,1.045,'Enamel','c6c5c1',mask=boards)
        # White direction chevrons on the backing at the chicane and Tabac.
        for i in np.where(boards&(((s>2080)&(s<2114))|((s>2358)&(s<2384))))[0]:
            if side!=R:continue
            left=c.path[i]+c.normal[i]*(end[i]+.11)
            for k in (-1,1):
                a=left+up*.57
                b=a+up*.364*k+c.tangent[i]*.35
                c.builder.quad('Chevrons','Letter','f1eae1',a,b,b+c.tangent[i]*.18,a+c.tangent[i]*.18)
        # At the hairpin apex leave room for the raised inner kerb.
        mask&=(np.abs(end)-c.edges[side])>.47
        face=end-side*.073
        c.stripe(face,face,-.064,1.04,'Guard','e0e2df',mask=mask)
        c.stripe(face,end,1.04,1.076,'Steel','c8ccca',mask=mask)
        # Stone embankment beside Beau Rivage and its shorter companion
        # between the two roads approaching the Nouvelle Chicane.
        if side==L:
            base=(s>266)&(s<693)
            top=4.8+.9*np.sin(.019*s)
        else:
            base=(s>1889)&(s<2141)
            top=6.09+3.86*np.cos(.008*(s-1952))
        wall=end+side*1.26
        c.stripe(wall,wall,-.71,top,'Concrete','b2a58f',mask=base)
        c.stripe(wall,wall+side*1.1,top,top,'Steel','d8d4cc',mask=base)
        for h in [1.8,2.2,3.94]:
            c.stripe(wall-side*.13,wall-side*.13,h,h+.084,'Tower','8c8781',mask=base)


def street_paint(c):
    # Pedestrian crossings remain visible in the Grand Prix configuration.
    # The zero-crossfall region of the course retains the road's own bank.
    mask=np.zeros(c.n,dtype=bool)
    for station in (75,165,492,909,1034,1158,1333,1486,2469,2663):
        mask[c.pt(station)]=True
    for j in range(-5,6):
        center=j*.145
        c.stripe(c.edges[L]*(center-.039),c.edges[L]*(center+.039),
                 .009,.009,'Enamel','bdbab2',mask=mask)
    s=c.s
    inside=(s>=1496)&(s<1894)
    # The central divider continues outside. Left-lane traffic normally runs
    # against the race direction, including the arrow before the last lights.
    c.stripe(.53,.62,.012,.012,'Enamel','dfdbcb',mask=(s>=1496)&(s<2080))
    c.traffic_arrow(1850,2.27,-1,'d7d3c5')
    for side in (L,R):
        offset=(c.edges[side]-.59)*side
        c.stripe(offset,offset+.114,.012,.012,'Enamel','d4cec2',mask=inside)


def block(q,x,w,d,floors,style,base=0,sky=False,over=False):
    """A stepped limestone or stucco block with projecting balconies."""
    if not over and not clear(q,x,0,w+2.9,d+1.41,1.8):return
    h=3.2*floors+3.5
    z=base+h
    q.reserve(x,0,.64*max(w,d))
    face=x-w*.5
    col=TINTS[style%len(TINTS)]
    b=q.box
    b(x,0,base+.5*h-(0 if over else 5),w,d,h+(0 if over else 10),col)
    b(x,0,z,w+.98,d+1,.59,CREAM,'Roof')
    b(x+w*.14,-d*.18,z+.9,w*.47,d*.43,2.28,'c8b8a6')
    b(x+w*.14,-d*.18,z+2.11,w*.48,d*.44,.26,TILE if style%4==0 else 'aaa199','Roof')
    if style%4==0:
        # Terracotta hipped roof and chimneys of the older villas.
        for side in (-1,1):
            tip=x+w*.48*side
            q.panel([(tip,-.48*d,z+.4),(tip,.48*d,z+.4),(x,.28*d,z+3.66),
                     (x,-.28*d,z+3.66)],TILE,'Roof')
            q.panel([(x-w*.48,.48*d*side,z+.4),(x+w*.48,.48*d*side,z+.4),
                     (x,.28*d*side,z+3.66),(x,.28*d*side,z+3.66)],'b6714d','Roof')
            b(x+w*.21,side*.33*d,z+1.6,.86,.86,4.84,CREAM)
    elif not sky:
        b(x+w*.23,d*.21,z+1.1,w*.24,d*.22,2.24,'a7a7a4')
        q.rod((x,0,z),(x,.08,z+5.49),.051,METAL,n=4)
    if not sky:
        b(face-.13,0,base+1.7,.4,d*.958,3.33,'5b605e','Glass')
        b(face-.68,0,base+3.56,2.41,d+.41,.44,'d8cab6')
    for i in range(floors):
        u=base+5.07+3.2*i
        glass=['596d72','4e565e','596267','66594a','516171'][(style+i//4)%5]
        # Thin perimeter strips read as large banks of recessed windows.
        b(x,0,u,w+.15,d+.18,1.94,glass,'Glass')
        if sky:
            if i%3==0:b(x,0,u-.95,w+.75,d+.67,.41,'d8cebc')
            continue
        b(face-.79,0,u-1.42,2.13,d+.25,.27,CREAM)
        b(face-1.72,0,u-.9,.18,d+.31,.48,'bfb5a5')
        b(face-1.79,0,u-.42,.087,d+.33,.105,'8c8a87','Steel')
        if (i+style)%4==0:
            lower=-.45*d+.22*d*((i+style)%3)
            tint=['b76046','637c73','dfbe8c','d9d1b4'][(i+2*style)%4]
            q.panel([(face-.17,lower,u+1.34),(face-.17,lower+.3*d,u+1.34),
                     (face-1.94,lower+.3*d,u+.78),(face-1.94,lower,u+.78)],tint)
    div=max(3,int(d/(8.7 if sky else 5.6)))
    for j in range(div+1):
        y=.97*d*(j/div-.5)
        b(face-.33,y,base+h*.52,.78,.52 if not sky else 1.52,h*.947,col)
        b(x+w*.5+.13,y,base+h*.52,.46,1.15,h*.947,col)
        if not sky:b(face-1.67,y,base+h*.53,.16,.14,h*.91,'c4b9a7')
    for s in [-1,1]:
        for j in (-.38,0,.38):b(x+w*j,s*d*.5,base+h*.5,1.35,.44,h,col)


def chapel(c):
    q=place(c,6,249,3.96,.084,'SainteDevote')
    q.reserve(0,0,20)
    q.box(0,0,3.48,13.51,23.5,14.23,'d1c4ad')
    for sign in (-1,1):
        q.panel([(0,-12.4,15.35),(sign*7.21,-12.4,10.14),(sign*7.21,12.5,10.14),
                 (0,12.5,15.35)],TILE,'Roof')
        q.panel([(-6.75,sign*11.8,10.51),(6.75,sign*11.8,10.51),(0,sign*11.8,15.32),
                 (0,sign*11.8,15.32)],CREAM)
        q.box(sign*5.61,-11.92,6.23,.76,.54,9.27,BONE)
    q.box(0,-11.94,3.44,4.18,.46,6.83,OAK)
    q.box(0,-12.32,6.53,6.21,1.81,.47,BONE)
    q.rod((0,-12,9.35),(0,-12.21,9.35),1.44,GLASS,n=16)
    q.box(-5.5,4,11,4.32,5.46,21.94,BONE)
    q.box(-5.5,4,18.3,4.51,5.59,3.22,OAK)
    for a in (-1,1):
        for b in (-1,1):
            q.box(-5.5+1.95*a,4+2.54*b,18.3,.75,.76,4,CREAM)
    q.box(-5.5,4,21.59,5.36,6.41,.61,CREAM)
    for i in range(8):
        a=i*pi*.25
        b=a+pi*.25
        q.panel([(-5.5+2.4*cos(a),4+2.74*sin(a),21.92),(-5.5+2.4*cos(b),4+2.74*sin(b),21.92),
                 (-5.5,4,27.64),(-5.5,4,27.64)],'68776f','Roof')
    q.rod((-5.5,4,27),(-5.5,4,29.15),.078,OAK)
    q.rod((-6.04,4,28.57),(-4.96,4,28.57),.081,OAK)


def casino(c):
    # Casino de Monte-Carlo. Twin copper cupolas, clock, pediments,
    # paired portico columns, round-headed openings and the garden edge.
    q=Station(c,906,R,'Casino')
    q.base=q.pos(33.9,7,0)
    q.reserve(10,0,34)
    b=q.box
    b(11,0,8.3,23,55.1,26.6,'d7c6ad')
    b(10,0,21.91,26,57,1.12,BONE)
    b(12,0,23.86,20,54,3.4,'7b8179','Roof')
    for y in np.arange(-23,25,4.65):
        for z in (4,14.49):
            b(-.62,y,z,.41,3.31,6.54,'516466','Glass')
            for j in range(8):
                a=j*pi/8
                v=(j+1)*pi/8
                p=(-.87,y+1.68*cos(a),z+3.01+1.68*sin(a))
                t=(-.87,y+1.68*cos(v),z+3.01+1.68*sin(v))
                q.rod(p,t,.21,CREAM,n=4)
            b(-1.06,y,z,.54,.29,6.35,BONE)
    for h in (1,10.1,19.9):
        b(-1.35,0,h,2.08,55.8,.63,CREAM)
    for side in (-1,1):
        y=side*11.2
        b(-1.8,y,10.9,8.62,7.01,25.7,'dbcaad')
        b(-1.8,y,23.7,9.43,7.76,1.26,CREAM)
        for s in (-1,1):
            x=-6.41
            b(x,y+s*2.67,11.83,.79,.91,21.86,CREAM)
            b(x+.16,y,17.76,.17,3.28,6.46,GLASS,'Glass')
            b(x+.17,y,6.28,.21,3.91,8.79,DARK)
            q.rod((-7.04,y+s*2.37,0),(-7.04,y+s*2.37,10.32),.49,BONE,n=10)
        for z,r,h,col in [(24.8,3.7,2.1,CREAM),(26.78,3.73,2.02,'657f78'),(28.59,3.21,1.66,'547569'),
                           (29.94,2.63,1.31,'5e766c'),(30.96,1.68,1.12,'738d7f'),(32.64,.73,2.38,BONE)]:
            cylinder(q,-2.57,y,z,r,h,col,n=12)
        q.rod((-2.57,y,33.44),(-2.57,y,36.12),.09,'806943')
        for k in range(3):
            off=side*(1.7+2.29*k)
            q.rod((-5.03,off,0),(-5.03,off,10.58),.53,CREAM,n=10)
        q.panel([(-4.56,side*8.26,20.8),(-4.56,0,25.96),(-4.56,0,20.8),
                 (-4.56,0,20.8)],BONE)
    q.rod((-5,0,20.12),(-5.7,0,20.12),2.28,CREAM,n=18)
    for y,z in [(-1.41,21.06),(.43,21.87)]:
        q.rod((-5.79,0,20.12),(-5.79,y,z),.093,DARK,n=5)
    b(-4.08,0,10.71,8.07,17.92,1.01,BONE)
    b(-7.53,0,11.87,.65,16.37,1.77,'ccb294')
    nameplate(q,'C A S I N O',-7.94,0,11.87,1.59,'493729')
    # Hôtel de Paris directly faces the casino.
    q=Station(c,913,L,'HotelParis')
    block(q,34,28,60,6,4)
    cylinder(q,20,20,12.76,7.36,26.47,'d4c3a6')
    for i in range(6):
        cylinder(q,20,20,5.05+i*3.28,7.5,1.57,GLASS,'Glass')
        cylinder(q,20,20,3.72+i*3.28,8.08,.7,CREAM)
    cylinder(q,20,20,25.85,7.76,3.1,'697574','Roof')


def hairpin(c):
    q=place(c,685.96,576.88,15.11,0,'Hairpin')
    cylinder(q,0,0,-2.1,3.78,6.98,'b3a993',n=18)
    cylinder(q,0,0,1.51,3.79,.37,'d8d4c3',n=18)
    cylinder(q,0,0,1.73,3.44,.29,'628444',n=18)
    for i in range(13):
        a=i*2*pi/13
        cylinder(q,2.76*cos(a),2.76*sin(a),1.88,.5,.51,'d83c44' if i%3 else WHITE,n=6)
    q.zone='Palms'
    q.base[2]+=1.79
    palm(q,0,0,7.32)
    q=place(c,688,531,12.37,-.12,'Fairmont')
    block(q,0,73,36,7,3)
    q=place(c,722,594,5.92,-.04,'Fairmont')
    block(q,0,16.41,69,5,7)
    q=place(c,633,573,14.85,-.38,'Fairmont')
    block(q,0,23.68,47.65,9,7)
    # The upper approach is an elevated road with a retaining edge.
    s=c.s
    base=c.away[L]['end']+.06
    c.stripe(base,base,-8.47,-.24,'Concrete','b8b09e',mask=(s>=1138)&(s<1252))


def seaside(c):
    for a,b,h in TUNNELS[c.id]:tunnel(c,a,b,h,coast=True)
    # The Fairmont sits directly over the coastal road. Smaller terraces
    # continue around the bend and step down towards the harbour exit.
    for i,s in enumerate(range(1521,1892,31)):
        q=Station(c,s,R,'TunnelFront')
        w=24 if i<4 else 29
        stories=[7,7,7,7,6,5,4,4,4,5,6,5][i]
        block(q,.44,w,32.43,stories,5 if i>4 else 7,base=6.4,over=True)
        for side in (-1,1):
            x=side*(q.wall+.8)
            if not clear(q,x,0,1.51,1.22):continue
            q.box(x,0,1.94,1.72,1.34,9.69,BONE)
    q=Station(c,1894,L,'TunnelFront')
    q.box(0,1.44,8.79,21.91,3.79,5.98,CREAM)
    q.box(0,3.57,10.31,15.13,.87,2.61,'56717c','Glass')
    q.box(0,3.57,11.77,22.73,.86,.54,WHITE)
    # Low white safety balusters at the top of the exit.
    for x in np.arange(-10,10,.47):
        q.box(x,3.75,12.54,.14,.17,1.13,BONE)
    q.box(0,3.75,13.08,21.09,.4,.25,BONE)
    q=Station(c,1881,R,'TunnelFront')
    block(q,24,25,38,6,3)


def terraces(c):
    # Closely packed, irregular roofline. Keep a clear lane behind the
    # barrier and avoid planting any tower in the course's close returns.
    for side,a,b,step,dist in [(L,3058,3512,35,27),(L,264,654,46,32),
                               (L,684,855,43,38),(L,984,1150,36,28),(R,993,1120,41,27),
                               (L,1352,1456,44,37),(L,1461,1522,33,25),
                               (R,1965,2081,39,21),(L,2957,3062,37,28)]:
        for i,s in enumerate(range(a,b,step)):
            k=(s*13+i*27)%37
            q=Station(c,s,side,'Terrace'+str(a))
            block(q,dist+3.1*sin(i+s),17+(k%6),step-3.1,5+(k%9),k)
    # A more distant band of post-war towers rises up the hillside.
    for side,a,b,step,dist,z in [(L,3003,3536,79,88,12),(L,224,731,69,122,14),
                                 (L,730,1170,69,109,12),(L,1338,1466,57,93,8),
                                 (R,1630,1847,87,71,26),(L,2860,3032,64,111,17)]:
        for i,s in enumerate(range(a,b,step)):
            q=Station(c,s,side,'Hillside'+str(a))
            q.base=q.pos(dist+19*cos(s),0,0)
            pivot(q,.35*sin(i))
            block(q,0,29,step*.8,11+(s*13)%12,i+s,z,sky=True)
    for i,s in enumerate([86,224,333,452,526,773,874,964,1135,1217,1359,1391,1442,2372,3014]):
        side=L if s not in (86,224,773,874,964,1442) else R
        q=Station(c,s,side,'Palms')
        x=q.wall+4.92
        if clear(q,x,0,3.6,3.6,1.2):palm(q,x,0,8.75+2.53*sin(s))
    for s in (347,414,490,572,631):
        q=Station(c,s,L,'Palms')
        q.base[2]+=3.96
        palm(q,q.wall+3.98,0,7.72+2.13*cos(s))


def rascasse(c):
    # The restaurant is the low island between the returning lanes.
    q=place(c,138,-279,-.61,.23,'Rascasse')
    if clear(q,0,0,26,13,1.13):
        q.box(0,0,.59,26,13,6.83,'ce9867')
        q.box(0,0,4.31,27.14,13.55,1.18,BONE)
        q.box(0,0,5.11,23.74,12.96,3.34,'46505b','Glass')
        q.box(0,0,6.85,27.35,14.35,.51,WHITE,'Roof')
        q.box(0,0,7.44,27.11,14.11,.58,'b93734')
        q.sign('L A   R A S C A S S E',(0,-6.9,4.43),1.31,True,OAK)
        for x in range(-12,13,3):q.box(x,-6.53,3.5,.19,.32,6.8,WHITE)
        for k in (-1,1):q.canopy(-13,k*3.47,10.43,26,6.95,'sail')
    q=place(c,119,-352,7.22,-.16,'Rocher')
    q.box(0,0,1.77,214,33,28.69,'9c8a70')
    for i in range(8):
        x=(i-3.5)*27.14
        q.box(x,-18,2.11,5,10,29.39,'978169')
        q.box(x,0,16.21,26,35,.79,'d6c19e')
        t=place(c,*q.pos(x,-2,16.52)[:2],23.6,.5*pi-.16,'OldTown')
        block(t,0,20,26,4+i%2,4*(i%3),sky=True)


def monaco(c):
    armco(c)
    street_paint(c)
    terraces(c)
    chapel(c)
    casino(c)
    hairpin(c)
    seaside(c)
    harbour(c)
    rascasse(c)
    for station,label,hue in WALKS[c.id]:crossing(c,station,label,hue,24,3.55,6.63,False)
    for side,a,b,step,h in [(L,289,646,31,8.33),(L,1004,1145,25,8.81),(L,1878,2374,36,10.41),
                            (L,2422,2930,38,8.72),(L,3055,3529,34,9.26)]:
        pole_lights(c,a,b,step,side,h)
    for st,side,dist,angle,size in [(143,R,5,.19,8.77),(2086,L,7,.22,8.4),(2454,L,8,.11,10.3),
                                      (2588,L,5,.49,9.42),(2969,L,4,.32,9.54)]:
        screen(c,st,side,dist,angle,5.72,size)
