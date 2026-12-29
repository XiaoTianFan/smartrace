"""Front-engine GT. A 2,630 mm wheelbase fixes all horizontal hard points.
Y points forward. The long front clip terminates at the *front* of the
bumper, not at the leading edge of the splitter. See reference/coachwork.md.
"""
from bisect import bisect_left
from functools import lru_cache
gtNose=2.212
gtTail=-2.339
gtSill=.092
gtFront= .402
gtRear=-1.804

# Exact samples shared between the two fenders, both ends and the bonnet.
# Reuse their boundary vertices as well as their positions, so the normals
# run continuously across the joins even on a polished dark finish.
gtUs=sorted([i/44 for i in range(45)]+[.867,.898,.938,.966,.986,.994,.999])
gtSideSteps=27
gtShared={}
def gtPanel(rows,reverse=False):
    verts,faces,shade=parts.setdefault(('Exterior',L),([],[],[]))
    previous=None
    for row in rows:
        current=[]
        for p in row:
            key=tuple(round(x*1000000) for x in p)
            if key not in gtShared:
                gtShared[key]=len(verts)
                verts.append(tuple(p))
            current.append(gtShared[key])
        if previous:
            for i in range(len(row)-1):
                seq=(previous[i],previous[i+1],current[i+1],current[i])
                seq=tuple(dict.fromkeys(seq))
                if len(seq)>=3:
                    faces.append(seq[::-1] if reverse else seq)
                    shade.append(True)
        previous=current

# Y, semibeam, centre crown, shoulder peak, outer shoulder, side crease.
# Sections follow the long front fenders and the shoulder over the rear axle.
gtLines=[
    (-2.339,.911,.781,.762,.723,.681),
    (-2.277,.916,.829,.785,.746,.687),
    (-2.163,.92,.838,.811,.775,.703),
    (-1.997,.942,.843,.85,.803,.714),
    (-1.807,.974,.851,.879,.831,.73),
    (-1.531,1.005,.855,.892,.848,.733),
    (-1.315,1.014,.852,.898,.847,.74),
    (-1.031,1.000,.847,.899,.832,.747),
    (-.839,.964,.846,.894,.819,.748),
    (-.648,.94,.842,.889,.805,.748),
    (-.385,.92,.84,.879,.798,.744),
    (.006,.913,.836,.867,.789,.734),
    (.28,.923,.83,.854,.779,.721),
    (.402,.932,.818,.845,.774,.717),
    (.705,.969,.796,.827,.766,.707),
    (.927,1.000,.785,.809,.763,.699),
    (1.144,1.015,.774,.796,.755,.691),
    (1.315,1.02,.764,.789,.748,.684),
    (1.47,1.019,.753,.781,.732,.68),
    (1.624,1.016,.74,.769,.709,.668),
    (1.76,1.009,.72,.753,.688,.652),
    (1.884,.996,.701,.745,.669,.64),
    (2.039,.986,.673,.727,.638,.613),
    (2.132,.983,.629,.715,.611,.582),
    (2.212,.982,.581,.704,.557,.535)
]
# Densify each authored interval, preserving the exact stations.
gtLoft=spline(gtLines,10)
gtSteps=[p[0] for p in gtLoft]
@lru_cache(maxsize=3072)
def gtSection(y):
    i=max(1,min(len(gtSteps)-1,bisect_left(gtSteps,y)))
    a,b=gtLoft[i-1:i+1]
    return tuple(mix(x,z,remap(y,a[0],b[0])) for x,z in zip(a[1:],b[1:]))

def gtSweep(x,y,z):
    t=abs(x)
    # Wrap the front and rear corners in plan. Fade to zero before the
    # wheel centres so that the arch lips remain concentric with the hubs.
    if y>1.556:
        # The upper shoulder comes round to meet the lamp. Start the
        # taper above the arch at this height, before the lower valance.
        high=smooth(remap(z,.563,.692))
        start=1.726-.17*high
        bend=(.161*smooth(remap(z,.421,.783))+.047*smooth(remap(z,.357,.103)))*(1-.874*t**12)
        corner=.284*smooth(remap(t,.581,.877))*smooth(remap(z,.349,.693))
        sweep=.164*t**2+.064*t**5+.11*t**12+bend+corner
        return y-min(sweep,(gtNose-start)*.921)*remap(y,start,gtNose)
    if y< -1.667:
        bend=.071*smooth(remap(z,.536,.79))+.09*smooth(remap(z,.419,.097))
        corner=.18*smooth(remap(t,.51,.914))*smooth(remap(z,.509,.704))
        sweep=.175*t*t+.121*t**6+.284*t**12+bend+corner
        start=-1.758+.091*smooth(remap(z,.586,.702))
        return y+min(sweep,(start-gtTail)*.921)*remap(y,start,gtTail)
    return y

