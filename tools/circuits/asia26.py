"""Grand Prix venues in East/Southeast Asia, the Gulf and the Caspian.
The centreline stations start at the finish beam. For observation notes see
docs/reference/asia26.md. Layout dimensions beyond the white lines are art
direction estimates. Keep imports usable from the small offline width audit.
"""
from math import pi, cos, sin, sqrt
import numpy as np
from layouts import Layout, L, R, WHITE


# Track-relative colour cues, kept independent of sponsor artwork.
YELLOW=('ffcc28','af2035')
INDIGO=('242151',WHITE)
NAUTICAL=('111b38',WHITE)
CLARET=('751d49',WHITE)
TWO_TONE=(('158851','027f9b','2172bd'),WHITE)
GREEN_GOLD=('075e3a','f5cd83')
BRIDGE_PAINT={
    ('shanghai',228):(('134c39','192748'),WHITE),
    ('suzuka',338):(('c31e28','121621','c31e28'),WHITE),
    ('bahrain',284):NAUTICAL, ('jeddah',288):('532a71',WHITE),
    ('baku',142):CLARET, ('singapore',175):NAUTICAL, ('lusail',310):CLARET,
    ('shanghai',1380):INDIGO, ('shanghai',1740):CLARET,
    ('shanghai',3938):YELLOW, ('shanghai',4380):YELLOW, ('shanghai',5058):TWO_TONE,
    ('suzuka',3360):TWO_TONE, ('suzuka',4490):('1b1b20',WHITE),
    ('suzuka',5270):CLARET, ('suzuka',5780):(('c31e28','121621','c31e28'),WHITE),
    ('bahrain',1170):YELLOW, ('bahrain',4770):('242076',WHITE), ('bahrain',5145):NAUTICAL,
    ('jeddah',2755):CLARET, ('jeddah',3330):INDIGO, ('jeddah',3937):NAUTICAL,
    ('jeddah',4746):('c62129',WHITE), ('jeddah',5383):TWO_TONE, ('jeddah',5905):('532a71',WHITE),
    ('baku',1220):YELLOW, ('baku',2300):GREEN_GOLD, ('baku',3505):TWO_TONE,
    ('baku',4233):NAUTICAL, ('baku',4897):GREEN_GOLD,
    ('baku',5225):('9886c0',WHITE), ('baku',5680):('9886c0',WHITE),
    ('singapore',335):('820d2b',WHITE), ('singapore',1611):YELLOW, ('singapore',2399):INDIGO,
    ('singapore',3344):('126ddc',WHITE), ('singapore',3755):TWO_TONE, ('singapore',4208):TWO_TONE,
    ('lusail',1235):INDIGO, ('lusail',1595):INDIGO, ('lusail',2340):TWO_TONE,
    ('lusail',3640):NAUTICAL, ('lusail',4118):NAUTICAL, ('lusail',4725):YELLOW,
}


def data(track, length):
    if track == 'shanghai-gp':
        return Layout((R, -87, 302), (-105, 315, 'double'),
            'meadow', 'island_tree_01', .64, 4, 'airfield', '27527b', 'ce3730', 7.3,
            (1.19, 'dd302e', 'e5e9e8'), '41a88e',
            {1:(1.8,17,25,4), 2:(.9,16,18,6), 3:(.8,14,0,5), 4:(1,8,0,7),
             5:(.4,5,5,12), 6:(1.5,14,22,5), 7:(1,4,38,5), 8:(1.1,7,27,6),
             9:(.8,6,12,4), 10:(.8,11,5,8), 11:(2.4,21,11,5), 12:(1,5,0,9),
             13:(1.4,24,5,7), 14:(1,19,22,6), 15:(1,8,9,7), 16:(1.3,11,23,5)},
            [(456,L,214,'open'), (640,L,121,'open'), (1098,R,147,'low'),
             (1504,L,114,'open'), (1649,L,97,'open'), (3301,L,112,'open'),
             (4591,L,246,'open'), (4591,R,246,'open'), (5107,R,118,'open')],
            [1380,1740,3938,4380,5058], (1,2,7,8,13), (2,9,14))
    if track == 'suzuka-gp':
        return Layout((R, -62, 338), (-100, 370, 'double'),
            'parched', 'tree_small_02', .94, 49, 'park', 'b4272c', 'f4f3ee', 7.4,
            (1.21, 'de2825', 'f3efe6'), '3aa369',
            {1:(1.6,7,33,6), 2:(1.2,3,36,4), 3:(.6,1,20,10), 4:(.8,2,19,6),
             5:(.5,2,17,8), 6:(.9,4,23,9), 7:(1.2,7,24,4), 8:(1.2,1,25,3),
             9:(1.7,3,21,5), 10:(.6,1,0,9), 11:(1.2,2,23,6), 12:(.5,1,0,6),
             13:(.8,2,29,4), 14:(1.4,6,27,6), 15:(3,18,20,6), 16:(3.3,19,10,6),
             17:(2,12,4,5), 18:(1.5,6,3,5)},
            [(517,L,208,'open'), (681,L,96,'open'), (836,L,111,'open'), (990,L,102,'low'),
             (1252,L,98,'open'), (1513,L,117,'low'), (1739,R,107,'low'), (2801,R,106,'open'),
             (2925,R,91,'open'), (4012,R,83,'low'), (5099,R,89,'low'), (5342,L,110,'open'),
             (5484,L,136,'open'), (5627,L,80,'open')],
            [3360,4490,5270,5780], (1,7,12,15,18), (3,4,5,8,16))

    if track == 'bahrain-gp':
        return Layout((R, -64, 347), (-60, 314, 'sail'),
            'desert', 'island_tree_01', .085, 18, 'airfield', '263971', 'dc3841', 6,
            (1.26, 'd82632', 'f4f2ea'), '1c4895',
            {1:(.75,32,12,7), 2:(.45,17,0,7), 3:(.5,17,0,4), 4:(.6,34,13,7),
             5:(.55,19,0,5), 6:(.72,28,0,5), 7:(.55,16,0,8), 8:(.46,29,6,6),
             9:(.54,16,0,3), 10:(.64,35,0,6), 11:(.6,36,0,5), 12:(.7,28,14,8),
             13:(.68,35,2,5), 14:(.66,38,12,6), 15:(.51,19,0,6)},
            [(558,L,168,'sail'), (705,L,117,'sail'), (1373,L,156,'sail'),
             (3296,R,157,'sail'), (4729,L,159,'sail'), (5215,L,120,'sail')],
            [1170,4770,5145], (3,5,7,9,12,15), (1,5,8,14), True)
    if track == 'jeddah-gp':
        return Layout((L, -51, 229), (-143, 331, 'covered'),
            'desert', 'island_tree_01', .05, 3, 'marina', '45319d', '18b9ac', .95,
            (1.03, '269669', 'f4f4e9'), '109aa4',
            {1:(.48,22,0,.6), 2:(.38,15,0,.75), 3:(.4,6,0,.9), 4:(.44,11,0,.7),
             7:(.44,14,0,.7), 10:(.37,8,0,.74), 13:(.46,15,0,.65), 16:(.45,7,0,.7),
             17:(.5,8,0,.6), 22:(.44,12,0,.72), 23:(.4,6,0,.6), 27:(.5,16,0,.8)},
            [(399,R,104,'covered'), (563,R,135,'open'), (905,R,120,'covered'),
             (1288,R,146,'covered'), (1527,L,96,'open'), (3313,R,182,'covered'),
             (3538,R,127,'open'), (3842,L,118,'open'), (5584,R,112,'open')],
            [2755,3330,3937,4746,5383,5905],
            (3,5,6,9,11,13,14,15,19,20,21,25,26), (1,3,4,7,9,11,14,18,20,21,22,24,25), True)
    if track == 'baku-gp':
        return Layout((L, -163, 174), (-123, 199, 'open'),
            'meadow', 'tree_small_02', .49, 18, 'marina', '653349', '5ba597', 1.2,
            (1.03, 'ce252f', 'f0ede4'), '606569',
            {1:(.35,17,0,.7), 2:(.3,12,0,.72), 3:(.4,14,0,.8), 4:(.26,7,0,.6),
             5:(.4,8,0,.73), 6:(.28,7,0,.9), 7:(.31,6,0,.8), 15:(.2,12,0,.6),
             16:(.3,18,0,.7)},
            [(237,R,85,'open'), (393,R,104,'open'), (587,R,121,'covered'),
             (1412,R,87,'open'), (1620,R,64,'open'), (2124,R,74,'open'),
             (4047,R,69,'open'), (4221,R,127,'open'), (5272,R,150,'covered'),
             (5593,R,132,'covered'), (5780,R,90,'open')],
            [967,1220,2300,3505,4233,4897,5225,5680],
            (8,9,10,11,12,13,14,17,18,19,20), (2,4,5,7,8,9,10,11,12,13,14,17,18,19,20))
    if track == 'singapore-gp':
        return Layout((L, -130, 224), (-83, 300, 'open'),
            'meadow', 'island_tree_01', .82, 2, 'marina', '18376e', 'ffcd2d', 1.2,
            (1.02, 'ca3134', 'edeaea'), '646a72',
            {1:(.62,22,0,.8), 2:(.48,11,0,.8), 3:(.57,18,0,.6), 5:(.39,9,0,.6),
             7:(.42,12,0,.55), 8:(.31,7,0,.54), 9:(.38,9,0,.73), 10:(.38,8,0,.78),
             13:(.32,7,0,.6), 14:(.4,11,0,.6), 16:(.42,14,0,.6), 17:(.5,13,0,.85),
             18:(.35,9,0,.7), 19:(.6,12,0,.68)},
            [(414,R,129,'open'), (561,R,121,'open'), (622,L,76,'open'),
             (1685,R,134,'open'), (1880,R,122,'covered'), (2095,L,67,'open'),
             (2422,L,213,'open'), (3029,R,67,'open'), (3516,L,125,'open'),
             (3701,L,83,'open'), (4347,L,92,'open'), (4580,R,116,'open')],
            [335,1611,2399,3344,3755,4208],
            (4,6,11,12,15,18,19), (1,2,4,6,8,10,11,12,15,16,18), True)
    if track == 'lusail-gp':
        return Layout((R, -84, 318), (-138, 327, 'blade'),
            'desert', 'island_tree_01', .035, 4, 'airfield', '872045', '5fc5dd', 4.6,
            (1.26, '9d244f', 'eeefee'), 'af4166',
            {1:(5,21,24,5), 2:(4,17,24,5), 3:(4,21,12,6), 4:(4.5,22,22,5),
             5:(4,23,23,6), 6:(4,25,16,5), 7:(4,24,23,5), 8:(4,13,17,6),
             9:(3,18,15,6), 10:(4,23,14,6), 11:(4,21,19,5), 12:(4,19,18,5),
             13:(4,20,27,6), 14:(4,28,27,6), 15:(4,25,19,5), 16:(4,26,24,6)},
            [(479,L,141,'open'), (708,L,145,'open'), (863,L,115,'open'), (1143,R,108,'open'),
             (1311,L,113,'open'), (4180,L,129,'open'), (4707,R,110,'open'), (4976,L,148,'open')],
            [1235,1595,2340,3640,4118,4725],
            (3,4,5,11,12,13,14), (4,12,13))


def title(c):
    return {'shanghai':'S H A N G H A I', 'suzuka':'S U Z U K A', 'bahrain':'B A H R A I N',
            'jeddah':'J E D D A H', 'baku':'B A K U', 'singapore':'S I N G A P O R E',
            'lusail':'L U S A I L'}[c.id]


def urban(c):
    return c.id in ('baku','jeddah','singapore')


