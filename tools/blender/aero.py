"""Loft the single-seater's slotted wings, roll hoop and intake in body space.
The curves below are design stations (metres), independent of the physics.
Positive Y is the leading edge. The short radial section at each tip rolls up
into the endplate. This module uses the coachwork materials from cars.py.
"""

def blade(material, section, span, res=18, throat=0):
    # Cosine-spaced chord samples concentrate points at the nose. The sharp
    # trailing edge has a small physical thickness, avoiding coplanar faces.
    ranges=[(-span,-throat,res),(throat,span,res)] if throat else [(-span,span,res*2)]
    for lo,hi,count in ranges:
        rows=[]
        for i in range(count+1):
            x=mix(lo,hi,i/count)
            rows.append([section(x,.5-.5*cos(pi*n/13),sign)
                         for sign in [1,-1]
                         for n in (range(14) if sign>0 else range(13,0,-1))])
        grid(rows,material,True,True)

def foil(x,lead,chord,base,rise,u,sign,thickness,camber):
    h=(.297*sqrt(u)-.126*u-.352*u*u+.284*u**3-.101*u**4)*10
    if u==1:h=.075
    return (x,lead-u*chord,base+rise*u-4*camber*u*(1-u)+sign*thickness*h)

def endplate(x,outline,thickness,material,rad=.003):
    n=len(outline)
    verts=[(x+offset,y,z) for offset in [-thickness/2,thickness/2] for y,z in outline]
    faces=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    mesh(verts,faces,material,False,rad,3,True)

def wingFence(z):
    # Half-span along the ruled rear surface. Rack the lower half inwards
    # to meet the beam wing. The upper shoulder rolls into the fixed outer return.
    return .487+.113*smooth(remap(z,.322,.761))-.058*smooth(remap(z,.77,.927))

