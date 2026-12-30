"""Build the compact field comparisons shown in Model / sources.

These are read-only overlays. They are never imported by the lap solver.
"""

import csv
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
REPORT = ROOT / "docs/pace"


def summary(rows, field):
    v = [float(row[field]) for row in rows]
    return [round(float(x), 3) for x in np.quantile(v, [0, 0.25, 0.50, 0.75, 1])]


def tables():
    with (REPORT / "qualifying.csv").open() as f:
        q3 = list(csv.DictReader(f))
        rows = [row for row in q3 if int(row["year"]) < 2026]
    with (REPORT / "historical.csv").open() as f:
        history=list(csv.DictReader(f))
        rows.extend(history)
    out = {}
    for layout in sorted({r["layout"] for r in rows}):
        laps = [r for r in rows if r["layout"] == layout]
        years = sorted({r["year"] for r in laps})
        out[layout + "/aeroFormula"] = dict(
            year=years[0] + ("–" + years[-1][2:] if len(years) > 1 else ""),
            n=len(laps),
            group="Q3",
            **({"historical":True,"curveYears":(years[0]+("–"+years[-1][2:] if len(years)>1 else ""))}
               if int(years[0])<2023 else {}),
            **{k: summary(laps, k) for k in ("lapS", "peakKph", "fullPct", "brakePct")},
        )
    with (REPORT / "references.csv").open() as f:
        data = {r["sample"]: r for r in csv.DictReader(f)}
    for path, year, group, name in [
        ("silverstone-gp/touringRWD","2025","British GT Q2","Silverstone 2025 GT3 Q2 first 10"),
        ("sepang-gp/touringRWD","2025","GT World Challenge Asia Q2","Sepang 2025 GT3 Q2 first 10"),
        ("jarama-gp/momentumFWD","2022","Cup Q1","Jarama 2022 Cup Q1 first 10"),
        ("brands-hatch-gp/momentumFWD","2024","Cup GB","Brands Hatch 2024 Cup V"),
        ("silverstone-gp/momentumFWD","2025","Cup GB","Silverstone 2025 Cup V"),
        ("indy-f1-2000/aeroFormula","2007","Q3","Indianapolis 2007 Formula Q3 first 10"),
        ("sepang-gp/aeroFormula","2016–17","Q3","Sepang 2016–17 Formula Q3"),
        ("brands-hatch-gp/touringRWD","2025","GT World Challenge Q1","Brands Hatch 2025 GT3 Q1 first 10"),
        ("hockenheim-gp/touringRWD","2024","GT World Challenge Q1","Hockenheim 2024 GT3 Q1 first 10"),
        ("cota-gp/touringRWD","2025","GT World Challenge America Q2","COTA 2025 GT3 Q2 first 10"),
        ("portimao-gp/touringRWD","2026","GT Open Q1","Portimão 2026 GT3 Q1 first 10"),
        ("red-bull-ring-gp/touringRWD","2025","GT Open Q1","Red Bull Ring 2025 GT3 Q1 first 10"),
        ("hockenheim-gp/momentumFWD","2024","Cup Q1","Hockenheim 2024 Cup Q1 first 10"),
        ("red-bull-ring-gp/momentumFWD","2024","Clio Cup V","Red Bull Ring 2024 Cup V first 10"),
        ("yas-marina-gp/touringRWD", "2025", "Gulf 12 Hours", "Yas 2025 GT3 fastest classified laps"),
        ("spa-francorchamps-gp/touringRWD", "2025", "Superpole", "Spa 2025 GT3 Superpole"),
        ("spa-francorchamps-gp/momentumFWD", "2025", "Cup Q1", "Spa 2025 Cup Q1 first 10"),
        ("portimao-gp/momentumFWD", "2024", "Cup Q1", "Portimão 2024 Cup Q1 first 10"),
    ]:
        field = data[name]
        out[path] = dict(
            year=year,
            n=int(field["count"]),
            group=group,
            lapS=[float(field[k]) for k in ("min", "p25", "median", "p75", "max")],
        )
        if path.endswith("/aeroFormula"):
            out[path].update(historical=True,classificationOnly=True)
        trap=data.get(name.replace(" first 10"," trap first 10")) if name.endswith(" first 10") else None
        if path=="yas-marina-gp/touringRWD":
            trap=data["Yas 2025 GT3 top speeds on those laps"]
        if trap:
            out[path]["reportedKph"]=[float(trap[k]) for k in ("min","p25","median","p75","max")]
    # Sector medians always use the same laps as the reference. Do not
    # splice together each driver's three independent best sectors.
    with (REPORT / "production-sectors.csv").open() as f:
        touring = list(csv.DictReader(f))
    for key, record in out.items():
        layout,car = key.split("/")
        if car=="aeroFormula":
            matched = [r for r in q3 if r["layout"]==layout and r["year"]!="2026"]
            newer = [r for r in q3 if r["layout"]==layout and r["year"]=="2026"]
            if not matched:
                matched = [r for r in history if r["layout"]==layout]
        else:
            matched=[r for r in touring if r["layout"]==layout and r["vehicle"]==car]
            newer=[]
        if matched:
            assert len(matched)==record["n"] and np.allclose(summary(matched,"lapS"),record["lapS"],atol=.0011,rtol=0), (key,summary(matched,"lapS"),record["lapS"])
            record["splits"] = [summary(matched,k)[2] for k in ("s1","s2","s3")]
        if newer:
            record["era2026"] = dict(year="2026",group="Q3",n=len(newer),
                **{k:summary(newer,k) for k in ("lapS","peakKph","fullPct","brakePct")},
                splits=[summary(newer,k)[2] for k in ("s1","s2","s3")])
    return out


