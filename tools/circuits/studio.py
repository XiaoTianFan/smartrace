"""Set up linked PBR materials and aligned review cameras for the editable
circuit, after clean web export. Run with the corresponding qa/*.blend open.
The Blender files share their textures with the website in ../../public/drive.
"""
import bpy as b
from pathlib import Path
from math import pi, sin, cos, radians, atan
from mathutils import Vector, Quaternion
import numpy as np
import json,os
root=Path(__file__).resolve().parents[2]
scene=b.context.scene
master=b.data.objects['Circuit']
name=master['layout']
venue='indy' if name.startswith('indy-') else name.split('-gp')[0]
lighting=json.loads((root/'src'/'three'/'lighting.json').read_text())[venue]
floodlit=lighting.get('floodlit',False)
dusk=floodlit or lighting['elevation']<=12
guide=json.loads((root/'qa'/'guides'/(name+'.json')).read_text())
scene.name='Circuit  /  '+name
scene.render.engine='CYCLES'
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.cycles.samples=96
scene.cycles.max_bounces=4
scene.cycles.transparent_max_bounces=12
scene.cycles.use_denoising=False
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_threshold=.015
def collection(name):
    c=b.data.collections.new(name)
    scene.collection.children.link(c)
    return c
groups={n:collection(n) for n in ['01  Track','02  Safety','03  Structures','04  Landscape','05  Cameras','06  Lighting']}
def bucket(key):
    if key in ['Drive','Runoff','Enamel','Paint','Stones','Rubber']:return groups['01  Track']
    if key in ['Wire','Steel','Guard','Cushion','Concrete','TyreWall']:return groups['02  Safety']
    if key in ['Pasture','Ground','Water','Fronds','Bark','Relief']:return groups['04  Landscape']
    return groups['03  Structures']
for ob in list(scene.objects):
    if ob.type!='MESH':continue
    g=bucket(ob.active_material.name)
    for old in list(ob.users_collection):old.objects.unlink(ob)
    g.objects.link(ob)
# Two intersecting vertical cards per tree, batched in one editable mesh.
def foliage():
    entries=np.array(list(master.get('grove',[])),dtype=np.float32).reshape(-1,5)
    if not len(entries):return
    n=len(entries)
    x,y,z,h,w=entries.T
    j=np.arange(n)*5
    angle=np.repeat(j*2.39,2)+np.tile([0,pi/2],n)
    yaw=np.column_stack([np.cos(angle),np.sin(angle),np.zeros(n*2)])
    side=.5*yaw*np.repeat(w,2)[:,None]
    bottom=np.repeat(entries[:,:3],2,axis=0)
    rise=np.column_stack([np.zeros(2*n),np.zeros(2*n),np.repeat(h,2)])
    pos=np.stack([bottom-side,bottom+side,bottom+side+rise,bottom-side+rise],axis=1)
    data=b.data.meshes.new('Groves')
    data.vertices.add(8*n)
    data.vertices.foreach_set('co',pos.ravel().astype(np.float32))
    data.loops.add(8*n)
    data.loops.foreach_set('vertex_index',np.arange(8*n,dtype=np.int32))
    data.polygons.add(2*n)
    data.polygons.foreach_set('loop_start',np.arange(0,8*n,4,dtype=np.int32))
    data.update(calc_edges=True)
    uv=np.tile([0,0,1,0,1,1,0,1],2*n).astype(np.float32)
    data.uv_layers.new(name='UV0').data.foreach_set('uv',uv)
    tint=np.ones((n,4),np.float32)
    tint[:,:3]=(.75+.21*np.sin(j*7.3))[:,None]*np.array([1,1.05,.85])
    data.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT').data.foreach_set('color',np.repeat(tint,8,axis=0).ravel())
    ob=b.data.objects.new('Tree lines',data)
    groups['04  Landscape'].objects.link(ob)
    ob.parent=master
    mat=b.data.materials.new('Foliage')
    mat.use_nodes=True
    data.materials.append(mat)
foliage()
images={}
def load(file,linear=False):
    if '.' not in file:file+='.webp'
    if file not in images:
        image=b.data.images.load(str(root/'public'/'drive'/file),check_existing=True)
        if linear:image.colorspace_settings.name='Non-Color'
        images[file]=image
    return images[file]

def add(nodes,key,at):
    n=nodes.new(key)
    n.location=at
    return n
