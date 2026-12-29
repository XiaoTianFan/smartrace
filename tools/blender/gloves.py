"""Driver gloves and sleeves in wheel space. The fingers wrap the grip.
The wrist pivots under the flared opening, independently of the wheel."""
digit_ranges={}

def release_pose():
    # Shape keys travel with the glove mesh. No finger bones or joint updates
    # are required by the browser. Only tips and thumb pads need to move.
    for (part,material),(start,thumb,s) in digit_ranges.items():
        obj=bpy.data.objects[part+'-'+material]
        obj.shape_key_add(name='Basis')
        opened=obj.shape_key_add(name='Release')
        for k in range(start,len(opened.data)):
            p=opened.data[k].co
            x=s*p.x
            if k<thumb:
                # Uncurl the last two phalanges around the knuckle.
                dx=x-.180;dy=p.y-.003
                a=-1.04*smooth(remap(max(dy,-dx),-.005,.036))
            else:
                # The first web space widens as the thumb moves off the pad.
                dx=x-.156;dy=p.y+.067
                a=.485*smooth(remap(dy,-.003,.032))
            p.x+=s*(dx*(cos(a)-1)-dy*sin(a))
            p.y+=dx*sin(a)+dy*(cos(a)-1)

def race_gloves():
    mat('Cuff','ffbc26' if F else ('b8ff42' if H else 'ff5137'),.0,.83)
    mat('Piping','6bf6f4' if F else 'faf6eb',.0,.79)
    mat('Knit','202738',.01,.86)
    mat('Suede','14181d',.0,.93)
    joint('Gloves',parent='Steering')
    for side in both:
        joint('HandL' if side<0 else 'HandR',parent='Gloves')
        hand(side)
    for side in both:
        sleeve=joint('SleeveL' if side<0 else 'SleeveR',parent='Frame')
        # glTF extras are stored as x, up, rearward on the right and left.
        sleeve['wrist']=[side*.178,-.021,.084]
        sleeve['length']=.39
        gauntlet(side)
        upper=joint('UpperArmL' if side<0 else 'UpperArmR',parent='Interior')
        upper['length']=.30
        upper_arm()

def upper_arm():
    # Local +Y runs from elbow to shoulder. Extend the cap into the
    # forearm and the shoulder pad so the cloth stays closed in flexion.
    profile=[(-.052,.008),(-.038,.043),(-.019,.057),(.003,.064),
             (.042,.067),(.059,.064),(.074,.066),(.097,.063),(.127,.067),
             (.158,.068),(.183,.071),(.203,.067),(.219,.071),(.246,.073),
             (.282,.072),(.301,.063),(.323,.049),(.338,.027),(.342,.008)]
    def fold(y,r,a):
        ripple=.0022*sin(62*y+a*2.0)+.0015*cos(145*y+3*a)+.0011*cos(78*y-7*a)
        return ((r+ripple)*cos(a),y+.0024*cos(3*a+y*83),-(r+ripple)*sin(a))
    grid([[fold(y,r,TAU*i/20) for i in range(20)] for y,r in spline(profile,3)],
          'Knit',True,True)

