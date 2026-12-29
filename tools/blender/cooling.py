"""Sculpted Formula engine shoulders, cooling exits and slotted covers.

Aft distance, half-width and height in metres. The crown, side and
undercut on each side share a periodic perimeter. The outlet, hinge
and opening edges keep that parameterisation so the gaps survive export.
"""
def cooling_shoulder(s):
    controls=[
      (-.07,[(.045,.72),(.109,.729),(.146,.726),(.192,.704),
             (.213,.679),(.236,.649),(.25,.61),(.246,.56),
             (.23,.501),(.212,.45),(.199,.396),(.17,.33),
             (.109,.339),(.056,.421),(.026,.588),(.022,.666)]),
      (.18,[(.061,.78),(.125,.79),(.175,.787),(.213,.775),
            (.252,.751),(.274,.722),(.288,.677),(.286,.617),
            (.271,.556),(.257,.487),(.242,.417),(.18,.367),
            (.111,.381),(.058,.468),(.03,.628),(.028,.722)]),
      (.42,[(.061,.782),(.132,.792),(.174,.796),(.213,.795),
            (.252,.787),(.276,.764),(.289,.723),(.286,.671),
            (.256,.616),(.248,.541),(.244,.424),(.18,.355),
            (.098,.354),(.056,.465),(.031,.626),(.021,.736)]),
      (.71,[(.058,.73),(.124,.738),(.162,.751),(.202,.757),
            (.244,.75),(.269,.738),(.281,.707),(.28,.664),
            (.253,.623),(.238,.581),(.213,.436),(.161,.35),
            (.079,.339),(.048,.47),(.024,.595),(.023,.682)]),
      (1.04,[(.053,.67),(.108,.676),(.145,.698),(.186,.714),
             (.224,.714),(.258,.699),(.278,.666),(.279,.632),
             (.263,.602),(.23,.573),(.184,.468),(.142,.359),
             (.072,.348),(.042,.444),(.019,.575),(.024,.644)]),
      (1.32,[(.051,.624),(.091,.632),(.123,.655),(.165,.68),
             (.212,.687),(.249,.677),(.276,.649),(.284,.613),
             (.278,.577),(.25,.549),(.199,.514),(.147,.414),
             (.089,.392),(.054,.411),(.032,.528),(.027,.598)]),
      (1.591,[(.052,.586),(.084,.594),(.116,.623),(.157,.659),
              (.207,.67),(.246,.652),(.27,.621),(.281,.583),
              (.279,.541),(.255,.507),(.205,.475),(.144,.454),
              (.094,.445),(.064,.465),(.047,.523),(.043,.566)]),
      (1.78,[(.066,.566),(.091,.575),(.11,.605),(.148,.637),
             (.194,.648),(.227,.638),(.256,.606),(.27,.565),
             (.271,.521),(.254,.473),(.213,.451),(.154,.443),
             (.106,.441),(.074,.463),(.058,.507),(.055,.551)]),
      (1.932,[(.071,.557),(.091,.561),(.111,.579),(.142,.615),
              (.178,.63),(.215,.621),(.245,.593),(.261,.554),
              (.264,.504),(.256,.461),(.219,.44),(.158,.435),
              (.111,.434),(.084,.445),(.071,.485),(.064,.534)])]
    # Loft each control line with a cubic. Precise distances along the top
    # make the edges of neighbouring slots coincide, including at the tips.
    stations=spline([(d,*(v for p in row for v in p)) for d,row in controls],16)
    def section(d):
        j=next((i for i,p in enumerate(stations) if p[0]>d),len(stations)-1)
        a,b=stations[j-1:j+1]
        t=remap(d,a[0],b[0])
        polygon=[(mix(a[k],b[k],t),mix(a[k+1],b[k+1],t)) for k in range(1,len(a),2)]
        # The hot outlet recedes towards the bottom edge. Taper this rake
        # to zero before the nearest wishbone pickup.
        return [V((s*x,-d+(.539-z)*.175*smooth(remap(d,1.63,1.932)),z))
                for x,z in spline(polygon,4,True)[:-1]]
    def sweep(d0,d1,n,cap=False):
        rows=[section(mix(d0,d1,i/n)) for i in range(n+1)]
        grid(rows,L,True,False,s>0)
        if cap:
            edge=rows[0]
            face=tuple(range(len(edge)))
            mesh(edge,[face if s>0 else face[::-1]],L)
        return rows[-1]
    start,end=.423,1.116
    sweep(controls[0][0],start,13,True)

    # Every opening has a painted rolled leading edge, a thin exposed
    # carbon return, recessed walls and a deep shade. The flutes are part
    # of the loft itself, with no rods or overlaid markings above it.
    n=14
    for i in range(n):
        x0=8+(1 if i==0 else 0)
        x1=21-(1 if i>=12 else 0)
        a,b=mix(start,end,i/n),mix(start,end,(i+1)/n)
        spans=[(0,0),(.14,0),(.37,.0024),(.57,.0063),(.63,.0068),
               (.675,.0062),(.691,.0047),(.69,.0021),(.634,-.005),
               (.57,-.018),(.836,-.019),(.856,-.009),(.892,-.003),
               (.923,-.0006),(.959,0),(1,0)]
        # A stationary edge at the back of the lip closes each side wall.
        flange=[0,.14,.37,.57,.63,.675,.691,.691,.691,.691,.836,.856,.892,.923,.959,1]
        outside=[section(mix(a,b,t)) for t in dict.fromkeys(flange)]
        grid([r[x1:]+r[:x0+1] for r in outside],L,reverse=s>0)
        patch=[]
        for k,(u,dz) in enumerate(spans):
            sec=section(mix(a,b,u))
            line=[]
            for j in range(x0,x1+1):
                q=remap(j,x0,x1)
                amount=min(1,min(q,1-q)*6.8)
                du=sec[(j+1)%len(sec)]-sec[j-1]
                nrm=V((-s*du.z,0,s*du.x)).normalized()
                p=sec[j]+nrm*dz*amount
                p.y=mix(-mix(a,b,flange[k]),p.y,amount)
                line.append(p)
            patch.append(line)
        for begin,finish,material in [(0,4,L),(4,8,C),(8,12,B),(12,14,C),(14,15,L)]:
            grid(patch[begin:finish+1],material,reverse=s>0)

    # Fold the paint around the open lip. Black lining follows the same
    # profile down the throat, concealing the back face from oblique views.
    edge=sweep(end,controls[-1][0],24)
    def throat(distance,scale):
        return [(s*.169+(p.x-s*.169)*scale,p.y+distance,.524+(p.z-.524)*scale) for p in edge]
    grid([edge,throat(-.0023,.997),throat(-.003,.985),throat(-.0028,.976)],L,True,False,s>0)
    grid([throat(-.0028,.976),throat(.001,.964),throat(.007,.957),throat(.019,.95)],C,True,False,s>0)
    dark=[throat(.019,.95),throat(.059,.928),throat(.123,.895),throat(.18,.79)]
    grid(dark,B,True,False,s>0)
    face=tuple(range(len(edge)))
    mesh(dark[-1],[face[::-1] if s>0 else face],B)

