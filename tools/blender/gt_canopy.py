"""Low fastback greenhouse and external glazing for the GT."""
def gtCanopy():
    joint('Exterior')
    # Centre station, top Z, shoulder Y, roof half width, roof radius
    # drop, half width to beltline, edge height, window daylight.
    # The sharply raked screen and gently rolled roof do not have the
    # same width or curvature as the quarter windows.
    controls=[
        (.589,.808,.362,.789,-.011,.812,.804,.0),
        (.479,.871,.287,.758,.013,.809,.826,.0),
        (.265,1.009,.098,.715,.036,.814,.848,.58),
        (.013,1.134,-.131,.673,.049,.815,.855,.88),
        (-.151,1.19,-.293,.646,.052,.816,.86,.975),
        (-.247,1.213,-.4,.643,.054,.815,.864,1),
        (-.393,1.231,-.511,.641,.055,.812,.867,1),
        (-.647,1.238,-.688,.638,.055,.814,.873,1),
        (-.849,1.226,-.833,.633,.056,.818,.885,1),
        (-.965,1.205,-.932,.627,.052,.821,.892,.999),
        (-1.123,1.168,-1.05,.619,.05,.827,.894,.995),
        (-1.328,1.094,-1.221,.602,.042,.828,.901,.946),
        (-1.54,1.005,-1.402,.589,.034,.827,.899,.58),
        (-1.701,.924,-1.553,.581,.022,.811,.877,.007),
        (-1.866,.831,-1.737,.584,.007,.805,.835,.0)
    ]
    n=7
    points=spline(controls,n)
    def top(q,u,d=0):
        y,z,b,a,h,_,_,_=q
        return V((a*u,mix(y,b,u*u),z-h*(.28*u**2+.72*u**4)+d))
    def rail(s,q,v,d=0):
        y,z,b,a,h,w,g,cut=q
        apex=top(q,s)
        sill=V((s*w,b,g-.033))
        bow=V((s*(.016+.016*cut),0,.010*cut))
        return sill.lerp(apex,v)+sin(pi*v)*bow+V((s*d,0,0))
    def sash(q):
        # Keep a painted reveal around the entire side glass, including
        # the diminishing strip under the rear quarter.
        sc,cut=min(1.0,max(0.,q[-1])),max(.0004,q[1]-q[4]-q[6]+.033)
        lo=mix(.24,min(.44,.039/cut),sc)
        hi=mix(.26,max(.47,1-.032/cut),sc)
        return lo,hi
    # Three patches share the same curvature at their seams. The centre of
    # the cabin below the opaque roof is dark even in bright sky reflections.
    for first,last,m in [(0,5,'Window'),(5,9,L),(9,14,'Window')]:
        grid([[top(q,i/26) for i in range(-26,27)] for q in points[first*n:last*n+1]],m,reverse=True)
    for i in [1,5,9,14]:
        tube([top(points[n*i],j/26,.003) for j in range(-26,27)],.006,C,9)
    for s in both:
        tube([top(q,s) for q in points],.021,L,12,aspect=.932)
        for first,last in [(0,5),(9,14)]:
            tube([top(q,.961*s,.003) for q in points[n*first:n*last+1]],.009,B,9)
        for kind in ['lower','opening','upper']:
            rows=[]
            for q in points:
                lo,hi=sash(q)
                start,end={'lower':(0,lo),'opening':(lo,hi),'upper':(hi,1)}[kind]
                rows.append([rail(s,q,mix(start,end,j/7)) for j in range(8)])
            if kind=='opening':
                for start,end,m in [(0,n+2,L),(n+2,n*13-1,'Window'),(n*13-1,n*14,L)]:
                    grid(rows[start:end+1],m,reverse=s>0)
                for j in [0,7]:
                    tube([r[j] for r in rows[n+1:n*13]],.0084,B,9)
                # The short divider rakes aft into the roof. Interpolate
                # along the glass so the bright edge has no stair steps.
                c=[]
                for j in range(13):
                    u=n*8-2+5.4*j/12
                    q=[mix(x,y,u-int(u)) for x,y in zip(points[int(u)],points[int(u)+1])]
                    lo,hi=sash(q)
                    c.append(rail(s,q,mix(lo,hi,j/12),.003))
                tube(c,.018,C,12,aspect=1.14)
                tube([v+V((s*.009,.017,0)) for v in c],.003,S,7)
                for j in range(n*2,n*12,5):
                    disk(rows[j][0]+V((s*.005,0,.009)),.0032,.004,S,8)
            else:
                grid(rows,L,reverse=s>0)
        # The oval service cover follows the slope of the quarter window.
        def port(t,r,d):
            a=1.115+r*(.121*cos(t)+.023*sin(t))
            h=1.006+r*(.061*sin(t)-.04*cos(t))
            q=points[62]
            for p,b in zip(points,points[1:]):
                if p[2]>=-a>=b[2]:
                    q=[mix(x,y,remap(-a,p[2],b[2])) for x,y in zip(p,b)]
                    break
            v=(h-q[6]+.026)/(q[1]-q[4]-q[6]+.033)
            return rail(s,q,v,d)
        grid([[port(i*TAU/36,r,d) for i in range(36)] for r,d in
              [(1,.001),(.95,.005),(.8,.008),(.54,.009),(.01,.01)]],C,True)
        tube([port(i*TAU/36,.95,.007) for i in range(37)],.003,B,7)
        tube([port(i*TAU/36,.823,.01) for i in range(37)],.0019,S,7)
        for i in range(10):disk(port(i*TAU/10,.729,.01),.0035,.004,S,9)
        # Folded cage and seat bulkhead are seen through both windows.
        tube([(s*.711,.259,.808),(s*.686,-.07,1.014),(s*.587,-.42,1.149),
              (s*.566,-.814,1.144),(s*.568,-1.019,1.105),
              (s*.655,-1.443,.831)],.026,S,12,5)
        rod((s*.631,-.94,.75),(-s*.566,-1.011,1.121),.023,S,12)
        rod((s*.638,-.892,.693),(s*.572,-.904,1.106),.025,C,10)
        tube([(s*.684,.249,.824),(s*.445,.41,.831),(0,.467,.844)],.026,'Alcantara',12,6)
    rod((-.558,-.405,1.135),(.558,-.405,1.135),.027,S,12)
    # The diagonal braces and gussets between the roof and forward
    # tunnel are visible behind the windscreen from outside the car.
    for s in both:
        tube([(s*.595,-.976,1.118),(s*.445,-.905,1.06),
              (s*.122,-.785,.868),(s*.04,-.721,.781)],.024,S,14,3)
        tube([(s*.672,.24,.829),(s*.642,.08,.935),(s*.582,-.246,1.103),
              (s*.505,-.413,1.12)],.021,S,12,5)
        rod((s*.54,-.423,1.109),(s*.249,-.416,1.118),.033,'Alcantara',15)
        rod((s*.643,-.647,.787),(s*.573,-.395,1.11),.015,S,12)
    # A dark dash roll and low instrument hood mask the bare bulkhead.
    tube([(x,.198-.08*x*x,.808-.065*x*x) for x in
         [-.699,-.52,-.26,0,.26,.52,.699]],.055,'Alcantara',14,4,aspect=.61)
    ell((eyex,.108,.84),(.232,.163,.068),C,power=.68)
    # Visor band and a fitted flexible single-arm wiper. Use the same
    # physical sweep as the windscreen so they remain flush on a high view.
    first=n*3+1;last=n*5
    grid([[top(q,j/30,.005) for j in range(-30,31)] for q in points[first:last+1]],C,reverse=True)
    tube([top(points[first],j/30,.006) for j in range(-30,31)],.0043,Y,8)
    vv,_,_=parts.setdefault(('Exterior',P),([],[],[]))
    start=len(vv)
    label('S M A R T R A C E',(0,0,0),.129,P,(0,0,0),1.06)
    for j in range(start,len(vv)):
        x,y,z=vv[j]
        u=-x/.653
        t=min(last-.001,max(float(first),mix(first,last,.52)+y*52))
        i=int(t)
        vv[j]=tuple(top(points[i],u,.012).lerp(top(points[i+1],u,.012),t-i))
    # Replace the windscreen centre at the bottom with a narrow black trim.
    grid([[top(q,j/24,.0035) for j in range(-24,25)] for q in points[:6]],B,reverse=True)
    use('Coachwork')
    def blade(i,u):return top(points[i],u,.011)
    # Park the blade against the passenger side. Both optical paths can
    # now see the vanishing point through the same physical glazing.
    def parked(i):return blade(i,.216+.019*i)
    tube([parked(i) for i in range(4,24)],.0065,C,8,aspect=1.36)
    tube([blade(5,.206),blade(8,.288),blade(11,.373),parked(15)],.009,B,8,3)
    disk(parked(15),.012,.015,S,12,'z')
    disk(blade(5,.206),.016,.013,S,12,'z')
    joint('Exterior')
    # A second dark, recessed liner under the roof prevents the glossy
    # exterior lacquer from showing through the opposite side of the car.
    grid([[top(q,j/14,-.019) for j in range(-14,15)] for q in points[5*n:9*n+1]],'Alcantara')
    # Two flush tow/identity lights at the roof trailing edge.
    for s in both:
        tube([top(points[9*n],s*u,.006) for u in [.254,.34,.43,.546]],.005,'Ruby',8)
