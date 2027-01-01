"""European Grands Prix, 2025 routes and the 2026 Madrid debut.

Station zero is the control line. The grid and garages can be hundreds of
metres farther on. Each escape road is part of the base paving, so its
coloured strips follow the same bank and Voronoi clips as the racing road.
See docs/reference/europe26.md for the plans and photography.
"""
from layouts import Layout,L,R,RED,WHITE,BLUE,GREEN,GOLD


def data(track,length):
    if track=='monaco-gp':
        return Layout((R,-235,-49),(-193,-145,'open'),'meadow','island_tree_01',.065,144,
            'marina','b82336','f3f0e7',1.1,(.72,'cf282f',WHITE),'8e8983',
            {1:(.4,5,0,.9),3:(.25,.8,0,.8),4:(.4,1,0,.8),5:(.3,1,0,.7),6:(.3,1.5,0,.75),
             8:(.3,.3,0,.7),10:(.7,5,0,.5),11:(.4,6,0,.5),12:(.3,.8,0,.7),
             13:(.4,2,0,.8),14:(.5,3,0,.6),15:(.5,2.4,0,.6),16:(.6,3.1,0,.6),
             18:(.45,.4,0,.8),19:(.3,.4,0,.6)},
            [(143,L,71,'open'),(323,R,78,'open'),(2186,L,45,'open'),
             (2322,L,103,'open'),(2450,R,67,'open'),(2533,R,64,'open'),
             (2645,L,79,'open'),(2788,L,81,'open'),(2847,L,37,'open')],
            [120,605,975,2880],(2,3,9,13,14,17),(2,3,4,5,6,7,8,9,12,17,18,19))
    if track=='barcelona-gp':
        return Layout((R,-66,286),(-99,262,'double'),'meadow','pine_tree_01',.47,40,
            'park','ba2a35','ebebeb',8,(1.24,'d62931',WHITE),'259c76',
            {1:(1.4,16,55,5),2:(1.3,3,15,4),3:(2.1,9,37,5),4:(1.2,3,32,6),5:(1.5,4,26,5),
             6:(.6,.5,6,5),7:(1.8,10,13,5),8:(1.2,2,13,4),9:(2.5,6,32,7),10:(1.6,16,34,6),
             11:(.9,2,3,5),12:(2,10,23,7),13:(2.8,13,18,5),14:(2.9,14,35,5)},
            [(370,L,107,'low'),(548,R,120,'open'),(666,L,163,'open'),(857,L,135,'open'),
             (1075,L,95,'open'),(1452,L,114,'open'),(1688,L,91,'covered'),(2442,R,112,'open'),
             (3472,R,98,'open'),(3768,L,145,'open'),(4041,L,141,'open'),(4352,L,117,'blade')],
            [1600,2331],(3,6,9,13,14),(6,))
    if track=='hungaroring-gp':
        return Layout((R,-11,319),(-70,245,'double'),'meadow','island_tree_01',.55,35,
            'park','b42b3a','f0ebe3',7,(1.16,'cc242e',WHITE),'309866',
            {1:(2,19,21,5),2:(1.6,11,29,5),3:(1.5,4,17,6),4:(1.7,12,19,5),
             5:(1.4,7,23,5),6:(1.5,16,9,5),7:(1.4,5,5,5),8:(1.8,6,9,5),9:(1.4,8,9,4),
             10:(.7,2,4,6),11:(1.4,9,21,6),12:(1.7,14,16,6),13:(1.3,6,15,5),14:(1.5,10,24,6)},
            [(311,L,98,'open'),(434,L,118,'open'),(603,L,149,'open'),(710,L,94,'open'),
             (1262,R,115,'open'),(2026,L,78,'open'),(2394,L,90,'open'),(3506,L,96,'open'),
             (3788,R,65,'open'),(4140,L,98,'open'),(4250,L,103,'open')],
            [937,1511,3282,3704],(3,4,10,11),(10,))
    if track=='zandvoort-gp':
        return Layout((R,13,216),(-128,183,'blade'),'parched','tree_small_02',.19,19,
            'park','ec762b','e4e6e5',5.4,(1.18,'ef762b','f5f3ed'),'268965',
            {1:(1.2,1.3,28,4),2:(.5,1,10,3),3:(.9,.8,2,3.5),4:(.6,.4,4,6),
             5:(.65,1,6,4),6:(.8,.9,8,5),7:(1.5,2,25,4),8:(1,1,19,4),9:(1.4,1,25,4),
             10:(1.2,.9,22,4),11:(1.2,7,16,4),12:(1.4,3,15,4),13:(1.3,1,24,4),14:(.8,1,.4,3.3)},
            [(228,L,82,'open'),(327,L,118,'open'),(455,L,88,'open'),(824,R,74,'open'),
             (915,R,65,'open'),(1562,L,109,'open'),(1680,L,105,'open'),(2750,R,101,'open'),
             (2955,L,175,'open'),(3103,L,113,'open'),(3232,R,91,'open'),(3350,L,107,'open'),
             (3532,L,114,'open'),(3999,L,137,'open')],
            [545,1020,1525,2425,2810,3365],(3,4,5,6,7,14),(4,5,6,14))
    if track=='monza-gp':
        return Layout((R,5,426),(-52,266,'covered'),'meadow','island_tree_01',.99,8,
            'forest','407a60','f4eee7',8,(1.27,'cc2a30','efece2'),'268967',
            {1:(2,26,10,4),2:(1.7,8,14,4),3:(.55,1,9,6),4:(1.6,11,18,4),5:(2,6,15,4),
             6:(1,1.4,26,3.9),7:(1.1,1.4,21,3.4),8:(1.7,6,31,4),9:(1.4,7,10,4),
             10:(1.8,8,24,5),11:(1.7,16,25,5)},
            [(344,L,117,'open'),(509,L,130,'covered'),(674,R,143,'open'),
             (785,L,145,'open'),(922,L,102,'open'),(1012,L,91,'open'),(1143,R,90,'open'),
             (2122,R,124,'open'),(2226,L,81,'open'),(2671,L,97,'open'),(2942,L,71,'open'),
             (3945,R,137,'open'),(4054,L,104,'open'),(4215,R,119,'covered'),
             (4865,L,177,'open'),(5068,R,168,'open'),(5238,L,140,'open'),
             (5400,L,108,'open'),(5643,L,157,'covered')],
            [611,1965,4410,5760],(3,6,7,9,11),(3,))
    if track=='madrid-gp':
        return Layout((R,6,373),(-44,348,'covered'),'parched','tree_small_02',.19,11,
            'marina','c72948','edb236',1.7,(1.09,'d9263a','fbc534'),'344982',
            {1:(1.4,14,0,2),2:(.7,6,0,2),3:(.7,5,0,1),4:(.4,2,0,1),5:(1.1,7,0,1.2),
             6:(.5,2,0,1.3),7:(1,7,0,2),8:(1.4,9,0,1.3),9:(1.2,6,0,2),
             10:(1.6,11,0,2),11:(1.3,8,0,2),12:(1.3,2,0,1.2),13:(1.4,20,0,2.3),
             14:(1,6,0,2),15:(1.2,8,0,1.7),16:(.9,2,0,2),17:(1.1,9,0,2),
             18:(1.2,10,0,1.6),19:(1.1,5,0,1.4),20:(1.1,9,0,1.5),
             21:(.5,.7,0,1.2),22:(.8,4,0,1)},
            [(442,R,90,'open'),(566,L,69,'open'),(692,L,102,'open'),(1513,R,110,'open'),
             (1877,L,85,'open'),(1983,R,89,'open'),(2217,L,106,'open'),(2353,R,74,'open'),
             (3245,R,164,'open'),(3401,R,124,'open'),(3526,L,116,'open'),(3776,R,85,'open'),
             (3942,R,90,'open'),(4244,R,95,'open'),(4417,L,88,'open'),(4692,L,127,'open'),
             (4868,L,98,'open'),(5231,L,79,'open')],
            [1020,1235,1755,2195,3155,4495,4635,5084],(3,4,8,9,12,14,15,16,19,22),(4,6,12,16,21))
    if track=='imola-gp':
        return Layout((R,-8,219),(24,203,'blade'),'meadow','island_tree_01',.95,38,
            'forest','c32d35','eeefeb',6.7,(1.16,'2e905d','f4f2ec'),'d32a2f',
            {1:(.5,1,0,7),2:(1.1,4,31,4),3:(1.2,1,15,5),4:(1.1,1.5,22,3),
             5:(1.2,3,21,4),6:(1.2,1.3,21,4),7:(.8,.4,20,4),8:(.5,1,4,6),
             9:(1,1,20,6),10:(1,1,11,5),11:(1.1,1.4,14,4),12:(1.3,1,22,5),
             13:(1.2,2,14,4),14:(1.4,5,16,4),15:(1.4,1.2,17,4),16:(.8,.5,6,5),
             17:(1.1,2,24,4),18:(1.2,1.8,18,4),19:(.75,2,8,5)},
            [(358,L,131,'open'),(794,R,87,'open'),(913,R,99,'open'),(1074,R,82,'open'),
             (1565,R,104,'open'),(1842,R,134,'open'),(1967,R,91,'open'),(2074,R,99,'open'),
             (2552,R,85,'open'),(3048,L,108,'open'),(3172,R,86,'open'),(3552,L,97,'open'),
             (3651,R,76,'open'),(4249,R,129,'open'),(4380,R,117,'open'),(4499,R,102,'open'),
             (4663,L,109,'open'),(4857,L,95,'covered')],
            [494,2315,3510,4140],(1,8,10,16,19),(1,8,16,19))