def levels(c):
    return 3 if c.id == 'jeddah' else 2


# Piastri's 2025 pole lap at 9.6, 23.1, 36.5, 47 and 82 seconds.
# Each apex has a striped marker. At T4 a low barrier remains behind it.
# The other islands are open. Align the 4 m rail and 6 m fence seams.
# Turn, inside edge, start, end, paving, open.
_SAKHIR_ISLANDS = (
    ('T1',  R,  684,  804, '292835', True),
    ('T4',  R, 1488, 1596, 'eee5d4', False),
    ('T8',  R, 2196, 2364, 'eee8dc', True),
    ('T10', L, 2640, 2820, 'eee8dc', True),
    ('T14', R, 4872, 4992, '373542', True),
)


# The Corniche changes color in short sections. Boundaries were estimated
# against the Verstappen qualifying clock, including the inside islands.
# Each record is (side, start, end, minimum paving, colors from the kerb).
_CORNICHE = (
    (L, 482, 566, 4.7, ('2659a7','19adbd','add942','764aae')),
    (R, 539, 600, 6.2, ('7947a9','adce47','f7bd36','db5c68')),
    (L, 600, 676, 2.4, ('1588bd','2ba9d2')),
    (R, 1318, 1491, 4.9, ('714da9','da4485','9c3ea0')),
    (L, 1513, 1705, 4.4, ('d23470','ea648f','be2155')),
    (R, 1706, 1838, 5.4, ('8acb48','f4c537','e14787')),
    (R, 2273, 2491, 3.7, ('2377bb','178cc2')),
    (R, 2715, 2968, 2.9, ('46bfcc','27b2b5')),
    (L, 3110, 3230, 4.1, ('dfa527','f1c641')),
    (R, 4231, 4435, 4.6, ('2765ad','1e71b6')),
    (R, 5478, 5671, 3.8, ('207eb9','21a794')),
    (L, 5859, 6089, 3.2, ('325b9f','b03869','ba4274')),
)


# Lusail's color blocks span several turns. Rows give end station, leading
# paint on the left and right, then two colors toward the gravel.
_LUSAIL = (
    (671, 'dc648b','e98043','d74c73','8e52aa'),
    (1813,'ed9232','ee922f','edaa47','c75266'),
    (2107,'f09931','db543c','b8325c','e9b136'),
    (2258,'2994cc','7654aa','68b967','f1ad38'),
    (2540,'376bd0','6257b8','23b5cc','ec9237'),
    (2731,'6f50b5','25b3d2','3f66b6','72ba68'),
    (2908,'6b55bc','25aecf','74bd58','f0a233'),
    (3103,'6563bd','32b2ce','3866b6','70bb69'),
    (3416,'eca239','7560bf','7262c1','54bfa6'),
    (3623,'ee9232','6351ae','eeb046','2ba2bb'),
    (4170,'d85268','d8475f','2eafbf','4665b9'),
    (4389,'be4762','cc3657','c83b5f','95bc42'),
    (4606,'d33d58','e04659','7aba52','dfa830'),
    (4890,'d15173','e67868','3e81ba','55bad3'),
    (5150,'c85077','cb317f','a8418f','de7484'),
)


def shoulders(c, side, corner, kerb, crest, rib, rim, apron, tarmac, stones, grass):
    """Shape narrow street margins separately from the permanent road courses."""
    from mesh import rgb
    from road import between
    s = c.s
    if c.id == 'shanghai':
        blue = np.isin(corner, [-1,-2,-6,7,-8,-9,-14,16])
        rim[blue] = rgb('51aeda')
        apron[blue] = np.minimum(.27,apron[blue])
        # Short red pads under the two opening spirals give way to long
        # green exit strips, particularly on the banked back-straight exit.
        for flank,start,end,w,color in [
                (L,862,937,1.04,'d43330'), (R,1548,1621,.88,'cc3431'),
                (L,1636,1758,2.14,'34ac6b'), (R,2525,2629,2.31,'2eaa72'),
                (R,2684,2813,1.62,'30a370'), (L,3465,3662,2.32,'2a9d6b'),
                (L,4806,4913,2.53,'358f68'), (R,5168,5247,2.09,'2c966a')]:
            if flank == side:
                patch = between(s,start,end,13)
                rim[patch>0] = rgb(color)
                apron += (w-apron)*patch
        if side == R:
            flower = between(s, 3275, 3488, 48)
            tarmac[:] = np.maximum(tarmac, flower*13)
    elif c.id == 'suzuka':
        rim[np.isin(corner,[2,6,9,14,15,16])] = rgb('47b36e')
        apron[np.isin(corner,[2,9,14,15,16])] *= 1.45
        # Small inside gutter on the fast kink. Leave space for the underpass.
        if side == R:
            tarmac[:] = np.maximum(tarmac, 2.1*between(s,5290,5402,23))
        # The red/white exit and green strip last to the bridge.
        if side == L:
            exit9 = between(s,2482,2543,13)
            kerb[:] = np.maximum(kerb,1.04*exit9)
            apron[:] += (1.64-apron)*exit9
            rim[exit9>0] = rgb('2a9452')
            tarmac[:] = np.maximum(tarmac,1.62*exit9)
        pinch = between(s, 2500, 2635, 35)
        grass *= 1-.66*pinch
        stones *= 1-.88*pinch
    elif c.id == 'bahrain':
        tarmac[:] = np.maximum(tarmac, 4.2)
        apron[:] = np.maximum(.16, np.minimum(.4, apron))
        # The short irrigated bank runs from the pit entry almost to T1.
        if side == L:
            bank = between(c.start,-112,644,31)
            tarmac *= 1-bank
            apron += (4.12-apron)*bank
            grass *= 1-.85*bank
            rim[bank>0] = rgb('599633')
        # Move the inner verge into the paving while preserving the
        # shoulder envelope where the two legs of each hairpin meet.
        for _,flank,start,end,color,_ in _SAKHIR_ISLANDS:
            if side != flank:
                continue
            island = between(s,start+18,end-18,18)
            strip = (2.2-apron)*island
            apron += strip
            tarmac -= strip
            tarmac += grass*island
            grass *= 1-island
            rim[island>0] = rgb(color)
        for flank,start,end,width,color in [
                (L,780,854,2.5,'619539'),(R,941,1030,2.6,'5f963a'),
                (R,1834,1910,2.82,'eeb737'),(L,1943,2038,2.21,'274d95'),
                (R,2582,2698,2.3,'a43771'),(L,3411,3495,2.74,'305cb4'),
                (R,3794,3866,2.71,'e0a83a'),(L,3912,3981,1.86,'a82e5a'),
                (L,4238,4331,1.94,'cc4034')]:
            if flank == side:
                pad = between(s,start,end,12)
                apron += (width-apron)*pad
                rim[pad>0] = rgb(color)
    elif c.id == 'lusail':
        # The entry shoulders are painted as well as the escape roads.
        start = 485
        for end,left,right,_,_ in _LUSAIL:
            rim[(s >= start) & (s < end)] = rgb(left if side==L else right)
            start = end
        apron[:] = np.where(corner < 0, 3.4, np.maximum(.68,apron))
        tarmac[:] = np.maximum(np.where(corner < 0, 6.6, 3.2), tarmac)
        if side == L:
            tarmac[:] = np.maximum(tarmac,4.5*between(c.start,-230,517,55))
    elif urban(c):
        # Straights run just a few feet from concrete. Braking escapes open
        # beyond the *outside* edge while the inner apex stays tight.
        wide = {'jeddah':[1,2,3,4,7,10,13,16,17,22,23,27],
                'baku':[1,2,3,4,5,6,7,15,16],
                'singapore':[1,2,3,5,7,8,9,10,13,14,16,17,18,19]}[c.id]
        tarmac[~np.isin(corner,wide)] *= .16
        if c.id == 'jeddah':
            rim[:] = rgb('159fbd')
            apron[:] = np.where(corner < 0, .27, np.maximum(.16, .59*apron))
            tarmac[:] = np.maximum(tarmac, .36)
            for flank,start,end,width,colors in _CORNICHE:
                if side != flank:
                    continue
                area = between(s,start,end,13)
                tarmac[:] = np.maximum(tarmac,width*area)
                rim[area>0] = rgb(colors[0])
        elif c.id == 'baku':
            pinch = between(s,2641,2991,45)
            kerb *= 1-.79*pinch
            crest *= 1-.94*pinch
            apron *= 1-.98*pinch
            grass *= 1-.67*pinch
            tarmac *= 1-.98*pinch
            # Short, low panels on entry to the castle and at the left apex.
            pad = between(s,2732,2748,5) if side == R else between(s,2749,2759,4)
            kerb += (.52-kerb)*pad
            crest += (.012-crest)*pad
            if side == R:
                # The T7 island ends before the left track-out kerb starts.
                cut = between(s,2510,2598,8)*(1-between(s,2543,2559,6))
                kerb *= 1-cut
                crest *= 1-cut
                rib *= 1-cut
                grass += (.46-grass)*between(s,2572,2636,12)
                apron *= 1-between(s,2572,2636,12)
                # Give the outer T12 fence enough room for the 6 m chord
                # across the corner. The 7.6 m castle pinch is well behind.
                grass += 1.14*between(s,2891,2949,18)
                # Keep the downhill braking wall close until the T15 escape.
                escape = np.interp(s,[3748,3764,3773,3790],[.32,7.8,8.4,.28])
                tarmac -= np.maximum(0,tarmac-escape)*between(s,3710,3840,25)
            if side == L:
                # The two legs of Neftchilar Avenue share a narrow median.
                # Match the opposing shoulders so kick-out kerbs and escape
                # lanes cannot grow through the central concrete barriers.
                median = np.maximum(between(s,2186,2542,15),between(s,4720,5083,15))
                kerb *= 1-median
                crest *= 1-median
                rib *= 1-median
                apron *= 1-median
                tarmac *= 1-median
                grass += (.74-grass)*median
                # The T7 exit kerb finishes against concrete, before the
                # tree-lined straight. Keep the shared road median intact.
                exit_lane = between(s,2574,2626,11)
                tarmac *= 1-exit_lane
                apron *= 1-exit_lane
                grass += (.4-grass)*exit_lane
                pad = between(s,2574,2592,5)
                kerb += (1.13-kerb)*pad
                crest += (.012-crest)*pad
                # T15 has a temporary, kerbed green island with an asphalt
                # strip behind it. The wall is set back from the delineator.
                pocket = between(s,3738,3798,10)
                kerb *= 1-pocket*(1-between(s,3762,3774,5))
                crest *= 1-.64*pocket
                rib *= 1-.81*pocket
                apron += (2.84*between(s,3765,3771,5)-apron)*pocket
                tarmac += (2.15*between(s,3758,3780,10)-tarmac)*pocket
                grass += (.53-grass)*pocket
                rim[(s>=3750)&(s<=3788)] = rgb('31915e')
        else:
            if side == R:
                yellow = between(c.start,-134,327,17)
                rim[yellow > 0] = rgb('e9b715')
                apron[:] += (1.13-apron)*yellow
            # T4 is a painted street edge. At the modern T16/17 chicane,
            # the wrap gives way to a blue island and a yellow exit apron.
            kerb *= 1-between(s,659,736,11)
            if side == R:
                island = between(s,4329,4364,17)
                exit_lane = between(s,4434,4519,22)
                apron += (5.1-apron)*island
                apron += (1.38-apron)*exit_lane
                rim[island > 0] = rgb('34497f')
                rim[exit_lane > 0] = rgb('f3bf2d')
            else:
                island = between(s,4396,4437,15)
                apron += (3.9-apron)*island
                rim[island > 0] = rgb('f8c32a')
            pinch = between(s,2872,3003,31)
            tarmac *= 1-.99*pinch
            grass *= 1-.68*pinch
            kerb *= 1-.58*pinch


