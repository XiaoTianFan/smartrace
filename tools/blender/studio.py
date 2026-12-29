"""Optional presentation stage for editable car files only.
Example: blender -b models/aeroFormula.blend -P tools/blender/studio.py
The compressed web model is exported before adding any studio geometry.
"""
import bpy, math, os
from pathlib import Path
from mathutils import Vector, Euler, Matrix
b=bpy
scene=b.context.scene
root=Path(__file__).resolve().parents[2]
frame=b.data.objects['Frame']
name=frame['profile']
scene.name='01  |  '+name+'  /  Studio'
scene.render.engine='CYCLES'
scene.cycles.samples=96
scene.cycles.max_bounces=6
scene.cycles.use_denoising=False
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
world=b.data.worlds.new('Softboxes / neutral fill')
world.color=(.19,.212,.24)
scene.world=world
def collection(n):
    group=b.data.collections.new(n)
    scene.collection.children.link(group)
    return group
body=collection('Bodywork')
inside=collection('Onboard detail')
outside=collection('Exterior detail')
stage=collection('Stage')
def place(obj,group):
    for g in list(obj.users_collection):g.objects.unlink(obj)
    group.objects.link(obj)
def named(n):
    if n in ['Interior','Column','SleeveL','SleeveR']:return inside
    if n=='Exterior':return outside
    return body
for obj in list(scene.objects):
    ancestor=obj
    while ancestor.parent and ancestor.parent!=frame:ancestor=ancestor.parent
    place(obj,named(ancestor.name))
# The neutral pose in Blender matches the runtime elbow constraint.
b.context.view_layer.update()
eye=frame['eye']
for part,sign in [('SleeveL',-1),('SleeveR',1)]:
    joint=b.data.objects[part]
    x,z,rear=joint['wrist']
    origin=b.data.objects['Steering'].matrix_world @ Vector((x,-rear,z))
    elbow=Vector((eye[0]+sign*.236,-eye[2]-.054,eye[1]-.409))
    aim=elbow-origin
    joint.location=origin
    joint.rotation_mode='QUATERNION'
    y=aim.normalized()
    x=y.cross(Vector((0,0,1))).normalized()
    joint.rotation_quaternion=Matrix([x,y,x.cross(y)]).transposed().to_quaternion()
    joint.scale.x=joint.scale.z=b.data.objects['Column'].scale.x
    joint.scale.y=aim.length/joint['length']

def add_light(key,loc,target,lumens,dimensions,tint):
    data=b.data.lights.new(key,'AREA')
    data.energy=lumens
    data.color=tint
    data.shape='RECTANGLE'
    data.size,data.size_y=dimensions
    ob=b.data.objects.new(key,data)
    stage.objects.link(ob)
    ob.location=loc
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
def camera(key,loc,target,mm):
    data=b.data.cameras.new(key)
    data.lens=mm;data.clip_start=.04;data.clip_end=160.
    obj=b.data.objects.new(key,data)
    stage.objects.link(obj)
    obj.location=loc
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj
def tyre_finish():
    # Match the realtime rolling atlas. Pack it for standalone Blender edits.
    mat=b.data.materials['Tyre']
    graph=mat.node_tree
    image=b.data.images.load(str(root/'public'/'drive'/'tread.webp'))
    image.colorspace_settings.name='Non-Color'
    image.pack()
    tex=graph.nodes.new('ShaderNodeTexImage')
    tex.location=(-990,180);tex.image=image
    split=graph.nodes.new('ShaderNodeSeparateColor');split.location=(-685,180)
    graph.links.new(tex.outputs[0],split.inputs[0])
    surface=graph.nodes['Principled BSDF'].inputs
    scale=graph.nodes.new('ShaderNodeVectorMath')
    scale.operation='SCALE';scale.location=(-464,363)
    scale.inputs[0].default_value=tuple(x*1.73 for x in mat.diffuse_color[:3])
    graph.links.new(split.outputs[0],scale.inputs['Scale'])
    graph.links.new(scale.outputs[0],surface['Base Color'])
    graph.links.new(split.outputs[1],surface['Roughness'])
    relief=graph.nodes.new('ShaderNodeBump');relief.location=(-464,-21)
    relief.inputs['Distance'].default_value=.0009
    graph.links.new(split.outputs[2],relief.inputs['Height'])
    graph.links.new(relief.outputs[0],surface['Normal'])