def title(c):
    return ' '.join({'barcelona':'BARCELONA','hungaroring':'HUNGARORING',
        'madrid':'MADRING'}.get(c.id,c.id.upper()))


def urban(c):
    return c.id in ('monaco','madrid')


def levels(c):
    return 1 if c.id in ('imola','zandvoort') else 2


def pit_bay(q,d,i,n):
    if q.c.id=='monaco':
        from europe26_monaco import pit
        pit(q,d,i,n)
        return True
    # IFEMA has two independent pit banks either side of the main concourse.
    return q.c.id=='madrid' and 157<q.c.start[q.i]<223


def roof(q,x,w,d,i,n,h):
    from europe26_paddocks import roof
    roof(q,x,w,d,i,n,h)
    return True


def landmarks(c):
    if c.id=='madrid':
        from europe26_madrid import madrid
        madrid(c)
    elif c.id=='monaco':
        from europe26_monaco import monaco
        monaco(c)
    else:
        import europe26_fields
        getattr(europe26_fields,c.id)(c)


def flush_kerb(c,sign):
    if c.id!='monaco':return None
    # Effective corner widths include the part of each Swimming Pool kerb
    # a car can ride. Keep its painted face inside that edge. The elevated
    # part still lives on the shoulder beyond the driving envelope.
    import numpy as np
    stations,peak=((2692,2713,2725),.57) if sign==R else ((2725,2738,2757),.76)
    return np.interp(c.s,stations,(0.,peak,0.))


