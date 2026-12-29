"""Wheel and dashboard controls, in local metres. The LCD origin is on
the face of the display, its local -Y axis pointing towards the driver.
The two closed cars have a fixed panel above the steering column.
"""

def cap(x,y,z,r=.004):
    disk((x,y,z),r,.002,S,12,'y')
    disk((x,y-.0013,z),r*.57,.001,B,6,'y')

def keycap(x,z,m,r=.009,y=-.023,mark='',collar=S):
    disk((x,y+.004,z),r*1.35,.012,B,16,'y')
    ring((x,y-.002,z),r*1.14,.0014,collar,18,6,'y')
    ell((x,y-.004,z),(r,.0055,r),m,n=16,k=6,power=.76)
    if mark:label(mark,(x,y-.0098,z),r*.96,B)

def encoder(x,z,m,angle=0,caption='',y=-.023):
    # Tapered rotary, raised ribs and an enamel index. A switch has its
    # own calibrated arc and a small notch at each end of travel.
    disk((x,y+.003,z),.017,.011,B,24,'y')
    ring((x,y-.002,z),.0133,.0015,m,20,6,'y')
    lathe((x,y,z),[(-.003,.0115),(-.009,.011),(-.014,.008),(-.014,.0001)],S,24,'y')
    for i in range(13):
        a=(i-6)*.396
        block((x+.0154*sin(a),y-.003,z+.0154*cos(a)),(.0014,.0014,.0032),P,(0,a,0),0)
    for i in range(12):
        a=i*pi/6
        rod((x+.011*sin(a),y-.004,z+.011*cos(a)),(x+.009*sin(a),y-.012,z+.009*cos(a)),.0012,B,6)
    block((x,y-.014,z),(.008,.007,.023),B,(0,angle,0),.002,2)
    block((x+.004*sin(angle),y-.0178,z+.004*cos(angle)),(.0018,.001,.012),m,(0,angle,0),0)
    if caption:label(caption,(x,y+.001,z-.023),.0085,P)

def plate(sections,material,back=.014,face=-.016):
    # Chamfered faceplate lofted from bottom to top across the driver.
    rows=[]
    for x,low,high in sections:
        rows.append([(x,depth,z) for depth,z in [
            (back,low+.001),(back,high-.001),(back-.002,high),
            (face+.002,high),(face,high-.002),(face,low+.002),
            (face+.002,low),(back-.002,low)]])
    grid(rows,material,True,True)

def across(half):
    return [(-x,z,h) for x,z,h in half[:0:-1]]+half

def dash_panel():
    # Relative to the driver's arms the cluster is 10 cm beyond the
    # steering boss. The closed cars have different rims and viewing slots.
    width=.132 if H else .166
    half=width*.5
    height=width*.085/.14*.5
    rise=.038 if H else .066
    d=joint('DashLeds',(eyex,steery+.104,steerz+rise),'Interior',(radians(-14),0,0))
    d['panel']=[half,height]
    # Molded hood behind a magnesium plate, with a separate rolled inner lip.
    block((0,.066,-.021),(.371 if H else .405,.147,.177 if H else .19),'Alcantara',b=.054,k=7)
    block((0,.022,0),(width+.062,.054,height*2+.05),C,b=.022,k=6)
    block((0,-.004,0),(width+.043,.016,height*2+.039),S if H else B,b=.006,k=4)
    block((0,-.012,0),(width+.009,.008,height*2+.008),B,b=.003,k=4)
    # A recessed surround keeps the corners of the backlight clear of trim.
    for s in both:
        for t in both:cap(s*(half+.0134),-.0138,t*(height+.009),.0032)
        for i in range(15):
            disk((s*(half+.012),-.012,(i-7)*(height-.005)/7),.0027,.003,B,9,'y')
    for i in range(15):
        u=(i-7)/7
        disk((half*.816*u,-.012,height+.010-.006*u*u),.0042,.003,B,12,'y')
    screen=joint('LCD',(0,-.017,0),'DashLeds')
    screen.scale=(width/.14,)*3
    block((0,0,0),(.14,.001,.085),B,b=0)
    use('Interior')

def paddle(s):
    # Carbon pull paddle with a satin paddle hinge behind each grip.
    rows=[]
    for z,x,dx in [(-.063,.107,.011),(-.046,.115,.022),(.003,.121,.022),
                   (.039,.119,.022),(.07,.109,.018),(.083,.104,.009)]:
        rows.append([(s*(x+u*dx),.043+y,z) for u,y in
                     [(-1,0),(-.96,-.003),(.7,-.003),(1,-.001),(.87,.003),(-1,.003)]])
    grid(rows,S if H else C,True,True,s<0)
    for j in range(3):
        z=.014+.024*j
        disk((s*(.124-.006*j),.039,z),.008,.003,B,16,'y')
        ring((s*(.124-.006*j),.037,z),.008,.001,S,16,6,'y')
    block((s*.087,.041,0),(.059,.013,.027),C,b=.004)
    rod((s*.064,.046,0),(s*.043,.053,0),.008,S,10)

