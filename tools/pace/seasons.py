"""Build year-specific Q3 fields for the layouts with multiple sampled seasons."""

import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from envelopes import curves
from stops import build
from wing import spans


def write(work, report, output):
    profiles = curves(work, report, False, by_year=True)
    stops = build(work, report, False, by_year=True)
    benchmarks = defaultdict(list)
    extra = set()
    for file in ("qualifying.csv", "historical.csv", "guide-fields.csv"):
        with (report / file).open() as f:
            for r in csv.DictReader(f):
                season = r["layout"], int(r["year"])
                benchmarks[season].append(r)
                if file == "guide-fields.csv":
                    extra.add(season)

    result = defaultdict(dict)
    for (key, year), profile in profiles.items():
        if year >= 2026:
            continue
        rows = benchmarks[key, year]
        assert len(rows) == profile["count"]
        zones = []
        for row in rows:
            assert row["peakKph"]
        with (report / "wing-check.csv").open() as f:
            for row in csv.DictReader(f):
                if row["layout"] == key and int(row["year"]) == year:
                    zones.append(int(row["actualEvents"]))
        if (key,year) in extra:
            # Use the same 40 m event threshold as the main DRS audit.
            assert not zones
            length=json.loads((work/"roads"/f"{key}-forward-road.json").read_bytes())["length"]
            for r in rows:
                with np.load(work/"archive"/f"{r['event']}-{year}-{r['rank']}.npz") as trace:
                    active=np.interp(np.arange(length),trace["s"],trace["open"],period=length)>.5
                zones.append(sum((b-a)%len(active)>=40 for a,b in spans(active)))
        assert len(zones) == len(rows)

        def quartiles(name):
            return (
                np.percentile([float(r[name]) for r in rows], [25, 50, 75])
                .round(3)
                .tolist()
            )

        # Ignore isolated spurious DRS changes unless the field agrees.
        result[key][year] = dict(
            profile=profile,
            stops=stops[key, year],
            lapS=quartiles("lapS"),
            peakKph=quartiles("peakKph"),
            activations=int(np.median(zones)),
            **({"separate": True} if (key,year) in extra else {}),
        )
    root = output / "qualifying-years"
    root.mkdir(exist_ok=True, parents=True)
    groups = {k: y for k, y in result.items() if len(y) > 1}
    for name, years in groups.items():
        (root / f"{name}.json").write_text(
            json.dumps(years, separators=(",", ":")) + "\n"
        )
    (output / "qualifying-year-index.json").write_text(
        json.dumps(sorted(groups)) + "\n"
    )
    print(
        "Season drill-down",
        len(groups),
        "layouts",
        sum(map(len, groups.values())),
        "sessions",
    )


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--output", type=Path, default=Path("src/data"))
    args = ap.parse_args()
    write(args.workspace, args.report, args.output)
