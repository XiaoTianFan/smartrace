"""Reconcile point speeds, registered FIA markers and sector times on a
single set of qualifying laps. Never infer lap readings from session maxima.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from archive import Archive, collect
from compare import grid, load_lap, records
from telemetry import GROUPS, YAS, RING, COTA, SPA, SILVERSTONE, Feed, lap_channels, save_csv
from timing_maps import KEYS, ROOT, finish_offset, registrations, wrapped

EVENT = {YAS:"abu-dhabi", RING:"austrian", COTA:"united-states",
         SPA:"belgian", SILVERSTONE:"british"}
SPLITS=("s1","s2","s3")


def observations(work, report, fetch):
    live=Feed(work/"raw",fetch)
    archive=Archive(work,fetch)
    offsets={(r["layout"],int(r["year"]),r["driver"]):float(r["phaseM"])
             for name in ("registration","historical") for r in records(report/(name+".csv"))}
    for session,(layout,year) in GROUPS.items():
        official=archive.get(f"{year}/{EVENT[layout]}","laps")
        for lap in live.selected(session):
            duration=lap["lap_duration"]
            sectors=[lap["duration_sector_"+str(i)] for i in (1,2,3)]
            # OpenF1 publishes intermediates and the speed trap but omits
            # the finish. Add it only for the same driver, lap and sectors.
            tied=[r for r in official if r["driver"]==str(lap["driver_number"])
                  and r["lap_time_ns"] and abs(r["lap_time_ns"]*1e-9-duration)<.0011
                  and not r["deleted"] and not r["pit_in_ns"] and not r["pit_out_ns"]
                  and all(r[k+"_ns"] and abs(r[k+"_ns"]*1e-9-s)<.0011 for k,s in zip(SPLITS,sectors))]
            assert len(tied)<=1
            fl=tied[0]["speed_fl"] if tied else None
            speeds=[fl, lap["i1_speed"], lap["i2_speed"], lap["st_speed"]]
            if tied:
                for x,k in zip(speeds[1:],("i1","i2","st")):
                    y=tied[0]["speed_"+k]
                    if x and y and abs(x-y)>1:
                        print("readings differ, kept OpenF1",session,lap["name"],k,x,y)
            yield layout,year,lap,sectors,speeds,live,offsets[layout,year,lap["name"]]
    for _,layout,year,lap in collect(archive):
        sectors=[lap[k+"_ns"]*1e-9 for k in SPLITS]
        speeds=[lap["speed_"+k] for k in ("fl","i1","i2","st")]
        yield layout,year,lap,sectors,speeds,archive,offsets[layout,year,lap["name"]]


def verification(ch,sectors,speeds,phase,length,gates):
    # FL is a timing anchor. I1 and I2 are independent speed checks.
    t=ch["time"]
    seconds=np.cumsum([0,*sectors[:2]])
    readings=np.array(speeds[:3],float)
    initial=np.interp(seconds,t,ch["speed"])-readings
    dt=finish_offset(ch,speeds[0]) if speeds[0] else np.nan
    corrected=(seconds+dt)%t[-1]
    errors=np.interp(corrected,t,ch["speed"])-readings
    delta=wrapped(np.interp(corrected,t,ch["station"])-phase-
                  np.array([int(gates[k]) for k in KEYS[:3]]),length)
    return dict(clockS=dt,rawI1ErrKph=initial[1],rawI2ErrKph=initial[2],
                i1ErrKph=errors[1],i2ErrKph=errors[2],
                finishDiffM=delta[0],i1DiffM=delta[1],i2DiffM=delta[2])


def study(work,report,fetch):
    pos=registrations(report)
    sources=json.loads((report/"sources.json").read_bytes())
    roads={r["layout"]:json.loads((work/"roads"/(r["layout"]+"-forward-road.json")).read_bytes())["length"]
           for r in pos.values()}
    stats=[]
    for layout,year,lap,sectors,speeds,feed,phase in observations(work,report,fetch):
        sample=layout+("-2026" if year==2026 else "")
        length=roads[layout]
        assert abs(sum(sectors)-lap["lap_duration"])<.002
        ch=lap_channels(feed,lap,length)
        stats.append(dict(sample=sample,year=year,driver=lap["name"],rank=lap["rank"],
                          lapS=lap["lap_duration"],**dict(zip(SPLITS,sectors)),**dict(zip(KEYS,speeds)),
                          **verification(ch,sectors,speeds,phase,length,pos[sample])))
    assert len(stats)==112
    save_csv(report/"q3-laps.csv",stats)
    table=[]
    client={}
    for key,r in sorted(pos.items()):
        layout=r["layout"]
        length=roads[layout]
        group=[o for o in stats if o["sample"]==key]
        assert len(group)>=4
        lap=load_lap(work/"laps"/(layout+"-forward-aeroFormula.json"))
        gates={k:int(r[k]) for k in KEYS}
        speeds={}
        for k,d in gates.items():
            field=np.array([o[k] for o in group if o[k]])
            assert np.all((field>0)&(field<380)) and len(field)
            q1,mid,q3=np.percentile(field,[25,50,75])
            speeds[k]=[len(field),float(mid),float(max(field))]
            near=grid(lap,"v",d+np.arange(-40,41),length)
            table.append(dict(sample=key,source=r["source"],point=k,n=len(field),stationM=d,
                              p25=q1,median=mid,p75=q3,fastest=max(field),default=near[40],
                              delta=near[40]-mid,nearMin=min(near),nearMax=max(near)))
        via=(["https://openf1.org/docs/"] if group[0]["year"]>=2023 else [])
        client[key]=dict(n=len(group),gates=gates,speeds=speeds,pro=False,
                         sources=via+["https://f1archive.org/docs",sources[r["source"]]])
    save_csv(report/"q3-gates.csv",table)
    if report.resolve()==ROOT/"docs/pace":
        (ROOT/"src/data/q3-gates.json").write_text(json.dumps(client,separators=(",",":"))+"\n")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=ROOT/"docs/pace")
    ap.add_argument("--fetch",action="store_true")
    args=ap.parse_args()
    study(args.workspace,args.report,args.fetch)
