"""Check the shipped floodlight atlases against the solver road, including verges.

Run node --import tsx scripts/pace-input.ts before this command. This is a
dimensionless lighting contrast check. It does not measure lux or exposure.
"""
from pathlib import Path
import csv
import json
import sys

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ATLAS = json.loads((ROOT / 'src/three/sunlight.json').read_bytes())
SAMPLES = np.linspace(-1, 1, 9)


def channels(track, entry, road):
    """Bilinear lookup at 1 m stations on nine paths, from right edge to left."""
    with Image.open(ROOT / f'public/drive/light/{track}.webp') as img:
        assert img.size == (entry['width'], entry['height'])
        rgb = np.asarray(img.convert('RGB'))
    offset = np.where(SAMPLES >= 0, road[:, 4:5], road[:, 5:6]) * SAMPLES
    xy = road[:, None, 1:3] + road[:, None, 7:9] * offset[..., None]
    uv = (xy - entry['origin']) / entry['step'] - .5
    i = np.floor(uv).astype(int)
    x, y = np.moveaxis(i, -1, 0)
    assert x.min() >= 0 and y.min() >= 0 and x.max()+1 < rgb.shape[1] and y.max()+1 < rgb.shape[0]
    tx, ty = np.moveaxis(uv - i, -1, 0)[..., None]
    here = (1 - tx)*rgb[y, x] + tx*rgb[y, x+1]
    below = (1 - tx)*rgb[y+1, x] + tx*rgb[y+1, x+1]
    return np.moveaxis(((1 - ty)*here + ty*below)/255., -1, 0)


def check(track, entry):
    data = json.loads((ROOT / f'qa/pace/roads/{track}-forward-road.json').read_bytes())
    road = np.array(data['road'])
    assert data['track'] == track and len(road) >= data['length'] - 1
    red, direct, sky = channels(track, entry, road)
    t = np.clip((red - .02)/.98, 0., 1.)
    beam = t*t*(3. - 2.*t)
    # As in groundLight.ts and daylight.ts, substituting a matte horizontal
    # receiver. Report key and diffuse separately as well as a 74/26 mix.
    key = (1. - .94*.46*direct)*(.17 + .99*beam)
    fill = (1. - .78*np.maximum(0., sky-.018))*(.49 + .55*beam)
    light = .74*key + .26*fill
    i, j = np.unravel_index(light.argmin(), light.shape)
    row = [track, entry['floodlights'], light.size, round(road[i, 0], 1), SAMPLES[j],
           *[round(float(v), 4) for v in (key.min(), fill.min(), light.min(),
                                          np.percentile(light, 5), np.median(light), light.max())]]
    # Losing both direct and diffuse terms for four consecutive metres makes
    # a dark band across a car. Join the start and finish for this check.
    dark = light < .35
    if np.logical_and.reduce([np.roll(dark, k, axis=0) for k in range(4)]).any():
        raise ValueError(f'Check raceway lighting near {row[3]} m at {track} ({row[4]} across)')
    return row


if __name__ == '__main__':
    rows = [check(track, entry) for track, entry in ATLAS.items() if 'floodlights' in entry]
    assert len(rows) == 5
    writer = csv.writer(sys.stdout, lineterminator='\n')
    writer.writerow(['track', 'fixtures', 'samples', 'dimmestM', 'dimmestLane', 'minKey', 'minFill',
                     'minMix', 'p05Mix', 'medianMix', 'maxMix'])
    writer.writerows(rows)
