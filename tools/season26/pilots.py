"""Rebuild the neutral calibration laps without changing the playable catalog.

The optimization process runs unchanged in an isolated, resumable folder.
It sees the same geometry, DRS, lane inputs and vehicle, with the track
conditions removed. Only the 20 verified pilot lines are exported.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from pull import ROOT, INDEX


def prepare(work):
    def copy(rel):
        src=ROOT/rel
        dst=work/rel
        dst.parent.mkdir(parents=True,exist_ok=True)
        if src.is_dir():
            shutil.copytree(src,dst,dirs_exist_ok=True)
        else:
            shutil.copyfile(src,dst)

    for path in ('package.json','tsconfig.json','src','tools/pace/solve.py',
                 'docs/pace/lanes.json','docs/pace/previous.json','docs/pace/priors.json',
                 'docs/pace/wheel-prior.json','docs/pace/season26/air.json'):
        copy(path)
    for path in (ROOT/'scripts').glob('*.ts'):
        copy(path.relative_to(ROOT))
    modules=work/'node_modules'
    if not modules.exists():
        modules.symlink_to(ROOT/'node_modules',target_is_directory=True)
    tracks=work/'src/data/tracks-season26.json'
    routes=json.loads(tracks.read_bytes())
    assert {r['id'] for r in routes}==set(INDEX)
    for row in routes:
        row.pop('conditions',None)
    tracks.write_text(json.dumps(routes,ensure_ascii=False,separators=(',',':'))+'\n')


def generate(work,jobs):
    prepare(work)
    def node(name,*args,**variables):
        subprocess.run(['node','--import','tsx','scripts/'+name+'.ts',*args],cwd=work,
            env={**os.environ,'PYTHON':sys.executable,**variables},check=True)
    node('pace-input')
    node('optimize-tracks','--vehicle','aeroFormula','--direction','forward','--track',','.join(INDEX),
         '--jobs',str(jobs))
    node('season-sweep','qa/pace/conditions','--capture',PACE_CATALOG='qa/pace/checkpoint.json')
    path=Path('docs/pace/season26/pilot.json')
    result=json.loads((work/path).read_bytes())
    cases=result['records']
    assert {c['id'] for c in cases}=={k+'/aeroFormula/forward' for k in INDEX}
    for row in cases:
        assert row['minClearanceM']>=.25
        assert abs(row['optimizedTimeS']-row['validationTimeS'])<=max(.3,.005*row['optimizedTimeS'])
    pending=(ROOT/path).with_suffix('.new')
    shutil.copyfile(work/path,pending)
    pending.replace(ROOT/path)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jobs',type=int,default=2)
    args=parser.parse_args()
    generate(ROOT/'qa/pace/calendar-pilots',args.jobs)