def shoulders(c,sign,corner,kerb,crest,rib,rim,apron,tarmac,stones,grass):
    import numpy as np
    from mesh import rgb
    from road import between
    s=c.s
    k=c.id
    def band(side,a,b,fade=26):
        return between(s,a,b,fade) if side==sign else np.zeros(c.n)
    def widen(x,mask,depth):
        np.maximum(x,mask*depth,out=x)
    if k=='monaco':
        # Armco tracks the streets. Do not give Beau Rivage, the tunnel,
        # or the inside of Rascasse full-width circuit kerbs.
        keep=np.isin(abs(corner),(1,4,5,6,7,8,10,11,12,13,14,15,16,18,19))
        for x in (kerb,crest,rib):x*=keep
        tarmac[:]=0
        apron[:]=np.minimum(apron,.23)
        grass[:]=np.maximum(.66,1.10-.55*kerb)
        kerb[:]=np.maximum(0.,kerb-flush_kerb(c,sign))
        widen(tarmac,band(L,193,213,14),5.6)       # uphill escape at Sainte Dévote
        widen(tarmac,band(L,1112,1138,15),3.8)
        widen(tarmac,band(R,2097,2142,15),6.9)    # chicane bypass
        widen(tarmac,band(R,2508,2548,19),2.8)
        widen(tarmac,band(L,2690,2723,15),4.8)
        if sign==L:
            apron[(s>1224)&(s<1317)]=.48
            rim[(s>1224)&(s<1317)]=rgb('c6c4bb')
        return
    if k=='madrid':
        for x in (kerb,crest,rib):x[np.isin(abs(corner),(4,12))]=0.
        # Public highway links and banked stadium have much closer fencing
        # than the two broad deceleration areas at T13 and T18.
        zone=np.maximum.reduce([between(s,a,b,fade) for a,b,fade in ((728,1430,55),(1604,1680,12),(4069,4192,24))])
        tarmac[:]=tarmac*(1-zone)+.87*zone
        apron[:]=apron*(1-zone)+.24*zone
        for side,amt in [(L,1.9),(R,1.1)]:
            f=band(side,2500,3010,61)
            tarmac[:]=tarmac*(1-f)+amt*f
            grass[:]=grass*(1-f)+.47*f
            apron[:]=apron*(1-f)+1.15*f
        widen(tarmac,band(R,4220,4276,22),10)
        widen(tarmac,band(R,1548,1580,12),9)
        widen(tarmac,band(L,1527,1564,13),2.85)
        widen(tarmac,band(R,2757,2908,36),2.9)
        widen(tarmac,band(R,3231,3301,55),14)
        rim[np.isin(abs(corner),(1,5,7,10,11,13,17,20))]=rgb('c7263a')
        rim[np.isin(abs(corner),(4,6,16,21,22))]=rgb('686866')
        if sign==R:
            # La Monumental. The narrow grey margin and the first red
            # stripe read about equally wide on the guide lap. Preserve
            # the surveyed total as the verge narrows towards the exit.
            rim[(s>=2747)&(s<3017)]=rgb('676969')
            paint=np.maximum(apron-.19*(apron+tarmac),0)*band(R,2747,3017,12)
            tarmac+=paint
            apron-=paint
        return
    if k=='barcelona':
        widen(tarmac,band(L,736,895,36),17.2)
        widen(stones,band(L,813,903,52),61.)
        widen(tarmac,band(L,982,1321,58),7.9)
        widen(kerb,band(L,672,814,12),1.18)
        widen(kerb,band(L,1410,1704,12),1.16)
        widen(kerb,band(L,2678,2909,9),1.19)
        widen(kerb,band(R,2152,2304,8),1.22)
        widen(apron,band(L,623,1491,39),2.36)
        widen(apron,band(L,1491,1733,28),2.61)
        widen(apron,band(L,2727,2892,27),2.52)
        widen(apron,band(R,2131,2299,26),2.33)
        widen(apron,band(R,2471,2596,24),3.1)
        widen(apron,band(L,4315,4530,39),3.35)
        rim[(corner<0)&(apron>.25)]=rgb('d52731')
        rim[(s>2920)&(s<3120)]=rgb('259477')
        rim[(s>4040)&(s<4307)]=rgb('d22438')
        if sign==L:
            rim[((s>604)&(s<823))|((s>1288)&(s<1744))]=rgb('d32639')
            rim[(s>848)&(s<965)]=rgb('1e92ac')
            rim[(s>2676)&(s<2904)]=rgb('23835b')
        else:
            rim[(s>2146)&(s<2307)]=rgb('258963')
            rim[(s>2514)&(s<2606)]=rgb('d32437')
    elif k=='hungaroring':
        # Leave daylight between the T1 escape and the shallow T1A kink.
        fade=1-between(s,772,926,51)
        tarmac*=fade
        stones*=fade
        widen(tarmac,band(L,582,682),19)
        widen(tarmac,band(L,2373,2438),14.5)
        widen(apron,band(L,3104,3290),1.5)
        widen(apron,band(L,4123,4268),1.8)
        rim[np.isin(abs(corner),(4,6,7,11))]=rgb('286b70')
        widen(kerb,band(L,515,627,12),1.11)
        widen(kerb,band(R,928,1124,11),1.11)
        widen(kerb,band(L,3393,3519,14),1.14)
        if sign==L:rim[(s>3122)&(s<3265)]=rgb('23899f')
        else:rim[(s>2384)&(s<2449)]=rgb('238862')
    elif k=='zandvoort':
        # The upper edge of the Hugenholtz bowl and the Arie Luyendyk
        # retaining wall hug the bank. Keep the shoulder on the same slope.
        bank=np.maximum(between(s,778,922,31),between(s,3641,3958,64))
        grass[:]=grass*(1-bank)+bank*(1.22 if sign==L else 1.46)
        stones*=1-bank
        tarmac*=1-bank
        apron[:]=apron*(1-bank)+.44*bank
        apron[np.isin(abs(corner),(3,14))]=.43
        rim[np.isin(abs(corner),(3,14))]=rgb('756f69')
        widen(stones,band(L,290,389,27),28.5)
        widen(apron,band(R,856,969,37),1.42)
        widen(apron,band(L,431,547,19),1.39)
        if sign==R:rim[(s>857)&(s<980)]=rgb('269b87')
        if sign==L:rim[(s>412)&(s<560)]=rgb('ec8d36')
        widen(apron,band(R,318,408,26),2.55)
        widen(stones,band(L,3009,3109,38),17.4)
        widen(stones,band(L,3463,3521,35),24.4)
    elif k=='monza':
        widen(tarmac,band(L,904,977,36),26)
        widen(tarmac,band(R,2130,2186,20),12)
        widen(tarmac,band(L,5070,5320,60),16.3)
        widen(apron,band(R,3908,4001,21),2.9)
        widen(apron,band(L,4100,4250,24),2.4)
        widen(apron,band(L,4990,5398,36),2.4)
        rim[corner<0]=rgb('269669')
        rim[np.isin(abs(corner),(6,7))]=rgb('368c62')
        widen(kerb,band(R,1064,1368,13),1.07)
        widen(kerb,band(L,2194,2323,17),1.21)
        widen(kerb,band(L,4170,4273,12),1.07)
    elif k=='imola':
        # Gravel was brought closer to the edge for the Grand Prix return.
        # Preserve a narrow verge around the exits of Piratella and Alta.
        apron[:]=np.maximum(apron,.31*(kerb>.3))
        rim[kerb<.3]=rgb('388b64')
        widen(stones,band(R,850,941,25),32)
        widen(stones,band(R,1500,1590,27),22)
        widen(stones,band(R,2501,2600,30),22)
        widen(stones,band(R,3607,3710,37),19)
        widen(tarmac,band(L,1845,1921,19),4.1)
        widen(stones,band(R,4320,4386,27),27)
        widen(apron,band(L,2826,2962,24),1.4)
        widen(apron,band(L,3518,3576,14),1.5)
        widen(apron,band(R,3644,3783,16),1.58)
        if sign==L:rim[((s>862)&(s<1179))|((s>2509)&(s<2589))]=rgb('229865')
        if sign==R:rim[(s>3637)&(s<3814)]=rgb('2c946c')


