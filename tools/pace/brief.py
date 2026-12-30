"""Reproduce the illustrated 2.0 study after all offline phases.

The charts, distributions, track map and per-circuit table use the study
files. Captions and highlighted comparisons describe this edition. Review
them when publishing a different car, event sample or optimization run.
"""

import argparse
from tempfile import TemporaryDirectory
from fontTools.ttLib import TTFont as FontSource
from figures import report as charts
from pathlib import Path
import csv, json
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
import numpy as np
import fitz

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--output",
    type=Path,
    default=Path("public/optimization/SmartRace-Physics-and-Racing-Lines.pdf"),
)
parser.add_argument(
    "--noto",
    type=Path,
    default=Path("/usr/share/fonts/truetype/noto"),
    help="Directory containing NotoSans-Regular.ttf and NotoSans-Bold.ttf",
)
options = parser.parse_args()
out = options.output
temp = TemporaryDirectory(prefix="smartrace-brief-")
art = Path(temp.name)
for family, weights in [
    ("barlow-condensed", (600, 700)),
    ("ibm-plex-mono", (400, 600)),
]:
    for weight in weights:
        folder = Path("node_modules/@fontsource") / family / "files"
        with FontSource(
            folder / f"{family}-latin-{weight}-normal.woff", recalcTimestamp=False
        ) as face:
            face.flavor = None
            face.save(art / f"{family}-{weight}.ttf")
work = Path("qa/pace")
charts(work, work, Path("docs/pace"), work / "previous", pdf_dir=art)
data = Path("docs/pace")
base = "https://smartrace.xiaotianfanx.com/"
git = "https://github.com/XiaoTianFan/smartrace/"
notes = git + "tree/master/docs/pace"
file = git + "blob/master/docs/pace/"
app = base + "?view=driver&track=yas-marina-gp&car=aeroFormula&panel=pace"
W, H = 1152, 720
BG = "#0C1219"
PANEL = "#13202B"
SUB = "#172935"
LINE = "#30414F"
INK = "#EDF4F4"
MUTE = "#AEC1CF"
GREEN = "#D1F66D"
BLUE = "#64C5FF"
ORANGE = "#FF9775"
for name, path in (
    ("Strong", art / "barlow-condensed-700.ttf"),
    ("Label", art / "barlow-condensed-600.ttf"),
    ("Code", art / "ibm-plex-mono-400.ttf"),
    ("CodeBold", art / "ibm-plex-mono-600.ttf"),
    ("Plain", options.noto / "NotoSans-Regular.ttf"),
    ("Bold", options.noto / "NotoSans-Bold.ttf"),
):
    fm.registerFont(TTFont(name, str(path)))
c = Canvas(str(art / "body.pdf"), pagesize=(W, H), pageCompression=1)
titles = []
figures = {}
over = []


def string(s, font, size):
    return fm.stringWidth(s, font, size)


def fill(col):
    c.setFillColor(HexColor(col))


def rect(x, y, w, h, color):
    fill(color)
    c.rect(x, H - y - h, w, h, fill=1, stroke=0)


def line(x1, y1, x2, y2, color=LINE, width=0.8):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(width)
    c.line(x1, H - y1, x2, H - y2)


def dot(x, y, r, col):
    fill(col)
    c.circle(x, H - y, r, fill=1, stroke=0)


def t(x, y, s, size=16, font="Plain", col=INK, align="L", limit=None):
    text = str(s)
    w = string(text, font, size)
    if limit and w > limit:
        over.append((len(titles), text[:65], round(w), limit))
    fill(col)
    c.setFont(font, size)
    if align == "R":
        x -= w
    if align == "C":
        x -= w / 2
    c.drawString(x, H - y, text)
    return w


def para(x, y, w, txt, size=15, leading=22, col=MUTE, font="Plain"):
    cur = ""
    for word in txt.split():
        cand = (cur + " " + word).strip()
        if cur and string(cand, font, size) > w:
            t(x, y, cur, size, font, col)
            y += leading
            cur = word
        else:
            cur = cand
    if cur:
        t(x, y, cur, size, font, col)
    return y


