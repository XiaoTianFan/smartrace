"""Match the final qualifying classifications on the 5.555 km course.

The older Gulf timing hardware split this lap quite differently from F1.
Retain the published intervals for inspection. Do not treat the foremost
speed reading as either a measured maximum or a mapped F1 timing point.
"""
import argparse
import json
from pathlib import Path
import re

from benchmarks import ROOT, REPORT, summary
from class_events import time_cards
from reference_stats import text_reader, seconds
from telemetry import save_csv

KEY = "yas-marina-gp-2009/touringRWD"
CLASSES = {
    "Class = PRO":"P", "Class = PRO AM":"PA", "Class = GENT":"A",
    "GT Absolute (Pro)":"P", "GT Pro-Am":"PA", "GT Gentlemen":"A",
    "GT3 Pro Overall":"P", "GT3 Pro-Am":"PA", "GT3 Gentlemen":"A",
}
# Pre-2018 GT classes also admitted Renault RS01 and Huracan ST entries.
OMIT = {2016:{"15","16","61","71"}, 2017:{"27","28"}}


def extract(read,year,session):
    key = f"gulf{year%100}{session}"
    text = read(key+"result")
    cards = time_cards(read(key+"laps").replace(",","."))
    group = None
    found = []
    for row in text.splitlines():
        line = " ".join(row.split())
        if re.match(r"^(Class =|GT|LMP|Prototypes)",line):
            group = CLASSES.get(line)
        if not group:
            continue
        result = re.match(r"^(\d+) (\d+) .+? (\d:\d\d\.\d{3}) (\d+) ",line)
        if not result:
            continue
        rank,number,lap,attempt = result.groups()
        if number in OMIT.get(year,set()):
            continue
        # Require car number + lap sequence + full lap time in the
        # matching sector sheet. The speed columns swap order in 2018.
        sector = r"((?:1:)?\d\d\.\d{3})\s+"
        speed = r"(\d{2,3}\.\d)"
        head = r"(?<![\d.])"+attempt+r"\s+"+sector+speed+r"\s+"+sector+sector
        end = re.escape(lap)+r"\s+"+speed if year>=2018 else speed+r"\s+"+re.escape(lap)
        matches = re.findall(head+end,cards[number])
        if len(matches)!=1:
            raise ValueError((key,number,attempt,lap,[x.strip() for x in cards[number].splitlines() if lap in x]))
        a,i1,b,c,trap = matches[0]
        sectors = [seconds(x) if ":" in x else float(x) for x in (a,b,c)]
        assert abs(seconds(lap)-sum(sectors)) <= .002,(key,number,attempt)
        found.append(dict(year=year,session=session,source=key+"laps",result=key+"result",number=number,
                   group=group,rank=int(rank),attempt=int(attempt),lapS=seconds(lap),
                   s1=sectors[0],s2=sectors[1],s3=sectors[2],firstKph=float(i1),trapKph=float(trap)))
    assert len({r["number"] for r in found}) == len(found) > 5
    print(year,session,len(found),flush=True)
    return found


def build(read,report):
    links=json.loads((report/"sources.json").read_bytes())
    archive, client = [], []
    for year in [2019,2018,2017,2016]:
        laps = [r for s in [1,2,3] for r in extract(read,year,s)]
        archive.extend(laps)
        for pro in [False,True]:
            entries=[r for r in laps if not pro or r["group"]=="P"]
            client.append(dict(year=str(year),group="Gulf 12 Hours",pro=pro,n=len(entries),
                               lapS=summary(entries,"lapS"),firstKph=summary(entries,"firstKph"),
                               intervals=[summary(entries,key)[2] for key in ("s1","s2","s3")],
                               sources=[links[s] for s in dict.fromkeys(r["result"] for r in entries)]))
    save_csv(report/"gulf-archive.csv",archive)
    print(sum(r["n"] for r in client if not r["pro"]),client[0]["lapS"])
    if report.resolve()==REPORT:
        (ROOT/"src/data/gulf-archive.json").write_text(json.dumps({KEY:client},separators=(",",":"))+"\n")


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--report",type=Path,default=REPORT)
    ap.add_argument("--sheets",type=Path,default=Path("qa/pace/research"))
    ap.add_argument("--fetch",action="store_true")
    a=ap.parse_args()
    build(text_reader(a.report,a.sheets,a.fetch),a.report)
