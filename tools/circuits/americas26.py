"""Contemporary American rounds and Albert Park. All stations are metres
from the timing line. See docs/reference/americas26.md for source drawings,
visual comparisons and limits of the reconstructions.
"""
from layouts import Layout, L, R, WHITE
import numpy as np

# Driver's view in the qualifying films. Palettes and locations are estimates.
FOIL=('231f35','e6d3b6')
YELLOW=('ffca26','ac1c2c')
NAVY=('132149',WHITE)
BLUE=('12578c',WHITE)
BURGUNDY=('721c43',WHITE)
TEAL=(('087e48','0b858e','2374bc'),WHITE)
LAGOON=('162436','72dfef')
BRIDGE_PAINT={
    ('albert-park',206):FOIL, ('albert-park',859):YELLOW, ('albert-park',1700):TEAL,
    ('albert-park',2340):('c81c2d',WHITE), ('albert-park',2905):LAGOON,
    ('albert-park',3070):TEAL, ('albert-park',3885):('14191c',WHITE),
    ('albert-park',4470):NAVY, ('albert-park',5080):FOIL,
    ('miami',102):BLUE, ('miami',196):BLUE, ('miami',802):TEAL, ('miami',1114):TEAL,
    ('miami',1985):NAVY, ('miami',2535):(('155397','1d429a','bc1d35'),WHITE), ('miami',2950):TEAL,
    ('miami',4520):YELLOW, ('miami',5240):(('fac823','192448','192448'),WHITE),
    ('montreal',38):YELLOW, ('montreal',445):FOIL, ('montreal',1480):NAVY,
    ('montreal',2214):BURGUNDY, ('montreal',3010):FOIL, ('montreal',3690):TEAL, ('montreal',4000):YELLOW,
    ('mexico-city',480):TEAL, ('mexico-city',865):TEAL, ('mexico-city',1830):FOIL,
    ('mexico-city',3507):('222328',WHITE),
    ('interlagos',271):NAVY, ('interlagos',1015):BURGUNDY, ('interlagos',2585):YELLOW,
    ('interlagos',3870):NAVY,
    ('las-vegas',1440):YELLOW, ('las-vegas',2160):TEAL, ('las-vegas',2890):('302056','9ee6fc'),
    ('las-vegas',5880):('0c583e',WHITE),
}

WALK_PAINT={
    ('albert-park',2770):LAGOON, ('albert-park',4270):BURGUNDY,
    ('montreal',1890):('0c664b','1680ae'), ('montreal',2380):BURGUNDY,
    ('montreal',3400):('07806e','308fc1'), ('mexico-city',1527):NAVY,
    ('interlagos',3568):('0d5739','1a6683'), ('miami',555):('201f25',WHITE),
    ('miami',2240):BURGUNDY, ('las-vegas',1830):NAVY, ('las-vegas',5420):BURGUNDY,
}

# Pit deck count excludes the garages.
SIGNAGE = {
    'albert-park': ('MELBOURNE', 1),
    'montreal': ('MONTRÉAL', 2),
    'mexico-city': ('MÉXICO', 2),
    'interlagos': ('INTERLAGOS', 2),
    'miami': ('MIAMI', 2),
    'las-vegas': ('LAS VEGAS', 2),
}


def title(c):
    return ' '.join(SIGNAGE[c.id][0])


def levels(c):
    return SIGNAGE[c.id][1]


def urban(c):
    return c.id in ('las-vegas', 'miami')