def gtHeight(u,y):
    _,c,h,outer,_=gtSection(y)
    a=abs(u)
    # The hood dips inboard of each front fender and levels into the cowl.
    nose=smooth(remap(y,.385,1.25))
    z=mix(c-.015*a*a,h,smooth(remap(a,.512,.856)))
    z-=nose*(.024*exp(-((a-.585)/.139)**2)+.012*exp(-((a-.725)/.069)**2))
    z-=.009*nose*exp(-((a-.455)/.025)**2)
    z=mix(z,outer,1-sqrt(max(0,1-remap(a,.876,1)**2)))
    # Central duct in the bonnet. Its rounded trailing ramp opens towards
    # the driver, with raised rims along the exit.
    duct=smooth(remap(y,1.006,1.214))*smooth(remap(y,1.871,1.81))
    z-=.035*duct*(1-smooth(remap(a,.267,.36)))
    return z

def gtDeck(u,y,z=0):
    x=u*gtSection(y)[0]
    height=gtHeight(u,y)
    return V((x,gtSweep(x,y,height),height+z))

def gtArch(y):
    front=y>0
    centre,r,clear=(A,R,.389) if front else (-A,rearR,.402)
    d=abs(y-centre)
    if d<=clear:
        return r+sqrt(max(0,clear*clear-d*d))
    return mix(r,gtSill,smooth(remap(d,clear,clear+.027)))

def gtFlank(y,z):
    w0,_,_,edge,crease=gtSection(y)
    r=smooth(remap(y,-1.854,-1.692))*smooth(remap(y,1.834,1.691))
    door=smooth(remap(y,-.95,-.471))*smooth(remap(y,.952,.267))
    # Radius at the arch, shoulder crease, deeply pressed door skin and
    # the return beneath the air intake are independent shapes.
    x=w0-.011*r*sin(pi*remap(z,gtArch(y),edge))
    x-=.021*door*exp(-((z-crease+.025)/.067)**2)
    x-=.051*door*exp(-((z-.481)/.174)**2)
    x+=.009*door*exp(-((z-.333-.031*max(0,-y))/.024)**2)
    t=smooth(remap(y,-.916,-.741))*smooth(remap(y,.843,.633))
    x+=t*(.057*smooth(remap(z,.321,.266))-.061*exp(-((z-.204)/.058)**2))
    # The concave extraction channel shallows out towards the door.
    # A separate radius at the top rolls the lip into the fender.
    edgeY=gtVent(z)[0]
    t=smooth(remap(z,.25,.366))*smooth(remap(z,.715,.611))
    undercut=smooth(remap(y,.322,.712))*smooth(remap(y,edgeY+.044,edgeY-.034))
    x-=.164*undercut*t
    return x

def gtVent(z):
    t=remap(z,.291,.692)
    leading=.586+.512*t-.184*t*t-.052*exp(-((t-.966)/.089)**2)
    trailing=.36+.011*(1-t)
    leading-=.069*exp(-(t/.069)**2)
    return leading,trailing

def gtSide(s,y,z,offset=0):
    x=gtFlank(y,z)
    return V((s*(x+offset),gtSweep(x,y,z),z))

def grandtourer():
    gtPanels()
    for s in both:
        gtDoor(s)
        gtHood(s)
    gtMouth()
    gtTailPanel()
    gtCanopy()
    gtMirrors()
    closed_interior(gtFront)

