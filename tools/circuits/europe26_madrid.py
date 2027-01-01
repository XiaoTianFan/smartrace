"""Madrid, from Feria de Madrid through Valdebebas and back.

The stadium is lofted along the track and its banked wall. A row of
tangent-aligned boxes would leave conspicuous gaps at both ends.
"""
from math import pi,cos,sin
import numpy as np
from mesh import up,rgb
from layouts import L,R
from structures import Station,WHITE,METAL,DARK,ROCK
from landmarks import cylinder
from europe26 import TUNNELS,WALKS
from europe26_parts import clear,crossing,flag,lattice,nameplate,pivot,pole_lights,screen,tunnel

ES=['c52235','f7c437','f7c437','c52235']


def bowl(c,side):
    outer=side==L
    n=30 if outer else 28
    joints=np.rint(np.linspace(c.pt(2495 if outer else 2519),c.pt(3000 if outer else 2975),n+1)).astype(int)
    wall=c.away[side]['end']
    f=c.path+c.normal*wall[:,None]
    zone='MonumentalExterior' if outer else 'MonumentalInterior'
    doc=c.builder
    for k,(a,b) in enumerate(zip(joints,joints[1:])):
        if k in ([5,20] if outer else [7,23]):continue
        face=(a+b)//2
        q=Station(c,c.s[face],side,zone)
        front=4.8 if outer else 3.4
        width=23.8 if outer else 14.2
        bottom=2.06 if outer else 1.55
        slope=.48 if outer else .424
        top=bottom+width*slope
        rows=round(width/.91)
        sep=abs(c.s[b]-c.s[a])
        q.reserve(q.wall+front+width*.5,0,max(width*.69,sep*.65))
        # Interpolate from common seam vertices, including crossfall at
        # the outer wall. Decks rise gradually with the guide's elevation.
        def point(t,x,h):
            e=f[a]+(f[b]-f[a])*t
            offset=c.normal[a]+(c.normal[b]-c.normal[a])*t
            offset[2]=0
            return e+offset*(x+front)*side+up*h
        def band(x,z,y,h,col,mat='Facade',uv=None):
            vv=[point(0,x,z),point(1,x,z),point(1,y,h),point(0,y,h)]
            doc.add(mat,vv,col,uv,zone=zone)
        band(.1,-4,.1,bottom+.1,'adaaa6')
        band(0,bottom-.89,0,bottom-.04,'333c50')
        band(-.06,bottom-.136,-.06,bottom+.03,'f1ebe0')
        band(0,bottom,width,top,'344b6c','Seats',[(0,0),(.68,0),(.68,1.54),(0,1.54)])
        band(width,top,width,top-1.4,'62696e')
        band(width,top-1.4,0,bottom-.32,'666265')
        # Each pair of terraces shares an access aisle.
        for row in range(rows):
            dx=width*(row+.42)/rows
            z=bottom+.1+dx*slope
            j=(row+k*7)%4
            u=((k*9+row*5)%33)/33
            v=j*.25+.008
            w=u+sep/24
            t=(j+1)*.25-.014
            low,high=(.095,.999) if k%2 else (.001,.943)
            vv=[point(low,dx,z),point(high,dx,z),point(high,dx+.087,z+1.34),point(low,dx+.087,z+1.34)]
            doc.add('Crowd',vv,rgb('fffdf8')*(.89+.02*j),[(u,v),(w,v),(w,t),(u,t)],zone=zone)
        t=.04 if k%2 else .954
        doc.quad(zone,'Facade','bbbab8',point(t,0,bottom+.21),point(t+.042,0,bottom+.21),
                 point(t+.042,width,top+.21),point(t,width,top+.21))
        # Open scaffolds, guard rails and diagonal frames.
        for x,h in [(0,bottom),(.5*width,(bottom+top)*.5),(width,top)]:
            for tt in (0,.49):
                doc.tube(zone,'Steel','818789',point(tt,x,-4),point(tt,x,h+.97),.092,4)
                doc.tube(zone,'Steel',METAL,point(tt,x,-1.7),point(tt+.48,x,h-.43),.068,4)
            doc.tube(zone,'Steel',METAL,point(0,x,h+.99),point(1,x,h+.99),.064,4)
        if not outer:continue
        # Photographs show tall, narrow blue, saffron and scarlet streamers
        # silhouetted against the sky along the top edge of the bowl.
        for number,t in enumerate((.21,.79)):
            h=top+7.75+1.23*sin(k*1.82+number)
            doc.tube(zone,'Steel',METAL,point(t,width,top),point(t,width,h),.069,5)
            tint=['db233a','344f85','eeb42d','3974ba','db233a'][(2*k+number)%5]
            doc.quad(zone,'Facade',tint,point(t,width,h),point(t+.081,width,h-.01),
                     point(t+.087,width-.14,h-5.49),point(t,width,h-5.36))


