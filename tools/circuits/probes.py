"""Local radiance around a lap, from the editable circuit and its sun.
Run in Blender after build.sh. No camera renders run on the web server.
"""
import bpy, ctypes as ct, json, os, sys
from math import cos, sin, radians, pi, ceil
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter

sys.path.insert(0,str(Path(__file__).parent))
from sun import Alpha, alpha, webp, buffers, opacity_uv, root, profiles

dest=root/os.getenv('PROBE_OUTPUT','public/drive/radiance')
source=root/os.getenv('PROBE_MODELS','models/circuits')
dest.mkdir(exist_ok=True,parents=True)
trace=ct.CDLL(str(root/'qa/probes.so')).radiance
p=ct.c_void_p
i=ct.c_int
trace.argtypes=[p,i,p,i,p,p,p,p,p,i,p,i,i,p]
trace.restype=i
webp.WebPEncodeRGBA.argtypes=[p,i,i,i,ct.c_float,ct.POINTER(p)]
webp.WebPEncodeRGBA.restype=ct.c_size_t
columns=24
width=64
height=18

def lights(style):
    az=radians(style['azimuth'])
    angle=radians(style['elevation'])
    direct=np.array(list(bytes.fromhex(style['sun'])))/255.
    return np.asarray([[cos(az)*cos(angle),-sin(az)*cos(angle),sin(angle)],
        direct**2.2*style['power']/pi,np.array([.47,.54,.61])*style['fill']],np.float32)

def rays():
    # Uniform solid angle grid in the horizon band, six stratified rays
    # per texel. Columns at the seam are wrapped after the lighting pass.
    v,u,b,a=np.indices((height,width,2,3))
    az=((u+(a+.5)/3)/width-.5)*(2*pi)
    z=((v+(b+.5)/2)/height-.5)*1.12
    h=np.sqrt(1-z*z)
    result=np.stack([h*np.cos(az),h*np.sin(az),z],-1)
    return np.ascontiguousarray(result.reshape(-1,3),dtype=np.float32)

def path(layout):
    guide=json.loads((root/'qa/guides'/(layout+'.json')).read_text())
    points=np.asarray(guide['stations'])
    # Follow the lane on which rubber was deposited. The direction of an
    # incoming ray stays in world space even when a replay runs in reverse.
    n=columns*ceil(guide['length']/(8*columns))
    x=points[:,:3]+np.column_stack((points[:,3],points[:,4],-points[:,5]))*points[:,8:9]
    if points.shape[1]>9:x[:,2]+=.5*points[:,9]*points[:,8]**2
    x[:,2]+=.84
    u=np.arange(n)/n*len(x)
    a=u.astype(int)
    return np.ascontiguousarray(x[a]+(x[(a+1)%len(x)]-x[a])*(u-a)[:,None],np.float32)

def surfaces():
    # A single flat albedo per triangle is sufficient at the angular
    # resolution of the clear-coat lobe. Tint includes baked occlusion.
    average={'Drive':(.05,.055,.061),'Runoff':(.1,.115,.127),'Ground':(.16,.225,.079),
      'Pasture':(.18,.23,.083),'Bank':(.13,.18,.058),'Stones':(.46,.37,.275),
      'Foliage':(.064,.139,.038),'Fronds':(.103,.164,.048),'Guard':(.53,.55,.56),
      'Cushion':(.92,.92,.91),'TyreWall':(.052,.053,.055),'Concrete':(.62,.6,.54),
      'Paint':(.84,.84,.8),'Glass':(.26,.31,.39),'Crowd':(.25,.21,.19)}
    cutouts={'Foliage':1,'Fronds':2}
    colors=[];vertices=[];faces=[];coords=[];first=0
    for ob in bpy.context.scene.objects:
        if ob.type!='MESH' or not ob.active_material:continue
        key=ob.active_material.name
        if key in ['Wire','Letter','Relief','TreeLine']:continue
        xyz,_,tris=buffers(ob)
        if not len(tris):continue
        tint=ob.data.color_attributes.get('Tint')
        col=np.ones((len(xyz),4),np.float32)
        if tint:tint.data.foreach_get('color',col.ravel())
        material=col[tris].mean(axis=1)
        if key in average:material[:,:3]*=average[key]
        material[:,3]=1.9 if key=='Lamp' else 1.5 if key=='Neon' else 0.
        vertices.append(xyz);faces.append(tris+first);colors.append(material)
        coords.append(opacity_uv(ob,tris,cutouts))
        first+=len(xyz)
    xyz=np.ascontiguousarray(np.concatenate(vertices+[np.zeros((1,3),np.float32)]),np.float32)
    return xyz,np.concatenate(faces),np.concatenate(coords),np.concatenate(colors)

def write(output,values):
    # RGB is premultiplied linear light. An empty texel lets the sky probe
    # through. A factor of two reserves headroom above white road paint.
    a=gaussian_filter(values,(.37,.57,.58,0),mode=('wrap','nearest','wrap','nearest'))
    a[:,:,:,:3]=np.clip(a[:,:,:,:3]*.5,0,1)
    a[:,:,:,:3]=np.where(a[:,:,:,:3]<.0031308,12.92*a[:,:,:,:3],1.055*a[:,:,:,:3]**(1/2.4)-.055)
    a[:,:,:,3]=np.round(a[:,:,:,3]*16)/16
    assert np.isfinite(a).all() and .12<a[:,:,:,3].mean()<.97
    # Duplicate the first and last two samples so bilinear filtering never
    # reaches an unrelated station, even on WebP's half-resolution chroma.
    a=np.pad(a,((0,0),(0,0),(2,2),(0,0)),mode='wrap')
    a=np.pad(a,((0,0),(1,1),(0,0),(0,0)),mode='edge')
    a=a.reshape(-1,columns,height+2,width+4,4).transpose((0,2,1,3,4))
    image=np.ascontiguousarray(np.rint(a.reshape(-1,columns*(width+4),4)*255),np.uint8)
    h,w,_=image.shape
    buf=p()
    n=webp.WebPEncodeRGBA(image.ctypes.data,w,h,w*4,62.,ct.byref(buf))
    if not n:raise ValueError('WebP encoding failed')
    try:output.write_bytes(ct.string_at(buf,n))
    finally:webp.WebPFree(buf)
    print('Probe',output.name,len(values),'locations',w,h,n,'bytes',flush=True)

def bake(layout):
    bpy.ops.wm.open_mainfile(filepath=str(source/(layout+'.blend')),load_ui=False)
    bpy.context.view_layer.update()
    master=bpy.data.objects['Circuit']
    assert master['layout']==layout
    tree,leaf=alpha(master['tree']);leaves,palm=alpha('fronds')
    maps=(Alpha*2)(leaf,palm)
    venue='indy' if layout.startswith('indy-') else layout.split('-gp')[0]
    light=lights(profiles[venue])
    origins=path(layout)
    samples=rays()
    xyz,tri,uv,tint=surfaces()
    out=np.zeros((len(origins),height,width,4),np.float32)
    status=trace(xyz.ctypes.data,len(xyz)-1,tri.ctypes.data,len(tri),uv.ctypes.data,
        maps,tint.ctypes.data,light.ctypes.data,origins.ctypes.data,len(origins),
        samples.ctypes.data,width*height,len(samples)//(width*height),out.ctypes.data)
    if status:raise RuntimeError('Embree error '+str(status))
    write(dest/(layout+'.webp'),out)

if __name__=='__main__':
    targets=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for name in targets or sorted(f.stem for f in source.glob('*.blend')):
        bake(name)