def data(track, length):
    # Individual blocks, not a continuous stadium. Use the clear width from
    # the projected shoulder on each side before placing the crowd and roof.
    if track == 'albert-park-gp':
        return Layout(
            (R, -338, -18), (-385, 185, 'blade'), 'meadow', 'island_tree_01',
            .69, 5, 'marina', '122b48', 'ebc94e', 2.8,
            (1.12, '18794d', 'efd443'), '2c7090',
            {1:(1.4,3,22,1), 2:(1,4,0,2), 3:(1,4,24,2), 4:(1,3,6,1),
             5:(.65,1,0,2), 6:(.42,1.3,13,2), 7:(.55,.4,0,1),
             8:(.45,.2,0,2), 9:(1,3,12,2), 10:(1,1,14,1),
             11:(1,2.8,21,1), 12:(1,3,7,2), 13:(1,2,11,2), 14:(1,2,7,1)},
            [(293,L,145,'covered'), (437,R,127,'open'), (568,R,96,'open'),
             (1045,L,127,'covered'), (1140,R,79,'open'), (1240,L,69,'open'),
             (1822,L,94,'open'), (3290,R,101,'open'), (3500,L,112,'open'),
             (4060,L,118,'open'), (4377,L,87,'open'), (4612,R,78,'open'),
             (4760,L,104,'open')],
            [206, 859, 1700, 2340, 2905, 3070, 3885, 4470, 5080],
            (2, 5, 8, 9, 12), (7, 8))
    if track == 'miami-gp':
        return Layout(
            (R, -42, 237), (-127, 293, 'blade'), 'meadow', 'tree_small_02',
            .11, 2, 'marina', '163956', 'ed6552', .6,
            (1.19, 'df5b35', 'f3f2e9'), '26a8af',
            {1:(2,18,0,.3), 2:(1.7,6,0,.3), 3:(1.4,8,0,.3), 4:(2,9,0,.3),
             5:(2,12,0,.3), 6:(1.5,14,0,.3), 7:(2,13,0,.3), 8:(2.2,14,0,.3),
             9:(.9,2,0,.2), 10:(1,2,0,.25), 11:(2,22,0,.25), 12:(1.4,7,0,.25),
             13:(.9,3,0,.2), 14:(.75,2.2,0,.2), 15:(.65,1.4,0,.2),
             16:(2,8,0,.3), 17:(2.1,22,0,.3), 18:(1.75,6,0,.3), 19:(1,2.5,0,.25)},
            [(365,L,93,'covered'), (680,L,93,'open'), (790,L,95,'blade'),
             (1494,R,82,'blade'), (1597,R,85,'covered'), (1674,R,65,'covered'),
             (2960,R,126,'blade'), (3184,L,88,'open'), (3255,L,88,'covered'),
             (3341,L,71,'covered'), (4915,R,66,'open'), (5115,L,105,'blade')],
            [102, 802, 1114, 1985, 2535, 2950, 4520, 5240],
            (2, 4, 5, 9, 10, 13, 18, 19), (9, 10), palm=True)
    if track == 'montreal-gp':
        return Layout(
            (L, -318, -18), (-324, -26, 'open'), 'cool', 'island_tree_01',
            .73, 10, 'marina', '213345', 'b32237', 1.52,
            (1.12, 'c93335', WHITE), '518667',
            {1:(1.7,14,0,1), 2:(1.3,17,0,1.8), 3:(1.1,11,0,.65),
             4:(.7,.3,0,.7), 5:(.6,.3,0,.9), 6:(1.1,13,0,.75),
             7:(.95,1,0,1), 8:(1.3,11,0,.4), 9:(1,1.3,0,.5),
             10:(1,6,6,1), 11:(.7,.3,0,.7), 12:(.4,.25,0,1),
             13:(.75,14,0,.28), 14:(.62,.25,0,.15)},
            [(216,L,96,'open'), (284,L,73,'open'), (338,L,76,'open'),
             (467,L,117,'open'), (760,L,112,'open'), (1264,R,94,'open'),
             (1376,L,110,'open'), (2015,L,77,'open'), (2450,L,90,'open'),
             (2598,L,103,'open'), (2704,L,119,'open'), (2808,L,126,'open'),
             (2970,L,142,'open')],
            [445, 1480, 2214, 3010, 3690, 4000],
            (5, 11, 12), (5, 11, 12))
    if track == 'mexico-city-gp':
        return Layout(
            (R, 38, 362), (-62, 443, 'double'), 'meadow', 'island_tree_01',
            .47, 43, 'marina', '334252', 'cb3438', 5.7,
            (1.23, 'c12a31', WHITE), '27916a',
            {1:(1.7,19,0,5), 2:(.95,4,0,2), 3:(1.2,12,0,4),
             4:(1,12,0,8), 5:(1,3,0,3), 6:(1.35,5,0,3), 7:(1,12,0,5),
             8:(1,11,0,6), 9:(1.2,11,0,7), 10:(1,15,0,6), 11:(1,12,0,6),
             12:(1.6,15,0,4), 13:(1.2,6,0,2), 14:(1,3,0,2),
             15:(.8,2,0,2), 16:(1,3,0,2), 17:(1,7,0,1)},
            [(861,L,160,'open'), (1165,L,125,'open'), (1230,L,73,'open'),
             (1346,R,98,'open'), (1462,L,124,'open'), (1742,L,100,'open'),
             (2140,L,74,'open'), (2220,L,135,'open'), (2352,L,150,'open'),
             (2590,R,69,'open'), (2920,R,76,'open'), (3190,R,110,'open'),
             (3338,R,130,'open')],
            [480, 865, 1830, 3507],
            (2, 3, 8, 14, 15, 17))
    if track == 'interlagos-gp':
        return Layout(
            (L, -131, 210), (-175, 287, 'double'), 'meadow', 'tree_small_02',
            .46, 32, 'arena', '136454', 'd4ca49', 6.1,
            (1.25, '208055', 'ecc944'), '309866',
            {1:(2.5,20,0,3), 2:(2,5,0,3), 3:(2.1,7,0,6),
             4:(2.3,26,0,4), 5:(2.1,12,0,4), 6:(2,15,0,6),
             7:(2,13,0,3), 8:(1,10,0,4), 9:(1,11,0,4), 10:(1.2,10,0,7),
             11:(1.2,10,0,5), 12:(1.5,13,0,5), 13:(1,4,0,3),
             14:(1,3,0,3), 15:(1,3,0,3)},
            [(346,R,91,'covered'), (446,R,84,'open'), (696,R,109,'open'),
             (805,R,110,'covered'), (1075,R,346,'open'), (1325,R,127,'open'),
             (1462,R,92,'covered'), (2230,L,62,'covered'),
             (3792,R,139,'open'), (4015,R,194,'open')],
            [271, 1015, 2585, 3870],
            (1, 2, 5, 8, 10, 13, 14, 15), (13, 14))
    if track == 'las-vegas-gp':
        return Layout(
            (L, -12, 228), (-72, 256, 'blade'), 'desert', 'tree_small_02',
            .08, 71, 'marina', '242533', 'e03842', .4,
            (1.17, 'ca263a', 'f8f4e8'), 'b12736',
            {1:(2,14,0,.35), 2:(1,3,0,.28), 3:(1,6,0,.28), 4:(.7,1,0,.27),
             5:(1.8,13,0,.3), 6:(1.1,7,0,.28), 7:(1.2,12,0,.3),
             8:(1.5,11,0,.4), 9:(1.4,11,0,.4), 10:(1.1,2,0,.23),
             11:(.75,1,0,.33), 12:(1.2,8,0,.32), 13:(.55,.7,0,.24),
             14:(1.6,16,0,.35), 15:(1.3,6,0,.3), 16:(1.2,7,0,.28), 17:(1.1,7,0,.28)},
            [(272,R,84,'covered'), (383,R,103,'open'), (609,L,104,'open'),
             (1497,L,125,'open'), (1638,R,87,'open'), (1887,R,80,'open'), (1983,L,74,'open'),
             (1991,R,101,'open'), (2091,R,67,'open'), (2162,R,104,'open'),
             (2242,R,60,'open'), (4694,R,192,'blade'), (5811,R,118,'open')],
            [595, 996, 1440, 2160, 2501, 2890, 3569, 4066, 4491, 5880, 6068],
            (2, 3, 4, 5, 6, 10, 11, 12, 13, 15, 16, 17), (4, 6, 10, 11, 13), palm=True)
    return None