def link(x, y, label, url, sz=13, col=BLUE, font="Bold", limit=None):
    w = t(x, y, label, sz, font, col, limit=limit)
    line(x, y + 3, x + w, y + 3, col, 0.5)
    c.linkURL(url, (x, H - y - 6, x + w, H - y + sz + 4), relative=0, thickness=0)
    return w


def read(name):
    return list(csv.DictReader(open(data / name, encoding="utf8")))


def page(category, title, caption, subtitle=True):
    titles.append(title)
    rect(0, 0, W, H, BG)
    rect(48, 26, 5, 16, GREEN)
    rect(56, 26, 5, 16, GREEN)
    t(72, 41, "SMARTRACE", 20, "Strong", INK)
    t(186, 40, "/   " + category.upper(), 12, "CodeBold", GREEN)
    t(
        1100,
        40,
        "VEHICLE DYNAMICS     /     QUALIFYING     /     2.0",
        11.5,
        "Code",
        MUTE,
        "R",
    )
    line(48, 58, 1104, 58)
    if subtitle:
        t(48, 113, title, 43, "Strong", limit=1050)
        t(49, 146, caption, 16, "Plain", MUTE, limit=1050)
    line(48, 660, 1104, 660)
    t(48, 692, "SMARTRACE", 12, "CodeBold", GREEN)
    t(224, 692, category, 12, "Plain", MUTE)
    link(808, 692, "Study and sources", notes, 12)
    t(1104, 692, "%02d    /    13" % len(titles), 12, "Code", INK, "R")


def end():
    c.showPage()


def tag(x, y, s, col=GREEN):
    t(x, y, s.upper(), 12, "CodeBold", col)


def table(x, y, w, title, rows, edges, row=30, highlight=(), fs=14):
    rect(x, y, w, row, SUB)
    for i, s in enumerate(title):
        t(
            x + edges[i],
            y + row * 0.69,
            s,
            12,
            "CodeBold",
            MUTE,
            align="R" if i else "L",
        )
    for j, cols in enumerate(rows):
        yy = y + row * (j + 1)
        if j in highlight:
            rect(x, yy, w, row, "#1B302A")
        for i, s in enumerate(cols):
            t(
                x + edges[i],
                yy + row * 0.68,
                s,
                fs,
                "Code" if i else "Plain",
                GREEN if j in highlight else INK,
                "R" if i else "L",
                limit=edges[i] - edges[i - 1] - 8 if i > 1 else None,
            )
        line(x, yy + row, x + w, yy + row)
    return y + row * (len(rows) + 1)


def graph(
    frame, section, title, number, unit, copy, body1, body2, href, name, row2=None
):
    page(section, title, "", False)
    i = len(titles) - 1
    figures[i] = frame
    line(849, 82, 849, 632)
    x = 873
    t(x, 114, title, 27, "Strong", limit=237)
    k = t(x, 179, number, 54, "Strong", GREEN)
    t(x + k + 8, 178, unit, 15, "CodeBold", GREEN, limit=236 - k - 8)
    yy = para(x, 212, 230, copy, 15.5, 22, INK, "Bold")
    line(x, yy + 24, 1103, yy + 24)
    yy = para(x, yy + 55, 230, body1, 14.6, 21)
    yy = para(x, yy + 36, 230, body2, 14.6, 21)
    if yy > 566:
        over.append((len(titles), "figure copy", yy))
    if row2:
        link(x, 592, *row2, sz=13, limit=230)
    link(x, 621, name, href, sz=13, limit=230)
    end()


