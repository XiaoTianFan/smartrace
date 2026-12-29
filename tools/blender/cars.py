"""Run with Blender 4.3 or newer, e.g. blender -b -P tools/blender/cars.py -- aeroFormula"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from chassis import *
ID=sys.argv[-1]; F=ID=='aeroFormula'; H=ID=='momentumFWD'
w,wb,R,eyex,eyey,eyez,steery,steerz,number={
 'aeroFormula':(2.000,3.600,.360,0,.225,.843,.727,.553,'27'),
 'touringRWD':(2.049,2.630,.340,-.342,-.516,1.042,.012,.741,'64'),
 'momentumFWD':(1.78,2.55,.319,-.311,-.318,1.226,.213,.93,'19')
}[ID]
A=wb*.5;X=w/2;both=(-1,1)
# The visual hard points remain in real-world metres. The archived
# point-mass profiles govern lap times and are independent of the skin.
rearR=R if F or H else .3525
wheelWidths=(.305,.405) if F else ((.225,.225) if H else (.325,.325))
axleWidths=(1.670,1.570) if F else ((1.531,1.531) if H else (1.719,1.696))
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
L='Lacquer';C='Carbon';B='Void';D='Tyre';Y='Flash';S='RaceSteel';P='Pin';M='Chrome'
body=use('Frame')
body['width']=w;body['wheelbase']=wb;body['radius']=R
body['rearRadius']=rearR;body['axleWidths']=list(axleWidths)
body['wheelWidths']=list(wheelWidths)
body['eye']=[eyex,eyez,-eyey];body['profile']=ID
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
    t=ty/2;rim=.214 if H else .236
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
    profile=[(-t*.89,rim-.025),(-t+.008,rim+.01),(-t,R-.057),(-t+.005,R-.029),(-t+.011,R-.013),(-t+.022,R-.005),(-t+.04,R-.001),(-t+.052,R)]
    if H:
        for a in [-.048,0,.048]:
            profile.extend([(a-.004,R),(a-.002,R-.004),(a+.002,R-.004),(a+.004,R)])
    else:profile+=[(0,R+.0005)]
    profile+=[(t-.052,R),(t-.04,R-.001),(t-.022,R-.005),(t-.011,R-.013),(t-.005,R-.029),(t,R-.057),(t-.008,rim+.01),(t*.89,rim-.025)]
    lathe(pos,profile,D,80)
    lathe(pos,[(-t*.9,rim-.018),(-t*.85,rim),(t*.85,rim),(t*.92,rim-.01),(t*.92,rim-.022),(-t*.9,rim-.018)],C,64)
    gt=not F and not H
    for f in both:
        ring((f*(t-.008),0,0),rim,.007,S,64,7)
        ring((f*(t-.002),0,0),R-.055,.0025,Y if F else 'Ceramic',72,6)
        ring((f*(t-.004),0,0),R-.034,.0018,S,72,5)
    disk((0,0,0),rim*.78,.032,S,60)
    # Forged split spokes, center lock and ventilated rotor.
    for i in range(10):
        a=i*pi/5;ca,sa=cos(a),sin(a)
        for n in both:
            u=a+.089*n
            if gt:
                # Cast shoulders and a recessed spoke waist. A fine exposed
                # machined lip runs up the inside of each of the ten forks.
                spoke=[]
                for r,q,z,b in [(.048,.005,.109,.015),(.089,.023,.123,.012),
                    (.137,.069,.138,.0083),(.179,.123,.149,.007),(.217,.166,.153,.007),
                    (.233,.17,.144,.008)]:
                    theta=a+q*n
                    spoke.append([(s*(z+d),r*cos(theta)-sin(theta)*v*b,r*sin(theta)+cos(theta)*v*b)
                                for d,v in [(-.039,-.9),(-.012,-1.12),(-.001,-.97),
                                (.001,-.51),(.001,.57),(-.003,1),(-.017,1.09),(-.039,.77)]])
                grid(spoke,S,True,True,s<0)
                tube([p[3] for p in spoke[2:]],.00125,'Chrome',5)
            else:
                tube([(s*(t*.6),.039*ca,.039*sa,.014),(s*(t*(.5 if F else .84)),.12*ca,.12*sa,.010),(s*(t-(.034 if F else .015)),(rim-.017)*cos(u),(rim-.017)*sin(u),.0075)],0,S if not H else 'Ceramic',8)
        for j in range(2):
            u=a+j*.27
            disk((s*.017,.155*cos(u),.155*sin(u)),.006,.003,B,8)
    disk((s*(t*.53),0,0),.067 if gt else .073,t*(.42 if gt else .77),S,25)
    disk((s*(t if H else t-.034),0,0),.041,.036,'Brake',12)
    disk((s*(t+.019 if H else t-.014),0,0),.024,.005,B)
    if gt:
        ring((s*.126,0,0),.044,.005,'Brake',32,7)
        ring((s*.148,0,0),.024,.003,S,28,6)
        ring((s*.151,0,0),.216,.0024,S,54,6)
        ring((s*.024,0,0),.15,.007,'Brake',44,6)
        for i in range(10):
            alpha=i*pi*.2
            disk((s*.122,.053*cos(alpha),.053*sin(alpha)),.005,.005,B,8)
    if F:
        # The 18-inch wheel carries a dished carbon cover. Leave the
        # center-lock socket exposed and form its recess with a rolled lip.
        lathe((s*t,0,0),[(s*d,r) for d,r in [(-.046,.059),(-.032,.056),
              (-.017,.055),(-.011,.059),(-.008,.074),(-.003,.167),(-.006,.214),
              (-.008,.232),(-.016,.234),(-.019,.128),(-.046,.059)]],C,72)
        ring((s*(t-.009),0,0),.062,.003,S,48,6)
        ring((s*(t-.005),0,0),.207,.0032,Y,56,6)
        ring((s*(t-.0004),0,0),.169,.0015,S,56,5)
        for j in range(6):
            u=TAU*j/6
            lathe((s*(t-.0038),0,0),[(0,.177),(.0005*s,.197)],B,7,'x',False,.74,u)

        disk((-s*(t-.003),0,0),rim-.005,.012,C,40)
    # Angled valve, locking sleeve and a moulded bead at the wheel rim.
    ring((s*(t-.002),0,0),rim+.009,.0021,C,60,6)
    tube([(s*(t-.023),.0,rim-.015),(s*(t-.006),.0,rim-.025)],.006,S,8)
    disk((s*(t-.003),0,rim-.025),.005,.006,'Brake',10)
    for side in both:
        # Rubber temperature witness marks and compound-colour dashes.
        for j in range(3):
            u=.706+.112*j+(pi if side<0 else 0)
            lathe((s*t,0,0),[(s*.002,R-.073+s*.011),(s*.002,R-.073-s*.011)],Y if F else P,4,'x',False,.066,u)
    # Debossed registration blocks and two curved, nonsponsor sidewall marks.
    for a in [0,pi]:
        for j in range(6):
            u=a+.033*(j-3)
            block((s*(t+.0008),cos(u)*(R-.079),sin(u)*(R-.079)),(.002,.01,.004),P,(u,0,0),0)
    for side,text in ([(1,'SMARTPLAY'),(-1,'R A C E')] if not H else [(1,'SMART'),(-1,'SR 07')]):
        for i,c in enumerate(text):
            if c==' ':continue
            u=(.201 if F else .17)*(i-(len(text)-1)/2)*s
            # Local type lies in the radial plane, tangential to the tyre.
            r=R-.083
            rot=Matrix.Rotation(-u+(pi if side<0 else 0),3,'X') @ Euler((pi/2,0,s*pi/2)).to_matrix()
            label(c,(s*(t+.0016),side*r*sin(u),side*r*cos(u)),.083 if F else .063,'Ceramic',rot,1.46)
for axle in ['front','rear']:
    for s in both:wheel(axle,s)
joint('Coachwork')
def steering():
    # Local wheel plane faces the driver. The whole assembly rotates about local Y.
    joint('Column',(eyex,steery,steerz),rot=(radians(-13),0,0)).scale=(rimScale,)*3
    disk((0,.085,0),.064,.121,C,40,'y')
    disk((0,.034,0),.048,.024,'Brake',32,'y')
    joint('Steering',parent='Column')
    block((0,.004,0),(.237,.04,.144),C,b=.023,k=6)
    block((0,-.013,.012),(.195,.031,.125),'Alcantara',b=.022,k=6)
    block((0,-.028,.012),(.147,.009,.092),B,b=.004)
    # Live screen replaces this surface in Three.js.
    joint('LCD',(0,-.033,.012),'Steering')
    block((0,0,0),(.14,.001,.085),B,b=0)
    use('Steering')
    if H:
        ring((0,0,0),.154,.018,'Alcantara',100,20,'y')
        lathe((0,0,0),[(.019*sin(i*pi/7),.154+.019*cos(i*pi/7)) for i in range(15)],Y,12,'y',False,.128,-pi/2-.064)
        for s in both:
            block((s*.042,.002,-.097),(.027,.021,.102),C,(0,-s*.29,0))
    else:
        for s in both:
            tube([(s*.079,.002,.055,.013),(s*.127,.001,.093,.017),(s*.154,.001,.067,.021),(s*.148,.001,.011,.019),(s*.149,.004,-.037,.019),(s*.128,.001,-.081,.019),(s*.076,.0,-.059,.012)],.019,'Alcantara',20,9)
            tube([(s*.082,-.011,.06),(s*.116,-.014,.087),(s*.133,-.013,.09)],.005,Y,10,5)
    for s in both:
        block((s*.136,.037,.012),(.039,.006,.146),M,(0,s*.137,0),.003)
        for k in range(3):
            block((s*.136,.033,.051-k*.013),(.031,.003,.006),B,(0,s*.137,0),.001)
        for i,(x,z) in enumerate([(.091,.054),(.113,.032),(.091,.015),(.109,-.009),(.092,-.038)]):
            c=['ButtonRed','ButtonGreen','Yellow','Ice','Ceramic'][i if s==1 else 4-i]
            disk((s*x,-.024,z),.013,.013,B,22,'y')
            disk((s*x,-.034,z),.009,.008,c,21,'y')
            ring((s*x,-.031,z),.0106,.00125,S,22,6,'y')
            mark=(['N','+','P','L','-'] if s<0 else ['R','D','M','+','-'])[i]
            label(mark,(s*x,-.03825,z),.0104,B)
        for i in [-1,1]:
            disk((s*.078,-.032,.008+i*.047),.004,.003,M,10,'y')
            disk((s*.078,-.034,.008+i*.047),.002,.001,B,6,'y')
    for j in [-1,0,1]:
        x=j*.045;z=-.051
        disk((x,-.027,z),.019,.009,'Void',36,'y')
        disk((x,-.034,z),.013,.012,['Ice','Yellow','ButtonRed'][j+1],16,'y')
        block((x,-.042,z),(.007,.008,.024),B,(0,j*.54,0))
        block((x,-.046,z),(.002,.001,.019),P,(0,j*.54,0))
        for i in range(13):
            a=(i-6)*.391
            block((x+.017*sin(a),-.033,z+.017*cos(a)),(.0014,.001,.003),P,(0,a,0),0)
    for i in range(15):
        disk(((i-7)*.0091,-.027,.066),.004,.005,'Void',14,'y')
    for s in both:
        label('PIT' if s<0 else 'RAD',(s*.089,-.033,.034),.008,P)
        label('TC' if s<0 else 'BB',(s*.073,-.033,-.048),.008,P)
    race_gloves()
    footwell()
exec((ROOT/'tools'/'blender'/'footwell.py').read_text())
if F:
    exec((ROOT/'tools'/'blender'/'aero.py').read_text())
    exec((ROOT/'tools'/'blender'/'formula.py').read_text())
    formula()
else:
    exec((ROOT/'tools'/'blender'/'cabin.py').read_text())
    exec((ROOT/'tools'/'blender'/'glazing.py').read_text())
    if H:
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