def shoulders(c, side, corner, kerb, crest, rib, rim, apron, tarmac, stones, grass):
    from road import between
    from mesh import rgb

    # Follow the actual road station through exit kerbs. A close chicane can
    # have its first turn's exit and the second turn's apex on the same side.
    def span(start, end, radius=19):
        return between(c.s, start, end, radius)

    def extend(layer, width, weight):
        np.maximum(layer, width * weight, out=layer)

    def flatten(weight, depth=0.):
        crest[:] += (depth - crest) * weight
        rib[:] *= 1 - weight

    if c.id == 'miami':
        # The promenade and the island inside T8 are blue all the way to
        # the concrete. Leave a narrow grey drainage strip along the toe.
        extend(apron, .78, 1 - span(3330, 3660))
        for a, b, w in ((380,710,3), (1110,1750,4), (3090,3335,3), (4840,5180,4)):
            extend(tarmac, w, span(a, b, 52))
        if side == L:
            extend(tarmac, 7.8, span(1560, 1735, 26))
            extend(apron, 1.8, span(354, 440))
        else:
            extend(tarmac, 7., span(3200, 3310))
        tight = span(3464, 3544, 20)
        kerb[:] *= 1 - .28 * tight
        grass[:] = .22 + .25 * (1 - tight)
        if side == R:
            m = span(1306,1331)
            extend(apron, 2.46, m)
            rim[m > .2] = rgb('25ac6f')
        flatten(span(2075, 2600))
    elif c.id == 'montreal':
        # Wall of Champions. Only the painted strip and the outside kerb
        # intervene between the racing surface and the catching fence.
        if side == R:
            m = span(3930, 4035, 22)
            grass[:] *= 1 - .93 * m
            tarmac[:] *= 1 - m
            apron[:] += (.28 - apron) * m
            rim[m > .5] = rgb('c0c6b7')
            extend(grass, 4.8, span(3090, 3730, 96))
        else:
            extend(tarmac, 10., span(3888, 3940, 23))
            extend(tarmac, 9., span(700, 752))
        extend(grass, 3., span(1450, 1780, 46))
        flatten(span(3000, 3480))
    elif c.id == 'albert-park':
        if side == L:
            # Recessed T6 exit surface, with the narrow replacement grass
            # verge ahead of the trap at T7. T10 retains its gravel escape.
            m = span(1911, 2016, 18)
            crest[:] += (-.024 - crest) * m
            rib[:] += (-.018 - rib) * m
            apron[:] *= 1 - .84 * m
            tarmac[:] *= 1 - .97 * m
            stones[:] *= 1 - .87 * m
            extend(grass, 4.5, m)
            # Turf in place of the concrete lip at the T10 exit (2026).
            # Retain the full escape distance and the gravel bed beyond it.
            rim[span(3458, 3576) > .28] = rgb('54834e')
        extend(grass, 3.7, span(2280, 3125, 65))
        extend(grass, 4.5, span(620, 915, 70))
        # Narrow inner red bands on the tight right at T3 and left at T13.
        m = (span(1099,1125) if side == R else span(4646,4672))
        extend(apron, 1.34, m)
        rim[m > .56] = rgb('d3544f')
        rim[np.isin(abs(corner), [1, 3, 9, 11, 14]) & (m < .55)] = rgb('599960')
    elif c.id == 'mexico-city':
        if side == L:
            extend(tarmac, 15, span(1175, 1310, 43))
            extend(tarmac, 7, span(2125, 2245))
        else:
            extend(tarmac, 9, span(2030, 2094))
        # Black and yellow strip at T9. Green infield is deliberately close
        # to the edge so the T4–6 auditorium remains airy.
        m = span(2799, 2841)
        if side == L:
            flatten(m, .005)
            rim[m > .3] = rgb('eabc2b')
        if side == L:
            # The inside wall is on the opposite side of this pit straight.
            # The exit kerb and green strip continue over the timing line.
            m = np.maximum(span(4120,4304,19), span(0,177,26))
            extend(kerb, 1.1, m)
            extend(apron, 2.45, np.maximum(m,span(0,445,38)))
            flatten(m,.003)
            rim[span(3916,4015) > .45] = rgb('285da4')
        extend(grass, 8., span(2510, 3150, 32))
        m = span(3800, 4065, 27)
        grass[:] *= 1 - .68 * m
        extend(apron, 1.5, m)
    elif c.id == 'interlagos':
        extend(apron, 1.8, span(295, 782, 61))
        extend(apron, 2.1, span(1350, 1660, 47))
        extend(grass, 11., span(1570, 1900, 55))
        if side == L:
            extend(apron, 2.4, span(3740, 4040))
        else:
            # The low yellow inner strips are on the right at all three
            # apexes in the race director's 2026 circuit changes.
            for a, b in ((464,497),(2352,2386),(2778,2809)):
                rim[span(a, b, 5) > .45] = rgb('edc43b')
            extend(tarmac, 15., span(314, 430, 62))
            extend(tarmac, 12., span(3200, 3285, 39))
            extend(apron, 2.7, span(3404, 3930, 42))
    elif c.id == 'las-vegas':
        # Public streets between the paddock, Sphere and Strip are flat
        # beneath painted kerbs. T4 has no painted outside track-out strip.
        grass[:] = .36
        extend(tarmac, .65, 1.)
        flatten(span(401, 2031) + span(2461, 5161), .003)
        if side == L:
            extend(tarmac, 11, span(2095, 2179))
            m = span(711, 776)
            kerb[:] *= 1 - m
        else:
            extend(tarmac, 17, span(2201, 2286, 43))
            extend(tarmac, 9, span(5166, 5291, 25))
        if side == R:
            m = span(2106,2169)
            extend(apron, 2.96, m)
            rim[m > .2] = rgb('209859')
        rim[np.abs(corner) == 13] = rgb('dadada')


