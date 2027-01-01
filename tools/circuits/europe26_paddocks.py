"""Pit sections traced to FIA plans, with venue-specific façade and roof profiles."""
from math import cos,sin,pi
from structures import WHITE,DARK,INK,METAL
from paddock import spectators


def roof(q,x,w,d,i,n,h):
    b=q.box
    k=q.c.id
    spectators(q,x-1.56,4.91,d,i,.81)
    if k=='barcelona':
        # Rounded aluminium nose under a flat roof. Red vertical service
        # cores and panel joints mark the different garage groups.
        spectators(q,x-1.09,8.37,d,i+2,.79)
        b(x-2.07,0,8.03,.32,d+.21,1.21,'d9d7cf')
        b(x+w*.44,0,h+.12,w+7.8,d+.21,.45,'afb3b4','Roof')
        q.rod((x-4.25,-d*.51,h+.05),(x-4.25,d*.51,h+.05),.52,'888e94','Steel',8)
        if i%5==0:
            b(x-2.63,0,h-.14,4.65,1.11,.83,WHITE)
            b(x+w+2.1,0,h*.5-1,4.2,4.42,h+2.2,'a4a4a1')
            b(x+w+2.1,0,h+.57,4.23,4.45,1.95,'e4b536')
        if i%2:
            b(x+3,0,h+.76,2.58,4.12,.87,'9ea5a8','Roof')
            b(x+3,0,h+1.24,1.9,3.23,.14,'60676c')
    elif k=='hungaroring':
        # The long white flying eave steps down to the glass hospitality
        # walk at the west block. Burgundy fins frame the expanded pit club.
        spectators(q,x-1.13,8.31,d,i+2,.74)
        a=-d*.51
        f=d*.51
        def peak(j):
            return h+2.1 if j<6 or j>n-7 else h+.32
        u,v=peak(i),peak(i+1)
        q.panel([(x-4.24,a,u),(x-4.24,f,v),(x+w+1,f,v),(x+w+1,a,u)],'d4d6d4','Roof')
        q.panel([(x-4.24,a,u),(x-4.24,f,v),(x-4.24,f,v-.45),(x-4.24,a,u-.45)],WHITE)
        q.panel([(x-2.57,a,h-.25),(x-2.57,f,h-.25),(x-2.57,f,v-.2),(x-2.57,a,u-.2)],
                '566777','Glass')
        b(x-2.53,0,8.12,.37,d+.25,.75,'cad0cd')
        if i%3==0:b(x-2.04,.44*d,h*.67,.64,.44,8.53,'862940')
        if 7<=i<n-7:
            b(x+7.8,0,h+.97,7.26,d-.8,1.68,'d7d7d5','Roof')
            b(x+10.9,0,h+1.42,.51,d-.6,1.57,'a23446')
            b(x+6.72,0,h+1.86,3.28,d-2,.22,'6a767c')
        elif i in (0,n-1):b(x+w*.36,0,h+.79,w+4,d,1.76,'bcc4c6')
    elif k=='monza':
        # Silver Paddock Club, alternating glazed stair towers and the
        # continuous projecting roof over the track-facing gallery.
        spectators(q,x-1.26,8.32,d,i+1,.82)
        b(x+w*.4,0,h,w+5.7,d+.31,.68,'c5c7c9','Roof')
        b(x-3.87,0,h-.09,.89,d+.37,.95,'717d84','Steel')
        b(x-3.95,0,h+.32,1.28,d+.46,.19,WHITE)
        b(x-2.58,0,8.02,.37,d+.36,.85,'7e8a91','Steel')
        b(x-2.41,0,4.28,.34,d+.36,.49,'d3d5d8')
        for s in (-1,1):
            q.rod((x-2.49,s*d*.445,7.96),(x-3.24,s*d*.48,h-.18),.097,METAL)
        if i%6==1:
            b(x+5,0,h+1.96,9.58,8.41,5.66,'516b7a','Glass')
            b(x+5,0,h+4.71,10.52,9.28,.56,'87989b','Roof')
            for j in range(5):b(x+.082,1.86*(j-2),h+2.29,.32,.39,4.97,'c4cacf')
        if i%4==3:
            q.rod((x-3,0,h),(x-3,0,h+3),.052,WHITE)
            for j,col in enumerate(('238454',WHITE,'c72d39')):
                v=j*.56
                q.panel([(x-3,v,h+2.95),(x-3,v+.56,h+2.88),(x-3,v+.56,h+1.76),(x-3,v,h+1.82)],col)
    elif k=='imola':
        # The glazed suites sit in front of a set-back red terrace.
        b(x+w*.45,0,h,w+5.46,d+.31,.5,'d6d6d1','Roof')
        b(x-3.19,0,h,1.06,d+.31,.64,'ae2533')
        b(x-2.76,0,4.41,.47,d+.38,.92,'a92f37')
        b(x-.69,0,h+1.79,8.85,d+.22,3.46,'4e6470','Glass')
        b(x-3.47,0,h+1.75,.26,d+.33,3.58,'ac2b36')
        b(x+1.01,0,h+3.54,13.74,d+.28,.41,'ebece4','Roof')
        for j in [-.44,0,.44]:
            b(x-5.24,d*j,h+1.78,.18,.19,3.61,'b9bfc2','Steel')
        if i%4==1:q.rod((x+4,0,h+3.6),(x+4,0,h+6.44),.057,METAL)
    elif k=='zandvoort':
        # Low blue-fronted beach-side suites with an occupied, open upper
        # walkway. The folded white weather covers break at every third bay.
        b(x+w*.45,0,h,w+6,d+.27,.69,'d6d7d5','Roof')
        b(x-3.17,0,h,1.5,d+.2,.64,'1c4062')
        b(x-3.89,0,h-.34,.22,d+.3,.12,'df7924')
        b(x-2.91,0,h+.97,.16,d+.16,1.14,'486575','Glass')
        spectators(q,x-1.91,h+.27,d,3*i,.86)
        for j in [-.46,.46]:b(x-2.12,d*j,h+1.99,.17,.18,4.1,WHITE)
        z=h+4.11
        q.panel([(x-3.27,-.52*d,z),(x-3.27,.52*d,z),(x+w,.52*d,z+.72),(x+w,-.52*d,z+.72)],
                WHITE if i%3 else 'd0d3d3','Roof')
        b(x-3.21,0,z-.24,.25,d+.22,.55,'eee9dc')
    elif k=='madrid':
        # Two independent graphite and red steel box trusses sit inside the
        # IFEMA pit halls. Keep a gap under the north-south access link.
        spectators(q,x-1.19,8.26,d,i+2,.76)
        b(x+w*.46,0,h+.04,w+6,d+.21,.7,'303b48','Roof')
        b(x-3.62,0,h-.18,.38,d+.27,.83,'343c48')
        b(x-3.77,0,h-.19,.19,d+.27,.24,'ad2441')
        b(x-2.31,0,8.21,.47,d+.22,.74,'283441')
        b(x-2.24,0,4.67,.42,d+.24,.34,'e2aa39')
        for yy in (-.465*d,.465*d):
            q.rod((x-1.48,yy,4.51),(x-3.2,yy,h-.17),.105,WHITE)
        b(x+.27,0,h+1.62,.45,d+.21,3.08,'324451','Glass')
        b(x-2.79,0,h+.93,.26,d+.18,1.14,'293c54','Glass')
        spectators(q,x-1.36,h+.44,d,i,.75)
        for j in (-1,1):
            q.rod((x-2.81,d*.466*j,h+.14),(x-2.81,d*.466*j,h+3.64),.086,'343745')
            q.rod((x-2.81,d*.466*j,h+3.01),(x+6,d*.466*j,h+3.62),.088,'55555b')
        b(x+3.17,0,h+3.7,14.17,d+.25,.32,'303749','Roof')
        b(x+3.17,0,h+3.89,13.58,d+.17,.14,'b62f42','Roof')
