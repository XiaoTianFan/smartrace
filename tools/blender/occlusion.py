"""Ray-traced near field visibility in Blender space. The resulting tint
travels in the compressed mesh and stays neutral under custom paint colours."""
from pathlib import Path
import ctypes as ct
import os, bpy
import numpy as np
from collections import defaultdict

ROOT=Path(__file__).resolve().parents[2]
def array(data,prop,dtype=np.float32):
    buf=np.empty((len(data),3),dtype=dtype)
    data.foreach_get(prop,buf.ravel())
    return buf

def buffers(obj):
    m=obj.data
    t=np.array(obj.matrix_world,dtype=np.float32)
    xyz=array(m.vertices,'co') @ t[:3,:3].T + t[:3,3]
    normal=array(m.vertices,'normal') @ np.linalg.inv(t[:3,:3])
    m.calc_loop_triangles()
    indices=array(m.loop_triangles,'vertices',np.int32)
    return xyz,normal,indices

def occlusion(target,occluders,rays,bias,reach):
    fn=ct.CDLL(str(ROOT/'qa'/'light.so')).bake
    p=ct.c_void_p;i=ct.c_int;f=ct.c_float
    fn.argtypes=[p,i,p,i,p,p,i,p,i,f,f];fn.restype=i
    xyz=[];normals=[];faces=[];ranges={}
    n=0
    for obj in dict.fromkeys([*target,*occluders]):
        a,b,c=buffers(obj)
        xyz.append(a)
        if obj in target:
            normals.append(b)
            ranges[obj]=slice(n,n+len(a))
        if obj in occluders:faces.append(c+n)
        n+=len(a)
    if not faces or not normals:return
    # Embree's shared vertex buffers need a readable fourth lane at the end.
    xyz=np.ascontiguousarray(np.concatenate(xyz+[np.zeros((1,3),np.float32)]))
    faces=np.ascontiguousarray(np.concatenate(faces),dtype=np.int32)
    normals=np.ascontiguousarray(np.concatenate(normals))
    ao=np.ones(len(normals),dtype=np.float32)
    ok=fn(xyz.ctypes.data,n,faces.ctypes.data,len(faces),xyz.ctypes.data,normals.ctypes.data,len(normals),ao.ctypes.data,rays,bias,reach)
    if ok or not np.isfinite(ao).all():raise ValueError('Embree ray bake failed '+str(ok))
    for obj,section in ranges.items():yield obj,ao[section]

def bake_vehicle():
    if os.getenv('DRAFT'):return
    bpy.context.view_layer.update()
    groups=defaultdict(list)
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH':continue
        if obj.active_material.name=='RimMotion':continue
        part=obj.parent.name
        if part.startswith(('front-','rear-')):group=part.rsplit('-',1)[0]
        elif part.startswith(('Sleeve','UpperArm')):group=part
        elif part in ('Gloves','HandL','HandR','Column','Steering','LCD'):group='controls'
        elif part in ('Interior','LapSuit'):group='cabin'
        # Keep the movable wing from leaving a closed-pose imprint on
        # the mainplane. Relative motion uses the live shadow caster.
        elif part=='RearFlap':group='flap'
        else:group='body'
        groups[group].append(obj)
    for group,objects in groups.items():
        blockers=set(objects)
        if group=='body':
            blockers.update(o for key,obs in groups.items() if key.startswith(('front-','rear-')) for o in obs)
        if group=='cabin':
            blockers.update(o for o in groups['body'] if o.parent.name=='Coachwork')
        blockers={o for o in blockers if o.active_material.name not in {'Lamp','Pin','Flash','Mirror','Ruby','Window'}}
        small=group.startswith(('Sleeve','UpperArm')) or group=='controls'
        for ob,vis in occlusion(objects,blockers,56,.00065 if small else .0021,.085 if small else .32):
            shade=.27+.73*vis**1.5
            if ob.active_material.name in ['Lamp','Ruby','Mirror']:shade[:]=1.
            tint=np.ones((len(shade),4),np.float32);tint[:,:3]=shade[:,None]
            ob.data.color_attributes.new(name='Occlusion',type='BYTE_COLOR',domain='POINT').data.foreach_set('color',tint.ravel())
    print('Baked contact shading into',len(groups),'rig groups',flush=True)

def bake_venue():
    if os.getenv('DRAFT'):return
    bpy.context.view_layer.update()
    target=[];blockers=set()
    for ob in bpy.context.scene.objects:
        if ob.type!='MESH':continue
        key=ob.active_material.name
        if key in ['Letter','Wire','Lamp','Water','Crowd','Fronds','Bark','Ground','Relief']:continue
        if key!='Enamel':blockers.add(ob)
        if key in ['Facade','Steel','Bridge','Roof','Glass','Seats','Drive','Paint','Pasture','Stones','Runoff','Concrete','Guard','Cushion','TyreWall','Tower']:
            target.append(ob)
    for ob,vis in occlusion(target,blockers,18,.044,7.4):
        data=ob.data.color_attributes['Tint'].data
        key=ob.active_material.name
        colors=np.ones((len(data),4),np.float32)
        data.foreach_get('color',colors.ravel())
        amount=.78 if key in ['Facade','Glass','Seats','Roof','Bridge','Tower'] else .52
        shade=1-amount*(1-vis**1.8)
        # Limit very slight variations on continuous, open ground so the
        # exported vertex streams still weld across adjacent road patches.
        shade[shade>.985]=1.
        colors[:,:3]*=shade[:,None]
        data.foreach_set('color',colors.ravel())
    print('Baked static contact shading on',len(target),'sections',flush=True)
