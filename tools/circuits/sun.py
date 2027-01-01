"""Bake the broad sunlight pattern onto trackside ground from a saved circuit
stage. Geometry is read in Blender coordinates. The player projects the result
onto the same XY plane and blends into the live high-resolution shadow nearby.
"""
import bpy, ctypes as ct, json, sys, os
from ctypes.util import find_library
from math import sin, cos, radians
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt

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

def floodlight_field(master,origin,step,w,h,asphalt):
    """Approximate pools of track light in world coordinates, offline.
    Aim at the near lane, spread farther laterally for tall area lights.
    Overlapping beams saturate smoothly. Falloff lengths are estimates.
    """
    lamps=np.asarray(master['floodlights'],dtype=float).reshape(-1,6)
    assert len(lamps)>75 and np.isfinite(lamps).all()
    field=np.zeros((h,w),np.float32)
    for x,y,z,ax,ay,az in lamps:
        height=z-az
        assert 7<height<24
        distance=np.hypot(ax-x,ay-y)
        span=np.hypot(height,distance)
        across=np.clip(span*.65,8,20)
        along=np.clip(height*.86,9,18)
        radius=max(along,across)*3.2
        dx,dy=(ax-x)/max(.01,distance),(ay-y)/max(.01,distance)
        px,py=([ax,ay]-origin)/step-.5
        xa,ya=max(0,int(px-radius/step)),max(0,int(py-radius/step))
        xb,yb=min(w,int(px+radius/step)+1),min(h,int(py+radius/step)+1)
        uu=(np.arange(xa,xb)-px)*step
        vv=(np.arange(ya,yb)[:,None]-py)*step
        r=((uu*dx+vv*dy)/across)**2+((vv*dx-uu*dy)/along)**2
        field[ya:yb,xa:xb]+=np.exp(-.5*r)
    print('Floodlight pools',len(lamps),flush=True)
    # The mast map has gaps where there isn't clearance for a pole, e.g.
    # beneath the Benjamin Sheares Bridge. Diffuse light from lower fixtures
    # and the barriers still reaches the road. Estimate a broad minimum
    # from the *actual* drive mesh (five rows across, sampled along the lap).
    # Fade towards the verge so grass and buildings outside the raceway
    # stay dark. Bake into the existing red channel, no extra live lights.
    u,v=np.floor((np.concatenate(asphalt)-origin)/step).astype(int).T
    mask=np.ones((h,w),bool)
    mask[v,u]=False
    distance=distance_transform_edt(mask,sampling=step)
    t=np.clip((distance-3.)/17.,0.,1.)
    fill=.69*(1.-t*t*(3.-2.*t))
    beam=1.-np.exp(-1.75*field)
    # Smooth maximum, leaving the peaks in fully illuminated areas intact.
    k=.13
    return np.maximum(beam,fill)+np.maximum(k-np.abs(beam-fill),0.)**2/(4.*k)


def mask(path,values,beams=None):
    _,h,w=values.shape
    assert np.isfinite(values).all() and values[0].max()>.5 and values[1].max()>.15
    # Keep the sharper sun mask in the luma-dominant channels. The
    # smoother hemisphere integral tolerates 4:2:0 chroma filtering.
    direct,sky=np.rint(np.clip(values,0,1)*255).astype(np.uint8)
    red=direct if beams is None else np.rint(beams*255).astype(np.uint8)
    data=np.stack([red,direct,sky],axis=-1)
    output=p()
    count=webp.WebPEncodeRGB(data.ctypes.data,w,h,w*3,54.,ct.byref(output))
    if not count:raise ValueError('WebP encoding failed')
    try:path.write_bytes(ct.string_at(output,count))
    finally:webp.WebPFree(output)

