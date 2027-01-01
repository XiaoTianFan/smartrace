"""Blender building details shared by the six layouts.

The input plane is the same local east/north projection as the racing
surfaces. All dimensions are metres. Repeated features share one mesh per
material and district, and use the circuit's normal culling and AO passes.
"""
from math import sin, cos, pi, radians, ceil
import numpy as np
from landmarks import cylinder
from mesh import rgb, up
from structures import Station, WHITE, DARK, METAL, INK
from paddock import spectators


def place(c, x, y, zone, angle=0., z=None):
    """Upright frame in the local map. Offset tracks are not terrain axes."""
    _, i = c.tree.query([x, y])
    q = Station(c, c.s[i], -1, zone)
    a = radians(angle)
    q.x = np.array([cos(a), sin(a), 0.])
    q.y = np.array([-sin(a), cos(a), 0.])
    q.base = np.array([x, y, c.path[i, 2] if z is None else z])
    return q


def footprint(q, width, depth, extra=2.2):
    # Check every metre pair, even across large stadium floors and lakes.
    v = q.c.xy - q.base[:2]
    edge = np.maximum(q.c.edges[-1], q.c.edges[1])
    gap = np.maximum(abs(v @ q.x[:2]) - width / 2, abs(v @ q.y[:2]) - depth / 2)
    return (gap > edge + extra).all()


def garage_roof(q, x, w, d, i, n, h):
    b, r, p = q.box, q.rod, q.panel
    k = q.c.id
    plate = d + .06
    spectators(q, x - 1.42, 4.8, d, i)
    if k == 'montreal':
        # The new paddock's distinctive folded overhangs. A timber soffit
        # and triangular struts follow consecutive alternating roof planes.
        heights = (h + .2, h + 2.36) if i % 2 else (h + 2.36, h + .2)
        roof = [(x-6., -d/2, heights[0]), (x-6., d/2, heights[1]),
                (x+w+1, d/2, h+.5), (x+w+1, -d/2, h+.5)]
        p(roof, 'd9dad5', 'Roof')
        lower = [np.array(v) - .49*up for v in roof]
        p(lower, 'bc966c', 'Roof')
        p([roof[0], roof[1], lower[1], lower[0]], '293137')
        r((x+1, -d/2, h-3), lower[0], .13, DARK)
        r((x+1, d/2, h-3), lower[0], .12, DARK)
        if i % 2 == 0:
            r((x+1, -d/2, 4), (x+1, d/2, h), .19, DARK)
    elif k == 'albert-park':
        b(x+w*.44, 0, h, w+4.2, plate, .4, WHITE, 'Roof')
        b(x-2.61, 0, h+.39, .15, plate, .87, '18364b')
        # Row of peaked temporary hospitality marquees above the garages.
        for side in (-1, 1):
            y = side*d/2
            p([(x-2, y, h+2.7), (x+14, y, h+2.7),
               (x+10, 0, h+4.64), (x+2, 0, h+4.64)], 'f4f3e8', 'Roof')
            for a in (-2, 14):
                r((x+a, y, h), (x+a, y, h+2.7), .065, WHITE)
        for a, ridge in ((-2, 2), (14, 10)):
            p([(x+a,-d/2,h+2.7), (x+a,d/2,h+2.7),
               (x+ridge,0,h+4.64), (x+ridge,0,h+4.64)], 'fcfbf3', 'Roof')
    elif k == 'las-vegas':
        b(x+w*.49, 0, h, w+6.4, plate, .58, DARK, 'Roof')
        b(x-3.58, 0, h+.52, .32, plate, 1.12, '282933')
        for z in (4.37, 7.81, h+.85):
            b(x-3.79, 0, z, .09, plate, .14, 'f83f49', 'Neon')
        b(x+.31, 0, h+2., .25, d-.04, 3.5, '364356', 'Glass')
        b(x+w*.37, 0, h+3.82, w+9.8, plate, .59, '252532', 'Roof')
        b(x-7.09, 0, h+3.69, .49, plate, .27, 'ff2a36', 'Neon')
        for a in (x-2.9, x+10.):
            r((a,-d/2,h), (a,-d/2,h+3.86), .12, METAL)
    elif k == 'miami':
        b(x+w*.41, 0, h, w+6.6, plate, .65, WHITE, 'Roof')
        b(x-4.1, 0, h-.17, .24, plate, .82, '32a7af')
        b(x-4.25, 0, h+.26, .19, plate, .15, WHITE)
        for j in (-1, 1):
            r((x+8, j*d*.48, h+2.92), (x-4, j*d*.48, h+.1), .108, WHITE)
            r((x+8, j*d*.48, h), (x+8, j*d*.48, h+3.2), .14, WHITE)
        if 1 < i < n - 2:
            b(x+5, 0, h+1.48, 7, plate, 2.74, '547289', 'Glass')
            b(x+5, 0, h+2.97, 9, plate, .29, WHITE, 'Roof')
    elif k == 'mexico-city':
        b(x+w*.39, 0, h, w+7.45, plate, .76, 'd0d4ce', 'Roof')
        b(x-5.33, 0, h-.17, .44, plate, .77, '697677')
        b(x-5.52, 0, h+.28, .21, plate, .19, WHITE)
        if i % 3 == 1:
            b(x+7.6, 0, h+1.18, 8.55, 8.9, 2.4, 'b6bec5')
            for j in range(5):
                b(x+3.29, 0, h+.4+j*.36, .12, 7.8, .13, '53575b')
        for y in (-.27*d, .27*d):
            r((x,y,h-3.), (x-5.,y,h-.39), .16, WHITE)
    elif k == 'interlagos':
        b(x+w*.45, 0, h, w+6.4, plate, .44, '74888d', 'Roof')
        b(x-3.98, 0, h-.14, .29, plate, .68, '385057')
        # The camera sees the high retaining wall and the back of the
        # garages from Ferradura. Window bands follow the two stepped decks.
        rear = x+w
        for j in range(2):
            a = rear+.56*j
            z = 4.59+3.38*j
            b(a+.09, 0, z+1.65, .12, d-.77, 2.31, '3e5565','Glass')
            b(a+.38, 0, z+.08, .92, d+.06, .34, WHITE)
            for y in (-.45, -.14, .14, .45):
                b(a+.18, d*y, z+1.52, .18, .13, 2.83, METAL)
        b(rear+.02, 0, -3.35, .53, d+.01, 15., '797d7e')
        b(rear+.47, 0, 1.88, .49, .69*d, 3.3, '38464c')
        b(rear+.51, d*.471, -3.17, .65, .61, 15.3, 'b9bfbd')
        b(rear+.43, 0, -1.73, .85, d, .47, '24584d')
        for y in (-d*.27, d*.27):
            r((x,y,h-2.9), (x-4,y,h-.27), .135, WHITE)
        if i % 4 == 2:
            b(x+.6, 0, h+1.98, 8.7, d*1.8, 3.65, '374657', 'Glass')
            b(x, 0, h+3.81, 10.5, d*1.84, .38, WHITE, 'Roof')
    else:
        return False
    return True