page("Overview", "Why the old Formula car topped out at 277 km/h", "", False)
t(48, 127, "Why the old Formula car topped out at 277 km/h", 54, "Strong", limit=1040)
t(
    49,
    161,
    "The old engine could barely overcome road losses at speed. The line also cost time through the chicane.",
    17,
    "Plain",
    MUTE,
)
rect(48, 192, 524, 277, PANEL)
tag(68, 219, "Yas Marina   /   5.281 km   /   16 turns")
raw = np.array(
    json.loads(Path("qa/pace/laps/yas-marina-gp-forward-aeroFormula.json").read_text())[
        "data"
    ]
)
road = json.loads(Path("qa/pace/roads/yas-marina-gp-forward-road.json").read_text())
xy = raw[:, [3, 2]]
xy = np.array([310, 353]) + (xy - (xy.min(0) + xy.max(0)) / 2) * 0.238
for idx in range(0, len(xy), 4):
    a = xy[idx]
    b = xy[(idx + 4) % len(xy)]
    c.setLineCap(1)
    line(*a, *b, GREEN if raw[idx, 0] > 1320 and raw[idx, 0] < 2399 else "#6B879E", 3.8)
c.setLineCap(0)
for key, dx, dy in [
    ("T1", -26, 4),
    ("T5", 10, -15),
    ("T6", -24, 15),
    ("T9", 8, 16),
    ("T12", -10, -19),
]:
    j = round(next(v["apexM"] for v in road["corners"] if v["id"] == key))
    a, b = xy[j]
    dot(a, b, 4, INK)
    t(a + dx, b + dy, key, 12, "CodeBold", INK)
j = raw[:, 7].argmax()
a, b = xy[j]
dot(a, b, 6, GREEN)
line(a, b, a + 23, b - 12, GREEN)
t(a + 28, b - 9, "330.6", 12, "CodeBold", GREEN)
tag(603, 208, "Same route, different constraints")
table(
    603,
    228,
    501,
    ["Test", "Lap / s", "km/h"],
    [
        ("Published car and line", "108.676", "276.9"),
        ("Old car on new line", "102.270", "276.7"),
        ("With a 360 km/h limiter", "102.270", "276.7"),
        ("With 630 kW at the wheels", "95.488", "342.3"),
        ("New car, wing closed", "83.251", "297.6"),
        ("New car, wing available", "82.064", "330.6"),
    ],
    [12, 400, 486],
    34,
    (5,),
    14,
)
para(
    48,
    509,
    507,
    "The earlier release used 330 kW at the wheels. Raising only its limiter changed nothing. On the same route, extra power alone overshot the qualifying reference because the previous car had lower drag.",
    15.5,
    23,
    INK,
)
para(
    602,
    509,
    500,
    "The new car pairs 630 kW with higher drag and downforce. Opening the wing on designated straights saves 1.19 seconds at Yas. All rows after the first hold the physical trajectory fixed.",
    15.5,
    23,
    INK,
)
link(
    48,
    630,
    "Replay the run into Turn 6",
    app + "&turn=T6&at=2395&year=2024&channel=wheel",
    14,
)
link(602, 630, "Read the controlled comparison", file + "ablation.csv", 14)
end()

page(
    "Vehicle references",
    "The three reference cars",
    "Dry qualifying conditions. Mass includes the driver. Effective power at the wheels includes estimated driveline losses.",
)
table(
    48,
    182,
    1056,
    ["Input / output", "Formula", "GT3", "Cup V"],
    [
        ("Reference", "2023-25 F1", "Front-engine GT3", "Clio Cup V"),
        ("Axle under power", "Rear", "Rear", "Front"),
        ("Running mass, kg", "805", "1,430", "1,130"),
        ("Wheel power, kW", "630", "362", "127"),
        ("Width / wheelbase, m", "2.00 / 3.60", "2.049 / 2.630", "1.988 / 2.579"),
        ("CdA / downforce area, sq m", "1.68 / 6.80", "1.16 / 2.65", "0.78 / 0.08"),
        ("Yas peak, km/h", "330.6", "261.0", "205.4"),
        ("Yas lap, min and s", "1:22.064", "1:51.548", "2:17.743"),
    ],
    [12, 565, 821, 1040],
    29,
    (6, 7),
    14.5,
)
for x, head, txt in [
    (
        48,
        "FORMULA",
        "The 2025 minimum of 800 kg plus 5 kg of fuel gives the running mass. We keep 2026 power and aero rules separate. Red Bull estimates at least EUR 15 million for a bespoke 2026 car.",
    ),
    (
        413,
        "GT3",
        "The median of eight IMSA bulletin medians was 1,350.5 kg before driver and fuel. Three dated customer-car examples range from EUR 399,000 to 578,000 before tax.",
    ),
    (
        774,
        "CUP",
        "The 2025 and 2026 rules specify 1,130 kg. A 200 bhp reference and 85% driveline efficiency give 127 kW. The assembled 2026 car was listed at EUR 48,990 ex works.",
    ),
]:
    tag(x, 480, head)
    para(x, 512, 320, txt, 14.3, 20.5)
