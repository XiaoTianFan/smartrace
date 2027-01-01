"""Trackside structures anchored to physical stations. Lengths and heights are
art-directed from photographs. The footprint guard always wins in tight spaces."""
from mesh import up,rgb
from math import sin,cos,pi,sqrt,ceil
import numpy as np
import bpy
import paddock
from functools import lru_cache

METAL='bcc3c4'; WHITE='ebece8'; DARK='252d36'; ROCK='737b7e'; INK='192433'
@lru_cache(None)
def glyphs(text):
    font=bpy.data.curves.new('Signwriting','FONT')
    font.body=text;font.align_x=font.align_y='CENTER';font.resolution_u=1
    if not hasattr(glyphs,'font'):
        glyphs.font=bpy.data.fonts.load('/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf')
    font.font=glyphs.font
    obj=bpy.data.objects.new('Stencil',font);bpy.context.collection.objects.link(obj)
    data=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    vv=np.array([tuple(v.co[:2]) for v in data.vertices])
    data.calc_loop_triangles()
    ff=np.array([tuple(t.vertices) for t in data.loop_triangles])
    bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(data);bpy.data.curves.remove(font)
    return vv[ff[:,[0,1,2,2]]]

class Station:
    # Local X points to the selected side of the road, Y along the centerline.
    def __init__(self,c,s,side,zone):
        self.c=c;self.b=c.builder;self.side=side
        self.zone=zone;i=self.i=c.pt(s)
        self.x=c.normal[i].copy()*side;self.x[2]=0.
        self.y=c.tangent[i].copy()
        self.base=c.path[i]+self.y*((s-c.s[i]+c.L/2)%c.L-c.L/2)
        self.edge=c.edges[side][i]
        self.wall=abs(c.away[side]['end'][i])
        self.color=c.a.theme;self.accent=c.a.secondary
    def pos(self,x,y,z):return self.base+self.x*x+self.y*y+up*z
    def flood(self,x,y,z):
        # A luminaire position and its aim on the road, in Blender XYZ.
        # The renderer draws the lens. The ground pass bakes all light pools.
        if not hasattr(self.c,'lights'):self.c.lights=[]
        aim=self.pos(min(3.6,self.edge*.48),y,0.)
        self.c.lights.extend(np.r_[self.pos(x,y,z),aim].round(2).tolist())
    def clear(self,x,y,w,d,gap=1.7):
        points=np.array([self.pos(a,b,0)[:2] for a in np.linspace(x-w*.5,x+w*.5,4) for b in np.linspace(y-d*.5,y+d*.5,5)])
        dist,j=self.c.tree.query(points)
        return (dist>np.maximum(self.c.edges[-1][j],self.c.edges[1][j])+gap).all()
    def reserve(self,x,y,r):
        self.c.obstacles.append((self.pos(x,y,0),r))
    def box(self,x,y,z,w,d,h,col,mat='Facade'):
        self.b.solid(self.zone,mat,col,self.pos(x,y,z),self.x*(w/2),self.y*(d/2),up*(h/2))
    def panel(self,points,col,mat='Facade',uv=None):
        pts=[self.pos(*p) for p in points]
        if uv is None:self.b.quad(self.zone,mat,col,*pts)
        else:self.b.add(mat,pts,col,uv,zone=self.zone)
    def rod(self,a,b,r=.087,col=METAL,mat='Steel',n=5):
        self.b.tube(self.zone,mat,col,self.pos(*a),self.pos(*b),r,n)
    def sign(self,text,center,size,front=True,color=WHITE):
        v=glyphs(text)*size
        p=self.pos(*center)
        u=-self.x*self.side if front else self.x*self.side
        points=p+v[:,:,[0]]*u+v[:,:,[1]]*up
        self.b.add('Letter',points,color,zone=self.zone)
    def canopy(self,x,y,z,w,l,style):
        # Longitudinally cut fabric panels, with cable stays and a central mast.
        b=self.box;panel=self.panel;r=self.rod
        if style in ['sail','scallop']:
            # Tensioned fabric at Yas peaks around a mast. Sepang has a
            # folded, pointed leading edge. Istanbul follows a shallow arch.
            marina=self.c.id=='yas-marina'
            arch=style=='scallop'
            peak=2.1 if arch else 3.54 if marina else 2.92
            mast=.625 if marina else .69
            def corner(k,d):
                arc=max(0,sin(pi*k))
                if marina:
                    radius=((k-.5)**2+(.87*(d-mast))**2)**.5
                    h=.55*arc+4.57*max(0,1-(radius/.71)**.62)+.86*d
                    bow=.102*arc
                elif arch:
                    h=peak*arc**.68*(1-.45*d)+.82*d
                    bow=.01*arc
                else:
                    h=peak*(1-abs(k-.5)*2)*(1-d*.4)+.78*d+1.1*arc*sin(pi*d)
                    bow=-.09*arc
                return (x+w*(d+bow*(1-d)),y+l*(k-.5),z+h)
            depths=[0,.32,mast-.11,mast,mast+.11,1] if marina else [0,.36,mast,1]
            cuts=12 if marina else 8
            for i in range(cuts):
                f=i/cuts;g=(i+1)/cuts
                for a,d in zip(depths,depths[1:]):
                    panel([corner(f,a),corner(f,d),corner(g,d),corner(g,a)],'fff9ed','Roof')
                panel([corner(f,0),corner(g,0),np.array(corner(g,0))-up*.23,np.array(corner(f,0))-up*.23],'b5c5cd','Roof')
                if marina or i%2==0:
                    r(corner(f,0),corner(g if marina else g+1/cuts,0),.115,'dedeca')
            # One rear support per bay. Beam under the outer edge, back
            # spine, triangular struts and stays all share their end points.
            foot=corner(0,1);far=corner(1,1)
            r((foot[0],foot[1],-3.5),foot,.225,ROCK)
            r((far[0],far[1],-3.5),far,.168,ROCK)
            r(foot,far,.166,WHITE)
            joint=(x+w,y,z+.24)
            r(foot,joint,.14,METAL);r(joint,far,.14,METAL)
            r((x+w,y,-3.5),joint,.207,ROCK)
            tip=np.array(corner(.5,mast))+up*(.68 if marina else 1.91)
            r(joint,tip,.215,WHITE)
            r((x+w,y,z-2.57),corner(.5,mast),.16,METAL)
            for k in [0,.5,1]:
                for a,d in zip(depths,depths[1:]):
                    r(corner(k,a),corner(k,d),.114 if k==.5 else .132,WHITE)
                if k!=.5:
                    r((x+w,y+l*(k-.5),z-3.71),corner(k,.32),.146,METAL)
                    r(corner(k,0),tip,.052,WHITE)
                    r(corner(k,1),tip,.075,WHITE)
                    r(corner(k,0),joint,.086,WHITE)
            if marina:
                for k in (.16,.33,.67,.84):
                    pt=np.array(corner(k,0))-up*.247
                    r(pt,pt-up*.17,.17,WHITE,'Lamp',6)
            return
        elif style=='blade':
            p=self.pos(x+.5*w,y,z)
            self.b.solid(self.zone,'Roof','cccece',p,self.x*(w/2)-up*.94,self.y*(l/2),up*.24)
            b(x,y,z+.93,.38,l,.66,self.color)
            r((x+.3,y,z+.91),(x+w*.77,y,z+4.1),.065)
            r((x+w*.78,y,z-1.1),(x+w*.77,y,z+4.1),.16)
        else:
            b(x+w*.5,y,z,w,l,.38,'d9dcdd','Roof')
            b(x,y,z-.17,.39,l,.78,self.color)
            b(x,y,z+.19,.43,l,.09,WHITE)
        r((x+w-.28,y-l*.46,-3.5),(x+w-.28,y-l*.46,z+.09),.21,ROCK)
        r((x+w-.28,y-l*.46,z-3.5),(x+w*.12,y-l*.46,z-.076),.14,METAL)
        r((x+w-.28,y-l*.46,z-3.5),(x+w*.30,y-l*.46,z-.11),.07,WHITE)