def runoff(c, side, a, b, corner, pit):
    from mesh import many, rgb
    painted = np.zeros(c.n, dtype=bool)
    s = c.s

    def bands(mask, palette, boundaries):
        on = mask & (pit < .07) & (np.abs(b-a) > .5)
        painted[on] = True
        left = a
        for fraction, color in zip([*boundaries, 1.], palette):
            right = a + (b-a)*fraction
            c.stripe(left, right, 0, 0, 'Paint', color, 4.7, on)
            left = right

    # Tile directly in the surface to avoid z-fighting against the tarmac.
    if c.id == 'lusail':
        # Long diagonal fans with sharp points, broad blocks on the inside,
        # and the blue tessellated band underneath the start gantry.
        lead = .5+.5*np.sin(.031*s)
        wave = 1.-abs(c.start/7.2 % 2 - 1.)
        start = 485
        for end,left,right,middle,outer in _LUSAIL:
            bands((s>=start)&(s<end), [left if side==L else right,middle,outer],
                  [.18+.34*lead, .58+.30*lead])
            start = end
        bands((s>=start)|(s<485), ['d84367','e6e7e5','3695c9','b1e2ee','4264ac','dc3660'],
              [.11,.16,.20+.47*wave,.29+.49*wave,.89])
    elif c.id == 'bahrain':
        teeth = 1.-abs(s/16 % 2 - 1.)
        bands(np.isin(corner,[1,4,8,14]), ['b7b4b6','29488b','f2eee3','d53540',
              'eee8d9','29488b','bcb5a9'], [.31, .34, .39+.17*teeth, .66, .73, .76])
        bands(np.isin(corner,[6,9]), ['769eca','514786','ab4478','e6dabc'],
              [.29+.16*teeth,.61,.76+.18*teeth])
        bands(np.isin(corner,[10,11]), ['2b519f','e6d9c5','d7b398','375998'],
              [.13+.22*teeth,.41,.76])
        bands(np.isin(corner,[12,13]), ['c8b086','edcd69','ba4656','315b9a'],
              [.14,.35+.19*teeth,.72+.17*teeth])
    elif c.id == 'jeddah':
        wave = .5+.5*np.cos(s*.051)
        for flank,start,end,_,colors in _CORNICHE:
            if side == flank:
                edges = [j/len(colors)+.19*(wave-.5) for j in range(1,len(colors))]
                bands((s>=start)&(s<end), colors, edges)
        bands((~painted)&np.isin(corner,[1,2,3,4,7,10,13,16,17,22,23,27]),
              ['2493c3','22c3bf','6351a4'], [.18+.23*wave,.53+.2*wave])
    elif c.id == 'shanghai' and side == R:
        wave = .5+.5*np.sin((s-3266)*.079)
        bands((s>3240)&(s<3530), ['2751a1','6639ac','9b54b7','e893b8','6436ac'],
              [.09,.23+.18*wave,.56+.14*wave,.75+.19*wave])
    elif c.id == 'suzuka':
        green = many('38a665', c.n).copy()
        green[np.floor(s/3)%2 == 1] = rgb('edece6')
        ramp=1.-abs(s/3.6 % 2 - 1.)
        bands(np.isin(corner,[2,9,14]), ['39a65f', green, '3a9d59','b5b5b0'],
              [.02+.08*ramp,.32+.09*ramp,.47])
        bands(np.isin(corner,[15,16,17]), ['3ab16b','c2c4c1'], [.57])
    else:
        return False
    col = many('b4b9bc',c.n).copy()
    col[pit>.3] = rgb('f1f2f3')
    c.stripe(a,b,0,0,'Runoff',col,4,~painted)
    return True


def wall_paint(c, side, pit, corner, scuff):
    from mesh import rgb
    # Section colors stand in for the ad wraps seen in the pole lap.
    wraps = {
        'jeddah':[(0,'5032a4'),(374,'e0bb32'),(909,'199f9e'),(1280,'263562'),
                  (1720,'f4f2e9'),(1990,'289388'),(2632,'223966'),(3122,'268077'),
                  (3729,'304882'),(4198,'b33745'),(4573,'256864'),(5155,'3151a5'),
                  (5570,'1c8881'),(5820,'5139ad')],
        'baku':[(0,'572435'),(526,'dfb126'),(1058,'273f65'),(1464,'bc3838'),
                (1970,'6e2943'),(2370,'235c3b'),(2556,'1d1c24'),(2572,'e7e6e2'),
                (2772,'252434'),(3019,'26354d'),(3655,'194938'),(3966,'786083'),
                (4258,'1d5549'),(5138,'642842')],
        'singapore':[(0,'1d3877'),(384,'d8ad34'),(899,'e7ded5'),(1298,'226e52'),
                     (1572,'e9c32e'),(1817,'592945'),(2194,'183362'),(2587,'b63033'),
                     (3001,'1e4781'),(3097,'318ec2'),(3445,'308358'),(3699,'383f5d'),
                     (4010,'168885'),(4297,'243e74'),(4608,'193364')]}
    if urban(c):
        for start, col in wraps[c.id]:
            scuff[c.s >= start] = rgb(col)
        scuff[(c.s % 97) < 5] *= .75
    elif c.id in ('bahrain','suzuka','lusail'):
        scuff[:] = rgb(c.a.theme)
        scuff[(c.s % 20) < 4] = rgb('d9dcdf')
    if c.id == 'suzuka':
        scuff[(c.s>2230)&(c.s<2708)]=rgb('244a9c')
        scuff[(c.s>=2708)&(c.s<2768)]=rgb('e8e7db' if side==R else '302e2e')
        if side==R:
            scuff[(c.s>=2768)&(c.s<2849)]=rgb('227f84')
            scuff[(c.s>=2849)&(c.s<2875)]=rgb('29569e')
    if c.id == 'singapore' and side == R:
        scuff[(c.start > -90) & (c.start < 326)] = rgb('1d1c22')
    if c.id == 'baku':
        if side == R:
            scuff[(c.s>=2464)&(c.s<2516)] = rgb('c2c7c5')
        scuff[(c.s>=3656)&(c.s<3896)&(c.s%16<8)] = rgb('283574')


def barrier_gap(c, side, s):
    gap = False
    if c.id == 'bahrain':
        for _,flank,start,end,_,opened in _SAKHIR_ISLANDS:
            if opened and side == flank:
                gap |= (s >= start) & (s < end)
    return gap


def fence(c, side, wire):
    if c.id=='suzuka':
        wire[(c.s>2444)&(c.s<2642)]=False


# Separate real building overhangs from the lightweight timing banners.
# Width is the distance travelled under the soffit.
_OVERPASSES = {
    'shanghai': [(-57,34),(279,28)],
    'singapore': [(724,6.2),(1161,5.6),(4245,15),(4446,23)],
    'jeddah': [(295,7),(3544,10)],
}


def overhead(c):
    from road import between
    mask = np.zeros(c.n)
    for mid, width in _OVERPASSES.get(c.id,[]):
        s = (c.s-mid+c.L/2)%c.L-c.L/2
        mask = np.maximum(mask,between(s,-width*.5,width*.5,4))
    return mask


def roof(q,x,w,d,i,n,h):
    """Distinctive canopies follow each garage bay, with lit leading edges."""
    c = q.c.id
    if c == 'bahrain':
        # The eaves follow a shallow catenary between the tent peaks.
        q.canopy(x-2.74, 0, h+.8, w+4.6, d+.18, 'sail')
        q.box(x-2.63,0,h+.41,.17,d+.1,.2,'fad9a8','Lamp')
        return True
    if c in ('jeddah','lusail','singapore'):
        q.box(x+w*.39,0,h-.1,w+6,d+.2,.48,'d4d4d3','Roof')
        q.box(x-4.63,0,h-.12,.32,d+.18,.4,'304d68','Facade')
        light = {'lusail':'735cf9','singapore':'ffcc53','jeddah':'66fdcc'}[c]
        q.box(x-4.82,0,h+.01,.08,d+.18,.15,light,'Neon')
        if c == 'jeddah':
            # Changing roof bow and triangular brise-soleil above the glazed strip.
            def edge(t):
                phase=(i+t)*pi*6/n
                return (x-4.65-1.25*cos(phase),(t-.5)*d,h+1.12+1.03*sin(phase))
            for j in range(3):
                u,v=edge(j/3),edge((j+1)/3)
                q.panel([u,v,(x+w,v[1],h+.3),(x+w,u[1],h+.3)],'ece9df','Roof')
                q.rod(u,v,.18,'9bfeef','Neon')
                q.rod(u,(x-2.56,u[1]+1.58,h-3.88),.1,WHITE)
            q.box(x-2.37,0,h-3.93,.27,d+.23,.22,'e4f2e7','Lamp')
        elif c == 'lusail':
            q.box(x-1.55,0,h-3.27,.23,d+.04,.17,light,'Neon')
            if i%5 == 0:
                q.box(x-2.9,0,h+2.32,.43,3.84,4.54,'ddf3ff','Lamp')
            for j in (-1,1):
                q.rod((x-1.1,d*.42*j,h-3.42),(x-4.5,d*.25*j,h),.11,WHITE)
        else:
            for j in (-1,1):
                q.rod((x+w*.42,d*.49*j,h),(x+w*.42,d*.49*j,h+5.42),.112,WHITE)
                q.rod((x-4.5,d*.49*j,h),(x+w*.42,d*.49*j,h+5.2),.067,WHITE)
        return True
    return False


def _lights(c):
    """Staggered lighting runs with short spans in the fenced street sections."""
    from structures import Station
    street = urban(c)
    singapore = c.id == 'singapore'
    step = 29 if singapore else (34 if street else 49)
    for side in (L,R):
        for s in np.arange(0 if side == L else step*.51,c.L,step):
            if barrier_gap(c,side,s):
                continue
            q = Station(c,s,side,'Floodlights')
            if abs(c.start[q.i]) < 335 and side == c.a.pit[0]:
                continue
            if any(abs((s-mid+c.L/2)%c.L-c.L/2)<width/2+4 for mid,width in _OVERPASSES.get(c.id,[])):
                continue
            x = q.wall+.58
            if not q.clear(x,0,.43,.43,.38):
                continue
            z = (9.3 if singapore else 12.3) if street else 18.7
            reach = 2.7 if street else 1.07
            q.rod((x,0,-3),(x,0,z),.104 if street else .147,'737a82',n=5)
            q.rod((x,0,z-.26),(x-reach,0,z+.32),.094,'b1b4b5')
            if street:
                q.rod((x,0,z-1.6),(x-reach*.72,0,z),.06,'b5b7b9')
            # The tilted lens is one luminous plane per fitting, including
            # its lower side from the driver's seat. Avoid actual point lights.
            a = x-reach
            q.flood(a-.22,0,z+.11)
            span = 1.21 if street else 1.82
            q.box(a,0,z+.4,.66,span*2+.1,.48,'666f76','Steel')
            # An approaching driver sees the canted ends of the fitting.
            # The long face alone reads as a dark edge at racing speeds.
            for end in (L,R):
                y = end*(span+.083)
                for group in (-1,1):
                    u=a+group*.277
                    q.panel([(u-.245,y,z+.59),(u+.245,y,z+.59),
                             (u+.245,y+end*.15,z+.066),(u-.245,y+end*.15,z+.066)],
                            'e7f1ff','Lamp')
            count = 2 if street else 3
            for j in range(count):
                y1 = -span+j*2*span/count
                y2 = y1+2*span/count-.064
                q.panel([(a-.48,y1,z+.47),(a-.48,y2,z+.47),(a+.22,y2,z-.062),
                         (a+.22,y1,z-.062)], 'e4f1ff', 'Lamp')


