"""Bake the drivable sections, grandstand occupancy and early reflection paths.
Run in background Blender after guides.ts. All signs are for the forward lap.
"""
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).parent))
from road import Circuit, ROOT, blurred, between
from structures import structures, glyphs


def smooth(values, sigma):
    return gaussian_filter1d(values, sigma=sigma, mode="wrap")


def tread():
    """A tyre covers several texels. Average over 25 cm of tread and
    2.6 m of travel. Blender returns the bottom row first, as in the GL UVs."""
    image = bpy.data.images.load(str(ROOT/'public'/'drive'/'rubber.png'))
    image.colorspace_settings.name = 'Non-Color'
    assert tuple(image.size) == (384, 512)
    pixels = np.empty(4*384*512, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    deposit = (1-pixels.reshape(512,384,4)[:,:,0]).clip(0,.74)
    patch = deposit.reshape(32,16,48,8).mean(axis=(1,3))
    assert .22 < patch.max() < .75 and patch.min() < .1
    return np.rint(patch*255).astype('u1').tobytes()


def audience(c):
    """Use occupied risers after footprint clipping. The nearest point of
    each seating bay contributes to both ears and fades beyond 125 m."""
    left = np.zeros(c.n)
    right = np.zeros(c.n)
    for (material, zone, *_), chunks in c.builder.chunks.items():
        if material != 'Crowd':
            continue
        rows = np.concatenate([item[0] for item in chunks]).mean(axis=1)
        distance, index = cKDTree(rows).query(c.path)
        pan = np.einsum('ij,ij->i', rows[index]-c.path, c.normal)
        pan = np.clip(pan/np.maximum(distance, 1), -1, 1)
        power = np.maximum(0, (1/(1+(distance/32)**2)-.06)/.94)
        left += power*(.58+.42*pan)
        right += power*(.58-.42*pan)
    return {1: np.sqrt(smooth(left, 5).clip(0, 1)), -1: np.sqrt(smooth(right, 5).clip(0, 1))}


def export(path):
    c = Circuit(path.stem)
    # Circuit starts a new Blender file, invalidating the loaded font.
    if hasattr(glyphs, 'font'):
        del glyphs.font
    glyphs.cache_clear()
    c.road()
    structures(c)
    if c.region:
        from landmarks import landmarks
        landmarks(c)
    crowd = audience(c)
    overhead = np.zeros(c.n)
    for gate in [c.grid+38, *c.a.bridges]:
        if c.id == 'jarama' and gate > c.L-78:
            continue
        dx = (c.s-gate+c.L/2) % c.L-c.L/2
        overhead = np.maximum(overhead, np.exp(-.5*(dx/5.5)**2))

    if hasattr(c.region, 'overhead'):
        overhead = np.maximum(overhead, c.region.overhead(c))
    if c.id == 'suzuka':
        overhead = np.maximum(overhead, between(c.s,2544,2575,6))

    # Header + tyre map + 34 bytes per section. Same spacing as the collision deck,
    # including the one-metre seam on odd-length station grids.
    rows = np.zeros(c.n, dtype=[
        ('position', '<f4', 2), ('normal', '<i2', 2),
        *[(side, [('edge', '<u2'), ('kerb', 'u1'), ('paved', 'u1'),
                  ('stones', 'u1'), ('rib', 'u1'), ('wall', '<u2'),
                  ('stands', 'u1'), ('bounce', 'u1')]) for side in ['left','right']],
        ('groove','<i2')])
    assert rows.itemsize == 34 and c.n == (len(c.all)+1)//2
    rows['groove'] = np.rint(1000*blurred(c.raw[:,8],5))
    rows['position'] = c.xy
    rows['normal'] = np.rint(32767*c.normal[:,:2])
    for hand, side in [(1, 'left'), (-1, 'right')]:
        section, dst = c.away[hand], rows[side]
        edge = c.edges[hand]
        panels = section['bands']
        kerb = panels['kerb']
        paved = panels['apron']+panels['paving']
        rib = np.select([panels['profile']=='raised', panels['profile']=='recessed'], [1, -1], default=.3)
        wall = abs(section['end'])
        pit = section['pit']
        _, a, b = c.a.pit
        # road.pitwall() sets a continuous inner concrete face here.
        inner = (c.start>a-18)&(c.start<b+16)&(pit>.97)
        wall = np.where(inner, edge+1.53, wall)
        hard = .13+.28*pit+.3*crowd[hand]+.32*overhead+.07*(c.a.rails=='oval')
        dst['edge'] = np.rint(edge*100)
        dst['kerb'] = np.rint(kerb*100).clip(0, 255)
        dst['paved'] = np.rint(paved*5).clip(0, 255)
        dst['stones'] = np.rint(panels['gravel']*5).clip(0, 255)
        dst['rib'] = np.rint(128+rib*np.maximum(0,panels['crest']-.002)*1800).clip(1,255)
        dst['wall'] = np.rint(smooth(wall, 1.6)*100)
        dst['stands'] = np.rint(crowd[hand]*255)
        dst['bounce'] = np.rint(hard.clip(0,1)*255)
        assert (wall>=edge).all() and np.isfinite(wall).all()
    folder = ROOT/'public'/'drive'/'acoustics'
    folder.mkdir(exist_ok=True)
    size=(folder/(path.stem+'.srf')).write_bytes(
        struct.pack('<4sIIfI', b'SRF2', c.n, len(c.all), c.L, round(c.L/83))+footprint+rows.tobytes())
    print(path.stem, c.n, 'sections', size, 'bytes, peak stands',
          *(round(max(crowd[side]), 2) for side in [1,-1]),flush=True)


footprint=tread()
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for path in sorted((ROOT/'qa'/'guides').glob('*.json')):
    if not only or path.stem in only:
        export(path)