def lake(q, rows, shade='428b8e'):
    """Trapezoids between shoreline estimates on the local XY grid."""
    if not hasattr(q.c, 'basins'):
        q.c.basins = []
    q.c.basins.append((q.base, q.x[:2], q.y[:2], np.array(rows)))
    # Join the drawn shoreline to the coarser topographic mesh. Vertical
    # retaining edges around man-made pools, a soft bank for park lakes.
    soft = q.c.id in ('albert-park','interlagos','montreal')
    tint = '597448' if soft else '938f83'
    path = [(x,y) for y,x,_ in rows] + [(x,y) for y,_,x in rows[::-1]]
    edge = np.array(path, dtype=float)
    tangent = np.roll(edge,-1,0) - np.roll(edge,1,0)
    normal = tangent[:,::-1]*[-1,1] / np.linalg.norm(tangent,axis=1)[:,None]
    outer = edge + normal*(2.5 if soft else .35)
    top = .42 if soft else .28
    for i in range(len(edge)):
        u, v = edge[i-1], edge[i]
        a, b = outer[i-1], outer[i]
        q.panel([(*u,0),(*v,0),(*b,top),(*a,top)],tint,'Tower')
        q.panel([(*a,top),(*b,top),(*b,-8),(*a,-8)],tint,'Tower')
    for a, b in zip(rows, rows[1:]):
        y, x1, x2 = a
        v, u1, u2 = b
        points = [(x1,y,0), (x2,y,0), (u2,v,0), (u1,v,0)]
        q.panel(points, shade, 'Water', [(x/16, y/20) for x, y, z in points])
        # No trees in water. Tiled exclusions keep the shore tree line.
        for t in np.linspace(0, 1, max(2, int((v-y)/40)+1)):
            left, right = x1+(u1-x1)*t, x2+(u2-x2)*t
            for x in np.linspace(left, right, max(2, int((right-left)/38)+1)):
                q.reserve(x, y+(v-y)*t, 27)


