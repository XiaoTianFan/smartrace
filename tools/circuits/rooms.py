"""Four replay window interiors, measured in metres and baked from Blender.

The front opening is at y=0. Room width and height match the camera
frustum exactly there. The shader uses the same pinhole at y=-4.5 m.
Run with Blender 4.3 in background mode, see tools/README.md.
"""
from collections import defaultdict
from pathlib import Path
from math import sin, cos, radians, pi
from mathutils import Vector
import bpy
import sys

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'qa'/'interiors'
OUT.mkdir(parents=True,exist_ok=True)
W,H,D,E=5.76,3.24,5.25,4.5
scenes=[]
bpy.ops.wm.read_factory_settings(use_empty=True)
materials={}

def srgb(c):
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1.,)

def surface(name,hex,rough=.5,metal=0,gain=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True;m.diffuse_color=srgb(hex)
    pins=m.node_tree.nodes.get('Principled BSDF').inputs
    pins['Base Color'].default_value=srgb(hex)
    pins['Roughness'].default_value=rough
    pins['Metallic'].default_value=metal
    if gain:
        pins['Emission Color'].default_value=srgb(hex)
        pins['Emission Strength'].default_value=gain
    materials[name]=m

surface('Frame','151b22',.35,.46)
surface('Alloy','b6bdc4',.28,.8)
surface('Tin','485663',.26,.44)
surface('Counter','292927',.26,.43)
surface('Beige','aa9c84',.86)
surface('Cushion','556361',.81)
surface('Linen','d0cebb',.82)
surface('Board','fbf8ef',.55)
surface('Carpet','383d46',.89)
surface('Cedar','9b633f',.48)
surface('Slats','59412f',.45)
surface('Door','323e47',.4,.2)
surface('Rubber','1a1a1c',.94)
surface('Teal','117076',.24,.32)
surface('Coral','c55139',.35,.35)
surface('Sky','a7c1cf',.4,0,1.36)
surface('Cloud','c8d4d6',.5,0,1.35)
surface('Glass','53728b',.12,.72)
surface('Screen','172937',.26,.16,.38)
surface('Table','ebedec',.34)
surface('Lamp','fbe6c3',.3,0,7.)
surface('Tube','ecf9ff',.25,0,7.6)
surface('Text','99d9e6',.3,0,.89)
surface('Amber','efbb58',.3,0,1.5)
surface('Tile','909493',.45)
surface('Roof','a4a8a9',.42,.23)

def attach(data):
    obj=bpy.data.objects.new(data.name,data)
    scene.collection.objects.link(obj)
    return obj

def lamp(x,y,z,w,l,energy,shade,front=False):
    data=bpy.data.lights.new('Skylight' if front else 'Ceiling panel','AREA')
    data.shape='RECTANGLE';data.energy=energy
    data.size=w;data.size_y=l;data.color=srgb(shade)[:3]
    ob=attach(data);ob.location=(x,y,z)
    if front:ob.rotation_euler[0]=pi*.5

def box(m,x,y,z,w,d,h,angle=0):
    points,faces=parts[m]
    k=len(points);c=cos(angle);s=sin(angle)
    for zz in (-.5,.5):
        for xx,yy in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]:
            points.append((x+w*xx*c-d*yy*s,y+d*yy*c+w*xx*s,z+h*zz))
    faces.extend([tuple(k+i for i in f) for f in
        [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]])

def tube(m,x,y,z,r,h,axis=2):
    points,faces=parts[m]
    k=len(points);n=16
    for a in [-h*.5,h*.5]:
        for i in range(n):
            t=i*2*pi/n
            v=[r*cos(t),r*sin(t),a]
            points.append(tuple([x,y,z][j]+v[(j+2-axis)%3] for j in range(3)))
    for i in range(n):
        j=(i+1)%n
        faces.append((k+i,k+j,k+n+j,k+n+i))
    faces.append(tuple(k+i for i in reversed(range(n))))
    faces.append(tuple(k+n+i for i in range(n)))

def chair(x,y,direction,stool=False,cloth='Cushion'):
    z=.745 if stool else .45
    box(cloth,x,y,z,.46,.44,.086,direction)
    box(cloth,x-.21*sin(direction),y+.21*cos(direction),z+.23,.47,.060,.39,direction)
    tube('Tin',x,y,z*.49,.038,z*.96)
    tube('Frame',x,y,.022,.212,.044)
    if stool:tube('Alloy',x,y,.258,.128,.017)

