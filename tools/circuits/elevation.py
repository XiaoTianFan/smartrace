"""Offline import of Copernicus DEM GLO-30. No changes to the racing surface.

The source is a digital surface model, including most vegetation and structures.
Retain the raw rasters locally in qa. Export only derived scenery and credits.
Run with system Python and the GDAL bindings, outside of Blender.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess

from osgeo import gdal, osr
import numpy as np

gdal.UseExceptions()
osr.UseExceptions()
ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / 'qa' / 'relief'
CATALOG = ROOT / 'tools' / 'circuits' / 'elevation-sources.json'
URL = 'https://copernicus-dem-30m.s3.amazonaws.com/'
R = 12300
STEP = 30
N = 1 + 2 * R // STEP


def geocells(crs, bounds):
    src = osr.SpatialReference()
    src.SetFromUserInput(crs)
    dst = osr.SpatialReference()
    dst.ImportFromEPSG(4326)
    dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    extent = osr.CoordinateTransformation(src, dst).TransformBounds(*bounds, 21)
    for lat in range(math.floor(extent[1]), math.floor(extent[3])+1):
        for lon in range(math.floor(extent[0]), math.floor(extent[2])+1):
            yield f'{"N" if lat>=0 else "S"}{abs(lat):02}_00_{"E" if lon>=0 else "W"}{abs(lon):03}'


def tile(key, files, hashes):
    fn = DEST / (key+'.tif')
    stem = f'Copernicus_DSM_COG_10_{key}_00_DEM'
    url = URL + stem + '/' + stem + '.tif'
    # The public AWS release of GLO-30 has no N40 E049 cell.
    # Use Copernicus GLO-90 for the distant terrain around Baku.
    coarse = key == 'N40_00_E049'
    if coarse:
        url = url.replace('-30m','-90m').replace('COG_10_', 'COG_30_')
    if key in files:
        return str(fn)
    if not fn.exists():
        tmp = fn.with_suffix('.partial')
        subprocess.run(['curl','-fsSL','--max-time','140','--retry','2','--proto','=https',
                        url,'-o',str(tmp)], check=True)
        info = gdal.Open(str(tmp))
        assert info.RasterYSize == (1200 if coarse else 3600) and info.RasterXSize >= (400 if coarse else 1200)
        del info
        tmp.rename(fn)
    h = hashlib.sha256(fn.read_bytes()).hexdigest()
    if hashes and hashes[key]['sha256'] != h:
        raise RuntimeError('Source revision differs at ' + key)
    files[key] = dict(url=url, sha256=h)
    print('Verified', key, h[:10], flush=True)
    return str(fn)


def sample(track, files, hashes):
    t = track['id']
    g = track['georeference']
    crs = g['horizontalCrs']
    sx, b, d, sy, x0, y0 = g['localToProjected']
    assert 0 < sx == sy and b == d == 0
    margin = (R + STEP/2) * sx
    bounds = (x0-margin, y0-margin, x0+margin, y0+margin)
    keys = sorted(geocells(crs,bounds))
    sources = [tile(k, files, hashes) for k in keys]
    mosaic = gdal.BuildVRT('', sources)
    raster = gdal.Warp('', mosaic, format='MEM', dstSRS=crs, outputBounds=bounds,
                       width=N, height=N, resampleAlg='bilinear', outputType=gdal.GDT_Float32,
                       dstNodata=-9999)
    height = np.flipud(raster.ReadAsArray()).copy()
    assert np.isfinite(height).all() and -410 < height.min() < height.max() < 5000, t
    # Register to the median road difference. Some of the archive uses a
    # relative elevation datum and several courses have a tree canopy.
    points = np.array(json.loads((ROOT / 'qa' / 'guides' / (t+'.json')).read_text())['stations'])
    px, py = (points[:, :2].T + R) / STEP
    i, j = px.astype(int), py.astype(int)
    u, v = px-i, py-j
    base = ((height[j,i]*(1-u)+height[j,i+1]*u)*(1-v)
            + (height[j+1,i]*(1-u)+height[j+1,i+1]*u)*v)
    dz = base - points[:,2]
    shift = np.median(dz)
    residual = np.abs(dz - shift)
    np.savez_compressed(DEST / (t+'.npz'), step=STEP, height=height-np.float32(shift))
    print(t, 'datum', round(float(shift),2), 'residual', np.round(np.percentile(residual,[50,90]),2),flush=True)
    return dict(crs=crs, cells=keys, offsetM=round(float(shift),3),
                medianAbsoluteDifferenceM=round(float(np.median(residual)),3),
                p90AbsoluteDifferenceM=round(float(np.percentile(residual,90)),3))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('layouts',nargs='*')
    parser.add_argument('--record',action='store_true',help='Write the full source manifest after review')
    args = parser.parse_args()
    index = json.loads((ROOT / 'src' / 'data' / 'tracks-grandprix.json').read_text())
    index += json.loads((ROOT / 'src' / 'data' / 'tracks-season26.json').read_text())
    tracks = {t['id']: t for t in index if t.get('georeference') and not t['id'].startswith('yas-marina')}
    DEST.mkdir(parents=True,exist_ok=True)
    previous = json.loads(CATALOG.read_text()) if CATALOG.exists() and not args.record else {}
    files, records = {}, {}
    for key in args.layouts or sorted(tracks):
        records[key] = sample(tracks[key],files,previous.get('files'))
    if args.record:
        assert set(records) == set(tracks)
        doc = dict(stepM=STEP,radiusM=R,layouts=records,files=files)
        CATALOG.write_text(json.dumps(doc,indent=2,sort_keys=True)+'\n')


if __name__ == '__main__':
    main()