def gtPanels():
    openings=[(A,.389),(-A,.402)]
    rim=[a+clear*sin((i/23)*pi/2) for a,clear in openings for i in range(-23,24)]
    # A sample on either side of the near-vertical ends of each arch.
    rim.extend(a+sign*(clear+d) for a,clear in openings for sign in both for d in (.007,.014,.021,.027))
    ys=sorted(set([round(y,6) for y in rim+[row[0] for row in gtLines]+[gtFront,gtRear]
                   +[mix(gtTail,gtNose,i/106) for i in range(107)]+[mix(.363,.898,i/34) for i in range(35)]]))
    active=[y for y in ys if y>gtFront-.0001]
    for s in both:
        # The portion under the glass has a separate interior with a cage
        # and a seat, so the bonnet visible from the eye stops at the cowl.
        deck=[[gtDeck(s*u,y) for u in gtUs] for y in ys]
        surface=[]
        for y in ys:
            hi=gtSection(y)[3]
            lo=gtArch(y)
            surface.append([gtSide(s,y,mix(hi,lo,i/gtSideSteps)) for i in range(gtSideSteps+1)])
            surface[-1][0]=gtDeck(s,y)
        # Keep shared vertices at the fender crown. Separate normals here
        # produced a hard horizontal fold above the wheel arches.
        joint('Exterior')
        gtPanel([d[:-1]+f for d,f in zip(deck,surface)],reverse=s<0)
        joint('Interior')
        grid([d+f[1:3] for d,f in zip(deck,surface)][-len(active):],L,reverse=s<0)
        joint('Exterior')
        grid([[gtSide(s,y,gtArch(y),-.002),gtSide(s,y,gtArch(y)+.001,-.044)] for y in ys],
             C,reverse=s<0)
        for axle,clear in openings:
            edge=[y for y in ys if abs(y-axle)<clear+.0271]
            tube([gtSide(s,y,gtArch(y)+.002,-.001) for y in edge],.005,C,8)
            # Inboard liners are deeper than the tread and stay clear at lock.
            grid([[gtSide(s,y,gtArch(y)-.004,-.022),
                   V((s*.699,y,gtArch(y)-.009)),V((s*.511,y,gtArch(y)-.021))] for y in edge],
                   B,reverse=s>0)
            grid([[V((s*.511,y,gtArch(y)-.021)),V((s*.511,y,.064))] for y in edge],
                   B,reverse=s<0)
            # The brake bells rotate inside the wheel. Keep the carrier and
            # suspension links attached to the inboard tub at both axles.
            front=axle>0
            hub=axleWidths[0 if front else 1]/2
            height=R if front else rearR
            def node(dx,dy,dz):
                return (s*(hub+dx),axle+dy,height+dz)
            # Upright and bearing support, recessed inside the disc.
            rod(node(-.078,0,-.117),node(-.082,0,.109),.029,S,11)
            rod(node(-.095,0,0),node(-.009,0,0),.05,B,16)
            for k in both:
                collar=node(-.078,0,.102*k)
                ell(collar,(.031,.031,.029),S,n=12,k=5)
                for side in both:
                    anchor=(s*.491,axle+side*(.126 if k>0 else .15),height+k*.128)
                    rod(collar,anchor,.012 if k>0 else .015,C,10)
            if front:
                rod((s*.49,axle-.071,height-.039),node(-.059,-.061,-.032),.009,S,9)
                rod(node(-.059,-.064,-.032),node(-.082,0,-.028),.012,S,9)
            else:
                rod((s*.484,axle,height+.018),node(-.06,0,0),.018,S,12)
                for j in range(5):
                    disk(node(-.102-.012*j,0,0),.039-.002*j,.013,B,14,'x')
        # Flat undertray and sill with separate upper and lower radii.
        joint('Exterior')
        rows=[]
        for y,w0 in [(-.879,.988),(-.838,1.006),(-.467,.991),(.164,.994),(.726,1.014),(.888,1.009)]:
            rows.append([(s*x,y,z) for x,z in [(w0-.164,.131),(w0-.027,.13),
                        (w0-.012,.109),(w0,.082),(w0+.003,.058),(w0,.047),
                        (w0-.018,.043),(w0-.318,.046)]])
        grid(rows,L,True,True,s<0)
        tube([(s*x,y,.053,.009) for y,x in [(-.886,.988),(-.832,1.008),
              (-.46,.995),(.23,.995),(.768,1.014),(.895,1.006)]],0,C,9,6,aspect=.87)
        tube([(s*x,y,.069) for y,x in [(-.875,.99),(-.826,1.004),
              (-.45,.997),(.215,.999),(.749,1.012),(.879,1.006)]],.004,Y,8,6)
        use('Coachwork')
    block((0,-.073,.085),(1.334,4.212,.071),C,b=.029,k=4)
    block((0,-.081,.14),(1.028,3.994,.167),B,b=.062,k=5)