def grandstand(c,center,side,length,style,main=False):
    # Overlapping modular bays follow the local tangent on curved terraces.
    texas=c.id=='cota' and center==5032
    n=max(1,round(length/(20 if main else 17)))
    L=length/n
    bays={}
    def end_panel(q,dx,w,h,total,y):
        q.panel([(dx,y,h),(dx+w,y,total),(dx+w,y,h-.46),(dx,y,h-.46)],'8f9396')
        q.rod((dx,y,h+.99),(dx+w,y,total+.99),.06,WHITE)
    for i in range(n):
        st=center+(i+.5)*L-length*.5
        zone='MainStand' if main else 'Tribune'+str(round(center))
        q=Station(c,st if main else center,side,zone)
        if main:
            sideWidth=max(abs(c.away[side]['end'][c.pt(st+k*L*.48)]) for k in [-1,0,1])
        else:
            # Separate city bleachers are set on straight foundations. Bending
            # individual rows through a hairpin would turn the backs to drivers.
            q.base+=q.y*(st-center)
            sideWidth=max(abs(c.away[side]['end'][c.pt(center+k*9)]) for k in [-1,0,1])
            if c.id=='cota' and center<700:sideWidth+=12
        x=sideWidth+(4.7 if main else 6.5)
        if main and c.id=='sepang':x=max(x,19.5)
        if c.id=='yas-marina' and not main:x+=4.
        w=17.8 if main else 13.5
        if texas:
            from texas import STAND,OUT,ALONG
            q.x=OUT;q.y=ALONG
            q.base=STAND+q.y*(st-center)
            x=0;w=19.2
        if style=='low' or c.id in ['jarama','mont-tremblant','brands-hatch']:w=10.3
        if not q.clear(x+w*.5,0,w,L):
            w*=.63
            if not q.clear(x+w*.5,0,w,L):continue
        q.reserve(x+.5*w,0,max(w*.67,L*.71))
        b=q.box;p=q.panel
        # Staggered rows, concrete access paths and guard rails.
        col=q.color if i%4!=1 or c.id not in ['istanbul','hockenheim'] else q.accent
        h=2.6 if texas else 1.45
        if texas:
            for xx in [x+.54,x+w*.45,x+w-.66]:
                for yy in [-.455*L,0,.455*L]:
                    b(xx,yy,-.9,.19,.18,6.96,METAL,'Steel')
                    if yy:
                        q.rod((xx,yy,h-.1),(xx,0,-1),.071,METAL)
                        q.rod((xx,yy,-1),(xx,0,h-.1),.071,METAL)
            b(x,0,h-.68,.18,L,1.25,'ae202d')
            b(x-.1,0,h-.15,.07,L,.09,WHITE)
        else:
            b(x+w*.49,0,-3.6,w,L+.2,9.83,ROCK)
            b(x,0,.7,.16,L+.18,1.16,WHITE)
        decks=2 if style=='double' else 1
        for tier in range(decks):
            dx=x+tier*3.5
            p([(dx,-L/2,h),(dx+.05,-L/2,h-.18),(dx+.05,L/2,h-.18),(dx,L/2,h)],WHITE)
            slope=.51 if tier else (.443 if texas else .45)
            total=h+w*slope
            p([(dx,-L/2,h),(dx,L/2,h),(dx+w,L/2,total),(dx+w,-L/2,total)],col,'Seats',[(0,0),(.60,0),(.60,1.24),(0,1.24)])
            # Rear rows rise behind each other, preserving real parallax.
            # The narrow central aisle is left clear. All rows in the same
            # stand share one material and are drawn as a single mesh.
            rows=max(6,int(w/.92))
            for row in range(rows):
                offset=(row+.43)*w/rows
                xx=dx+offset;z1=h+offset*slope+.097
                j=(row+i*3+tier)%4
                tint=.91 if style=='open' else .89-.25*row/rows
                for k in (-1,1):
                    a=k*.685;y=k*(L/2-.19)
                    u=((i*13+row*7+k*3)%44)/44
                    high=u+abs(y-a)/24
                    l=j*.25+.008;top=(j+1)*.25-.014
                    p([(xx,a,z1),(xx,y,z1),(xx+.12,y,z1+1.35),(xx+.12,a,z1+1.35)],
                         rgb('fffdf9')*tint,'Crowd',[(u,l),(high,l),(high,top),(u,top)])
            # Structural stair and seven risers break up the grandstand silhouette.
            for j in range(8):
                x1=dx+w*j/8;z1=h+w*j*slope/8
                p([(x1,-L/2,z1-.05),(x1,L/2,z1-.05),(x1,L/2,z1+.29),(x1,-L/2,z1+.29)],rgb(col)*.68)
            p([(dx,-.61*1.1,h+.3),(dx,.61,h+.3),(dx+w,.61,total+.3),(dx+w,-.671,total+.3)],'c0c4c5')
            b(dx+w,0,(total+h-3)/2,.22,L,total-h+3,ROCK)
            b(dx+w*.51,0,h-.14,w,L,.21,'a8aeb2')
            b(dx-.35,0,h+1.04,.10,L,.078,METAL,'Steel')
            if texas:
                b(dx+w+.04,0,total+1.28,.082,L,.065,METAL,'Steel')
                for j in [-.49,-.25,0,.25,.49]:
                    b(dx+w+.04,L*j,total+.624,.076,.08,1.34,METAL,'Steel')
                q.rod((dx-.1,-.685,h+1.2),(dx+w,-.685,total+1.2),.039,METAL)
                q.rod((dx-.1,.685,h+1.2),(dx+w,.685,total+1.2),.039,METAL)
            for j in [-.46,0,.46]:b(dx-.35,L*j,h+.42,.11,.11,1.29,METAL,'Steel')
            if c.region:
                bays.setdefault(i,[]).append((q,dx,w,h,total))
            elif i in (0,n-1):
                for y in [-L/2,L/2]:
                    end_panel(q,dx,w,h,total,y)
            h=total+1.7
        if style!='open' and (style!='low' or abs(i-n*.5)<2.8):
            q.canopy(x-2.5,0,h+2.3+(1 if main else 0),w+4.7,L+.42,style)
        elif i%4==0 and not texas:
            b(x+w,0,h+1.7,.099,.099,4.77,METAL,'Steel')
            p([(x+w,0,h+4.04),(x+w,2.29,h+3.92),(x+w,2.29,h+2.57),(x+w,0,h+2.66)],q.accent)
    # The clearance check can remove either extremity or an interior bay.
    # Close the real outside faces of the remaining runs, including upper decks.
    for i,decks in bays.items():
        for direction in (-1,1):
            if i+direction not in bays:
                for deck in decks:end_panel(*deck,direction*L/2)