def kerb_paint(c, sign, corner, paint):
    from mesh import rgb
    if c.id == 'interlagos':
        # The blue panels alternate between green and gold since the
        # resurfacing in 2024. No extra transparent layer above the mesh.
        paint[::2] = rgb('193a75')
        paint[1::4] = rgb('207e51')
        paint[3::4] = rgb('edd339')
    elif c.id == 'mexico-city':
        if sign == L:
            paint[(c.s > 2820) & (c.s < 2844)] = rgb('292c31')


def runoff(c, side, a, b, corner, pit):
    from road import smooth
    from mesh import rgb, many

    n, s = c.n, c.s
    depth = abs(b - a)
    t = abs(corner)
    plain = many('bfc0c0', n).copy()
    plain[pit > .3] = rgb('f6f5ee')
    style = np.zeros(n, dtype=np.int8)
    if c.id == 'miami':
        style[(pit < .03) & (depth > .3)] = 1
    elif c.id == 'interlagos':
        style[(pit < .05) & (depth > 3)] = 2
    elif c.id == 'las-vegas':
        style[(pit < .05) & (depth > 2.4)] = 3
    elif c.id == 'montreal' and side == L:
        style[np.isin(corner, [3, 13]) & (depth > 3)] = 4
    elif c.id == 'mexico-city':
        style[np.isin(corner, [1, 3, 4, 6, 9, 11, 12]) & (depth > 3.2)] = 5
    else:
        return False
    c.stripe(a, b, 0, 0, 'Runoff', plain, 4, style == 0)

    def bands(index, *strips):
        active = style == index
        if not active.any():
            return
        left = a
        for f, tint in strips:
            right = a + (b - a) * f
            material = 'Runoff' if isinstance(tint, str) and tint == 'bare' else 'Paint'
            c.stripe(left, right, 0, 0, material, plain if isinstance(tint, str) and tint == 'bare' else tint, 4, active)
            left = right

    # Each boundary shares both end vertices with the adjacent band.
    if c.id == 'miami':
        wave = .094 * np.sin(s / 17.) + .038 * np.sin(s / 8.6)
        w = smooth((depth - 5) / 6)
        accent = np.where(np.isin(t, [1, 7, 11, 17])[:, None], rgb('e67259'), rgb('338298'))
        bands(1, (.09 * w, 'd6eeea'), ((.32 + wave) * w, '47b5b4'),
              ((.37 + wave) * w, '127b94'), ((.55 + wave) * w, '6ec7bc'),
              ((.635 + wave) * w, accent), (1, '229eac'))
    elif c.id == 'interlagos':
        f = .46 + .25 * np.sin(.022 * s)
        bands(2, (.14, '2a9d60'), (.18, 'f0efde'), (f, '298966'),
              (f + .055, 'eac341'), (f + .105, '174d66'), (1, 'bare'))
    elif c.id == 'las-vegas':
        f = .46 + .23 * np.sin(.036 * s)
        bands(3, (.07, 'f7f4eb'), (f, 'a12637'), (f + .06, 'e4bcb1'), (1, '322837'))
    elif c.id == 'montreal':
        # Orange rejoin line on the paved escape outside T3 and T13.
        bands(4, (.12, 'bare'), (.15, 'ef8336'), (1, 'bare'))
    else:
        field = np.where(np.isin(t, [1, 6])[:, None], rgb('566b96'), rgb('268461'))
        line = np.where((t == 4)[:, None], rgb('e7bd2c'), rgb('f1f3eb'))
        bands(5, (.12, field), (.15, line), (.72, 'bare'), (1, field))
    return True