link(48, 638, "Formula cost estimates", notes + "#acquisition-cost")
link(413, 638, "Weights by meeting", file + "gt-mass.csv")
link(774, 638, "Manufacturer and series data", notes + "#cup")
end()

page(
    "Controlled comparison",
    "Only one of 102 peak speeds changed with the limiter alone",
    "Each class covers 17 layouts in both directions. The car follows the same path in every trial for a given layout and direction.",
)
records = {}
for r in read("ablation.csv"):
    key = r["track"], r["vehicle"], r["direction"]
    records.setdefault(key, {})[r["scenario"]] = r
assert len(records) == 102
assert (
    sum(
        g["priorCar"]["peakKph"] != g["priorCarNewLimiter"]["peakKph"]
        for g in records.values()
    )
    == 1
)
tag(48, 193, "Change in peak speed from the old car   /   km/h")
for x, color, label in [
    (48, BLUE, "New limiter and power"),
    (313, GREEN, "All new vehicle settings"),
]:
    line(x, 221, x + 22, 221, color, 5)
    t(x + 32, 226, label, 14, "Plain", INK)


def pos(v):
    return 176 + v * 7.05


for n in range(0, 71, 10):
    line(pos(n), 253, pos(n), 475, LINE if n else MUTE, 1.2 if not n else 0.66)
    t(pos(n), 494, str(n), 11.5, "Code", MUTE, "C")
t(737, 249, "MEDIAN", 11, "CodeBold", MUTE, "C")
for i, (car, label) in enumerate(
    [("aeroFormula", "Formula"), ("touringRWD", "GT3"), ("momentumFWD", "Cup V")]
):
    groups = [g for k, g in records.items() if k[1] == car]
    y0 = 288 + i * 74
    t(48, y0 + 7, label, 21, "Label", INK)
    for k, (scenario, col) in enumerate(
        [("currentPowerOnly", BLUE), ("current", GREEN)]
    ):
        v = [
            float(g[scenario]["peakKph"]) - float(g["priorCar"]["peakKph"])
            for g in groups
        ]
        low, q1, mid, q3, high = np.percentile(v, [0, 25, 50, 75, 100])
        y = y0 + k * 23 - 11.5
        line(pos(low), y, pos(high), y, col, 1.4)
        for val in [low, high]:
            line(pos(val), y - 4, pos(val), y + 4, col, 1.2)
        rect(pos(q1), y - 5, pos(q3) - pos(q1), 10, col)
        rect(pos(mid) - 1, y - 6, 2, 12, BG)
        t(763, y + 5, "%+.1f" % mid, 15, "CodeBold", col, "R")
line(791, 178, 791, 501)
tag(816, 195, "The exception")
para(
    816,
    225,
    283,
    "At Spa in reverse, the Cup limit fell from 220 to 213 km/h. Peak speed slipped from 213.4 to 213.0 km/h. Every Formula and GT3 peak stayed unchanged.",
    15,
    21,
)
tag(816, 379, "The power test")
para(
    816,
    408,
    283,
    "In 92 of 102 cases, the full setup reached a lower peak than the power and limiter trial. It still completed all 102 laps sooner.",
    15,
    21,
)
line(48, 522, 1104, 522)
para(
    48,
    553,
    701,
    "Thin lines show the full range, thick bars the middle half and ticks the median. All 442 runs used identical positions within each comparison. The reverse Cup group at Spielberg needed half-metre spacing on a steep section.",
    14.4,
    20,
)
link(48, 635, "All 442 runs", file + "ablation.csv")
link(253, 635, "See the class comparisons", notes + "#how-much-did-the-limiter-matter")
tag(816, 553, "Median lap time saved")
t(816, 584, "18.18   /   14.58   /   7.90", 17, "CodeBold", GREEN)
t(816, 608, "Seconds for Formula, GT3 and Cup", 14, "Plain", INK)
t(816, 629, "with all new settings on fixed paths.", 14, "Plain", MUTE)
end()

