"""Shared Blender mesh tools. Coordinates in metres, X right, Y forward, Z up.
Each named empty is an animation pivot. Mesh data stays local to its parent.
"""
import bpy,bmesh,math,os,sys
from math import pi,sin,cos,sqrt,atan2,exp,radians
from mathutils import Vector,Matrix,Euler
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
V=Vector
TAU=pi*2
I=Matrix.Identity(4)
parts={}; mats={}; nodes={}; role=None
def color(s):
    def lin(x):return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    return tuple(lin(int(s[i:i+2],16)/255) for i in (0,2,4))+(1,)
def mat(key,rgb,metal=.0,rough=.43,glow=0,coat=0):
    m=bpy.data.materials.new(key);m.use_nodes=True;m.diffuse_color=color(rgb);m.metallic=metal;m.roughness=rough
    b=m.node_tree.nodes.get('Principled BSDF').inputs
    b['Base Color'].default_value=m.diffuse_color
    b['Metallic'].default_value=metal;b['Roughness'].default_value=rough
    if glow:b['Emission Color'].default_value=m.diffuse_color;b['Emission Strength'].default_value=glow
    if coat:b['Coat Weight'].default_value=coat;b['Coat Roughness'].default_value=.16
    mats[key]=m;return key
def begin():
    global role
    bpy.ops.wm.read_factory_settings(use_empty=True);parts.clear();nodes.clear();mats.clear();role=None
    bpy.context.scene.unit_settings.system='METRIC'
def use(key,loc=(0,0,0),parent=None,rot=(0,0,0)):
    global role
    role=key
    if key in nodes:return nodes[key]
    p=bpy.data.objects.new(key,None);bpy.context.collection.objects.link(p)
    p.empty_display_size=.05;p.empty_display_type='PLAIN_AXES'
    if parent:p.parent=nodes[parent]
    p.location=loc;p.rotation_euler=rot;nodes[key]=p;return p
def mesh(v,f,m,smooth=True,bevel=0,segments=3,orient=False):
    if not v or not f:return
    vs,fs,shade=parts.setdefault((role,m),([],[],[]))
    off=len(vs)
    if bevel or orient:
        b=bmesh.new()
        for p in v:b.verts.new(p)
        b.verts.ensure_lookup_table()
        for ids in f:
            b.faces.new([b.verts[j] for j in ids])
        bmesh.ops.recalc_face_normals(b,faces=list(b.faces))
        if bevel:
            bmesh.ops.bevel(b,geom=list(b.edges),offset=bevel,segments=segments,affect='EDGES',profile=.5,clamp_overlap=True)
        b.verts.index_update()
        vs.extend(tuple(a.co) for a in b.verts)
        fs.extend(tuple(off+a.index for a in face.verts) for face in b.faces)
        shade.extend([smooth]*len(b.faces))
        b.free()
    else:
        vs.extend(tuple(a) for a in v)
        fs.extend(tuple(off+i for i in ids) for ids in f)
        shade.extend([smooth]*len(f))
