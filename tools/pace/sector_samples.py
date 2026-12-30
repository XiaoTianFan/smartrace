"""Check sectors and speed traps on the same timed laps as the GT and Cup benchmarks.
Use no independent best sectors or session maxima in a lap-level comparison.
"""
import argparse
import re
from pathlib import Path

from reference_stats import text_reader, seconds
from telemetry import save_csv


def part(t):
    return seconds(t) if ":" in t else float(t)


def gather(read):
    result = []
    def select(layout, vehicle, source, rank, lap, sectors, speed, group, amg=False, intermediate1="", intermediate2=""):
        s1, s2, s3 = map(part, sectors)
        if abs(s1+s2+s3-seconds(lap)) > .002:
            raise ValueError(f"Inconsistent sectors for {layout} {source} {rank}: {lap} {sectors}")
        result.append(dict(layout=layout,vehicle=vehicle,source=source,rank=rank,group=group,
                         amg=amg,lapS=seconds(lap),s1=s1,s2=s2,s3=s3,trapKph=float(speed),int1=intermediate1,int2=intermediate2))

    for index, log in enumerate(["gtYas1", "gt2laps", "gtYas3", "gt4laps"],1):
        sheet=read(f"gulf25{index}fast")
        leaders = re.findall(r"^ *(\d+)\s+(.*GT3)\s+(PA?|A)\s+([12]:\d\d\.\d\d\d)\s+\d+", sheet, re.M)
        entries = re.split(r"(?m)^ *(\d+) +[^\n]*\n +l *ap +Sect", read(log), flags=re.I)
        cars = dict(zip(entries[1::2], entries[2::2]))
        for rank,(number,row,group,tm) in enumerate(leaders,1):
            matches=re.findall(r"(?<![:.\d])(\d\d\.\d{3})\s+(\d{2,3}\.\d)\s+(\d\d\.\d{3})\s+(\d{2,3}\.\d)\s+(\d\d\.\d{3})\s+(?:\d{2,3}\.\d\s+)?(\d{3}\.\d)\s+"+re.escape(tm),cars[number])
            if len(matches)!=1:
                print(log,rank,number,tm,[s for s in cars[number].splitlines() if tm in s])
                raise ValueError("Missing GT sectors")
            s1,i1,s2,i2,s3,v=matches[0]
            select("yas-marina-gp","touringRWD",log,rank,tm,(s1,s2,s3),v,group,"Mercedes" in row.replace(" ",""),float(i1),float(i2))
    assert len(result)==69

    for name,layout in [("gtPort","portimao-gp"),("gtRing","red-bull-ring-gp")]:
        raw=read(name)
        tokens=re.findall(r"\s(\d+)\s+(1:\d\d\.\d{3})\b", raw.split("\f",1)[0])[:10]
        obs=re.findall(r"\b(\d+)\s+[12]\s+(1:\d\d\.\d{3})\s+((?:\S+\.\d{3}\s+){3})\s*(\d{3}\.\d)\b",raw)
        for rank,(number,t) in enumerate(tokens,1):
            ((splits,trap),)=[(values,v) for i,lap,values,v in obs if i==number and lap==t]
            select(layout,"touringRWD",name,rank,t,splits.split(),trap,"GT Open")
    spa=read("cupSpa").split("Qualifying 1",1)[1].split("\f",1)[0]
    obs=re.findall(r"\b(2:\d\d\.\d{3})\s+((?:\S+\.\d{3}\s+){3})\s*(\d{3}\.\d)\b",read("cupSpa1"))
    for rank,t in enumerate(re.findall(r"2:\d\d\.\d{3}",spa)[:10],1):
        ((splits,trap),)=[(values,v) for lap,values,v in obs if lap==t]
        select("spa-francorchamps-gp","momentumFWD","cupSpa1",rank,t,splits.split(),trap,"Cup")
    assert len(result)==99
    return result

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace/research"))
    ap.add_argument("--report",type=Path,default=Path("docs/pace"))
    ap.add_argument("--fetch",action="store_true")
    args=ap.parse_args()
    table=gather(text_reader(args.report,args.workspace,args.fetch))
    save_csv(args.report/"production-sectors.csv",table)
