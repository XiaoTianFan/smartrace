"""Port Hercule, in metres east and north of the control line."""
from math import cos,sin,pi
import numpy as np
from structures import Station,WHITE,METAL,ROCK,DARK
from layouts import L,R
from europe26_parts import pivot,flag,clear

# Waterline of the swim stadium, Quai des Etats-Unis and the breakwater.
# Quay edges follow the plan. Berths and individual craft are illustrative.
SHORE=[(-1100,128),(-620,149),(-470,235),(-392,194),(-332,212),(-293,207),
       (-248,196),(-194,151),(-143,133),(-105,128),(-88,139),(-42,134),
       (12,117),(49,81),(104,82),(154,97),(175,126),(186,227),(208,343),
       (238,475),(265,558),(303,630),(378,698),(445,731),(546,759),(705,772),(1350,1077)]
SEA=-3.85


def quay(y):
    north,east=zip(*SHORE)
    return np.interp(y,north,east)


def place(c,x,y,h,angle=0,zone='Harbour'):
    q=Station(c,0,R,zone)
    q.base=np.array([x,y,h],float)
    q.x=np.array([1.,0.,0.])
    q.y=np.array([0.,1.,0.])
    return pivot(q,angle)


def water(c):
    # One continuous mean sea level across the entire visible bay.
    for (a,x),(b,y) in zip(SHORE,SHORE[1:]):
        pts=np.array([(x,a,SEA),(1600,a,SEA),(1600,b,SEA),(y,b,SEA)])
        c.builder.add('Water',pts,'356e85',pts[:,:2]/12,zone='PortHercule')
        # Retaining walls and pale limestone caps at the inner quays.
        if a<-392 or b>303:continue
        h=-1.82 if b<215 else -1.15
        for d,u,v,col in [(0,SEA-.34,h,'928875'),(.04,h,h+.3,'dbd3bd')]:
            c.builder.quad('Quay','Facade',col,np.array([x+d,a,u]),np.array([y+d,b,u]),
                           np.array([y+d,b,v]),np.array([x+d,a,v]))
        mid=.5*(a+b)
        # Keep each pier behind the two closest pieces of circuit.
        near=c.tree.query([[x,a],[y,b],[.5*(x+y),mid]])[0].min()
        w=min(18,near-11)
        if w>2:
            z=h+.27
            pts=np.array([(x-w,a,z),(x,a,z),(y,b,z),(y-w,b,z)])
            c.builder.add('Runoff',pts,'dbd8cd',pts[:,:2]/5,zone='Quay')
    # Outer mole and a low red and white navigation beacon.
    q=place(c,336,-174,SEA,.73)
    q.box(0,0,.25,18,310,3.4,'918e84')
    q.box(7,0,2.34,2.36,311,1.16,'b7b4ac')
    q.box(.6,154,4.9,3.45,3.48,7,WHITE)
    q.rod((.6,154,8.2),(.6,154,9.6),2.75,'ce3332',n=14)
    q.rod((.6,154,9.6),(.6,154,11),1.,'b93337','Lamp',10)


