"""Build the optional, full-size downloads linked from the Sources panel.

The renderer loads one road at a time. Keep these uncompressed research
exports separate from the app's paginated startup data.
"""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'data-sources/circuits'
CALENDAR = ROOT / 'data-sources/season26'
IDS = {
    'redBullRingGp': 'red-bull-ring-gp', 'spaFrancorchampsGp': 'spa-francorchamps-gp',
    'silverstoneGp': 'silverstone-gp', 'yasMarinaGp': 'yas-marina-gp',
    'yasMarinaGp2009': 'yas-marina-gp-2009',
}


def read(path):
    return json.loads(path.read_bytes())


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n')


def miniature(track):
    """Route in tenths of a pixel, preserving scale between axes."""
    import re
    key = track['id']
    assert re.fullmatch('[a-z0-9-]+', key)
    points = [complex(row['x'], -row['y']) for row in track['centerline']]
    x, y = zip(*((z.real, z.imag) for z in points))
    # A quarter turn gives narrow street circuits like Jeddah space for
    # both sides of the lap without exaggerating their physical separation.
    if max(y)-min(y) > 1.45*(max(x)-min(x)):
        points = [1j*z for z in points]
        x, y = zip(*((z.real, z.imag) for z in points))
    mid = complex(max(x)+min(x), max(y)+min(y))/2
    scale = min(586/(max(x)-min(x)), 346/(max(y)-min(y)))
    route = [complex(320, 200)+(z-mid)*scale for z in points]
    # Douglas–Peucker with the first station pinned. The maximum lateral
    # deviation is a quarter pixel in the 64 x 40 selector thumbnail.
    def reduce(section):
        a, b = section[0], section[-1]
        ab = b-a
        def gap(point):
            k = min(1, max(0, ((point-a)/ab).real)) if ab else 0
            return abs(point-a-ab*k)
        error, i = max((gap(v), i) for i, v in enumerate(section))
        if error <= 2.5:
            return [a]
        return reduce(section[:i+1]) + reduce(section[i:])
    outline = reduce(route + route[:1])
    d = 'M' + ' '.join(f'{round(z.real)} {round(z.imag)}' for z in outline) + 'Z'
    return (f'<symbol id="{key}" viewBox="0 0 640 400">'
            f'<path d="{d}" fill="none" stroke="currentColor" stroke-width="15" stroke-linejoin="round"/>'
            f'<circle cx="{round(route[0].real)}" cy="{round(route[0].imag)}" r="25" fill="currentColor"/>'
            '</symbol>')


def sprite(tracks):
    # One fingerprinted asset fetched only upon opening the selector.
    body = ['<svg xmlns="http://www.w3.org/2000/svg">']
    body.extend(miniature(track) for track in tracks)
    (ROOT / 'src/data/circuit-outlines.svg').write_text('\n'.join(body+['</svg>', '']))


def circuit_downloads(source=SOURCE, imported=None):
    public = ROOT / 'public/circuits'
    public.mkdir(parents=True, exist_ok=True)
    originals = read(ROOT / 'src/data/tracks.json')
    if imported is None:
        imported = read(ROOT / 'src/data/tracks-grandprix.json')
    latest = read(ROOT / 'src/data/tracks-season26.json')
    tracks = originals + imported + latest
    manifests = {}
    for file in sorted(source.glob('*/manifest.json')):
        manifest = read(file)
        name = IDS.get(manifest['id'], manifest['id'])
        item = {'trackId': name, 'manifest': manifest}
        if manifest.get('elevationInput'):
            elevation_source = read(file.parent / manifest['elevationInput']['file'])
            elevation_source.pop('localTilePath', None)
            item['elevationSource'] = elevation_source
        manifests[name] = item

    # These three predate the geographic importer. Their published paths are
    # in the track download. Only the GP layout uses the MIT centreline.
    for track in originals:
        name = track['id']
        item = {k: v for k, v in track.items() if k not in ('centerline', 'elevationProfile')}
        item['license'] = dict(name='MIT' if name == 'indy-gp-historic' else 'See source terms',
                               url='/NOTICE.txt', scope='See the individual Indianapolis route notes.')
        manifests[name] = dict(trackId=name, manifest=item,
                               elevationSource=track.get('elevationProfile', {}).get('metadata'))

    calendar = read(CALENDAR / 'calendar.json')
    registration = read(CALENDAR / 'registration.json')
    revision = calendar['revision']
    for track in latest:
        name = track['id']
        route = calendar['layouts'][name]['map']
        feature, = read(CALENDAR / (route + '.geojson'))['features']
        assert feature['geometry']['type'] == 'LineString'
        spec = read(CALENDAR / (name + '.json'))
        spec.pop('zh', None)
        spec.update(canonicalDirection=track['canonicalDirection'],
                    coordinates=feature['geometry']['coordinates'],
                    geometryRevision=revision,
                    sources=track['sources'], registration=registration[name],
                    license=dict(name='MIT', scope='Geographic centreline coordinates',
                                 url=f'https://github.com/bacinger/f1-circuits/blob/{revision}/LICENSE.md',
                                 notice='/NOTICE.txt'))
        manifests[name] = dict(trackId=name, manifest=spec, elevationSource=track['elevationProfile']['metadata'])

    assert len({t['id'] for t in tracks}) == len(tracks)
    records = [manifests[t['id']] for t in tracks]
    sprite(tracks)
    write(public / 'tracks.json', tracks)
    write(public / 'source-manifests.json', dict(
        format='smartrace-circuit-sources', schemaVersion=1, attributionUrl='/NOTICE.txt',
        licenseNotes='Independent source datasets retain their stated licenses. The Brands Hatch, Jarama and Mont-Tremblant OSM-derived databases are offered under ODbL 1.0. F1DB Indianapolis geometry is CC-BY 4.0. Bacinger geometry is MIT. See each manifest and NOTICE.',
        circuits=records))
    print('Published', len(tracks), 'layouts and', len(records), 'source records')


if __name__ == '__main__':
    circuit_downloads()
