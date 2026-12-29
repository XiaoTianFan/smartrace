"""Five-door cup car. All dimensions in metres relative to axle midpoint.
The sill, bumper ends and wheel openings share the same section functions.
"""
from bisect import bisect_left
from functools import lru_cache

cpFront=A+.830
cpRear=-A-.641
cpSill=.106
cpRad=.342
# Y, half beam, deck centre, shoulder height, waist crease. The C-pillar
# lands above the rear axle and the short bonnet falls rapidly to the grille.
cpStations=[
    (cpRear,.846,.921,.874,.784),(-1.817,.875,.960,.942,.813),
    (-1.613,.887,.982,.973,.857),(-1.365,.898,.989,.991,.885),
    (-1.101,.891,.968,.967,.877),(-.87,.875,.933,.922,.831),
    (-.517,.864,.917,.892,.781),(-.131,.861,.898,.868,.743),
    (.202,.864,.872,.851,.719),(.522,.874,.853,.838,.707),
    (.788,.887,.857,.827,.701),(.965,.892,.869,.817,.696),
    (1.156,.898,.855,.805,.697),(1.363,.897,.825,.787,.691),
    (1.587,.887,.783,.753,.671),(1.824,.877,.722,.708,.638),
    (1.976,.868,.673,.681,.605),(2.066,.860,.639,.666,.576),
    (cpFront,.854,.613,.646,.55)]
cpLoft=spline(cpStations,9)
cpLevels=[p[0] for p in cpLoft]
@lru_cache(maxsize=3072)
def cpSection(y):
    j=max(1,min(len(cpLoft)-1,bisect_left(cpLevels,y)))
    a,b=cpLoft[j-1:j+1]
    return tuple(mix(p,q,remap(y,a[0],b[0])) for p,q in zip(a[1:],b[1:]))

def cpSweep(t,y,z):
    u=abs(t)
    if y>1.705:
        # The soft curvature in plan tightens just outside the lamp.
        roll=.044*smooth(remap(z,.41,.65))+.042*smooth(remap(z,.27,.105))
        roll+=.017*(1-smooth(remap(z,.406,.498)))
        return y-(.134*u*u+.074*u**5+.157*u**13+roll*(1-.91*u**6))*remap(y,1.705,cpFront)
    if y<-1.662:
        roll=.068*smooth(remap(z,.487,.931))+.070*smooth(remap(z,.275,.101))
        roll+=.016*(1-smooth(remap(z,.344,.412)))
        return y+(.089*u*u+.048*u**5+.11*u**13+roll*(1-.90*u**6))*remap(y,-1.662,cpRear)
    return y

def cpDeck(u,y):
    b,h,sh,_=cpSection(y)
    t=abs(u)
    z=mix(h-.027*t*t,sh+.039,smooth(remap(t,.46,.79)))
    z-=.017*exp(-((t-.608)/.11)**2)*smooth(remap(y,.955,1.471))
    z=mix(z,sh,1-sqrt(max(0,1-remap(t,.807,1)**2)))
    return V((u*b,cpSweep(t,y,z),z))

def cpArch(y):
    d=abs(abs(y)-A)
    if d<cpRad:return R+sqrt(max(0,cpRad**2-d*d))
    return mix(R,cpSill,smooth(remap(d,cpRad,cpRad+.049)))

def cpTuck(y,z):
    # The valances roll under towards the road. Preserve tyre clearance.
    nose=smooth(remap(y,1.668,1.984))
    rear=smooth(remap(y,-1.693,-1.85))
    under=1-smooth(remap(z,.055,.342))
    return (nose+rear)*(.05*under+.012*sin(pi*remap(z,.338,.637))**2)

def cpSide(s,y,z,d=0):
    b,_,sh,crease=cpSection(y)
    arc=exp(-((abs(y)-A)/.472)**4)
    fold=smooth(remap(y,-1.52,-.652))*smooth(remap(y,1.226,.735))
    a=remap(z,cpArch(y),sh)
    # Two subtle changes of curvature catch the light along both doors.
    r=.028*fold*exp(-((z-.35)/.126)**2)+.007*fold*exp(-((z-crease+.03)/.052)**2)
    r+=.012*(1-arc)*exp(-((z-.165)/.064)**2)
    b-=r*min(1,11*a)*min(1,12*(1-a))
    b-=.018*(1-arc)*sin(pi*a*.91)**2
    b-=.007*arc*sin(pi*a)**2
    return V((s*(b+d-cpTuck(y,z)),cpSweep(1,y,z),z))

def cpSeam(s,points,r=.0032,m=B,d=.0022):
    tube([cpSide(s,y,z,d) for y,z in spline(points,8)],r,m,7)