def tower(q, w, d, h, stone, glass, accent=None, ribs=0, band=6.8):
    """Window ribbons use facade planes, avoiding thousands of hidden boxes."""
    if not footprint(q, w+3, d+3):
        return
    q.reserve(0, 0, .55*np.hypot(w,d))
    b = q.box
    foot = -65 if q.c.id == 'interlagos' else -12
    b(0, 0, (h+foot)/2, w, d, h-foot, stone, 'Tower')
    b(0, 0, h+.08, w+1.5, d+1.5, .9, stone, 'Roof')
    b(0, 0, h+1.1, w*.57, d*.58, 2.5, '71797b', 'Tower')
    count = max(1, int((h-5)/band))
    for side in (-1, 1):
        for j in range(count):
            z = h-1-j*band
            base = z - .67*band
            for x, y, u, v in ((side*(w/2+.03),0,0,.48*d), (0,side*(d/2+.03),.48*w,0)):
                tint = accent if accent and j%7 == 0 else glass
                q.panel([(x-u,y-v,base),(x+u,y+v,base),(x+u,y+v,z),(x-u,y-v,z)],
                        tint, 'Neon' if tint == accent else 'Glass')
        if ribs:
            for t in np.linspace(-.46, .46, ribs):
                b(w*t, side*(d/2+.24), h*.5, .77, .64, h, stone, 'Tower')
        if accent:
            b(.5*(w+.48)*side, 0, h-1., .6, d+1, .49, accent, 'Neon')
            b(0, .5*(d+.48)*side, h-1., w+1, .6, .49, accent, 'Neon')
            for y in (-.49*d,.49*d):
                b(side*w*.496, y, h*.5, 1.49, 1.72, h, stone, 'Tower')


def footbridge(c, station, length, tint='b0bac4'):
    """Longer public crossings with open Warren trusses on both faces."""
    q = Station(c, station, -1, 'Walkways')
    from americas26 import WALK_PAINT
    walkway(q, length, tint, WALK_PAINT.get((c.id,station)))


def walkway(q, length, tint='b0bac4', colours=None):
    face,trim=colours or (INK,q.accent)
    q.box(0,0,6.03,length,3.35,.64,tint,'Bridge')
    q.box(0,0,9.15,length,3.65,.27,'aab3bc','Roof')
    for side in (-1, 1):
        q.box(0,side*1.61,6.76,length,.15,.86,face)
        q.box(0,side*1.66,7.2,length,.13,.095,trim)
        cuts = round(length/3)
        for j in range(cuts):
            x = length*(j/cuts-.5)
            q.rod((x,side*1.55,6.2+2.9*(j%2)), (x+length/cuts,side*1.55,9.1-2.9*(j%2)), .1, tint)
        x = (length/2-2.4)*side
        if q.clear(x,0,3.9,3.9):
            q.box(x,0,1.6,2.2,3.2,9.25,'858786')
            q.reserve(x,0,3.)


def floodlights(c, intervals, spacing=34):
    for a, end, side in intervals:
        for s in np.arange(a, end, spacing):
            q = Station(c, s, side, 'RaceLights')
            x = q.wall + .52
            if not q.clear(x, 0, .66, .66, 1.):
                continue
            # A cantilevered pair of slim lamps. No per-lamp runtime lights.
            q.rod((x,0,-3.), (x,0,9.5), .118, '969ca6')
            q.rod((x,0,7.45), (x-1.63,0,9.63), .082, 'acb5b6')
            q.box(x-1.,0,9.53,2.4,.1,.13,METAL,'Steel')
            q.box(x-2.1,0,9.65,.47,1.73,.32,'4b4b56','Steel')
            q.flood(x-2.48,0,9.48)
            q.panel([(x-2.34,-.81,9.38),(x-2.34,.81,9.38),(x-2.41,.81,9.69),
                     (x-2.41,-.81,9.69)],'fffaf1','Lamp')


