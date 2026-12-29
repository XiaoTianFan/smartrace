"""Cycles view of the cockpit reflected in the inner windshield surface."""
from pathlib import Path
import bpy as b, math
from mathutils import Vector
root=Path(__file__).resolve().parents[2]
scene=b.context.scene
profile=b.data.objects['Frame']['profile']
if profile not in ('momentumFWD','touringRWD'):raise ValueError('A screen is required')
# Project from the driver's nominal eye, along local +Y. The renderer uses
# this same 3.2 by 1.0 cone in local space. Head motion can move the eye
# slightly. The soft reflection stays attached to the curved glazing.
for layer in scene.view_layers[0].layer_collection.children:
    layer.exclude=False
b.context.view_layer.update()
x,z,rear=b.data.objects['Frame']['eye']
camera=scene.camera=b.data.objects['E   Cockpit']
camera.location=(x,-rear,z)
camera.rotation_euler=(math.pi/2,0,0)
camera.data.lens=36/3.2
camera.data.sensor_fit='HORIZONTAL'
camera.data.sensor_width=36
screen=b.data.objects['Exterior-Window']
# Exclude the moving steering assembly, gloves and animated LCD. The cockpit
# surfaces are visible only along rays reflected by the real window mesh.
for obj in scene.objects:
    if obj.type=='LIGHT':obj.hide_render=True
    if obj.type!='MESH':continue
    if obj==screen:continue
    obj.visible_camera=False
    obj.hide_render=not (obj.parent and obj.parent.name in ['Interior','DashLeds'] and obj.active_material.name not in ['Lamp','Mirror','Ruby'])
screen.visible_shadow=False
screen.visible_diffuse=False
screen.visible_glossy=False
mat=screen.active_material
mat.use_nodes=True
tree=mat.node_tree;nodes=tree.nodes;link=tree.links.new
nodes.clear()
out=nodes.new('ShaderNodeOutputMaterial')
shader=nodes.new('ShaderNodeBsdfAnisotropic')
shader.inputs['Color'].default_value=(1,1,1,1)
shader.inputs['Roughness'].default_value=.073
link(shader.outputs[0],out.inputs[0])
world=scene.world
world.use_nodes=True
nt=world.node_tree
nt.nodes.clear()
nt.links.new(nt.nodes.new('ShaderNodeBackground').outputs[0],nt.nodes.new('ShaderNodeOutputWorld').inputs[0])
node=next(n for n in nt.nodes if n.type=='BACKGROUND')
node.inputs['Strength'].default_value=0
for pos,power in [((-.32,2.5,4),4800),((.6,-3,2.1),700)]:
    light=b.data.lights.new('sky',type='AREA');light.size=3;light.energy=power
    ob=b.data.objects.new('sky',light);scene.collection.objects.link(ob)
    ob.location=pos;ob.rotation_euler=(Vector((0,0,.83))-ob.location).to_track_quat('-Z','Y').to_euler()
    ob.visible_glossy=False
scene.render.engine='CYCLES'
scene.cycles.samples=64
scene.cycles.sample_clamp_indirect=1.0
scene.cycles.filter_width=2.2
scene.cycles.max_bounces=3
scene.cycles.use_denoising=False
scene.cycles.use_adaptive_sampling=False
scene.cycles.filter_glossy=.0
scene.render.resolution_x=1280;scene.render.resolution_y=400
scene.render.resolution_percentage=100
scene.view_settings.view_transform='Standard'
scene.view_settings.look='None'
scene.view_settings.exposure=-.95
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=85
scene.render.image_settings.color_mode='RGB'
scene.render.filepath=str(root/'public'/'drive'/('glass-'+profile+'.webp'))
b.ops.render.render(write_still=True)
# Leave the editable studio and its cameras untouched when Blender exits.
