"""Separate the AMG and the faster end of the GT3 field at the actual gates.

Rejoin the vehicle headings to the classified best lap and the same-lap
speeds in class-laps.csv. Counts denote timed driver sessions, not cars.
The assumed body and wheelbase are those of an AMG. A car-specific check
should be reported alongside comparisons to a heterogeneous GT3 grid.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
from pathlib import Path
import re
from statistics import fmean, median

from reference_stats import text_reader
from scenarios import read, mean_by_track
from telemetry import save_csv


def models(reader, rows):
    cache = {}
    for r in rows:
        source, rank = r["source"], r["rank"]
        if source not in cache:
            sheet = reader(source)
            if source.startswith(("brands", "gtSilver", "sepBook")):
                pages = [p for p in sheet.split("\f") if re.search(
                    r"QUALIFYING 2 - (GT3 - )?SECTOR ANALYSIS", p, re.I)]
                data = re.findall(r"^ *P(\d+) +(\d+) +([^\n]*)", "\n".join(pages), re.M)
                cache[source] = {place: (number, name) for place, number, name in data}
            else:
                headers = re.findall(r"^ *(\d+) +([^\n]*)\n +l *ap +Sect", sheet, re.M | re.I)
                names = {number: label for number, label in headers}
                if source in ("gtYas1", "gt2laps", "gtYas3", "gt4laps"):
                    entries = reader("gulf25"+source[5 if source.startswith("gtYas") else 2]+"fast")
                    numbers = re.findall(r"^ *(\d+)\s+.*GT3\s+(?:PA?|A)\s+"
                                         r"[12]:\d\d\.\d\d\d\s+\d+", entries, re.M)
                    cache[source] = {str(i+1): (v, names[v]) for i, v in enumerate(numbers)}
                else:
                    cache[source] = {k: (k, v) for k, v in names.items()}
        heading = cache[source]
        place = rank if source.startswith(("brands", "gtSilver", "sepBook", "gtYas", "gt2", "gt4")) else r["carNumber"]
        number, label = heading[place]
        normalized = re.sub(r"[^a-z0-9]", "", label.lower())
        assert not r["carNumber"] or r["carNumber"] == number
        assert any(k in normalized for k in (
            "aston", "audi", "bmw", "bentley", "corvette", "chevrolet", "ferrari",
            "ford", "honda", "lambor", "lexus", "mclaren", "mercedes", "nissan", "porsche",
        )), (source, number, label)
        yield {**r, "carNumber": number, "AMG": "mercedes" in normalized}


def study(reader, report, output_only):
    laps = list(models(reader, [r for r in read(report/"class-laps.csv") if r["event"].endswith("/touringRWD")]))
    reference = {(r["source"], r["rank"]): r["amg"] == "True"
                 for r in read(report/"production-sectors.csv") if r["layout"] == "yas-marina-gp"}
    cross = [(reference[r["source"],r["rank"]],r["AMG"]) for r in laps if (r["source"],r["rank"]) in reference]
    assert len(laps) == 367 and len(cross) == 69 and all(a == b for a, b in cross)
    sections = defaultdict(list)
    for r in laps:
        layout = r["event"].split("/")[0]
        session = (layout, int(r["year"]), r["group"] if layout.startswith("spa-") else "pooled")
        sections[session].append(r)
    results = []
    for (layout, year, session), group in sorted(sections.items()):
        for name, select in [
            ("all", group),
            ("AMG", [r for r in group if r["AMG"]]),
            ("front", sorted(group, key=lambda r:float(r["lapS"]))[:max(3, round(len(group)/4))]),
        ]:
            for point in ["finish","int1","int2","int3","trap"]:
                values = [float(r[point]) for r in select if r[point]]
                if not values:
                    continue
                assert len(values) == len(select)
                results.append(dict(layout=layout, year=year, session=session, group=name, n=len(select),
                                    gate=point, medianLapS=median([float(r["lapS"]) for r in select]),
                                    medianKph=median(values), low=min(values), high=max(values)))
    scores = []
    for layout in sorted({r["layout"] for r in results}):
        cars = [q for q in laps if q["event"].startswith(layout+"/")]
        print(layout, len(cars), sum(r["AMG"] for r in cars), "AMG")
    by_car = defaultdict(dict)
    for sweep in ["output-sweep"] if output_only else ["output-sweep","bop-test"]:
        for r in read(report/(sweep+".csv")):
            if r["car"] == "touringRWD":
                by_car[r["netKw"],r.get("upper",r["netKw"]),r.get("dragArea","1.16"),r["mu"]][r["track"]] = r
    for name in ("all","front","AMG"):
        for (kw, upper, drag, grip), table in by_car.items():
            gates = defaultdict(list)
            for r in results:
                if r["group"] == name:
                    layout, end = r["layout"], r["gate"]
                    gates[layout, end].append(float(table[layout][end])-r["medianKph"])
            layouts = {k[0] for k in gates}
            by_track = {layout: {k:v for k,v in gates.items() if k[0]==layout} for layout in layouts}
            errors = [mean_by_track(d, False) for d in by_track.values()]
            scores.append(dict(group=name, netKw=kw, upper=upper, dragArea=drag, mu=grip, layouts=len(layouts),
                               gates=len(gates), samples=sum(map(len,gates.values())), speedBias=fmean(errors),
                               speedMAE=mean_by_track(gates, True),
                               **{k: mean_by_track(by_track[k], False) if k in layouts else None
                                  for k in sorted({r["layout"] for r in results})}))
        print(name, [(r["netKw"],r["upper"],round(r["speedBias"],1),round(r["speedMAE"],2))
                     for r in scores if r["group"]==name and r["dragArea"]=="1.16"])
    save_csv(report/"gt-models.csv", results)
    if not output_only:
        save_csv(report/"gt-model-errors.csv", scores)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--sheets", type=Path, default=Path("qa/pace/research"))
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--output-only", action="store_true")
    args = ap.parse_args()
    study(text_reader(args.report, args.sheets, args.fetch), args.report, args.output_only)
