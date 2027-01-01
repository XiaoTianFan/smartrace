"""Pit-side architecture, in metres. See docs/reference/paddocks.md.

The same service doors fit a number of venues. Decks, sightlines, eaves
and towers follow individual sites. Everything uses the track's fixed local
coordinate system, including the photographic review cameras.
"""
from math import pi,sin,cos
from mesh import rgb

WHITE='edece8'
METAL='c2c7ca'
CHARCOAL='2e363a'

def levels(c):
    if hasattr(c.region,'levels'):return c.region.levels(c)
    if c.name.startswith('indy-'):return 0
    return 2 if c.id in ('cota','silverstone','istanbul','yas-marina') else 1

def tint(c):
    # fascia, balcony apron, glazing
    if c.name.startswith('indy-'):return ('c8c7c0','d7d6d2','475c65')
    return {
        'brands-hatch':('cacbc7','c3c5c7','404951'),
        'cota':('d9dddb','f2f2ef','577890'),
        'hockenheim':('dfdfdc','f4f4ef','7a8c93'),
        'istanbul':('eeeae1','e4ded4','486776'),
        'jarama':('6e7478','9ba1a2','365468'),
        'portimao':('e4362b','c82219','347278'),
        'red-bull-ring':('464c52','b7b8b6','3f5760'),
        'sepang':('cadae1','f0f4f0','467a78'),
        'silverstone':('34404c','c9cfd1','425868'),
        'spa-francorchamps':('6c787a','babdbb','45636b'),
        'yas-marina':('293337','f4ede5','467487')
    }.get(c.id,(c.a.theme,WHITE,'516874'))

def spectators(q,x,z,d,i,brightness=.78):
    u=i*.27%1
    for j,y in enumerate([-.48,.05]):
        # Leave a break between balconies and mask the lower legs.
        a,b=y*d,(y+.44)*d
        t=((i+j)%4)*.25
        q.panel([(x,a,z),(x,b,z),(x+.03,b,z+1.38),(x+.03,a,z+1.38)],
                rgb(WHITE)*brightness,'Crowd',[(u,t+.019),(u+.22,t+.019),(u+.22,t+.235),(u,t+.235)])

def front(q,x,w,d,i,n,z):
    """Distinctive profiles in front of the service walkway."""
    b=q.box;r=q.rod;p=q.panel
    k=q.c.id
    if k=='istanbul':
        # Paired recessed arches with a red brick surround. The voussoirs
        # remain visible obliquely instead of being a painted front view.
        for center in [-d*.25,d*.25]:
            def edge(t,radius):
                return (x-2.76,center+radius*cos(t),z-1.1+radius*.81*sin(t))
            for j in range(10):
                a=pi*j/10;f=pi*(j+1)/10
                p([edge(a,2.13),edge(f,2.13),edge(f,2.61),edge(a,2.61)],'b36342')
                p([(x-2.71,center,z-1.11),edge(f,2.14),edge(a,2.14),(x-2.71,center,z-1.11)],'354956','Glass')
            b(x-2.52,center-d*.233,z-1.61,.69,.77,5.81,WHITE)
            b(x-2.53,center-d*.233,z-1.18,.82,.92,.29,'c9bba7')
        b(x-2.49,0,z-3.78,.83,d+.17,.61,WHITE)
    if k=='sepang':
        # Projecting hospitality boxes and tapered returns.
        def corners(k):
            return [(x-.62,-.50*d,z+k),(x-2.81,-.28*d,z+k),(x-2.81,.28*d,z+k),(x-.62,.50*d,z+k)]
        for a,h,col,material in [(-3.52,.79,WHITE,'Facade'),(-2.73,2.17,'345e5c','Glass'),(-.56,.61,WHITE,'Facade')]:
            lo,hi=corners(a),corners(a+h)
            for j in range(3):p([lo[j],lo[j+1],hi[j+1],hi[j]],col,material)
        for pos in corners(-3.41):r(pos,(pos[0],pos[1],z-.28),.046,METAL)
        b(x-2.35,-.49*d,z-.12,.35,.26,5.96,'7a9193','Steel')
    if k in ('cota','spa-francorchamps','yas-marina','brands-hatch'):
        spectators(q,x-1.61,4.94,d,i)
        if k=='cota':
            spectators(q,x-.96,8.4,d,i+1)
            b(x-1.93,.5*d,8.07,.98,.53,6.95,WHITE)
            b(x-2.05,0,4.38,.68,d+.18,.55,'d7bb49')
        if k=='spa-francorchamps':
            b(x-1.66,-d*.48,6.07,.52,.45,4.63,'d2cfca')
            b(x-1.61,0,8.09,1.72,d+.11,.47,'bb2430')
    if k=='portimao':
        # White side rails wrap the red cantilever at the team suites.
        b(x-2.72,0,4.255,1.77,d+.28,1.11,'d12a21')
        b(x-2.83,0,5.15,.083,d+.17,.69,'427178','Glass')
        b(x-2.83,-.48*d,6.36,.24,.26,3.09,WHITE)
    if k=='hockenheim':
        b(x-2.69,0,5.12,1.11,d+.32,1.63,'f1f2eb')
        for y in [-.44,.07]:
            r((x-3.2,d*y,5.52),(x-2,d*y,7.14),.062,METAL)
            r((x-3.2,d*y,5.71),(x-3.2,d*y,6.51),.042,WHITE)
        b(x-3.1,0,6.46,.27,d+.26,.11,METAL)
    if k=='red-bull-ring':
        # Open grandstand above the pit boxes. A dark media centre
        # cantilevers over only part of the stand.
        b(x+4,0,z+.42,13.4,d+.2,1.21,'a2a6a9')
        p([(x-2,-.5*d,z+.9),(x-2,.5*d,z+.9),(x+8,.5*d,z+5.08),(x+8,-.5*d,z+5.08)],
          '475967','Seats',[(0,0),(.6,0),(.6,.8),(0,.8)])
        for j in range(5):spectators(q,x-1.29+j*1.82,z+1.17+.77*j,d,i+3*j,.73)
        b(x-2.6,0,z+1.52,.15,d+.2,1.32,'486675','Glass')
        if 2<=i<n*.48:
            b(x+5.2,0,z+5.25,4.81,d+.17,5.6,CHARCOAL)
            b(x+1.31,0,z+7.5,17.,d+.17,1.19,'9e9e9a')
            b(x+1.51,0,z+9.95,16.91,d+.21,3.89,'334b60','Glass')
            b(x-7.19,0,z+11.27,.46,d+.18,1.25,WHITE)
            b(x+1.63,0,z+12.03,18.92,d+.28,.56,METAL,'Roof')
            for j in range(4):r((x-7.27,d*(j/4-.47),z+7.8),(x-7.88,d*(j/4-.47),z+12.17),.068,METAL)
        else:
            b(x+8,0,z+5.24,.37,.28,5.97,'898b8e')
            b(x+2.9,0,z+8.4,14.2,d+.28,.44,'969ba2','Roof')
            r((x+8,0,z+4.13),(x,0,z+8.29),.1,METAL)

