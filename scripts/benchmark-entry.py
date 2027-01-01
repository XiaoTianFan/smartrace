"""Compare the initial HTML, linked JS/CSS, active road page and one stock lap.

    python3 scripts/benchmark-entry.py /path/to/earlier/dist dist > startup.csv

Model a cold stock map load with the same gzip encoder for both builds.
Do not count fonts, the social card, renderer, audio or user-opened panels.
"""

import csv
import gzip
import re
import sys
from functools import lru_cache
from pathlib import Path
from statistics import median


@lru_cache(maxsize=None)
def compressed(path: Path) -> int:
    return len(gzip.compress(path.read_bytes(), compresslevel=6, mtime=0))


def inventory(build: Path):
    html = build / "index.html"
    links = re.findall(r'(?:src|href)="/(assets/[^"]+\.(?:js|css))"', html.read_text())
    assert len(links) == len(set(links)) and len(links) >= 2
    shell = compressed(html) + sum(compressed(build / name) for name in links)
    pages = {}
    for page in (build / "assets").glob("lines-*.js"):
        assert page.name not in html.read_text()
        # Vite's eight-character digest can itself contain a hyphen.
        match = re.fullmatch(r"lines-(.+)-[\w-]{8}", page.stem)
        assert match, page.name
        track = match.group(1)
        assert track not in pages
        pages[track] = compressed(page)
    data = {}
    for lap in build.glob("assets/*/drive/laps/*.slp"):
        track, vehicle, direction = lap.stem.split(".")
        key = (track, vehicle, direction)
        assert key not in data
        assert lap.read_bytes()[:2] == b"\x1f\x8b"
        road = pages[track] if pages else 0
        data[key] = shell, road, lap.stat().st_size
    assert data and (not pages or set(pages) == {key[0] for key in data})
    return data


def main():
    previous, current = map(inventory, map(Path, sys.argv[1:]))
    assert previous.keys() <= current.keys(), 'Missing a layout or replay from the previous release'
    out = csv.writer(sys.stdout, lineterminator="\n")
    out.writerow(["layout", "vehicle", "direction", "previousShellB", "previousPageB",
                  "previousReplayB", "currentShellB", "currentPageB", "currentReplayB",
                  "previousTotalB", "currentTotalB", "savedPct"])
    changes = []
    for key, b in sorted(current.items()):
        if key not in previous:
            out.writerow([*key, "", "", "", *b, "", sum(b), ""])
            continue
        a = previous[key]
        changes.append(100 * (sum(a) - sum(b)) / sum(a))
        out.writerow([*key, *a, *b, sum(a), sum(b), round(changes[-1], 3)])
    print("Shared stock cases", len(changes), "of", len(current), "reduction (%) min, median, max",
          *(round(v, 3) for v in [min(changes), median(changes), max(changes)]), file=sys.stderr)


if __name__ == "__main__":
    main()
