"""Run with Blender 4.3 or newer, e.g. blender -b -P tools/blender/cars.py -- aeroFormula"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from chassis import *
ID=sys.argv[-1]; F=ID=='aeroFormula'; H=ID=='momentumFWD'
w,wb,R,eyex,eyey,eyez,steery,steerz,number={
 'aeroFormula':(2.000,3.600,.360,0,.187,.776,.743,.481,'27'),
 'touringRWD':(2.049,2.630,.340,-.342,-.516,1.042,.012,.741,'64'),
 'momentumFWD':(1.798,2.579,.305,-.311,-.197,1.134,.334,.838,'19')
}[ID]
A=wb*.5;X=w/2;both=(-1,1)
# The visual hard points remain in real-world metres. The archived
# point-mass profiles govern lap times and are independent of the skin.
rearR=R if F or H else .3525
wheelWidths=(.305,.405) if F else ((.200,.200) if H else (.325,.325))
axleWidths=(1.670,1.570) if F else ((1.550,1.490) if H else (1.719,1.696))
# The prototype had a 340 mm single-seater rim. Recess the column by 15 mm
# and scale the hub, controls, glove and outside rim together. The intended
# grip span is about 310 mm in the formula car and 320 mm in the saloons.
steerz-=.015
rimScale=.9 if F else .94
begin()
mat('Lacquer','064e66' if F else ('f34521' if H else '183bb2'),.53,.24,coat=.7)
mat('Flash','ffbc26' if F else ('b8ff42' if H else 'ff5137'),.28,.28,coat=.5)
mat('Pin','6bf6f4' if F else 'faf6eb',.27,.24)
mat('Carbon','171c23',.34,.38)
mat('RaceSteel','59626b',.83,.27)
mat('Chrome','d5dce1',.94,.19)
mat('Brake','b58b53',.74,.45)
mat('Tyre','232428',.015,.84)
mat('Alcantara','191c20',.025,.85)
mat('Void','06070b',.03,.69)
mat('Glass','102133',.6,.13,coat=.86)
mat('Mirror','92b2c9',.98,.07)
mat('Shell','faf5dc',.26,.22,coat=.86)
mat('Visor','2a4469',.76,.13,coat=.92)
mat('Window','50607b',.38,.108,coat=.95)
mat('Suit','1d3042',.07,.84)
mat('Lamp','f1faff',.19,.18,1.4)
mat('Ruby','e90923',.28,.2,.45)
mat('Ice','3b9eff',.04,.41,.18)
mat('Yellow','ffb813',.12,.37,.22)
mat('ButtonRed','e13934',.11,.31)
mat('ButtonGreen','22d498',.09,.28)
mat('Leather','29303d',.04,.79)
mat('Ceramic','a5adb3',.33,.36)
mat('Sidewall','ccd0c9',.015,.66)
mat('Forged','171c23' if H else '59626b',.34 if H else .83,.38 if H else .27)
mat('RimLip','59626b' if H else 'd5dce1',.83 if H else .94,.27 if H else .19)
if F:mat('RimCover','262a31',.45,.232,coat=.71)
mat('RimMotion','343942' if H else '626a73',.52 if H else .76,.42 if H else .34)
L='Lacquer';C='Carbon';B='Void';D='Tyre';Y='Flash';S='RaceSteel';P='Pin';M='Chrome'
body=use('Frame')
body['width']=1.988 if H else w;body['wheelbase']=wb;body['radius']=R
body['rearRadius']=rearR;body['axleWidths']=list(axleWidths)
body['wheelWidths']=list(wheelWidths)
body['eye']=[eyex,eyez,-eyey];body['profile']=ID
# Shoulder offset from the eye, upper-arm and forearm lengths, elbow pole
# parameters and reach reserve. Offsets are right, up, aft in web space.
body['arm']=[.164,-.175,.043,.301,.293,.132,3.55,.042,.040] if F else [
    .164,-.165,.049,.295,.292,.139,3.55,.039,.042]
# Lens optical centre in web coordinates (right, height, aft), vertical
# angle of view, depression, pan to the right and near plane, in m and deg.
# A centred rigid mount in both linked Blender and replay cameras. The
# driver's own eye and seat stay on the left of the two closed cars.
body['onboard']={
 'aeroFormula':[0.,1.144,.073,50.5,19.1,0.,.163],
 'touringRWD':[0.,.941,.533,65.,8.,0.,.042],
 'momentumFWD':[0.,1.064,.241,62.,8.,0.,.042],
}[ID]
def joint(k,p=(0,0,0),parent='Frame',rot=(0,0,0)):return use(k,p,parent,rot)
def wing(x,y,z,span,chord,h,m,sweep=0,lift=0,tilt=0):
    rows=[]
    for i in range(25):
        t=(i/12-1);a=t*span/2
        rows.append([(x+a,y+chord*.5*cos(j*pi/12)-sweep*t*t,z+h*sgn(sin(j*pi/12),.65)+t*t*lift+(cos(j*pi/12)*tilt)) for j in range(24)])
    grid(rows,m,True,True)
def wheel(which,s):
    front=which=='front';idx=0 if front else 1
    ty=wheelWidths[idx];R=body['radius'] if front else rearR
    t=ty/2;rim=.216 if H else .236
    key=which+'-'+('left' if s<0 else 'right')
    joint(key+'-steering',(s*axleWidths[idx]*.5,A if front else -A,R))
    if F and front:
        # Wheel fairings are fixed to the upright, concentric with the tyre.
        # Both ends clear the rotating tread as the upright turns.
        # A curled carbon blade transitions from a wide foot to the
        # narrower leading lip. It remains fixed to the steering upright.
        def fairing(u,v):
            a=mix(-.81,.595,u)
            w=mix(.036,.014,u)+.014*sin(pi*u)
            x=-.098+w*v-.023*(1-u)**3
            r=R+.036-.006*v*v
            return V((s*x,r*sin(a),r*cos(a)))
        grid([[fairing(t/22,v) for v in [-1,-.67,-.31,0,.31,.67,1]] for t in range(23)],C,reverse=s>0)
        for side in both:
            tube([fairing(t/22,side) for t in range(23)],.004,C,7)
        for end in [0,1]:
            tube([fairing(end,v/4) for v in range(-4,5)],.004,C,7)
        tube([fairing(t/22,-.66) for t in range(23)],.0025,L,7)
        tube([(s*-.108,.004,R+.034),(s*-.153,.002,R+.022),(s*-.183,.0,R-.017),
              (s*-.188,-.009,.204),(s*-.183,-.018,.045)],.014,C,10,4)
    # Non-rotating caliper sits inside the rotating rim.
    block((s*(t*.4),-.151,.035),(.058,.085,.16),'Brake',(.24,0,0),.024)
    joint(key+'-wheel',parent=key+'-steering')
    pos=(0,0,0)
    # Distances in metres. A rolled shoulder, a slightly convex printing
    # land and two bead seats. Fit each nominal tyre to its own rim.
    land=.045 if H else .055
    crown=[(t-.052,R),(t-.040,R-.001),(t-.022,R-.005),(t-.011,R-.013),
           (t-.005,R-.024),(t-.0015,R-.034),(t,R-land),
           (t-.0015,(R-land+rim+.007)/2),(t-.005,rim+.007),
           (t-.010,rim-.002),(t*.89,rim-.025)]
    def wall_x(r):
        for (a,u),(b,v) in zip(crown,crown[1:]):
            if v<=r<=u:return a+(b-a)*(u-r)/(u-v)
        raise ValueError(('Sidewall printing outside tyre',key,r))
    def print_point(point,depth=.00125):
        return V((s*(wall_x((point.y**2+point.z**2)**.5)+depth),point.y,point.z))
    profile=[(-x,r) for x,r in reversed(crown)]+[(0,R+.0005)]+crown
    lathe(pos,profile,D,112)
    lathe(pos,[(-t*.9,rim-.018),(-t*.85,rim),(t*.85,rim),(t*.92,rim-.01),(t*.92,rim-.022),(-t*.9,rim-.018)],C,64)
    gt=not F and not H
    for f in both:
        ring((f*(t-.008),0,0),rim,.007,S,64,7)
        ringR=R-(.032 if H else .03 if F else .041)
        ring((f*(wall_x(ringR)-.0008),0,0),ringR,.0021,Y if F else 'Ceramic',112,6)
        ringR+=.008
        ring((f*(wall_x(ringR)-.0005),0,0),ringR,.0014,D,112,5)
    disk((0,0,0),rim*.78,.032,S,60)
    # Brake bell and spindle bridge the recessed face of the rotor
    # to the back of the hub, including on the wider rear slick.
    if F or gt:
        lathe(pos,[(s*d,r) for d,r in [(.009,.086),(.025,.081),
              (t*.34,.059),(t*.46,.052),(t*.46,.035),(.009,.043)]],C,24)
    # Forged split spokes, center lock and ventilated rotor.
    if gt:
        sections=[(.048,.005,.109,.015),(.089,.023,.123,.012),
                  (.137,.069,.138,.0083),(.179,.123,.149,.007),
                  (.217,.166,.153,.007),(.233,.17,.144,.008)]
    elif H:
        sections=[(.042,0,.082,.018),(.073,0,.079,.015),(.121,0,.081,.0115),
                  (.168,0,.094,.010),(.196,0,.1,.011),(.21,0,.098,.014)]
    if not F:
        # Surface traced by the ten rotating forks. Store each section's
        # angular support in turns of one spoke pitch. At rest the solid
        # machined geometry is visible and this surface is hidden.
        sweep=sections[::-1] if s>0 else sections
        lathe(pos,[(s*(dx-.003),r) for r,q,dx,b in sweep],'RimMotion',96)
        nodes[key+'-wheel']['sectors']=[value for r,q,dx,b in sweep
            for value in (q*5/pi,atan2(1.04*b,r)*5/pi)]
    for i in range(10):
        a=i*pi/5;ca,sa=cos(a),sin(a)
        for n in both:
            u=a+.089*n
            if gt:
                # Cast shoulders and a recessed spoke waist. A fine exposed
                # machined lip runs up the inside of each of the ten forks.
                spoke=[]
                for r,q,z,b in sections:
                    theta=a+q*n
                    spoke.append([(s*(z+d),r*cos(theta)-sin(theta)*v*b,r*sin(theta)+cos(theta)*v*b)
                                for d,v in [(-.039,-.9),(-.012,-1.12),(-.001,-.97),
                                (.001,-.51),(.001,.57),(-.003,1),(-.017,1.09),(-.039,.77)]])
                grid(spoke,'Forged',True,True,s<0)
                tube([p[3] for p in spoke[2:]],.00125,'RimLip',5)
            elif H:
                # The Cup rim uses ten deep, flat forged spokes and five
                # studs. A highlight bevel breaks up the dark face.
                if n==1:continue
                spoke=[]
                for r,q,dx,b in sections:
                    spoke.append([(s*(dx+d),r*ca-sa*v*b,r*sa+ca*v*b) for d,v in
                         [(-.031,-.87),(-.006,-1),(-.001,-.92),(0,.76),(-.004,1),(-.024,.87)]])
                grid(spoke,'Forged',True,True,s<0)
                tube([p[2] for p in spoke[1:]],.0012,'RimLip',6)
            else:
                tube([(s*(t*.6),.039*ca,.039*sa,.014),(s*(t*(.5 if F else .84)),.12*ca,.12*sa,.010),(s*(t-(.034 if F else .015)),(rim-.017)*cos(u),(rim-.017)*sin(u),.0075)],0,S if not H else 'Ceramic',8)
        for j in range(2):
            u=a+j*.27
            disk((s*.017,.155*cos(u),.155*sin(u)),.006,.003,B,8)
    disk((s*(t*.53),0,0),.067 if gt else .073,t*(.42 if gt else .77),S,25)
    if H:
        disk((s*.094,0,0),.061,.012,C,30)
        disk((s*.102,0,0),.026,.008,S,32)
        disk((s*.106,0,0),.021,.003,B,30)
        for j in range(5):
            a=j*.4*pi
            disk((s*.103,.049*cos(a),.049*sin(a)),.012,.01,B,14)
            disk((s*.108,.049*cos(a),.049*sin(a)),.008,.012,'Brake',6)
    else:
        disk((s*(t-.034),0,0),.041,.036,'Brake',12)
        disk((s*(t-.014),0,0),.024,.005,B)
    if gt:
        ring((s*.126,0,0),.044,.005,'Brake',32,7)
        ring((s*.148,0,0),.024,.003,S,28,6)
        ring((s*.151,0,0),.216,.0024,S,54,6)
        ring((s*.024,0,0),.15,.007,'Brake',44,6)
        for i in range(10):
            alpha=i*pi*.2
            disk((s*.122,.053*cos(alpha),.053*sin(alpha)),.005,.005,B,8)
    if F:
        # A dished 18-inch cover, recessed service ports and a rolled
        # hub return. Wind the visible face from the rim towards the hub
        # on +X, so the visibility bake sees the outside of the wheel.
        dish=[(-.019,.231),(-.011,.233),(-.007,.23),(-.006,.219),
              (-.008,.212),(-.01,.198),(-.009,.188),(-.006,.17),
              (-.004,.146),(-.003,.108),(-.0035,.086),(-.006,.074),
              (-.011,.067),(-.017,.064),(-.027,.062),(-.034,.057)]
        lathe((s*t,0,0),[(s*d,r) for d,r in (dish if s>0 else dish[::-1])],'RimCover',88)
        ring((s*(t-.009),0,0),.213,.0019,S,80,6)
        ring((s*(t-.012),0,0),.065,.0034,Y,56,7)
        ring((s*(t-.011),0,0),.052,.0023,S,48,6)
        # Twelve-sided single nut with a captive inner safety collar.
        disk((s*(t-.014),0,0),.042,.019,S,12)
        disk((s*(t-.004),0,0),.033,.004,B,20)
        ring((s*(t-.001),0,0),.026,.0028,M,24,7)
        disk((s*(t-.001),0,0),.012,.004,'Brake',10)
        for j in range(7):
            u=TAU*j/7+.037
            def polar(d,r,v=0):
                return (s*(t-d),r*cos(u+v),r*sin(u+v))
            disk(polar(.008,.188),.014,.004,B,14)
            ring(polar(.006,.188),.013,.0018,S,16,5)
            # Narrow radial index marks on the satin face. The machining
            # bellies away from the index as it meets the outer depression.
            strip=[(.157,.0035,.038),(.147,.0021,.033),
                   (.121,.0014,.013),(.105,.0014,.002)]
            grid([[polar(d,r,v) for v in [-a,a]] for r,d,a in strip],'Ceramic',reverse=s<0)
        # A continuous compound band follows the crown at both viewing
        # distances. It shares the driver's accent colour.
        band=[(s*(wall_x(r)+.0011),r) for r in [.327,.325,.321,.317]]
        lathe(pos,band if s>0 else band[::-1],Y,112)
        disk((-s*(t-.003),0,0),rim-.005,.012,C,40)
    # Angled valve, locking sleeve and a moulded bead at the wheel rim.
    ring((s*(t-.002),0,0),rim+.009,.0021,C,60,6)
    tube([(s*(t-.023),.0,rim-.015),(s*(t-.006),.0,rim-.025)],.006,S,8)
    disk((s*(t-.003),0,rim-.025),.005,.006,'Brake',10)
    # Three short compound marks and the nominal size, on a separate
    # material so a rolling exposure can integrate the actual glyphs.
    for a in [0,pi]:
        for j in range(3):
            u=a-.105+.074*j
            r=R-land
            band=[(s*(wall_x(b)+.002),b) for b in [r-.015,r-.007,r]]
            lathe((0,0,0),band if s<0 else list(reversed(band)),'Sidewall',4,'x',False,.045,u)
    sizing=str(round(ty*1000))+'/'+str(round(R*2000))
    r=R-(.052 if H else .078 if F else .068)
    for i,c in enumerate(sizing):
        u=(1.145+.049*(i-3))*s
        rot=Matrix.Rotation(-u,3,'X') @ Euler((pi/2,0,s*pi/2)).to_matrix()
        label(c,(0,r*sin(u),r*cos(u)),.018,'Sidewall',rot,1.08,print_point)
    for side,text in ([(1,'SMARTRACE'),(-1,'R A C E')] if not H else [(1,'SMART'),(-1,'SR 07')]):
        for i,c in enumerate(text):
            if c==' ':continue
            u=(.201 if F else .17)*(i-(len(text)-1)/2)*s
            # Local type lies in the radial plane, tangential to the tyre.
            rot=Matrix.Rotation(-u+(pi if side<0 else 0),3,'X') @ Euler((pi/2,0,s*pi/2)).to_matrix()
            label(c,(0,side*r*sin(u),side*r*cos(u)),.080 if F else (.043 if H else .058),'Sidewall',rot,1.44,print_point)
for axle in ['front','rear']:
    for s in both:wheel(axle,s)
joint('Coachwork')
exec((ROOT/'tools'/'blender'/'controls.py').read_text())
def steering():
    # Local wheel plane faces the driver. The whole assembly rotates about local Y.
    joint('Column',(eyex,steery,steerz),rot=(radians(-13),0,0)).scale=(rimScale,)*3
    if F:
        disk((0,.085,0),.064,.121,C,40,'y')
        disk((0,.034,0),.048,.024,'Brake',32,'y')
    else:
        # A short splined release seats against the handwheel. The much
        # narrower column drops under the bottom of the fixed display.
        rod((0,.017,-.009),(0,.214,-.074),.016,S,24)
        disk((0,.025,-.009),.033,.026,C,32,'y')
        disk((0,.037,-.013),.031,.014,'Brake',28,'y')
        rod((0,.045,-.016),(0,.069,-.026),.024,B,20)
    joint('Steering',parent='Column')
    if F:formula_wheel()
    elif H:cup_wheel()
    else:gt_wheel()
    race_gloves()
    footwell()
exec((ROOT/'tools'/'blender'/'footwell.py').read_text())
if F:
    exec((ROOT/'tools'/'blender'/'aero.py').read_text())
    exec((ROOT/'tools'/'blender'/'cooling.py').read_text())
    exec((ROOT/'tools'/'blender'/'formula.py').read_text())
    formula()
else:
    exec((ROOT/'tools'/'blender'/'competition_trim.py').read_text())
    exec((ROOT/'tools'/'blender'/'cabin.py').read_text())
    if H:
        exec((ROOT/'tools'/'blender'/'glazing.py').read_text())
        exec((ROOT/'tools'/'blender'/'cup_trim.py').read_text())
        exec((ROOT/'tools'/'blender'/'saloon.py').read_text())
        saloon()
    else:
        exec((ROOT/'tools'/'blender'/'grandtourer.py').read_text())
        exec((ROOT/'tools'/'blender'/'gt_front.py').read_text())
        exec((ROOT/'tools'/'blender'/'gt_tail.py').read_text())
        exec((ROOT/'tools'/'blender'/'gt_canopy.py').read_text())
        grandtourer()
exec((ROOT/'tools'/'blender'/'driver.py').read_text())
occupant()
exec((ROOT/'tools'/'blender'/'livery.py').read_text())
exec((ROOT/'tools'/'blender'/'gloves.py').read_text())
steering()
export(ID,rig=release_pose)
