"""Bake the broad sunlight pattern onto trackside ground from a saved circuit
stage. Geometry is read in Blender coordinates. The player projects the result
onto the same XY plane and blends into the live high-resolution shadow nearby.
"""
import bpy, ctypes as ct, json, sys, os
from ctypes.util import find_library
from math import sin, cos, radians
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter

root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'tools'/'blender'))
from occlusion import buffers
profiles=json.loads((root/'src/three/lighting.json').read_text())
dest=root/os.getenv('SUN_OUTPUT','public/drive/light')
catalog=root/os.getenv('SUN_CATALOG','src/three/sunlight.json')
dest.mkdir(parents=True,exist_ok=True)
catalog.parent.mkdir(parents=True,exist_ok=True)
maps=json.loads(catalog.read_text()) if catalog.exists() else {}
fn=ct.CDLL(str(root/'qa'/'sun.so')).sunlight
p=ct.c_void_p
i=ct.c_int
f=ct.c_float
fn.argtypes=[p,i,p,i,p,i,p,p,p,f,f,f,i,i,p]
fn.restype=i
webp=ct.CDLL(find_library('webp') or 'libwebp.so.7')
webp.WebPEncodeRGB.argtypes=[p,i,i,i,f,ct.POINTER(p)]
webp.WebPEncodeRGB.restype=ct.c_size_t
webp.WebPFree.argtypes=[p]
webp.WebPFree.restype=None

class Alpha(ct.Structure):
    _fields_=[('alpha',p),('width',i),('height',i)]

def alpha(name):
    path=str(root/'public'/'drive'/(name+'.webp'))
    img=bpy.data.images.load(path,check_existing=True)
    w,h=img.size
    if not w or not h:raise ValueError(path)
    rgba=np.empty(w*h*4,np.float32)
    img.pixels.foreach_get(rgba)
    values=np.ascontiguousarray(rgba.reshape(-1,4)[:,3])
    return values,Alpha(values.ctypes.data,w,h)

def opacity_uv(ob,faces,cutout):
    key=ob.active_material.name
    uv=np.zeros((len(faces),7),np.float32)
    if key in cutout:
        mesh=ob.data
        loops=np.empty(len(faces)*3,np.int32)
        mesh.loop_triangles.foreach_get('loops',loops)
        tex=np.empty((len(mesh.loops),2),np.float32)
        mesh.uv_layers[0].data.foreach_get('uv',tex.ravel())
        if not np.isfinite(tex).all() or np.ptp(tex,axis=0).min()<=.01:
            raise ValueError('Invalid foliage UVs in '+ob.name)
        uv[:,:6]=tex[loops].reshape(-1,6)
        uv[:,6]=cutout[key]
    return uv

def mask(path,values):
    _,h,w=values.shape
    assert np.isfinite(values).all() and values[0].max()>.5 and values[1].max()>.15
    # Keep the sharper sun mask in the luma-dominant channels. The
    # smoother hemisphere integral tolerates 4:2:0 chroma filtering.
    direct,sky=np.rint(np.clip(values,0,1)*255).astype(np.uint8)
    data=np.stack([direct,direct,sky],axis=-1)
    output=p()
    count=webp.WebPEncodeRGB(data.ctypes.data,w,h,w*3,54.,ct.byref(output))
    if not count:raise ValueError('WebP encoding failed')
    try:path.write_bytes(ct.string_at(output,count))
    finally:webp.WebPFree(output)

def bake(layout):
    bpy.ops.wm.open_mainfile(filepath=str(root/'models'/'circuits'/(layout+'.blend')),load_ui=False)
    master=bpy.data.objects['Circuit']
    assert master['layout']==layout
    venue='indy' if layout.startswith('indy-') else layout.split('-gp')[0]
    profile=profiles[venue]
    angle=radians(profile['azimuth'])
    height=radians(profile['elevation'])
    sun=np.array([cos(angle)*cos(height),-sin(angle)*cos(height),sin(height)],dtype=np.float32)
    leaves,leaf=alpha(master['tree'])
    fronds,palm=alpha('fronds')
    textures=(Alpha*2)(leaf,palm)
    bpy.context.view_layer.update()
    vertices=[]
    surfaces=[]
    blockers=[]
    coords=[]
    receivers={'Drive','Ground','Paint','Pasture','Stones','Runoff'}
    casting={'Facade','Steel','Bridge','Roof','Glass','Tower','Cushion','Concrete','Guard','TyreWall','Bark','Foliage','Fronds'}
    cutout={'Foliage':1,'Fronds':2}
    n=0
    lo=np.array([np.inf,np.inf])
    hi=-lo
    for ob in bpy.context.scene.objects:
        if ob.type!='MESH' or not ob.active_material:continue
        key=ob.active_material.name
        if key not in receivers|casting:continue
        xyz,_,faces=buffers(ob)
        if not len(faces):continue
        vertices.append(xyz)
        if key=='Drive':
            lo=np.minimum(lo,xyz[:,:2].min(0))
            hi=np.maximum(hi,xyz[:,:2].max(0))
        if key in receivers:surfaces.append(faces+n)
        if key in casting:
            blockers.append(faces+n)
            coords.append(opacity_uv(ob,faces,cutout))
        n+=len(xyz)
    assert np.isfinite(lo).all() and (hi>lo).all()
    verts=np.ascontiguousarray(np.concatenate(vertices+[np.zeros((1,3),np.float32)]),dtype=np.float32)
    ground=np.ascontiguousarray(np.concatenate(surfaces),dtype=np.int32)
    occl=np.ascontiguousarray(np.concatenate(blockers),dtype=np.int32)
    uv=np.ascontiguousarray(np.concatenate(coords),dtype=np.float32)
    assert len(uv)==len(occl)
    origin=np.floor(lo-125)
    extent=np.ceil(hi+125)-origin
    step=max(.52,np.ceil(extent.max()/2048*1000)/1000)
    w,h=(np.ceil(extent/step/16)*16).astype(int)
    image=np.zeros((2,h,w),np.float32)
    print('Sun grid',layout,w,h,step,'m',len(occl),'blockers',int((uv[:,6]>0).sum()),'alpha tested',len(ground),'ground triangles',flush=True)
    code=fn(verts.ctypes.data,n,ground.ctypes.data,len(ground),occl.ctypes.data,len(occl),
            uv.ctypes.data,ct.addressof(textures),sun.ctypes.data,*origin,step,w,h,image.ctypes.data)
    if code:raise RuntimeError('sunlight pass '+str(code))
    # Soft, well filtered penumbra in the distance. Fade the far boundary
    # before it reaches less detailed terrain outside the receiver extent.
    image[0]=gaussian_filter(image[0],.64)
    image[1]=gaussian_filter(image[1],.83)
    for j in range(18):
        image[:,:,[j,-1-j]]*=j/18
        image[:,[j,-1-j],:]*=j/18
    out=dest/(layout+'.webp')
    mask(out,image)
    maps[layout]=dict(origin=origin.astype(int).tolist(),step=float(step),width=int(w),height=int(h),
                      azimuth=profile['azimuth'],elevation=profile['elevation'])
    catalog.write_text(json.dumps(maps,sort_keys=True,indent=2)+'\n')
    print('Sunlight',out.name,out.stat().st_size,'sun/sky mean',image.mean((1,2)),flush=True)

if __name__=='__main__':
    requested=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for layout in requested or sorted(f.stem for f in (root/'models'/'circuits').glob('*.blend')):
        bake(layout)
