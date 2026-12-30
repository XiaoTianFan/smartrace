"""Qualitative checks outside the onboard training set.

Driver coaches' text describes broad phases, not coordinates. Test whether
the line stays in the named lane for at least 10 m within the stated phase.
These are tutorial preferences, not observations of a timed qualifying lap.
No such label is imported by the optimizer, across either direction.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from benchmarks import REPORT
from compare import load_lap
from telemetry import save_csv

# Sources keyed to docs/pace/sources.json. L/R = outer lane, l/r = side,
# c = central band. These are our encodings of particular dry-line tips.
# The simulator's B6 is Dingle Dell. Its T9 combines Clearways and Clark.
GUIDES = {
    "brands-hatch-gp": ("brandGuide", """
        T1 in l   T1 bend R  T1 out l
        T2 in l   T2 late r  T2 out l
        T3 in r   T3 bend l  T3 out r
        T4 in r   T4 bend l  T4 out r
        T5 in l   T5 bend r  T5 out l
        T6 in l   T6 bend r  T6 out L
        B6 bend r T7 in l    T7 bend r  T7 out l
        T8 in r   T8 late l  T8 out R
        T9 bend r T9 out L
    """),
    # Club instruction for the full course. Stop before the numbering
    # diverges from the 15 physical corner IDs in this study.
    "mont-tremblant-gp": ("mtGuide", """
        T2 bend R  T3 in l   T3 bend R  T3 out c
        T4 in c    T4 late R T5 bend L
        T7 in l    T7 out L  T8 in c    T8 late R
        T9 bend L  T10 out c T11 in r
    """),
    # On the Jarama main straight, the wall side sets up the left kink.
    # The author offers two different ways into Le Mans. Only the second
    # inside kerb is shared. Do not prescribe a side for the disputed entry.
    "jarama-gp": ("jarTips", """
        T1 approach R T3 out l  T4 late L  T4 out c
        T5 in l       T5 out L  T7 in L    T10 in r   T12 in l
    """),
    # SCCA numbering. The Mazda interview recommends aggressive curb use in
    # this sequence. We count a near-edge line without allowing off-track
    # travel. No claim about actually riding a curb or about wider T1/T12.
    "indy-scca-runoffs": ("indyTips", """
        T7 bend L  T8 bend R  T9 bend L  T10 bend R
    """),
}


def rules(layout):
    source, tips = GUIDES[layout]
    tokens = tips.split()
    assert len(tokens) % 3 == 0
    for i in range(0,len(tokens),3):
        yield source, *tokens[i:i+3]


def window(c, phase):
    start, apex, end = c["startM"], c["apexM"], c["endM"]
    return {
        "approach": (start-260, start-80),
        "in": (start-20,start+.6*(apex-start)),
        "bend": (apex-.6*(apex-start),apex+.6*(end-apex)),
        "late": (apex,apex+.8*(end-apex)),
        "out": (end-.6*(end-apex),end+20),
    }[phase]


def score(lap, c, phase, target):
    a,b=window(c,phase)
    s=np.arange(round(a),round(b)+1)
    half=np.where(lap["offset"]>0,lap["left"],lap["right"])-lap["width"]/2
    v=np.interp(s,lap["s"],lap["offset"]/half)
    if target=="c":
        inside=np.abs(v)<=.45
    else:
        sign=1 if target.lower()=="l" else -1
        inside=sign*v>=(.6 if target.isupper() else .18)
    changes=np.flatnonzero(np.diff(np.r_[False,inside,False]))
    longest=max(changes[1::2]-changes[::2],default=0)
    return dict(startM=s[0],endM=s[-1],minPosition=min(v),maxPosition=max(v),
                longestM=int(longest),match=int(longest>=10))


def compare(work, report):
    rows=[]
    for layout in GUIDES:
        road=json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())
        corners={c["id"]:c for c in road["corners"]}
        # Generic teaching material. Limit this check to the two closed cars.
        for car in ("touringRWD","momentumFWD"):
            for model,path in (("previous","previous"),("current","laps")):
                lap=load_lap(work/path/f"{layout}-forward-{car}.json")
                for source,turn,phase,target in rules(layout):
                    rows.append(dict(layout=layout,car=car,model=model,source=source,turn=turn,
                        phase=phase,target=target,**score(lap,corners[turn],phase,target)))
                group=[r for r in rows if r["model"]==model and r["layout"]==layout and r["car"]==car]
                failed=" ".join(r["turn"]+"."+r["phase"] for r in group if not r["match"])
                print(layout,car,model,sum(r["match"] for r in group),"/",len(group),failed)
    save_csv(report/"guide-checks.csv",rows)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    parser.add_argument("--report",type=Path,default=REPORT)
    args=parser.parse_args()
    compare(args.workspace,args.report)
