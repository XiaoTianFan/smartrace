"""Open every shipped source in Blender and validate its links and cameras.
Run at repository root with blender -b --python-exit-code 2 -P tools/blender/check_scenes.py
"""
from pathlib import Path
import bpy as b
import json, math
import numpy as np
root=Path(__file__).resolve().parents[2]
catalog=json.loads((root/'src'/'data'/'optimized-setups.json').read_text())['records']
def files(folder,field,webfolder):
    expected=set(row[field] for row in catalog)
    assert {p.stem for p in folder.glob('*.blend')}==expected,folder
    web=root/'public'/'drive'/webfolder
    assert {p.stem for p in web.glob('*.glb')}==expected,web
    for item in sorted(expected):
        b.ops.wm.open_mainfile(filepath=str(folder/(item+'.blend')),load_ui=False)
        yield item

count=0
sources=0
for name in files(root/'models','vehicleId','models'):
    frame=b.data.objects['Frame']
    assert name==frame['profile']
    assert len(b.data.scenes)==3
    assert len(b.data.cameras)==6
    assert len(frame['arm'])==9 and all(math.isfinite(t) for t in frame['arm'])
    x,h,aft,fov,tilt,pan,clip=frame['onboard']
    assert x == pan == 0
    if name=='aeroFormula':
        for part in ('HaloArch','HaloPost'):
            assert len(b.data.objects[part].children)>0
        hinge=b.data.objects['RearFlap']
        assert hinge.parent==frame and tuple(hinge.rotation_euler)==(0,0,0)
        assert tuple(hinge['axis'])==(1,0,0) and 0<hinge['travelRad']<math.pi/2
        assert {o.active_material.name for o in hinge.children}=={'Lacquer','Flash','Pin'}
    else:
        assert 'RearFlap' not in b.data.objects
    for scene in b.data.scenes:
        assert scene.camera is not None
        assert len(scene.objects)>60
        assert all(math.isfinite(v) for v in scene.camera.location)
        layers=scene.view_layers[0].layer_collection.children
        role=scene.name.split(' / ')[-1].strip()
        assert role in ['Studio','Driver','Onboard']
        assert layers['Driver and harness'].exclude==(role=='Driver')
        assert layers['Onboard detail'].exclude==(role=='Studio')
        assert layers['Exterior detail'].exclude==(role!='Studio')
        if role=='Onboard':
            assert all(abs(t-p)<1e-6 for t,p in zip(scene.camera.location,(x,-aft,h)))
            assert abs(scene.camera.data.clip_start-clip)<1e-6
            assert abs(math.degrees(2*math.atan(36*9/32/scene.camera.data.lens))-fov)<1e-4
    for ob in ('Seat','Helmet','UpperArmL','UpperArmR'):
        assert ob in b.data.objects
    for ob in ['Steering','Column','RimOutside','LCD','Gloves','HandL','HandR','SleeveL','SleeveR','Coachwork','Exterior','Interior']:
        assert ob in b.data.objects,ob
    lcd=b.data.objects['LCD']
    assert lcd.parent.name==('Steering' if name=='aeroFormula' else 'DashLeds')
    if name!='aeroFormula':
        assert lcd.parent.parent.name=='Interior'
        assert all(abs(a-v*lcd.scale.x)<.00001 for a,v in zip(lcd.parent['panel'],(.070,.0425)))
    for axle in ('front-left','front-right','rear-left','rear-right'):
        wheel=b.data.objects[axle+'-wheel']
        assert b.data.objects[wheel.name+'-Sidewall'].parent==wheel
        motion=b.data.objects.get(wheel.name+'-RimMotion')
        if name=='aeroFormula':
            assert motion is None
        else:
            assert motion.parent==wheel and motion.hide_render and motion.hide_viewport
            assert motion.data.uv_layers.get('Spoke coverage')
            assert (motion.scale.x<0)==axle.endswith('left')
    for side in ['L','R']:
        sleeve=b.data.objects['Sleeve'+side]
        assert len(sleeve['wrist'])==3 and sleeve['length']>0
        for part in b.data.objects['Hand'+side].children:
            assert part.data.shape_keys.key_blocks.get('Release')
    for material in ['Flash','Lacquer','Pin','Carbon','Leather','Tyre','Knit','Piping','Suede','Cuff']:
        assert b.data.materials[material].users>0,material
    rubber=b.data.materials['Tyre']
    assert any(n.type=='TEX_IMAGE' and n.image.packed_file for n in rubber.node_tree.nodes)
    assert name=='aeroFormula' or b.data.materials['Window'].users
    sources+=1
    print('Validated',name,'three scenes, six cameras',flush=True)

for name in files(root/'models'/'circuits','trackId','circuits'):
    scene=b.context.scene
    assert scene.camera and scene.world and scene.world.use_nodes
    assert b.data.objects['Circuit']['layout']==name
    assert len(b.data.cameras)>=4
    assert scene.camera.name.startswith('00a')
    for cam in [o for o in scene.objects if o.type=='CAMERA']:
        assert all(math.isfinite(v) for v in [*cam.location,*cam.rotation_euler])
        if cam.name.startswith('00b'):
            assert cam.data.type=='ORTHO'
        else:
            assert 0<=cam['station_m']<b.data.objects['Circuit']['lengthM']
    assert b.data.objects['Drive'].data.uv_layers.get('UV1')
    # One ribbon joins the road and apron. Check the separate panel
    # coordinates and the triangular ends introduced at each saw cut.
    paint=b.data.objects['Paint'].data
    uv=np.empty(2*len(paint.loops),dtype=np.float32)
    paint.uv_layers['UV1'].data.foreach_get('uv',uv)
    assert np.isfinite(uv).all() and uv.min()>=0 and uv.max()<=1,name
    assert np.count_nonzero(uv[::2]>.1)>200,name
    areas=np.empty(len(paint.polygons),dtype=np.float32)
    counts=np.empty(len(areas),dtype=np.int32)
    paint.polygons.foreach_get('area',areas)
    paint.polygons.foreach_get('loop_total',counts)
    assert counts.min()==3 and counts.max()==4 and areas.min()>0,(name,areas.min())
    print('Kerb faces',name,len(areas),int((counts==3).sum()),'triangular ends',flush=True)
    assert b.data.objects['Tree lines'].data.uv_layers.get('UV0')
    images=[tex for tex in b.data.images if tex.source=='FILE' and tex.filepath]
    assert len(images)>=10
    for tex in images:
        p=Path(b.path.abspath(tex.filepath)).resolve()
        assert tex.filepath.startswith('//../../public/drive/'),tex.filepath
        assert p.is_file() and p.is_relative_to(root/'public'/'drive'),p
    sources+=1
    count+=len(b.data.cameras)
    print('Validated',name,len(images),'images',len(b.data.cameras),'cameras',flush=True)
b.ops.wm.open_mainfile(filepath=str(root/'models'/'scenery'/'Safety.blend'),load_ui=False)
for key in ('rail','tyrestack','pads'):
    camera=b.data.objects[key]
    assert camera.type=='CAMERA' and camera.data.type=='ORTHO'
    assert abs(camera.data.ortho_scale-4.08)<1e-5
    assert (root/'public'/'drive'/(key+'.webp')).is_file()
sources+=1
print('Ready',sources,'sources,',count,'circuit cameras',flush=True)
