"""Recessed single-seater cell, steering shaft and seated racing suit.
X is across the car. Distances in the leg sections are measured forward from
the eye point. All the trim in this section belongs to the driver camera.
"""

def cell_recess(x,y,z):
    # Lower the inboard upper surface of the tub inside the cockpit only.
    if z < .425:return x,y,z
    wall=smooth(remap(abs(x),.172,.247))
    opening=smooth(remap(y,-.58,-.31))*(1-smooth(remap(y,.21,.342)))
    return x,y,mix(z,.287,(1-wall)*opening)

def footwell():
    joint('Interior')
    if F:
        # Curved carbon liner, padded bolsters and bulkhead at the pedals.
        for s in both:
            edge=[(.191,.293),(.212,.338),(.229,.458),(.246,.598),(.259,.659)]
            grid([[(s*(x+.023*cos(4*y)),y,h) for x,h in edge]
                  for y in [-.485,-.30,-.16,-.02,.14,.28]],C,reverse=s<0)
            tube([(s*.221,-.474,.47,.064),(s*.231,-.229,.464,.055),
                  (s*.219,-.039,.491,.047),(s*.204,.225,.494,.038)],0,'Alcantara',16,4)
        block((0,.265,.423),(.457,.121,.314),C,b=.023,k=4)
        for s in both:
            tube([(s*.049,.201,.349),(s*.048,.199,.485),(s*.079,.195,.572)],.007,B,9,3)
            rod((s*.045,.201,.462),(s*.045,.192,.462),.006,S,10)
    else:
        block((eyex,eyey+.198,steerz-.492),(.413,.677,.146),'Alcantara',b=.043,k=4)
    # The quick release sits on a telescopic shaft just ahead of the wheel.
    p=V((eyex,steery,steerz))
    axis=V((0,cos(radians(13)),-sin(radians(13))))
    rod(p+axis*.091,p+axis*.316,.025,S,20)
    for offset,r,l,m in [(.147,.046,.038,C),(.161,.049,.008,S),(.179,.039,.023,B),
                          (.194,.041,.006,S),(.217,.052,.044,C)]:
        rod(p+axis*offset,p+axis*(offset+l),r,m,24)
    # Alloy column support over the driver's knees. The loom enters from
    # the stationary side of the coupling and stays clear of the rotating rim.
    if not F:
        y=steery+.128
        for s in both:
            tube([(eyex+s*.098,y+.043,steerz-.17),
                  (eyex+s*.051,y-.002,steerz-.116),
                  (eyex+s*.034,y,steerz-.055)],.014,C,12,4)
            for z in [-.128,-.092]:
                x=eyex+s*(.058 if z<-.1 else .045)
                rod((x,y-.002,steerz+z),(x,y-.015,steerz+z),.005,S,8)
        block((eyex,y+.011,steerz-.132),(.136,.028,.083),C,b=.017,k=3)
        for j in range(4):
            block((eyex,y-.004,steerz-.125-.011*j),(.061,.005,.005),B,b=.001)
        lead=[(eyex+.053,y-.02,steerz-.041),(eyex+.089,y-.023,steerz-.098)]
        for j in range(96):
            t=j/95
            lead.append((eyex+.095+t*.092,y-.012+.011*sin(TAU*t*12),
                         steerz-.138-.042*sin(pi*t)+.011*cos(TAU*t*12)))
        lead.extend([(eyex+.197,y+.005,steerz-.142),(eyex+.231,y+.024,steerz-.164)])
        tube(lead,.0033,B,6)
    joint('LapSuit',parent='Interior')
    for side in both:
        race_leg(side)
    harness()
    use('Interior')

def race_leg(s):
    cap=steerz-(.2 if F else .222)
    knee=.545 if F else (.455 if H else .464)
    # station / half spacing / height below kneecap / half width / half depth.
    # The thigh sweeps briefly outwards, then narrows into a bent knee.
    keys=[(-.07,.091,.248,.094,.107),(.036,.092,.221,.091,.107),
          (.106,.094,.197,.089,.108),(.171,.096,.174,.087,.106),
          (.243,.098,.152,.083,.100),(.316,.103,.129,.078,.095),
          (.375,.106,.108,.076,.090),(.444,.108,.100,.069,.087),
          (.497,.103,.094,.066,.086),(.531,.100,.09,.067,.09),
          (.563,.098,.097,.068,.093),(.591,.096,.117,.065,.099),
          (.617,.094,.16,.062,.105),(.645,.093,.229,.056,.096),
          (.681,.091,.293,.048,.053)]
    sections=spline(keys,3)
    def fabric(j,a,offset=0):
        u,span,below,w,h=sections[j]
        t=u*knee/.545
        # Tension folds fan out from the inside of the knee.
        phase=104*t+1.8*sin(a+s*.22)+s*2.1
        wrinkle=.0022*sin(phase)+.0017*cos(1.67*phase+2.6*a)+.00068*sin(282*t+6*a)
        wrinkle*=.32+.83*smooth(remap(u,.18,.38))*(1-smooth(remap(u,.477,.548)))
        r=wrinkle+offset
        return (eyex+s*(span+(w+r)*sgn(sin(a),.88)),eyey+t+s*.006,cap-below+(h+r)*sgn(cos(a),.91))
    n=24
    grid([[fabric(j,TAU*i/n) for i in range(n)] for j in range(len(sections))],'Knit',True,True,s<0)
    def band(lo,hi,a,b,m,r):
        count=round(max(2,(b-a)*6))
        grid([[fabric(j,mix(a,b,k/count),r) for k in range(count+1)] for j in range(lo,hi+1)],m,reverse=s<0)
    # Woven outside stripe, inset aramid knee panel and accordion gusset.
    band(4,36,.78,1.32,'Suede',.0015)
    band(8,33,.818,.955,'Cuff',.0021)
    band(7,33,.707,.744,'Piping',.0018)
    band(23,34,-.71,.696,'Suede',.00165)
    for j in [16,18,20,23,34]:
        tube([fabric(j,-.66+k*.11,.00171) for k in range(13)],.0012 if j<22 else .001,'Suede',5)
    for a in [-.73,.69]:
        tube([fabric(j,a,.00111) for j in range(5,37)],.0012,'Suede',6)
    for j in [26,28]:
        tube([fabric(j+int(abs(i)>2),.135*i,.0035) for i in range(-4,5)],.00146,'Knit',6)

def harness():
    # Flat lap belts with double edge stitching converge on the central latch.
    z=steerz-(.276 if F else .307)
    x,y=eyex,eyey+.178
    for s in both:
        knots=[(.003,.0,.0),(.053,-.004,.019),(.109,-.009,.033),
               (.163,-.043,.012),(.211,-.106,-.053)]
        path=spline(knots,4)
        def strap(i,t,shift=0):
            a,b,h=path[i]
            return (x+s*a,y+b+t,z+h+t*.47+shift)
        grid([[strap(i,t) for t in [-.032,-.023,0,.023,.032]] for i in range(len(path))],'Suede',reverse=s>0)
        for t in [-.026,.026]:
            tube([strap(i,t,.001) for i in range(len(path))],.001,'Knit',5)
        block((x+s*.044,y,z+.012),(.039,.048,.008),S,(.46,0,s*-.06),.003)
    disk((x,y,z+.017),.036,.025,B,24,'z')
    disk((x,y,z+.029),.029,.009,S,24,'z')
    disk((x,y,z+.035),.023,.009,'ButtonRed',20,'z')
    block((x,y,z+.042),(.047,.014,.01),'ButtonRed',(.02,.02,.48),.003)
