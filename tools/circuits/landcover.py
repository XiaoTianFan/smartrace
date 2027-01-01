"""Download only the intersecting part of each WorldCover annual composite.

The visible bands and near infrared come from the ESA WorldCover consortium's
2021 median. Only processed colours and vegetation decisions are deployed.
See the attribution in src/data/NOTICE.md.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from osgeo import gdal

from elevation import ROOT, DEST, R, geocells

RES = 1536
URL = 'https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/'
CATALOG = ROOT / 'tools' / 'circuits' / 'landcover-sources.json'


def read(track):
    g = track['georeference']
    crs = g['horizontalCrs']
    sx, b, d, sy, x, y = g['localToProjected']
    assert 0 < sx == sy and b == d == 0
    margin = R * sx
    bounds = (x-margin, y-margin, x+margin, y+margin)
    urls=[]
    for key in geocells(crs,bounds):
        name=key.replace('_00_', '')
        urls.append(URL+name[:3]+'/ESA_WorldCover_10m_2021_v200_'+name+'_S2RGBNIR.tif')
    # Read via GDAL range requests. Remote objects are approximately 500 MB
    # each but we only need the cloud-optimized blocks around the circuit.
    path=DEST / (track['id']+'-annual.npy')
    if path.exists():
        raw=np.load(path)
    else:
        print(track['id'], len(urls), 'geocells', flush=True)
        mosaic=gdal.BuildVRT('', ['/vsicurl/'+u for u in urls], strict=True)
        raster=gdal.Warp('', mosaic, format='MEM', dstSRS=crs, outputBounds=bounds,
                         width=RES, height=RES, resampleAlg='average',
                         outputType=gdal.GDT_UInt16, srcNodata=0, dstNodata=0)
        if raster is None:
            raise RuntimeError('Unable to read '+track['id'])
        raw=raster.ReadAsArray()
        assert raw.shape == (4,RES,RES)
    # Only a small fraction of inland pixels may be unobserved. Large
    # offshore voids must coincide with sea level in the independent DEM.
    missing=raw[3]==0
    water=0
    coastal=track['id'] in {'bahrain-gp','jeddah-gp','monaco-gp','suzuka-gp','zandvoort-gp','albert-park-gp'}
    if coastal and missing.any():
        with np.load(DEST/(track['id']+'.npz')) as cell:
            h=cell['height']
        top=len(h)-1
        j,i=np.rint((np.stack(np.where(missing))+.5)*top/RES).astype(int)
        z=h[top-j,i]
        sea=np.median(z)
        water=int(np.count_nonzero(np.abs(z-sea)<.12))
        if water<.98*len(z):
            raise RuntimeError('Unexpected offshore mask at '+track['id'])
    if np.count_nonzero(missing)-water>.02*RES*RES:
        raise RuntimeError('Missing annual composite at '+track['id'])
    if not path.exists():np.save(path,raw)
    digest=hashlib.sha256(raw.astype('<u2').tobytes()).hexdigest()
    print(track['id'],digest[:12],np.median(raw.reshape(4,-1),1),flush=True)
    return dict(images=urls,shape=list(raw.shape),digest=digest,**({'seaPixels':water} if water else {}))


def main():
    for k,v in dict(GDAL_HTTP_MULTIRANGE='SERIAL',GDAL_HTTP_TIMEOUT='120',
                    GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
                    CPL_VSIL_CURL_CACHE_SIZE='251658240',
                    GDAL_HTTP_MAX_RETRY='2',GDAL_HTTP_RETRY_DELAY='1').items():
        gdal.SetConfigOption(k,v)
    parser=argparse.ArgumentParser()
    parser.add_argument('layouts',nargs='*')
    parser.add_argument('--record',action='store_true')
    args=parser.parse_args()
    tracks={t['id']:t for f in ('tracks-grandprix.json','tracks-season26.json')
            for t in json.loads((ROOT/'src'/'data'/f).read_text())
            if t.get('georeference') and not t['id'].startswith('yas-marina')}
    previous=json.loads(CATALOG.read_text()) if CATALOG.exists() and not args.record else {}
    DEST.mkdir(exist_ok=True,parents=True)
    records={}
    for name in args.layouts or sorted(tracks):
        records[name]=read(tracks[name])
        if previous and records[name]!=previous.get(name):
            raise RuntimeError('Composite differs from archived crop for '+name)
    if args.record:
        assert set(records)==set(tracks)
        CATALOG.write_text(json.dumps(records,indent=2,sort_keys=True)+'\n')


if __name__=='__main__':
    main()