def trim_band(s,rows,pattern,m,reverse):
    """Trace a body accent in fractional vertex columns of the original
    loft. A side projection can jump across the valley between the top
    cover and its cooling ducts, tearing the stripe at a grazing angle."""
    controls=spline(pattern,10)
    lines=[]
    for section in rows:
        y=section[0][1]
        if y<controls[0][0] or y>controls[-1][0]:continue
        k=next(k for k,p in enumerate(controls) if p[0]>=y)
        a,b=controls[max(0,k-1)],controls[k]
        t=remap(y,a[0],b[0]) if k else 0
        lo=mix(a[1],b[1],t);hi=max(mix(a[2],b[2],t),lo+.033)
        line=[]
        for j in range(10):
            q=mix(lo,hi,j/9)
            i=int(q)
            p=V(section[i]).lerp(V(section[i+1]),q-i)
            tangent=V(section[i+1])-V(section[i])
            n=V((-tangent.z,0,tangent.x)).normalized()
            if reverse:n=-n
            assert n.x*s>=0
            line.append(p+.0023*n)
        lines.append(line)
    assert len(lines)>4
    grid(lines,m,reverse=reverse)

def plenum(controls):
    # Use the same stations and circumferential resolution for paint and
    # metal. The sweep on the upper airbox stays clear of the access cover.
    skin(controls,L,72,10,.74)
    for s in both:
        rows=[[(s*w*sgn(cos(pi*j/36),.74),y,z+h*sgn(sin(pi*j/36),.74)) for j in range(19)]
              for y,x,z,w,h in spline(controls,10)]
        trim_band(s,rows,[(-1.529,8.36,8.45),(-1.418,6.48,9.36),
                    (-1.278,4.92,9.65),(-1.107,3.95,9.91),
                    (-.851,4.23,9.79),(-.673,6.66,10.48),
                    (-.488,8.06,10.43),(-.241,8.8,8.94)],Y,s>0)

def sidepod_paint(s,rows):
    trim_band(s,rows,[(-1.162,27.54,27.62),(-.912,28.02,29.5),(-.603,28.77,31.55),
                 (-.337,29.81,31.42),(-.105,30.16,31.59),(.241,30.66,31.65),
                 (.486,31.18,31.27)],Y,s<0)
    trim_band(s,rows,[(-.92,27.08,27.12),(-.612,27.89,28.26),
                 (-.36,29.02,29.42),(-.134,29.61,29.67)],P,s<0)