def pitbuildings(c):
    side,start,end=c.a.pit
    if c.id=='mont-tremblant':
        for st,s,n,style in c.a.stands:grandstand(c,st,s,n,style)
        return
    short=c.id in ['brands-hatch','mont-tremblant','jarama']
    n=max(3,int((end-start)/(8.85 if short else 11.35)))
    d=(end-start)/n
    levels=paddock.levels(c)
    fascia,trim,glass=paddock.tint(c)
    for i in range(n):
        st=start+(i+.5)*d
        q=Station(c,st,side,'Paddock')
        if hasattr(c.region,'pit_bay') and c.region.pit_bay(q,d,i,n):continue
        x=q.wall+.1
        w=10.5 if short else 15.8
        if not q.clear(x+w/2,0,w,d):continue
        q.reserve(x+.5*w,0,w*.78)
        b=q.box;p=q.panel
        b(x+w/2,0,-1.12,w,d+.16,9.75,'84868a')
        if i in [0,n-1]:
            # Side bays, mullions, exit door and vents on the visible end wall.
            v=-1 if i==0 else 1
            for j in range(5):
                b(x+w*(.13+j*.184),v*(d*.5+.098),1.57,w*.133,.14,2.59,'35414e')
                b(x+w*(.13+j*.184),v*(d*.5+.162),3.05,w*.161,.55,.23,WHITE)
                for k in range(4):
                    b(x+w*(.13+j*.184),v*(d*.5+.175),1.97+k*.193,w*.132,.056,.09,METAL)
            b(x+w*.48,v*(d*.5+.23),3.96,w*1.08,.29,.89,fascia)
        # Garage reveals, jambs, roller shutters, narrow service lighting.
        b(x+.39,0,2.02,1.1,d-.34,3.65,'303338')
        for s in [-1,1]:
            b(x-.36,d*s*.478,1.97,.91,.56,4.44,'cbcdd0')
            shutter='373d44' if (i+s)%3 else '868c95'
            if c.id in ('sepang','hockenheim'):shutter='dcdcd8' if (i+s)%4 else '23292a'
            b(x-.21,d*s*.233,1.72,.25,d*.40,3.11,shutter)
            for j in range(4):b(x-.356,d*s*.233,.65+j*.66,.038,d*.398,.057,'1c2630')
            b(x-.37,d*s*.233,3.41,.059,d*.38,.066,'f6f8e9','Lamp')
        b(x-.603,0,4.01,1.53,d+.1,.86,fascia)
        b(x-.672,0,4.47,1.51,d+.1,.102,WHITE)
        for k in range(levels):
            z=4.59+k*3.38;shift=k*.56
            b(x+w/2+shift,0,z+1.51,w,d+.19,3.12,'969da0')
            b(x+shift,0,z+1.64,.25,d-.09,2.74,glass,'Glass')
            if i in (0,n-1):
                b(x+shift+w*.47,v*(d*.5+.14),z+1.64,w*.93,.22,2.74,glass,'Glass')
                for j in range(8):
                    b(x+shift+w*j/8,v*(d*.5+.25),z+1.57,.128,.19,2.89,METAL)
                b(x+shift+w*.46,v*(d*.5+.21),z+.11,w*1.13,.45,.37,WHITE)
            b(x+shift-1,0,z,3.1,d+.25,.36,trim)
            if c.id not in ('sepang','hockenheim'):
                b(x+shift-2.43,0,z+.73,.081,d+.29,.82,glass,'Glass')
                b(x+shift-2.43,0,z+1.21,.098,d+.29,.071,METAL,'Steel')
            for j in range(5):
                b(x+shift-.15,(j/4-.5)*d,z+1.66,.118,.104,3.11,METAL,'Steel')
            b(x+shift-.11,0,z+3.113,.4,d,.33,'1f303c')
        h=4.49+3.39*levels
        paddock.front(q,x,w,d,i,n,h)
        if paddock.roof(q,x,w,d,i,n,h):continue
        if c.id=='silverstone':
            # The Wing's pitched facets rise unevenly over the service decks.
            ramp=lambda j:6.66*(1-abs(((j+1)%7)-3.5)/3.5)
            z0=h+ramp(i);z1=h+ramp(i+1)
            p([(x-5,-d*.51,z0),(x-5,d*.51,z1),(x+w,d*.51,h+1.18),(x+w,-d*.51,h+1.18)],'bccad1','Roof')
            p([(x-5,-d*.51,z0),(x-5,d*.51,z1),(x-4,d*.51,h-.46),(x-4,-d*.51,h-.46)],'51616b','Roof')
            b(x,0,h-.19,8,d+.3,.35,'acb3b9')
        elif c.id=='yas-marina':q.canopy(x-4,0,h+.4,w+3.8,d+.12,'sail')
        else:
            b(x+w*.43,0,h,w+6,d+.36,.57,WHITE,'Roof')
            b(x-3.1,0,h-.31,.44,d+.45,.63,trim)
            if i%5==0:b(x+3,0,h+1.21,4.18,4.05,2.48,'687079')
        if i%3==0 and not short:
            q.rod((x-1,0,h),(x-1,0,h+3.8),.05,METAL)
            p([(x-1,0,h+3.8),(x-1,1.95,h+3.55),(x-1,1.95,h+2.46),(x-1,0,h+2.65)],q.accent)
    a,b,style=c.a.seating
    grandstand(c,(a+b)/2,-side,b-a,style,True)
    for st,s,n,style in c.a.stands:grandstand(c,st,s,n,style)