def _crossing(c, station, depth, height, span, city=False):
    from structures import Station
    q=Station(c,station,L,'Overpass')
    fascia={724:'ffca27',1161:'0c858e',4446:'162041'}.get(station,'d4d4cc') if c.id=='singapore' else 'd4d4cc'
    q.box(0,0,height,span,depth,1.23,'aaa8a2','Bridge')
    for side in (L,R):
        y = depth*.5*side
        q.box(0,y,height+.63,span,.28,1.5,fascia,'Bridge')
        q.box(0,y,height+1.77,span,.09,.079,'b9c0c8','Steel')
        q.box(0,y,height-.094,span,.45,.16,'ffc282' if city else '8de6e3','Neon')
        for x in np.arange(-span*.5,span*.5,3.5):
            q.box(x,y,height+1.55,.08,.09,.5,'b9c0c8','Steel')
        for x in np.arange(15,span/2,32):
            if q.clear(x*side,0,2.7,depth+2,4):
                color='e7b740' if city and station>4300 else '8e8e90'
                q.box(x*side,0,height*.5-2,2.21,depth*.77,height+4,color,'Bridge')
        for x in np.arange(-span*.5+1,span*.5,7):
            q.box(x,side*depth*.31,height-.73,.53,1.95,.16,'f4e6d2','Lamp')


def _wheel(q, radius, hub, seats, rim, lit=False):
    """Rim trusses, opposed hubs, suspension cables and upright cabins."""
    scale = radius/30.
    for sign in (L,R):
        for foot in (L,R):
            q.rod((radius*.42*foot,sign*.31*radius,-4),(0,sign*radius*.087,hub),
                  .031*radius,'eeeee8',n=8)
        q.rod((radius*.25,sign*.24*radius,hub*.37),(-radius*.25,sign*.24*radius,hub*.37),
              .25*scale,'cececb')
    q.rod((0,-radius*.14,hub),(0,radius*.14,hub),radius*.067,'ebe6d9',n=14)
    def pt(i,side,r=1.):
        a = i*2*pi/seats
        return (cos(a)*radius*r,side*radius*.027,hub+sin(a)*radius*r)
    for i in range(seats):
        for side in (L,R):
            q.rod(pt(i,side),pt(i+1,side),.156*scale,rim,'Neon' if lit else 'Steel')
            q.rod(pt(i,side,.945),pt(i+1,side,.945),.113*scale,WHITE)
            q.rod(pt(i,side,.945),pt(i+1,side),.077*scale,WHITE)
            q.rod(pt(i,side,.95),(0,side*radius*.086,hub),.064*scale,WHITE if lit else rim)
        q.rod(pt(i,L),pt(i,R),.11*scale,WHITE)
        x,y,z = pt(i,0,1.039)
        q.box(x,y,z,1.48*scale,1.95*scale,1.12*scale,'456276','Glass')
        q.box(x,y,z-.69*scale,1.53*scale,2.08*scale,.37*scale,
              'c94539' if not lit else '91c8ff','Neon' if lit else 'Tower')
        q.box(x,y,z+.62*scale,1.53*scale,2.08*scale,.22*scale,WHITE,'Roof')
    q.reserve(0,0,radius*.82)


def _anchor(c, x, y, heading, name, base=0.):
    """Orient a landmark in the east/north frame of the finish-line guide."""
    from structures import Station
    q=Station(c,0,L,name)
    q.base=np.array([x,y,base],dtype=float)
    q.x=np.array([cos(heading),sin(heading),0.])
    q.y=np.array([-sin(heading),cos(heading),0.])
    return q


def _shanghai(c):
    from structures import Station, METAL
    from landmarks import cylinder, pylon
    for num,(station,depth) in enumerate(_OVERPASSES['shanghai']):
        q = Station(c,station,L,'SkyRestaurant' if num else 'MediaCentre')
        for x in (-60.,57.):
            # End towers sit behind the garages and the main stand.
            if q.clear(x,0,19,depth+4):
                q.reserve(x,0,depth*.78)
                q.box(x,0,11,17,depth,35,'a5a9af','Tower')
                for z in (5.1,9.5,13.9,18.3,22.7):
                    q.box(x,0,z,17.4,depth+.4,2.9,'526771','Glass')
                for y in (-depth*.42,depth*.42):
                    cylinder(q,x,y,12,4,37,'dbe0dc','Tower',12)
        # The two enclosed galleries share an upturned roof and floorplate.
        def edge(x,side,d=0,z=0):
            u = x/66
            return (x,side*(depth*.5 + .9*u*u + d), 23.7+3.27*u*u+z)
        for j in range(36):
            a,b = (132*k/36-66 for k in (j,j+1))
            for side in (L,R):
                for z0,z1,offset,col,mat in [(-.45,1.22,0,'aab3b9','Bridge'),
                        (1.22,5.77,-.43,'334960','Glass'),(5.77,6.51,.37,'d0d6da','Bridge')]:
                    q.panel([edge(a,side,offset,z0),edge(b,side,offset,z0),
                             edge(b,side,offset,z1),edge(a,side,offset,z1)],col,mat)
                q.rod(edge(a,side,-.38,1.22),edge(a,side,-.38,5.77),.067,METAL)
                q.rod(edge(a,side,-.39,3.38),edge(b,side,-.39,3.38),.05,METAL)
            for z,d,col in [(-.45,0,'878e92'),(1.22,0,'bfc9cf'),(5.77,.65,'b7b9ba'),(6.51,.65,'c8cccf')]:
                q.panel([edge(a,L,d,z),edge(a,R,d,z),edge(b,R,d,z),edge(b,L,d,z)],col,'Bridge')
            q.rod(edge(a,L,0,-.49),edge(a,R,0,-.49),.157,'71797a')
        q.box(0,-depth*.5-.21,24.04,48,.48,1.62,'343e49','Bridge')
        q.sign('S H A N G H A I', (0,-depth*.5-.51,24.06),1.84)
    # Distinctive round lotus-leaf canopies along the two opposing hairpin stands.
    for side in (L,R):
        q=Station(c,4591,side,'LotusTribunes')
        for j in range(10):
            y=24.7*(j-4.5)
            x=q.wall+17.7
            if not q.clear(x,y,2,2):
                continue
            q.rod((x,y,-5),(x,y,14.5),.48,'94989a','Steel',8)
            def leaf(t,r):
                angle=2*pi*t/24
                u,v=r*cos(angle),r*sin(angle)
                return (x+u,y+v,13.1+2.95*r/13-.097*u+(t%2)*.33*r/13)
            for i in range(24):
                q.panel([leaf(i,.38),leaf(i,13.5),leaf(i+1,13.5),leaf(i+1,.38)],
                        'e0e4e1' if i%2 else 'bdc7c6','Roof')
                if i%3==0:
                    q.rod((x,y,9.8),leaf(i,8),.107,'a4acaf')
                    q.rod(leaf(i,.2),leaf(i,13.5),.081,WHITE)
    pylon(Station(c,338,L,'Classification'),28,0,23)


def _suzuka(c):
    from structures import Station
    from landmarks import pylon
    # Paint follows the actual skewed bridge ends, one sign per approach.
    from structures import glyphs
    from mesh import up
    for side in (L,R):
        support = c.coord(c.away[side]['end'] + side*.241,-.52)
        i=c.hi
        # Local horizontal is the tangent as seen from the lower approach.
        u = -side*c.tangent[i]
        letters = glyphs('S U Z U K A') * 1.43
        c.builder.add('Letter',support[i]+letters[:,:,[0]]*u+letters[:,:,[1]]*up,
                      WHITE,zone='Crossover')
        for sign in (L,R):
            for j in range(3):
                m=support[i]+u*sign*(5.1+.62*j)
                c.builder.quad('Crossover','Letter','fbfbf5' if j!=1 else 'd82a37',
                    m-.23*u-.46*up,m+.23*u-.46*up,m+.52*u+.46*up,m+.06*u+.46*up)
    # Two glazed marshal posts beyond the low side of the crossover.
    for station,side in ((2589,L),(2597,R)):
        q=Station(c,station,side,'MarshalPosts')
        x=max(10.9,q.wall+2.5)
        assert q.clear(x,0,2.82,4.12), 'Marshal post overlaps upper or lower roadway'
        q.reserve(x,0,2.53)
        q.box(x,0,-.69,2.4,3.6,4.58,'dddeda')
        q.box(x,0,2.23,2.28,3.46,1.26,'343d3d','Glass')
        for dx in (-1.14,1.14):
            for y in (-1.74,0,1.74):q.box(x+dx,y,2.26,.116,.12,1.32,'f6f5eb')
        for y in (-1.75,1.75):q.box(x,y,2.25,.088,.10,1.31,'f0efe7')
        q.box(x,0,1.59,2.55,3.75,.12,'b6b6ac')
        q.box(x,0,2.97,2.81,4.10,.25,'eeeeea','Roof')
        q.box(x,0,2.82,2.52,3.86,.08,'575959')
    # Approximate wheel coordinates from the circuit park attraction map.
    wheel=_anchor(c,19.2,106.5,pi*.469,'CircuitWheel',4)
    _wheel(wheel,23.,26.2,40,'d42b37')
    # A pair of coaster rails undulates east of the Ferris wheel.
    park=_anchor(c,112,64,.34,'CircuitPark')
    for side in (L,R):
        def rail(i):
            t=i*pi/24
            return (cos(t)*(64+.69*side), sin(t)*(26+.69*side), 12+4*sin(t*4)+6*cos(2*t+.4))
        for i in range(48):
            a,b=rail(i),rail(i+1)
            park.rod(a,b,.204,'c83935')
            if i%2==0:
                park.rod(a,(a[0],a[1],-10),.24,'85939a')
                park.rod(a,rail(i+2),.124,'c7c8c6')
        park.reserve(0,0,56)
    pylon(Station(c,370,R,'Classification'),28,0,23)
    # The high top edge and repeated exposed sawtooth trusses of Grandstand V.
    for s in np.arange(-92,360,20):
        q=Station(c,s,L,'SuzukaCanopy')
        x=q.wall+4.7
        q.rod((x-2.35,0,25.2),(x+17,0,30.32),.139,WHITE)
        q.rod((x+17,0,19.36),(x+17,0,31.23),.177,WHITE)
        q.rod((x+17,0,30.32),(x+22,0,25.1),.133,WHITE)


def landmarks(c):
    if c.id in ('bahrain','jeddah','lusail','singapore'):
        _lights(c)
    if urban(c):
        _street_panels(c)
    artists = {'bahrain':_bahrain,'lusail':_lusail,'baku':_baku,'singapore':_singapore,
               'shanghai':_shanghai,'suzuka':_suzuka,'jeddah':_jeddah}
    artists[c.id](c)


