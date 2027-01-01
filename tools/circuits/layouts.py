"""Section art direction. See docs/reference for imagery, dates and caveats.
Positive offsets are left of the physical forward lap. Dimensions in metres.
Apex runoff tuples specify approximate apron, paved escape, gravel and grass
depths OUTSIDE the kerb. The final mesh tapers them and clips at adjacent roads.
"""
from dataclasses import dataclass,field
L,R=1,-1
RED='cc262b'; WHITE='eceae1'; BLUE='1275bb'; GREEN='30956d'; GOLD='f9c323'
@dataclass
class Layout:
    pit:tuple                # side, start / end distances relative to finish
    seating:tuple            # straight stand start, end and roof style
    turf:str                 # cool, meadow, parched, desert
    tree:str
    density:float
    hills:float
    rails:str
    theme:str
    secondary:str
    verge:float
    kerb:tuple=(1.18, RED, WHITE)
    lip:str=GREEN
    traps:dict=field(default_factory=dict)
    stands:list=field(default_factory=list)   # midpoint, side, length, roof
    bridges:list=field(default_factory=list)
    low:tuple=()
    exit_skip:tuple=()
    palm:bool=False

# Lazy imports allow regional sculptors to use Station and the road helpers.
def region(track):
    if track in ('albert-park-gp','miami-gp','montreal-gp','mexico-city-gp','interlagos-gp','las-vegas-gp'):
        import americas26
        return americas26
    if track in ('shanghai-gp','suzuka-gp','bahrain-gp','jeddah-gp','baku-gp','singapore-gp','lusail-gp'):
        import asia26
        return asia26
    if track in ('monaco-gp','barcelona-gp','hungaroring-gp','zandvoort-gp','monza-gp','madrid-gp','imola-gp'):
        import europe26
        return europe26