page(
    "Formula calibration",
    "What holds up on a different circuit?",
    "Testing 539 vehicle configurations on nine layouts shows how much the answer depends on the choice of vehicle parameters.",
)
tag(48, 187, "2025 absolute errors   /   five circuits")
table(
    48,
    205,
    1056,
    [
        "How the car was chosen",
        "Time / s",
        "Speed / km/h",
        "Throttle / pp",
        "Brake / %",
    ],
    [
        ("630 kW default", "0.826", "9.181", "5.871", "5.132"),
        ("638 kW from four earlier meetings", "1.082", "9.259", "6.042", "4.929"),
        ("622 kW from all nine meetings", "0.812", "8.944", "6.079", "5.108"),
        ("Refit without the test circuit", "1.076", "9.516", "5.987", "5.109"),
    ],
    [12, 561, 728, 903, 1038],
    33,
    (0,),
    14.3,
)
tag(48, 412, "Best 54 combinations   /   middle 80%")
table(
    48,
    429,
    581,
    ["Parameter", "P10", "Median", "P90"],
    [
        ("Wheel power, kW", "616", "628", "642"),
        ("Closed drag area, sq m", "1.62", "1.68", "1.74"),
        ("Downforce area, sq m", "6.50", "6.80", "7.14"),
        ("Straight drag reduction, %", "29", "31", "33"),
    ],
    [12, 358, 467, 563],
    31,
    (),
    14,
)
para(
    48,
    605,
    583,
    "These ranges describe combinations tested on the same paths. They do not identify a constructor’s specification.",
    13.3,
    20,
)
tag(685, 412, "Why 630 kW stays the default")
para(
    685,
    445,
    418,
    "Fitting nine parameters to all nine meetings improved time and speed estimates in those data. When we excluded each test circuit, both errors increased on average.",
    14.6,
    21,
    INK,
)
para(
    685,
    546,
    418,
    "Select the 622 kW field fit in the vehicle editor to test that trade on your line. The solver uses the same path and recomputes all the forces.",
    14.6,
    21,
)
link(
    685,
    627,
    "Trial definitions and results",
    notes + "#how-stable-is-the-formula-choice",
)
end()

