"""Reproduce reference distributions from timing sheets.

Requires pdftotext (-layout). Use --fetch to retrieve uncached source files.
No race result, peak speed or sector target enters the physical solver.
"""

import argparse
import csv
import json
from pathlib import Path
import re
from subprocess import run
import time

import numpy as np


def text_reader(report, store, fetch):
    urls = json.loads((report / "sources.json").read_text())
    store.mkdir(exist_ok=True, parents=True)

    def read(key):
        path = store / (key + ".txt")
        if path.exists():
            return path.read_text()
        if not fetch:
            raise FileNotFoundError(str(path) + " missing. Use --fetch.")
        import requests

        time.sleep(1)
        response = requests.get(urls[key], timeout=90)
        response.raise_for_status()
        if response.content.startswith(b"%PDF"):
            pdf = path.with_suffix(".pdf")
            pdf.write_bytes(response.content)
            run(["pdftotext", "-layout", pdf, path], check=True)
        else:
            from bs4 import BeautifulSoup

            doc = BeautifulSoup(response.content, "html.parser")
            path.write_text(" ".join(doc.stripped_strings))
        return path.read_text()

    return read


def seconds(t):
    m, s = t.split(":")
    return int(m) * 60 + float(s)


def write(report, store, fetch):
    read = text_reader(report, store, fetch)
    rows = []

    def sample(label, unit, values, sources, expected=None):
        numbers = np.asarray(values, dtype=float)
        if not len(numbers) or (expected and expected != len(numbers)):
            raise ValueError(f"{label}: unexpected count {len(numbers)}")
        quantiles = np.quantile(numbers, [0, 0.25, 0.5, 0.75, 1.0])
        rows.append([label, unit, len(numbers), *np.round(quantiles, 3), sources])

    for year in range(2023, 2027):
        for session in ("Q", "R"):
            name = "yas" + str(year) + session
            traps = re.findall(r"^\s*\d+\s+\d+\s+.*?\b([23]\d\d\.\d)\b", read(name), re.M)
            sample(
                f"Yas {year} {session} individual maximum at trap",
                "km/h",
                traps,
                name,
                22 if year == 2026 else 20,
            )
    with (report / "qualifying.csv").open() as f:
        timing = list(csv.DictReader(f))
    for group, select in [("2023–25", lambda y: y < 2026), ("2026", lambda y: y == 2026)]:
        field = [r for r in timing if r["layout"] == "yas-marina-gp" and select(int(r["year"]))]
        for key, unit in [
            ("lapS", "s"),
            ("peakKph", "km/h"),
            ("minKph", "km/h"),
            ("fullPct", "%"),
            ("brakePct", "%"),
        ]:
            sample("Yas leading Q3 " + group + " " + key, unit, [r[key] for r in field], "qualifying.csv")

    # Use comparable package weights for the stable 2 m ground-effect
    # era. Current rules take precedence over launch website figures.
    sample("Formula listed or minimum mass 2023–25","kg",[798,798,800],"AMR W15 weight25")
    weights = []
    for key, where in [("imsa", "VIR"), ("imsa2", "Sebring test")]:
        units = re.findall(r"\b(1[23]\d\d)\s+[4-9]\d{3}\s+\d{2,3}\.\d", read(key))
        sample("GT3 GTD " + where + " dry minimum without driver", "kg", units, key, 9)
        weights.extend(units)
    sample("GT3 GTD both events", "kg", weights, "imsa imsa2", 18)
    fia = re.findall(r"^\s*GT3-\d+\s+.*?\b1[23]\d\d\s+\d+\s+(1[23]\d\d)\s+P\d+",read("gt26"),re.M)
    sample("2026 FIA GT World Cup minimum weight","kg",fia,"gt26",8)
    sample("GT3 published engine ratings", "kW", [404, 416, 430], "amgEngine porsche audi")
    lap_times = []
    speeds = []
    for index, log in enumerate(["gtYas1", "gt2laps", "gtYas3", "gt4laps"], 1):
        sheet = f"gulf25{index}fast"
        laps = re.findall(r"^ *(\d+)\s+.*GT3\s+(?:PA?|A)\s+([12]:\d\d\.\d\d\d)\s+\d+", read(sheet), re.M)
        # Match each classified driver time to its own session's sector log.
        # Refuse ambiguous matches instead of substituting the fastest trap.
        entries = re.split(r"(?m)^ *(\d+) +[^\n]*\n +l *ap +Sect", read(log), flags=re.I)
        cars = dict(zip(entries[1::2], entries[2::2]))
        for number, t in laps:
            pairs = re.findall(r"([12]\d\d\.\d)\s+(\d:\d\d\.\d\d\d)", cars[number])
            matches = [s for s, time in pairs if time == t]
            if len(matches) != 1:
                raise ValueError(f"Ambiguous {sheet} time {t}: {matches}")
            speeds.append(float(matches[0]))
            lap_times.append(seconds(t))
    sample("Yas 2025 GT3 fastest classified laps", "s", lap_times, "gulf251fast–gulf254fast", 69)
    sample("Yas 2025 GT3 top speeds on those laps", "km/h", speeds, "gtYas1 gt2laps gtYas3 gt4laps", 69)
    times = [seconds(x) for x in re.findall(r"2:\d\d\.\d\d\d", read("gtSpa"))]
    sample("Spa 2025 GT3 Superpole", "s", times, "gtSpa", 19)
    weights = [
        int(re.search(r"minimum racing weight of the car is (\d+) kg", read(name), re.I)[1])
        for name in ["cup24", "cup25", "cup26"]
    ]
    sample("Cup V minimum racing mass 2024–26", "kg", weights, "cup24 cup25 cup26")
    for name, event, title in [
        ("cupSpa", "Spa 2025", "Qualifying 1"),
        ("cupPor", "Portimão 2024", "Qualifying - 1"),
    ]:
        block = read(name).split(title, 1)[1]
        times = re.findall(r"^ *\d+ +\d*.*?(2:\d\d\.\d\d\d)", block, re.M)[:10]
        times = list(map(seconds, times))
        if times != sorted(times):
            raise RuntimeError("Unsorted or incomplete classification")
        sample(event + " Cup Q1 first 10", "s", times, name, 10)
    # Additional sessions were acquired after the stock cars were frozen.
    # Compare the first ten classification times on a consistent basis.
    for tag, label in [
        ("gtBrands", "Brands Hatch 2025 GT3 Q1"),
        ("gtSep", "Sepang 2025 GT3 Q2"),
        ("gtSilverQ2", "Silverstone 2025 GT3 Q2"),
        ("cupJar", "Jarama 2022 Cup Q1"),
        ("f1ind", "Indianapolis 2000 Formula qualifying"),
        ("gtHok", "Hockenheim 2024 GT3 Q1"),
        ("gtCota", "COTA 2025 GT3 Q2"),
        ("gtPort", "Portimão 2026 GT3 Q1"),
        ("gtRing", "Red Bull Ring 2025 GT3 Q1"),
        ("cupHok", "Hockenheim 2024 Cup Q1"),
        ("cupRing", "Red Bull Ring 2024 Cup V"),
    ]:
        raw = read(tag)
        page = raw.split("Qualifying - 1", 1)[1] if tag == "cupHok" else raw
        first = page.split("\f", 1)[0]
        if tag == "cupRing":
            first = "\n".join(row for row in first.splitlines() if "Cup V " in row)
        laps = re.findall(r"[12]:\d\d\.\d{3}", first)[:10]
        if len(laps) != 10 or laps != sorted(laps):
            raise ValueError(f"{label} classification changed")
        sample(label + " first 10", "s", list(map(seconds, laps)), tag, 10)
        if tag in ("gtPort", "gtRing"):
            # Identical lap times in Portugal. Match *both* lap number and
            # classified time, keeping the trap reading from that exact lap.
            tokens = re.findall(r"\s(\d+)\s+(1:\d\d\.\d{3})\b", first)[:10]
            sectors = re.findall(
                r"\b(\d+)\s+[12]\s+(1:\d\d\.\d{3})\s+(?:\S+\.\d{3}\s+){3}\s*(\d{3}\.\d)\b", raw
            )
            if [t for _, t in tokens] != laps:
                raise ValueError("Missing lap number")
            traps = []
            for number, tm in tokens:
                (speed,) = [k for i, t, k in sectors if t == tm and i == number]
                traps.append(float(speed))
            sample(label + " trap first 10", "km/h", traps, tag, 10)
    sectors = re.findall(r"\b(2:\d\d\.\d{3})\s+(?:\S+\.\d{3}\s+){3}\s*(\d{3}\.\d)\b",read("cupSpa1"))
    first = read("cupSpa").split("Qualifying 1",1)[1].split("\f",1)[0]
    traps = []
    for tm in re.findall(r"2:\d\d\.\d{3}",first)[:10]:
        (speed,) = [speed for lap,speed in sectors if lap == tm]
        traps.append(float(speed))
    sample("Spa 2025 Cup Q1 trap first 10","km/h",traps,"cupSpa cupSpa1",10)
    with (report / "production-sectors.csv").open() as f:
        gt = [row for row in csv.DictReader(f) if row["layout"]=="yas-marina-gp"]
    for field,label in [(lambda row:row["amg"]=="True","AMG"),(lambda row:row["group"]=="P","P classification")]:
        source = [row for row in gt if field(row)]
        sample("Yas 2025 GT3 "+label+" best laps","s",[row["lapS"] for row in source],"production-sectors.csv")
        sample("Yas 2025 GT3 "+label+" trap","km/h",[row["trapKph"] for row in source],"production-sectors.csv")
    # Small mixed grids. Keep every Cup V entrant in class, exclude guest
    # ("G") and older-generation cars. TSL's V II badge includes a space.
    for key,name,n in (("tslBrandQ","Brands Hatch 2024 Cup V",3),("tslSilQ","Silverstone 2025 Cup V",5)):
        entries = [row for row in read(key).splitlines() if re.match(r"^\s*\d+\s+\d+\*?\s+",row)
                   and "Renault Clio" in row and not re.search(r"\sG\s",row)]
        if key=="tslBrandQ":
            assert all("Clio V II" in row for row in entries)
        times=[seconds(re.search(r"\d:\d\d\.\d{3}",row)[0]) for row in entries]
        sample(name,"s",times,key,n)
    # The final qualifying phase has three times for each of the top ten.
    combined=[]
    for key,year in (("sep16",2016),("fcsep",2017)):
        page=read(key)
        phases=re.findall(r"(?:\d:\d\d\.\d\d\d\s+){2}(\d:\d\d\.\d\d\d)",page)
        times=list(map(seconds,phases))
        assert times==sorted(times)
        sample(f"Sepang {year} Formula Q3","s",times,key,10)
        combined.extend(times)
    sample("Sepang 2016–17 Formula Q3","s",combined,"sep16 fcsep",20)
    # Indianapolis was visited in several qualifying formats. Extract
    # the ten classified times (Q3 in 2006–07), never each driver's
    # fastest result across different phases. Keep seasons separate.
    for year in range(2001,2008):
        key=f"ind{year}"
        phase="Q3" if year>=2006 else "qualifying"
        pattern=r"(?:\d:\d\d\.\d\d\d\s+){2}(\d:\d\d\.\d\d\d)" if year>=2006 else r"1:\d\d\.\d{3}"
        times=list(map(seconds,re.findall(pattern,read(key))[:10]))
        assert times==sorted(times)
        sample(f"Indianapolis {year} Formula {phase} first 10","s",times,key,10)
    # Independent check on the starting mass. These are homologated
    # configurations, not a frequency-weighted sample of the entry list.
    weights=[int(v) for v in re.findall(r"GT3-\d+ +[^\n]+? +12\d\d +\d+ +(1[23]\d\d)\s+",read("sroSep25"))]
    sample("Sepang 2025 SRO GT3 without driver","kg",weights,"sroSep25",10)
    with (report / "references.csv").open("w") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["sample", "units", "count", "min", "p25", "median", "p75", "max", "sources"])
        out.writerows(rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace/research"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--fetch", action="store_true")
    a = ap.parse_args()
    write(a.report, a.workspace, a.fetch)