def _bahrain(c):
    from structures import Station, METAL
    from landmarks import cylinder, palms, pylon
    # Single flexible marker just behind the red and white apex kerb.
    # Seat its rubber foot on the actual banked shoulder at the apex.
    apices = {tag:st for tag,_,_,st,_ in c.turns}
    for tag,side,_,_,_,opened in _SAKHIR_ISLANDS:
        q = Station(c,c.s[c.pt(apices[tag])],side,'SakhirMarker')
        x = q.edge + c.away[side]['bands']['kerb'][q.i] + .18
        z = c.coord(side*x)[q.i,2] - q.base[2]
        if opened:
            q.reserve(x+11,0,16)
        cylinder(q,x,0,z+.012,.095,.048,'262527','Enamel',10)
        for i, color in enumerate(('ec351c',WHITE,'ec351c',WHITE)):
            h = z+.036+i*.15
            q.rod((x,0,h),(x,0,h+.15),.055,color,'Enamel',10)
        cylinder(q,x,0,z+.736,.055,.20,'ec351c','Enamel',10)
    # Sakhir Tower. The point is projected from 26.03546 N, 50.51154 E.
    q = _anchor(c,111.7,577.2,.09,'SakhirTower',2)
    rings = '2710ff'  # Blue-violet illumination during 2025 qualifying.
    q.reserve(0,0,24)
    cylinder(q,0,0,-2.4,19.8,9.8,'ccbaa9','Tower',32)
    for level in range(8):
        z = 2.31 + 4.35*level
        radius = 13.5 + .38*level
        cylinder(q,0,0,z+2.18,radius,4.36,'284452','Glass',32)
        cylinder(q,0,0,z+.35,radius+1.82,.74,'e0cfc3','Tower',32)
        cylinder(q,0,0,z+.4,radius+1.87,.31,rings,'Neon',32)
        for j in range(32):
            t = pi*j/16
            x,y = (radius+.2)*cos(t),(radius+.2)*sin(t)
            q.rod((x,y,z+.61),(x,y,z+4.48),.12,METAL)
            if (j+level*2)%5 != 1:
                a,b=t+.012,t+pi/16-.012
                r=radius+.11
                q.panel([(r*cos(k),r*sin(k),z+h) for k,h in [(a,2.66),(b,2.66),(b,3.37),(a,3.37)]],
                        'ffe4b4' if level%2 else 'f5c8b4','Neon')
    cylinder(q,0,0,37.34,19.3,.88,'e5d7cd','Tower',32)
    cylinder(q,0,0,37.31,19.35,.34,rings,'Neon',32)
    cylinder(q,0,0,38.4,10.3,2.9,'465966','Glass',24)
    cylinder(q,0,0,40,11.5,.51,'ebe0d9','Tower',24)
    for i in range(16):
        t=pi*i/8
        q.rod((16*cos(t),16*sin(t),37.45),(16*cos(t),16*sin(t),41.26),.093,WHITE)
    q.rod((0,0,40),(0,0,49),.135,WHITE)
    q.panel([(0,0,49),(0,5,48.8),(0,5,45.8),(0,0,46)],'d62b43')
    # Cream barrel-vault buildings outside the entry to the pit straight.
    for st in (5144,5240):
        q = Station(c,st,L,'SakhirPavilions')
        x = q.wall+57
        q.reserve(x,0,36)
        if q.clear(x,0,40,65):
            for j in range(18):
                a,b=j*pi/18,(j+1)*pi/18
                def roof_point(t,y):
                    return (x+20*cos(t),y,-4+22*sin(t))
                q.panel([roof_point(a,-32),roof_point(a,32),roof_point(b,32),roof_point(b,-32)],
                        'f7eee1','Roof')
                for side in (L,R):
                    q.panel([roof_point(a,32*side),roof_point(b,32*side),(x,32*side,-4),
                             (x,32*side,-4)],'c5b9a5')
    pylon(Station(c,394,R,'Classification'),26,0,25)
    palms(c)


def pit_bay(q,d,i,n):
    if q.c.id != 'lusail':
        return False
    # Fifty 8.04 m bays in a single 402 m building. Only build the strip once.
    if i:
        return True
    from structures import Station, METAL
    c=q.c
    side,start,end = c.a.pit
    d=(end-start)/50
    for j in range(50):
        q=Station(c,start+d*(j+.5),side,'Paddock')
        x=q.wall+.1
        if not q.clear(x+10,0,20,d):
            continue
        q.reserve(x+10,0,12)
        q.box(x+10,0,-.35,20,d+.12,9.41,'838a93')
        q.box(x-.21,0,1.92,.67,d-.46,3.82,'36424c')
        for k in range(6):
            q.box(x-.57,0,.49+.58*k,.077,d-.62,.07,METAL)
        q.box(x-.42,d*.458,2.08,1.41,.66,4.4,'cfd0cd')
        q.box(x-.6,0,3.98,.18,d-.59,.1,'f6f1dd','Lamp')
        for k in range(2):
            z=4.23+3.47*k
            q.box(x+9.85+.3*k,0,z+1.76,20,d+.11,3.55,'315479','Glass')
            q.box(x+7.7,0,z,25,d+.16,.36,'c1c5d0')
            q.box(x-4.85,0,z,.18,d+.13,.19,'4348fc','Neon')
            q.box(x-4.57,0,z+.83,.12,d+.09,1.24,'78a0bd','Glass')
            for yy in (-.47,0,.47):
                q.rod((x-4.68,yy*d,z),(x-4.68,yy*d,z+1.46),.04,METAL)
                q.box(x-.43+.3*k,yy*d,z+1.63,.44,.16,3.22,'9caabc')
        roof(q,x,20,d,j,50,11.21)
    return True


def _premiere(q):
    """Hospitality building outside the braking zone at Lusail T1."""
    x,straight=44.,33.
    if not q.clear(x,0,28.,94.,gap=3):
        raise ValueError('Lusail turn 1 hospitality clearance')
    for y in (-29,0,29):
        q.reserve(x,y,21)

    # Two curved ends and two long terraces. Each lip follows the glazing,
    # with a visible soffit under the cantilever at driver height.
    def contour(r,z):
        return [(x+r*cos(a),side*straight+r*sin(a),z)
                for side in (1,-1) for a in np.linspace(0,pi,15)+(0 if side==1 else pi)]
    def strip(a,b,color,mat):
        for i in range(len(a)):
            q.panel([a[i-1],a[i],b[i],b[i-1]],color,mat)
    def skin(radius,lo,hi,color,mat):
        strip(contour(radius,lo),contour(radius,hi),color,mat)
    skin(9.9,-6,4.94,'626167','Tower')
    for z in (4.9,10.1):
        skin(9.58,z+.38,z+4.87,'354456','Glass')
        skin(12.05,z-.48,z+.54,'e8d4bc','Tower')
        skin(12.09,z+.07,z+.23,'ffd188','Neon')
        strip(contour(9.54,z-.48),contour(12.05,z-.48),'a89481','Roof')
        strip(contour(12.05,z+.54),contour(9.54,z+.54),'c7b59a','Roof')
        skin(11.92,z+.54,z+1.5,'547383','Glass')
        skin(11.96,z+1.5,z+1.57,'ece8d6','Tower')
        for y in np.linspace(-straight,straight,23):
            q.box(x-9.58,y,z+2.62,.16,.14,4.16,'b6baba','Tower')
        for px,py,_ in contour(10.33,z)[::2]:
            q.rod((px,py,z+.54),(px,py,z+4.76),.145,'efdec6')
    strip(contour(9.15,14.72),contour(13.98,15.17),'c99455','Roof')
    skin(13.98,15.17,16.5,'bf8240','Roof')
    skin(14.,15.34,15.65,'ffca64','Neon')
    strip(contour(13.98,16.5),contour(12.,16.85),'eeb978','Roof')
    roof=contour(12.,16.85)
    q.box(x,0,16.13,24,straight*2,1.44,'dfb46f','Roof')
    for i in (0,15):
        mid=(x,straight if i==0 else -straight,16.85)
        for start in range(i,i+14,2):
            q.panel([mid,*roof[start:start+3]],'dfb46f','Roof')
    # An abstract blue and teal broadcast screen facing the approach.
    q.box(x-12.45,-27,8.75,.51,9.4,5.5,'151622','Tower')
    q.box(x-12.73,-27,8.8,.06,8.72,4.82,'367aba','Neon')
    q.box(x-12.8,-27,7.22,.07,8.63,1.41,'60c688','Neon')
    q.box(x-12.8,-24.98,8.13,.07,4.06,.32,'dce4ec','Neon')


def _lusail(c):
    from structures import Station, METAL
    from landmarks import pylon, palms
    q=Station(c,-107,R,'LusailRaceControl')
    x=36.9
    q.reserve(x,0,23)
    q.box(x+4,0,6.85,17.3,20.1,24.9,'6d7487','Tower')
    for i in range(5):
        z=3.98+i*3.95
        q.box(x,0,z,25,22.6,3.8,'375671','Glass')
        q.box(x,0,z+1.81,28.2,25.7,.51,'dddedd','Tower')
        q.box(x,0,z+1.84,28.28,25.78,.176,'793bff' if i<4 else 'f7e0fd','Neon')
        for y in np.arange(-10,11,2):
            q.box(x-12.65,y,z,.29,.12,3.74,METAL)
    for side in (L,R):
        for j in range(7):
            a=j*3.67-12.85
            q.rod((x+14.04*side,a,1.64),(x+14.04*side,a+3.65,21.83),.112,WHITE)
    # Color-blocked hospitality decks beyond the main straight.
    for station in (558,629,4786):
        q=Station(c,station,L,'LusailTerraces')
        x=q.wall+37.
        if not q.clear(x,0,21,60):
            continue
        q.reserve(x,0,34)
        q.box(x,0,1,16,59,15,'596a7d','Glass')
        for z in (4,8.64):
            q.box(x,0,z,20,61,.73,WHITE)
            q.box(x-10.1,0,z,.27,61,.18,'fd4883','Neon')
        for j in range(10):
            q.rod((x-10,-29.73+5.96*j,4.41),(x-10,-26.8+5.96*j,8.4),.14,WHITE)
    _premiere(Station(c,654,R,'PremiereHospitality'))
    pylon(Station(c,368,R,'Classification'),26,0,27)
    palms(c)


def _dome(q, x,y,z, rx,ry,h, color, metal='e2e3dc', ribs=24, panels=7):
    def point(i,j):
        a=i*2*pi/ribs
        b=j*pi/(2*panels)
        return (x+rx*cos(a)*cos(b), y+ry*sin(a)*cos(b), z+h*sin(b))
    for j in range(panels):
        for i in range(ribs):
            q.panel([point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)],color,'Roof')
            if i%2==0:
                q.rod(point(i,j),point(i,j+1),.076,metal)


def _skyline(c, clusters):
    # Each cluster is one surveyed district, with varied approximate tower
    # heights and footprint staggering. A stepped cap breaks the skyline.
    lit = c.id in ('singapore','jeddah')
    rng = c.rng
    for k,(cx,cy,heading,count,lo,hi) in enumerate(clusters):
        q = _anchor(c,cx,cy,heading,'Skyline')
        for i in range(count):
            x,y = 56*(i-count/2),rng.uniform(-34,34)
            w,d = rng.uniform(27,44,2)
            h = rng.uniform(lo,hi)
            if not q.clear(x,y,w,d,32):
                continue
            q.reserve(x,y,max(w,d)*.69)
            glass = ('536a79','55778c','344857','587186','456779')[(i+3*k)%5]
            stone = ('bdaea0','c6ccd1','b4b8be','d6d4ce')[(i+2*k)%4]
            q.box(x,y,h*.5-6,w,d,h+12,glass,'Glass')
            q.box(x,y,h+1,w*.8,d*.78,5,stone,'Tower')
            for sx,sy in [(1,1),(-1,-1)]:
                q.box(x+sx*w*.452,y+sy*d*.456,h*.5-2,w*.13,d*.12,h+7,stone,'Tower')
            for z in np.arange(6,h,7.9):
                active = lit and rng.random()<.42
                q.box(x,y,z,w+.36,d+.36,.74 if active else .46,
                      ('ffdfad' if i%3 else 'a3cbf7') if active else stone,'Neon' if active else 'Tower')
            if lit and i%3 == 0:
                q.box(x,y,h-.8,w+.4,d+.4,.75,'aaadff','Neon')