# Colour transitions indexed against lap footage. The lettering, symbols,
# spacing and pigments use original SmartRace artwork.
WALL_COLORS = {
    'albert-park': [(0,474,'263447'), (478,1067,'edbc35'), (1180,1330,'29496a'),
                    (1340,1810,'1b8083'), (1840,2220,'284365'), (2240,2640,'933043'),
                    (2640,2820,'202630'), (2820,3230,'285d54'), (3232,3544,'2c6095'),
                    (3550,4070,'263634'), (4110,4395,'63283f'), (4415,4620,'233548'),
                    (4690,5278,'263447')],
    'miami': [(0,560,'1d3557'), (562,767,'25443c'), (785,976,'187487'),
              (978,1280,'20866e'), (1290,1715,'e7bd32'), (1720,1997,'242e43'),
              (2001,2448,'253e62'), (2460,2660,'7d3658'), (2660,3108,'238774'),
              (3142,3320,'213d45'), (3330,3585,'d7c736'), (3590,4190,'742c4b'),
              (4200,4917,'e7b835'), (4920,5212,'b4365a'), (5225,5412,'1c3b59')],
    'montreal': [(0,358,'f1c239'), (392,550,'343051'), (551,713,'25426c'),
                 (718,939,'cf3939'), (941,1216,'2789a7'), (1328,1684,'344455'),
                 (1687,2017,'206c53'), (2019,2340,'8b334b'), (2380,2921,'2d3677'),
                 (2995,3330,'292e3a'), (3470,3894,'218f84'), (4018,4361,'edb933')],
    'mexico-city': [(0,489,'2d825d'), (1065,1214,'ebba39'), (1290,1550,'243d48'),
                    (1680,2030,'464873'), (2030,2280,'336daa'), (2300,2739,'deb235'),
                    (2780,3130,'294f56'), (3130,3670,'304774'), (3680,3914,'237054'),
                    (3920,4011,'284a6e'), (4015,4182,'883952'), (4210,4304,'2b8155')],
    'interlagos': [(0,298,'203859'), (4080,4309,'233855')],
    'las-vegas': [(0,322,'313269'), (341,695,'302c3f'), (730,1141,'1a324d'),
                  (1176,1561,'c99a2b'), (1566,1825,'ba275e'), (1833,2031,'303564'),
                  (2033,2250,'24837b'), (2256,2665,'922437'), (2674,3041,'233270'),
                  (3070,3531,'292b48'), (3539,3947,'6029ac'), (3956,4521,'992740'),
                  (4531,4853,'283f8d'), (4855,5175,'34314d'), (5175,5327,'eab634'),
                  (5335,5689,'452e3e'), (5703,6067,'176554'), (6076,6201,'393164')],
}