def runoff(c,side,a,b,corner,pit):
    """Compose the coloured pans and asphalt escape lanes without decal layers."""
    import numpy as np
    from mesh import many,rgb
    from road import between,smooth
    width=np.abs(b-a)
    free=(width>.02)&(pit<.03)
    s=c.s
    k=c.id
    used=np.zeros(c.n,dtype=bool)

    def tile(left,right,tint,mask,road=False):
        c.stripe(a+(b-a)*left,a+(b-a)*right,0,0,'Runoff' if road else 'Paint',tint,4.,mask)

    def panel(sideWanted,start,end,colors,limits=None,bend=0.):
        active=free&~used&(s>=start)&(s<end)
        if side!=sideWanted or not active.any():return
        used[active]=True
        if limits is None:limits=np.linspace(0,1,len(colors)+1)[1:]
        p=0
        for color,x in zip(colors,limits):
            edge=x if not bend or x==1 else x+bend*np.sin(np.pi*x)*np.sin(s*.026+x*1.1)
            tile(p,edge,color or 'afb1b1',active,road=color is None)
            p=edge

    def escape(sideWanted,start,end,color,apex):
        """White lane dividers and a shallow offset passing a painted island."""
        active=free&(s>=start)&(s<end)
        if side!=sideWanted or not active.any():return
        used[active]=True
        f=between(s,start+42,end-40,40)
        p=.17+.12*np.sin((s-apex)*.052)
        low=(.18+p)*f
        high=low+.28+.37*(1-f)
        line=.018+.012*(1-f)
        tile(0,low,color,active)
        tile(low,low+line,WHITE,active)
        tile(low+line,high-line,'b6b9bb',active,True)
        tile(high-line,high,WHITE,active)
        tile(high,1,'22996d',active)

    if k=='barcelona':
        escape(L,745,843,'d32237',813)
        panel(L,843,1029,['158baf',WHITE,'2598b3',None],[.33,.36,.79,1])
        panel(L,1029,1450,['198c70',WHITE,None],[.17,.195,1])
        panel(R,2461,2660,['218966',WHITE,'2da489',None],[.18,.215,.34,1])
        panel(R,3380,3624,['298e72',WHITE,None],[.2,.215,1])
        panel(L,3900,4230,['bc2431','f6c02a','bb2636','f7bf27','c92533','f2bc22','c4202c'],bend=.055)
        panel(L,4230,4540,['218d65',WHITE,None,'df3342'],[.15,.173,.71,1],.065)
    elif k=='hungaroring':
        panel(L,532,769,['288f6b',WHITE,None,'c8363c',WHITE,'27815b'],[.12,.14,.64,.76,.88,1])
        panel(R,1060,1288,['308760',WHITE,None],[.19,.208,1])
        escape(L,2315,2484,'388a73',2408)
        panel(L,3030,3256,['2e8568',WHITE,'288697',None],[.17,.19,.6,1])
        panel(L,3460,3629,['267958',WHITE,'efc634',None],[.13,.15,.64,1])
        panel(L,3971,4242,['2b906e',WHITE,None],[.11,.13,1])
    elif k=='monza':
        escape(L,868,1040,'208761',925)
        escape(R,2070,2247,'26785c',2144)
        for lo,hi in [(3890,4240),(5000,5540)]:
            panel(L,lo,hi,['1a835d',WHITE,'c53339',None],[.065,.13,.195,1])
        panel(R,3882,4233,['258b63',WHITE,None],[.22,.252,1])
    elif k=='imola':
        panel(L,1790,1978,['2b8b5c'])
        panel(L,3475,3635,['1b865e',WHITE,'cd2936',None],[.14,.25,.36,1])
        panel(R,2946,3239,['298e6e',WHITE,None],[.27,.32,1])
    elif k=='madrid':
        panel(L,1517,1565,['c32a42','f0cf2c','c8223c'],[.13,.75,1])
        panel(R,1498,1597,['304c9c','3352b1'],[.25,1])
        panel(R,2747,3017,['d5242d','efbe1c','ce2b31','efbe1c'],[.235,.55,.785,1])
        for turnSide,lo,hi in [(R,373,527),(L,2180,2345),(R,3170,3400),
                               (L,3960,4077),(R,4160,4325),(R,4715,4886)]:
            panel(turnSide,lo,hi,['d22c40','f1b626','d22c40','cd2445','344470'],
                  [.19,.34,.64,.89,1],.061)
        for st in [L,R]:panel(st,2497,3029,['303c65',WHITE,'303c65'],[.34,.39,1])
    elif k=='monaco':
        panel(R,2050,2182,['6d7479',WHITE,None],[.14,.18,1])
        panel(L,2670,2757,['bf2b32',WHITE,None],[.18,.23,1])
    else:return False

    base=many('b3b7b8',c.n).copy()
    base[pit>.31]=rgb('e6e7e8')
    if k=='monaco':base[pit>.31]=rgb('d6947e')
    c.stripe(a,b,0,0,'Runoff',base,4.,~used)
    return True