def data(track,length):
    author=region(track)
    if author:return author.data(track,length)
    t=track.split('-gp')[0];u=lambda f:round(length*f,2)
    if track.startswith('indy-'):
        sport='sport' in track;classic=track in ['indy-f1-2000','indy-gp-historic']
        pit=L if sport else R
        return Layout((pit,-260,260),(-335,333,'double'),'meadow','island_tree_01',.27,3,'oval','597088','cd3226',11,
            (1.12, '2490d0' if 'scca' in track else '719cc4','eeeadd'),'809384',
            {1:(1,5,17,7),2:(.5,3,6,7),4:(.5,2,7,7),6:(.5,2,5,7),7:(.5,2,6,8),8:(1,4,10,8),10:(1,3,10,6)},
            [(397,-pit,122,'open'),(length-466,-pit,222,'double'),(1043,-pit,122,'open')],
            [1402 if sport else 1190,2536],(2,3,8))
    if t=='spa-francorchamps':
        return Layout((R,-207,122),(-174,148,'blade'),'cool','fir_tree_01',.99,117,'forest','bf282d','e7bf2f',8,
            (1.22,'cc2524','f1c027'),'48c68c',
            {1:(1.3,5,23,3),2:(2,7,0,5),3:(1,42,0,3),4:(2,22,6,4),5:(3,19,6,4),6:(1,12,2,4),7:(2,17,14,3),
             8:(2,15,31,3),9:(2,12,4,6),10:(3,27,16,3),11:(3,23,10,3),12:(1,17,10,4),13:(2,21,10,6),
             14:(2,19,8,4),15:(2,9,2,5),16:(3,16,9,5),17:(3,26,16,5),18:(2,18,0,5),19:(1,5,7,6)},
            [(263,L,102,'open'),(759,L,177,'blade'),(1010,L,150,'blade'),(1189,L,98,'open'),(2380,L,72,'open'),(3840,R,167,'open'),(6603,L,130,'covered')],
            [538,1262,2173,3098,4654,5468,6398])
    if t=='silverstone':
        return Layout((R,-238,108),(-198,150,'covered'),'meadow','island_tree_01',.21,7,'airfield','2f589d','c8383f',14,
            (1.26,'202632','f0eeea'),'68c1e6',
            {1:(1.2,11,7,8),2:(1,4,0,10),3:(.75,15,11,7),4:(1,5,6,7),5:(2,8,3,12),6:(1.4,22,17,8),7:(2,25,6,7),8:(1,5,3,6),9:(2,29,16,7),
             10:(1,12,9,8),11:(1,17,0,14),12:(1,15,0,8),13:(2,16,5,5),14:(1,4,21,6),15:(1.3,7,30,5),16:(.6,1.1,25,6),17:(2,9,12,9),18:(2,12,19,7)},
            [(876,R,143,'open'),(1805,R,147,'covered'),(2050,L,146,'covered'),(2369,L,123,'open'),(2834,L,151,'covered'),(3008,L,154,'covered'),
             (3695,R,132,'open'),(3902,R,135,'covered'),(4901,L,229,'open'),(5383,R,119,'open'),(5564,L,160,'covered')],
            [556,1431,2689,3200,4556,5155],(1,6,7,9),(1,))
    if t=='red-bull-ring':
        return Layout((R,-157,171),(-187,207,'blade'),'cool','fir_tree_01',.81,128,'park','4b87c0','faf7f0',11,
            (1.22,'df292b',WHITE),'5ebfea',
            {1:(.34,0,26,4),2:(1.4,8,0,8),3:(.3,0,35,4),4:(.38,0,45,5),5:(1,3,5,5),6:(.3,0,31,5),7:(1,2,26,5),8:(.5,0,22,4),9:(0,0,2.5,26),10:(0,0,2.5,29)},
            [(351,L,124,'open'),(665,L,333,'open'),(993,L,176,'open'),(1243,L,114,'open'),(2210,L,175,'open'),(2861,R,171,'open'),(3832,L,157,'covered')],
            [521,1072,1868,2460,3423])
    if t=='hockenheim':
        return Layout((R,-156,142),(-207,207,'covered'),'cool','pine_tree_01',.89,9,'park','368bc5','efcf4e',9,
            (1.27,'167bbf',WHITE),'3ab9a2',
            {1:(3,18,13,4),2:(2,11,20,6),3:(2,7,6,5),4:(1,7,5,5),5:(1,6,3,8),6:(3,27,29,4),7:(1,7,9,6),8:(3,13,27,4),9:(2,12,14,5),10:(2,10,13,5),
             11:(2,12,17,5),12:(3,7,29,4),13:(3,10,23,4),14:(1,7,5,6),15:(1,7,6,4),16:(1,20,0,4),17:(2,14,8,5)},
            [(323,L,173,'covered'),(2122,L,103,'open'),(2855,R,200,'open'),(3491,L,172,'open'),(3762,R,247,'covered'),(4035,L,151,'covered'),(4286,L,213,'double')],
            [626,1248,1915,2710,3310,3997])
    if t=='brands-hatch':
        return Layout((R,-86,83),(-125,93,'covered'),'cool','island_tree_01',.98,43,'forest','b93c37','dedeba',5.5,
            (.93,'bf3d32','e1e2d5'),'89ba8c',
            {1:(1.1,1.4,29,3),2:(.8,1,14,3),3:(.8,2,10,5),4:(1,2,14,5),5:(.5,0,9,4),6:(.5,0,20,4),7:(.5,0,3,3),8:(.6,0,16,4),9:(1,2,25,4)},
            [(272,L,90,'open'),(3570,L,118,'covered')],[448,1566,3359])
    if t=='cota':
        return Layout((L,-160,192),(-168,176,'blade'),'parched','island_tree_01',.34,38,'park','204984','d53236',11,
            (1.28,'d13132',WHITE),'d3312e',
            {1:(9,21,14,4),2:(3,13,6,6),3:(3,21,5,8),4:(3,13,14,7),5:(3,25,5,6),6:(3,6,12,8),7:(3,8,6,8),8:(3,4,18,4),9:(4,15,7,6),
             10:(4,12,9,9),11:(4,32,4,7),12:(4,47,7,7),13:(5,11,6,5),14:(4,12,4,5),15:(5,16,5,4),16:(4,12,9,5),17:(4,15,8,4),18:(3,18,4,6),19:(4,15,9,6),20:(5,21,0,6)},
            [(651,R,163,'open'),(1357,R,149,'open'),(1860,R,164,'open'),(2565,R,111,'open'),(3750,R,226,'open'),(4281,R,204,'open'),(5032,R,177,'open')],
            [834,1785,2416,3010,3590])
    if t=='mont-tremblant':
        return Layout((L,-55,56),(-60,51,'open'),'cool','fir_tree_01',1,123,'forest','48815d','cf3129',6,
            (.88,'c53530','eeeada'),'b8c5b0',
            {1:(.4,0,6,4),2:(.4,0,8,4),3:(.3,1,8,5),4:(.4,0,7,5),6:(.4,1,11,6),7:(.4,1,6,4),8:(.4,0,10,5),9:(.4,1,8,5),
             10:(.4,0,10,5),12:(.4,1,8,5),14:(.5,2,12,6),15:(.4,1,4,4)},[],[3430])
    if t=='jarama':
        return Layout((R,3,292),(-12,183,'low'),'parched','pine_tree_01',.56,38,'forest','c6c9c9','2780bc',6,
            (1.05,'1376c3','f6cd30'),'228bde',
            {2:(2,3,46,4),3:(2,2,21,5),4:(1.3,1,15,6),5:(1,1,12,6),6:(1,2,6,3),7:(1.5,2,23,5),8:(1,1,8,4),9:(1.5,2,34,5),10:(1,1,9,3),11:(2,2,32,6),12:(2,2,24,5),13:(2,1,16,5)},
            [(711,L,96,'open'),(2810,R,87,'open')],[u(.117),u(.809),u(.986)])
    if t=='portimao':
        return Layout((R,-7,363),(-13,390,'covered'),'parched','tree_small_02',.38,73,'park','d84434','edeade',10,
            (1.24,'c92826',WHITE),'2d9b63',
            {1:(3,16,35,5),2:(1,5,12,4),3:(3,11,19,4),4:(2,12,14,6),5:(3,8,38,4),6:(1,7,12,3),7:(2,7,12,4),8:(2,6,39,5),
             9:(2,7,17,4),10:(3,9,49,5),11:(3,9,38,5),12:(1,5,10,5),13:(2,5,24,5),14:(1,5,14,4),15:(2,19,22,4)},
            [(712,L,215,'open'),(972,L,107,'open'),(2334,L,145,'open'),(2902,L,156,'open'),(3934,L,183,'open')],[504,1489,2196,3155])
    if t=='istanbul':
        return Layout((L,-32,342),(-25,435,'scallop'),'meadow','tree_small_02',.42,51,'park','28689c','ed8a42',13,
            (1.29,'d32524',WHITE),'369881',
            {1:(3.2,28,0,5),2:(2,12,0,6),3:(3,15,9,5),4:(2,21,0,5),5:(2,23,0,5),6:(2,15,4,4),7:(3,23,5,5),8:(8,40,0,6),9:(3,72,0,6),10:(2,14,4,6),
             11:(1,14,6,7),12:(3,79,0,6),13:(1,11,0,3),14:(2,26,0,5)},
            [(u(x),R,n,'open') for x,n in [(.095,66),(.544,60),(.645,112),(.897,104)]],[u(.114),u(.467),u(.76)])
    if t=='sepang':
        return Layout((R,-15,295),(-296,302,'sail'),'meadow','tree_small_02',.80,57,'park','218e88','eab73e',11,
            (1.31,'d32e2d',WHITE),'2baf93',
            {1:(7,2,42,4),2:(2,5,9,6),3:(2,3,51,4),4:(1,5,54,4),5:(1,6,28,6),6:(2,4,48,4),7:(2,6,45,4),8:(2,5,41,6),9:(1,5,44,4),10:(2,4,26,6),
             11:(2,8,39,4),12:(2,6,29,5),13:(4,4,27,5),14:(4,4,34,5),15:(3,5,56,5)},
            [(u(.854),L,558,'sail'),(710,L,153,'covered'),(2400,L,145,'covered'),(3445,L,218,'covered')],[410,1320,2314,3010,4074,4840],palm=True)
    if t=='yas-marina':
        old=track.endswith('2009')
        zones=[(.248,228),(.461,162),(.563 if old else .568,182),(.644 if old else .652,143)]
        traps={i:(2.3,18,0,3) for i in range(1,22 if old else 17)}
        for i,d in ({5:20,6:16,7:34,8:29,9:21,11:43,12:26,13:22,14:16,17:8,18:4,19:3,20:10} if old else {5:53,6:39,7:28,9:53,12:25,13:4,14:3,15:10}).items():traps[i]=(2.2,d,0,2)
        return Layout((L,-148,188),(-146,188,'sail'),'desert','tree_small_02',.15,4,'marina','098aaf','77e0ec',6,
            (1.27,'cf2829','f6f2e5'),'199dc8',traps,[(u(x),R,n,'sail') for x,n in zones],[u(.114),u(.293),u(.519 if old else .523),u(.718),u(.951)],palm=True)
    raise ValueError(track)
