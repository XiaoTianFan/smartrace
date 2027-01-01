"""Georeferenced scenery for the distant views of the circuit.

Fit a smoothly varying surface to the outside of the existing road model.
Use the same boundary points when triangulating the surrounding valley.
Coordinates and elevations remain in metres.
"""
import json
import ctypes as ct
from ctypes.util import find_library
from math import radians, sin, cos
import bpy
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import Delaunay
from mesh import ROOT, rgb
from road import smooth


def composite(c):
    # RGB near-infrared surface reflectances, north first. This is a
    # seasonal albedo estimate. De-emphasise the blue veil over woodland.
    path = ROOT/'qa'/'relief'/(c.name+'-annual.npy')
    red,green,blue,nir = np.load(path).astype(np.float32) * .0001
    if c.region and np.any(nir==0):
        from scipy.ndimage import distance_transform_edt
        # Fill offshore areas only at verified coastal venues. At the sparse
        # inland holes, continue adjacent annual reflectance without seams.
        blank=nir==0
        if c.name in {'bahrain-gp','jeddah-gp','monaco-gp','suzuka-gp','zandvoort-gp','albert-park-gp'}:
            marine=(.018,.056,.083,.006)
            for channel,value in zip([red,green,blue,nir],marine):channel[blank]=value
        else:
            i,j=distance_transform_edt(blank,return_distances=False,return_indices=True)
            for channel in (red,green,blue,nir):channel[blank]=channel[i[blank],j[blank]]
    veg = smooth(((nir-red)/np.maximum(.01,nir+red)-.19)/.53)
    linear = np.dstack([(red-.006)*1.51, (green-.004)*(1.49+.39*veg),
                        (blue-.004)*(1.38-.33*veg)])
    # The near-field mesh carries a colour per vertex. Beyond the trees
    # keep the field boundaries and variation in a single, small WebP.
    atlas = np.clip(1.055*np.power(np.clip(linear,0,1),1/2.4)-.055,.036,1)
    h,w=red.shape
    data=np.ascontiguousarray(np.rint(atlas*255).astype(np.uint8))
    p=ct.c_void_p
    out=p()
    lib=ct.CDLL(find_library('webp') or 'libwebp.so.7')
    lib.WebPEncodeRGB.argtypes=[p,ct.c_int,ct.c_int,ct.c_int,ct.c_float,ct.POINTER(p)]
    lib.WebPEncodeRGB.restype=ct.c_size_t
    lib.WebPFree.argtypes=[p]
    d=ROOT/'public'/'drive'/'terrain'
    d.mkdir(exist_ok=True,parents=True)
    length=lib.WebPEncodeRGB(data.ctypes.data,w,h,3*w,73.,ct.byref(out))
    if not length:raise ValueError('Cannot encode terrain albedo')
    try:(d/(c.name+'.webp')).write_bytes(ct.string_at(out,length))
    finally:lib.WebPFree(out)
    return atlas