def grove(c, data):
    """Append sparse lines of roadside trees to the shared forest inventory."""
    if c.id == 'suzuka':
        # The passage under the back straight is flanked by bare grass
        # banks. Keep the wooded skyline beyond the two approaches.
        groups=data.reshape(-1,5)
        delta=groups[:,:2]-c.xy[c.lo]
        along=delta@c.tangent[c.lo,:2]
        across=delta@c.normal[c.lo,:2]
        return groups[(along/236)**2+(across/128)**2>1]
    if c.id not in ('baku','singapore'):
        return data
    from structures import Station
    from scipy.spatial import cKDTree
    if c.id == 'baku':
        avenues = [(365,652,L),(683,1478,L),(762,1339,R),(1545,1718,L),
                   (1825,2060,L),(2170,2561,L),(2979,3681,L),(3025,3685,R),
                   (3762,4075,R),(3785,4108,L),(4100,4640,R),(4391,4674,L),
                   (4836,5240,R),(5073,5791,L),(5244,5961,R)]
    else:
        avenues = [(557,949,R),(1056,1717,R),(1111,1509,L),(1880,2197,L),
                   (2281,2587,R),(2630,2852,R),(2709,2875,L),(2984,3054,R),
                   (3522,3840,R),(3581,3792,L),(3922,4255,R),(4465,4701,L)]
    n = len(c.obstacles)
    points = cKDTree(np.array([p[:2] for p,_ in c.obstacles]))
    radii = np.array([r for _,r in c.obstacles])
    groups = []
    for start,end,side in avenues:
        for s in np.arange(start,end,14):
            q=Station(c,s,side,'UrbanTrees')
            x=q.wall+c.rng.uniform(6.3,9.1)
            p=q.pos(x,c.rng.uniform(-2,2),-1.82)
            if not q.clear(x,0,8.3,8.3,2.4):
                continue
            dist,i=points.query(p[:2],min(7,n))
            if (dist<radii[i]+1.4).any():
                continue
            h=c.rng.uniform(11.4,18.5)
            groups.extend([*p,h,min(h*.78,2*x-2*q.edge-4)])
    if c.id == 'baku':
        # The inner island at T7 and the break between the T8 façades
        # have room for trees where a continuous avenue would hit masonry.
        # Use the same instanced canopy as the rest of the boulevard.
        pockets=[(R,0,[(2489,12),(2500,13.2),(2511,15.7),(2522,11.2),
                       (2622,11.8),(2632,13.8),(2640,9.2),
                       (2745,12.5),(2757,14.2),(2772,16.3),(2788,12.6)]),
                 (R,13,[(2752,18.4),(2767,19.2)]),
                 (L,0,[(2672,11.2),(3697,14.3),(3714,11.8)]),
                 (L,15,[(2686,18.4),(2704,17.2),(2721,16.9)])]
        for side,back,row in pockets:
            for s,h in row:
                q=Station(c,s,side,'UrbanTrees')
                # Full billboard radius including the random height variation.
                x=q.wall+.61*h+1.1+back
                if q.clear(x,0,1.22*h,1.22*h,1):
                    groups.extend([*q.pos(x,0,-1.82),h,.78*h])
    return np.concatenate([data,np.round(groups,2)])


def _jeddah(c):
    from structures import Station
    from landmarks import cylinder, water, palms, pylon
    for st,d in _OVERPASSES['jeddah']:
        _crossing(c,st,d,7.69,74)
    # Turquoise dome and the narrow minaret of the Red Sea mosque,
    # visible beyond the banked northern loop.
    q=_anchor(c,-462,2022,-.14,'AlRahma')
    q.reserve(0,0,73)
    q.box(0,0,-2.6,78,75,5.6,'e8ddd4')
    cylinder(q,0,0,4.83,19,9.42,'eee6da','Tower',36)
    cylinder(q,0,0,10.71,15.6,3.18,'fcf5e8','Tower',36)
    _dome(q,0,0,12.2,15.9,15.9,10.48,'4dafb2')
    for i in range(24):
        t=pi*i/12
        x,y=24*cos(t),24*sin(t)
        cylinder(q,x,y,3.42,.79,7.7,'e3dbcb','Tower',8)
        cylinder(q,x,y,7.68,3.32,.8,'e5dfd5','Tower',10)
        if i%2==0:
            _dome(q,x,y,8,2.92,2.92,1.8,'efece5',ribs=8,panels=3)
    for r,z,h in [(3.1,14,28),(4.2,27.8,1.35),(2.2,33,9.5),(3.13,38,1.7),(1.45,42,6.7)]:
        cylinder(q,27,0,z,r,h,'f7f0de','Tower',12)
        cylinder(q,27,0,z+h*.5,r+.1,.24,'85ebea','Neon',12)
    q.rod((27,0,45),(27,0,50),.136,WHITE)
    # Long lagoon behind the starting grid and marina on the seaward straight.
    water(c,16,L,70,68,184,-.92,'Lake')
    water(c,4894,R,47,89,192,-.81,'YachtClub')
    sea=_anchor(c,-598,970,0,'RedSea')
    sea.panel([(-503,-1860,-1.11),(1,-1860,-1.11),(1,1810,-1.11),(-503,1810,-1.11)],
              '286e89','Water',[(0,0),(84,0),(84,612),(0,612)])
    # Curved glass hospitality terraces above the long final hairpin.
    for st in (5396,5494,5717):
        q=Station(c,st,R,'CornicheTerrace')
        x=q.wall+26
        if q.clear(x,0,32,52):
            q.reserve(x,0,28)
            for i in range(3):
                z=4.1*i
                q.box(x,0,z+1.95,21-i,48,4,'344753','Glass')
                q.box(x,0,z+3.95,26-i,51,.44,'d4dddf','Roof')
                q.box(x,0,z+3.93,26.1-i,51.1,.136,'43dfc6','Neon')
    _skyline(c,[(260,357,1.77,11,30,99),(409,-630,.4,11,42,177),
                (89,1373,1.7,7,28,77),(201,1975,1.55,11,62,108)])
    pylon(Station(c,252,L,'Classification'),27,0,20)
    palms(c)


def _fullerton(c):
    """The former General Post Office behind the T13 stand. The two
    elevations seen from Anderson Bridge share City Hall's materials.
    """
    q=_anchor(c,-1260,-474,.62,'CityHall',1.9)
    q.reserve(0,0,54)
    # Five street fronts, a rusticated base and a recessed top storey.
    plan=np.array([(32,51),(32,-34),(15,-48),(-34,-44),(-34,51)],float)
    for i,a in enumerate(plan):
        b=plan[(i+1)%len(plan)]
        def edge(z,scale):
            return [(*p,z) for p in (a*scale,b*scale)]
        prev=edge(-7,1)
        for z,k,color in [(6.8,1,'d2c8b5'),(7.2,1.065,'eee3cb'),(7.8,1.065,'eee3cb'),
                          (7.8,1,'786a59'),(19.8,1,'bca88b'),(19.8,1.068,'8a755e'),
                          (20.5,1.068,'f1e6d1'),(20.66,1.068,'97683d'),(21.3,1,'eadac0'),
                          (26.3,1,'efe4ce'),(26.56,1.025,'b77e46'),(27,1.025,'e6d7c6'),
                          (27,.88,'7a746b'),(31,.88,'dac7ab'),(31.48,.9,'eddeca')]:
            top=edge(z,k)
            q.panel([*prev,*top[::-1]],color,'Neon' if z in (20.66,26.56) else 'Facade')
            prev=top
        q.panel([*prev,(0,0,31.48),(0,0,31.48)],'5e6466')
    # The driver sees the river façade first, then the Fullerton Road
    # colonnade at the right. Model the deep two-storey portico in relief.
    for river,n,length in [(True,10,66),(False,14,85)]:
        def wall(t,z,relief=0):
            return (-34+t,51+relief,z) if river else (32+relief,51-t,z)
        for i in range(n+1):
            t=1.45+(length-2.9)*i/n
            for lo,hi,r in [(7.76,8.65,.99),(8.65,19,.72),(19,19.85,.96)]:
                q.rod(wall(t,lo,1.36),wall(t,hi,1.36),r,'f5ead8','Facade',8)
            if i==n:
                continue
            center=t+(length-2.9)/n*.5
            for j,z in enumerate((3.94,10.6,16.25,23.7,29)):
                lit=(3*i+j)%7==0
                pane=[]
                for u,h in [(-1.54,-1.62),(1.54,-1.62),(1.54,1.62),(-1.54,1.62)]:
                    x,y,v=wall(center+u,z+h,.075)
                    pane.append((x*.88,y*.88,v) if j==4 else (x,y,v))
                q.panel(pane,'875831' if lit else '36434b','Neon' if lit else 'Glass')
    # Light well over the enclosed courtyard.
    q.box(0,0,31.79,31,44,1.36,'a39887')
    q.box(0,0,32.68,26,40,.5,'4b616e','Glass')
    for y in range(-19,20,4):
        q.box(0,y,32.97,26.2,.18,.16,'d6ccbd')


