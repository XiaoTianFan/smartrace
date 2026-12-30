"""Register the authored road ribbon and observed timing loops on each version's base map.

All length arguments below are forward metres, including for a reverse simulation.
Idempotent so the three hand-authored Indianapolis records can be updated too.
"""

import csv
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
with (ROOT / "docs/pace/timing-maps.csv").open() as data:
    # Keep Portimão's previously published circuit splits. Its 2021 Formula
    # meeting used a different track length distribution in two sectors.
    PHASE = {r["layout"]:r for r in csv.DictReader(data)
             if "26Loops" not in r["source"] and r["layout"]!="portimao-gp"}
PHASE["sepang-gp"] = json.loads((ROOT / "docs/pace/sepang-gates.json").read_bytes())["stations"]
INDY = {"indy-f1-2000": 7.0, "indy-gp-historic": 7.5, "indy-scca-runoffs": 7.0, "indy-sport-historic": 8.0}
# Forward half width, followed by (side, added asphalt, start, end, blend distance).
# Same widening as the Blender roads. Yas T9 is the post-2021 banked layout.
WIDTHS = {
    "yas-marina-gp": (6.5, [(-1, 7, 1302, 1341, 83), (1, 2.5, 3513, 3680, 96), (-1, 2.5, 3513, 3680, 96)]),
    # The 2016 redesign moved the white lines inward at T1 and T15.
    # The wider asphalt becomes runoff outside the 16 m racing surface.
    "sepang-gp": (8.0, []),
    "cota-gp": (7.25, [(-1, 0.665, 582, 665, 100)]),
    "istanbul-gp": (8.0, [(-1, 2.75, 449, 497, 90)]),
}
SLOPE = {
    # The designer reports a 1 m increase in inner kerb height relative
    # to the old profile, NOT a surveyed 1 m drop across today's width.
    # Model a 4% adverse slope at the centre. The quadratic term below
    # leaves the outside nearly level. Lateral height difference 0.64 m.
    "sepang-gp": (-.04, 5132, 5165, 77),
    "yas-marina-gp": (0.05, 3513, 3680, 96),
    "indy-f1-2000": (-math.tan(math.radians(9.2)), 3345, 3750, 130),
    "indy-gp-historic": (-math.tan(math.radians(9.2)), 3380, 3785, 130),
}
ROAD_NOTE = "Road width follows the modelled ribbon. Local transitions are estimated and the usable line stays inside the asphalt."
BANK_NOTE = "The banked turn uses an estimated cross-slope transition. Other corners are treated as level across the road."
SECTOR_NOTE = "Timing loops estimated from the FIA circuit map. The control line can differ from the study origin."
SEPANG_NOTE = "Timing sectors use the distances published by TSL Timing. The finish line is estimated from the Sepang event map."


def window(s, start, end, blend, slope=False):
    t = max(0, min(1, (s - start + blend) / blend, (end - s + blend) / blend))
    return t**3 * (10 + t * (-15 + 6 * t)) if slope else t * t * (3 - 2 * t)


def update(track):
    key = track["id"]
    length = track["lengthM"]
    if key in PHASE:
        ref = PHASE[key]
        stations = [int(ref[k]) for k in ("finish","int1","int2")]
        for i, sector in enumerate(track["timingSectors"]):
            sector.update(
                startU=round(stations[i] / length, 9),
                endU=round(stations[(i + 1) % 3] / length, 9),
                quality="estimated",
                note=SEPANG_NOTE if key=="sepang-gp" else SECTOR_NOTE,
            )
    if key not in WIDTHS and key not in INDY:
        return track
    for p in track["centerline"]:
        s = p["u"] * length
        if key in INDY:
            signed = (s + length / 2) % length - length / 2
            w = max(INDY[key], 7.62 * window(signed, -221, 245, 180))
            if key in SLOPE:
                _, a, b, _ = SLOPE[key]
                w = max(w, 9.144 * window(s, a, b, 95))
            left = right = w
        else:
            left, sections = WIDTHS[key]
            right = left
            for side, d, a, b, r in sections:
                offset = d * window(s, a, b, r)
                if side == 1:
                    left += offset
                else:
                    right += offset
        p.update(widthLeftM=round(left, 5), widthRightM=round(right, 5))
        if key in SLOPE:
            slope, a, b, r = SLOPE[key]
            # The published IMS crown and original loft used this transition.
            if key in INDY:
                t = max(0, min(1, (s - a + 74) / 130, (b + 74 - s) / 130))
                weight = t**3 * (10 + t * (-15 + 6 * t))
            else:
                weight = window(s, a, b, r, True)
            p["bankDeg"] = round(math.degrees(math.atan(weight * slope)), 5) or 0
            if key == "sepang-gp":
                p.pop("crossfallRate1pm", None)
                rate = round(.005 * weight, 8)
                if rate:
                    p["crossfallRate1pm"] = rate
    notes = [
        n
        for n in track["modelNotes"]
        if n not in (ROAD_NOTE, BANK_NOTE)
        and not n.startswith(
            ("Constant model road width", "Road widths are modeled constants", "Constant track width")
        )
    ]
    if key in SLOPE:
        notes = [n for n in notes if not n.startswith("Elevation and banking are set to zero")]
        track["quality"]["banking"] = "estimated"
        notes.append(BANK_NOTE)
    if key == "sepang-gp":
        track["description"] = "Malaysian Grand Prix layout with two long straights and 15 turns. The final hairpin uses an estimated profile for the 2016 redesign."
        source_id = "sepang-2016-design"
        track["sources"] = [r for r in track["sources"] if r["id"] != source_id] + [dict(
            id=source_id, title="Jarno Zaffelli on the Sepang redesign, Crash.net",
            url="https://www.crash.net/motogp/feature/230271/1/zaffelli-explains-new-turn-15-at-sepang",
            accessed="2026-12-30", supports=["width", "banking"],
            notes="The designer describes the two revised limits and the raised inner kerb. The local slopes are estimates."
        )]
        detail = "The 2016 redesign moved the outer limits at T1 and T15. The model uses 16 m between limits. T15 has an estimated adverse slope, steepest near the inside. The exact cross section is unknown."
        notes = [n for n in notes if n != detail and n != BANK_NOTE
                 and not n.startswith(("2016resurfacing","Constant road width", "Banking is"))] + [detail]
    track["modelNotes"] = [*notes, ROAD_NOTE]
    return track


def refresh():
    all_tracks = []
    for filename in ("tracks.json", "tracks-grandprix.json"):
        path = ROOT / "src/data" / filename
        tracks = [update(t) for t in json.loads(path.read_bytes())]
        all_tracks.extend(tracks)
        options = (
            dict(indent=2) if filename == "tracks.json" else dict(ensure_ascii=False, separators=(",", ":"))
        )
        path.write_text(json.dumps(tracks, **options) + "\n")
    (ROOT / "public/circuits/tracks.json").write_text(
        json.dumps(all_tracks, ensure_ascii=False, separators=(",", ":")) + "\n"
    )


if __name__ == "__main__":
    refresh()