def wall_paint(c,side,pit,corner,scuff):
    import numpy as np
    from mesh import rgb
    s=c.s
    if c.id=='monaco':
        scuff[:]=rgb('d2d7d6')
        # Matte panels cover much of the Armco on event weekends. Colour
        # follows the onboard sequence. Sponsor graphics are omitted.
        for lo,hi,col in [(63,212,'313641'),(282,524,'593039'),(524,745,'2e6b99'),
                          (745,904,'bc2840'),(904,1141,'2c816b'),(1164,1453,'303340'),
                          (1453,1507,'39476d'),(1507,1894,'706a69'),(1894,2059,'b3223d'),
                          (2059,2340,'643747'),(2340,2433,'313541'),(2452,2522,'b9b7b3'),
                          (2522,2699,'334365'),(2699,2789,'cdac86'),(2789,2972,'e9ad31'),
                          (2972,3301,'373e42')]:
            scuff[(s>=lo)&(s<hi)]=rgb(col)
        bends=np.isin(abs(corner),(1,5,6,7,8,10,11,15,18,19))
        scuff[bends&((s//8)%3==1)]*=.84
    if c.id=='madrid':
        scuff[:]=rgb('c7c6c1')
        for lo,hi,col in [(0,504,'303641'),(504,728,'425348'),(728,1148,'35497a'),
                          (1148,1272,'424958'),(1272,1415,'ad283b'),(1415,1669,'293d69'),
                          (1669,1918,'2486a9'),(1918,2158,'c6bfb2'),(2158,2454,'893c58'),
                          (2454,2743,'293056'),(2743,3301,'ba2636'),(3301,3650,'e1af26'),
                          (3650,3887,'29414b'),(3887,4214,'277961'),(4214,4401,'384553'),
                          (4401,4785,'e3b531'),(4785,5296,'357578'),(5296,5414,'323d47')]:
            scuff[(s>=lo)&(s<hi)]=rgb(col)
        scuff[(s>4785)&(s<5296)&((s//29)%2==0)]=rgb('327b9c')
    if c.id=='hungaroring':scuff[abs(c.start)<320]=rgb('418369')
    if c.id=='zandvoort':scuff[abs(c.start)<225]=rgb('38597a')


# Centreline extents used in both the architectural models and the audio bake.
TUNNELS={'monaco':[(1506,1894,5.93)],'madrid':[(1606,1678,6.05),(4069,4193,5.91)]}
# Fascia and lettering seen from both directions.
# Colour and station estimates from each venue's qualifying film.
YELLOW=('ffca33','9f2124')
GREEN=('076145','e6ede9')
CYAN=('3c9ec2','eefafa')
FOIL=('291e32','f2ddba')
TEAL=(('078445','107b89','2481bd'),'eaffff')
CLARET=('711f42','f8f3ec')
BRIDGE_PAINT={
    ('hungaroring',3704):YELLOW, ('hungaroring',3282):TEAL,
    ('hungaroring',937):FOIL, ('hungaroring',1511):TEAL,
    ('imola',494):('20232b','f7f6f4'), ('imola',2315):TEAL,
    ('imola',3510):('877ca9','fffbf1'), ('imola',4140):YELLOW,
    ('monaco',120):('17181c','f7f7f6'), ('monaco',605):CYAN,
    ('monaco',975):TEAL, ('monaco',2880):YELLOW,
    ('barcelona',1600):CLARET, ('barcelona',2331):YELLOW,
    ('monza',611):YELLOW, ('monza',1965):TEAL, ('monza',4410):CLARET, ('monza',5760):YELLOW,
    ('zandvoort',545):GREEN, ('zandvoort',1020):TEAL, ('zandvoort',1525):CYAN,
    ('zandvoort',2425):YELLOW, ('zandvoort',2810):CLARET, ('zandvoort',3365):YELLOW,
    ('madrid',1020):FOIL, ('madrid',1235):('171819','fbfafa'), ('madrid',1755):CYAN,
    ('madrid',2195):CLARET, ('madrid',3155):('cf1723','f5f4f0'), ('madrid',4495):YELLOW,
    ('madrid',4635):YELLOW, ('madrid',5084):TEAL,
}

WALKS={
    'barcelona':[(2740,'B A R C E L O N A','16223c')],
    'hungaroring':[],
    'zandvoort':[],
    'monza':[],
    'imola':[(4,'I M O L A','a62333')],
    'monaco':[(3062,'M O N T E   C A R L O','a72c33')],
    'madrid':[(4757,'M A D R I D','34413e')],
}


def overhead(c):
    import numpy as np
    from road import between
    values=np.zeros(c.n)
    for a,b,_ in TUNNELS.get(c.id,[]):
        values=np.maximum(values,between(c.s,a,b,10))
    links=[(s,6.) for s,*_ in WALKS[c.id]]
    if c.id=='barcelona':links.append((3368,10.))
    if c.id=='monza':links.extend([(3627,11.),(74,6.)])
    for station,radius in links:
        d=(c.s-station+c.L/2)%c.L-c.L/2
        values=np.maximum(values,np.exp(-.5*(d/radius)**2))
    return values


def fence(c,side,wire):
    for a,b,h in TUNNELS.get(c.id,[]):
        wire[(c.s>a-3)&(c.s<b+2)]=False


def kerb_paint(c,side,corner,paint):
    if c.id not in ('monza','imola'):return
    from mesh import rgb
    # Italian tricolore. A short white panel separates green and red.
    k=(c.s//2.05)%4
    paint[(k==1)|(k==3)]=rgb('f5f2e9')
    paint[k==0]=rgb('288757')
    paint[k==2]=rgb('c82638')


def bed(c,x,y,z,behind):
    if c.id!='monaco':return
    from europe26_port import quay
    # A 23 m terrain cell can span both the retaining wall and the open
    # basin. Sink the terrain beneath the independent level water surface.
    z[x>quay(y)-24]=-6.8


def grove(c,data):
    if c.id not in ('monaco','madrid'):return data
    from europe26_port import quay
    import numpy as np
    trees=data.reshape(-1,5)
    if c.id=='monaco':
        trees=trees[trees[:,0]<quay(trees[:,1])-12]
        avenues=[(L,3271,3439,10,4),(R,97,203,8,6),(L,199,254,9,4),
                 (L,301,636,21,6),(R,529,723,15,4),(L,739,875,11,5),
                 (R,852,991,16,6),(L,930,1105,9,4),(R,966,1103,13,6),
                 (R,1143,1216,8,4),(L,1350,1427,10,6),(R,1898,2055,17,5),
                 (R,2160,2370,12,5),(L,2940,3061,11,6),(L,3073,3111,9,9)]
    else:
        avenues=[(R,512,1417,13,12),(L,714,1441,16,10),(R,1686,1894,19,7),
                 (R,2058,2252,21,9),(L,2977,3262,19,12),(R,3624,4000,19,17),
                 (L,4547,4667,13,7),(L,4885,5267,12,11),(R,4979,5215,13,9)]
    # Use the same instanced trees as the surrounding land cover. Boulevard
    # trunks can stand closer to the fence than the forest scatter does.
    extra=[]
    for side,a,b,step,dist in avenues:
        for s in range(a,b,step):
            j=c.pt(s)
            x=c.away[side]['end'][j]+side*(dist+1.21*np.cos(s))
            p=c.path[j]+c.normal[j]*x
            d,i=c.tree.query(p[:2])
            if d<max(c.edges[L][i],c.edges[R][i])+2.3:continue
            h=10.55+2.16*np.sin(s*2.48)
            if c.id=='monaco' and 288<s<647 and side==L:p[2]+=3.1
            extra.append([p[0],p[1],p[2]-1.1,h,h*.82])
    return np.vstack((trees,extra)).ravel()
