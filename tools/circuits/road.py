"""Loft cross sections in physical track coordinates. Unrelated straights and
the two legs of a hairpin must never be joined by a folded apron or a rail.
"""
import json
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d
from mesh import Builder,ROOT,rgb,many,gridxy,up
import layouts as art

def smooth(x):
    t=np.clip(x,0,1);return t*t*(3-2*t)
def between(x,a,b,r):
    return smooth((x-a+r)/r)*smooth((b+r-x)/r)
def roll(p):return np.roll(p,-1,axis=0)
def quads(a,b):return np.stack([a,b,roll(b),roll(a)],axis=1)
def blurred(x,s):return gaussian_filter1d(x,s,mode='wrap')

class Circuit:
    def __init__(self,name):
        d=json.loads((ROOT/'qa'/'guides'/(name+'.json')).read_text())
        self.name=name;self.id=name.split('-gp')[0]
        self.L=d['length'];self.a=art.data(name,self.L)
        self.builder=Builder(name)
        self.turns=d['turns'];self.rng=np.random.default_rng(sum(ord(c)*(i+1) for i,c in enumerate(name)))
        self.all=np.array(d['stations']);self.raw=self.all[::2];self.n=len(self.raw)
        self.s=np.arange(self.n)*(self.L/len(self.all)*2)
        self.start=(self.s+self.L/2)%self.L-self.L/2
        self.path=self.raw[:,:3]
        self.normal=np.column_stack((self.raw[:,3:5],-self.raw[:,5]))
        self.tangent=np.column_stack((self.raw[:,4],-self.raw[:,3],np.zeros(self.n)))
        self.xy=self.raw[:,:2]
        self.tree=cKDTree(self.xy)
        self.away={};self.obstacles=[]
        self.triangles=[]
        self.count=0
        self.meta=self.builder.master
        self.meta['lengthM']=self.L;self.meta['tree']=self.a.tree
        self.meta['landscape']=self.a.turf;self.meta['pitSide']=self.a.pit[0]
        self.edges={1:self.raw[:,6].copy(),-1:self.raw[:,7].copy()}
        self.extend_edges()
    def extend_edges(self):
        # Visible widening is outside the solver boundary. Do not move a timing
        # line, a telemetry sample or any of the user's racing-line constraints.
        if self.id=='yas-marina' and '2009' not in self.name:
            self.edges[-1]+=7*between(self.s,1302,1341,83)
        if self.id=='sepang':
            self.edges[1]+=3*between(self.s,630,669,110)
            self.edges[-1]+=2.3*between(self.s,5108,5161,140)
        if self.id=='cota':
            self.edges[-1]+=.665*between(self.s,582,665,100)
        if self.id=='istanbul':
            self.edges[-1]+=2.75*between(self.s,449,497,90)
        if self.name.startswith('indy-'):
            for side in [-1,1]:
                self.edges[side]=np.maximum(self.edges[side],7.62*between(self.start,-221,245,180))
                if self.name in ('indy-f1-2000','indy-gp-historic'):
                    # IMS publishes 60 ft in the four oval turns. Only two
                    # of the road layouts in the archive actually use one.
                    a=3345 if self.name=='indy-f1-2000' else 3380
                    self.edges[side]=np.maximum(self.edges[side],9.144*between(self.s,a,a+405,95))
    def pt(self,station):
        return int(round((station%self.L)/self.L*len(self.all)/2))%self.n
    def v(self,x):return np.broadcast_to(np.asarray(x),(self.n,))
    def coord(self,x,h=0):
        return self.path+self.normal*self.v(x)[:,None]+up*self.v(h)[:,None]
    def stripe(self,a,b,z1,z2,mat,c,repeat=0,mask=None,step=1):
        v=self.coord(a,z1)[::step];w=self.coord(b,z2)[::step]
        spans=quads(v,w)
        use=np.ones(len(spans),dtype=bool) if mask is None else mask[::step].copy()
        tint=c if isinstance(c,str) or np.ndim(c)==1 else c[::step][use]
        uv=spans[use,:,:2]/repeat if repeat else None
        if mat=='Drive':
            # The second UV set is a pair of unwrapped metre coordinates.
            # Both edges close at a whole number of rubber-map repeats.
            rubber=blurred(self.raw[:,8],5)
            s=self.s/self.L*round(self.L/83)
            ua=gridxy((self.v(a)-rubber)/12+.5,s)
            ub=gridxy((self.v(b)-rubber)/12+.5,s)
            detail=quads(ua,ub);detail[-1,2:,1]=round(self.L/83)
        elif mat=='Paint':
            # All unprofiled runoff has a zero lateral coordinate. The
            # shaped concrete panels below share this material and draw.
            detail=(0.,repeat/10)
        elif mat in ('Wire','Concrete','Guard','Cushion','TyreWall'):
            repeats=round(self.L/{'Wire':4.05,'Concrete':3.8}.get(mat,4.08))
            s=self.s[::step]/self.L*repeats
            detail=None
            uv=quads(gridxy(s,0),gridxy(s,1));uv[-1,2:,0]=repeats
            uv=uv[use]
        else:detail=None
        self.builder.add(mat,spans[use],tint,uv,detail)
    def panels(self,mask,inside,mid,outside,height,rib,innerPaint,outerPaint):
        """Saw cuts on the concrete shoulder, in track metres.

        Retain each original loft section and interpolate along the shared
        boundaries. Insert only the ramp and eased drop of each raised or
        recessed wedge. The painted apron joins at a constant +2 mm.
        """
        count=round(self.L/.80)
        axis=np.append(self.s,self.L)*count/self.L
        idx=np.where(mask)[0]
        if not len(idx):return
        intervals=[]
        for i in idx:
            lo,hi=axis[i:i+2]
            cuts=[lo]
            if abs(rib[i])+abs(rib[(i+1)%self.n])>.0001:
                for j in range(int(lo),int(hi)+1):
                    for phase in (j,j+.915):
                        if lo+.008<phase<hi-.008:cuts.append(phase)
            cuts.append(hi)
            intervals.extend((i,a,b) for a,b in zip(cuts,cuts[1:]))
        src,p,q=np.array(intervals).T
        src=src.astype(int)
        forward=(src+1)%self.n
        a=self.coord(inside,0)
        m=self.coord(mid,height)
        b=self.coord(outside,.002)
        def cross(phase):
            t=(phase-axis[src])/(axis[src+1]-axis[src])
            def at(v):return v[src]+(v[forward]-v[src])*t[:,None]
            ramp=np.minimum(phase%1/.915,(1-phase%1)/.085)
            dz=(rib[src]+(rib[forward]-rib[src])*t)*(1-ramp)
            # A negative exit profile falls away from the track and recovers
            # before the apron. At the road edge all wedges stay flush.
            # The two boundary rails share the existing road/apron vertices.
            # Fanning the crease out to these exact endpoints removes both
            # T-junctions and duplicate samples along the outer rails.
            anchor=np.where(t<.5,src,forward)
            end=np.where(t<.5,axis[src],axis[src+1])
            return a[anchor],at(m)-up*dz[:,None],b[anchor],end
        x0,x1,x2,e0=cross(p);y0,y1,y2,e1=cross(q)
        # Keep the local phase continuous across the entire span, including
        # the two shared rails. Use a much shorter UV block than the lap.
        base=np.floor(axis[src]/32)*32
        v0,v1,r0,r1=[(v-base)/36 for v in (p,q,e0,e1)]
        assert max(v1.max(),r1.max())<=1
        for verts,u0,u1,phase,colour in [((x0,x1,y1,y0),.125,.665,(r0,v0,v1,r1),innerPaint),
                                         ((x1,x2,y2,y1),.665,.875,(v0,r0,r1,v1),outerPaint)]:
            spans=np.stack(verts,1)
            second=np.stack([gridxy(u,t) for u,t in zip([u0,u1,u1,u0],phase)],1)
            self.builder.add('Paint',spans,colour[src],spans[:,:,:2]/3.1,second)
    def boundary(self,sign,edge):
        # Evaluate the white boundary at the original one-metre model
        # stations in bends. The flatter straights retain the coarser spacing.
        # The asphalt vertices and the solver's width samples stay unchanged.
        left=sign*(edge-.255)
        right=sign*(edge-.105)
        spans=quads(self.coord(left,.009),self.coord(right,.009))
        change=np.linalg.norm(roll(self.normal)-self.normal,axis=1)
        ids=np.where((change>.015)&(np.arange(self.n)*2+1<len(self.all)))[0]
        raw=self.all[2*ids+1]
        normal=np.column_stack((raw[:,3:5],-raw[:,5]))
        def point(x):
            avg=.5*(x[ids]+roll(x)[ids])
            p=raw[:,:3]+normal*avg[:,None]
            p[:,2]=.5*(self.coord(x)[ids,2]+roll(self.coord(x))[ids,2])+.009
            return p
        a,b=point(left),point(right)
        second=spans[ids].copy()
        second[:,0]=a;second[:,1]=b
        spans[ids,2]=b;spans[ids,3]=a
        both=np.concatenate([spans,second])
        self.builder.add('Paint',both,'fffef7',both[:,:,:2]/3.7,(0.,.37))
    def limit(self,side):
        # Intersect outward rays with the Voronoi bisectors of nearby track
        # samples. Smooth measurements locally whilst respecting the upper bound.
        n=self.n;limits=np.empty(n)
        for i in range(0,n,192):
            p=self.xy[i:i+192];q=self.normal[i:i+192,:2]*side
            dif=self.xy[None,:,:]-p[:,None,:]
            d2=np.einsum('ijk,ijk->ij',dif,dif)
            project=np.einsum('ijk,ik->ij',dif,q)
            lim=d2/(2*np.maximum(project,.000001))
            lim[(project<.002)|(d2<45)]=999.
            limits[i:i+len(p)]=lim.min(1)
        hard=np.minimum(112,limits*.93)
        # A low smooth envelope avoids zigzags when the limiting bend changes.
        for _ in range(3):hard=np.minimum(hard,blurred(hard,3.3))
        return np.maximum(self.edges[side]+.62,hard)
    def side(self,sign):
        name=self.id;cfg=self.a;L=self.L;s=self.s;n=self.n
        oval=self.name in ['indy-f1-2000','indy-gp-historic']
        kn,ka,kb=cfg.kerb
        apron=np.zeros(n);tarmac=apron.copy();stones=apron.copy()
        kerb=apron.copy();crest=apron.copy();rib=apron.copy()
        grass=self.v(cfg.verge).copy().astype(float)
        corner=np.zeros(n,dtype=np.int32);weight=apron.copy()
        rim=many(cfg.lip,n).copy()
        for tag,hand,start,apex,end in self.turns:
            if tag.startswith('B'):continue
            turn=int(tag[1:].rstrip('a'))
            if turn==13 and oval:continue
            inner=sign==hand
            run=max(8,apex-start);leave=max(8,end-apex)
            # Each apex gets a separate inside and track-out profile.
            if inner:
                f=between(s,apex-run*.67,apex+leave*.68,5)
                if name=='istanbul' and turn==8:
                    f=np.maximum.reduce([between(s,x-28,x+28,7) for x in (2518,2638,2780,2905)])
                depth=(.4,0,0,cfg.verge)
                if name=='cota' and turn not in (6,13,14,15):depth=(3.8 if turn in (1,11,20) else 1.8,0,0,7)
                if name=='yas-marina':depth=(2.2,1.4,0,3)
                if name=='spa-francorchamps' and turn in (18,19):depth=(2,4,0,3)
                g=between(s,apex-run*.65,apex+leave*.7,25)
            else:
                f=between(s,apex+leave*.25,apex+leave+40,9)
                if turn in cfg.exit_skip:f*=0
                g=between(s,apex-min(45,run*.45),apex+leave*.76,max(44,run*.95,leave*.96))
                depth=cfg.traps.get(turn,(1,5,0,cfg.verge))
            m=g>weight
            a,b,c,d=depth
            apron[m]=a*g[m];tarmac[m]=b*g[m];stones[m]=c*g[m];grass[m]=cfg.verge+(d-cfg.verge)*g[m]
            corner[m]=turn if not inner else -turn;weight[m]=g[m]
            width=kn if inner else kn*1.17
            if not inner and ((name=='red-bull-ring' and turn in [9,10]) or (name=='istanbul' and turn in [1,5,14]) or (name=='hockenheim' and turn==17)):width=2.
            if name=='red-bull-ring' and not inner and turn in [1,3,4,6]:width=1.36
            take=width*f>kerb
            kerb[take]=width*f[take]
            # Profile families use the FIA drawing standard. Select them
            # from the modelled inside/exit and low-kerb annotations.
            if turn in cfg.low or width>1.7:
                relief,step=.025,0.
            elif inner:
                relief,step=.050,.025
            else:
                relief,step=-.025,-.024
            crest[take]=f[take]*relief
            rib[take]=f[take]*step
        if name=='cota':
            if sign==-1:
                tarmac=np.maximum(tarmac,23*between(s,1195,1565,81))
                apron=np.maximum(apron,2.9*between(self.start,-175,177,45))
                wing=between(s,4880,4990,50)
                tarmac*=1-.93*wing
                stones*=1-wing
                grass+=(9.4-grass)*wing
                apron+=(1.45-apron)*wing
                rim[wing>.4]=rgb('168559')
            if sign==1:
                apron=np.maximum(apron,2.1*between(s,1150,1643,41))
                # The broad striped infield on the approach to 19 tapers
                # to a narrow green strip as the radius tightens.
                wing=between(s,4488,4998,55)
                width=np.interp(s,[4380,4500,4720,4850,4900,4940,4960,4998,5024],
                    [0,20,31,34,36,34,29,8,0],left=0,right=0)
                tarmac+=wing*(width-tarmac)
                apron+=wing*(1.52-apron)
                grass+=wing*(6.4-grass)
                stones*=1-wing
                rim[wing>.38]=rgb('218d69')
                strip=between(s,4800,4999,46)
                take=kerb<1.12*strip
                kerb[take]=1.12*strip[take]
                crest[take]=-.024*strip[take]
                rib[take]=-.021*strip[take]
        if name=='yas-marina':
            apron=np.maximum(apron,1.12);tarmac=np.maximum(tarmac,2.45)
        if name=='spa-francorchamps':
            if sign==1:
                tarmac=np.maximum(tarmac,38*between(s,968,1081,80))
            else:tarmac=np.maximum(tarmac,6*between(s,610,1007,55))
        if name=='red-bull-ring':
            rim[corner<0]=rgb('243d71')
        if name=='silverstone':
            tarmac[(corner==16)]=np.minimum(tarmac[corner==16],1.1)
            if sign==-1:
                tarmac=np.maximum(tarmac,7*between(s,2410,2780,70))
        if name=='jarama':rim[np.isin(abs(corner),[4,8,10,12])]=rgb('38a468')
        if name=='hockenheim' and sign==1:rim[(s>4050)&(s<4210)]=rgb('cc3632')
        pitSide,p0,p1=cfg.pit;st0,st1,_=cfg.seating;pit=sign==pitSide
        if oval:
            a=3345 if self.name=='indy-f1-2000' else 3380
            banking=between(s,a,a+405,120)
            apron=np.maximum(apron,(.79 if sign==1 else 3.5)*banking)
            rim[banking>.2]=rgb('54565a')
            if sign==1:
                grass*=1-.997*between(s,a,L,88)
            else:
                grass*=1-.58*banking
        # Pit exit and entry are open where the low pit wall terminates.
        pitZone=between(self.start,p0-29,p1+21,83 if name not in ('brands-hatch','mont-tremblant') else 47) if pit else np.zeros(n)
        main=between(self.start,st0,st1,62)
        if pit:
            pitSize=17 if name not in ('brands-hatch','mont-tremblant','jarama') else 11
            kerb*=1-pitZone;crest*=1-pitZone;apron*=1-pitZone;stones*=1-pitZone
            tarmac=tarmac*(1-pitZone)+pitSize*pitZone;grass=grass*(1-pitZone)+.28*pitZone
        else:
            grass=grass*(1-main)+main*(1.15 if self.name.startswith('indy') else 4.2)
            if name=='yas-marina':grass*=.13
        for v in [apron,tarmac,stones,grass]:v[:]=blurred(v,2.)
        if name=='red-bull-ring' and sign==1:
            active=np.isin(corner,[9,10])&(weight>.9)
            stones[active]=2.5
        if name=='yas-marina':grass*=.21
        edge=self.edges[sign];cap=self.limit(sign)
        if name=='cota' and sign==-1:
            from texas import STAND,OUT
            distance=((STAND[:2]-self.xy)@OUT[:2]-5)/np.maximum(.02,-self.normal@OUT)
            near=(s>4880)&(s<5092)
            cap[near]=np.minimum(cap[near],np.maximum(edge[near]+3,distance[near]))
        required=kerb+apron+tarmac+stones+grass
        # Keep a gentle barrier envelope across rapidly appearing inner kerbs.
        reach=np.maximum(blurred(required,4),required*.91)
        width=np.minimum(cap-edge,reach)
        width=np.minimum(cap-edge,blurred(width,1.6))
        k=np.minimum(kerb,np.maximum(.1,width-.28))
        factor=(width-k)/np.maximum(.001,required-kerb)
        a=np.minimum(apron,np.maximum(0,width-k-.08))
        factor=(width-k-a)/np.maximum(.001,required-kerb-apron)
        t=tarmac*factor;g=stones*factor
        o=sign*edge;end=sign*(width+edge);clamped=kerb>.01
        self.away[sign]=dict(width=width,limit=cap,end=end,pit=pitZone)
        # Red Bull's twin strip and Istanbul's doubled exit treatment
        # have a separate low outer profile.
        paint=many(ka,n).copy()
        off=(np.floor(s/2.05)%2)==1
        paint[off]=rgb(kb)
        if name=='mont-tremblant':
            ix=np.isin(abs(corner),[6,9]);paint[ix&off]=rgb('e0bb4e');paint[ix&~off]=rgb('343434')
        tooth=(k>1.7)
        h=.002+np.minimum(1,k)*crest
        col=paint*np.where(off[:,None],.99,.93)
        middle=o+sign*k*np.where(tooth,.55,.79);last=o+sign*k
        mask=clamped|roll(clamped)
        outside=col.copy()
        if name=='red-bull-ring':outside[tooth]=rgb('223968')
        # Keep the final cross sections available to the offline measurement
        # report. Nominal layout widths omit pit blending and local clipping.
        self.away[sign]['bands']=dict(kerb=k,apron=a,paving=t,gravel=g,
            margin=width-k-a-t-g,crest=h,paint=paint,rim=rim,
            profile=np.where(rib>0,'raised',np.where(rib<0,'recessed','low')))
        self.panels(mask,o,middle,last,h,np.minimum(1,k)*rib,col,outside)
        if name=='red-bull-ring' and tooth.any():
            m1=self.coord(middle,h+.004);m2=self.coord(last,.007)
            # Individually painted triangular outer teeth.
            tick=np.stack([m1*.83+m2*.17,m2*.87+m1*.13,roll(m1)*.9+roll(m2)*.1,m1*.83+m2*.17],1)
            self.builder.add('Enamel',tick[tooth&roll(tooth)],'f9fbfc')
        apronEnd=last+sign*a
        if name=='cota':
            infield=(s>4750)&(s<5024)
            self.stripe(last,apronEnd,.002,0,'Paint',rim,4.7,~infield)
            inner=last+sign*np.minimum(.14,.11*a)
            outer=apronEnd-sign*np.minimum(.18,.14*a)
            self.stripe(last,inner,.002,.0018,'Paint','f3f2e9',4.7,infield)
            self.stripe(inner,outer,.0018,.0002,'Paint',rim,4.7,infield)
            self.stripe(outer,apronEnd,.0002,0,'Paint','eae8e1',4.7,infield)
        else:self.stripe(last,apronEnd,.002,0,'Paint',rim,4.7)
        paved=apronEnd+sign*t;gravel=paved+sign*g
        self.runoff(sign,apronEnd,paved,corner,pitZone)
        self.stripe(paved,gravel,0,-.028,'Stones','f9edda',4.6)
        self.turf(sign,gravel,end,corner)
        self.barrier(sign,end,pitZone,corner)
        if pit:self.pitwall(sign,edge,pitZone)
    def runoff(self,side,a,b,corner,pit):
        name=self.id;s=self.s
        # The painted fans are part of the paving, not coplanar decals.
        style=np.zeros(self.n,dtype=np.uint8)
        if name=='cota' and side==-1:
            style[(s>1108)&(s<1665)]=1
            style[(s>2450)&(s<2690)]=2
            style[(s>3660)&(s<3975)]=3
        if name=='cota' and side==1:
            from texas import stars
            style[(s>4450)&(s<5022)]=9
            stars(self,a,b,style==9)
        if name=='yas-marina':
            style[pit<.2]=4
            # Fixed-width white margin. Two offset blue sweeps appear only
            # in broad escape areas, fading into solid turquoise at the ends.
            active=style==4
            wide=smooth((np.abs(b-a)-7.)/12.)
            line=a+side*np.minimum(.149,np.abs(b-a)*.13)
            self.stripe(a,line,0,0,'Paint','f5f5eb',4.4,active)
            wave=.1*np.sin(s*.035)+.08*np.cos(s*.073)
            k1=wide*(.32+wave)
            k2=wide*(.66+wave*.65)
            last=line
            for pos,tint in [(k1,'16bbcc'),(k1+.083*wide,'136483'),(k2,'0facbd'),
                             (k2+.16*wide,'106585'),(1.,'17bace')]:
                edge=line+(b-line)*pos
                self.stripe(last,edge,0,0,'Paint',tint,4.2,active)
                last=edge
        if name=='spa-francorchamps' and side==1:style[(s>910)&(s<1147)]=5
        if name=='hockenheim':
            style[np.isin(corner,[1,8,9,12])]=6
            if side==1:style[(s>4020)&(s<4210)]=7
        if name=='portimao':style[np.isin(corner,[1,8,10])]=8
        col=many('b4b9bc',self.n).copy()
        col[pit>.3]=rgb('f1f2f3')
        self.stripe(a,b,0,0,'Runoff',col,4,style==0)
        palettes={
          1:['cc222e','f3efec','1a3672','fcfcf5','c92930','f3f0ee','1a3672','f4f2ed','bd2431'],
          2:['1fa4a2','398d90','43b1b5'],
          3:['d02c31','f3efe8','153873','153873','153873','153873','eeeade','bf2730'],
          5:['b2252c','edbf32','c73126','efbe34','c33529','585b5d','595b5c'],
          6:['2584c0','348acc','34917e','45b5a5','579d90'],
          7:['292e32','37383c','2b3036'],
          8:['1477c1','ebecec','3285b3','ebedee','697d8b','858889']}
        for key,colors in palettes.items():
            active=style==key
            if not active.any():continue
            for i,tint in enumerate(colors):
                def limit(j):
                    x=j/len(colors)
                    if j in [0,len(colors)]:return a+(b-a)*x
                    if key in [1,3,5,8]:x+=.09*np.sin(s*.041+x*1.5)*np.sin(x*np.pi)
                    return a+(b-a)*x
                self.stripe(limit(i),limit(i+1),0,0,'Paint',tint,5.,active)
        if name=='cota' and side==-1:
            i=self.pt(3787);w=abs(b[i]-a[i]);center=self.coord((a+b)*.5,.018)[i]
            for j in range(10):
                p,q=[center+(np.cos(k*np.pi/5)*self.normal[i]+np.sin(k*np.pi/5)*self.tangent[i])*w*(.117 if k%2 else .265) for k in [j,j+1]]
                self.builder.quad('Austin','Enamel','f7f5e9',center,p,q,center)

    def turf(self,side,a,b,corner):
        name=self.id;n=self.n
        shade={'cool':'8df69a','meadow':'a9ff8b','parched':'f1d5a8','desert':'f5eddd'}[self.a.turf]
        c=many(shade,n).copy();s=self.s
        if name=='cota' and side==-1:c[(s>4790)&(s<5040)]=rgb('d4ec9d')
        if name=='red-bull-ring' and side==1:
            paint=np.isin(corner,[9,10])
            for i,col in enumerate(['e8e6e4','d82329','e8e6e4','d82e2c','e8e6e4','dc2627']):
                self.stripe(a+(b-a)*i/6,a+(b-a)*(i+1)/6,-.028-i*.004,-.032-i*.004,'Paint',col,3.7,paint)
        else:paint=np.zeros(n,dtype=bool)
        c*=np.where((np.floor(s/8)%2)[:,None],1,.94)
        self.stripe(a,b,-.028,-.052,'Pasture',c,6.,~paint)
        # Close the raised road with a bank, keeping the toe out of nearby
        # sections. Give even a nearly vertical face a real metre-scale UV.
        reach=np.maximum(.28,np.minimum(6.5,self.away[side]['limit']-np.abs(b)-.3))
        toe=b+side*reach
        depth=6+.53*reach
        v=self.coord(b,-.052)
        w=self.coord(toe,-depth)
        along=self.s/self.L*round(self.L/6.4)
        uv=quads(gridxy(along,0),gridxy(along,np.hypot(reach,depth)/6.4))
        uv[-1,2:,0]=round(self.L/6.4)
        self.builder.add('Bank',quads(v,w),c,uv)

    def barrier(self,side,x,pit,corner):
        a=self.a;s=self.s;n=self.n;shape=a.rails
        straight=between(self.start,a.seating[0]-44,a.seating[1]+40,21)>.1
        hard=(pit>.005)|straight
        if shape=='marina':hard|=True
        if shape=='oval':
            # Field photographs show short rail sections and capped tyre
            # stacks in the park. Retain tall debris fencing along the oval.
            outer={'indy-f1-2000':(426,3160),'indy-gp-historic':(549,3160),
                   'indy-sport-historic':(420,3760),'indy-scca-runoffs':(549,3850)}
            first,last=outer[self.name]
            hard|=(s<first)|(s>last)
        if self.id=='spa-francorchamps':hard|=((s>494)&(s<1021)&(side==1))|((s>4305)&(s<4420)&(side==1))
        if self.id=='silverstone' and side==-1:hard|=(s>2350)&(s<2780)
        plaza=(s>4810)&(s<5138)&(self.id=='cota')&(side==-1)
        hard|=plaza
        openpit=(side==a.pit[0])&(self.start>a.pit[1]-5)&(self.start<a.pit[2]+5)
        rail=(~hard)&~openpit
        wall=hard&~openpit
        height=np.where(hard,1.08,.89)
        scuff=many('f5f3ec',n).copy()
        scuff[plaza]=rgb('394477')
        scuff[plaza&(s>4940)&(s<4950)]=rgb('d76132')
        scuff*=np.where((np.floor(s/4)%2)[:,None],.93,1)
        self.stripe(x,x,-.37,height,'Concrete',scuff,mask=wall,step=2)
        self.stripe(x,x+side*.3,height,height,'Enamel','d6d5cd',mask=wall,step=2)
        if plaza.any():
            # Repeating enamel badges follow the same wall quads.
            for i in np.flatnonzero(plaza[::4])[1:-1]*4:
                p=self.path[i]+self.normal[i]*(x[i]-side*.03)
                p1=self.path[i+2]+self.normal[i+2]*(x[i+2]-side*.03)
                t=p1-p
                for j in range(3):
                    k=.052*j
                    self.builder.quad('Plaza','Letter','49a8d8' if j==0 else 'f4f3f1',
                        p+t*k+.22*up,p+t*(k+.041)+.22*up,p+t*(k+.106)+.84*up,p+t*(k+.065)+.84*up)
                for u,v in [(.25,.71),(.75,.91)]:
                    self.builder.quad('Plaza','Letter','d5dee5',p+t*u+.36*up,p+t*v+.36*up,p+t*v+.69*up,p+t*u+.69*up)
        self.stripe(x,x,-.12,.89,'Guard','e1e4e7',mask=rail,step=2)
        self.stripe(x,x-side*.064,.875,.892,'Steel','d5dadd',mask=rail,step=2)
        stacks=(corner>0)&rail
        if shape=='forest':stacks&=np.isin(corner,list(a.traps))
        cover=many(a.theme,n).copy()
        cover[np.floor(s/8)%2==0]=rgb(a.secondary)
        tyres=shape=='oval' or self.id in ('brands-hatch','jarama','mont-tremblant')
        if self.id=='portimao':cover[np.floor(s/8)%2==1]=rgb('218765')
        foot=x-side*np.minimum(.68,np.maximum(.03,abs(x)-self.edges[side]-.25))
        self.stripe(foot,foot,-.11,1.016,'TyreWall' if tyres else 'Cushion','fffdf9' if tyres else cover,mask=stacks,step=2)
        self.stripe(foot,x,1.016,1.02,'Enamel','e8e5dc' if tyres else '4e5255',mask=stacks,step=2)
        wire=(hard|(corner>0)|(shape not in ('forest','park')))&~openpit
        if shape=='oval':wire=wall
        if self.id in ['cota','sepang','portimao']:wire|=~openpit
        h=3.95 if shape in ('marina','oval') else 3.36
        self.stripe(x,x,.84,h,'Wire','77848a',mask=wire,step=3)
        self.stripe(x,x-side*.66,h,h+.55,'Wire','9ea3a7',mask=wire,step=3)
        self.stripe(x-side*.66,x-side*.66,h+.54,h+.591,'Steel','868e95',mask=wire,step=3)
        v=self.coord(x,.61);top=self.coord(x,h)
        dx=self.tangent*.041
        pts=np.stack([v-dx,v+dx,top+dx,top-dx],axis=1)
        self.builder.add('Steel',pts[::3][wire[::3]],'727c80')
        top2=self.coord(x-side*.66,h+.59)
        self.builder.add('Steel',np.stack([top-dx,top+dx,top2+dx,top2-dx],axis=1)[::3][wire[::3]],'737f82')

    def pitwall(self,side,edge,pit):
        cfg=self.a;_,p0,p1=cfg.pit
        m=(self.start>p0-18)&(self.start<p1+16)&(pit>.97)
        x=side*(edge+1.53)
        self.stripe(x,x,-.12,1.05,'Concrete','fffef8',mask=m)
        self.stripe(x,x+side*.35,1.05,1.05,'Enamel','f9f6e8',mask=m)
        self.stripe(x+side*.35,x+side*.35,.0,1.05,'Enamel','cbcbc6',mask=m)
        self.stripe(x-side*.034,x-side*.034,.79,1.02,'Enamel',cfg.theme,mask=m)
        self.stripe(x+side*.175,x+side*.175,1.04,2.61,'Wire','8c949b',mask=m,step=2)
        for j in np.where(m)[0][::2]:
            p=self.path[j]+self.normal[j]*(x[j]+side*.165)
            self.builder.quad('Pits','Steel','858e92',p+up,p+up*2.64,p+up*2.64+self.tangent[j]*.083,p+up+self.tangent[j]*.083)
        self.stripe(x-side*.47,x-side*.36,.008,.008,'Enamel','f6f5ec',mask=pit>.15)
        self.stripe(x+side*5.37,x+side*5.52,.015,.015,'Enamel','e7c82d',mask=m)

    def road(self):
        left=self.edges[1];right=self.edges[-1]
        offsets=[-right,-right*.51,np.zeros(self.n),left*.51,left]
        for j in range(4):self.stripe(offsets[j],offsets[j+1],0,0,'Drive','ffffff',5.81)
        for sign in [-1,1]:
            edge=self.edges[sign]
            self.boundary(sign,edge)
            self.side(sign)
        def line(start,length,x,w,col):
            # Interpolate BOTH ends against the same crowned road triangles.
            # A flat tangent decal can float above a sloped starting grid.
            def station(s,off):
                u=s%self.L
                i=int(np.searchsorted(self.s,u,side='right'))-1;j=(i+1)%self.n
                t=(u-self.s[i])/((self.s[j] if j else self.L)-self.s[i])
                return (self.path[i]+self.normal[i]*off)*(1-t)+(self.path[j]+self.normal[j]*off)*t+.012*up
            self.builder.quad('Grid','Enamel',col,station(start,x),station(start+length,x),station(start+length,x+w),station(start,x+w))
        for i in range(24):
            m=-9-i*8;side=1 if i%2 else -1
            offset=side*(self.edges[side][self.pt(m)]*.50)
            line(m,.115,offset-1.33,2.66,'e8e9e8')
            for x in [-1.33,1.22]:line(m-1.06,1.06,offset+x,.109,'efedeb')
            line(m-.32,.237,offset-.07,.14,'eacb38')
        if self.name.startswith('indy-'):
            for j in range(7):line(j*.1306,.1306,-right[0],left[0]+right[0],['904a33','9b6347','a36750'][j%3])
            line(-.12,.12,-right[0],left[0]+right[0],'eceae8')
        else:
            w=(right[0]+left[0])/36
            for row in range(2):
                for j in range(36):line(row*w,w,-right[0]+w*j,w,'f5f3eb' if (j+row)%2 else '2b3034')
