"""Alternative physically published marker sets. No timing targets in the map fit."""

import argparse
import json
from pathlib import Path
import re

import numpy as np

from compare import load_lap, records
from reference_stats import text_reader
from telemetry import save_csv
from timing_maps import ROOT, project, registrations, render

RING = "red-bull-ring-gp"
SPA = "spa-francorchamps-gp"
KEYS = ("finish", "int1", "int2")


def locations(work,report,sheets,fetch):
    source = "aciRbr21"
    read = text_reader(report,sheets,fetch)
    assert "4318 m" in read(source)
    track=json.loads((work/"roads"/(RING+"-forward-road.json")).read_bytes())
    # The ACI attachment has a start marker instead of a trap. Use the
    # fourth point only to check that registration lands at our origin.
    scale=1200/1024
    annotations=dict(layout=RING,
        points=np.array([[510,615],[112,368],[257,506],[444,632]])*scale,
        anchors=np.array([[1,303,666],[3,71,325],[4,428,360],[6,225,444],
                         [7,288,530],[9,583,474],[10,630,567]])*[1,scale,scale])
    result=project(annotations,track,render(sheets,source,1))
    result["start"]=result.pop("trap")
    result["startResidualM"]=result.pop("trapResidualM")
    assert result["fraction"]>.95 and result["p90NormalM"]<5
    assert max(result[k+"ResidualM"] for k in (*KEYS,"start")) < 6
    assert min(result["start"],track["length"]-result["start"])<6
    (report/"spielberg-map.json").write_text(json.dumps(result,indent=2)+"\n")
    sro=read("sroRbr23")
    assert re.search(r"Start line offset:\s*127 m",sro)
    assert re.search(r"Int 1 at:\s*1229 m\s+Int 2 at:\s*2960",sro)
    sro_finish = track["length"] - 127
    gp=registrations(report)[RING]
    assert track["length"]==4326
    spa_rows=records(report/"spa-markers.csv")
    return {
        RING:[
            ("rbrLoops","F1 2025",[int(gp[k]) for k in KEYS]),
            ("sroRbr23","GT2 2023",[sro_finish,1229-127,2960-127]),
            ("aciRbr21","F4 2021",[result[k] for k in KEYS]),
        ],
        SPA:[("spaLoops" if r["source"]=="GP" else r["source"],
              {"GP":"F1 2025","spaMeeting25":"Franco 200","spaI19":"GT 2019"}[r["source"]],
              [int(r[k]) for k in KEYS]) for r in spa_rows if r["car"]=="touringRWD"],
    }


def run(work,report,sheets,fetch):
    refs=json.loads((report/"sources.json").read_bytes())
    rows=[]
    output={}
    for layout,maps in locations(work,report,sheets,fetch).items():
        assert len(maps)==3
        output[layout]=[dict(label=name,gates=dict(zip(KEYS,points)),url=refs[source])
                        for source,name,points in maps]
        length=json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())["length"]
        for car in ("momentumFWD","touringRWD"):
            lap=load_lap(work/"laps"/(layout+"-forward-"+car+".json"))
            for source,_,markers in maps:
                t=np.interp(markers, np.r_[lap["s"],length], np.r_[lap["t"],lap["time"]])
                s1,s2,s3=np.diff(t,append=t[0])%lap["time"]
                assert abs(s1+s2+s3-lap["time"])<1e-6
                rows.append(dict(layout=layout,car=car,source=source,**dict(zip(KEYS,markers)),
                                 s1=s1,s2=s2,s3=s3,time=lap["time"]))
    save_csv(report/"sector-sensitivity.csv",rows)
    if report.resolve()==ROOT/"docs/pace":
        (ROOT/"src/data/sector-sensitivity.json").write_text(json.dumps(output,indent=2)+"\n")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=Path("docs/pace"))
    ap.add_argument("--sheets",type=Path,default=Path("qa/pace/research"))
    ap.add_argument("--fetch",action="store_true")
    a=ap.parse_args()
    run(a.workspace,a.report,a.sheets,a.fetch)