def gtDoor(s):
    joint('Exterior')
    def wrap(rows,depth,m,flip=False):
        # Return all four edges through the underlying skin. Use distinct
        # normals at the crease so a close, grazing view shows a dark reveal.
        grid(rows,m,reverse=flip)
        delta=V((-s*depth,0,0))
        perimeter=rows[0]+[r[-1] for r in rows[1:]]+rows[-1][-2::-1]+[r[0] for r in rows[-2:0:-1]]
        grid([[p+delta for p in perimeter],perimeter],C,True,reverse=flip)
    # Door seam and the hidden pull handle below the rising beltline.
    seam=[(.292,.855),(.332,.823),(.355,.747),(.358,.509),(.346,.393),(.309,.373),
          (-.215,.39),(-.593,.435),(-.748,.495),(-.82,.629),(-.841,.785),(-.78,.881)]
    def shell(y,z,d=.002):
        shoulder=gtSection(y)[3]
        if z<=shoulder:return gtSide(s,y,z,d)
        lo=.855;hi=1
        for j in range(9):
            mid=(lo+hi)*.5
            if gtHeight(mid,y)>z:lo=mid
            else:hi=mid
        return gtDeck(s*lo,y,d)
    tube([shell(y,z) for y,z in spline(seam,8)],.0036,B,8)
    def ellipse(y,z,r,h,d):
        return [shell(y+r*cos(t*pi/20),z+h*sin(t*pi/20),d) for t in range(40)]
    grid([ellipse(-.548,.769,.11*i/6,.031*i/6,.005) for i in range(1,7)],B,True,True,s>0)
    tube([shell(y,z,.009) for y,z in [(-.63,.762),(-.584,.775),(-.497,.775),(-.459,.765)]],.0085,C,11,5)
    tube([shell(y,z,.015) for y,z in [(-.596,.778),(-.511,.779),(-.472,.772)]],.0021,S,7,3)
    # The opening nearly reaches the door. The upper and lower edges
    # sweep aft independently, leaving a small painted radius at the sill.
    rows=[]
    for j in range(41):
        t=j/40
        z=.291+.383*t
        _,trail=gtVent(z)
        # Blend the bounding curves in door coordinates, then project
        # onto the actual undercut. Keep the corners rounded in section.
        row=[]
        for k in range(26):
            u=k/25
            h=z-.064*t**3*(1-u)**1.55+.013*(1-t)**3*u**2
            y=mix(gtVent(h)[0],trail,u)
            row.append(gtSide(s,y,h,.008))
        rows.append(row)
    wrap(rows,.021,B,s>0)
    tube([r[0] for r in rows],.005,C,9)
    tube(rows[-1],.004,C,9)
    for j in range(3):
        r=rows[18+6*j]
        tube([p+V((.005*s,0,.002)) for p in r[2:]],.0037,C,8,aspect=1.81)
    # Sill slot, gills and oval exhaust outlet terminate ahead of the rear wheel.
    def slot(y,z,d):return gtSide(s,y,z,d)
    rows=[]
    for j in range(15):
        t=j/14
        rows.append([slot(.543+.078*t-k*.692/28,.142+t*.103,.008) for k in range(29)])
    wrap(rows,.021,C,s>0)
    for i in range(5):
        y=.548-.087*i
        gill=[]
        for j in range(9):
            t=j/8
            d=.012+.013*sin(pi*t)
            gill.append([slot(y+.083*t-a,.14+.106*t,o) for a,o in [
                (.002,.002),(0,d-.004),(.002,d),(.006,d+.001),(.023,d-.003),(.026,.001)]])
        grid(gill,L,True,True,s>0)
    def out(d,w,h):
        return [slot(-.205+w*cos(i*pi/20),.197+h*sin(i*pi/20),d) for i in range(40)]
    flange=out(.049,.076,.043)
    lip=out(.067,.061,.037)
    grid([out(-.014,.088,.054),out(.009,.087,.054),out(.038,.081,.048),flange],C,True)
    grid([flange,out(.062,.07,.042),lip],'Brake',True)
    grid([lip,out(.053,.057,.031),out(.006,.054,.029),out(.005,.0001,.0001)],B,True)
    # Rear brake scoop. A stepped throat stops short of the arch opening.
    wrap([[slot(-.804+.076*t+u*.142,.159+t*.126,.007+.012*sin(u*pi)) for u in (j/12 for j in range(13))]
          for t in (j/8 for j in range(9))],.025,C,s<0)
    for z in [.205,.24]:
        tube([slot(y,z,.021) for y in [-.745,-.717,-.676]],.005,B,7,4)