def apex_details(c):
    # Flexible marker posts behind selected tight inside kerbs.
    picks = {
        'miami': (1, 8, 11, 14, 15, 17), 'montreal': (3, 6, 8, 13),
        'albert-park': (1, 3, 9, 11, 13), 'mexico-city': (1, 2, 4, 6, 9, 11, 13),
        'interlagos': (2, 8, 10), 'las-vegas': (5, 7, 8, 12, 14, 15),
    }
    for tag, side, _, s, _ in c.turns:
        if int(tag[1:].rstrip('a')) not in picks[c.id]:
            continue
        q = Station(c, s, side, 'ApexPosts')
        x = q.edge + c.away[side]['bands']['kerb'][q.i] + .49
        if not q.clear(x, 0, .36, .36, .6) or x > q.wall - .28:
            continue
        z = q.c.normal[q.i,2]*side*x
        cylinder(q,x,0,z+.03,.146,.09,DARK,'Steel',8)
        for j in range(5):
            cylinder(q,x,0,z+.13+.154*j,.073,.155,WHITE if j%2 else 'ed572f','Tower',8)



def palms(c, rows):
    from landmarks import palm
    for s0, s1, side, step, gap in rows:
        for s in range(s0,s1,step):
            q = Station(c,s,side,'Palms')
            x = q.wall+gap+c.rng.uniform(-1.4,1.4)
            pos = q.pos(x,0,0)
            if not q.clear(x,0,7,7,3) or any(np.linalg.norm(pos[:2]-p[:2])<r+2 for p,r in c.obstacles):
                continue
            palm(q,x,0,c.rng.uniform(9.6,15.8))

