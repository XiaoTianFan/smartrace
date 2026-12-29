"""Bake four strips of seated spectators into a transparent atlas in Cycles.
Each track uses stepped strips with different offsets, sight angles and tints.
Run from the repository root with blender -b -P tools/blender/terrace.py.
"""
from pathlib import Path
import sys,random
sys.path.insert(0,str(Path(__file__).parent))
from chassis import *
begin()
r=random.Random(4833)
def pick(p):return r.choice(p)
skin=[mat('skin'+str(i),x,0,.61) for i,x in enumerate(['542d1c','955e44','a46a53','c07f60','d89472','e6b391','f3c097','d5916f'])]
cloth=[mat('cotton'+str(i),x,0,.81) for i,x in enumerate(['172026','23354b','1a192e','242838','11151d','23202b','c91e24','ef3421','ce132b','36428c','007b73','fcd319','ff6a12','5880ae','18b2ba','ac9d8e','656f78','ededee','faf8ef','d5d6d5','f1e9d5','292e3a'])]
hair=[mat('hair'+str(i),x,0,.73) for i,x in enumerate(['150e09','231c15','1b120d','35251b','563623','a59262','c5bbb3'])]
black=mat('Shades','101625',.2,.22)
silver=mat('Hardware','a9afc6',.77,.25)
use('Fans')
width=24.;row=1.5
# Midday and covered-terrace lighting are applied per instance at playback.
for level in range(4):
    for i in range(44):
        if r.random()<(0.02,.09,.165,.045)[level]:continue
        color=pick(cloth);flesh=pick(skin);trim=pick(cloth);fibres=pick(hair)
        h=r.uniform(.93,1.10)
        x=width*((i+.5)/44-.5)+r.uniform(-.027,.027)
        o=V((x,0,level*row))
        z=r.uniform(-.06,.027)
        lean=r.uniform(-.063,.063)
        arm=r.choice([0,0,0,0,0,0,1,-1,2])
        a=r.uniform(-.76,.76)
        rot=(r.uniform(-.23,.19),r.uniform(-.09,.09),a)
        def pos(p):return o+V((p[0],p[1],p[2]*h+z))
        def blob(p,size,m,rot=None,power=.78):
            ell(pos(p),size,m,rot,12,9,power)
        def hose(v,rad,m):
            tube([pos(p) for p in v],rad,m,8,2)
        for side in (-1,1):
            blob((side*.094,-.095,.123),(.099,.224,.109),pick(cloth[:3]))
            blob((side*.115,-.242,.08),(.084,.095,.142),flesh)
        blob((lean*.5,0,.409),(.211,.136,.315),color,(.075,lean*1.6,0),.62)
        blob((lean,-.018,.727),(.083,.071,.076),trim)
        blob((lean,-.024,.745),(.067,.077,.107),flesh)
        for side in (-1,1):
            target=(side*.154,-.282,.244)
            elbow=(side*.245,-.147,.339)
            if arm in (2,side):
                target=(side*.192,-.269,.904) if arm==2 else (side*.229,-.118,1.116)
                elbow=(side*.237,-.219,.609)
            armStart=(side*.181+lean*.7,-.012,.617)
            mid=tuple((elbow[k]+armStart[k])*.5 for k in range(3))
            hose([armStart,mid,elbow,target],.049,flesh)
            hose([armStart,mid],.073,color)
            blob(armStart,(.078,.092,.079),color)
            blob(mid,(.068,.072,.033),trim)
            blob(target,(.05,.063,.069),flesh)
        if arm==2:
            block(pos((0,-.3,.926)),(.313,.066,.147),black,b=.013)
            block(pos((0,-.343,.926)),(.123,.054,.098),silver,b=.009)
        head=(lean,-.064,.892)
        def local(a):return V(head)+V(rotv(a,rot))
        blob(head,(.112,.112,.149),flesh,rot)
        blob(local((0,-.111,-.018)),(.025,.026,.028),flesh,rot)
        blob(local((0,.021,.071)),(.119,.117,.091),fibres,rot)
        if r.random()<.35:
            blob(local((0,.082,-.033)),(.139,.096,.207),fibres,rot)
        if r.random()<.62:
            blob(local((0,-.005,.116)),(.13,.146,.073),trim,rot,.6)
            blob(local((0,-.121,.078)),(.132,.112,.012),trim,rot)
        sunglasses=r.random()<.45
        for side in [-1,1]:
            blob(local((side*.045,-.106,.012)),(.052,.019,.028) if sunglasses else (.017,.012,.009),black,rot)
            blob(local((side*.108,-.011,-.016)),(.023,.021,.045),flesh,rot)
        if r.random()<.7:
            strap=pick(cloth)
            for side in [-1,1]:
                hose([(lean+side*.091,-.108,.715),(lean*.42+side*.057,-.145,.542),(0,-.141,.373)],.009,strap)
            block(pos((0,-.147,.337)),(.065,.016,.094),cloth[18],b=0)
flush()
s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.samples=5;s.cycles.use_denoising=False;s.cycles.max_bounces=1
s.render.resolution_x=2048;s.render.resolution_y=512;s.render.resolution_percentage=100
s.render.film_transparent=True
s.render.image_settings.file_format='WEBP';s.render.image_settings.color_mode='RGBA';s.render.image_settings.quality=91
s.world=bpy.data.worlds.new('Bounce');s.world.color=(.58,.65,.81)
bpy.ops.object.light_add(type='SUN',rotation=(.72,-.41,.21))
bpy.context.object.data.energy=3.05;bpy.context.object.data.angle=.39
bpy.ops.object.camera_add(location=(0,-9,3),rotation=(pi/2,0,0))
s.camera=bpy.context.object;s.camera.data.type='ORTHO';s.camera.data.ortho_scale=width
s.render.filepath=str(ROOT/'public'/'drive'/'terrace.webp')
bpy.ops.render.render(write_still=True)
