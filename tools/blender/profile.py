"""Matched, distortion-free side photographs of the editable studio.
Usage: blender -b models/aeroFormula.blend -P tools/blender/profile.py
Set PROFILE_DIR and PROFILE_PREFIX to redirect a proof of an earlier revision.
Set PROFILE_DENOISE=1 in Blender builds with OpenImageDenoise.
Each delivered pixel measures the same number of millimetres in both axes.
"""
import os
from pathlib import Path
from math import pi
import bpy
from mathutils import Vector

root=Path(__file__).resolve().parents[2]
target=Path(os.getenv('PROFILE_DIR',root/'qa'/'profiles'))
target.mkdir(parents=True,exist_ok=True)
prefix=os.getenv('PROFILE_PREFIX','')
name=bpy.data.objects['Frame']['profile']
scene=next(s for s in bpy.data.scenes if s.name.endswith('Studio'))
cam=bpy.data.objects['B   Side profile']
scene.camera=cam
cam.data.type='ORTHO'
cam.data.ortho_scale=6.4
cam.data.shift_x=cam.data.shift_y=0
cam.location=(-9.,.12,.78)
cam.rotation_euler=(pi/2,0,-pi/2)
# Set up a matte reveal. The floor and the neutral background intersect at
# the tyre contact line. Keep left/right axle locations independent of crop.
world=scene.world
world.color=(.084,.104,.131)
bpy.ops.mesh.primitive_plane_add(size=18,location=(4.5,0,2),rotation=(0,-pi/2,0))
sweep=bpy.context.object
sweep.name='Portrait / wall'
mat=bpy.data.materials.new('Sweep / portrait')
mat.use_nodes=True
shader=mat.node_tree.nodes['Principled BSDF'].inputs
shader['Base Color'].default_value=(.085,.098,.121,1)
shader['Roughness'].default_value=.98
sweep.data.materials.append(mat)
sweep.visible_shadow=False
# A small fill above the camera softens the sidewall and lettering.
key=bpy.data.lights.new('Portrait / key','AREA')
key.energy=395
key.shape='RECTANGLE'
key.size,key.size_y=4.9,2.1
ob=bpy.data.objects.new(key.name,key)
scene.collection.objects.link(ob)
ob.location=(-4.2,2.3,1.88)
ob.rotation_euler=(Vector((0,.382,.38))-ob.location).to_track_quat('-Z','Y').to_euler()
scene.cycles.samples=int(os.getenv('PROFILE_SAMPLES','24'))
scene.cycles.use_denoising=os.getenv('PROFILE_DENOISE')=='1'
if scene.cycles.use_denoising:
    scene.cycles.denoiser='OPENIMAGEDENOISE'
    scene.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
    scene.cycles.denoising_prefilter='ACCURATE'
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=2
scene.cycles.sample_clamp_indirect=3
scene.render.resolution_percentage=100
scene.render.resolution_x=int(os.getenv('PROFILE_WIDTH','1600'))
scene.render.resolution_y=round(scene.render.resolution_x*5/16)
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.quality=97
scene.render.filepath=str(target/(prefix+name+'.jpg'))
bpy.ops.render.render(write_still=True,scene=scene.name)