def roof(q,x,w,d,i,n,h):
    """Return true when the roof is complete."""
    if hasattr(q.c.region,'roof') and q.c.region.roof(q,x,w,d,i,n,h):return True
    b=q.box;r=q.rod;p=q.panel;k=q.c.id
    if k=='red-bull-ring':return True
    if q.c.name.startswith('indy-'):
        # Low track-facing terraces leave the Pagoda visible above pit lane.
        b(x+w*.48,0,h-.05,w+3.69,d+.24,.44,'c5c8c7','Roof')
        b(x-1.55,0,h+.49,.12,d+.19,1.12,'a8adaf')
        b(x-1.64,0,h+1.16,.08,d+.14,.079,METAL,'Steel')
        if abs(q.c.start[q.i])>23:
            p([(x-.88,-d/2,h+.29),(x-.88,d/2,h+.29),(x+w*.63,d/2,h+3.76),(x+w*.63,-d/2,h+3.76)],
              'c2b9aa','Seats',[(0,0),(.45,0),(.45,1),(0,1)])
            for j in range(7):spectators(q,x-.61+j*1.43,h+.47+j*.44,d,i+j,.98)
            b(x+w*.62,0,h+1.32,.51,d+.26,5.04,'afadab')
        return True
    if k=='sepang':
        # Deep polygonal plates with folded lips and diagonal stays. Viewed
        # from the grid these have an alternating light / dark soffit.
        for side in [-1,1]:
            y=d*.51*side
            p([(x-5.1,0,h+2.36),(x-3.73,y,h+.71),(x+w,y,h-.32),(x+w,0,h+.67)],'818789','Roof')
            p([(x-5.1,0,h+2.36),(x-3.73,y,h+.71),(x-3.73,y,h+.41),(x-5.1,0,h+2.01)],'485156','Roof')
            r((x-4.83,0,h+1.99),(x+w*.41,y,h-.2),.109,'69797d')
            r((x-2.32,y,h-1.57),(x-4.87,0,h+2.16),.092,'72878a')
        return True
    if k=='istanbul':
        b(x+w*.42,0,h-.39,w+7.48,d+.18,.72,'e3dcd0','Roof')
        b(x-4.1,0,h-.36,.36,d+.24,.73,'9b6446')
        for j in range(5):
            b(x-3.54,(j/5-.46)*d,h-.46,1.23,.29,.88,WHITE)
        return True
    if k=='spa-francorchamps':
        b(x+w*.41,0,h-.23,w+4.33,d+.25,.48,METAL,'Roof')
        if i%2==0:
            q.canopy(x-3.25,0,h+3.28,w+5.4,d*1.86,'blade')
        for y in [-.46,.46]:
            b(x-2.35,y*d,h+1.49,.19,.22,3.41,'e3e3d9','Steel')
        spectators(q,x-1.6,h+.12,d,i+1,.69)
        return True
    if k=='brands-hatch':
        b(x+w*.41,0,h-.25,w+5.3,d+.2,.41,'a4a6a7','Roof')
        for j in range(2):
            b(x-2.54,0,h+j*.34,.107,d+.2,.19,'be392f')
        b(x-2.56,0,h+.73,.115,d+.2,.102,WHITE)
        return True
    return False
