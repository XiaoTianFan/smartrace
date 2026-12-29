"""Trace the upper hemisphere from the road under the authored body.
Run with Blender 4.3 in a saved vehicle file. Close the loop with contact.mjs.
All lengths are metres. The red channel carries the sprung body and rear
wheels, the green channel carries the freely steering pair.
"""
from pathlib import Path
import sys, os
import ctypes as ct
import bpy
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from occlusion import buffers, ROOT

def sample(meshes, samples, reach):
    coord, faces, n = [], [], 0
    for obj in meshes:
        xyz, _, index = buffers(obj)
        coord.append(xyz)
        faces.append(index+n)
        n += len(xyz)
    if n == 0:
        raise ValueError('Empty contact bake')
    coord.append(np.zeros((1, 3), np.float32))
    xyz = np.ascontiguousarray(np.concatenate(coord))
    tris = np.ascontiguousarray(np.concatenate(faces), dtype=np.int32)
    result = np.ones(len(samples), dtype=np.float32)
    cast = ct.CDLL(str(ROOT/'qa'/'light.so')).roadContact
    p,i,f=ct.c_void_p,ct.c_int,ct.c_float
    cast.argtypes=[p,i,p,i,p,i,p,i,f]
    cast.restype=i
    error=cast(xyz.ctypes.data,n,tris.ctypes.data,len(tris),
               samples.ctypes.data,len(samples),result.ctypes.data,
               int(os.getenv('CONTACT_RAYS', '192')),reach)
    if error or not np.isfinite(result).all():
        raise ValueError('Road contact bake failed '+str(error))
    print('Road rays from',len(samples),'points against',len(tris),'faces',
          'min sky visibility',round(float(result.min()),4),flush=True)
    return 1.-result

def bake():
    bpy.context.view_layer.update()
    body,tyres=[],[]
    frame=bpy.data.objects['Frame']
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH' or not obj.parent:continue
        root=obj.parent
        while root.parent and root.parent!=frame:root=root.parent
        if root.parent!=frame:continue
        if root.name in ['Column','Interior','SleeveL','SleeveR']:continue
        if obj.active_material.name in ['Window','Glass','RimMotion','Sidewall','Pin','Flash']:continue
        (tyres if root.name.startswith('front-') else body).append(obj)
    # Texels are 15.625 mm squares. Row zero faces the front of the car.
    cols,rows=256,512
    Y,X=np.meshgrid(4-(np.arange(rows)+.5)/64,(np.arange(cols)+.5)/64-2,indexing='ij')
    grid=np.stack([X,Y,np.full_like(X,-.003)],axis=-1).astype(np.float32).reshape(-1,3)
    raw=np.zeros((len(grid),3),np.float32)
    raw[:,0]=sample(body,grid,1.35)
    front=abs(grid[:,1]-frame['wheelbase']*.5)<1.64
    raw[front,1]=sample(tyres,np.ascontiguousarray(grid[front]),1.24)
    # Compact support keeps the lookup exactly black at a clamped edge.
    margin=np.minimum(2-np.abs(grid[:,0]),4-np.abs(grid[:,1]))
    k=np.clip((margin-.04)/.45,0.,1.)
    raw*= (k*k*(3.-2.*k))[:,None]
    # Half-texel tent. Filter the two components separately, before the
    # steering transform, so a quick steer keeps the tyre marks crisp.
    a=raw.reshape(rows,cols,3)
    for axis in (0,1):
        a=.18*np.roll(a,1,axis)+.64*a+.18*np.roll(a,-1,axis)
    assert np.all(a[0]==0) and np.all(a[-1]==0) and np.all(a[:,0]==0) and np.all(a[:,-1]==0)
    out=ROOT/'qa'/(frame['profile']+'-contact.rgb')
    np.rint(np.clip(a,0,1)*255).astype('u1').tofile(out)
    print(out,flush=True)
bake()