def saloon():
    ys=sorted(set([round(mix(cpRear,cpFront,i/121),7) for i in range(1,121)]+[cpRear,cpFront,.944,1.046,-1.838]+
               [k*A+cpRad*sin(i*pi/56) for i in range(-28,29) for k in both]+
               [k*A+sign*(cpRad+.007*i) for i in range(1,8) for sign in both for k in both]))
    # Left and right skins share exact row boundaries with both bumpers.
    for s in both:
        rows=[]
        for y in ys:
            lower=cpArch(y)
            sh=cpSection(y)[2]
            row=[cpDeck(s*sin(i*pi/46),y) for i in range(24)]
            row.extend(cpSide(s,y,mix(sh,lower,j/22)) for j in range(1,23))
            rows.append(row)
        joint('Exterior')
        grid([row[16:] for row in rows],L,reverse=s<0)
        # Separate the parcel shelf, plenum and dash from the painted skin.
        # No deck panel passes through the driver or the interior.
        for lo,hi in [(cpRear,-1.838),(1.046,cpFront)]:
            grid([row[:17] for y,row in zip(ys,rows) if lo<=y<=hi],L,reverse=s<0)
        for lo,hi,crown,end in [(-1.838,-.86,-1.79,-1.556),(.721,1.046,1.046,.864)]:
            # Return the hood and parcel shelf to the curve of the glass.
            # Following the lower gasket removes the dark corner patches.
            def collar(t,inner):
                row=[]
                for j in range(17):
                    u=sin(j*pi/46)
                    split=mix(crown,end,(u/.89)**2)
                    y=mix(lo,split,t) if inner else mix(split,hi,t)
                    row.append(cpDeck(s*u,y))
                return row
            grid([collar(j/11,True) for j in range(12)],B if lo>0 else L,reverse=s<0)
            grid([collar(j/11,False) for j in range(12)],L if lo>0 else B,reverse=s<0)
        joint('Interior')
        grid([row for row in rows if row[0].y>=.944],L,reverse=s<0)
        use('Coachwork')
        # A rolled outer lip, dark inner return and contoured wheel wells.
        for sign in both:
            lip=[];liner=[]
            for y in ys:
                if abs(y-sign*A)>cpRad+.051:continue
                z=cpArch(y)
                h=smooth(remap(z,.104,.205))
                p=cpSide(s,y,z+.001)
                lip.append([cpSide(s,y,z+dz*h+.0003,b*h)
                            for b,dz in [(-.006,.0),(.002,.002),(.004,.007),(.001,.017),(-.001,.031)]])
                liner.append([p,p-V((s*.039,0,.001)),p-V((s*.203,0,.007)),p-V((s*.268,0,.034))])
            grid(lip,L,reverse=s>0)
            grid(liner,B,reverse=s<0)
        # Lower rocker and shallow black door trim run between the arches.
        ends=(-A+cpRad+.049,A-cpRad-.049)
        grid([[cpSide(s,y,z,d) for z,d in [(.162,-.002),(.139,.006),(.096,.003),
                 (.091,-.013),(.095,-.135)]] for y in [mix(*ends,i/51) for i in range(52)]],L,reverse=s<0)
        trim=[(-.85,.252,.003),(-.723,.223,.034),(-.466,.215,.033),
              (.225,.219,.026),(.676,.205,.015),(.888,.184,.001)]
        band=spline(trim,8)
        grid([[cpSide(s,y,h+v*r,.004+.003*(1-v*v)) for v in [-1,-.56,0,.76,1]]
              for y,h,r in band],C,reverse=s>0)
        tube([cpSide(s,y,h+r,.006) for y,h,r in band],.002,S,6)
        # Door reveals follow the pressed shell up to the curved waistline.
        for line in [[(.892,.149),(.899,.273),(.868,.545),(.832,.773),(.810,.82)],
                     [(-.165,.142),(-.181,.31),(-.222,.612),(-.31,.875)],
                     [(-.735,.148),(-.834,.248),(-1.005,.497),(-1.196,.688),(-1.235,.814),(-1.166,.958)]]:
            cpSeam(s,line,.0025)
        cpSeam(s,[(-.725,.152),(-.296,.146),(.28,.144),(.874,.149)],.0026)
        cpSeam(s,[(1.717,.587),(1.772,.572),(1.845,.569)],.0025)
        cpSeam(s,[(-1.649,.692),(-1.724,.687),(-1.873,.677)],.0025)
        cpSeam(s,[(-1.474,.824),(-1.126,.841),(-.684,.795),(-.183,.736),(.479,.708),(.864,.682)],.0018,L,.003)
        # Front pull handle and its inset. Rear pulls sit in the quarter glass.
        p=cpSide(s,-.097,.706)
        ell(p,(.007,.123,.035),C,n=28,k=9,power=.86)
        ell(p+V((s*.012,0,.007)),(.022,.116,.021),L,n=30,k=8,power=.51)
        disk(p+V((s*.032,-.074,.005)),.005,.005,B,12)
        # Hood parting lines, flush bonnet catches and tiny wing repeater.
        for t in [.66,.669]:
            path=[cpDeck(s*mix(t+.087,t,j/44),mix(1.036,cpFront-.02,j/44)) for j in range(45)]
            tube([p+V((0,0,.001)) for p in path],.0022,B if t==.66 else L,6)
        p=cpDeck(s*.57,1.712)
        disk(p,.022,.008,C,24,'z')
        ring(p+V((0,0,.004)),.016,.0017,M,20,6,'z')
        block(p+V((0,0,.005)),(.015,.006,.006),S,b=.001)
        p=cpSide(s,.949,.715,.004)
        ell(p,(.006,.061,.016),S,n=18,k=8)
        ell(p+V((s*.005,0,.002)),(.004,.053,.007),P,n=18,k=7)
    block((0,0,.107),(1.416,3.535,.044),B,b=.017)
    cupEnds()
    canopy()
    cupMirrors()
    closed_interior(.969)
