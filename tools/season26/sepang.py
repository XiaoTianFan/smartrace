"""Locate the 2026 F1 timing gates on the pre-existing Sepang study.
Use the FIA control-line and trap marks, plus the printed sector lengths.
The 2025 SRO timing diagram describes a separate event and is left intact.
"""
import argparse
from pathlib import Path
import json
import sys
import requests
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools/pace'))
from timing_maps import project,render

URL='https://www.fia.com/system/files/decision-document/2026_bahrain_grand_prix_in_malaysia_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf'


def measure(cache):
    cache.mkdir(parents=True,exist_ok=True)
    source=cache/'sepang26.pdf'
    if not source.exists():
        response=requests.get(URL,timeout=90)
        response.raise_for_status()
        source.write_bytes(response.content)
    road=json.loads((ROOT/'qa/pace/roads/sepang-gp-forward-road.json').read_bytes())
    # Landmarks on page 2, x and y coordinates at 1,280 px page height.
    points=[[490.7,736.8],[353.5,448.6],[523.7,886.2],[568.9,796]]
    anchors=[[1,76,708],[2,145,692],[3,182,496],[4,454,419],[5,510,622],
             [6,667,589],[7,823,776],[8,789,831],[9,479,851],[10,537,915],
             [11,482,1032],[12,317,895],[13,211,924],[14,137,857],[15,720,759]]
    ref=dict(layout='sepang-gp',points=np.array(points)*(1200/1280),
             anchors=np.array(anchors)*[1,1200/1280,1200/1280])
    check=project(ref,road,render(cache,'sepang26',2))
    print(check)
    line=check['finish']
    length=road['length']
    gates=dict(finish=line,int1=(line+1435)%length,int2=(line+1435+1839)%length,trap=check['trap'])
    assert check['fraction']>.8 and check['p90NormalM']<9 and check['finishResidualM']<8
    assert length==1435+1839+2269
    result=dict(url=URL,page=2,projected=check,gates=gates)
    (ROOT/'docs/pace/season26/sepang.json').write_text(json.dumps(result,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    measure(parser.parse_args().cache)
