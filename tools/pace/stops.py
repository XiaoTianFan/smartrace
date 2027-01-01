"""Summarize repeated braking events on each usable full qualifying lap.

Use absolute driving distance in the same registration as the charts.
No shifts on individual corners, no extrapolation of a pedal pressure.
The prior and comparison years are never pooled across the 2026 change.
"""

from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from archive import Archive, collect, archive_rows, SESSIONS, GUIDE_SESSIONS
from telemetry import GROUPS, Feed, braking, lap_channels, save_csv

METRICS = ("onset", "lead", "brakeSeconds", "releaseBeforeMin", "station",
           "minKph", "approachKph", "recovery")


def for_laps(work, report, fetch, guides=False):
    phase = json.loads((report/"alignment.json").read_bytes())
    phase.update(json.loads((report/"era-alignment.json").read_bytes()))
    feed = Feed(work/"raw",fetch)
    for session, (layout, year) in GROUPS.items():
        key = layout if year<2026 else layout+"-2026"
        for lap in feed.selected(session):
            yield key,layout,phase.get(key,phase[layout])["phase"],feed,lap,year
    # Only the archived events with acceptable registered positions.
    lookup = {(r["layout"],int(r["year"]),int(r["rank"])):float(r["phaseM"])
              for r in archive_rows(report,guides) if r["phaseM"]}
    sessions = SESSIONS | GUIDE_SESSIONS if guides else SESSIONS
    archive = Archive(work,fetch)
    for _,layout,year,lap in collect(archive,sessions):
        anchor = lookup.get((layout,year,lap["rank"]))
        if anchor is not None:
            yield layout,layout,anchor,archive,lap,year


def collect_events(events, key, road, ch):
    """Associate one braking interval per corner and lap in track metres."""
    length = road["length"]
    chosen = {}
    for event in braking(ch):
        # A tight chicane can place the minimum in the following turn.
        # Label by the midpoint from brake release to minimum speed.
        # This changes no distances, timestamps or reference samples.
        slow = int(np.argmin(abs(ch["track"]-event["station"])))
        released = np.interp(ch["time"][slow]-event["releaseBeforeMin"], ch["time"], ch["station"])
        label = event["station"] + .5*(released - ch["station"][slow])
        def distance(turn):
            return abs((turn["apexM"]-label+length/2)%length-length/2)
        turn = min(road["corners"],key=distance)
        if distance(turn) > 90:
            continue
        name = turn["id"]
        drop = event["approachKph"] - event["minKph"]
        if name not in chosen or drop>chosen[name][0]:
            chosen[name] = (drop,event)
    for name,(_,event) in chosen.items():
        events[key][name].append(event)


def summarize_stops(events, count):
    result,table = {},[]
    for key,turns in events.items():
        result[key] = {}
        for name,rows in turns.items():
            # A single Q3 lap never creates a template for a bend.
            if len(rows) < max(3, np.ceil(2*count[key]/3)):
                continue
            medians = dict(n=len(rows), bands={})
            for metric in METRICS:
                values = np.array([r[metric] for r in rows])
                values = values[np.isfinite(values)]
                if not len(values):
                    continue
                q25,mid,q75 = np.quantile(values,[.25,.5,.75])
                table.append(dict(track=key,turn=name,metric=metric,observed=len(values),events=len(rows),
                                  laps=count[key],q25=q25,median=mid,q75=q75))
                # >4 s to recover = right censored. Never describe the few
                # successful recoveries as a typical exit for the full sample.
                if len(values)*2 <= len(rows):
                    continue
                if metric in ("onset","lead","approachKph","brakeSeconds","releaseBeforeMin","minKph","recovery"):
                    medians[metric] = round(float(mid),3)
                    medians["bands"][metric] = [round(float(v),3) for v in [q25,q75]]
                if metric=="recovery":
                    medians["returns"] = len(values)
            result[key][name] = medians
    return result,table


def build(work,report,fetch,by_year=False):
    events = defaultdict(lambda:defaultdict(list))
    count = defaultdict(int)
    for key,layout,phase,feed,lap,year in for_laps(work,report,fetch,by_year):
        if by_year:
            key=(layout,year)
        road = json.loads((work/"roads"/f"{layout}-forward-road.json").read_bytes())
        length = road["length"]
        ch = lap_channels(feed,lap,length)
        ch["track"] = (ch["station"]-phase)%length
        count[key] += 1
        collect_events(events, key, road, ch)
    result,table = summarize_stops(events, count)
    if by_year:
        return result
    save_csv(report/"stops.csv",table)
    target=Path("src/data/qualifying-stops.json")
    target.write_text(json.dumps(result,separators=(",",":"))+"\n")
    print(f"{sum(map(len,result.values()))} stops from {sum(count.values())} laps")
    for k,v in result.items():
        print(k, count[k], " ".join(v))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workspace",type=Path,default=Path("qa/pace"))
    ap.add_argument("--report",type=Path,default=Path("docs/pace"))
    ap.add_argument("--fetch",action="store_true")
    a=ap.parse_args()
    build(a.workspace,a.report,a.fetch)
