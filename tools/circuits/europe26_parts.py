"""Small static assemblies shared by the European track scenes."""
from math import sin,cos,pi
import numpy as np
from mesh import up,rgb
from structures import Station,WHITE,ROCK,METAL,DARK,INK,glyphs
from layouts import L,R


def clear(q,x,y,w,d,gap=1.6,walls=False):
    """Test the footprint against *all* road samples including close returns."""
    c=q.c
    v=c.xy-q.pos(x,y,0)[:2]
    a=np.maximum(0,np.abs(v@q.x[:2])-.5*w)
    b=np.maximum(0,np.abs(v@q.y[:2])-.5*d)
    side=(v*c.normal[:,:2]).sum(1)<0
    bound=np.where(side,c.away[L]['end'] if walls else c.edges[L],
                      -c.away[R]['end'] if walls else c.edges[R])
    return bool(np.all(a*a+b*b>(bound+gap)**2))


def pivot(q,angle):
    q.x,q.y=q.x*cos(angle)+q.y*sin(angle),q.y*cos(angle)-q.x*sin(angle)
    return q


def nameplate(q,text,x,y,z,size,col=WHITE):
    # A sign parallel with the track and readable from the circuit.
    v=glyphs(text)*size
    pts=q.pos(x,y,z)+v[:,:,[0]]*q.y*q.side+v[:,:,[1]]*up
    q.b.add('Letter',pts,col,zone=q.zone)


def flag(q,x,y,z,colors,height=6,length=2.28,aspect=.64,vertical=False):
    """Four fabric strips give a small twist to an otherwise static flag."""
    q.rod((x,y,z-.37),(x,y,z+height+.14),.046,METAL,n=4)
    def pt(t,u):
        return (x+.21*sin(7*t+.25*u)*t,y+t*length,z+height-length*aspect*u-.13*t+.086*sin(9*t))
    n=len(colors)
    for i,col in enumerate(colors):
        for j in range(4):
            a,b=(i+j/4)/n,(i+(j+1)/4)/n
            if vertical:corners=[pt(a,0),pt(b,0),pt(b,1),pt(a,1)]
            else:
                a,b=j/4,(j+1)/4
                corners=[pt(a,i/n),pt(b,i/n),pt(b,(i+1)/n),pt(a,(i+1)/n)]
            q.panel(corners,col)


def crossing(c,station,label,hue,span=48,depth=4.1,height=6.4,glass=True):
    """Pedestrian deck. Place the portal feet clear of each barrier."""
    q=Station(c,station,L,'Footbridge')
    a,b=[max(span*.5,abs(c.away[i]['end'][q.i])+3) for i in (L,R)]
    w=a+b
    mid=(a-b)/2
    q.box(mid,0,height,w,depth,.68,'81878a','Bridge')
    for x,side in [(a,L),(-b,R)]:
        if not clear(q,x,0,1.2,depth):continue
        q.reserve(x,0,depth)
        q.box(x,0,height/2-1.7,.83,depth-.16,height+3.6,'a7a49f','Bridge')
        q.box(x,0,height-.51,3.9,depth+.2,.69,'a7a8a8','Bridge')
        q.rod((x,0,height-2.6),(x-3.8*side,0,height-.6),.39,'929699','Steel',6)
    for face in (-1,1):
        y=face*depth*.5
        q.box(mid,y,height+.42,w+.8,.39,1.63,hue,'Bridge')
        q.box(mid,y,height+1.19,w+.9,.47,.078,WHITE,'Bridge')
        q.sign(label,(0,y+face*.24,height+.43),1.26,face==-1)
        for i in range(round(w/2.9)):
            x=mid-w/2+(i+.5)*w/round(w/2.9)
            q.box(x,y,height+1.99,.115,.14,1.57,METAL,'Steel')
            if i%3==1:
                q.rod((x-1.4,y+.08,height+1.17),(x+1.4,y+.08,height+2.88),.059,METAL)
        if glass:q.box(mid,y,height+1.96,w,.083,1.53,'486371','Glass')
        else:q.box(mid,y,height+2.77,w,.1,.13,METAL,'Steel')
    if glass:q.box(mid,0,height+2.84,w+1.2,depth+.57,.23,WHITE,'Roof')