titles={'cota':'A U S T I N','spa-francorchamps':'S P A   F R A N C O R C H A M P S',
  'red-bull-ring':'S P I E L B E R G','hockenheim':'H O C K E N H E I M','brands-hatch':'B R A N D S   H A T C H',
  'silverstone':'S I L V E R S T O N E','jarama':'J A R A M A','portimao':'P O R T I M A O',
  'sepang':'S E P A N G','istanbul':'I S T A N B U L','yas-marina':'Y A S   M A R I N A',
  'mont-tremblant':'M O N T   T R E M B L A N T'}

def banner(q,mid,width,depth,z,fascia):
    """Blend the local colour bands on the bridge surface itself. The
    road-facing colour changes use vertices rather than textures or decals.
    x increases towards the driver's left in the forward direction."""
    if isinstance(fascia,str):
        q.box(mid,0,z,width,depth,1.36,fascia,'Bridge')
        return
    bands=[rgb(tint) for tint in fascia]
    dx=np.linspace(mid+width*.5,mid-width*.5,len(bands))
    back,front=depth*.5,-depth*.5
    y0,y1=z-.68,z+.68
    faces=[];colors=[]
    for j,(left,right) in enumerate(zip(dx,dx[1:])):
        a,b=bands[j:j+2]
        for y,low,high in ((front,y0,y1),(back,y1,y0)):
            faces.append([q.pos(right,y,low),q.pos(left,y,low),
                          q.pos(left,y,high),q.pos(right,y,high)])
            colors.append([b,a,a,b])
        for h,near,far in ((y1,front,back),(y0,back,front)):
            faces.append([q.pos(right,near,h),q.pos(left,near,h),
                          q.pos(left,far,h),q.pos(right,far,h)])
            colors.append([b,a,a,b])
    for x,col,near,far in ((dx[0],bands[0],front,back),(dx[-1],bands[-1],back,front)):
        faces.append([q.pos(x,near,y0),q.pos(x,far,y0),q.pos(x,far,y1),q.pos(x,near,y1)])
        colors.append([col]*4)
    if np.dot(np.cross(q.x,q.y),up)<0:
        faces=[quad[::-1] for quad in faces]
        colors=[quad[::-1] for quad in colors]
    q.b.add('Bridge',faces,colors,zone=q.zone)