graph(
    "lap",
    "The qualifying field",
    "Set the right target",
    "328",
    "km/h",
    "Median peak over 18 Q3 laps at Yas in 2023-25.",
    "Six leading laps per year span 324 to 331 km/h. The simulated peak is 330.6. Its 82.064 s lap is 0.143 s quicker than the fastest of these 18 laps.",
    "A race maximum measures a different situation. The FIA logged 345.4 km/h at the trap in 2025. Tow, wind and deployment can all change the reading.",
    app + "&at=2362&field=q3&year=2025&channel=speed",
    "Explore the 2025 field",
    ("Official trap readings", notes + "#what-to-expect-at-the-end-of-the-straight"),
)
graph(
    "chicane",
    "Turn 6",
    "From braking to exit",
    "67.9",
    "km/h",
    "Simulated minimum at T6. The driver median is 68 km/h.",
    "The old minimum was 32.8 km/h. The new line takes advantage of the full chicane. Brake onset is 133 m before the low point, against 131 m for the drivers.",
    "Both events still occur about 19 m early on the study map. A 0.24 s timing step covers 22 m at 330 km/h. The feed reports a brake switch only.",
    app + "&turn=T6&at=2395&year=2025&channel=braking",
    "Inspect brake timing",
    ("Corner measurements", file + "yas-stops.csv"),
)
graph(
    "lines",
    "Road use",
    "Where the width helps",
    "16",
    "of 16",
    "Inside-edge visits near the mapped apex at Yas. The older line reached three.",
    "Near-edge driving through bends rose from 17.8% to 39.6% of the distance. This counts the body within one metre of the modeled asphalt boundary.",
    "On links between bends it fell from 44.1% to 17.3%. The car now sets up for the next corner instead of staying near one edge for its own sake.",
    app + "&turn=T9&at=3550&year=2025",
    "Explore the banked left",
    ("All road-use estimates", file + "laps.csv"),
)
graph(
    "straight",
    "The long straight",
    "Different approaches",
    "66",
    "of 69",
    "Lane matches between turns against the 2025 Verstappen lap at Yas. Previously 41.",
    "Between T5 and T6, two drivers can move across the straight at different times. A small change in lateral bias can improve the match without a clear change in lap time.",
    "Perspective gives an approximate camera position. Camera location, roll and the time alignment limit how precisely we can place the tyres.",
    app + "&after=T5&at=1880&year=2025",
    "Change the straight bias",
    ("Eleven bias settings", file + "straight-control.csv"),
)
graph(
    "steering",
    "Steering feedback",
    "What the camera sees",
    "6.1",
    "degrees",
    "Mean absolute wheel error in 1,760 clear frames from the 2024 Norris lap at Yas.",
    "The wheel uses path curvature, a 12:1 ratio and a load correction of 0.2 degrees per g at the front wheels. Pure geometry alone gave 7.0 degrees of error.",
    "Visible wheel features disappear at high lock. Empty spans remain empty. Public position data alone cannot recover an actual steering angle.",
    app + "&turn=T5&at=1290&year=2024&channel=wheel",
    "Inspect the wheel",
    ("Visible-frame checks", file + "wheel-checks.csv"),
)

page(
    "Line search",
    "How the car finds its way around an unfamiliar circuit",
    "Eight comparison onboards, 689 lane observations. The seven-venue transfer test excludes every local placement label.",
)
x = 48
for j, (heading, txt) in enumerate(
    [
        (
            "01    Fit the road",
            "Allow a lateral adjustment roughly every 5.65 m. Subtract half of the car width and reserve room for the boundaries.",
        ),
        (
            "02    Solve for motion",
            "Fit curvature first, then solve for path and speed together. Front and rear tyre forces account for grade, banking and load transfer.",
        ),
        (
            "03    Learn the approach",
            "Use broad lane preferences where guides agree. Elsewhere infer a preferred side from neighbouring turns and the length of the link.",
        ),
        (
            "04    Test the full lap",
            "Try five driving styles, then blend and adjust sections. Recompute the speed of every candidate in the editor’s physics engine.",
        ),
    ]
):
    y = 194 + j * 114
    t(x, y, heading, 22, "Label", GREEN)
    para(x, y + 27, 453, txt, 14.4, 20.3, INK)
x = 566
tag(x, 193, "Correct lane band   /   % of observations")
groups = [
    ("Through bends", 376, [244, 296, 304, 315]),
    ("Last 100 m before entry", 108, [79, 75, 92, 95]),
    ("Other links", 205, [135, 123, 150, 184]),
]
keys = ["Previous release", "No lane cues", "Other venues only", "Current default"]
colors = [ORANGE, "#8C9BA5", BLUE, GREEN]
for j, (label, count, ns) in enumerate(groups):
    y = 235 + 137 * j
    t(x, y, label, 16, "Bold")
    t(1103, y, "n = " + str(count), 13, "Code", MUTE, "R")
    for k, n in enumerate(ns):
        yy = y + 24 + 22 * k
        t(x, yy, keys[k], 13, "Plain", MUTE)
        f = n / count
        rect(x + 157, yy - 9, 314, 8, SUB)
        rect(x + 157, yy - 9, 314 * f, 8, colors[k])
        t(1104, yy, "%.1f%%" % (100 * f), 13, "CodeBold", colors[k], "R")
link(48, 632, "Review the search algorithm", git + "tree/master/docs/optimization")
link(566, 632, "Results by road section", file + "section-scores.csv")
end()