def lower_deck(layout, verts, ground, origin, step, image, trace):
    """Append a small lower-deck tile without moving any existing texels."""
    # Find the point where the line after Degner 2 crosses the run to 130R.
    routes=json.loads((root/'src/data/tracks-season26.json').read_bytes())
    route=next(t for t in routes if t['id']==layout)
    s,x,y,z=np.asarray([[p['u']*route['lengthM'],p['x'],p['y'],p['elevationM']] for p in route['centerline']]).T
    def branch(m):
        return np.column_stack([np.interp(np.arange(m-40,m+40),s,c) for c in (x,y,z)])
    lo,hi=branch(2559),branch(4932)
    gap=np.linalg.norm(lo[:,None,:2]-hi[None,:,:2],axis=2)
    i,j=np.unravel_index(gap.argmin(),gap.shape)
    if gap[i,j]>1.5 or hi[j,2]-lo[i,2]<6:
        raise ValueError('Check the two deck levels at Suzuka')
    centre=np.rint(((lo[i,:2]+hi[j,:2])*.5-origin)/step).astype(int)
    ceiling=round(float((lo[i,2]+hi[j,2])*.5),3)
    _,h,w=image.shape
    size=80
    x,y=w//2-size//2,h
    faces=verts[ground]
    # Filter only receiver faces. Keep the complete bridge, sky hemisphere,
    # foliage and light direction in the shadow rays, including oblique sun.
    receivers=ground[faces[:,:,2].max(1)<ceiling]
    start=centre-size//2
    patch=trace(receivers,origin+start*step,size,size)
    image=np.pad(image,((0,0),(0,size),(0,0)))
    image[:,y:y+size,x:x+size]=patch
    # UV shifts are in pixels. Sixteen texels surround the sampled region.
    return image,dict(centre=centre.tolist(),offset=([x,y]-start).tolist(),half=size//2-16,ceiling=ceiling,height=h)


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
    asphalt=[]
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
            asphalt.append(xyz[:,:2])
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
    def trace(ground,origin,w,h):
        image=np.zeros((2,h,w),np.float32)
        print('Sun grid',layout,w,h,step,'m',len(occl),'blockers',int((uv[:,6]>0).sum()),'alpha tested',len(ground),'ground triangles',flush=True)
        code=fn(verts.ctypes.data,n,ground.ctypes.data,len(ground),occl.ctypes.data,len(occl),
                uv.ctypes.data,ct.addressof(textures),sun.ctypes.data,*origin,step,w,h,image.ctypes.data)
        if code:raise RuntimeError('sunlight pass '+str(code))
        # Soft, well filtered penumbra in the distance. Fade the far boundary
        # before it reaches less detailed terrain outside the receiver extent.
        image[0]=gaussian_filter(image[0],.64)
        image[1]=gaussian_filter(image[1],.83)
        return image
    image=trace(ground,origin,w,h)
    for j in range(18):
        image[:,:,[j,-1-j]]*=j/18
        image[:,[j,-1-j],:]*=j/18
    deck=None
    if layout=='suzuka-gp':
        image,deck=lower_deck(layout,verts,ground,origin,step,image,trace)
        h=image.shape[1]
    out=dest/(layout+'.webp')
    floodlit=profile.get('floodlit',False)
    beams=floodlight_field(master,origin,step,int(w),int(h),asphalt) if floodlit else None
    mask(out,image,beams)
    maps[layout]=dict(origin=origin.astype(int).tolist(),step=float(step),width=int(w),height=int(h),
                      azimuth=profile['azimuth'],elevation=profile['elevation'])
    if deck:maps[layout]['underpass']=deck
    if floodlit:maps[layout]['floodlights']=len(master['floodlights'])//6
    catalog.write_text(json.dumps(maps,sort_keys=True,indent=2)+'\n')
    print('Sunlight',out.name,out.stat().st_size,'sun/sky mean',image.mean((1,2)),flush=True)

if __name__=='__main__':
    requested=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for layout in requested or sorted(f.stem for f in (root/'models'/'circuits').glob('*.blend')):
        bake(layout)
