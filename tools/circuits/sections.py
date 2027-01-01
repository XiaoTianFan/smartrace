"""Measure the physical sections used by road.py after the layout overrides.

Run in a fresh Blender batch process after generating the station guides. No
assets are written. The CSV and per-layout Markdown belong in the repository.
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from road import Circuit, ROOT

DEST = ROOT / 'docs' / 'reference'
BANDS = ('kerb', 'apron', 'paving', 'gravel', 'margin')
SIDE = {1: 'left', -1: 'right'}
SITE = 'https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula'


def color(value):
    return '#' + ''.join(f'{round(channel * 255):02X}' for channel in value)


def measure(circuit, track):
    circuit.road()
    headings = {turn['id']: turn['label'] for turn in track['corners']}
    assert set(headings) == {turn[0] for turn in circuit.turns}
    for data in circuit.away.values():
        layers = np.array([data['bands'][name] for name in BANDS])
        assert np.isfinite(layers).all() and layers.min() >= -1e-6, (circuit.name, layers.min())
        np.testing.assert_allclose(layers.sum(0), data['width'], atol=1e-6, rtol=0)
    rows, table = [], []
    for tag, hand, start, apex, end in circuit.turns:
        data = {}
        for phase, station in zip(('entry', 'apex', 'exit'), (start, apex, end)):
            i = circuit.pt(station)
            for sign in (1, -1):
                section = circuit.away[sign]
                bands = section['bands']
                role = 'inside' if sign == hand else 'outside'
                widths = {name: max(0., bands[name][i]) for name in BANDS}
                kerb = widths['kerb'] > .01
                road = circuit.edges[1][i] + circuit.edges[-1][i]
                data[phase, role] = dict(road=road, **widths)
                rows.append(dict(
                    layout=circuit.name, turn=tag, phase=phase, target_m=f'{station:.3f}',
                    sampled_m=f'{circuit.s[i]:.3f}', hand=SIDE[hand], side=SIDE[sign],
                    role=role, road_width_m=f'{road:.3f}',
                    kerb_m=f'{widths["kerb"]:.3f}',
                    kerb_profile=bands['profile'][i] if kerb else '',
                    crest_mm=f'{bands["crest"][i] * 1000:.1f}' if kerb else '0.0',
                    kerb_base_srgb=color(bands['paint'][i]) if kerb else '',
                    apron_m=f'{widths["apron"]:.3f}',
                    apron_srgb=color(bands['rim'][i]) if widths['apron'] > .001 else '',
                    paving_m=f'{widths["paving"]:.3f}', gravel_m=f'{widths["gravel"]:.3f}',
                    margin_m=f'{widths["margin"]:.3f}', edge_to_end_m=f'{section["width"][i]:.3f}',
                    pit_blend=f'{section["pit"][i]:.3f}'))
        inside, outside = data['apex', 'inside'], data['apex', 'outside']
        label = headings[tag]
        if label != tag and not label.startswith((tag+' ', 'Turn ')):
            label = tag + ' · ' + label
        link = f'{SITE}&track={circuit.name}&at={apex % circuit.L:.2f}'
        values = (inside['road'], inside['kerb'], data['exit', 'outside']['kerb'],
                  *(outside[k] for k in BANDS[1:]))
        table.append(f'| [{label}]({link}) | {SIDE[hand]} | {apex:.1f} | ' +
                     ' | '.join(f'{v:.2f}' for v in values) + ' |')
    return rows, table


def page(circuit, track, table):
    width, a, b = circuit.a.kerb
    extra = {
        'monaco': ' Road widths at T15 and T16 include about 0.57 m and 0.76 m of flush inside kerb at the apex. Kerb widths below measure the remaining part beyond the driving edge.',
        'monza': ' The kerbs alternate green, white and red.',
        'imola': ' The kerbs alternate green, white and red.',
        'mont-tremblant': ' Turns 6 and 9 use dark grey and yellow (#343434 and #E0BB4E).',
        'red-bull-ring': ' Wide kerbs have a navy outer strip (#223968) with white triangular teeth.',
        'brands-hatch': ' Straight bends B0 and B6 have no separate kerb assignment.',
    }.get(circuit.id, '')
    if circuit.name in ('indy-f1-2000', 'indy-gp-historic'):
        extra = ' The banked oval turn has no separate kerb assignment.'
    return '\n'.join([
        '# ' + track['name'], '',
        '[All layouts](../../circuit-index.md) · [Measurements on both sides at entry, apex and exit](../sections.csv)', '',
        'Select a turn to open its forward apex in the Formula cockpit. All distances below are in metres. '
        'These values describe the visual model. See the [source notes](../../../tools/README.md) for the limits of the reconstruction.', '',
        f'The nominal inside kerb is {width:.2f} m wide. The base colours alternate between #{a.upper()} and #{b.upper()}.'
        + extra + ' Widths taper near the ends of kerbs, at adjoining corners and alongside the pits.', '',
        'In the CSV, `kerb_profile` identifies raised, low or recessed sections. '
        '`crest_mm` is the signed height of the modelled ridge or trough relative to the road cross slope, '
        'including the 2 mm apron offset. It describes the full relief at that station before the rib tapers along the lap. '
        'The [profile notes](../../../tools/README.md#kerb-profiles) explain how the shapes were chosen.', '',
        '**Road** includes local widening. **Exit kerb** is the outside kerb at the mapped end of the bend. '
        'All other widths use the road mesh sample nearest the mapped apex. '
        'The last four columns describe the outside of the bend, measured outwards after any kerb. '
        'Paving includes painted runoff and any pit pavement. Margin is the remaining verge to the edge of the modeled band. '
        'The solver uses its own track limits.', '',
        '| Turn | Hand | Apex | Road | Inside kerb | Exit kerb | Apron | Paving | Gravel | Margin |',
        '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
        *table, ''
    ])


def main():
    tracks = [track for name in ('tracks', 'tracks-grandprix', 'tracks-season26')
              for track in json.loads((ROOT / 'src' / 'data' / (name + '.json')).read_text())]
    rows = []
    directory = DEST / 'sections'
    directory.mkdir(exist_ok=True)
    for track in sorted(tracks, key=lambda track: track['id']):
        circuit = Circuit(track['id'])
        records, table = measure(circuit, track)
        rows.extend(records)
        (directory / (circuit.name + '.md')).write_text(page(circuit, track, table))
        print(circuit.name, len(table), 'turns checked', flush=True)
    assert len(rows) == sum(len(t['corners']) for t in tracks) * 6
    with (DEST / 'sections.csv').open('w', newline='') as dest:
        writer = csv.DictWriter(dest, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    print(len(rows), 'side measurements from', len(tracks), 'layouts')


if __name__ == '__main__':
    main()