def wall_paint(c, side, pit, corner, scuff):
    from mesh import rgb

    # Colour blocks anchored to the same wall sections as the safety fencing.
    for a, b, col in WALL_COLORS[c.id]:
        scuff[(c.s >= a) & (c.s < b) & (pit < .1)] = rgb(col)
    if c.id == 'miami' and side == L:
        scuff[(c.s>3790)&(c.s<4220)] = rgb('e1af3a')
    elif c.id == 'montreal' and side == R:
        scuff[(c.s>895)&(c.s<1080)] = rgb('ce3f3c')
        scuff[(c.s>2440)&(c.s<2660)] = rgb('33427a')
    elif c.id == 'las-vegas' and side == L:
        scuff[(c.s>1201)&(c.s<1561)] = rgb('334073')


def roof(q, x, w, d, i, n, h):
    from americas26_arch import garage_roof
    return garage_roof(q, x, w, d, i, n, h)


def landmarks(c):
    from americas26_arch import apex_details, footbridge, barrier_art, street_markings
    if c.id == "miami":
        from americas26_miami import miami
        miami(c)
    elif c.id == "las-vegas":
        from americas26_vegas import vegas
        vegas(c)
    else:
        from americas26_parks import melbourne, interlagos, mexico, montreal
        {"albert-park": melbourne, "interlagos": interlagos, "mexico-city": mexico,
         "montreal": montreal}[c.id](c)
    for s, span in WALKS[c.id]:
        footbridge(c, s, span)
    apex_details(c)
    barrier_art(c, WALL_COLORS[c.id])
    street_markings(c)