def hand(s):
    Y='Cuff';P='Piping'
    # Sections pass from the grip through the knuckle ridge, the metacarpals
    # and the thenar pad into a narrower wrist. Dimensions in millimetres.
    sections=spline([
        (1,169, 3,16,37,.80),(9,172,4,23,46,.75),
        (21,171,3,27,52,.74),(31,169,0,30,53,.72),
        (44,169,-4,29,50,.75),(54,170,-9,29,46,.83),
        (66,173,-14,30.5,40,.83),(78,176,-19,29,37,.90),
        (90,179,-22,29,35,.95),(99,181,-25,27,31,.98)],3)
    def point(j,a,r=0):
        d,c,z,w,h,power=sections[j]
        # The top of the index finger leans in towards the thumb.
        u=sgn(cos(a),power);v=sgn(sin(a),power)
        creases=.79*sin(5*a+j*.63)*sin(pi*j/27)**2
        return V((s*(c+(w+r+creases)*u-3*v),-d,z+(h+r+creases)*v))*.001
    def band(begin,end,left,right,r,m,steps=12):
        grid([[point(j,mix(left(j),right(j),k/steps),r) for k in range(steps+1)] for j in range(begin,end+1)],m,reverse=s<0)
    grid([[point(j,TAU*k/36) for k in range(36)] for j in range(len(sections))],
         'Knit',True,True,reverse=s<0)
    # High-contrast back panel. Taper the textile along the knuckle line.
    left=lambda j:.17+.22*sin(j/6)
    right=lambda j:2.56-.41*sin(j/7)
    band(4,22,left,right,.88,Y,18)
    band(6,19,lambda j:.68+.052*j,lambda j:2.07-.022*j,1.68,'Suede',10)
    for b in [left,right]:
        for da in [-.041,.041]:
            tube([point(j,b(j)+da,1.22) for j in range(4,23)],.00064,P,5)
    for j in (9,11):
        tube([point(j+round(abs(k-4)*.46),1.19+.092*k,2.22) for k in range(9)],.00128,P,7)
    key='HandL' if s<0 else 'HandR'
    def bookmark():
        return {m:len(parts[key,m][0]) for m in ['Knit','Suede',P,Y]}
    fingers=bookmark()
    # Each fingertip meets the inside of the grip and sits behind the rim.
    for j in range(4):
        h=.041-j*.024
        r=[.0129,.0132,.01235,.0106][j]
        x=[.178,.186,.186,.181][j]
        track=[(s*(x-.011),-.037,h-.003,r*1.07),(s*x,-.024,h,r*1.14),
               (s*(x+.004),-.004,h+.002,r),(s*(x-.003),.017,h+.002,r*.925),
               (s*.151,.028,h-.001,r*.87),(s*.134,.021,h-.003,r*.825),(s*.13,.011,h-.006,r*.69)]
        tube(track,r,'Knit',13,4,aspect=.94)
        # Small insulated pads and external seams run around each knuckle.
        ell((s*(x+.001),-.02,h+.006),(.0125,.0174,.0089),'Suede',
            (.3,0,-s*.33),n=16,k=8,power=.77)
        tube([(s*(x+.004),-.028,h+.011),(s*(x+.012),-.01,h+.009),(s*(x+.012),.006,h+.007),
              (s*(x+.002),.022,h+.007)],.00108,P,6,4)
    thumb_start=bookmark()
    # Thumb saddle, opposed index finger and textured pad beside the switches.
    # Keep the controls and the top LED strip clear throughout steering.
    thumb=[(s*.162,-.079,-.017,.017),(s*.151,-.063,-.004,.020),
           (s*.138,-.053,.011,.018),(s*.125,-.046,.028,.015),
           (s*.122,-.036,.042,.0135),(s*.126,-.023,.047,.011)]
    tube(thumb,.015,'Knit',19,5,aspect=.88)
    ell((s*.126,-.023,.047),(.0106,.0102,.0112),'Knit',n=15,k=10)
    ell((s*.119,-.041,.034),(.0098,.0136,.0163),'Suede',(.21,-s*.24,0),n=17,k=11,power=.84)
    tube([(s*.143,-.073,.002),(s*.127,-.062,.016),(s*.115,-.052,.034),
          (s*.114,-.036,.049),(s*.12,-.02,.052)],.00155,Y,7,4)
    tube([(s*.148,-.071,.006),(s*.132,-.064,.019),(s*.121,-.053,.035),
          (s*.118,-.037,.05)],.00083,P,6,4)
    for m,first in fingers.items():
        digit_ranges[key,m]=(first,thumb_start[m],s)

def gauntlet(s):
    Y='Cuff';P='Piping'
    # Cuff roll, elastic closure, gathered folds, loose suit. The physical
    # opening sits inside the glove so no gap appears at large wheel angles.
    sections=spline([(-.018,.023),(-.006,.028),(.008,.032),(.016,.0328),(.020,.0349),
        (.025,.036),(.03,.035),(.038,.038),(.044,.037),(.056,.039),
        (.074,.042),(.081,.0445),(.086,.044),(.091,.041),(.097,.041),
        (.109,.047),(.121,.05),(.13,.046),(.143,.052),(.157,.054),
        (.17,.052),(.197,.057),(.236,.062),(.256,.064),(.278,.062),
        (.306,.067),(.332,.069),(.39,.071)],2)
    def surface(j,t,extra=0):
        u,r=sections[j]
        x=cos(t);z=-sin(t)
        folds=smooth(remap(u,.074,.124))
        bias=.0021*sin(t+u*96)+.0024*cos(3*t+s*u*68)+.0009*sin(7*t-u*203)
        h=r+extra+folds*bias
        return V((x*h*(.934+folds*.057),u+folds*.004*sin(t*2+u*73),z*h))
    n=30
    grid([[surface(j,TAU*i/n) for i in range(n)] for j in range(len(sections))],'Knit',True,True)
    def band(lo,hi,extra,m):
        grid([[surface(j,TAU*i/n,extra) for i in range(n)] for j in range(lo,hi+1)],m,True)
    band(6,9,.00068,'Suede')
    band(9,11,.00083,P)
    band(11,23,.00093,Y)
    band(23,25,.00113,P)
    band(25,28,.00092,'Suede')
    band(30,32,.00128,P)
    for j in [7,10,23,27]:
        tube([surface(j,TAU*k/32,.00111) for k in range(32)],.0007,'Suede',5,1,True)
    for a in [0,pi*.5,pi,pi*1.5]:
        # Dark gussets flare toward the sleeve opening. The inset dash
        # motif and piping rotate with the cloth instead of the camera.
        grid([[surface(j,a-.53+.1325*k,.00189) for k in range(9)] for j in range(13,22)],'Suede')
        for shift in [-.58,.58]:
            tube([surface(j,a+shift,.00192) for j in range(11,24)],.00081,P,5)
        for j in [15,17]:
            tube([surface(j+1 if abs(k-3)>1 else j,a+(k-3)*.103,.00243) for k in range(7)],.00143,P,6)
        tube([surface(j,a+.013*sin(j*.66),.0013) for j in range(32,51)],.00097,'Suede',5)