def finish_stage():
    tyre_finish()
    for mat in b.data.materials:
        if mat.name=='Window':
            shader=mat.node_tree.nodes['Principled BSDF'].inputs
            shader['Alpha'].default_value=.39
            shader['Metallic'].default_value=.14
            mat.diffuse_color[3]=.39
    b.ops.mesh.primitive_plane_add(size=210,location=(0,0,-.001))
    floor=b.context.object
    floor.name='Low gloss graphite sweep'
    place(floor,stage)
    mat=b.data.materials.new('Studio / satin graphite');mat.use_nodes=True
    shader=mat.node_tree.nodes['Principled BSDF'].inputs
    shader['Base Color'].default_value=(.022,.028,.04,1)
    shader['Metallic'].default_value=.22;shader['Roughness'].default_value=.38
    mat.diffuse_color=(.038,.045,.059,1)
    floor.data.materials.append(mat)
    add_light('Key / soft',(1.8,2.6,4.8),(0,.12,.38),690,(5.7,1.65),(1,.96,.88))
    add_light('Port / strip',(-2.9,-.25,2.63),(0,.23,.65),540,(4.4,.44),(.65,.8,1.))
    add_light('Starboard / strip',(3.4,-.86,1.36),(0,0,.66),255,(4.2,.34),(.58,.72,1))
    add_light('Tail / strip',(.53,-3.36,2.36),(0,-.07,.71),730,(4.4,.51),(1,.91,.74))
    add_light('Top / fill',(0,0,6.6),(0,.1,.76),360,(2.9,5.1),(1,1,1))
    center,length={
        'aeroFormula':((0,.216,.571),5.562),
        'touringRWD':((0,-.0875,.619),4.746),
        'momentumFWD':((0,.07,.72),4.54)
    }[name]
    distance=length/4.8
    main=camera('A   Front 3-4',(4.64*distance,6.2*distance,2.75),center,48)
    camera('C   Rear 3-4',(-5.26*distance,-6.08*distance,2.33),center,48)
    for label,axis,angle in [('B   Side profile',(9,0,0),(math.pi/2,0,math.pi/2)),
                             ('D   Overhead',(0,0,9),(0,0,math.pi/2))]:
        ortho=camera(label,Vector(center)+Vector(axis),center,50)
        ortho.rotation_euler=angle
        ortho.data.type='ORTHO'
        ortho.data.ortho_scale=length*1.116
    origin=(eye[0],-eye[2],eye[1])
    driver=camera('E   Cockpit',origin,(origin[0],origin[1]+18,origin[2]-3.36),16.75)
    scene.camera=main
    # A linked scene has no active window in background mode. Keep a saved
    # user so it survives closing and reopening the editable model.
    lab=scene.copy()
    lab.use_fake_user=True
    lab.name='02  |  '+name+'  /  Onboard'
    lab.camera=driver
    lab.view_layers[0].layer_collection.children[outside.name].exclude=True
    scene.view_layers[0].layer_collection.children[inside.name].exclude=True
    for screen in b.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.shading.color_type='MATERIAL'
                space.overlay.show_overlays=False
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=4
    b.ops.object.select_all(action='DESELECT')
    b.context.view_layer.objects.active=frame
    b.ops.wm.save_as_mainfile(filepath=str(root/'models'/(name+'.blend')),compress=True)
    if os.getenv('RENDER_STAGE'):
        scene.render.resolution_percentage=int(os.environ.get('MODEL_SIZE','70'))
        scene.cycles.samples=int(os.environ.get('MODEL_SAMPLES','18'))
        scene.render.filepath=str(root/'qa'/'render'/(name+'-studio.png'))
        b.ops.render.render(write_still=True)
if not b.data.objects.get('A   Front 3-4'):finish_stage()