def flush():
    for (key,m),(v,f,s) in list(parts.items()):
        data=bpy.data.meshes.new(key+'-'+m)
        data.from_pydata(v,[],f);data.materials.append(mats[m])
        data.polygons.foreach_set('use_smooth',s);data.update()
        if m in ['Carbon','Leather','Alcantara','Tyre','Knit','Suede','Cuff','Piping']:
            # Per-face dominant plane UVs preserve millimetre scale on the
            # sculpted wheel, dash and gloves. Baking avoids unwrapping in JS.
            import numpy as np
            xyz=np.asarray(v,dtype=np.float32)
            idx=np.empty(len(data.loops),dtype=np.int32)
            data.loops.foreach_get('vertex_index',idx)
            normal=np.empty(len(data.polygons)*3,dtype=np.float32)
            data.polygons.foreach_get('normal',normal)
            sizes=np.empty(len(data.polygons),dtype=np.int32)
            data.polygons.foreach_get('loop_total',sizes)
            if m=='Tyre':
                # Each wheel is authored at its own axle origin. Split the
                # rolling seam on face corners so the last quad interpolates
                # to U=1 and never traverses the rest of the atlas.
                x,y,z=xyz[idx].T
                r=np.hypot(y,z)
                a=np.arctan2(z,y)/TAU % 1
                first=np.cumsum(sizes)-sizes
                seam=np.maximum.reduceat(a,first)-np.minimum.reduceat(a,first)>.5
                a+=np.repeat(seam,sizes)&(a<.5)
                b=.5+.318*x/np.max(np.abs(x))+.175*np.sign(x)*np.clip((r.max()-r)/.114,0,1)
                uv=np.stack([a,b],axis=-1)
                data.uv_layers.new(name='Rolling surface').data.foreach_set('uv',uv.ravel())
            else:
                q=np.repeat(np.argmax(np.abs(normal.reshape((-1,3))),axis=1),sizes)
                a=xyz[idx,(q+1)%3];b=xyz[idx,(q+2)%3]
                uv=np.stack([a*.87+b*.50,b*.87-a*.50],axis=-1) / (.070 if m=='Carbon' else .039)
                data.uv_layers.new(name='Millimetre').data.foreach_set('uv',uv.ravel())
        if m=='RimMotion':
            # The Blender UV convention has its vertical origin at the
            # bottom. glTF inverts V when exporting the width channel.
            bands=nodes[key]['sectors']
            uv=data.uv_layers.new(name='Spoke coverage')
            for loop in data.loops:
                j=2*(loop.vertex_index//96)
                uv.data[loop.index].uv=(bands[j],1-bands[j+1])
        o=bpy.data.objects.new(data.name,data);bpy.context.collection.objects.link(o)
        if m=='RimMotion':o.hide_render=True;o.hide_viewport=True
        o.parent=nodes[key]
        if len(v) and any(s):
            data.set_sharp_from_angle(angle=radians(43))
    parts.clear()
def rotv(a,r):
    if not r:return a
    return (Euler(r).to_matrix() if isinstance(r,tuple) else r)@V(a)
def block(p,d,m,r=None,b=.003,k=3):
    x,y,z=[t/2 for t in d]
    v=[V(p)+V(rotv((i*x,j*y,l*z),r)) for l in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    f=[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
    mesh(v,f,m,False,min(b,min(d)*.38),k)
def grid(rows,m,loop=False,end=False,reverse=False,smooth=True):
    n=len(rows[0]);k=len(rows);f=[]
    for t in range(k-1):
        for j in range(n if loop else n-1):
            a=t*n+j;b=t*n+(j+1)%n
            f.append((a,b,b+n,a+n))
    if end:
        f.extend([tuple(range(n-1,-1,-1)),tuple(range(n*(k-1),n*k))])
    if reverse:f=[a[::-1] for a in f]
    mesh([p for row in rows for p in row],f,m,smooth)
def remap(z,a,b):return max(0,min(1,(z-a)/(b-a)))
def mix(a,b,t):return a+(b-a)*t
def smooth(t):return t*t*(3-2*t)
def sgn(x,p):return math.copysign(abs(x)**p,x)
def spline(points,n=5,closed=False):
    pts=[list(p) for p in points];N=len(pts);out=[]
    for i in range(N if closed else N-1):
        a,b,c,d=[pts[k%N if closed else min(max(k,0),N-1)] for k in range(i-1,i+3)]
        for j in range(n):
            t=j/n
            out.append(tuple(B+.5*t*((C-A)+t*((2*A-5*B+4*C-D)+t*(-A+3*B-3*C+D))) for A,B,C,D in zip(a,b,c,d)))
    out.append(tuple(pts[0 if closed else -1]));return out
def tube(points,r,m,N=12,n=1,loop=False,aspect=1):
    path=spline(points,n,loop) if n>1 or loop else points
    rows=[];axis=None
    for j,P in enumerate(path):
        p=V(P[:3]);rad=P[3] if len(P)>3 else r
        tangent=(V(path[min(j+1,len(path)-1)][:3])-V(path[max(j-1,0)][:3])).normalized()
        if axis is None:axis=V((0,0,1)) if abs(tangent.z)<.95 else V((1,0,0))
        side=tangent.cross(axis).normalized();axis=side.cross(tangent).normalized()
        rows.append([p+rad*(axis*cos(TAU*i/N)+side*sin(TAU*i/N)*aspect) for i in range(N)])
    grid(rows,m,True,not loop)
def rod(a,b,r,m,N=12):tube([a,b],r,m,N)
def ell(p,d,m,r=None,n=24,k=14,power=1):
    rows=[]
    for i in range(k+1):
        t=pi*(i/k-.5)*.9998
        rows.append([V(p)+V(rotv((d[0]*sgn(cos(TAU*j/n)*cos(t),power),d[1]*sgn(sin(TAU*j/n)*cos(t),power),d[2]*sgn(sin(t),power)),r)) for j in range(n)])
    grid(rows,m,True,True)
def lathe(p,profile,m,N=64,axis='x',full=True,angle=TAU,start=0):
    rows=[]
    for x,r in profile:
        a=[]
        for i in range(N if full else N+1):
            t=start+angle*i/N
            dx,dy,dz=(x,r*cos(t),r*sin(t)) if axis=='x' else ((r*cos(t),x,-r*sin(t)) if axis=='y' else (r*cos(t),r*sin(t),x))
            a.append(V(p)+V((dx,dy,dz)))
        rows.append(a)
    grid(rows,m,full,False)
def ring(p,r,t,m,N=48,k=9,axis='x'):
    lathe(p,[(t*sin(TAU*j/k),r+t*cos(TAU*j/k)) for j in range(k+1)],m,N,axis)
def disk(p,r,h,m,N=24,axis='x'):
    lathe(p,[(-h/2,.00001),(-h/2,r*.95),(-h*.36,r),(h*.36,r),(h/2,r*.95),(h/2,.00001)],m,N,axis)
def skin(sections,m,N=36,k=5,power=.65,shape=None):
    # Controlled superelliptic cross sections (y, center X, center Z, half width, half height).
    rows=[]
    for y,x,z,w,h in spline(sections,k):
        rows.append([(x+w*sgn(cos(TAU*j/N),power),y,z+h*sgn(sin(TAU*j/N),power)) for j in range(N)])
    if shape:rows=[[shape(*p) for p in row] for row in rows]
    grid(rows,m,True,True,sections[-1][0]>sections[0][0])
def ribbon(points,width,m,offset=(0,0,1),k=5):
    path=spline(points,k);rows=[]
    for i,p in enumerate(path):
        a=V(path[max(i-1,0)][:3]);b=V(path[min(i+1,len(path)-1)][:3])
        q=V(offset).cross(b-a).normalized()*(p[3] if len(p)>3 else width)*.5
        rows.append([V(p[:3])+q,V(p[:3])-q])
    grid(rows,m)
def label(s,p,h,m,rot=(pi/2,0,0),w=1,project=None):
    font=bpy.data.curves.new('Mark','FONT');font.body=s;font.size=h;font.align_x='CENTER';font.align_y='CENTER'
    font.resolution_u=2;font.shear=.12
    if not hasattr(label,'font') or label.font.name not in bpy.data.fonts:
        label.font=bpy.data.fonts.load('/usr/share/fonts/truetype/liberation/LiberationSans-BoldItalic.ttf')
    font.font=label.font
    ob=bpy.data.objects.new('type',font);bpy.context.collection.objects.link(ob)
    data=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    points=[V(p)+V(rotv((a.co.x*w,a.co.y,a.co.z),rot)) for a in data.vertices]
    if project:points=[project(pt) for pt in points]
    mesh(points,[tuple(f.vertices) for f in data.polygons],m,False)
    bpy.data.objects.remove(ob,do_unlink=True);bpy.data.meshes.remove(data);bpy.data.curves.remove(font)
def link_pairs(profile):
    """Use Blender data links for physically identical parts. Preserve all
    animation pivots, tyre lettering and relative morph-key values in glTF."""
    def reuse(ob,part,reflect):
        key=part+'-'+ob.active_material.name
        master=bpy.data.objects[key]
        assert len(ob.data.vertices)==len(master.data.vertices),key
        assert len(ob.data.polygons)==len(master.data.polygons),key
        ob.data=master.data
        if reflect:ob.scale.x=-1
    for ob in nodes['HandL'].children:reuse(ob,'HandR',True)
    for ob in nodes['SleeveL'].children:reuse(ob,'SleeveR',False)
    for ob in nodes['UpperArmL'].children:reuse(ob,'UpperArmR',False)
    # The single seater uses wider rear tyres. Sidewall type needs separate
    # left and right glyphs. The other wheel finishes can be mirrored.
    for axle in ('front','rear'):
        masterAxle='front' if profile=='momentumFWD' else axle
        for side in ('left','right'):
            pivot=axle+'-'+side+'-wheel'
            for ob in nodes[pivot].children:
                mat=ob.active_material.name
                masterSide=side if mat in ('Ceramic','Sidewall') else 'right'
                source=masterAxle+'-'+masterSide+'-wheel'
                if pivot!=source:reuse(ob,source,mat!='Tyre' and masterSide!=side)

def export(name,blend=True,rig=None):
    flush()
    if rig:rig()
    from occlusion import bake_vehicle
    bake_vehicle()
    link_pairs(name)
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'models'/(name+'.blend')),compress=True)
    # Keep the swept surface hidden when editing and rendering. The glTF
    # exporter needs an evaluated world matrix to recover the local axle
    # transform and the negative scale on left-hand linked instances.
    for ob in bpy.data.objects:
        if ob.name.endswith('-RimMotion'):
            ob.hide_viewport=False
            ob.hide_render=False
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'qa'/(name+'.glb')),export_format='GLB',export_yup=True,export_texcoords=True,export_vertex_color='ACTIVE',export_cameras=False,export_animations=False,export_extras=True,export_apply=True)