def yacht(c,x,y,bearing,length,width,kind):
    """Rounded transom, flared bow and stepped bridge decks."""
    q=place(c,x,y,SEA,bearing,'Fleet')
    if not clear(q,0,0,width*1.1,length*1.08,3):return
    q.reserve(0,0,.5*length)
    t=length/42
    w=.5*width
    hull=['f0eeea','e3e4e0','4e5e6c','efede7','283d51','d1d1ce'][kind%6]
    # Stations of the hull, bottom half-width, deck half-width, freeboard.
    stations=[(-.48,.63,.79,1.7),(-.381,.78,.98,2.4),(.186,.74,1.,2.86),
              (.344,.56,.814,3.17),(.448,.25,.41,3.61),(.51,.018,.033,3.86)]
    for a,b in zip(stations,stations[1:]):
        u,v=a[0]*length,b[0]*length
        for s in [-1,1]:
            def pt(k,r=1,lift=0):
                y=k[0]*length
                ex=(k[1]+(k[2]-k[1])*r)*s*w
                return (ex,y,-.8+(k[3]*t+.8)*r+lift)
            for bot,high,col in [(0,.37,'48505b'),(.37,.88,hull),(.88,.921,'586671'),(.921,1,WHITE)]:
                q.panel([pt(a,bot),pt(b,bot),pt(b,high),pt(a,high)],col)
            q.panel([pt(a),pt(b),(.0,v,b[3]*t),(0,u,a[3]*t)],'cfc4ab','Roof')
            if length>31:q.rod(pt(a,lift=.67),pt(b,lift=.67),.036,WHITE,n=4)
    q.box(0,-length*.446,.86*t,width*.811,.097*length,1.89*t,WHITE)
    q.box(0,-length*.482,1.01*t,width*.59,.093*length,.47*t,'a6927a')
    layers=3 if length>42 else 2
    # Raked wheelhouse with a wraparound ribbon of dark glass.
    for j in range(layers):
        dx=w*(.87-.081*j)
        h=(2.73+2.52*j)*t
        d=length*(.29-.043*j)
        p=-length*(.054+.012*j)
        a=p-d
        b=p+d
        q.box(0,p,h,dx*2,2*d,.53*t,WHITE,'Roof')
        q.box(0,p,h+1.04*t,dx*1.69,1.82*d,1.75*t,'374a59','Glass')
        q.panel([(-dx*.84,b,h+.21*t),(dx*.84,b,h+.21*t),(dx*.84,b-1.3*t,h+2.31*t),
                 (-dx*.84,b-1.3*t,h+2.31*t)],'3d5866','Glass')
        for s in (-1,1):
            for y0,y1 in [(a,a+.4*t),(b,b-1.3*t),(p,p-.6*t)]:
                q.rod((s*dx*.855,y0,h),(s*dx*.845,y1,h+2.19*t),.136*t,WHITE,n=4)
            q.box(s*dx*.89,p,h+.39*t,.15,d*1.86,.39*t,WHITE)
        q.box(0,p-.63*t,h+2.34*t,dx*2.01,d*2.05,.43*t,'e7e6e0','Roof')
    h=(2.72+2.51*layers)*t
    q.box(0,-.038*length,h+.98*t,.47*width,.14*length,1.92*t,'e6e8df')
    for sign in (-1,1):
        q.rod((w*.3*sign,-.067*length,h+.9*t),(w*.3*sign,-.067*length,h+3.21*t),
              .48*t,WHITE,n=7)
    q.rod((0,0,h),(0,-.8*t,h+7.6*t),.1*t,DARK,n=4)
    q.rod((-1.81*t,-.48*t,h+4.42*t),(1.81*t,-.48*t,h+4.42*t),.089*t,WHITE,n=4)
    if length>=44:
        flag(q,0,-.39*length,2.59*t,['bd253b',WHITE],4.25,1.54)


def club(c):
    # Stepped seaward galleries of the Yacht Club, immediately after the tunnel.
    q=Station(c,1941,L,'YachtClub')
    x=q.wall+15.6
    if not clear(q,x,0,24,107):return
    q.reserve(x,0,55)
    q.box(x,0,-3.88,21.4,101,12.4,'9a9995')
    for j in range(3):
        z=2.11+j*4.27
        d=101-8.87*j
        q.box(x,j*1.71,z+2.1,19.6,d,3.79,'4c626f','Glass')
        q.box(x,j*1.71,z,24,d+5,.71,'efeee7')
        for h in (.84,1.23):
            q.rod((x-11.74,-.5*d+j*1.71,z+h),(x-11.74,.5*d+j*1.71,z+h),.066,WHITE,n=4)
        for i in range(-8,9):
            q.box(x-10.74,j*1.71+i*d/17,z+2.1,.28,.31,4.21,WHITE)
    q.box(x,5,14.81,23.9,83,.8,WHITE,'Roof')
    for j in range(-2,3):q.canopy(x-11,5+j*15.8,18.17,22,15.8,'sail')


def pool(c):
    # Stade Nautique Rainier III and the tiered blue seats.
    q=place(c,122,-57,-1.63,-.154,'Rainier')
    q.box(0,0,-2.48,26.7,56.3,4.98,'e0d9c6')
    q.panel([(-11,-25,.06),(11,-25,.06),(11,25,.06),(-11,25,.06)],'43c5da','Water',
            [(0,0),(2,0),(2,5),(0,5)])
    for i in range(-4,5):q.box(i*2.34,0,.112,.11,49,.1,WHITE)
    for i in range(3):
        q.box(0,26,1.71+i*2.86,2.1,3.16,3.37,'adb3b4')
        q.box(0,24.75,3.15+i*2.86,2.74,6.7,.39,WHITE)
        for d in [-1,1]:q.box(d*1.27,24.8,3.91+i*2.86,.097,6.7,.14,'4687a8')


def harbour(c):
    water(c)
    pool(c)
    club(c)
    for k in range(13):
        length=35+13*sin(k*3.22+.73)
        yacht(c,145+k*16.6,161+k*1.47-length*.5,pi+.1,length,9.47+1.2*cos(k),k)
    for k in range(13):
        length=32+8*cos(k*.86)
        y=105-16.9*k
        x=quay(y)+5+length*.5
        yacht(c,x,y,-pi*.5-.12,length,9.83+.71*sin(k),k+2)
    for k in range(6):
        q=place(c,199+41*k,60-16*k,SEA,-.24)
        q.box(0,-24,.76,3.5,122,2.02,'c2bba7')
        for j in range(7):
            y=9.29-j*13.2
            x=17.4
            yacht(c,*q.pos(x,y,0)[:2],-.5*pi-.24,27.7+2.2*sin(j+k),7.7,j*3+k)
    for k in range(8):
        yacht(c,367+21*k,153+k*6,pi+.19,56+10*sin(k),14.35,k+2)