def terrain(c, x, y, fallback, gap):
    path = ROOT / 'qa' / 'relief' / (c.name+'.npz')
    with np.load(path) as field:
        heights = field['height']
        pitch = float(field['step'])
    c.meta['reliefStepM'] = pitch
    radius = (len(heights)-1)*pitch/2
    atlas = composite(c)
    extent = radius*2
    c.meta['compositeExtentM'] = extent
    yy=(.5-y/extent)*atlas.shape[0]-.5
    xx=(.5+x/extent)*atlas.shape[1]-.5
    ground=np.dstack([map_coordinates(ch,[yy,xx],order=1)
                      for ch in atlas.transpose(2,0,1)])

    def at(image, u, v):
        return map_coordinates(image, [(v+radius)/pitch,(u+radius)/pitch],
                               order=1, mode='nearest')

    # Let the modeled earthworks meet the track. At medium range the DEM
    # includes the treetops. Lower it slightly in the planted woodland.
    coarse = gaussian_filter(heights, .89)
    nearby = at(coarse,x,y)
    detail = np.abs(heights-coarse)
    texture = gaussian_filter(detail,1.23)
    canopy = np.clip((at(texture,x,y)-.73)*2,0,1)
    near = nearby - (3+4*canopy)*smooth((370-gap)/184)
    blend = smooth((gap-32)/132)
    # Taper the tunnel created by a cut or fill towards the surrounding slope.
    bound = 1 + .42*np.maximum(0,gap-22)
    close = fallback + np.clip(near-fallback,-bound,bound)*blend

    def add_distance(vertices):
        # Do not extrapolate the course's profiles into the surrounding hills.
        # Join the TIN exactly to the boundary of the inner terrain grid.
        boundary = np.concatenate((vertices[0,:-1],vertices[:-1,-1],
                                   vertices[-1,:0:-1],vertices[:0:-1,0]))
        lo,hi = boundary[:,:2].min(0),boundary[:,:2].max(0)
        # Retain more samples near the camera and in areas of higher relief.
        # Each cell contributes a summit or valley according to its strongest
        # height deviation from the level of detail one octave coarser.
        size = len(heights)
        candidates=[np.mgrid[0:size:20,0:size:20].reshape(2,-1).T]
        for stride, dist in [(12,11500),(7,5400),(4,2700),(2,1400)]:
            n = size//stride
            deviation = heights-gaussian_filter(heights,stride*.64)
            score = np.abs(deviation)+.23*deviation
            cells = score[:n*stride,:n*stride].reshape(n,stride,n,stride)
            cells = cells.transpose(0,2,1,3).reshape(n*n,-1)
            sub = np.argmax(cells,axis=1)
            loc = np.arange(n*n)
            row = loc//n*stride+sub//stride
            col = loc%n*stride+sub%stride
            error = cells[loc, sub]
            world = np.stack([col,row],axis=1)*pitch-radius
            depth = np.linalg.norm(world-np.clip(world,lo,hi),axis=1)
            keep = (depth<dist)&(error>np.maximum(1.8, .0032*(depth+600)))
            candidates.append(np.column_stack([row[keep],col[keep]]))

        points = np.unique(np.vstack(candidates),axis=0)
        yy,xx = points.T
        xy = np.stack([xx,yy],axis=1)*pitch-radius
        keep = np.linalg.norm(xy-np.clip(xy,lo,hi),axis=1)>48
        yy=yy[keep];xx=xx[keep]
        z = .72*heights[yy,xx]+.28*coarse[yy,xx]
        xyz = np.concatenate((boundary,np.column_stack([xy[keep],z])))
        indices = Delaunay(xyz[:,:2]).simplices
        centroid = xyz[indices,:2].mean(axis=1)
        indices = indices[np.any((centroid<lo-.001)|(centroid>hi+.001),axis=1)]
        # Exclude any sliver inside the hole. Verify the seams after assembly.
        edges=np.sort(indices[:,[[0,1],[1,2],[2,0]]].reshape(-1,2),axis=1)
        border=edges[(edges<len(boundary)).all(1)]
        assert len(border)==len(boundary) and np.all(np.isin(border[:,1]-border[:,0],[1,len(boundary)-1]))

        lighting=json.loads((ROOT/'src'/'three'/'lighting.json').read_text())[c.id]
        azimuth, elevation = [radians(lighting[v]) for v in ('azimuth','elevation')]
        sun = np.array([cos(elevation)*cos(azimuth),-cos(elevation)*sin(azimuth),sin(elevation)])
        u,v,w = xyz.T
        # Mix fine and broad-scale slopes so important valleys retain their
        # shadow gradients even when only a few vertices cover the ridge.
        gy,gx = np.gradient(gaussian_filter(heights,1.7),pitch)
        norm = np.stack([-at(gx,u,v),-at(gy,u,v),np.ones(len(xyz))],axis=1)
        norm /= np.linalg.norm(norm,axis=1)[:,None]
        local = w - at(gaussian_filter(heights,7),u,v)
        relief = np.clip(.5 + local/54,.04,1)
        light = (.63+.51*np.maximum(0,norm@sun)) * (.63+.48*relief)
        tint = np.clip(np.array([[.98,.99,1.]])*light[:,None],0,1)
        mesh = bpy.data.meshes.new('Relief')
        mesh.from_pydata(xyz.tolist(),[],indices.tolist(),shade_flat=False)
        mesh.update()
        uv=xyz[indices.ravel(),:2]/extent+.5
        mesh.uv_layers.new(name='Annual').data.foreach_set('uv',uv.ravel().astype(np.float32))
        shade = np.column_stack([tint,np.ones(len(tint))]).astype(np.float32)
        layer = mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        layer.data.foreach_set('color_srgb',shade.ravel())
        material = bpy.data.materials.new('Relief')
        material.use_nodes=True
        tree=material.node_tree
        vertex=tree.nodes.new('ShaderNodeVertexColor');vertex.layer_name='Tint'
        shader=tree.nodes.get('Principled BSDF')
        tree.links.new(vertex.outputs['Color'],shader.inputs['Base Color'])
        shader.inputs['Roughness'].default_value=.94
        mesh.materials.append(material)
        ob=bpy.data.objects.new('Relief',mesh)
        bpy.context.collection.objects.link(ob)
        ob.parent=c.meta
        c.meta['reliefTriangles']=len(indices)
        print('Relief', c.name, len(indices),'triangles',len(boundary),'edge samples',
              'elevation range',round(float(w.min())),round(float(w.max())),flush=True)

    return close,add_distance,ground