def marquee(c):
    q=Station(c,2740,R,'MonumentalLounge')
    q.base=np.array([-808.,1569.,8.45])
    pivot(q,.26)
    q.reserve(0,0,41)
    # Long rounded hospitality deck under a row of peaked tent roofs.
    for h,x,depth,color,mat in [(-8,13,10,'8d8580','Facade'),(2,15,.45,'cfcbc3','Facade'),
                                (2.45,12.7,4.5,'48616e','Glass'),(6.95,14,.44,'bcbfbd','Steel'),
                                (7.39,12.6,3.65,'3d5664','Glass'),(11.04,14,.59,'ebe8df','Roof')]:
        q.box(0,0,h+.5*depth,x*2,42,depth,color,mat)
        for s in [-1,1]:
            for j in range(12):
                a,b=j*pi/12,(j+1)*pi/12
                x1,x2=x*cos(a),x*cos(b)
                y1,y2=s*(21+x*sin(a)),s*(21+x*sin(b))
                q.panel([(x1,y1,h),(x2,y2,h),(x2,y2,h+depth),(x1,y1,h+depth)],color,mat)
                q.panel([(x1,y1,h+depth),(x2,y2,h+depth),(0,s*21,h+depth),(0,s*21,h+depth)],color,mat)
                if mat=='Glass':
                    q.rod((x1,y1,h),(x1,y1,h+depth),.13,'516468')
    for j in range(6):
        y=(j-2.5)*8
        for s in [-1,1]:
            x=5.94*s
            ring=[(x+i*5.97,y+d*4.08,11.6) for i,d in ((1,1),(1,-1),(-1,-1),(-1,1),(1,1))]
            for a,b in zip(ring,ring[1:]):
                q.panel([a,b,(x,y,15.48),(x,y,15.48)],'edeade','Roof')
            q.box(12.78*s,y,6.91,.29,.47,9.85,'777e80','Steel')
            q.rod((x,y,14.4),(x,y,16.18),.084,WHITE)
    nameplate(q,'M O N U M E N T A L',-14.22,0,7.84,1.64)
    q.box(-14.02,0,7.8,.35,31.88,1.88,'263659')


def exhibition(c,s,title,setback,w,d,h,color):
    """The IFEMA fair halls have long ribbed façades and broad bowed roofs."""
    q=Station(c,s,R,'Feria')
    x=setback
    if not clear(q,x,0,w+4,d+3):return
    q.reserve(x,0,.69*max(w,d))
    q.box(x,0,h*.5-3,w,d,h+6,color)
    face=x-w*.5
    for j in range(9):
        t=(j+.5)/9-.5
        q.box(face-.84,t*d,5.11,1.81,d/9-.31,8.65,'829099')
        q.box(face-1.83,t*d,5.52,.35,d/9-.54,3.19,'435563','Glass')
        q.box(face-2.1,t*d,8.72,1.47,d/9,.63,'bcc3c3')
        q.box(face-1.77,(t-.5/9)*d,h*.51,.7,.75,1.14*h,'b8b8b3')
    q.box(face-.17,0,.77*h,.44,d,.8,'e2e1dc')
    # Arched aluminised roof with recessed seams and full end caps.
    def pt(k,y):
        angle=k/18
        return (x+(angle-.5)*(w+2),y,h-.05+5.6*sin(pi*angle))
    for j in range(18):
        lo,hi=-.5*d-.4,.5*d+.4
        q.panel([pt(j,lo),pt(j+1,lo),pt(j+1,hi),pt(j,hi)],'a9adb0','Roof')
        q.rod(pt(j,lo),pt(j,hi),.12,'9a9b9e',n=4)
        for y in (lo,hi):
            q.panel([pt(j,y),pt(j+1,y),(pt(j+1,y)[0],y,h-.35),(pt(j,y)[0],y,h-.35)],color)
    q.box(face-.21,-d*.28,h-.74,.8,15.7,10.27,'427086')
    nameplate(q,title,face-.66,-d*.28,h-.74,8.19)
    for y,front in [(-.5*d-.87,True),(.5*d+.87,False)]:
        q.box(x,y,h-.71,w*.93,.7,8.72,'496270')
        q.sign('M A D R I D   '+title,(x,y+(-.51 if front else .51),h-.61),5.11,front)


def skyline(c):
    # Valdebebas residential blocks beyond the high point. Broad horizontal
    # spandrels separate recessed glazing, balconies and clay tile cladding.
    for group,stations in enumerate([
        range(808,1136,86),range(1690,2155,81),range(2450,2688,77),
        range(2790,3023,78),range(4310,4651,73),range(4970,5259,73)]):
        for j,s in enumerate(stations):
            q=Station(c,s,L,'Valdebebas'+str(group))
            distance=[94,128,122,107,105,129][group]+27*cos(s)
            q.base=q.pos(distance,0,0)
            pivot(q,[.25,-.08,.17,-.33][j%4])
            w=21+3*(j%3)
            d=48+4*cos(s)
            if not clear(q,0,0,w,d,15,True):continue
            floors=7+(group*j+2*j+1)%6
            q.reserve(0,0,28)
            h=3.29*floors+4.4
            col=['c3beb5','ae785d','cabfaf','998c7f','aca6a0'][(group+3*j)%5]
            q.box(0,0,h*.5-4,w,d,h+8,col)
            q.box(-3,-d*.22,h+1.64,w*.5,d*.41,3.44,'a49e9c')
            for i in range(floors):
                z=h-3.29*i-1.45
                q.box(0,0,z,w+.19,d+.18,1.86,'62717b','Glass')
                q.box(-w*.5,0,z-.91,3.38,d-2,.33,'d0c9bd')
            for t in (-.47,-.13,.19,.34,.47):
                q.box(-w*.5-.51,t*d,h*.5,1.97,1.97,h+.22,col)
            q.box(0,0,h,w+1,d+1,.54,'c6c3be','Roof')


