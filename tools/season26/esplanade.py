"""Optional independent drawing check on Esplanade Drive.

Use the two Singapore PDFs cited in data-sources/season26. Only aggregate
measurements from these files are published. Run after preparing the road.
"""
import argparse
import csv
import hashlib
from pathlib import Path

import numpy as np
from gate_vectors import PLANS, triangles, datum, singapore_edges, centre_of_ribbon, line_check, midline
from roads import DATA, ROOT, MEASUREMENTS, layout, read


def measure(plan25, plan26):
    name = 'singapore-gp'
    published = read(DATA / (name+'.json'))
    initial = dict(published)
    shift = initial.pop('medianOffsets')
    assert min(x for x, d in shift if d) > 3075
    overlay = read(MEASUREMENTS)[name]
    paths = {stage:layout(spec, overlay)[0] for stage, spec
             in [('original',initial),('published',published)]}

    raw25, raw26 = plan25.read_bytes(), plan26.read_bytes()
    assert hashlib.sha256(raw25).hexdigest() == overlay['planSha256']
    assert hashlib.sha256(raw26).hexdigest() == '8bd2227af6272a03e692b0f27bb1bded920cd7f16107f493781770461fa14aae'
    p, q = triangles(raw25, 4), triangles(raw26, 2)
    a, b = singapore_edges(p)
    # Coordinates in the 2026 overlay round independently. Allow up to
    # 0.1 PDF point (about 26 cm here) across a shared diagonal.
    axes = [(2025, centre_of_ribbon(a,b), p, PLANS['singapore'][1], False),
            (2026, midline(q,(3278,4620),tolerance=.1), q, [1277,5250,5254,5252], True)]
    # Fit a single scale, rotation and translation to each whole circuit.
    # Report the local road-normal residual separately from the whole lap.
    for year, axis, plan, gates, extend in axes:
        start, direction = datum(axis, plan, gates, extend)[2:]
        for stage, path in paths.items():
            road = np.c_[np.arange(len(path)),path.real,path.imag]
            for section, window in [('lap',None), ('bridge',slice(3130,3480))]:
                _, _, med, p90 = line_check(road, axis, start, direction, window=window)
                yield [year,stage,section,round(med,3),round(p90,3)]


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan25',type=Path)
    parser.add_argument('plan26',type=Path)
    args=parser.parse_args()
    rows=list(measure(args.plan25,args.plan26))
    with (ROOT/'docs/pace/season26/esplanade.csv').open('w',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(['planYear','stage','section','medianM','p90M'])
        for row in rows:
            writer.writerow(row)
            print(*row)