def tunnel(c,start,end,h,coast=False):
    """Modular concrete vault, separated lights, portal returns and soffits."""
    s=c.s
    inside=(s>=start)&(s<end)
    side={d:c.away[d]['end']+d*.39 for d in (L,R)}
    y=side[R]
    x=side[L]
    col='9d9483' if coast else 'a2a7a7'
    c.stripe(y,x,h,h,'Roof','616365',mask=inside)
    c.stripe(y-R*.28,x-L*.28,h+.71,h+.71,'Roof','a29e95',mask=inside)
    for d,offset in side.items():
        opened=coast and d==L
        back=offset+d*.56
        shoulder=offset-d*.83
        c.stripe(shoulder,offset,h-.04,h-.58,'Roof','786f63',mask=inside)
        c.stripe(offset,back,h-.56,h+.72,'Bridge','beb8ad',mask=inside)
        c.stripe(offset,offset,4.06,h-.49,'Tower',col,mask=inside)
        closed=inside&((s<start+72)|(s>end-111)) if opened else inside
        if opened:
            # The harbour is visible through narrow horizontal openings high
            # in the left wall. Do not leave a full-height strip of sky.
            windows=inside&~closed
            c.stripe(offset,offset,-.49,2.51,'Tower','9e927d',mask=windows)
            c.stripe(offset,offset,3.87,4.08,'Tower','a69883',mask=windows)
            c.stripe(offset-.5,offset,2.54,2.54,'Steel','b1a492',mask=windows)
            c.stripe(offset-.06,offset-.06,.36,1.54,'Guard','a3988a',mask=windows)
        c.stripe(offset,offset,-.49,4.06,'Tower',col,mask=closed)
        c.stripe(offset-d*.02,offset-d*.02,1.05,1.32,'Enamel','716c61',mask=closed)
        # Keep luminaires separated, so the pulse remains visible at speed.
        rails=offset*.49
        c.stripe(rails-.18,rails+.18,h-.096,h-.096,'Steel','3e474c',mask=inside)
        on=inside&((np.arange(c.n)%4)<3)
        c.stripe(rails-.11,rails+.11,h-.117,h-.117,'Lamp','f7c474' if coast else 'f6e9d2',mask=on)
        if coast:
            c.stripe(offset-d*.061,offset-d*.061,.19,.79,'Enamel','ad8759',mask=inside)
            c.stripe(offset-d*.064,offset-d*.064,1.73,1.87,'Enamel','d5b588',mask=inside)
        c.stripe(offset*.76-.1,offset*.76+.1,h-.053,h-.053,'Steel','3c4246',mask=inside)
    for i in np.flatnonzero(inside)[::5]:
        q=Station(c,s[i],L,'Tunnel')
        for off in [x[i],y[i]]:
            q.box(off,0,1.53,.57,.83,5.75,'a99e8b','Bridge')
            q.box(off,0,h-.48,1.14,1.22,1.44,'b2ab9e','Bridge')
        q.box((x[i]+y[i])*.5,0,h+.035,x[i]-y[i],.23,.18,'6e685d','Steel')
    ids=np.flatnonzero(inside)
    for i,d in [(ids[0],-1),(ids[-1]+1,1)]:
        q=Station(c,s[i],L,'TunnelPortal')
        span=x[i]-y[i]+2
        mid=(x[i]+y[i])*.5
        q.box(mid,0,h+1.32,span,.86,2.87,'c9bfaa','Bridge')
        q.box(mid,.44*d,h+1.23,span-.31,.063,1.96,'495364' if coast else '992433','Bridge')
        q.sign('M O N A C O' if coast else 'M A D R I D',(mid,.518*d,h+1.23),1.37,d==-1)
        for edge in [x[i]+.34,y[i]-.34]:
            q.box(edge,0,h*.52,1.3,1.31,h+1.81,'e0dacb','Bridge')
            q.box(edge,d*.67,2.34,.36,.055,1.2,'dc5c34','Enamel')


def lattice(q,x,y,z,h,width=1.65,color=WHITE):
    """Airy communication masts and temporary television platforms."""
    n=max(2,round(h/3.7))
    for j in range(4):
        a=pi*j/2
        u,v=cos(a)*width*.67,sin(a)*width*.67
        q.rod((x+u,y+v,z),(x+u*.75,y+v*.75,z+h),.095,color,n=4)
        for i in range(n):
            r=1-.25*i/n
            q.rod((x+u*r,y+v*r,z+i*h/n),(x-v*(r-.25/n),y+u*(r-.25/n),z+(i+1)*h/n),.057,color,n=4)


def screen(c,st,side,dist=6.8,angle=.12,height=6.4,width=12):
    q=Station(c,st,side,'ReplayBoards')
    x=q.wall+dist
    q.base=q.pos(x,0,0)
    pivot(q,angle)
    if not clear(q,0,0,2.41,width+1.1,1,True):return
    q.reserve(0,0,width*.58)
    z=height+2.4
    for y in [-.29*width,.29*width]:
        q.box(0,y,z*.5-1,.46,.51,z+3,'656962','Steel')
    h=width*.5625
    q.box(0,0,z,.85,width,h,'2e373d','Tower')
    q.box(-.44,0,z,.06,width*.969,h*.915,'263647','Glass')
    # Quiet, abstract timing graphic. No rider names or fabricated results.
    for k in range(5):
        y=-width*.15
        q.box(-.51,y,z+(2-k)*h*.151,.05,width*.47,.114,'687275')
        q.box(-.51,width*.28,z+(2-k)*h*.151,.05,width*.19,.28,
              ['c4cbcd','9cbca3','ccb07f','81a7b7','a59294'][k])
    q.box(-.51,0,z+h*.376,.06,width*.969,.38,q.color)


def pole_lights(c,a,b,step,side,h=9.4):
    """Paired luminaires on the city streets."""
    for s in np.arange(a,b,step):
        q=Station(c,s,side,'Lighting')
        x=q.wall+.9
        if not clear(q,x,0,.32,.32,.48):continue
        q.rod((x,0,-2),(x,0,h),.083,'495359',n=5)
        q.rod((x,0,-2),(x,0,1.1),.16,'4f5356',n=5)
        for j in [-1,1]:
            q.rod((x,0,h-.58),(x-.47,1.32*j,h),.06,'465159',n=4)
            q.box(x-.47,1.33*j,h,.71,.41,.18,'565f68')
            q.box(x-.47,1.33*j,h-.108,.58,.34,.056,'d1d0bd')