page(
    "Validation",
    "A close lap time can hide different braking points",
    "Average error per driver. Each meeting has equal weight in the Formula comparison for five dry 2025 qualifying sessions.",
)
tag(48, 191, "Formula  /  22 Q3 laps")
table(
    48,
    213,
    1056,
    ["Comparison", "Time / s", "Speed / km/h", "Throttle / pp", "Brake switch / %"],
    [
        ("Earlier release", "25.65", "53.68", "10.47", "8.58"),
        ("Current default", "0.83", "9.18", "5.87", "5.13"),
        ("Other drivers in each field", "0.18", "3.71", "4.13", "3.75"),
    ],
    [12, 474, 652, 851, 1040],
    34,
    (1,),
    15,
)
para(
    48,
    378,
    1052,
    "Throttle is measured in percentage points. Brake disagreement is the share of distance with different switch states. The model matched all 130 large braking events but its mean speed error rose to 19.06 km/h while the drivers were on the brakes.",
    15,
    22,
    INK,
)
tag(48, 457, "Closed cars  /  lap time and speed at measured gates")
table(
    48,
    476,
    656,
    ["Car and comparison", "Quickest / s", "Median / s", "Speed / km/h"],
    [
        ("GT3 default", "0.943", "1.179", "7.45"),
        ("GT3 held-out layout", "1.113", "1.165", "5.51"),
        ("Cup default", "0.515", "0.921", "2.66"),
        ("Cup held-out layout", "0.622", "0.790", "2.51"),
    ],
    [12, 357, 490, 641],
    29,
    (0, 2),
    13.6,
)
para(
    742,
    490,
    360,
    "Choosing car settings on the other layouts reduces speed error. The default stays closer to the fastest laps for each class. Try the field fit to see how a different target changes the car.",
    14.5,
    21,
)
link(742, 627, "Check the closed-car study", file + "car-transfer.csv")
end()

page(
    "Circuit results",
    "All 17 layouts, both ways around",
    "Simulated minutes and seconds. Select a circuit to open its forward Formula study. Reverse runs are engineering experiments.",
)
titlesById = {
    "brands-hatch-gp": "Brands Hatch GP",
    "cota-gp": "Circuit of the Americas",
    "hockenheim-gp": "Hockenheimring GP",
    "indy-f1-2000": "Indianapolis F1, 2000-07",
    "indy-gp-historic": "Indianapolis GP, 2008-13",
    "indy-sport-historic": "Indianapolis Sport, 2008-13",
    "indy-scca-runoffs": "Indianapolis SCCA Runoffs",
    "istanbul-gp": "Istanbul Park",
    "jarama-gp": "Jarama GP",
    "mont-tremblant-gp": "Mont-Tremblant",
    "portimao-gp": "Portimão GP",
    "red-bull-ring-gp": "Red Bull Ring",
    "sepang-gp": "Sepang GP",
    "silverstone-gp": "Silverstone GP",
    "spa-francorchamps-gp": "Spa-Francorchamps",
    "yas-marina-gp-2009": "Yas Marina, 2009-20",
    "yas-marina-gp": "Yas Marina, 2021 onward",
}
laps = {
    (r["track"], r["direction"], r["car"]): float(r["lapS"]) for r in read("laps.csv")
}
assert len(laps) == 102


def lapstr(v):
    k = round(1000 * v)
    return f"{k // 60000}:{(k % 60000) // 1000:02d}.{k % 1000:03d}"


rect(48, 172, 1056, 42, SUB)
tag(60, 200, "Circuit")
for j, txt in enumerate(["Forward", "Reverse"]):
    xx = 355 + 375 * j
    t(xx + 8, 189, txt.upper(), 11, "CodeBold", [GREEN, MUTE][j])
    for k, key in enumerate(["Formula", "GT3", "Cup V"]):
        t(xx + 118 + 123 * k, 207, key, 12, "Bold", INK, "R")
    line(xx, 184, xx, 639, LINE)
