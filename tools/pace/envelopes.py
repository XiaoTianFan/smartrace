"""Pointwise field distributions for the optional replay comparison.
Generate approximately 20 m bins from historical Q3 laps. No real driver's
trace, raw position, track identifier from the feed, or car setup is exported.
"""

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from archive import archive_rows
from telemetry import Feed, GROUPS, lap_channels, align


def curves(work, report, fetch, by_year=False):
    feed = Feed(work / "raw", fetch)
    phase = json.loads((report / "alignment.json").read_bytes())
    phase.update(json.loads((report / "era-alignment.json").read_bytes()))
    groups = defaultdict(list)
    for key, (layout, year) in GROUPS.items():
        road = json.loads((work / "roads" / f"{layout}-forward-road.json").read_bytes())
        length = road["length"]
        n = round(length / 20)
        # Twenty approximately 1 m samples symmetrically around each station.
        bins = (np.arange(n)[:, None] + (np.arange(20) - 9.5) / 20) * length / n
        name = layout if year < 2026 else layout + "-2026"
        if by_year:
            name=(layout,year)
        for lap in feed.selected(key):
            ch = lap_channels(feed, lap, length)
            align(feed, lap, ch, np.asarray(road["road"]), length)
            s = ch["station"] - phase.get(name,phase[layout])["phase"]

            def at(k):
                return np.interp(bins, s, ch[k], period=length)

            # The brake switch is binary. Count the proportion of the
            # interval with the switch set, never an inferred pressure.
            groups[name].append(
                dict(
                    speed=at("speed").mean(axis=1),
                    throttle=at("throttle").mean(axis=1),
                    braking=100 * (at("brake") > .5).mean(axis=1),
                    turning=at("proxy").mean(axis=1),
                    gear=np.median(at("gear"), axis=1),
                )
            )
            # DRS was replaced by a different active-aero system in 2026.
            if year < 2026:
                groups[name][-1]["wing"] = 100 * (at("open") > .5).mean(axis=1)
    # Historical positions pass independent gates in archive.py.
    for row in archive_rows(report, guides=by_year):
        if not row["phaseM"]:
            continue
        name=row["layout"]
        L=json.loads((work/"roads"/f"{name}-forward-road.json").read_bytes())["length"]
        if by_year:
            name=(name,int(row["year"]))
        n=round(L/20)
        m=(np.arange(n)[:,None]+(np.arange(20)-9.5)/20)*L/n
        with np.load(work/"archive"/f"{row['event']}-{row['year']}-{row['rank']}.npz") as trace:
            def values(k):
                return np.interp(m,trace["s"],trace[k],period=L)
            groups[name].append(dict(speed=values("speed").mean(axis=1),
                throttle=values("throttle").mean(axis=1),braking=100*(values("brake")>.5).mean(axis=1),
                gear=np.median(values("gear"),axis=1),
                wing=100*(values("open")>.5).mean(axis=1)))
            if "proxy" in trace.files:
                groups[name][-1]["turning"]=values("proxy").mean(axis=1)
    return summarize(groups, by_year)


def summarize(groups, by_year=False):
    """Quartiles and peer error with identical scales on all circuit packs."""
    grouped = {}
    for name, rows in sorted(groups.items()):
        assert len(rows) >= 4
        summary = {"peerGap": {}}
        for metric in ("speed","throttle","braking","turning","gear","wing"):
            a = np.array([r[metric] for r in rows if metric in r])
            if metric == "turning" and len(a)!=len(rows):
                # Count the smaller subset explicitly. Never fill bad
                # historical positions with the model's own turning profile.
                summary["turningCount"]=len(a)
            if metric == "wing":
                new_rules = name[1]==2026 if by_year else name.endswith("-2026")
                assert len(a) == (0 if new_rules else len(rows))
                if len(a):
                    assert np.all((a.mean(axis=1)>5) & (a.mean(axis=1)<60))
            if not len(a):
                continue
            # Per-section reference for the chart. Leave each lap out of
            # the field, then compare it against the median of the others.
            # Rounding is applied to both sides just as on the public plot.
            assert len(a) >= 4 and np.all(np.isfinite(a))
            rounded = np.round(a, 1 if metric == "turning" else 0)
            other = np.stack([np.median(np.delete(a, i, axis=0), axis=0) for i in range(len(a))])
            delta = rounded - np.round(other, 1 if metric == "turning" else 0)
            # Store tenths or hundredths as integers to keep the lazy chart small.
            scale = 100 if metric in {"turning", "gear"} else 10
            summary["peerGap"][metric] = np.rint(scale * np.abs(delta).mean(axis=0)).astype(int).tolist()
            p = np.percentile(a, [25, 50, 75], axis=0)
            summary[metric] = (
                p.round(1).tolist() if metric == "turning" else np.rint(p).astype(int).tolist()
            )
        grouped[name] = dict(count=len(rows), **summary)
    return grouped


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace", type=Path, default=Path("qa/pace"))
    ap.add_argument("--report", type=Path, default=Path("docs/pace"))
    ap.add_argument("--output", type=Path, default=Path("src/data/qualifying-curves.json"))
    ap.add_argument("--fetch", action="store_true")
    args = ap.parse_args()
    data = curves(args.workspace, args.report, args.fetch)
    args.output.write_text(
        "{\n" + ",\n".join("  " + json.dumps(k) + ":" + json.dumps(v, separators=(",", ":")) for k, v in data.items())
        + "\n}\n"
    )