def table(x,y,height=.78,size=1.18):
    box('Table',x,y,height,size,.724,.059)
    for xx in [-size*.34,size*.34]:
        tube('Frame',x+xx,y,height*.5,.047,height)
        tube('Tin',x+xx,y,.025,.19,.05)
    for k in range(3):
        xx=x-.11+.128*k
        tube('Glass',xx,y,height+.11,.034,.16)
        tube('Alloy',xx,y,height+.206,.018,.032)

def display(x,y,z,s,seed):
    box('Frame',x,y,z,s,.105,s*.577)
    box('Screen',x,y-.057,z,s*.955,.012,s*.528)
    for k in range(4):
        xx=x+s*(-.36+.241*k)
        box(['Teal','Amber','Coral','Text'][(k+seed)%4],xx,y-.071,z+.203*s,.201*s,.011,.035*s)
        for l in range(8):
            r=(seed*19+l*41+k*17)%13
            width=s*(.066+r*.0092)
            box('Text' if (l+k*7)%3 else 'Amber',xx-.093*s+width/2,y-.07,z+(.140-l*.05)*s,width,.009,.013*s)

def rear_door(x):
    box('Frame',x,D-.06,1.215,1.04,.102,2.43)
    box('Door',x,D-.116,1.18,.964,.043,2.36)
    box('Glass',x+.112,D-.142,1.76,.435,.013,.564)
    box('Alloy',x-.393,D-.178,1.042,.059,.065,.278)
    box('Teal',x,D-.13,2.526,.372,.052,.121)
    box('Text',x,D-.168,2.526,.213,.017,.04)

def shell(k):
    box('Tile' if k==2 else 'Carpet',0,D*.5,-.055,W+.08,D+.08,.11)
    box('Roof' if k==2 else 'Linen',0,D*.5,H+.04,W+.14,D+.16,.08)
    for s in [-1,1]:
        x=W*s*.5
        box('Board' if k!=1 else 'Tin',x+.04*s,D*.5,H*.5,.08,D+.24,H+.07)
        box('Frame',x-.025*s,D*.5,.095,.052,D+.05,.19)
        for j in [1,2,3,4]:box('Tin',x-.022*s,j*D/5,H*.5,.048,.041,H)
    if k!=3:
        box(['Beige','Tin','Roof'][k],0,D+.047,H*.5,W,.094,H)
        rear_door((-1 if k else 1)*2.14)
    else:
        box('Sky',0,D+.076,H*.5,W+.1,.055,H)
        box('Cloud',0,D+.032,H*.32,W+.09,.034,.7)
        for j in range(8):box('Frame',(j-3.5)*.81,D-.032,H*.5,.054,.11,H)
        for z in [.78,2.76]:box('Frame',0,D-.06,z,W,.13,.073)
        box('Tin',0,D-.25,.4,W,.045,.79)
    for j in range(6):
        y=.24+j*.968
        box('Tin' if k==2 else 'Roof',0,y,H-.061,W,.09,.126)
        if j%2!=k%2:continue
        for x in [-1.63,0,1.63]:
            box('Frame',x,y,H-.134,1.355,.218,.047)
            box('Lamp' if k in (0,3) else 'Tube',x,y,H-.165,1.30,.18,.020)
    lamp(0,-1.7,1.99,5.6,3.87,[460,145,430,275][k],'e8f1ff',True)
    for y in [1.54,3.89]:
        lamp(0,y,2.952,4.9,1.81,[215,103,350,235][k],'ffe7c6' if k in (0,3) else 'eef6ff')