def material(mat):
    name=mat.name
    tree=mat.node_tree
    nodes=tree.nodes
    link=tree.links.new
    p=nodes['Principled BSDF']
    p.location=(600,180)
    nodes['Material Output'].location=(950,180)
    inp=p.inputs
    vertex=nodes.get('Color Attribute') or next((n for n in nodes if n.type=='VERTEX_COLOR'),None)
    if not vertex:vertex=nodes.new('ShaderNodeVertexColor')
    vertex.layer_name='Tint'
    vertex.location=(-700,330)
    base=vertex.outputs['Color']
    def photo(file,row,linear=False,uv='UV0',flip=True):
        tex=add(nodes,'ShaderNodeTexImage',(-684,row))
        tex.image=load(file,linear)
        coord=add(nodes,'ShaderNodeUVMap',(-1210,row))
        coord.uv_map=uv
        v=coord.outputs[0]
        if flip:
            scale=add(nodes,'ShaderNodeVectorMath',(-966,row))
            scale.operation='MULTIPLY_ADD'
            scale.inputs[1].default_value=(1,-1,1)
            scale.inputs[2].default_value=(0,1,0)
            link(v,scale.inputs[0])
            v=scale.outputs[0]
        link(v,tex.inputs[0])
        return tex
    def mul(a,b,x,y):
        n=add(nodes,'ShaderNodeMixRGB',(x,y))
        n.blend_type='MULTIPLY'
        n.inputs[0].default_value=1
        link(a,n.inputs[1])
        if isinstance(b,(int,float)):
            n.inputs[2].default_value=(b,b,b,1)
        else:link(b,n.inputs[2])
        return n.outputs[0]
    grass='dry' if master['landscape']=='desert' else 'grass_ground'
    maps={'Drive':'clean_asphalt','Paint':'clean_asphalt','Concrete':'wall','Ground':grass,'Pasture':grass,
       'Stones':'stadium_limestone_gravel_floor','Runoff':'asphalt_pit_lane','Seats':'seating.png',
       'Fronds':'fronds','Crowd':'terrace','Foliage':master['tree'],
       'Guard':'rail','TyreWall':'tyrestack','Cushion':'pads','Bank':grass,
       'Relief':'terrain/'+master['layout']}
    if name in maps:
        t=photo(maps[name],80,flip=name not in ('Crowd','Foliage','Fronds','Guard','TyreWall','Cushion','Relief'))
        base=mul(base,t.outputs['Color'],-283,231)
        if name in ('Crowd','Foliage','Fronds'):
            link(t.outputs['Alpha'],inp['Alpha'])
            link(base,inp['Emission Color'])
            inp['Emission Strength'].default_value=.53 if name=='Foliage' else .25
    if name in ('Drive','Paint','Water'):
        normal=photo('clean_asphalt_normal',-314,True)
        bump=add(nodes,'ShaderNodeNormalMap',(-310,-300))
        bump.inputs['Strength'].default_value=.31
        link(normal.outputs['Color'],bump.inputs['Color'])
        link(bump.outputs['Normal'],inp['Normal'])
    if name=='Drive':
        rubber=photo('rubber.png',-692,True,'UV1')
        base=mul(base,rubber.outputs['Color'],-41,237)
        soften=add(nodes,'ShaderNodeMath',(-224,-685))
        soften.operation='MULTIPLY_ADD'
        link(rubber.outputs['Color'],soften.inputs[0])
        soften.inputs[1].default_value=.41
        soften.inputs[2].default_value=.37
        link(soften.outputs[0],inp['Roughness'])
    if name=='Wire':
        puncture=photo('mesh.png',70,True)
        link(puncture.outputs['Color'],inp['Alpha'])
    if name=='Neon':
        link(base,inp['Emission Color'])
        inp['Emission Strength'].default_value=1.5
    if name=='Lamp':
        inp['Emission Color'].default_value=(1,.841,.793,1)
        inp['Emission Strength'].default_value=2.8
    metal={'Steel':.53,'Guard':.18,'Glass':.62,'Water':.67,'Wire':.38}
    rough={'Steel':.46,'Guard':.57,'Cushion':.62,'Glass':.21,'Water':.24,'Paint':.65,'Enamel':.68}
    inp['Metallic'].default_value=metal.get(name,.0)
    inp['Roughness'].default_value=rough.get(name,.84)
    gain={'Paint':10.9,'Concrete':1.6,'Seats':1.58,'Runoff':1.65,'Cushion':1.46}.get(name)
    if gain:base=mul(base,gain,180,230)
    link(base,inp['Base Color'])
for m in list(b.data.materials):
    if m.users and m.use_nodes:material(m)