def _singapore(c):
    from structures import Station, METAL
    from landmarks import water, palms
    for st,depth in _OVERPASSES['singapore']:
        _crossing(c,st,depth,7.24,78,True)
    # From 2015 the race uses the left carriageway. The spare span and
    # its far truss are on the driver's right (negative station X).
    q=Station(c,2940,L,'AndersonBridge')
    arches=(-18.9,-8.1,8.1)
    q.box(-13.5,0,-.48,10.8,71.3,.9,'555b62','Bridge')
    for x in arches:
        q.box(x,0,.13,1.32,70.9,.72,'c5b9ab','Bridge')
        q.box(x,0,1.58,.25,70.9,.18,'f0e9da','Bridge')
        def arch(t,extra=0):
            return (x,35.42*t, 5.8+4.8*(1-t*t)+extra)
        for k in range(24):
            t,v=k/12-1,(k+1)/12-1
            for h in (0.,.92):
                q.rod(arch(t,h),arch(v,h),.19,WHITE)
            q.rod(arch(t),arch(v,.92),.104,WHITE)
            q.rod(arch(t),(x,35.42*t,.43),.135,WHITE)
            q.rod(arch(t),(x,35.42*v,.43),.074,'dbdedf')
            q.rod(arch(v),(x,35.42*t,.43),.074,'dadfdb')
            if k%2==0:
                q.rod(arch(t,-.23),arch(v,-.23),.091,'f6f1db','Neon')
        for side in (L,R):
            y=side*36
            q.box(x,y,2.7,2.6,3.1,10.45,'cdcaca','Bridge')
            q.box(x,y,7.48,3.0,3.66,.65,'ede9dc','Bridge')
            q.box(x,y,8.18,2.,2.7,.84,WHITE,'Roof')
            q.box(x,y,8.9,1.31,1.52,.74,WHITE,'Roof')
    for j in range(9):
        t=.25*j-1
        height=arch(t,.26)[2]
        q.rod((arches[0],35.42*t,height),(arches[-1],35.42*t,height),.18,WHITE)
    # National Gallery facing the Padang. Colonnade, cornice and steps.
    q=Station(c,2420,R,'CityHall')
    x=35.2
    q.reserve(x,0,83)
    q.box(x+15,0,7.98,32,147,27.5,'c7c2b7')
    for z in (4,21.8,23.4):
        q.box(x+11,0,z,42,148,.84,'e3dbc4')
    for j in range(23):
        y=6.1*(j-11)
        q.box(x-.94,y,12.1,.5,4.47,15.44,'43525f','Glass')
        q.rod((x-7.5,y,4),(x-7.5,y,22),.79,'f1eee1',n=8)
        for z in (4.7,20.4):
            q.box(x-7.5,y,z,2.13,2.13,.68,'e1dccc')
        q.box(x-7.5,y,5.4,1.84,1.84,.22,'ffdeb6','Neon')
    # Steel scales on the twin Esplanade domes.
    q=_anchor(c,-962,-156,-.44,'Esplanade')
    q.reserve(0,0,99)
    for x,rx,ry in [(-43,41,36),(41,36,33)]:
        q.box(x,0,3.3,rx*1.65,ry*1.64,15.9,'36474f','Glass')
        _dome(q,x,0,9,rx,ry,23,'516976','c1c3c4',32)
        def scale(t,u,ex=0):
            return (x+(rx+ex)*cos(t)*cos(u),(ry+ex)*sin(t)*cos(u),9+(23+ex)*sin(u))
        for i in range(28):
            for j in range(7):
                t=(i+.5*(j%2))*pi/14
                u=j*pi/16
                q.panel([scale(t-.108,u+.095,.4),scale(t,u,1.25),
                         scale(t+.108,u+.095,.4),scale(t,u+.205,.31)],
                        'c7bba9' if (i+j)%2 else '99aeb1','Roof')
    # Three hotel towers sharing a continuous observation deck. Curved fins
    # flare at the low floors and merge high on the two long elevations.
    q=_anchor(c,-408,-771,.95,'SandsHotel')
    for x in (-93.,0.,93.):
        q.reserve(x,0,58)
        for k in range(22):
            z=k*8.83
            y=24*(1-k/22)**2
            q.box(x,y,z,64,39+2*y,8.98,'627f94','Glass')
            q.box(x,y,z+4.23,65,40+2*y,.49,'bed0d8','Tower')
            for side in (L,R):
                q.box(x+side*31.5,y,z,3.1,41+2*y,9.,'d1d3d1','Tower')
            if k%3:
                q.box(x,y,z-1.3,59,39.7+2*y,.91,'ead89c','Neon')
    for j in range(41):
        t=(j-20)/20.6
        w=49*sqrt(1-t*t)
        z=195.3+4.3*t*t*t
        q.box(27+j*8.25-165,0,z,8.55,w,9.4,'c8ced2','Tower')
        q.box(27+j*8.25-165,0,z+3.62,8.55,w+.56,.69,'e9ce9d','Neon')
        q.box(27+j*8.25-165,0,z+5.24,8.55,w*.93,1.2,'45725e','Roof')
    # The Flyer turns above the final sector, west of the finishing straight.
    q=_anchor(c,-135,-129,.50,'SingaporeFlyer')
    _wheel(q,75,85.8,28,'9b90ff',True)
    q.box(0,0,3.2,96,53,14.7,'35516a','Glass')
    q.box(0,0,10.2,99,56,1.2,'bdcddd','Roof')
    water(c,3261,L,46,118,276,-2.66,'Lake')
    water(c,4081,R,63,211,276,-1.36,'Lake')
    water(c,4564,R,38,132,253,-.88,'Lake')
    _skyline(c,[(-1214,-792,.36,10,105,251),(-1018,-1053,.09,10,123,246),
                (-1549,-673,.87,8,108,209),(-1259,466,-.45,9,66,167),
                (-737,445,.08,10,85,189),(-1863,123,.19,8,75,168),
                (-536,247,.11,7,79,139),(-661,3,.074,7,43,97)])
    palms(c)
    _fullerton(c)


def _baku_arcade(q,x,y,bays,floors,stone,awnings=False):
    """Stone shopfronts on the streets that face the car at T7 and T15."""
    length=3.6*bays
    h=5.12+3.5*floors
    trim='e1d1b7'
    if not q.clear(x+6,y,14,length+1):
        return
    for end in (-.25,.25):
        q.reserve(x+6,y+length*end,length*.31)
    q.box(x+6,y,h*.5-4,12,length,h+8,stone)
    q.box(x+6,y,h,13.44,length+.92,.72,trim)
    q.box(x+6,y,h+.58,11.5,length-.55,.6,'686465','Roof')
    for j in range(floors+1):
        z=4.53+3.5*j
        q.box(x-.2,y,z,.53,length+.22,.29 if j==0 else .14,trim)
        for end in (L,R):
            v=y+end*(length*.5+.07)
            for i in range(3):
                u=x+2+4*i
                q.panel([(u-1.17,v,z-3.04),(u+1.17,v,z-3.04),
                         (u+1.17,v,z-.81),(u-1.17,v,z-.81)],'54616b','Glass')
    for i in range(bays):
        v=y+(i+.5-bays*.5)*3.6
        if i%2==0:
            q.box(x-.23,v-1.63,h*.5,.58,.47,h,trim)
        for j in range(floors+1):
            z=3.14+3.5*j
            # Broad lower bays use the existing parallax window atlas.
            # Separate the transom from the arched fanlight with a lintel.
            a=1.31 if not j else (1.16 if j<floors and i%3!=2 else .9)
            shade='394954' if (i+j)%4 else '75828b'
            q.panel([(x-.06,v-a,z-1.78),(x-.06,v+a,z-1.78),
                     (x-.06,v+a,z+.57),(x-.06,v-a,z+.57)],shade,'Glass')
            if j==0:
                q.panel([(x-.06,v-a,z+.68),(x-.06,v+a,z+.68),
                         (x-.06,v+.6,z+1.17),(x-.06,v-.6,z+1.17)],shade,'Glass')
                if awnings and i%4!=0:
                    q.panel([(x-.13,v-1.56,3.9),(x-.13,v+1.56,3.9),
                             (x-1.7,v+1.56,3.16),(x-1.7,v-1.56,3.16)],'456866','Roof')
                    q.panel([(x-1.7,v-1.56,3.16),(x-1.7,v+1.56,3.16),
                             (x-1.7,v+1.56,2.9),(x-1.7,v-1.56,2.9)],'2d4648')


def _philharmonic(c):
    """Baku's concert hall on the inside of the downhill left turn."""
    from landmarks import cylinder
    q=_anchor(c,-1741.6,-869.4,-.471,'Boulevard',21.35)
    ochre,ivory,cap='e6c179','f6eacf','cdb886'
    q.reserve(0,0,19)
    q.reserve(6,-16,14)
    # Circular auditorium with a shallow ribbed cupola and an arched gallery.
    # The ground falls toward Niyazi Street. Carry each wing and turret
    # through the downhill side of the terrain without moving the cornice.
    q.box(10,0,1.9,16,23.6,20.6,ochre)
    q.box(10,0,12.3,16.5,24.1,.42,ivory)
    q.rod((0,0,-7),(0,0,16.25),11.8,ochre,'Facade',20)
    for h in (5,6.2,14.2,15.67,16.17):
        cylinder(q,0,0,h,12.16,.29,ivory,'Facade',20)
    for i in range(5,16):
        def point(t,z):
            a=(i+t)*pi/10
            return (11.93*cos(a),11.93*sin(a),z)
        q.rod(point(0,6.2),point(0,14.25),.24,ivory,'Facade',6)
        if i<15:
            q.panel([point(.27,1.4),point(.73,1.4),point(.73,4.1),point(.27,4.1)],
                    '43464a','Glass')
            q.panel([point(.18,7.1),point(.82,7.1),point(.82,11.65),point(.18,11.65)],
                    '354352','Glass')
            q.panel([point(.18,11.65),point(.82,11.65),point(.66,12.64),point(.34,12.64)],
                    '354352','Glass')
    _dome(q,0,0,16.24,12,12,5.54,cap,ivory,20,4)
    cylinder(q,0,0,21.8,.82,.72,ivory,'Facade',10)
    # Paired turrets and the much lower wing along Niyazi Street.
    for y in (-11.7,11.7):
        x=-8.3
        q.box(x,y,3.5,5.2,5.2,23.8,ochre)
        q.box(x,y,15.49,5.89,5.89,.52,ivory)
        for z in (5.12,13.7):
            q.box(x,y,z,5.58,5.58,.35,ivory)
        for side in (L,R):
            q.box(x-2.63,y+side*2.25,9.3,.36,.36,11.6,ivory)
        for z in (2.91,8.2,11.46):
            q.panel([(x-2.66,y+u,z+v) for u,v in
                     [(-.72,-1.27),(.72,-1.27),(.72,1.27),(-.72,1.27)]],'404c51','Glass')
        cylinder(q,x,y,17.57,2.34,3.75,'55504b','Facade',12)
        for i in range(8):
            u,v=x+2.38*cos(i*pi/4),y+2.38*sin(i*pi/4)
            q.rod((u,v,15.6),(u,v,19.5),.24,ivory,'Facade',6)
        cylinder(q,x,y,19.5,2.75,.39,ivory,'Facade',12)
        _dome(q,x,y,19.68,2.59,2.59,2.7,cap,ivory,12,3)
        q.rod((x,y,22.3),(x,y,23.66),.09,'bba26c')
    q.box(5.5,-16.7,-.1,24.4,11.3,17.9,ochre)
    for z in (1.48,6.55,8.85):
        q.box(5.5,-16.7,z,24.9,11.92,.36,ivory)
    for i in range(8):
        x=-5.15+i*3.04
        q.box(x-1.4,-22.49,4,.42,.44,8.83,ivory)
        q.panel([(x-.64,-22.4,2.3),(x+.64,-22.4,2.3),(x+.64,-22.4,5.57),
                 (x-.64,-22.4,5.57)],'344454','Glass')


def _baku_street(c):
    from mesh import up
    from structures import Station
    from landmarks import cylinder
    s=c.s
    # Faded public lane markings remain on the two braking approaches.
    dashed=((s>=2450)&(s<2534))|((s>=2580)&(s<2746))
    c.stripe(-.06,.06,.011,.011,'Enamel','bcbdb8',mask=dashed&(s%12<4))
    double=((s>=3672)&(s<3754))|((s>=3780)&(s<3984))
    for x in (1.31,1.57):
        c.stripe(x,x+.125,.011,.011,'Enamel','d6d7cb',mask=double)
    # Wire-mounted distance boards. The figures read vertically.
    for apex in (2756,3768):
        for side in (L,R):
            for distance in (100,50):
                q=Station(c,apex-distance,side,'WallGraphics')
                x=q.wall+.36
                q.box(x,0,2.34,.66,.12,1.92,'e7e9df','Letter')
                digits=str(distance)
                for i,digit in enumerate(digits):
                    q.sign(digit,(x,-.078,2.34+.285*(len(digits)-1-2*i)),.56,color='1b2234')
    # Taller wraps on the catch fence face the driver at both blind turns.
    # Follow the same six-metre chords as the mesh and keep the art behind it.
    back=c.coord(c.away[R]['end']-.14,1.06)
    ink=c.coord(c.away[R]['end']-.11,1.06)
    for st in (2754,2760,3768,3774):
        i=c.pt(st)
        a,b=back[i],back[i+3]
        c.builder.quad('Boulevard','Facade','e7e5de' if st<3000 else '193f45',
                       a,b,b+1.86*up,a+1.86*up)
        a,v=ink[i],ink[i+3]-ink[i]
        for z,col in ((.25,'bf3236'),(1,'253e88')):
            c.builder.quad('WallGraphics','Letter',col if st<3000 else 'ebede5',
                           a+.1*v+z*up,a+.84*v+z*up,
                           a+.89*v+(z+.43)*up,a+.15*v+(z+.43)*up)
    # The movable post stands in the green, beyond the actual kerb. Both
    # its ground height and lateral position follow any revised T15 guide.
    apex=next(st for tag,_,_,st,_ in c.turns if tag=='T15')
    q=Station(c,s[c.pt(apex)],L,'Boulevard')
    x=q.edge+c.away[L]['bands']['kerb'][q.i]+.66
    z=c.coord(x)[q.i,2]-q.base[2]
    cylinder(q,x,0,z+.019,.154,.056,'282529','Facade',8)
    for i in range(5):
        lo=z+.047+i*.18
        q.rod((x,0,lo),(x,0,lo+.18),.058,WHITE if i%2 else 'd72b29','Facade',8)
    cylinder(q,x,0,z+.973,.059,.054,'d72b29','Facade',8)