def madrid(c):
    # The first motorway crossing follows T5A, immediately before the
    # climb. The longer return underpass starts on the exit of T17.
    for a,b,h in TUNNELS[c.id]:
        tunnel(c,a,b,h)
        # The underpass bends through T6. Loft the bridge deck between the
        # two portal planes so that its outer corner cannot cover the sign.
        ids=np.flatnonzero((c.s>=a)&(c.s<b))
        ends=[(c.s[ids[0]],1),(c.s[ids[-1]+1],-1)]
        q0,q1=[Station(c,s,L,'Overpass') for s,face in ends]
        for z in (h+.79,h+1.86):
            c.builder.quad('Overpass','Bridge','adaba5',q0.pos(-77,.57,z),q0.pos(77,.57,z),
                           q1.pos(77,-.57,z),q1.pos(-77,-.57,z))
        for s,face in ends:
            q=Station(c,s,L,'Overpass')
            q.box(0,0,h+1.74,162,.66,.92,'b3b1aa','Bridge')
            q.rod((-81,0,h+2.53),(81,0,h+2.53),.13,METAL,n=5)
            for x0 in range(-79,79,7):
                q.box(x0,0,h+2.19,.17,.17,1.03,METAL,'Steel')
            for side in (L,R):
                x=abs(c.away[side]['end'][q.i])+1.1
                q.box(side*45,0,h+.87,72,.89,1.36,'929798','Bridge')
                for i in range(14):
                    off=side*(x+2.46+4.91*i)
                    if clear(q,off,.51*face,4.99,1.29,1.0):
                        q.box(off,.51*face,h*.5-3.8,5,1.29,h+8.43,'a6a29c')
                x0=side*(28 if face==1 else 54)
                q.box(x0,0,h+6,.21,.21,10.1,'96979a','Steel')
                q.box(x0,0,h+11,.66,2.26,.21,ROCK)
    for s,label,hue in WALKS[c.id]:crossing(c,s,label,hue,48,4.31,6.06)
    for side in (L,R):
        bowl(c,side)
        pole_lights(c,703,1382,41,side)
        pole_lights(c,4449,5355,43,side,10.9)
    marquee(c)
    # The crane sits beyond the outer scaffold and the banners.
    q=Station(c,2635,L,'MonumentalDerrick')
    x=q.wall+39
    lattice(q,x,0,-3,45,2.24,'b23a33')
    q.box(x,0,41.92,3.1,3.6,2.94,'a93b31')
    q.box(x,1.9,41.79,1.84,1.3,2.1,'4f575d','Glass')
    q.box(x,12,43.1,1.47,54,.7,'cd4835')
    q.box(x,-12,42.66,2.11,3.83,1.66,'62686d')
    q.rod((x,0,43),(x,0,49.8),.24,'a13234')
    for y in (-14,18,37):
        q.rod((x,0,49.8),(x,y,43.28),.066,METAL,n=4)
    for a in [(5099,'12',101,125,137,18.1,'90969a'),(4982,'14',95,101,70,17.65,'a89c90'),
              (4670,'10',107,146,156,16.91,'b0a699'),(4485,'9',139,113,119,18.36,'939ca1'),
              (223,'5',141,159,170,15.61,'ada69b'),(47,'7',141,117,141,16.3,'988d86')]:
        exhibition(c,*a)
    q=Station(c,571,R,'Plaza')
    flag(q,55,0,0,ES,34,11.8)
    cylinder(q,55,0,.88,3.41,2.65,'cdc7bd')
    q=Station(c,187,R,'Puerta')
    q.box(58,0,5.35,13,54,16.5,'3b5263','Glass')
    q.box(58,0,13.67,25.1,59,1.26,'a0988e','Roof')
    for j in range(-3,4):
        q.box(48,j*8,5,.49,.45,16.93,'aca49d')
        flag(q,42,j*7,0,ES if j%2 else ['d73644'],12.41,3.1)
    nameplate(q,'M A D R I D',51.28,0,9.15,6.09)
    for st,side,dist,yaw,h,w in [(393,L,4,.48,9,12),(960,R,5,.42,7,9),
                                  (2203,R,7,.36,8,10),(2607,L,38,.21,16,17),
                                  (2841,L,34,.06,17,18),(3437,L,6,.68,9,11),(4349,L,8,.41,10,12)]:
        screen(c,st,side,dist,yaw,h,w)
    skyline(c)
