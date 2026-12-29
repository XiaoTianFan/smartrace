"""Render body and eye-line proofs for visual review with Blender Cycles."""
import sys,bpy as b,math
from pathlib import Path
from mathutils import Vector as V
root=Path(__file__).resolve().parents[2]
s=b.context.scene
body=b.data.objects['Frame'];key=body['profile']
s.render.engine='CYCLES';s.cycles.samples=6;s.cycles.use_denoising=False
s.render.resolution_x=1056;s.render.resolution_y=594
s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=92
s.world=b.data.worlds.new('Daytime');s.world.color=(.42,.53,.68)
b.ops.mesh.primitive_plane_add(size=2500,location=(0,0,-.003))
m=b.data.materials.new('Pavement');m.use_nodes=True;m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.084,.091,.103,1)
b.context.object.data.materials.append(m)
b.ops.object.light_add(type='SUN',rotation=(.39,-.6,-.35));b.context.object.data.energy=3.7;b.context.object.data.angle=.17
b.ops.object.light_add(type='AREA',location=(2,2.5,4));b.context.object.data.energy=900;b.context.object.data.shape='RECTANGLE';b.context.object.data.size=6;b.context.object.data.size_y=1.1
b.ops.object.camera_add();s.camera=b.context.object
for name,pos,look,angle in [('front',(4.6,6.9,2.7),(0,0,.49),45),('back',(-5.1,-6.7,2.06),(0,0,.49),45),('profile',(8,.3,1.4),(0,0,.53),40),('pov',None,None,90)]:
 inside=name=='pov'
 for part in ['Interior','Column','Exterior','SleeveL','SleeveR']:
  for o in b.data.objects[part].children_recursive:o.hide_render=(inside==(part=='Exterior') or part.startswith('Sleeve'))
 if inside:
  eye=body['eye'];pos=(eye[0],-eye[2],eye[1]);look=(pos[0],pos[1]+12,pos[2]-1.65)
 s.camera.location=pos;s.camera.rotation_euler=(V(look)-V(pos)).to_track_quat('-Z','Y').to_euler();s.camera.data.angle=math.radians(angle);s.camera.data.clip_start=.024
 s.render.filepath=str(root/'qa'/'render'/(key+'-'+name+'.jpg'))
 b.ops.render.render(write_still=True)