def gtHood(s):
    # The clip joint, vents and quarter-turn pin heads are also visible
    # over the cockpit cowl in first person.
    use('Coachwork')
    path=[(.762,.419),(.735,.535),(.746,1.19),(.708,1.692),(.671,1.932),
          (.593,2.017),(.497,2.044),(.263,2.052),(0,2.057)]
    tube([gtDeck(s*u,y,.003) for u,y in spline(path,9)],.0021,B,8)
    tube([gtDeck(s*u,y,.003) for u,y in spline([(.306,.906),(.334,1.232),
          (.346,1.576),(.291,1.819),(.204,1.852),(.0,1.857)],8)],.0033,C,7)
    grid([[gtDeck(s*u,1.72+.078*v,.004) for u in (j*.307/18 for j in range(19))]
          for v in (i/9 for i in range(10))],B,reverse=s<0)
    for i in range(3):
        tube([gtDeck(s*.298*j/21,1.721+.027*i,.011) for j in range(22)],.004,C,7)
    # The louvres follow the fender crown. They end before the headlamp.
    louvres=[(.78,1.108),(.804,1.205),(.923,1.325),(.939,1.38),(.926,1.514),
             (.906,1.578),(.789,1.497),(.77,1.329)]
    outline=spline(louvres,5,True)[:-1]
    grid([[gtDeck(s*mix(.842,u,i/8),mix(1.371,y,i/8),.005) for u,y in outline]
          for i in range(1,9)],C,True,False,s<0)
    for i in range(6):
        y=1.222+.051*i
        line=[gtDeck(s*(.782+.142*t),y+.076*t,.007+.012*sin(pi*t)) for t in (j/13 for j in range(14))]
        tube(line,.0065,B,9,aspect=1.41)
        tube([p+V((0,.005,.004)) for p in line],.0023,S,7)
    for u,y in [(.57,1.758),(.65,.68)]:
        p=gtDeck(s*u,y,.003)
        disk(p,.026,.009,C,20,'z')
        disk(p+V((0,0,.006)),.016,.005,S,17,'z')
        rod(p+V((-.008,0,.009)),p+V((.008,0,.009)),.0023,B,6)

def gtMirrors():
    use('Coachwork')
    for s in both:
        # Mounted at the foot of the door glass, aft of the A-pillar.
        tube([(s*.776,.126,.852,.026),(s*.811,.093,.861,.022),
              (s*.863,.033,.886,.015),(s*.907,.016,.91,.022)],.018,C,12,4)
        skin([(-.065,s*.919,.927,.086,.04),(-.053,s*.917,.928,.098,.047),
              (.003,s*.919,.931,.097,.046),(.046,s*.914,.925,.081,.031),
              (.071,s*.912,.918,.042,.013)],L,32,4,.61)
        block((s*.916,-.068,.927),(.187,.016,.076),B,b=.007,k=4)
        block((s*.915,-.082,.927),(.175,.007,.069),'Mirror',(0,0,-s*.084),b=.003,k=5)
        tube([(s*.821,-.027,.92),(s*.846,.047,.933),(s*.916,.069,.938),
              (s*.992,.045,.919),(s*1.014,-.032,.914)],.004,Y,8,4)