def _baku(c):
    from structures import Station
    from landmarks import cylinder, water
    from mesh import up
    # Twin black metal brackets and fluted bases along the boulevards.
    for s in range(781,5851,38):
        if 2630 < s < 2942 or 4693 < s < 5085 or 2176 < s < 2564:
            continue
        q=Station(c,s,R,'BoulevardLamps')
        x=q.wall+1.5
        if not q.clear(x,0,2.61,2.4,.95):
            continue
        q.rod((x,0,-3),(x,0,8.4),.093,'3a3c40')
        q.rod((x,0,-2),(x,0,1.75),.182,'373a39')
        for side in (L,R):
            q.rod((x,0,7.61),(x,.83*side,8.23),.061,'474441')
            q.box(x,.85*side,8.37,.27,.31,.5,'ead8a4')
            q.box(x,.85*side,8.69,.35,.4,.14,'373735')
    # Icherisheher. Loft the fortification on the measured left edge as the
    # street changes direction and climbs, keeping the ramparts continuous.
    prev=None
    last_face=None
    for j,s in enumerate(range(2685,2879,3)):
        q=Station(c,s,L,'Icherisheher')
        x=q.wall+(2.6 if s>2757 else 4.1)
        h=9.86+.09*sin(j*.3)
        course=[q.pos(x,0,-5),q.pos(x,0,h),q.pos(x+2.88,0,h),q.pos(x+2.88,0,-5)]
        face=q.pos(x-.035,0,0)
        if j==0:
            q.b.quad(q.zone,'Facade','ba9d75',*course)
        if prev is not None:
            for k in range(3):
                q.b.quad(q.zone,'Facade','ba9d75' if k==0 else 'bea985',
                         prev[k],course[k],course[k+1],prev[k+1])
            for z in (1.12,2.01,4.33,6.2,8.9,9.64):
                top = np.array([0.,0.,z-h])
                bump = q.x*.046
                q.b.quad(q.zone,'Facade','9d8666',prev[1]+top-bump,course[1]+top-bump,
                         course[1]+top-np.array([0,0,.067])-bump,
                         prev[1]+top-np.array([0,0,.067])-bump)
        prev=course
        if q.clear(x+1.,0,2,2):
            q.box(x+1.4,0,h+.72,2.82,1.83,1.5,'c7ac81')
            q.box(x+1.4,0,h+1.48,2.88,1.96,.16,'e2cda1')
            if j%3==1:
                q.box(x-.04,0,h-1.94,.15,.33,1.31,'4d433a')
        # Follow the actual loft between stations. Independent tangent
        # rectangles would jut into space at the change of direction at T8.
        for layer in range(10):
            a,b=c.rng.uniform(.03,.21),c.rng.uniform(1.17,1.42)
            if last_face is None:
                continue
            if layer%2: a,b=3-b,3-a
            base=last_face+up*(layer*.79+1.52)
            u=base+(face-last_face)*(a/3)
            v=base+(face-last_face)*(b/3)
            q.b.quad(q.zone,'Facade',('b79a73','b29770','bea27a','c2a780')[(layer+j)%4],
                     u,v,v+.59*up,u+.59*up)
        last_face=face
        q.reserve(x,0,4)
    q.b.quad(q.zone,'Facade','ba9d75',*prev)
    for station,radius in [(2703,5.78),(2745,6.23),(2794,5.84),(2855,6.27)]:
        q=Station(c,station,L,'Rampart')
        x=q.wall+radius+2
        if not q.clear(x,0,2*radius+1,2*radius+1):
            x+=4
            if not q.clear(x,0,2*radius+1,2*radius+1):
                continue
        cylinder(q,x,0,3.85,radius,18.7,'c6aa7c','Tower',20)
        for j in range(12):
            t=pi*j/6
            q.box(x+(radius-.88)*cos(t),(radius-.88)*sin(t),13.92,1.65,1.65,1.51,'c6ad84')
        for z in (4.3,8.8,11.48,12.75):
            cylinder(q,x,0,z,radius+.21,.28,'b79a6b','Tower',20)
        q.reserve(x,0,radius+1)
    # Narrow, warm stone façades with a projecting cornice, shadowed openings
    # and iron balcony rails. Side streets break the street wall into blocks.
    blocks = [(363,633,L),(743,1428,R),(1566,1724,R),(1832,2043,R),(2176,2493,R),
              (2597,2699,R),(2778,2976,R),(3070,3493,R),(3550,3738,R),(3820,4048,L),
              (4256,4464,L),(4596,4729,L),(4996,5155,L),(5192,5831,L)]
    for start,end,side in blocks:
        for i,s in enumerate(range(start,end,32)):
            q=Station(c,s,side,'Boulevard')
            x=q.wall+c.rng.uniform(3.12,6.3)
            d=c.rng.uniform(22.8,31)
            w=12.4
            if start==2597:
                # Leave the row of trees in front of the recessed T7 block.
                x=max(x,q.edge+5.55)+(17 if s==2629 else 0)
                d=min(d,27)
            if not q.clear(x+w*.5,0,w+2,d+2,3.7):
                continue
            if any(np.linalg.norm(q.pos(x+5,0,0)-p)<r+6.2 for p,r in c.obstacles):
                continue
            h=int(c.rng.integers(3,6))
            height=4.38+h*3.58
            stone=('c2ac97','c9c0ad','a79682','b4a489','cfc2b4')[(i+start)%5]
            trim='e2d7c8'
            q.reserve(x+5,0,max(10,d*.46))
            q.box(x+w/2,0,height*.5-4,w,d,height+8,stone)
            q.box(x+w/2,0,height,w+1.48,d+1,.82,trim)
            q.box(x+w/2,0,height+.68,w-.7,d-.52,.94,'666269','Roof')
            for level in range(h+1):
                z=2.18+level*3.64
                q.box(x-.22,0,z+1.61,.49,d+.15,.22,trim)
                # The oblique view down the avenues exposes end elevations
                # before a driver sees the shopfronts themselves.
                for direction in (L,R):
                    y=direction*(d*.5+.047)
                    q.box(x+w*.5,y,z+1.64,w+.4,.37,.17,trim)
                    for j in range(4):
                        u=x+1.57+j*3.06
                        q.panel([(u-.81,y,z-1.2),(u+.81,y,z-1.2),
                                 (u+.81,y,z+1.1),(u-.81,y,z+1.1)],
                                '48545f' if (level+i+j)%4 else '899297','Glass')
                    q.panel([(x+w+.034,.8*y,z-1.12),(x+w+.034,.2*y,z-1.12),
                             (x+w+.034,.2*y,z+1.09),(x+w+.034,.8*y,z+1.09)],
                            '5c626a','Glass')
                for j in range(7):
                    y=(j-3)*d*.138
                    dx,dy=(1.41 if level==0 else .97),1.18
                    q.panel([(x-.05,y-dx,z-dy),(x-.05,y+dx,z-dy),
                             (x-.05,y+dx,z+dy),(x-.05,y-dx,z+dy)],
                            '394a55' if (j+i+level)%5 else '758187','Glass')
                    if level and j%3==1:
                        q.box(x-.58,y,z-1.17,1.28,3.04,.22,trim)
                        q.box(x-1.1,y,z-.36,.076,3.05,.074,'44423d','Steel')
                        for direction in (L,R):
                            q.box(x-1.1,y+direction*1.43,z-.78,.085,.086,.82,'494842','Steel')
    # The long building beyond the T7 runoff casts the first deep shadow.
    # Work in a single street frame so each shopfront follows the next.
    q=Station(c,2600,L,'Boulevard')
    _baku_arcade(q,12.5,-38,11,7,'b9a88d',True)
    _baku_arcade(q,10,0,9,5,'cbbb9f',True)
    _baku_arcade(q,9.7,40,11,4,'c7b294')
    _baku_arcade(Station(c,2722,R,'Boulevard'),11,0,7,4,'b5a58c')
    _baku_arcade(_anchor(c,-1254,-316,1.78,'Boulevard',4.2),0,0,10,4,'c6bcad')
    _baku_arcade(Station(c,3736,R,'Boulevard'),14.4,3,7,4,'bab2a9')
    _baku_arcade(Station(c,3778,R,'Boulevard'),19,4,13,4,'d8c7a8')
    _philharmonic(c)
    _baku_street(c)
    # Flame Towers above the hillside southwest of the boulevard. The flame
    # profile bends toward the crown rather than scaling a regular cylinder.
    for cx,cy,h,heading in [(-2205,-1364,181,.4),(-2112,-1421,163,2.72),(-2227,-1476,141,.69)]:
        q=_anchor(c,cx,cy,heading,'FlameTowers',43)
        q.reserve(0,0,55)
        def flame(i,t):
            theta=i*pi/9
            scale=(1+.25*sin(pi*t))*(1-.96*t**3.2)
            return (30*scale*cos(theta)-35*t**3, 20*scale*sin(theta), h*t)
        for j in range(18):
            a,b=j/18,(j+1)/18
            for i in range(18):
                q.panel([flame(i,a),flame(i+1,a),flame(i+1,b),flame(i,b)],
                        '537995' if i%3 else '466e8e','Glass')
                q.rod(flame(i,b),flame(i+1,b),.31,'aec3cd')
        cylinder(q,0,0,-27,31.4,57,'858a8b','Tower',18)
    water(c,5378,R,132,214,459,-1.32,'Lake')
    water(c,67,R,157,183,374,-1.14,'Lake')
    _skyline(c,[(647,372,.68,9,47,130),(-147,692,.3,11,45,106),
                (-913,462,.52,10,27,88),(-1833,83,-.3,9,33,67)])


def _street_panels(c):
    """Simple two-color track graphics register to every third wall panel.
    Reuse an existing opaque batch for the directional bars and badge.
    """
    from mesh import up, rgb
    for side in (L,R):
        edge=c.away[side]['end']
        p=c.coord(edge-side*.044,.013)
        pick=np.arange(2,c.n-2,6)
        if side==c.a.pit[0]:
            pick=pick[(c.start[pick]<c.a.pit[1]-12)|(c.start[pick]>c.a.pit[2]+12)]
        first=p[pick]
        along=p[pick+2]-first

        def bar(a,b,z1,z2,slant=0.,col='f8f6ed'):
            corners=np.stack([first+a*along+z1*up,first+b*along+z1*up,
                              first+(b+slant)*along+z2*up,first+(a+slant)*along+z2*up],axis=1)
            if c.id=='baku':
                pale=(c.s[pick]>=2572)&(c.s[pick]<2772)
                col=np.where(pale[:,None],rgb('294793' if z2>.58 else 'c43436'),rgb(col))
            c.builder.add('Letter',corners,col,zone='WallGraphics')
        for j in range(3):
            bar(.07+.063*j,.108+.063*j,.22,.89,.069,c.a.secondary if j==0 else 'edf1f4')
        bar(.314,.82,.306,.454,.012)
        bar(.34,.93,.582,.742,.012)
        bar(.84,.9,.306,.454,.012,c.a.secondary)
