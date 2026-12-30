"""Independent same-lap gate data for GT3 and Cup. Never train a trajectory here.

Keep separate events separate. In particular the British GT timing loop and
three intermediates at Silverstone differ from the GP gates shown in Formula.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re

import numpy as np

from benchmarks import ROOT, REPORT, summary
from compare import grid, load_lap, records
from reference_stats import seconds, text_reader
from telemetry import save_csv

YAS = "yas-marina-gp/touringRWD"
RING = "red-bull-ring-gp/momentumFWD"
SILVER = "silverstone-gp/touringRWD"
SEPANG = "sepang-gp/touringRWD"
BRANDS = "brands-hatch-gp/touringRWD"
SPA = "spa-francorchamps-gp/momentumFWD"
SPA_GT = "spa-francorchamps-gp/touringRWD"
BRANDS_MAP = [
    (0,51.36032,0.26032), (1116,51.35934,0.25955), (2928,51.35532,0.26250)
]
SILVER_MAP = [
    (0, 52.07872, -1.01711), (2033, 52.06559, -1.01486),
    (3168, 52.06826, -1.02344), (4857, 52.07603, -1.01669)
]


def cup_spa(read, session):
    """Use the final field order. No speed is assigned to an assumed loop."""
    key = f"Qualifying {session}"
    for issue, expected in [("cupSpaWet24", "WET"), ("cupSpa", "DRY")]:
        page = read(issue).split(key, 1)[1].split("Starting Grid")[0]
        assert re.search(r"Track Status:\s*(\w+)", page)[1] == expected
    source = f"cupSpa{session}"
    observed = re.findall(
        r"\b(2:\d\d\.\d{3})\s+((?:\S+\.\d{3}\s+){3})\s*(\d{3}\.\d)\b",
        read(source),
    )
    laps = []
    for rank, number, stamp in re.findall(
        r"^ *(\d+)\s+(\d+)\s+.*?\s+(2:\d\d\.\d{3})\s+", page.split("\f")[0], re.M
    )[:10]:
        [(sectors, trap)] = [(s, v) for t, s, v in observed if t == stamp]
        times = [seconds(s) if ":" in s else float(s) for s in sectors.split()]
        laps.append(timed(SPA, 2025, source, int(rank), f"Q{session}", stamp, times,
                          [None] * 3, trap, number))
    assert [r["rank"] for r in laps] == list(range(1, 11))
    return laps


def gt_spa(read, session):
    """The 'Speed' adjacent to Sect-3 is populated. 'TopSpeed' is blank."""
    source = f"spagt26s{session}"
    cards = time_cards(read(source))
    field = read(f"spagt26c{session}")
    assert "Provisional Result" in field
    order = re.findall(
        r"^ *(\d+) +(\d+) +GT3 +.*? +(\d:\d\d\.\d) *(\d\d) +(\d+)\b",
        field,
        re.M,
    )
    laps = []
    for rank, number, front, end, lap in order:
        stamp = front + end
        [(one, two, three, speed)] = re.findall(
            rf"\b{lap}\s+(\d+\.\d{{3}})\s+(\d:\d\d\.\d{{3}})\s+"
            rf"(\d+\.\d{{3}})\s+(\d{{3}}\.\d)\s+{re.escape(stamp)}\b",
            cards[number],
        )
        laps.append(timed(SPA_GT, 2026, source, int(rank), f"Q{session}", stamp,
                          [one, seconds(two), three], [None, None, speed], number=number))
    assert [r["rank"] for r in laps] == list(range(1, 18))
    assert len({r["carNumber"] for r in laps}) == len(laps)
    return laps


def timed(key, year, source, rank, group, lap, sectors, speeds, top=None, number="", trap=None):
    times = list(map(float, sectors))
    assert abs(sum(times)-seconds(lap)) < .002, (source, lap, sectors)
    assert len(sectors) == len(speeds)
    return dict(event=key, year=year, source=source, rank=rank, group=group, carNumber=number,
                lapS=seconds(lap), **{"s"+str(i+1): t for i, t in enumerate((times+[None])[:4])},
                **{k:float(v) if v else None for k,v in zip(("int1","int2","int3","finish"),
                      speeds if len(speeds)==4 else [*speeds[:2],None,speeds[-1]])},
                top=float(top) if top else None,trap=float(trap) if trap else None)


def time_cards(text):
    parts = re.split(r"(?m)^ *(\d+) +[^\n]*\n +l *ap +Sect", text, flags=re.I)
    cars = defaultdict(str)
    for number, block in zip(parts[1::2],parts[2::2]):
        cars[number] += block
    return cars


def cup(read, year):
    suffix = str(year)[2:] if year!=2024 else ""
    raw=read("cupRing"+suffix)
    source="cupRingGates"+suffix
    cars=time_cards(read(source))
    laps=[]
    for line in raw.splitlines():
        t=re.match(r"^\s*\d+\s+(\d+)\s+(.+?)\s+(1:\d\d\.\d{3})\s+(\d+)\b", line)
        if not t or not re.search(r"CupV|Vcup", t[2].replace(" ",""), re.I):
            continue
        number, _, lap, row=t.groups()
        # Guard against 'IV Cup' on the classification.
        if "IVCup" in t[2].replace(" ",""):
            continue
        m=r"\b"+row+r"\s+(\d\d\.\d{3})\s+(\d{3}\.\d)\s+(\d\d\.\d{3})\s+(\d\d\.\d{3})\s+(\d{3}\.\d)\s+"
        v=r"(\d{3}\.\d)"
        pat=m+(re.escape(lap)+r"(?: +"+v+r")?" if year==2025 else v+r"\s+"+re.escape(lap))
        found=re.findall(pat,cars[number])
        if len(found)!=1:
            raise ValueError((source,number,lap,row,[r for r in cars[number].splitlines() if lap in r]))
        ((a,i1,b,c,fl,top),)=found
        laps.append(timed(RING,year,source,len(laps)+1,"V",lap,[a,b,c],[i1,None,fl],top,number))
        if len(laps)==10:
            break
    assert len(laps)==10 and sorted(r["lapS"] for r in laps)==[r["lapS"] for r in laps]
    return laps


def gulf(read, year):
    result=[]
    for i in range(1,5):
        base=f"gulf{year%100}{i}"
        if year==2023:
            raw=read(base+"result")
            # Timing font leaves whitespace in the millisecond digits.
            raw=re.sub(r"(\d:\d\d\.\d)\s+(\d\d)\b",r"\1\2",raw)
            laps=re.findall(r"(?m)^ *\d+ +(\d+) +(ProAm|Pro|Am) +\d+ +.*?([12]:\d\d\.\d{3})\s+(\d+)\b",raw)
            laps=[(n,dict(ProAm="PA",Pro="P",Am="A")[g],t,l) for n,g,t,l in laps]
        else:
            raw=read(base+"fast")
            # A wrapped driver name can push the next class and time down
            # by a row. Join a line only if there is no time before the break.
            raw=re.sub(r"(?m)^( *\d+ +[^\n:]+)\n +(?=\D[^\n]+GT3 +(?:PA?|A) +\d:)", r"\1 ",raw)
            laps=re.findall(r"(?m)^ *(\d+)\s+.*?GT3\s+(PA?|A)\s+([12]:\d\d\.\d{3})\s+(\d+)\b",raw)
        source=base+"laps"
        cars=time_cards(read(source))
        print(year, source, len(laps), "classified")
        for rank,(number,group,lap,row) in enumerate(laps,1):
            pat=r"\b"+row+r"\s+"+r"(\d\d\.\d{3})\s+(\d{2,3}\.\d)\s+"*3+r"(\d{3}\.\d)\s+"+re.escape(lap)
            found=re.findall(pat, cars[number])
            if len(found)!=1:
                raise ValueError((source,number,lap,row,[r for r in cars[number].splitlines() if lap in r]))
            ((a,i1,b,i2,c,fl,top),)=found
            result.append(timed(YAS,year,source,rank,group,lap,[a,b,c],[i1,i2,fl],top,number))
    return result


def british(read, year, source, key):
    text=read(source)
    pages=[p for p in text.split("\f") if re.search(r"QUALIFYING 2 - GT3 - SECTOR ANALYSIS", p, re.I)]
    count=3 if key==BRANDS else 4
    found=[]
    for page in pages:
        blocks=re.split(r"(?m)^ *P(\d+) +(\d+)\b",page)
        for rank,number,block in zip(blocks[1::3],blocks[2::3],blocks[3::3]):
            if int(rank)>10:
                continue
            lap=re.search(r"BEST LAP TIME *: *(\d:\d\d\.\d{3})",block)[1]
            m=re.findall(r"\bD[12]\s+"+r"(\d\d\.\d{3})\s+(\d{2,3}\.\d)\s+"*count+re.escape(lap)+r"\s+\(1\)",block)
            if len(m)!=1:
                raise ValueError((source,rank,number,lap,[r for r in block.splitlines() if lap in r]))
            speeds=[float(x)*1.609344 for x in m[0][1::2]]
            found.append(timed(key,year,source,int(rank),"Q2",lap,m[0][::2],speeds,number=number))
    assert [r["rank"] for r in found]==list(range(1,11)),(year,len(pages),len(found))
    return found


def sepang(read, year):
    """The on-lap VMax trap is 363 m beyond the finish. Its value must
    stay separate from the peak over an entire lap and from sector gates."""
    source="sepBook"+str(year)[2:]
    pages=[p for p in read(source).split("\f") if "QUALIFYING 2 - SECTOR ANALYSIS" in p]
    found=[]
    for page in pages:
        blocks=re.split(r"(?m)^ *P(\d+) +(\d+)\b",page)
        for rank,number,block in zip(blocks[1::3],blocks[2::3],blocks[3::3]):
            if int(rank)>10:
                continue
            lap=re.search(r"BEST LAP TIME *: *(\d:\d\d\.\d{3})",block)[1]
            pat=r"\bD[12]\s+"+r"(\d\d\.\d{3})\s+"*3+r"(\d{3}\.\d)\s+"+re.escape(lap)+r"\s+\(1\)"
            m=re.findall(pat,block)
            if len(m)!=1:
                raise ValueError((source,rank,number,lap,[r for r in block.splitlines() if lap in r]))
            ((a,b,c,trap),)=m
            found.append(timed(SEPANG,year,source,int(rank),"Q2",lap,[a,b,c],
                               [None,None,None],number=number,trap=trap))
    assert [r["rank"] for r in found]==list(range(1,11)),(year,len(pages),len(found))
    assert [r["lapS"] for r in found]==sorted(r["lapS"] for r in found)
    return found


def register_british(work,report,layout,markers):
    from pyproj import Transformer
    track=next(t for t in json.loads((ROOT/"src/data/tracks-grandprix.json").read_bytes())
               if t["id"]==layout)
    ref=track["georeference"]
    f=Transformer.from_crs(4326,ref["horizontalCrs"],always_xy=True)
    a,b,c,d,x0,y0=ref["localToProjected"]
    road=json.loads((work/"roads"/(layout+"-forward-road.json")).read_bytes())
    r=np.array(road["road"])
    length=road["length"]
    offsets=[]
    for index,(distance,lat,lon) in enumerate(markers):
        xy=np.linalg.solve([[a,c],[b,d]],np.asarray(f.transform(lon,lat))-[x0,y0])
        error=np.linalg.norm(r[:,1:3]-xy,axis=1)
        j=error.argmin()
        assert error[j]<6
        station=round(r[j,0])
        listed=(offsets[0]["projectedM"]+distance)%length if index else station
        offsets.append(dict(point=["finish","int1","int2","int3"][index],lat=lat,lon=lon,
                     printedM=distance,projectedM=station,overlapM=round(error[j],2),
                     byLengthM=listed,disagreementM=station-listed))
    # Keep all five decimal places in the timing diagram coordinates.
    (report/(layout.removesuffix("-gp")+"-gates.json")).write_text(json.dumps(offsets,indent=2)+"\n")
    return offsets


def spa_estimates(read, work, report, alignment):
    """Time the same lap on three published gate conventions. No fitting."""
    assert re.search(r"2243\.5\s*m", read("spaMeeting25"))
    assert re.search(r"5112\.7\s*m", read("spaMeeting25"))
    assert re.search(r"Int\s*2 at\s*5127\s*m", read("spaI19"))
    finish, gp1, gp2 = alignment
    length = 7004
    choices = {
        "GP": [finish, gp1, gp2],
        "spaI19": [finish, (finish + 2243) % length, (finish + 5127) % length],
        "spaMeeting25": [finish, (finish + 2244) % length, (finish + 5113) % length],
    }
    rows = []
    for car in ("momentumFWD", "touringRWD"):
        lap = load_lap(work/"laps"/f"spa-francorchamps-gp-forward-{car}.json")
        for issue, metre in choices.items():
            times = np.interp(metre, np.r_[lap["s"], length], np.r_[lap["t"], lap["time"]])
            s1, s2, s3 = np.diff(times, append=times[0]) % lap["time"]
            rows.append(dict(car=car, source=issue, finish=finish, int1=metre[1],
                             int2=metre[2], lap=lap["time"], s1=s1, s2=s2, s3=s3))
    save_csv(report / "spa-markers.csv", rows)
    return choices["spaMeeting25"]


def gates(work, report, read):
    from timing_maps import KEYS, registrations
    alignment=registrations(report)
    stations={}
    for key in (YAS,RING,SPA):
        name=key.split("/")[0]
        ref=alignment[name]
        # Timing sheets specify sectors but no surveyed coordinates. Treat
        # the site's GP timing loops as proxies and display ±40 m.
        stations[key]=[int(ref[k]) for k in KEYS[:3]]
    stations[SPA_GT] = stations[SPA] = spa_estimates(read, work, report, stations[SPA])
    silver=register_british(work,report,"silverstone-gp",SILVER_MAP)
    stations[SILVER]=[g["projectedM"] for g in silver]
    sep=json.loads((report/"sepang-gates.json").read_bytes())["stations"]
    stations[SEPANG]=[sep[k] for k in KEYS[:3]]
    brands=register_british(work,report,"brands-hatch-gp",BRANDS_MAP)
    assert max(abs(g["disagreementM"]) for g in brands)<=5
    stations[BRANDS]=[g["byLengthM"] for g in brands]
    return stations


def collect(read, report):
    result=[]
    for year in [2023,2024]:
        result.extend(gulf(read,year))
    for r in records(report/"production-sectors.csv"):
        if r["layout"]+"/"+r["vehicle"]==YAS:
            result.append(timed(YAS,2025,r["source"],int(r["rank"]),r["group"],
                      f"1:{float(r['lapS'])-60:06.3f}",[r[k] for k in ("s1","s2","s3")],
                      [r["int1"],r["int2"],None],r["trapKph"]))
    for year in (2024,2025,2026):
        result.extend(cup(read,year))
        result.extend(british(read,year, "gtSilverBook" if year==2025 else "gtSilver"+str(year)[2:],SILVER))
        result.extend(sepang(read,year))
    for year,source in [(2023,"brandsQ23"),(2024,"brandsTiming"),(2025,"brandsQ25")]:
        result.extend(british(read,year,source,BRANDS))
    for session in (1, 2):
        result.extend(cup_spa(read, session))
    assert "Session cancelled" in read("spagt25c3")
    for session in (1, 2, 3):
        result.extend(gt_spa(read, session))
    assert len(result)==417
    save_csv(report/"class-laps.csv",result)
    return result


def compare(work, report, rows, stations):
    urls=json.loads((report/"sources.json").read_bytes())
    fields=json.loads((ROOT/"src/data/qualifying.json").read_bytes())
    client=defaultdict(list)
    comparison=[]
    for key,meters in stations.items():
        track,car=key.split("/")
        road=json.loads((work/"roads"/(track+"-forward-road.json")).read_bytes())
        length=road["length"]
        lap=load_lap(work/"laps"/(track+"-forward-"+car+".json"))
        points=["finish"]+["int"+str(i) for i in range(1,len(meters))]
        gates=np.array(meters)
        sensors=dict(zip(points,meters))
        if key==SEPANG:
            sensors["trap"]=json.loads((report/"sepang-gates.json").read_bytes())["stations"]["trap"]
        times=np.interp(gates,np.r_[lap["s"],length],np.r_[lap["t"],lap["time"]])
        splits=np.diff(times,append=times[0])%lap["time"]
        assert abs(sum(splits)-lap["time"])<1e-6
        years=sorted({r["year"] for r in rows if r["event"]==key},reverse=True)
        for year in years:
            groups = {YAS: ["all", "P"], SPA: ["Q1", "Q2"], SPA_GT: ["Q3", "Q2", "Q1"]}
            for group in groups.get(key, ["all"]):
                sample=[r for r in rows if r["event"]==key and r["year"]==year and
                        (group=="all" or group==r["group"])]
                detail={}
                for name in sensors:
                    readings=[float(r[name]) for r in sample if r[name]]
                    if readings:
                        detail[name]=[len(readings),round(float(np.median(readings)),3),round(max(readings),3)]
                top=[r for r in sample if r["top"]]
                sector=[summary(sample,"s"+str(i+1))[2] for i in range(len(gates))]
                label = {BRANDS: "British GT Q2", SPA: "Cup " + group, SPA_GT: "Spa 12H " + group}.get(key, fields[key]["group"])
                data=dict(year=str(year),group=label,pro=group=="P",n=len(sample),
                          lapS=summary(sample,"lapS"),splits=sector,
                          gates=sensors,speeds=detail,
                          sources=[urls[k] for k in dict.fromkeys(r["source"] for r in sample)])
                if key == SPA:
                    data["sources"].insert(0, urls["cupSpa"])
                if key == SPA_GT:
                    data["sources"].insert(0, urls["spagt26c" + group[-1]])
                if top:
                    data.update(reportedKph=summary(top,"top"),topCount=len(top))
                if data["year"]==fields[key]["year"] and group in ("all","Q1") and data["group"]==fields[key]["group"]:
                    assert np.allclose(data["lapS"],fields[key]["lapS"],atol=.0011,rtol=0)
                client[key].append(data)
                print(key,year,group,len(sample),data["lapS"][2],sector,detail)
                for i,(name,station) in enumerate(sensors.items()):
                    scope=station+np.arange(-40,41)
                    values=grid(lap,"v",scope,length)
                    n,median,best=detail.get(name,(0,None,None))
                    k=(i-1)%len(gates)
                    comparison.append(dict(event=key,year=year,group=group,n=len(sample),end=name,
                         gateM=station,sector=k+1 if i<len(gates) else None,
                         medianS=sector[k] if i<len(gates) else None,defaultS=splits[k] if i<len(gates) else None,
                         lapMedian=data["lapS"][2],defaultLap=lap["time"],
                         nSpeed=n,medianKph=median,fastestKph=best,defaultKph=values[40],
                         nearMin=min(values),nearMax=max(values)))
    save_csv(report/"class-gates.csv",comparison)
    if report.resolve()==REPORT:
        (ROOT/"src/data/class-events.json").write_text(json.dumps(client,separators=(",",":"))+"\n")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=REPORT)
    ap.add_argument("--sheets",type=Path,default=Path("qa/pace/research"))
    ap.add_argument("--fetch",action="store_true")
    args=ap.parse_args()
    reader=text_reader(args.report,args.sheets,args.fetch)
    rows=collect(reader,args.report)
    compare(args.workspace,args.report,rows,gates(args.workspace,args.report,reader))