def cup_wheel():
    # Three-spoke suede rim with the radio and limiter on separate pods.
    ring((0,0,0),.154,.018,'Alcantara',100,20,'y')
    lathe((0,0,0),[(.0186*sin(i*pi/7),.154+.0186*cos(i*pi/7)) for i in range(15)],
          Y,26,'y',False,.92,-pi*.5-.46)
    lathe((0,0,0),[(.0193*sin(i*pi/7),.154+.0193*cos(i*pi/7)) for i in range(15)],
          P,8,'y',False,.092,-pi*.5-.046)
    half=[(0,-.041,.034),(.039,-.045,.028),(.069,-.039,.022),(.11,-.018,.021),
          (.134,-.024,.027),(.15,-.034,.039)]
    plate(across(half),C)
    plate(across([(0,-.157,-.023),(.014,-.155,-.025),(.017,-.084,-.031),
                  (.026,-.055,-.032),(.044,-.039,-.035)]),C,back=.011,face=-.014)
    for s in both:
        paddle(s)
        ell((s*.08,-.014,-.048),(.043,.009,.041),C,n=18,k=8,power=.775)
        pod=[(.105,-.034,'Ceramic' if s<0 else 'Yellow','L' if s<0 else 'P'),
             (.072,-.042,'ButtonRed' if s<0 else 'ButtonGreen','R' if s<0 else 'N'),
             (.079,-.068,'ButtonGreen' if s<0 else 'Ice','+' if s<0 else '-')]
        for x,z,m,c in pod:keycap(s*x,z,m,r=.008,y=-.024,mark=c)
    for i in range(6):
        a=i*pi/3
        cap(.033*sin(a),-.017,-.008+.033*cos(a))
    label('SMARTRACE',(0,-.0168,-.006),.0125,'Shell',(pi/2,0,0),.912)
    label('C U P',(0,-.017,-.064),.012,Y)
    cap(0,-.016,-.091,.003)

def gt_wheel():
    # Flat centre and two hand loops with swept upper thumb shelves.
    half=[(0,-.049,.026),(.042,-.053,.027),(.061,-.06,.029),
          (.084,-.069,.051),(.098,-.057,.064),(.117,-.026,.072),
          (.133,-.013,.059),(.15,-.02,.033)]
    plate(across(half),C,back=.022,face=-.019)
    for s in both:
        paddle(s)
        tube([(s*.091,.001,.052,.016),(s*.127,0,.075,.022),
          (s*.148,0,.057,.023),(s*.151,.001,.011,.019),(s*.15,.004,-.036,.02),
          (s*.134,.007,-.078,.02),(s*.105,.004,-.081,.015),
          (s*.083,.001,-.052,.012)],.018,'Alcantara',20,7)
        tube([(s*.105,-.012,.063),(s*.125,-.017,.073),(s*.141,-.015,.06)],.0023,S,7,4)
        keycap(s*.114,.062,'Yellow' if s<0 else 'Ice',.010,-.026,'L' if s<0 else 'R')
        keycap(s*.093,.035,'Ceramic' if s<0 else 'ButtonRed',.008,-.023,'N' if s<0 else 'P')
        keycap(s*.102,.009,B,.009,-.023)
        encoder(s*.065,-.011,'Ice' if s<0 else 'ButtonRed',.42*s,'ABS' if s<0 else 'TC',-.022)
        keycap(s*.083,-.048,'Yellow' if s<0 else 'ButtonGreen',.007,-.023)
        for x,z in [(.044,.018),(.075,.013),(.048,-.04)]:cap(s*x,-.02,z,.0035)
    disk((0,-.021,-.009),.033,.005,B,36,'y')
    ring((0,-.024,-.009),.031,.0022,S,44,8,'y')
    for k in [-1,0,1]:
        rod((.012*k-.006,-.025,-.023+.004*k),(.012*k+.006,-.025,.005+.004*k),
             .0027,Y if k==1 else M,10)
    label('S M A R T R A C E',(0,-.022,-.046),.0075,'Shell')

def formula_control_trim():
    # Recessed notched thumb rollers, split-colour rotary index rings and
    # dedicated perimeter pointers, with no texture uploads at playback.
    for s in both:
        x=s*.115
        block((x,-.019,-.043),(.02,.009,.033),B,b=.004)
        disk((x,-.026,-.043),.009,.024,S,18,'z')
        for j in range(9):
            a=(j-4)*.342
            u=x+.009*sin(a)
            rod((u,-.026-.009*cos(a),-.054),(u,-.026-.009*cos(a),-.032),.00135,B,6)
        for z in [-.055,-.031]:
            disk((x,-.026,z),.0105,.002,Y if s<0 else 'ButtonRed',18,'z')
        cap(s*.068,-.023,.065,.003)
    for j in range(3):
        x=(j-1)*.045
        for k,m in enumerate(['ButtonRed','Yellow','ButtonGreen','Ice']):
            lathe((x,-.033,-.051),[(.00055*sin(a*pi/3),.019+.00077*cos(a*pi/3))
               for a in range(7)],m,11,'y',False,1.204,(k-2)*1.235-pi/2)
        for i in range(4):
            a=(i-1.5)*1.18
            label(str(i*3+1),(x+.021*sin(a),-.034,-.051+.021*cos(a)),.0047,'Shell')


def formula_wheel():
    block((0,.004,0),(.237,.04,.144),C,b=.023,k=6)
    block((0,-.013,.012),(.195,.031,.125),'Alcantara',b=.022,k=6)
    block((0,-.028,.012),(.147,.009,.092),B,b=.004)
    # Live screen replaces this surface in Three.js.
    joint('LCD',(0,-.033,.012),'Steering')
    block((0,0,0),(.14,.001,.085),B,b=0)
    use('Steering')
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
    formula_control_trim()