def contents(k):
    if k==0:
        box('Slats',-.77,D-.055,1.44,4.13,.15,2.86)
        for j in range(29):box('Cedar',-2.77+.144*j,D-.161,1.44,.061,.098,2.86)
        display(-.78,D-.286,1.938,2.40,1)
        box('Counter',-.79,D-.37,.53,4.15,.65,1.06)
        box('Linen',-.79,D-.37,1.092,4.20,.72,.063)
        for j in range(4):chair(-2.31+j*1.06,3.921,pi+.083*j,True,'Linen')
        for x,y in [(-1.44,1.41),(1.29,1.78)]:
            table(x,y)
            for dx,dy,t in [(-.32,-.704,3.46),(.38,-.72,2.83),(.11,.72,.21)]:
                chair(x+dx,y+dy,t)
    elif k==1:
        for x in (-.85,.67,2.19):
            for j in (0,1):
                display(x,D-.22,1.24+j*.94,1.42,j)
        for row in range(2):
            y=1.47+row*2
            box('Frame',0,y,.487,5.31,.811,.97)
            box('Tin',0,y,.984,5.45,.916,.061)
            for j in range(5):
                x=-2.12+j*1.062
                display(x,y-.023,1.344,.818,j+row)
                box('Frame',x,y,1.105,.061,.125,.209)
                box('Rubber',x,y-.31,1.035,.484,.19,.035)
                chair(x+.051*j,y-.831,pi+.038*j,False,'Rubber')
    elif k==2:
        for x in (-1.03,.15,1.33,2.45):
            box('Frame',x,4.65,1.201,1.041,.832,2.398)
            for j in range(10):
                z=.254+j*.208
                box('Teal' if x<1 else 'Door',x,4.214,z,.97,.067,.17)
                box('Alloy',x,4.166,z+.066,.93,.032,.024)
        display(.144,4.08,2.601,1.021,5)
        for j in range(6):
            y=.53+j*.694
            for i in range(4):tube('Rubber',-2.31,y,.144+.291*i,.321,.278)
        for y in (1.13,2.94):
            box('Frame',1.49,y,.522,1.924,.69,1.042)
            box('Coral',1.49,y,1.063,2.05,.79,.043)
            for i in range(3):box('Tin',.96+i*.526,y,1.26,.372,.454,.35)
        for x in [-2,2]:tube('Tin',x,D*.5,H-.214,.131,D,1)
    else:
        for x in (-1.88,.035,1.84):
            table(x,1.347,1.026,1.27)
            for side in [-1,1]:chair(x+.312*side,.672,pi+side*.36,True,'Linen')
        for x in [-2.12,-.685,.682,2.086]:
            box('Cushion',x,4.184,.387,1.34,.711,.292)
            box('Cushion',x,4.558,.798,1.34,.165,.74)
            box('Linen',x+.404,4.421,.741,.42,.16,.452)
        for x in [-1.48,1.422]:
            table(x,3.087,.43,2.175)
            tube('Frame',x,1.6,2.712,.011,1.)
            tube('Cedar',x,1.6,2.171,.29,.16)
            tube('Lamp',x,1.6,2.059,.235,.08)


def finish():
    for name,(points,faces) in parts.items():
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(points,[],faces)
        mesh.materials.append(materials[name]);mesh.update()
        obj=attach(mesh)
        mod=obj.modifiers.new('Chamfer','BEVEL')
        mod.width=.009 if name in ('Cushion','Linen','Counter','Table') else .003
        mod.segments=2;mod.harden_normals=True;mod.limit_method='ANGLE'
    camera=bpy.data.cameras.new('Window')
    camera.type='PERSP';camera.sensor_fit='HORIZONTAL'
    camera.sensor_width=36;camera.lens=36*E/W
    scene.camera=attach(camera)
    scene.camera.location=(0,-E,H*.5);scene.camera.rotation_euler[0]=pi*.5
    scene['width']=W;scene['height']=H;scene['depth']=D;scene['eye']=E
    scene.world=bpy.data.worlds.new('Paddock')
    scene.world.color=(.12,.139,.17)
    scene.render.engine='CYCLES'
    scene.cycles.samples=10;scene.cycles.use_denoising=True
    scene.cycles.max_bounces=4;scene.cycles.diffuse_bounces=2
    scene.render.resolution_x=672;scene.render.resolution_y=378
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.filepath='//../../qa/interiors/'+scene.name+'.png'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scenes.append(scene)

for k,title in enumerate(['Club','Timing','Workshop','Gallery']):
    scene=bpy.context.scene if k==0 else bpy.data.scenes.new(title)
    scene.name=title
    parts=defaultdict(lambda:[[],[]])
    shell(k);contents(k);finish()
path=ROOT/'models'/'architecture'/'Hospitality.blend'
path.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True,relative_remap=False)
for scene in scenes:
    bpy.ops.render.render(write_still=True,scene=scene.name)