# Match the daylight or marina lighting and keep the painted-out sun in the
# probe from being counted twice. Camera rays see the full-resolution sky.
world=b.data.worlds.new('Circuit sky')
world.use_nodes=True
scene.world=world
nodes=world.node_tree.nodes
link=world.node_tree.links.new
sky=add(nodes,'ShaderNodeTexEnvironment',(-710,-125))
sky.image=load('evening' if dusk else 'sky')
probe=add(nodes,'ShaderNodeTexEnvironment',(-710,148))
probe.image=load('probe-dusk.hdr' if dusk else 'probe-day.hdr')
az=radians(lighting['azimuth'])
alt=radians(lighting['elevation'])
direction=add(nodes,'ShaderNodeTexCoord',(-1240,0))
rotate=add(nodes,'ShaderNodeVectorRotate',(-996,0))
rotate.rotation_type='Z_AXIS'
rotate.inputs['Angle'].default_value=az-radians(34)
link(direction.outputs['Generated'],rotate.inputs['Vector'])
for sampler in [sky,probe]:link(rotate.outputs['Vector'],sampler.inputs['Vector'])
camera_ray=add(nodes,'ShaderNodeLightPath',(-685,420))
mix=add(nodes,'ShaderNodeMixRGB',(-312,204))
link(camera_ray.outputs['Is Camera Ray'],mix.inputs[0])
link(probe.outputs['Color'],mix.inputs[1])
if floodlit:
    # Separate the exposure of the sky from the light reflected off the
    # track, grandstands and paddock in the local lighting probe.
    exposure=add(nodes,'ShaderNodeVectorMath',(-510,-84))
    exposure.operation='SCALE'
    exposure.inputs['Scale'].default_value=lighting['sky']/lighting['environment']
    link(sky.outputs['Color'],exposure.inputs[0])
    link(exposure.outputs[0],mix.inputs[2])
else:link(sky.outputs['Color'],mix.inputs[2])
link(mix.outputs[0],nodes['Background'].inputs['Color'])
nodes['Background'].inputs['Strength'].default_value=lighting['environment']
sun=b.data.lights.new('Circuit sun','SUN')
sun.energy=lighting['power']
sun.color=tuple((v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4)
    for v in [int(lighting['sun'][k:k+2],16)/255 for k in (0,2,4)])
sun.angle=radians(1.25+lighting['clouds']*6)
obj=b.data.objects.new('Circuit sun',sun)
obj.location=(0,0,100)
obj.rotation_euler=Vector((-cos(az)*cos(alt),sin(az)*cos(alt),-sin(alt))).to_track_quat('-Z','Y').to_euler()
groups['06  Lighting'].objects.link(obj)
def camera(name,origin,target,mm=21):
    data=b.data.cameras.new(name)
    data.lens=mm
    data.clip_start=.056
    data.clip_end=22000
    ob=b.data.objects.new(name,data)
    groups['05  Cameras'].objects.link(ob)
    ob.location=origin
    ob.rotation_euler=(Vector(target)-Vector(origin)).to_track_quat('-Z','Y').to_euler()
    return ob
stations=np.array(guide['stations'])
n=len(stations)
s=stations[:,:3]
racing=s+stations[:,3:6]*np.array([1,1,-1])*stations[:,8,None]
def corner_camera(key,station):
    i=round(station/guide['length']*n)%n
    origin=racing[i]+(0,0,1.112)
    aim=racing[(i+19)%n]+(0,0,.98)
    target=camera(key,origin,aim)
    if stations[i,5]:
        roll=Quaternion(Vector(aim-origin).normalized(),-atan(stations[i,5]))
        target.rotation_euler=(roll @ target.rotation_euler.to_quaternion()).to_euler()
    target['station_m']=round(station%guide['length'],2)
    return target
scene.camera=corner_camera('00a   Start and finish',0)
center=(s.max(axis=0)+s.min(axis=0))/2
span=np.ptp(s,axis=0)
overview=camera('00b   Layout',center+(0,0,2500),center)
overview.data.type='ORTHO'
overview.data.ortho_scale=max(span[0],span[1]*16/9)*1.13+130
for i,(turn,sign,first,apex,end) in enumerate(guide['turns']):
    corner_camera('%02d   %s'%(i+1,turn),apex-46)
for screen in b.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.clip_start=.05
            space.clip_end=22000
            space.shading.color_type='VERTEX'
            space.shading.light='STUDIO'
            space.shading.show_cavity=True
            space.shading.cavity_type='WORLD'
            space.overlay.show_overlays=False
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_distance=180
            space.region_3d.view_location=center
            space.region_3d.view_camera_zoom=7
b.ops.object.select_all(action='DESELECT')
b.context.view_layer.objects.active=master
for file,image in images.items():image.filepath_raw='//../../public/drive/'+file
b.ops.wm.save_as_mainfile(filepath=str(root/'models'/'circuits'/(name+'.blend')),compress=True,relative_remap=False)
print('Authored',name,len(images),'maps,',len(guide['turns'])+2,'cameras')
if os.environ.get('RENDER_STAGE'):
    scene.render.resolution_percentage=int(os.environ.get('MODEL_SIZE','60'))
    scene.cycles.samples=int(os.environ.get('MODEL_SAMPLES','8'))
    scene.render.filepath=str(root/'qa'/'render'/(name+'-studio.png'))
    b.ops.render.render(write_still=True)