# Public crossovers are distinct from the track banner gantries. Share the
# occupied spans with the acoustic baker, including the two Turnpike decks.
WALKS = {
    'albert-park': ((2770,56), (4270,59)),
    'montreal': ((1890,57), (2380,60), (3400,50)),
    'mexico-city': ((1527,60),),
    'interlagos': ((3568,62),),
    'miami': ((555,68), (2240,53)),
    'las-vegas': ((855,55), (1830,76), (2341,63), (3220,86), (3471,93), (4404,86), (4931,76), (5420,65)),
}
TURNPIKE = ((3535, 15.8), (3571, 17.3))
# The final yellow (4520) and blue (5240) spans cross different
# straights 132 m apart. The marina footway alone crosses two lanes.
CAMPUS = ((1491, 1748),)


def overhead(c):
    from road import between
    cover = np.zeros(c.n)
    for s, _ in WALKS[c.id]:
        np.maximum(cover, between(c.s, s % c.L - 1.9, s % c.L + 1.9, 3.), out=cover)
    if c.id == 'miami':
        for pair in CAMPUS:
            for s in pair:
                np.maximum(cover, between(c.s,s-2,s+2,3.),out=cover)
        for s, w in TURNPIKE:
            np.maximum(cover, between(c.s, s - w/2, s + w/2, 4.), out=cover)
    return cover

def bed(c, x, y, z, behind):
    """Grade the DEM under each level water surface before mesh emission."""
    from road import smooth
    step = max(abs(x[0,1]-x[0,0]), abs(y[1,0]-y[0,0]))
    for base, u, v, rows in getattr(c, 'basins', ()):
        dx,dy = x-base[0],y-base[1]
        a,b = dx*u[0]+dy*u[1],dx*v[0]+dy*v[1]
        t,lo,hi = rows.T
        distance = np.maximum(np.maximum(b-t[-1],t[0]-b),
                              np.maximum(np.interp(b,t,lo)-a,a-np.interp(b,t,hi)))
        f = smooth((1.45*step-distance)/(.65*step))
        z[:] += f*np.minimum(0.,base[2]-.85-z)


def grove(c, data):
    """Preserve event plazas and openings onto water in the woodland."""
    # Map rectangles are gaps, not additional runtime instances.
    clearings = {
        'albert-park': [(70,210,596,762),(40,210,885,968),(164,361,728,828),
                        (-476,-190,1230,1511),(-190,-23,1240,1405)],
        'montreal': [(-363,-113,578,842),(-510,-312,1389,1724),
                     (-195,110,616,809),(-370,-54,919,984)],
        'mexico-city': [(-253,50,-237,-14),(-55,122,-316,-214),
                        (781,1106,-1060,-809),(918,1254,-465,-156)],
        'interlagos': [(108,490,-231,227),(448,655,344,505),(49,373,302,591)],
    }
    if c.id not in clearings:
        return data
    trees = data.reshape(-1,5)
    x,y = trees[:,0],trees[:,1]
    keep = np.ones(len(trees),dtype=bool)
    for l,r,b,t in clearings[c.id]:
        keep &= (x<l)|(x>r)|(y<b)|(y>t)
    return trees[keep].ravel()
