"""Bake a full rotation for each CC0 tree in a Poly Haven glTF pack.

Blender 4.3.2, run one object at a time. The eight bearings share an
orthographic projection and a fixed sun. No car, track or skyline is
included, so these can be instanced independently across circuits.
"""
import bpy as b
import json, os, sys, math, tempfile
from pathlib import Path
from mathutils import Vector

root=Path(__file__).resolve().parents[2]
key,index=sys.argv[sys.argv.index('--')+1:][:2]
index=int(index)
source=Path(os.environ['TREE_SOURCE']).resolve()/key
target=Path(os.getenv('TREE_TARGET',root/'qa'/'trees'))
target.mkdir(parents=True,exist_ok=True)
entry=source/'model.gltf'
doc=json.loads(entry.read_text())
conifers=key in ('pine_tree_01','fir_tree_01')
assert len(doc['nodes'])==(3 if conifers else 1)
# Import one tree per process. The largest model contains over 17 million
# triangles across three individuals. Preserve external CC0 resource paths.
node=doc['nodes'][index]
doc['scenes']=[{'nodes':[0]}]
doc['scene']=0
doc['meshes']=[doc['meshes'][node['mesh']]]
node['mesh']=0
node.pop('translation',None)
doc['nodes']=[node]
b.ops.wm.read_factory_settings(use_empty=True)
with tempfile.TemporaryDirectory() as folder:
    tmp=Path(folder)
    for k in ('buffers','images'):
        for part in doc[k]:
            path=part.get('uri')
            if not path or path.startswith('data:'):continue
            p=(source/path).resolve()
            if not p.is_relative_to(source) or not p.is_file():raise ValueError(path)
            dest=tmp/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            if not dest.exists():dest.symlink_to(p)
    file=tmp/'object.gltf'
    file.write_text(json.dumps(doc))
    b.ops.import_scene.gltf(filepath=str(file))
    scene=b.context.scene
    obj=next(o for o in scene.objects if o.type=='MESH')
    print('Canopy',obj.name,[round(v,2) for v in obj.dimensions],flush=True)
    unit={'fir_tree_01':21.,'pine_tree_01':23.,'island_tree_01':5.8,'tree_small_02':6.5}[key]
    anchor=Vector((0,0,.465*unit))
    b.ops.object.camera_add()
    camera=scene.camera=b.context.object
    camera.data.type='ORTHO'
    camera.data.ortho_scale=unit
    scene.world=b.data.worlds.new('Sky')
    scene.world.color=(.59,.69,.85)
    b.ops.object.light_add(type='SUN',rotation=(.61,-.54,-.26))
    b.context.object.data.energy=3.84
    b.context.object.data.angle=.22
    r=scene.render
    r.engine='CYCLES'
    r.use_persistent_data=True
    scene.cycles.samples=int(os.getenv('CANOPY_SAMPLES','16'))
    scene.cycles.transparent_max_bounces=24
    scene.cycles.use_denoising=False
    scene.cycles.max_bounces=5
    r.film_transparent=True
    r.resolution_percentage=100
    r.resolution_x=384 if conifers else 768
    r.resolution_y=768
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGBA'
    for step in range(8):
        # Positive yaw takes a camera south of the trunk towards the east.
        angle=step*math.pi/4
        offset=Vector((math.sin(angle),-math.cos(angle),0))
        camera.location=anchor+offset*unit*2
        camera.rotation_euler=(-offset).to_track_quat('-Z','Y').to_euler()
        r.filepath=str(target/(key+'-'+str(index)+'-'+str(step)+'.png'))
        b.ops.render.render(write_still=True)
