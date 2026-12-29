"""Bake three 4.08 m wide barrier modules from sculpted parts in Cycles.
This is also an editable asset study. Metres, camera facing +Y. The sections
extend beyond the frame for seamless sides and contact shadows.
"""
from pathlib import Path
import sys,random
sys.path.insert(0,str(Path(__file__).parent))
from chassis import *

begin()
shades=random.Random(7252)
steel=mat('Cold formed steel','a0a4a7',.45,.41)
bracket=mat('Brackets and flange','7c8285',.58,.35)
screw=mat('Coach bolt','bcc2c7',.55,.28)
void=mat('Recess','141517',.11,.75)
stack=[mat('Stack '+str(j),tone,.04,.67) for j,tone in enumerate(['28282b','29292a','353537','272628','303033','2d2c30'])]
lid=mat('PVC cap','dfddd8',.015,.59)
strap=mat('Webbing','4c4c50',.13,.68)
pad=mat('Absorber','d9d9d9',.08,.58)
mat('Pad pocket','a8a8a8',.15,.52)

# Upper and lower rolls are folded back to the mounting face. Small fasteners
# are part of this source only and need no additional WebGL draw calls.
use('Guard')
block((0,.178,.55),(8.8,.04,1.4),void)
for j in [-2,-1,0,1,2]:
    x=2.04*j
    block((x,.064,.556),(.13,.14,1.18),bracket)
    block((x,-.013,.556),(.177,.025,1.18),steel)
    for k in range(3):
        z=.095+.331*k
        def folded(x,offset=0):
            profile=[(.007,.0),(-.034,.007),(-.058,.023),(-.085,.068),
                     (-.085,.095),(-.079,.113),(-.018,.157),(-.018,.189),
                     (-.079,.229),(-.085,.246),(-.085,.266),(-.057,.308),
                     (-.037,.321),(.008,.328)]
            return [(x,y+offset,z+h) for y,h in spline(profile,3)]
        grid([folded(x-1.026),folded(x+.942),folded(x+1.015,-.004),folded(x+1.024,-.005)],steel,reverse=True)
        for x0 in [x,x-.066,x+.066,x-.94,x+.94]:
            for z0 in ([.05,.117,.208,.285] if abs(x0-x)>.9 else [.174]):
                y=-.084 if z0!=.174 else -.024
                disk((x0,y,z+z0),.015,.005,bracket,12,'y')
                ell((x0,y-.003,z+z0),(.009,.005,.009),screw,n=9,k=6)

# Round tyre columns with rolled sidewalls and visible rain channels. Caps
# follow the crown of each tyre and have small folds under the tension belts.
use('Stacks',(10,0,0))
block((0,.4,.484),(8.8,.04,1.47),void)
for i in range(-5,6):
    x=i*.68+.34
    for j in range(5):
        z=.106+.221*j
        contour=[(-.11,.219),(-.113,.27),(-.11,.304),(-.104,.315),(-.093,.328),(-.069,.337)]
        for a in [-.038,.002,.041]:contour.extend([(a-.004,.339),(a-.002,.333),(a+.002,.333),(a+.005,.339)])
        contour+=[(.066,.338),(.089,.333),(.105,.317),(.11,.28),(.11,.227)]
        lathe((x,shades.uniform(-.008,.008),z),contour,shades.choice(stack),36,'z')
    band=[]
    for n in range(13):
        u=n/12
        a=pi*(u-.5)
        dx=.344*sin(a)
        top=1.116-.016*cos(3*a)**2
        drop=.068+.015*sin(5*a)+.027*u*u
        band.append([(x+dx,.18,1.119),(x+dx,-.30*cos(a),top),
                     (x+dx,-.349*cos(a),top-.021),(x+dx,-.35*cos(a),top-drop),
                     (x+dx,-.344*cos(a),top-drop-.014)])
    grid(band,lid,reverse=True)
    for s in [-1,1]:
        tube([(x+s*.223,-.247,.06),(x+s*.223,-.263,.474),(x+s*.223,-.261,.946),
              (x+s*.223,-.268,1.077),(x+s*.223,-.23,1.11),(x+s*.223,.148,1.12)],.011,strap,9,5,aspect=.42)

# Panelled energy absorbers. The venue shader tints their white polymer shell.
use('Cells',(20,0,0))
block((0,.273,.509),(8.8,.065,1.45),void)
for i in range(-2,3):
    x=i*1.36
    block((x,0,.553),(1.352,.37,1.1),pad,b=.045,k=6)
    block((x,-.166,1.045),(1.342,.062,.103),lid,b=.022)
    for s in [-1,1]:
        block((x+s*.437,-.185,.915),(.213,.022,.083),'Pad pocket',b=.01)
        block((x+s*.437,-.201,.928),(.145,.016,.034),strap,b=.005)
        for a in [.108,.834]:
            disk((x+s*.593,-.192,a),.022,.015,bracket,16,'y')
            disk((x+s*.593,-.202,a),.013,.01,pad,6,'y')
    for j in range(-4,5):
        block((x+j*.138,-.185,.435),(.015,.008,.639),pad,b=.003)
flush()

# Neutral, broad-sky lighting is multiplied with each circuit's daylight.
scene=bpy.context.scene
scene.name='Safety barriers'
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.max_bounces=2
scene.cycles.use_denoising=False
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.resolution_x=1020
scene.render.resolution_y=280
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=93
scene.world=bpy.data.worlds.new('Overcast')
scene.world.color=(.68,.705,.741)
bpy.ops.object.light_add(type='SUN',rotation=(.823,.437,-.15))
bpy.context.object.name='Veiled sun'
bpy.context.object.data.energy=2.72
bpy.context.object.data.angle=.32
for x,key in [(0,'rail'),(10,'tyrestack'),(20,'pads')]:
    bpy.ops.object.camera_add(location=(x,-3,.56),rotation=(pi/2,0,0))
    scene.camera=bpy.context.object
    scene.camera.name=key
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=4.08
    scene.render.filepath=str(ROOT/'public'/'drive'/(key+'.webp'))
    bpy.ops.render.render(write_still=True)
scene.camera=bpy.data.objects['rail']
scene.render.filepath='//../../qa/barrier'
stage=ROOT/'models'/'scenery'
stage.mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(stage/'Safety.blend'),compress=True)
