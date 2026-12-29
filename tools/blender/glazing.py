"""Closed-car glass, sheet-metal roof, trim and driver cell. The curves
meet at the same four hard points, preventing floating window pillars.
Executed with saloon()'s belt line and roof stations."""
def canopy(windshield,roofFront,roofRear,rearFoot,top,roofW):
    joint('Exterior')
    def screen(u,v,back=False):
        # U runs from driver's left to right, V from the sill to the roof.
        k=-1 if back else 1
        waist=rearFoot if back else windshield
        brow=roofRear if back else roofFront
        low=waist+k*(.045-.171*u**2)
        high=brow+k*(.093-.11*u**2)
        x=u*(mix(X*(.829 if back else .811),roofW,v)-.006*sin(pi*v))
        y=mix(low,high,v)+k*(.038 if H else .049)*sin(pi*v)
        z=mix((.797 if H else .754)+.015*u**2,top+.031-.055*u**2,v)+.017*sin(pi*v)
        return V((x,y,z))
    def side(s,t,v):
        back=screen(s,v,True);front=screen(s,v)
        p=back.lerp(front,t)
        p.x+=s*(.043-.037*v)*sin(t*pi)
        p.z+=(.008+.021*v)*sin(t*pi)
        return p
    def roof(u,t):
        a=screen(u,1,True);b=screen(u,1)
        p=a.lerp(b,t)
        p.z+=(.052-.023*u*u)*sin(t*pi)
        p.x+=u*.006*sin(t*pi)
        return p
    def shell(func,n,m,material,flip=False):
        grid([[func(2*i/n-1,j/m) for i in range(n+1)] for j in range(m+1)],material,False,False,flip)
    shell(roof,28,16,L)
    shell(lambda u,v:roof(u,v)-V((0,0,.026)),20,8,C,True)
    for back in [False,True]:
        k=-1 if back else 1
        shell(lambda u,v:screen(u,v,back),32,12,'Window',not back)
        for t,width,m in [(0,.021,C),(1,.019,L)]:
            tube([screen(u/16,t,back) for u in range(-16,17)],width,m,10)
        # Painted frit and rubber seal around the base and top of the window.
        shell(lambda u,v:screen(u,.039*v,back)+V((0,.003*k,.002)),32,2,B,not back)
        shell(lambda u,v:screen(u,.96+.04*v,back)+V((0,.003*k,.002)),32,2,B,not back)
        for s in both:
            tube([screen(s,v/14,back) for v in range(15)],.046 if back else .032,L,14)
            tube([screen(s*.95,v/14,back) for v in range(15)],.012,C,9)
    for s in both:
        shell(lambda u,v:side(s,(u+1)/2,v),26,10,'Window',s<0)
        for t,width,m in [(0,.018,L),(.043,.013,C),(1,.019,L),(.944,.014,C)]:
            tube([side(s,i/22,t) for i in range(23)],width,m,12)
        for rear,u,w,material in [(True,.112,.028,L),(True,.168,.014,C),(True,.304,.024,C),(False,.946,.014,C)]:
            tube([side(s,u+.042*(i/12-.5)*(1 if rear else -1),i/12) for i in range(13)],w,material,12)
        # Swept quarter window infill, driver's sliding vent and six flush rivets.
        shell(lambda u,v:side(s,(u+1)*.079,v)+V((s*.008,0,0)),6,8,L,s>0)
        x=lambda u,v:side(s,u,v)+V((s*.013,0,0))
        if s==-1:
            tube([x(.518,.356),x(.662,.356),x(.688,.41),x(.688,.658),x(.669,.706),x(.507,.706),x(.493,.668),x(.493,.411)],.005,C,7,3,True)
        for j in range(6):
            disk(x(.13+j*.143,.059),.0055,.009,M,8)
        # Roll cage, shoulder gussets, diagonal rear bracing and section behind the seat.
        path=[screen(s*.87,.021),screen(s*.92,.86),side(s,.802,.937),side(s,.285,.925),screen(s*.885,.823,True),screen(s*.846,.032,True)]
        tube([p-V((s*.057,0,.024)) for p in path],.025,S,10,4)
        rod(side(s,.31,.947)-V((s*.098,0,.012)),screen(-s*.689,.046,True),.024,S,10)
        rod(side(s,.308,.888)-V((s*.102,0,0)),side(s,.301,0)-V((s*.1,0,.023)),.028,C,10)
    block((0,eyey+.042,.757),(1.483,1.295,.134),B,b=.049)
    # The top of the dashboard falls away at the edges of the bowed glass.
    skin([(windshield-.595,0,.815,.548,.076),(windshield-.464,0,.822,.654,.077),
          (windshield-.305,0,.823,.678,.059),(windshield-.218,0,.793,.668,.043),
          (windshield-.153,0,.766,.586,.022)],'Alcantara',28,4,.48)
    block((0,windshield-.449,.893),(.396,.088,.039),C,b=.016)
    cable=roof(0,.365)
    disk(cable,.034,.027,B,18,'z')
    tube([(*cable,.013),(*(cable+V((0,-.086,.195))),.002)],0,C,8)
    # Windshield streamer, lettering draped over the double curvature and compact wiper.
    shell(lambda u,v:screen(u,.842+.158*v)+V((0,.009,.005)),32,3,C,True)
    shell(lambda u,v:screen(u,.832+.017*v)+V((0,.009,.006)),32,2,Y,True)
    def print_on_screen(text,center,height,material):
        points,faces,shading=parts.setdefault(('Exterior',material),([],[],[]))
        first=len(points)
        label(text,(0,0,0),height,material,(0,0,0))
        for i in range(first,len(points)):
            x,y,z=points[i]
            u=center-x/roofW
            points[i]=tuple(screen(u,.912+y/(top-.76))+V((0,.014,.012)))
    print_on_screen('S M A R T P L A Y',0,.088,'Shell')
    print_on_screen(number,-.754,.091,Y)
    tube([screen(x,.041+.069*(x+.54))+V((0,.009,.01)) for x in [-.54,-.385,-.216,-.075,.12,.32,.49,.61]],.009,C,8)
    tube([screen(-.46,0),screen(-.259,.038)+V((0,.014,.013)),screen(.045,.086)+V((0,.009,.01))],.011,C,8)