def classifications():
    """Comparable seasons and sessions with classified times only."""
    with (REPORT / "references.csv").open() as f:
        data = {r["sample"]: r for r in csv.DictReader(f)}
    links=json.loads((REPORT/"sources.json").read_bytes())
    def record(year,label):
        row=data[label]
        return dict(year=str(year),group="Q3" if "Q3" in label else "Qualifying",
                    historical=True,classificationOnly=True,pro=False,n=int(row["count"]),
                    lapS=[float(row[k]) for k in ("min","p25","median","p75","max")],
                    sources=[links[k] for k in row["sources"].split()])

    return {
        "spa-francorchamps-gp/touringRWD":[dict(record(2025,"Spa 2025 GT3 Superpole"),
            historical=False,group="Superpole",sources=[links["spaSuperpole25"]])],
        "indy-f1-2000/aeroFormula":[record(y,"Indianapolis %s Formula %s first 10"%
            (y,"Q3" if y>=2006 else "qualifying")) for y in range(2007,1999,-1)],
        "sepang-gp/aeroFormula":[record(y,f"Sepang {y} Formula Q3") for y in ("2016–17","2017","2016")],
        "brands-hatch-gp/touringRWD":[dict(record(2025,"Brands Hatch 2025 GT3 Q1 first 10"),
            historical=False,group="GT World Challenge Q1")],
    }


if __name__ == "__main__":
    (ROOT / "src/data/classification-years.json").write_text(
        json.dumps(classifications(),separators=(",",":"),ensure_ascii=False)+"\n"
    )
    (ROOT / "src/data/qualifying.json").write_text(
        json.dumps(tables(), indent=2, ensure_ascii=False) + "\n"
    )
    sources = json.loads((REPORT / "sources.json").read_bytes())
    links = ["weight25", "W15", "engine", "imsa", "imsa2", "sroSep25", "sroCota", "spaMeeting25", "AMG", "cup", "cup25", "cup26",
             "cupOrder26", "cupGBSpecs", "f1Build", "pricePorsche", "bmwM4"]
    (ROOT / "src/data/spec-sources.json").write_text(
        json.dumps({k: sources[k] for k in links}, indent=2) + "\n"
    )