def aero():
    # The mainplane spans two metres. Sweep the nose and the outboard
    # portion independently to keep the wing clear of a steered tyre.
    def front(which):
        def section(x,u,sign):
            t=abs(x)/.974
            tip=smooth(remap(t,.68,1))
            peak=smooth(remap(t,.1,.53))
            # FIA 2023 Appendix 1, section 21. The slotted region drops
            # towards the shoulder of the tyre and curls up at the tip.
            # The bottom of the central section is above the nose skid.
            up=.027*peak-.047*tip+.02*t**11
            offset,chord,start,lift,gauge,camber=[
                (.0,.282,.159,.026,.011,.007),
                (.226,.16,.196,.035,.0082,.009),
                (.365,.155,.242,.036,.0065,.0065),
                (.498,.158,.294,.031,.006,.006)
            ][which]
            # The centre section reaches further forward than the two
            # endplates. Keep the leading edge under the diagonal defined
            # by XF=-1350 at the centre and XF=-975 at 975 mm half-span.
            lead=3.141-.377*t-.009*sin(pi*t)**2
            spread=1.019-.319*t**3+.014*sin(pi*t)**2
            height=.848+.13*peak-.508*tip
            return foil(x,lead-offset*spread,spread*chord,.159+up+(start-.159)*height,
                        lift*height,u,sign,gauge,camber)
        return section
    for i,m in enumerate([C,C,C,L]):
        section=front(i)
        blade(m,section,.974,40)
        for s in both:
            if i==3:
                # The lettering turns with the upper flap in plan and
                # follows its camber, including the shoulder roll-off.
                vertices=parts['Coachwork',P][0]
                start=len(vertices)
                label('A R C   L A B',(0,0,0),.108,P,(0,0,0),1.04)
                for k in range(start,len(vertices)):
                    x,y,z=vertices[k]
                    p=V(section(.578*s-x,.48+y/.2,1))
                    vertices[k]=tuple(p+V((0,.001,.003)))
            if i in [0,3]:
                contour=[V(section(s*(.089+.876*j/32),.02 if i==0 else .982,1))+V((0,0,.0025))
                         for j in range(33)]
                tube(contour,.003 if i==0 else .0063,P if i==0 else Y,9,1,aspect=.86)
            if i:
                for x in [.172,.471,.786,.917]:
                    a,b=V(front(i-1)(s*x,.966,1)),V(section(s*x,.158,-1))
                    rod(a,b,.0051,C,8)
                    disk(b,.005,.003,S,8,'z')
        if i==2:
            for s in both:
                for x in [.632,.82]:
                    a=V(section(x*s,.582,1))
                    tube([a,a+V((0,0,.037)),a+V((.018*s,-.021,.064))],.006,S,8,3)
    for s in both:
        # Narrow triangular foot, outwash slot and returning carbon lip.
        plate=[(2.767,.149),(2.742,.218),(2.705,.297),(2.648,.376),
               (2.559,.425),(2.434,.449),(2.314,.468),(2.301,.397),
               (2.306,.333),(2.311,.282),(2.333,.213),(2.321,.183),
               (2.313,.16),(2.347,.137),(2.614,.133),(2.742,.132)]
        endplate(s*.976,plate,.017,L,.004)
        tube([(s*.977,y,z) for y,z in plate[1:7]],.006,Y,10,5,aspect=1.52)
        tube([(s*.982,y,z) for y,z in plate[11:]+plate[:1]],.011,C,11,4,aspect=1.41)
        tube([(s*.982,2.661,.184,.003),(s*.987,2.524,.213,.012),
              (s*.986,2.412,.241,.011),(s*.978,2.314,.284,.003)],0,C,10,4,aspect=1.03)
        # Dark lower return and external dive plane below the race number.
        rows=[]
        for j in range(24):
            t=j/23
            y=mix(2.653,2.313,t)
            z=.205+.071*t*t
            rows.append([(s*x,y,z+h) for x,h in [(.981,.006),(.993,.003),
                         (.999,.0),(.994,-.006),(.981,-.012)]])
        grid(rows,C,True,True,s<0)
        for y,z in [(2.65,.248),(2.311,.393),(2.42,.158)]:
            disk((s*.984,y,z),.005,.003,S,10)
        # Small foot plates and end fences beneath the upper flaps.
        for x in [.88,.694]:
            p=front(0)(s*x,.72,-1)
            endplate(x*s,[(p[1]+.063,p[2]),(p[1]+.018,.122),
                           (p[1]-.063,.118),(p[1]-.16,.17)],.005,C,.001)
        for j in range(3):
            tube([(s*.985,2.582-.042*j,.235+.007*j),
                  (s*.985,2.559-.042*j,.212+.007*j)],.0032,P,8)

    # The curved upper rear wing spans 1.22 m. A short span beam wing
    # lives between the wheels and runs just above the diffuser throat.
    # Keep only the central 966 mm of the flap live. The two rolled
    # returns are fixed to the fences, separated by 3 mm bearing seams.
    # FIA 2025 Technical Regulations 3.10.1, 3.10.10 and Appendix 1 §28.
    halfFlap,tipStart=.483,.486
    pivot=V((0,-2.342,.924))
    def rear(which):
        def section(x,u,sign):
            t=abs(x)/.597
            turn=1-sqrt(max(.003,1-t**8))
            if which==0:
                # The leading shoulder rolls up more steeply than the
                # mating edge. The old two profiles intersected outboard.
                y,chord,z,rise,gauge,bow=(-1.954,.249,.681+.021*t*t+.061*turn,
                                          .119-.015*t*t-.055*turn,.016,.019)
            elif which==1:
                # Keep the slot at 10–13 mm closed, including the shoulder.
                # Taper into fixed end caps beyond the hinge rather than
                # twisting the moving blade into the upright.
                y,chord,z,rise,gauge,bow=(-2.164,.179,.8095+.007*t*t+.026*turn,
                                          .1125-.059*turn,.010,.016)
            else:
                y,chord,z,rise,gauge,bow=[
                    (-1.999,.264,.399,.093,.010,.009),
                    (-2.15,.165,.475,.065,.007,.008)
                ][which-2]
                z+=.007*t*t+.005*turn
                rise*=1-.32*turn
            _,p,h=foil(x,y-.011*t*t,chord*(1-.126*turn),z,rise,u,sign,gauge,bow)
            if which==1:return x,p,h
            bound=[.597,.597,.538,.527][which]
            return (x+(wingFence(h)-.003-bound)*(x/bound)**7,p,h)
        return section
    main,flap,beam,small=[rear(q) for q in range(4)]
    def fixedTip(x,u,sign):
        # Interpolate to the turning shoulder, end-capping both sides
        # independently. The exposed inboard face remains solid when open.
        q=remap(abs(x),tipStart,.597)
        _,y,h=flap(tipStart,u,sign)
        _,tail,height=flap(.597,u,sign)
        height-=.014*(1-u)
        return (math.copysign(mix(tipStart,wingFence(height)-.034,q),x),
                mix(y,tail,q),mix(h,height,q))
    def gurney(surface,lo,hi,count):
        # Cut this rolled strip in constant-X planes. A normal sweep of
        # the curving tips would carry the end caps into the moving seam.
        rows=[]
        for j in range(count+1):
            x,y,z=surface(mix(lo,hi,j/count),.992,1)
            rows.append([(x,y-.0082*sin(i*pi/4),z+.0064*cos(i*pi/4)) for i in range(8)])
        grid(rows,Y,True,True,hi<lo)
    for surface,m,half in [(main,C,.597),(beam,C,.538),(small,C,.527)]:
        # Split both beam planes at the exhaust. The 112 mm bore must
        # remain unobstructed all the way to its separate titanium lip.
        blade(m,surface,half,28,.077 if surface in (beam,small) else 0)
    blade(L,fixedTip,.597,6,tipStart)
    for s in both:
        # The beam wing consists of two separate elements. Bridge the
        # slot at four pickup points, leaving the rest of the gap open.
        endplate(s*.081,[(-1.993,.384),(-1.997,.422),(-2.143,.499),
                         (-2.313,.551),(-2.321,.525),(-2.253,.462),
                         (-2.124,.377)],.009,C,.0025)
        tube([(s*.08,-2.114,.357),(s*.081,-2.133,.402),(s*.084,-2.21,.455)],.011,C,10,3)
        for x in [.164,.451]:
            root=V(beam(x*s,.775,1))
            tip=V(small(x*s,.316,-1))
            tunnel=V((0,0,.005))
            tube([root-tunnel,root.lerp(tip,.54),tip+tunnel],.006,C,10,2,aspect=1.62)
            disk(tip+tunnel,.007,.004,S,10,'z')
    # Single centre pylon on the rear cover, clear of the two cooling
    # exits. An annular collar clears the bore and the titanium tailpipe.
    lathe((0,-2.061,.472),[(0,.0605),(0,.067),(.004,.071),
          (.016,.073),(.065,.075),(.102,.072),(.104,.061)],C,48,'y')
    endplate(0,[(-1.938,.514),(-1.907,.529),(-1.91,.592),(-1.952,.691),
                (-2.019,.708),(-2.09,.733),(-2.107,.715),(-2.059,.677),
                (-2.035,.544),(-2.015,.532)],.023,C,.0032)
    for s in both:
        # Each section of the end fence has a rounded leading edge and
        # a narrow return to the rear light. Two disjoint top edges keep
        # the through-slot between the DRS flap and the mainplane open.
        def panel(z,lead,tail):
            x=wingFence(z)
            return [V((s*(x+dx),mix(lead,tail,u),z)) for u,dx in [
               (.0,.0),(.008,.005),(.026,.009),(.068,.01),(.84,.01),
               (.965,.009),(.992,.006),(1,.0),(.989,-.006),(.948,-.009),
               (.204,-.009),(.045,-.008),(.011,-.005)]]
        edge=spline([(.35,-2.142,-2.279),(.356,-2.109,-2.357),
                     (.394,-2.053,-2.434),(.446,-2.025,-2.459),
                     (.541,-1.996,-2.46),(.664,-1.955,-2.46),
                     (.751,-1.933,-2.454),(.785,-1.951,-2.398),
                     (.799,-1.994,-2.348)],5)
        grid([panel(*q) for q in edge],C,True,True,s>0)
        # The inboard return only touches the end of the flap. Its trailing
        # corner flows up from the fence without capping the slot.
        upper=spline([(.787,-2.241,-2.375),(.802,-2.272,-2.344),
                      (.831,-2.304,-2.343),(.873,-2.302,-2.347),
                      (.896,-2.295,-2.351),(.913,-2.311,-2.35)],5)
        grid([panel(*q) for q in upper],C,True,True,s>0)
        tube([(s*wingFence(z),y+.001,z) for z,y,_ in edge],.0046,Y,9)
        tube([(s*wingFence(z),y-.001,z) for z,_,y in upper],.0044,P,9)
        for t in [.56,.94]:
            p=V(fixedTip(s*.597,t,1))
            tube([p,(s*wingFence(p.z),p.y,p.z),(s*wingFence(p.z),-2.334,p.z)],.009,C,10,4)
        # Discrete lamps sit in a curved carbon housing, normal to the
        # surface behind each tyre rather than floating on a flat strip.
        tube([(s*wingFence(z),-2.458,z) for z in [.53,.602,.68,.715]],.014,B,10,4)
        for j in range(8):
            z=.548+.022*j
            block((s*wingFence(z),-2.473,z),(.013,.004,.01),'Ruby',b=.001)
        for y,z in [(-2.061,.743),(-2.299,.746),(-2.428,.557),(-2.154,.421)]:
            disk((s*(wingFence(z)+.011),y,z),.006,.003,S,10)
        for y,z in [(-2.178,.777),(-2.316,.859)]:
            disk((s*(wingFence(z)+.011),y,z),.015,.006,C,24)
            disk((s*(wingFence(z)+.016),y,z),.008,.003,S,12)
        gurney(fixedTip,s*tipStart,s*.591,8)
        # Fixed journal and outer shoulder. The dark cheek carries the
        # hinge through the seam without coupling to the flap's skin.
        disk((s*.486,pivot.y,pivot.z),.004,.0032,S,16)
        disk((s*.491,pivot.y,pivot.z-.002),.008,.009,C,20)
        # A continuous fillet along the underside carries light around
        # the corner of the upper plane.
        roll=[]
        for i in range(27):
            p=V(main(.596*s,i/26,-1))
            roll.append([p+V((s*.055*(cos(t)-1),0,.062*(sin(t)-1)))
                         for t in (j*pi/18 for j in range(10))])
        grid(roll,C,reverse=s<0)
    # The stationary actuator housing clears the full swept blade.
    # A pair of cheek plates straddles a curved drive link on the flap.
    skin([(-2.279,0,.94,.018,.011),(-2.251,0,.939,.024,.016),
          (-2.17,0,.935,.022,.017),(-2.124,0,.925,.017,.013),
          (-2.096,0,.892,.015,.014),(-2.052,0,.826,.014,.015),
          (-2.017,0,.801,.013,.011)],C,16,3,.62)
    tube([(0,-2.026,.703),(0,-2.034,.784),(0,-2.07,.852)],.014,C,10,3)
    block((0,-2.289,.9515),(.023,.028,.004),C,b=.0008,k=1)
    for s in both:
        endplate(s*.009,[(-2.264,.927),(-2.283,.916),(-2.302,.917),
                          (-2.31,.93),(-2.302,.951),(-2.267,.951)],.005,C,.001)
        disk((s*.012,-2.29,.922),.005,.003,S,16)
    # Paired bearing pads at the centre and out near the journals.
    # Each 5 × 8.4 mm pad has a small reveal to avoid z fighting.
    shoes=[]
    for x in (-.481,0,.481):
        cx,y,z=main(x,.994,1)
        _,lead,_=flap(cx,0,-1)
        _,tail,_=flap(cx,1,-1)
        _,_,bottom=flap(cx,(lead-y)/(lead-tail),-1)
        seat=.5*(z+bottom)
        endplate(cx,[(y+.018,z-.014),(y+.018,z-.005),(y+.0042,seat-.0008),
                     (y-.0042,seat-.0008),(y-.002,z-.002)],.005,C,0)
        shoes.append((cx,y,bottom,seat))
    # Blender +Y is forward. glTF maps (x,y,z) to (x,z,-y), so
    # positive local X lifts the leading edge with the same sign.
    hinge=joint('RearFlap',pivot)
    hinge['axis']=[1.,0.,0.]
    hinge['travelRad']=.449
    blade(L,flap,halfFlap,24)
    gurney(flap,-halfFlap,halfFlap,48)
    for cx,y,bottom,seat in shoes:
        endplate(cx,[(y+.0042,seat+.0008),(y-.0042,seat+.0008),
                      (y-.008,bottom+.006),(y+.006,bottom+.002)],.005,L,0)
    tube([pivot+V((0,.052*cos(a),.052*sin(a)))
          for a in (mix(-.765,-.038,j/12) for j in range(13))],.0035,L,9)
    # Both faces, the Gurney strip and all moving fittings share the
    # same pivot. Keep the wordmark clear of the drive and the seams.
    for sign in [1,-1]:
        v,faces,shade=parts.setdefault(('RearFlap',P),([],[],[]))
        for text,direction in [('S M A R T',-1),('R A C E',1)]:
            start=len(v)
            first=len(faces)
            label(text,(0,0,0),.159,P,(0,0,0),1.02)
            xs=[p[0]*direction for p in v[start:]]
            edge=min(xs)
            scale=.431/(max(xs)-edge)
            # Split only edges that would otherwise bridge the camber.
            def drape(a,b,c):
                i,j,k=sorted((a,b,c),key=lambda idx:v[idx][1])
                if v[k][1]-v[i][1]<=.025:
                    faces.append((a,b,c))
                    shade.append(False)
                    return
                if (i,k) not in ((a,b),(b,c),(c,a)):i,k=k,i
                m=len(v)
                v.append(tuple((V(v[i])+V(v[k]))*.5))
                drape(i,m,j)
                drape(m,k,j)
            stencil=faces[first:]
            del faces[first:],shade[first:]
            for face in stencil:drape(*face)
            for i in range(start,len(v)):
                x,y,z=v[i]
                station=direction*(.038+(x*direction-edge)*scale)
                face=V(flap(-station*sign,.56+y/.246,sign))
                v[i]=tuple(face+V((0,.00085*sign,.0011*sign)))
    # The loft functions above all use the same body-space coordinates.
    # Shift only the moving vertices into their shared local hinge frame.
    for (role,material),(vertices,_,_) in parts.items():
        if role=='RearFlap':
            vertices[:]=[tuple(V(point)-pivot) for point in vertices]
    use('Coachwork')