def barrier_art(c, runs):
    """Original graphic motifs printed flush on the 4 m concrete faces."""
    from structures import glyphs
    # A shared material for the entire lap. Clip the work to painted blocks
    # and skip every pit opening. Ground height includes crown and camber.
    colors = {
        'miami': ('6fdfde', 'ee7654'), 'montreal': ('efb6a0', 'cb3940'),
        'mexico-city': ('e2be75', 'f4efdc'), 'las-vegas': ('ec9873', 'f15a79'),
        'albert-park': ('efd469', 'e7edee'), 'interlagos': ('f2d24a', 'a7daca'),
    }
    light, accent = colors[c.id]
    word = {'miami': 'MIAMI', 'montreal': 'MONTRÉAL', 'mexico-city': 'MÉXICO',
            'las-vegas': 'VEGAS', 'albert-park': 'MELBOURNE', 'interlagos': 'BRASIL'}
    for side in (-1, 1):
        away = c.away[side]
        wall = c.coord(away['end'] - side*.023)

        def art(i, lift=0.):
            # Local horizontal coordinates follow the text direction as
            # seen from trackside. Decals never bridge a joint in the wall.
            a, b = wall[i], wall[i+2]
            right = a-b if side < 0 else b-a
            base = (a+b)*.5 + up*.53 - side*c.normal[i]*lift

            def panel(path, color):
                verts = [base + right*x + up*y for x,y in path]
                c.builder.quad('WallArt','Neon' if c.id == 'las-vegas' else 'Enamel',color,*verts)

            def badge(label, color, scale=1.):
                f = glyphs(label)
                size = min(.89*scale, 3.42/np.ptp(f[:,:,0]))
                p = base + size*(f[:,:,[0]]*right/4 + f[:,:,[1]]*up)
                c.builder.add('Enamel',p,color,zone='WallArt')
            return panel, badge

        for idx,(start, stop, _) in enumerate(runs):
            i0 = (c.pt(start)//2 + 1)*2
            i1 = min(c.n-2, int(stop*c.n/c.L)-2)
            for j,i in enumerate(range(i0, i1, 6+(idx%3)*2)):
                if np.max(away['pit'][i:i+3]) > .03:
                    continue
                panel, badge = art(i)
                if j == 2 and side == (1 if idx%2 else -1):
                    badge(word[c.id], 'f7f2e7')
                elif c.id == 'las-vegas':
                    for x in (-.27,0,.27):
                        panel([(x-.057,0),(x,.32),(x+.057,0),(x,-.32)],light if x else accent)
                    for x in (-.17,.1):
                        panel([(x,-.088),(x,.088),(x+.07,.088),(x+.07,-.088)],'eee7cd')
                elif c.id == 'mexico-city':
                    for k in range(5):
                        x = (k-2)*.14
                        h = .34 - .093*abs(k-2)
                        panel([(x-.055,-h),(x-.055,h),(x+.055,h),(x+.055,-h)],light if k%2 else accent)
                else:
                    for k in range(3):
                        x = -.31+.155*k
                        y = .3-.064*k
                        panel([(x,-y),(x+.101,y),(x+.192,y),(x+.091,-y)],light if k%2 else accent)
                    panel([(.18,-.082),(.21,.082),(.415,.082),(.385,-.082)],WHITE)
        if c.id == 'montreal' and side == -1:
            # Echo the historic French greeting at the Wall of Champions.
            first = c.pt(3952)//2*2
            for j,i in enumerate(range(first,first+28,2)):
                panel, badge = art(i)
                if j in (4,5,6):
                    panel([(-.5,-.47),(-.5,.47),(.5,.47),(.5,-.47)],'19406e')
                    _, badge = art(i,.031)
                    badge(('QUÉBEC','AU','BIENVENUE')[j-4], WHITE)
                else:
                    for k in range(5):
                        x = -.47+.193*k
                        panel([(x,-.423),(x+.072,-.423),(x+.18,.423),(x+.108,.423)],'c02a3e')


def street_markings(c):
    """Fragments of public lane dividers retained during GP weekends."""
    k = np.arange(c.n)

    def line(a, b, x, width=.1, period=1, paint='e4e3d9'):
        active = (c.s>a)&(c.s<b)&(k%period==0)
        c.stripe(x-width*.5,x+width*.5,.009,.009,'Paint',paint,3.9,active)

    if c.id == 'albert-park':
        # Melbourne's roads remain visibly striped down Lakeside Drive.
        for a, b in ((1280,1464), (1535,1767), (2106,3267), (3670,4018)):
            line(a,b,-.43,.115,5)
        for a, b in ((1294,1496),(2206,2521),(2575,3264),(3747,4040)):
            line(a,b,2.94,.1,5)
        for a, b in ((2178,2406),(2498,3002)):
            line(a,b,-3.84,.109)
        line(2620,3066,.05,.117)
    elif c.id == 'miami':
        line(2727,3074,-.89,.119,6,'c0c5c7')
        line(3377,3474,-1.48,.127,3,'daddd6')
    elif c.id == 'montreal':
        # A faded transversal just after the dark footbridge on Casino.
        for x in np.arange(-5.,5.,.5):
            c.stencil(3033,[(x,0),(x+.5,0),(x+.5,.14),(x,.14)],'b6b5b0')
    elif c.id == 'las-vegas':
        # Strip markings immediately before the yellow-wall chicane.
        c.traffic_arrow(5113,-1.76,1,'b1ada1')
        for x in np.arange(-3.5,0.,.5):
            c.stencil(5118,[(x,0),(x+.5,0),(x+.5,.31),(x,.31)],'a9a59d')
        for x in (-.15,.15):
            line(767,1555,x,.118,1,'daa727')
        for x in (-3.39,3.39):
            line(866,1446,x,.11,6,'a3a2a4')
        for a, b in ((2383,3186),(3359,5063),(5442,6001)):
            for x in (-3.45,0.,3.45):
                line(a,b,x,.117,6,'a7a5a1')
        line(5452,5903,-.85,.118,1,'d3d1cd')
        # Softly lit LED fascia. Use existing vertex colours in the same
        # emissive shader as the hotel ribbons, backed by concrete at grade.
        from americas26 import WALL_COLORS
        for side in (-1,1):
            lane = c.away[side]
            edge = lane['end']-side*.008
            for a,b,hue in WALL_COLORS[c.id]:
                active = (c.s>a)&(c.s<b)&(lane['pit']<.03)
                if a<727 or 5321<a<5995:
                    continue
                # Put a dimmer face behind the bright diamond inlays.
                tone = .73*rgb(hue)
                c.stripe(edge,edge,.094,.952,'Neon',tone,mask=active,step=2)