def gantry(c,station,index=0):
    q=Station(c,station,1,'Gantry'+str(index))
    a,b=abs(c.away[1]['end'][q.i]),abs(c.away[-1]['end'][q.i])
    if index==0:
        a=c.edges[1][q.i]+(1.74 if c.a.pit[0]==1 else min(5,a-c.edges[1][q.i]+1.2))
        b=c.edges[-1][q.i]+(1.74 if c.a.pit[0]==-1 else min(5,b-c.edges[-1][q.i]+1.2))
    else:
        a=max(q.edge+2.3,min(a+1.6,35.));b=max(q.edge+2.3,min(b+1.6,35.))
    length=a+b;mid=(a-b)*.5
    deck=6.73 if not index else 6.25
    walk=(c.id=='brands-hatch' and index==1) or c.id=='mont-tremblant' or (c.id in ('sepang','silverstone','spa-francorchamps','yas-marina') and index==3)
    thickness=3.33 if walk else 1.22
    for x in [a,-b]:
        q.box(x,0,deck/2-.95,.36,thickness-.19,deck+2.8,METAL,'Bridge')
        q.box(x,0,1,.7,thickness,2.5,ROCK)
        q.rod((x,0,deck-2.),(x*.71,0,deck),.13,METAL,'Bridge')
    paint=getattr(c.region,'BRIDGE_PAINT',{})
    fascia,letter=paint.get((c.id,station),(INK,WHITE))
    banner(q,mid,length+.85,thickness,deck+.57,fascia)
    if walk:
        q.box(mid,0,deck+1.74,length+.79,thickness-.12,1.46,'455763','Glass')
        q.box(mid,0,deck+2.54,length+.93,thickness+.32,.26,'b8c4ca','Roof')
        for j in np.arange(-b,a,2.8):q.box(j,-thickness/2,deck+1.7,.1,.1,1.48,WHITE,'Bridge')
    text=titles.get(c.id,'I N D I A N A P O L I S') if not index else 'S M A R T R A C E'
    if not index and c.region:text=c.region.title(c)
    size=min(1.17,length*.052)
    for sign in [-1,1]:
        # Text faces oncoming drivers independently in the two directions.
        q.sign(text,(mid,(thickness/2+.038)*sign,deck+.58),size,sign==-1,letter)
        for edge,facing in [(a,-1),(-b,1)]:
            for j in range(3):
                x=edge+facing*(j*.74+.13)
                q.box(x,sign*(thickness/2+.021),deck+.59,.52,.05,1.31,[q.color,WHITE,q.accent][j])
    if index==0:
        q.box(0,0,deck-.67,3.54,.55,1.42,DARK)
        for j in range(5):
            x=(j-2)*.64
            for k in [0,1]:
                z=deck-.462-k*.55
                q.rod((x,-.253,z),(x,-.36,z),.233,'10181e',n=12)
                q.rod((x,-.362,z),(x,-.38,z),.18,'8e201f',n=12)
        q.box(0,0,deck+1.52,2.63,.45,.42,q.color)
    if walk:
        for sign,x in [(1,a),(-1,-b)]:
            q.reserve(x,0,4)
            q.box(x+sign*1.26,0,deck/2,2.7,thickness,deck+1,'949da4')
    return q

def structures(c):
    pitbuildings(c)
    gantry(c,c.grid+38)
    for i,s in enumerate(c.a.bridges):
        if c.id=='jarama' and s>c.L-78:continue
        gantry(c,s,i+1)
