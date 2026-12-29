"""Render two fully folded date-palm leaves to a shared transparent atlas.
Each 1.5 m wide by 4 m long blade is bent a second time in the circuit model.
From the root: blender -b --python-exit-code 2 -P tools/blender/fronds.py
"""
from pathlib import Path
import sys, random
sys.path.insert(0,str(Path(__file__).parent))
from chassis import *

begin()
randomizer=random.Random(15964)
bark=mat('Petiole','a89956',0,.62)
leaf=[mat('Leaf '+str(i),c,0,.59) for i,c in enumerate(
    ['63732f','586e36','819248','667833','758641','566736','809242','819950','909842','b2a159'])]
for index,x in enumerate((-.75,.75)):
    use('Canopy '+str(index))
    def mid(t):
        return (x+.024*sin(2*pi*t+.8*index)*sin(pi*t),4*t,.047*sin(pi*t))
    tube([(*mid(i/32),.038*(1-i/32)+.003) for i in range(32)],.03,bark,10)
    for side in (-1,1):
        for j in range(108):
            t=.057+(j+randomizer.uniform(-.41,.41))*.00815
            if randomizer.random()<.018:continue
            start=V(mid(t))
            span=min(1.,.37+5*t)*max(.091,1-(t**2.25)*1.13)
            length=randomizer.uniform(.536,.703)*span
            sweep=(.04+.56*t+.14*index)*randomizer.uniform(.7,1.24)
            flex=randomizer.uniform(-.147,.28)*span
            drop=randomizer.uniform(.042,.145)*span
            width=randomizer.uniform(.020,.036)*(.45+.55*span)
            roll=randomizer.uniform(-.75,.66)
            vertices=[];faces=[]
            for k in range(7):
                u=k/6
                w=width*(.045+.95*min(1.,.69+3*u)*(1-u**1.97))
                center=start+V((side*length*u,sweep*length*u+.038*u*u,flex*sin(u*pi*.69)-drop*u*u))
                for edge in (-1,0,1):
                    vertices.append(center+V((-.56*side*edge*w*sweep,w*edge*cos(roll),w*(.51*(1-abs(edge))+sin(roll)*edge))))
                if k:
                    for a in (3*k,3*k+1):
                        face=[a-3,a,a+1,a-2]
                        faces.append(face if side>0 else face[::-1])
            mesh(vertices,faces,randomizer.choice(leaf[:8] if index==0 else leaf[2:]),smooth=False)
flush()
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=12
s.cycles.use_denoising=False
s.cycles.max_bounces=2
s.render.resolution_x=768
s.render.resolution_y=1024
s.render.resolution_percentage=100
s.render.film_transparent=True
s.render.image_settings.file_format='WEBP'
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.quality=95
s.world=bpy.data.worlds.new('Canopy skylight')
s.world.color=(.73,.81,.9)
bpy.ops.object.light_add(type='SUN',rotation=(.66,.34,-.32))
bpy.context.object.data.energy=2.38
bpy.context.object.data.angle=.23
bpy.ops.object.camera_add(location=(0,2,9))
s.camera=bpy.context.object
s.camera.data.type='ORTHO'
s.camera.data.ortho_scale=4
s.render.filepath=str(ROOT/'public'/'drive'/'fronds.webp')
bpy.ops.render.render(write_still=True)
