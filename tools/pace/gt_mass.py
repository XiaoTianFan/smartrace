"""Check the GT3 mass choice across sporting bodies, events and model variants.

Each row in a technical bulletin gets one vote in its event. Repeated
models, test sessions and balance-of-performance adjustments mean these
are descriptive distributions. Do not count them as independent cars.
Only summaries of the weight column are exported.
"""

import argparse
import csv
import re
from pathlib import Path

import numpy as np

from reference_stats import text_reader

# Count sheet rows, including older evolutions if they have a published value.
IMSA = [
    ("imsaMosport24", "2024 CTMP", 11),
    ("imsaAtlanta", "2024 Road Atlanta", 11),
    ("imsa2", "2025 Sebring test", 9),
    ("imsaGlen", "2025 Watkins Glen", 9),
    ("imsaMosport25", "2025 CTMP", 9),
    ("imsa", "2025 VIR", 9),
    ("imsaDaytona", "2026 Daytona", 10),
    ("imsaDetroit", "2026 Detroit", 7),
]
SRO = [
    ("sroSep25", "2025 Sepang", 10),
    ("sroLongBeach", "2025 Long Beach", 10),
    ("sroCota", "2025 COTA", 9),
    ("sroSebring", "2025 Sebring", 9),
    ("sroNurburgring", "2025 Nürburgring", 9),
    ("sroSpielberg", "2025 Red Bull Ring", 9),
    ("sroIndy", "2025 Indianapolis", 8),
]


def imsa(text):
    table = re.split(r"\bGTD\s+(?:Vehicles|Minimum)\b", text, maxsplit=1)[1]
    assert "Fuel/Driver" in table
    # Includes wrapped car names. No other four-digit quantities in this
    # range occur in the GTD tables in these issues.
    masses = [int(n) for n in re.findall(r"\b(1[234]\d\d)\b(?=\s)", table)]
    amg = [int(n) for n in re.findall(r"Mercedes\s+AMG GT3\s+(1[234]\d\d)\b", table)]
    return masses, amg


def sro(text):
    assert re.search(r"without(?:\s+mm)?\s+driver", text, re.I)
    matches = re.findall(
        r"^(.+?GT3-\d{3}.*?)\s+(1[23]\d\d)\s+([+-]?\d+)\s+(1[234]\d\d)\s",
        text,
        re.M,
    )
    masses, amg = [], []
    for model, stock, ballast, final in matches:
        assert int(stock) + int(ballast) == int(final)
        masses.append(int(final))
        if "GT3-042" in model:
            amg.append(int(final))
    return masses, amg


def write(report, store, fetch):
    read = text_reader(report, store, fetch)
    rows = []

    def summary(series, label, values, source, sub=None):
        stats = np.quantile(values, [0, 0.25, 0.5, 0.75, 1])
        rows.append([series, label, len(values), *stats, sub or "", source])
        return stats[2]

    for series, sheets, parse in [("IMSA", IMSA, imsa), ("SRO", SRO, sro)]:
        aggregate, events, same = [], [], []
        for key, name, expected in sheets:
            masses, amg = parse(read(key))
            assert len(masses) == expected and len(amg) == int(key != "imsaDetroit"), (
                key
            )
            events.append(summary(series, name, masses, key, amg[0] if amg else None))
            aggregate.extend(masses)
            same.extend(amg)
        keys = " ".join(key for key, *_ in sheets)
        summary(series, "All model rows", aggregate, keys)
        summary(series, "Event medians", events, keys)
        summary(series, "AMG only", same, keys)

    # A separate entry-weighted study. Check the driver compensation rule
    # directly and exclude these entries from the event-by-model statistics.
    entries = re.findall(
        r"^.+?\s+(\d\d)\s+(\d{1,2})\s+(1[234]\d\d)\s+(1[234]\d\d)\s*$",
        read("sroSpaBallast"),
        re.M,
    )
    assert len(entries) == 71
    running = []
    for row in entries:
        avg, ballast, bop, total = map(int, row)
        assert avg + ballast == 85 and bop + ballast == total
        running.append(total + avg)
    summary(
        "SRO", "Spa 2025 with pairing average and ballast", running, "sroSpaBallast"
    )
    with (report / "gt-mass.csv").open("w", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(
            [
                "series",
                "scope",
                "n",
                "minKg",
                "p25Kg",
                "medianKg",
                "p75Kg",
                "maxKg",
                "amgKg",
                "sources",
            ]
        )
        out.writerows(rows)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace/research"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--fetch", action="store_true")
    a = ap.parse_args()
    write(a.report, a.workspace, a.fetch)