for j, (id, name) in enumerate(titlesById.items()):
    yy = 214 + j * 25
    if j in (15, 16):
        rect(48, yy, 1056, 25, "#172E29")
    elif j % 2 == 1:
        rect(48, yy, 1056, 25, "#101B24")
    textlen = t(60, yy + 17, name, 13.3, "Plain", BLUE)
    c.linkURL(
        base + "?track=" + id + "&car=aeroFormula&panel=pace",
        (56, H - yy - 24, 65 + textlen, H - yy),
        relative=0,
        thickness=0,
    )
    for ii, d in enumerate(["forward", "reverse"]):
        xx = 355 + 375 * ii
        line(xx, yy, xx, yy + 25)
        for k, car in enumerate(["aeroFormula", "touringRWD", "momentumFWD"]):
            t(
                xx + 118 + 123 * k,
                yy + 17,
                lapstr(laps[id, d, car]),
                13.5,
                "Code",
                INK if not ii else MUTE,
                "R",
            )
end()

page(
    "Using the evidence",
    "How to investigate a lap in SmartRace",
    "The baseline is a computed line. A driver fit changes the same corner controls available in the editor.",
)
for j, (heading, txt, desc, url) in enumerate(
    [
        (
            "01   Compare at one station",
            "Choose a driver or year at Yas T6. Select Follow this channel in 3D to compare roughly 20 m sections. Tap the readout to return.",
            "Open the 2024 lap",
            app + "&turn=T6&at=2395&year=2024&field=q3&channel=speed",
        ),
        (
            "02   Change the driving style",
            "Choose Norris in 2024. Try the fitted controls and inspect the slower corners. The fit reproduces 138 of 149 visible lane bands.",
            "Try the driver controls",
            app + "&turn=T6&at=2530&year=2024&channel=wheel",
        ),
        (
            "03   Trade speed for time",
            "Choose the rounder T1 line. Minimum speed increases from 154 to 164 km/h but the full lap takes another 0.226 seconds.",
            "Try the radius change",
            app + "&turn=T1&at=170&channel=speed",
        ),
        (
            "04   Change the vehicle",
            "Compare GT3 with the Gulf 12 Hours field. Try different wheel power on the same route before changing the line or the grip.",
            "Check GT3 at Yas",
            base + "?track=yas-marina-gp&car=touringRWD&panel=pace&year=2025&timing=1",
        ),
    ]
):
    xx = 48 + 545 * (j % 2)
    yy = 199 + 163 * (j // 2)
    t(xx, yy, heading, 24, "Label", GREEN)
    para(xx, yy + 30, 498, txt, 14.6, 20.5, INK)
    link(xx, yy + 111, desc, url)
line(48, 508, 1104, 508)
tag(48, 544, "Reading the results")
para(
    48,
    571,
    676,
    "Dry, quasi-static estimates omit traffic, slipstream, tyre temperature, wear and battery state. Circuit boundaries vary in precision. The same reference car runs on historical layouts. The 2026 field provides a comparison under different rules.",
    14.4,
    21,
)
link(
    785, 544, "Technical notes and case results", git + "tree/master/docs/optimization"
)
link(785, 578, "Timing and specification sources", file + "sources.json")
link(785, 612, "Reproduce the study", notes + "#reproduction")
end()
c.save()
book = fitz.open(art / "body.pdf")
for j, frame in figures.items():
    with fitz.open(art / f"yas-{frame}.pdf") as panel:
        book[j].show_pdf_page(fitz.Rect(-9, 66, 835, 656.8), panel, 0)
book.set_toc([[1, v, i + 1] for i, v in enumerate(titles)])
book.set_metadata(
    {
        "title": "SmartRace | Vehicle dynamics and racing lines",
        "subject": "Yas Marina, professional qualifying laps and 102 simulated cases",
        "author": "SmartRace",
    }
)
if over or len(book) != 13:
    raise ValueError(f"Review page layout before publishing. Overflow {over!r}")
out.parent.mkdir(exist_ok=True, parents=True)
book.save(out, garbage=4, deflate=True)
print(
    "Pages",
    len(book),
    "links",
    sum(len(p.get_links()) for p in book),
    "bytes",
    out.stat().st_size,
)
book.close()
temp.cleanup()
