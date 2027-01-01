"""Blender mesh authoring for large static batches. Metres, east / north / up.
In the GLB, COLOR_0 stores the separate paint and weathering of each face.
In Blender, UV0 is for PBR textures. UV1 indexes rubber relative to a dry line
or the local kerb panel. pack.mjs validates and removes derivable planar UV0s.
"""
from pathlib import Path
import numpy as np
import bpy
from math import pi, sin, cos, sqrt
from functools import lru_cache
from collections import defaultdict

ROOT=Path(__file__).resolve().parents[2]
up=np.array([0.,0.,1.])
@lru_cache(maxsize=256)
def rgb(x):
    return np.array([int(x[i:i+2],16)/255 for i in (0,2,4)],dtype=np.float32)

def many(c,n):
    if isinstance(c,str):c=rgb(c)
    return np.broadcast_to(c,(n,3))
def gridxy(x,y):
    return np.stack(np.broadcast_arrays(x,y),-1)

class Builder:
    def __init__(self,name):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.name=name
        self.chunks=defaultdict(list)
        self.instances=defaultdict(list)
        self.pieces=defaultdict(list)
        self.master=bpy.data.objects.new('Circuit',None)
        bpy.context.collection.objects.link(self.master)
        self.master['layout']=name
        self.total=0
    def add(self,mat,quads,shade='ffffff',uv=None,detail=None,zone=0):
        xyz=np.asarray(quads,dtype=np.float32).reshape((-1,4,3))
        n=len(xyz)
        if not n:return
        color=np.asarray(rgb(shade) if isinstance(shade,str) else shade,dtype=np.float32)
        if color.ndim==2:color=color[:,None,:]
        rgba=np.ones((n,4,4),np.float32)
        rgba[:,:,:3]=color
        if uv is not None:uv=np.array(np.broadcast_to(uv,(n,4,2)),np.float32)
        if detail is not None:detail=np.array(np.broadcast_to(detail,(n,4,2)),np.float32)
        self.chunks[(mat,zone,uv is not None,detail is not None)].append((xyz,rgba,uv,detail))
    def quad(self,zone,mat,color,a,b,c,d):
        self.pieces[mat,zone].append(((a,b,c,d),rgb(color) if isinstance(color,str) else color))
    def solid(self,zone,mat,color,p,x,y,z):
        # x, y, z are oriented half axes.
        a=p-x-y-z;b=p+x-y-z;c=p+x+y-z;d=p-x+y-z;k=z+z
        self.quad(zone,mat,color,a,d,c,b)
        self.quad(zone,mat,color,a+k,b+k,c+k,d+k)
        for u,v in [(a,b),(b,c),(c,d),(d,a)]:self.quad(zone,mat,color,u,v,v+k,u+k)
    def tube(self,zone,mat,color,a,b,r,n=6):
        t=b-a;t/=max(.000001,np.linalg.norm(t))
        ref=up if abs(t[2])<.999 else np.array([1.,0.,0.])
        x=np.cross(t,ref);x*=r/max(.000001,np.linalg.norm(x))
        y=np.cross(t,x);prev=x
        for i in range(1,n+1):
            u=i*2*pi/n;q=cos(u)*x+sin(u)*y
            self.quad(zone,mat,color,a+prev,a+q,b+q,b+prev)
            prev=q
    def emit(self):
        for (mat,zone),values in self.pieces.items():
            q,c=zip(*values);self.add(mat,q,c,zone=zone)
        self.pieces.clear()
        for (key,zone,uv,uv1),chunks in self.chunks.items():
            name=key+('-'+str(zone) if zone else '')
            mesh=bpy.data.meshes.new(name)
            xyz=np.concatenate([x[0] for x in chunks])
            if not np.isfinite(xyz).all():raise ValueError(name+' nonfinite vertices')
            # Keep only quads with nonzero area. Coincident ends form a triangle.
            area=np.linalg.norm(np.cross(xyz[:,2]-xyz[:,0],xyz[:,3]-xyz[:,1]),axis=1)
            keep=area>.000003;xyz=xyz[keep]
            if not len(xyz):continue
            if key in ('Drive','Runoff','Paint','Pasture','Stones','Ground','Concrete','Rubber'):
                down=(np.cross(xyz[:,2]-xyz[:,0],xyz[:,3]-xyz[:,1])[:,2]<0)
            else:down=np.zeros(len(xyz),dtype=bool)
            xyz[down]=xyz[down,::-1]
            # Shoulders and crowned asphalt share transition fans. Collapse
            # coincident edge endpoints before normal and AO evaluation so
            # each wedge has one valid triangle instead of a collapsed quad.
            n=len(xyz)
            if key in ('Paint','Drive'):
                corners=(xyz!=np.roll(xyz,1,axis=1)).any(axis=2)
                lengths=corners.sum(1)
                if lengths.min()<3:raise ValueError('Invalid '+key+' face on '+self.name)
                starts=np.cumsum(lengths,dtype=np.int32)-lengths.astype(np.int32)
                size=int(lengths.sum())
            else:
                corners=slice(None)
                starts=np.arange(0,4*n,4,dtype=np.int32)
                size=4*n
            self.total+=size-2*n
            # Bulk assignment is much faster than bpy operators per polygon.
            mesh.vertices.add(size)
            mesh.vertices.foreach_set('co',xyz[corners].ravel())
            mesh.loops.add(size)
            mesh.loops.foreach_set('vertex_index',np.arange(size,dtype=np.int32))
            mesh.polygons.add(n)
            mesh.polygons.foreach_set('loop_start',starts)
            mesh.update(calc_edges=True)
            colors=np.clip(np.concatenate([x[1] for x in chunks])[keep],0,1)
            colors[down]=colors[down,::-1]
            mesh.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT').data.foreach_set('color_srgb',colors[corners].ravel())
            for i,active in enumerate([uv,uv1]):
                if active:
                    texels=np.concatenate([x[i+2] for x in chunks])[keep]
                    texels[down]=texels[down,::-1]
                    mesh.uv_layers.new(name='UV'+str(i)).data.foreach_set('uv',texels[corners].ravel())
            material=bpy.data.materials.get(key)
            if material is None:
                material=bpy.data.materials.new(key)
                material.diffuse_color=(1,1,1,1)
                material.use_nodes=True;tree=material.node_tree
                p=tree.nodes.get('Principled BSDF')
                p.inputs['Roughness'].default_value=.86
                col=tree.nodes.new('ShaderNodeVertexColor');col.layer_name='Tint'
                tree.links.new(col.outputs['Color'],p.inputs['Base Color'])
            mesh.materials.append(material)
            for origin,angle,scale in self.instances.get(zone,[((0,0,0),0,(1,1,1))]):
                ob=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(ob)
                ob.parent=self.master
                ob.location=origin;ob.rotation_euler.z=angle;ob.scale=scale
            chunks.clear()
    def export(self,save=False):
        self.emit()
        import sys
        sys.path.insert(0,str(ROOT/'tools'/'blender'))
        from occlusion import bake_venue
        bake_venue()
        if save:bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'qa'/(self.name+'.blend')),compress=True)
        bpy.ops.export_scene.gltf(filepath=str(ROOT/'qa'/(self.name+'.glb')),export_format='GLB',
            export_yup=True,export_texcoords=True,export_vertex_color='ACTIVE',
            export_animations=False,export_extras=True,export_apply=True)
        print('Authored',self.name,self.total,'triangles',flush=True)
