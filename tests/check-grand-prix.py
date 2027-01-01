"""Exercise the built mobile Grand Prix editor against its offline timing records.

From the repository root after npm run build, use a Python environment with
Playwright and Chromium or WebKit. See scripts/review/README.md.
"""
import argparse
import csv
import json
import re
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def dataset(name):
    return json.loads((ROOT / "src/data" / (name + ".json")).read_text(encoding="utf-8"))


def records(name):
    with (ROOT / "docs/pace" / (name + ".csv")).open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


def forward(rows):
    return [r for r in rows if r["car"] == "aeroFormula" and r["direction"] == "forward"]


class Build(SimpleHTTPRequestHandler):
    def end_headers(self):
        path = urlsplit(self.path).path
        # Browsers decode stock files at the transport layer in production.
        if path.endswith(".slp"):
            self.send_header("Content-Encoding", "gzip")
        if path.startswith("/assets/"):
            self.send_header("Cache-Control", "public,max-age=31536000,immutable")
        super().end_headers()

    def log_message(self, *args):
        pass


def check_clock(page, seconds):
    # The clock rounds to milliseconds. Some proof tables do as well.
    page.wait_for_function(r"""expected => {
        const label = document.querySelector('.playback-time span')?.textContent
        const time = label?.match(/(\d+):(\d\d\.\d{3})/)
        return time && Math.abs(60 * Number(time[1]) + Number(time[2]) - expected) <= .00101
    }""", arg=seconds)


def run(page, url, ids):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.set_default_timeout(120_000)
    expect.set_options(timeout=120_000)
    laps = {
        r["trackId"]: r for r in dataset("optimized-setups")["records"]
        if r["vehicleId"] == "aeroFormula" and r["direction"] == "forward"
    }
    guides = dataset("turn-references")
    fits = dataset("driver-fits")
    arcs = [r for r in forward(records("corner-arcs")) if r["status"] == "verified"]
    faster = {r["track"]: float(r["lap1"]) for r in forward(records("time-trials")) if r["lap1"]}
    brakes = [r for r in records("season26/braking-trials") if r["retained"] == "1"]
    count = Counter()

    def trial(button, kind, target, base):
        expect(button).to_be_enabled()
        button.click()
        expect(button).to_contain_text("Restore")
        check_clock(page, target)
        button.click()
        expect(button).to_contain_text("Try")
        check_clock(page, base)
        count[kind] += 1

    for track in ids:
        lap = laps[track]
        base = lap["optimizedTimeS"]
        fit = (fits.get(track) or [{}])[-1]
        year = fit.get("year") or guides[track]["year"]
        options = [r for r in arcs if r["track"] == track]
        # Exercise the Melbourne walkthrough and split Madrid labels.
        # Elsewhere use the largest minimum-speed change.
        focus = {"albert-park-gp": "T3", "madrid-gp": "T5"}.get(track)
        if focus:
            options = [r for r in options if r["turn"] == focus]
        arc = max(options, key=lambda r: float(r["after"]) - float(r["before"]))
        query = {"track": track, "car": "aeroFormula", "view": "map", "panel": "pace",
                     "year": year, "turn": arc["turn"], "channel": "speed"}
        if track == "albert-park-gp":
            query["at"] = 1105
        print(track, arc["turn"], year, flush=True)
        page.goto(url + "?" + urlencode(query), wait_until="domcontentloaded")
        chart = page.locator(".pace-profile").first
        expect(chart).to_be_visible()
        check_clock(page, base)
        corner = chart.locator(".corner-trial > button").first
        expect(corner).to_contain_text("Try rounder line")
        trial(corner, "arc", base + float(arc["deltaS"]), base)
        driver = chart.locator(".driver-trial:not(.corner-trial) > button")
        if fit:
            expect(driver.first).to_contain_text(f"{fit['driver']} {year}")
            trial(driver.first, "driver", fit["seconds"], base)
        else:
            expect(driver).to_have_count(0)
        zones = [r for r in brakes if r["layout"] == track]
        expect(chart.locator(".braking-options button")).to_have_count(len(zones))
        for zone in zones:
            turn = zone["turn"]
            chart.get_by_role("button", name=f"Inspect {turn} braking zone", exact=True).click()
            button = chart.locator(".braking-trial button").first
            expect(button).to_contain_text("braking zone")
            trial(button, "braking", float(zone["lapS"]), base)

        if track == "madrid-gp":
            # Norris's single stop and the field median sit under different
            # labels. Both must address the same IFEMA approach.
            sources = chart.locator(".pace-driver")
            for value, label, name, onset in [("2026", "T5", "NOR", "1456 m"),
                                             ("0", "T5a", "Q3", "1459 m"),
                                             ("2026", "T5", "NOR", "1456 m")]:
                sources.select_option(value)
                compare = chart.locator(".braking-comparison")
                expect(compare.locator(".position-label")).to_contain_text(name)
                expect(compare.locator("tbody tr").nth(1)).to_contain_text(onset)
                expect(chart.locator(".shared-brake-note")).to_have_count(int(query["turn"] != label))
                board = compare.locator(".board-approach")
                expect(board.locator(".board-face")).to_have_text("100")
                expect(board.locator("p")).to_contain_text("1440 m")
                check_clock(page, base)

        # Every forward Formula addition has a time option. A further
        # radius search can supersede the main optimizer's fastest result.
        fastest = faster.get(track) or lap["search"]["spatial"]["fastest"]["lapTimeS"]
        button = page.get_by_role("button", name=re.compile("Try fastest line")).first
        expect(button).to_be_enabled()
        quoted = float(re.search(r"(\d+\.\d+) s", button.text_content())[1])
        assert abs(fastest - quoted) < .00051, (track, fastest, quoted)
        button.click()
        expect(page.locator("dialog[open]")).to_have_count(0)
        check_clock(page, fastest)
        page.get_by_role("button", name="Model and source information").click()
        page.get_by_role("button", name="Apply optimized", exact=True).first.click()
        check_clock(page, base)
        count["fastest"] += 1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), track
        assert not errors, (track, errors[:4])
    print("Applied and restored", dict(count), flush=True)


def replay(page, url, ids, switch=False):
    """Check 3D on a touch viewport in a fresh browser context."""
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.set_default_timeout(180_000)
    expect.set_options(timeout=180_000)
    tracks = {r["id"]: r["lengthM"] for r in dataset("tracks-season26")}
    laps = {r["trackId"]: r["optimizedTimeS"] for r in dataset("optimized-setups")["records"]
            if r["vehicleId"] == "aeroFormula" and r["direction"] == "forward"}
    drive = page.locator(".drive-viewport")
    options = page.locator(".options-toggle")
    pitch = page.get_by_role("slider", name="Pitch", exact=True)
    halo = page.get_by_role("checkbox", name="Halo", exact=True)
    audio = page.locator(".sound-controls")

    def check_frame(mode):
        expect(drive).to_have_attribute("data-render-status", "ready", timeout=540_000)
        expect(drive).to_have_attribute("data-renderer", re.compile("^(webgl|canvas)$"))
        if drive.get_attribute("data-renderer") == "canvas":
            canvas = drive.locator("canvas").first
            expect(canvas).to_have_attribute("data-raster-ms", re.compile(r"\d"))
            expect(canvas).to_have_attribute("data-frame-camera", mode)
            expect(canvas).to_have_attribute("data-frame-progress", drive.get_attribute("data-progress"))
        expect(drive).to_have_attribute("data-camera", mode)
        expect(drive.locator("canvas").first).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errors, errors[:4]

    counts = Counter()
    for i, track in enumerate(ids):
        metre = {"suzuka-gp": 2505, "monaco-gp": 1520, "madrid-gp": 1440}.get(track, 130)
        query = urlencode({"track": track, "car": "aeroFormula", "view": "driver", "at": metre})
        page.goto(url + "?" + query, wait_until="domcontentloaded")
        check_frame("driver")
        check_clock(page, laps[track])
        position = drive.get_attribute("data-progress")
        assert abs(float(position) * tracks[track] - metre) < .01, (track, metre, position)
        for name in ("Throttle", "Brake"):
            meter = drive.get_by_role("meter", name=name, exact=True)
            value = int(meter.get_attribute("aria-valuenow"))
            assert 0 <= value <= 100
            expect(meter.locator("b")).to_have_text(f"{value}%")
        initial = drive.get_attribute("data-renderer")
        counts[initial] += 1
        print(track, metre, initial, drive.locator(".map-speed").text_content(), flush=True)
        if i:
            continue

        # Set one pitch per camera. The Formula halo choice is shared by
        # Driver and Onboard, while Chase and Orbit always show the exterior.
        modes = page.locator("nav.view-mode-bar .scene-mode-switch").nth(1).get_by_role("button")
        for n, (mode, angle) in enumerate(zip(("driver", "onboard", "chase", "orbit"), (-3, -5, -7, -32))):
            modes.nth(n).tap()
            check_frame(mode)
            options.tap()
            pitch.fill(str(angle))
            expect(pitch).to_have_attribute("aria-valuetext", f"{angle}°")
            if n == 0:
                expect(halo).to_be_checked()
                halo.uncheck()
            if n < 2:
                expect(halo).not_to_be_checked()
            else:
                expect(halo).to_have_count(0)
            options.tap()
            expect(drive).to_have_attribute("data-progress", position)

        page.reload(wait_until="domcontentloaded")
        check_frame("driver")
        options.tap()
        expect(halo).not_to_be_checked()
        expect(pitch).to_have_value("-3")
        halo.check()
        options.tap()
        page.locator(".expand-drive").tap()
        expect(page.locator(".drive-transport")).to_be_visible()
        expect(drive).to_have_attribute("data-progress", position)
        page.wait_for_function("""() => {
            const c = document.querySelector('.drive-canvas-host canvas')
            return c && Math.abs(c.width / c.height - c.clientWidth / c.clientHeight) < .01
        }""")
        transport = page.locator(".drive-transport")
        seek = transport.get_by_role("slider", name="Seek replay")
        rate = transport.get_by_role("combobox", name="Playback speed")
        old_time = seek.input_value()
        box = seek.bounding_box()
        assert box["width"] > 0.35 * transport.bounding_box()["width"], box
        assert box["height"] >= 32, box
        rate.select_option("0.25")
        expect(rate).to_have_value("0.25")
        rate.select_option("1")
        seek.tap(position={"x": box["width"] * .7, "y": box["height"] * .5})
        expect(seek).not_to_have_value(old_time)
        assert .65 < float(seek.input_value()) / laps[track] < .77
        check_frame("driver")
        seek.fill(old_time)
        expect(seek).to_have_value(old_time)
        check_frame("driver")
        # Native range values round a requested position to the nearest millisecond.
        restored = drive.get_attribute("data-progress")
        assert abs(float(restored) - float(position)) * tracks[track] < .15
        position = restored
        page.locator(".expand-drive").tap()
        expect(page.locator(".drive-transport")).to_have_count(0)
        print("Four cameras, pitch, halo, reload, fullscreen seek and speed passed", flush=True)

        # Capture the first real step. A queued animation timestamp can predate
        # Play, particularly after compiling a slow WebGL program.
        drive.evaluate("""el => {
            const start = el.dataset.progress
            const observer = new MutationObserver(() => {
                if (el.dataset.progress === start) return
                window.firstDelta = Number(el.dataset.progress) - Number(start)
                observer.disconnect()
            })
            observer.observe(el, {attributes: true, attributeFilter: ['data-progress']})
        }""")
        # Check the app's stereo output meters from a real browser gesture.
        page.get_by_role("button", name="Play lap", exact=True).tap()
        expect(audio).to_have_attribute("data-sound", "active")
        expect(drive).not_to_have_attribute("data-progress", position)
        assert page.evaluate("window.firstDelta") > 0, "Playback started in reverse"
        for repeat in range(2):
            audio.locator(".mixer-toggle").tap()
            page.wait_for_function("""() => {
                const meters = Array.from(document.querySelectorAll('.stereo-level b'))
                return meters.length === 2 && meters.every(m => parseFloat(m.style.transform.slice(7)) > 0)
            }""")
            audio.locator(".mixer-toggle").tap()
            if repeat == 0:
                audio.locator(".speaker-toggle").tap()
                expect(audio).to_have_attribute("data-sound", "idle")
                audio.locator(".speaker-toggle").tap()
                expect(audio).to_have_attribute("data-sound", "active")
        page.get_by_role("button", name="Pause playback", exact=True).tap()
        expect(audio).to_have_attribute("data-sound", "idle")
        check_frame("driver")
        assert not errors, errors[:4]
        print("Playback, stereo output, mute, unmute and pause passed", flush=True)
        if switch:
            paused = drive.get_attribute("data-progress")
            # An obscured software WebGL driver can trigger the pacing fallback mid-lap.
            current = drive.get_attribute("data-renderer")
            print("Graphics before and after playback", initial, current, flush=True)
            other = "cpu" if current == "webgl" else "webgl"
            for choice, target in [(other, "canvas" if other == "cpu" else "webgl"), ("auto", initial)]:
                options.tap()
                page.get_by_role("combobox", name="Graphics", exact=True).select_option(choice)
                expect(drive).to_have_attribute("data-renderer", target)
                check_frame("driver")
                expect(drive).to_have_attribute("data-progress", paused)
                expect(options).to_have_attribute("aria-expanded", "false")
                print("Changed graphics", choice, target, paused, flush=True)
    print("Verified 3D replays", dict(counts), flush=True)


def pavement(page, url, ids):
    """Check the actual SVG fill under both display modes and travel directions."""
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.set_default_timeout(120_000)
    expect.set_options(timeout=120_000)
    clocks = {(r["trackId"], r["direction"]): r["optimizedTimeS"]
              for r in dataset("optimized-setups")["records"] if r["vehicleId"] == "aeroFormula"}
    # Inspect the local coordinates shared by the two SVG paths. This checks
    # CSS overrides, winding at crossovers and the browser's actual path parser.
    probe = r"""svg => {
        const road=svg.querySelector('.road-surface')
        const style=getComputedStyle(road)
        const lines=Array.from(svg.querySelectorAll('.candidate-line'))
        const points=lines.flatMap(line => Array.from(
            line.getAttribute('d').matchAll(/[ML]([-.\d]+) ([-.\d]+)/g),
            ([,x,y]) => new DOMPoint(Number(x),Number(y))))
        const stride=Math.max(1,Math.floor(points.length/160))
        const tested=points.filter((_,i)=>i%stride===0)
        return {
            filled:style.fill!=='none' && style.stroke==='none' && style.fillRule==='nonzero',
            contours:road.getAttribute('d').split('Z').length-1,
            paths:lines.length, tested:tested.length,
            outside:tested.filter(p=>!road.isPointInFill(p)).length
        }
    }"""
    count = cases = 0
    for track in ids:
        for direction in ("forward", "reverse"):
            query = urlencode({"track": track, "car": "aeroFormula", "view": "map", "dir": direction})
            page.goto(url + "?" + query, wait_until="domcontentloaded")
            check_clock(page, clocks[track, direction])
            svg = page.locator(".track-svg")
            for mode in ("Inputs", "Line"):
                button = page.get_by_role("button", name=mode, exact=True)
                button.click()
                expect(button).to_have_attribute("aria-pressed", "true")
                row = svg.evaluate(probe)
                assert row["filled"] and row["contours"] == 2, (track, direction, row)
                assert (row["paths"] == 1) == (mode == "Line"), (track, direction, row)
                assert row["tested"] >= 100 and row["outside"] == 0, (track, direction, row)
                count += row["tested"]
                cases += 1
        assert not errors, errors[:4]
        print(track, cases, count, flush=True)
    print("Verified", count, "drawn positions on the pavement in", cases, "views", flush=True)


def recovery(browser, url):
    """Exercise failures at different points while holding the selected station fixed."""
    track = "albert-park-gp"
    length = next(t["lengthM"] for t in dataset("tracks-season26") if t["id"] == track)
    query = urlencode({"track": track, "car": "aeroFormula", "view": "driver", "at": 1006})
    expect.set_options(timeout=300_000)
    for scenario in ("context-loss", "model-download", "worker", "wasm", "pixels", "slow-auto"):
        page = browser.new_page(locale="en-US", viewport={"width": 360, "height": 780},
                                is_mobile=True, has_touch=True)
        page.set_default_timeout(300_000)
        errors, requests = [], []
        page.on("pageerror", lambda e, log=errors: log.append(str(e)))
        page.on("request", lambda r, log=requests: log.append(r.url))
        # The first two failures should expose a working selector and let the
        # user keep studying the corner on a different renderer.
        manual = scenario in ("context-loss", "model-download")
        if manual:
            page.add_init_script("""localStorage.setItem('smartrace.cockpit.v2',
                JSON.stringify({graphics:'webgl'}))""")
        elif scenario == "slow-auto":
            # Simulate WebGL with a hidden renderer name. Delay only the test
            # page's animation callbacks during playback. Keep the wall clock.
            page.add_init_script("""{
                const ext = WebGL2RenderingContext.prototype.getExtension
                WebGL2RenderingContext.prototype.getExtension = function(name) {
                    return name === 'WEBGL_debug_renderer_info' ? null : ext.call(this, name)
                }
                const fetchFile=window.fetch.bind(window)
                const held=new Promise(resolve=>{window.releaseCPU=resolve})
                window.fetch=async (url,...args) => {
                    if (/portable-[^/]+[.]wasm/.test(String(url))) {
                        window.cpuRequested=true
                        await held
                    }
                    return fetchFile(url,...args)
                }
                const request = window.requestAnimationFrame.bind(window)
                const cancel = window.cancelAnimationFrame.bind(window)
                const timers = new Map()
                let id = 0
                window.requestAnimationFrame = fn => {
                    if (!window.delayFrames) return request(fn)
                    const key = --id
                    const timer = setTimeout(() => {
                        timers.delete(key)
                        fn(performance.now())
                    }, 550)
                    timers.set(key, timer)
                    return key
                }
                window.cancelAnimationFrame = key => {
                    if (key >= 0) return cancel(key)
                    clearTimeout(timers.get(key))
                    timers.delete(key)
                }
            }""")
        else:
            page.add_init_script("""{
                const original = HTMLCanvasElement.prototype.getContext
                HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                    return type === 'webgl2' ? null : original.call(this, type, ...args)
                }
            }""")
        if scenario == "model-download":
            page.route("**/*.glb", lambda r: r.abort())
        if scenario == "worker":
            page.add_init_script("""window.Worker = class extends Worker {
                constructor(url, ...args) {
                    if (String(url).includes('portable.worker-')) throw Error('worker unavailable')
                    super(url, ...args)
                }
            }""")
        if scenario == "wasm":
            page.route("**/portable-*.wasm", lambda r: r.abort())
        if scenario == "pixels":
            page.add_init_script("""{
                const original = CanvasRenderingContext2D.prototype.putImageData
                CanvasRenderingContext2D.prototype.putImageData = function(...args) {
                    if (this.canvas.closest('.drive-canvas-host')) throw Error('presentation blocked')
                    return original.apply(this, args)
                }
            }""")
        try:
            page.goto(url + "?" + query, wait_until="domcontentloaded")
            drive = page.locator(".drive-viewport")
            canvas = drive.locator(".drive-canvas-host canvas")
            if scenario == "slow-auto":
                expect(drive).to_have_attribute("data-render-status", "ready")
                expect(drive).to_have_attribute("data-renderer", "webgl")
                page.evaluate("window.delayFrames = true")
                page.get_by_role("button", name="Play lap", exact=True).tap()
                expect(drive).to_have_attribute("data-renderer", "canvas")
                page.evaluate("window.delayFrames = false")
                page.wait_for_function("() => window.cpuRequested")
                expect(drive).to_have_attribute("data-render-status", "loading")
                # Hold the new engine through multiple animation callbacks.
                # No station may go by while the 3D overlay hides the road.
                held = drive.get_attribute("data-progress")
                page.evaluate("""async () => {
                    for(let i=0;i<16;i++)await new Promise(requestAnimationFrame)
                }""")
                assert drive.get_attribute("data-progress") == held
                sound = page.locator(".sound-controls")
                expect(sound).to_have_attribute("data-sound", "loading")
                canvas.evaluate("""c => {
                    const observer = new MutationObserver(() => {
                        if (!c.dataset.frameProgress) return
                        observer.disconnect()
                        window.firstPose = c.dataset.frameProgress
                    })
                    observer.observe(c, {attributes:true, attributeFilter:['data-frame-progress']})
                    window.releaseCPU()
                }""")
                expect(drive).to_have_attribute("data-render-status", "ready")
                first = page.evaluate("window.firstPose")
                assert first == held, (first, held)
                expect(sound).to_have_attribute("data-sound", "active")
                page.wait_for_function(
                    "held => Number(document.querySelector('.drive-viewport').dataset.progress)>Number(held)",
                    arg=held)
                page.get_by_role("button", name="Pause playback", exact=True).tap()
                page.locator(".options-toggle").tap()
                expect(page.get_by_role("combobox", name="Graphics", exact=True)).to_have_value("auto")
            if scenario == "context-loss":
                expect(drive).to_have_attribute("data-render-status", "ready")
                expect(drive).to_have_attribute("data-renderer", "webgl")
                canvas.evaluate("c => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()")
            if manual:
                expect(drive).to_have_attribute("data-render-status", "unavailable")
                graphics = drive.locator(".drive-status .graphics-choice select")
                expect(graphics).to_have_value("webgl")
                if scenario == "model-download":
                    page.unroute("**/*.glb")
                graphics.select_option("cpu")
            target = "svg" if scenario in ("wasm", "pixels") else "canvas"
            expect(drive).to_have_attribute("data-render-status", "ready")
            expect(drive).to_have_attribute("data-renderer", target)
            progress = drive.get_attribute("data-progress")
            station = float(progress) * length
            if scenario == "slow-auto":
                assert station > 1006
            else:
                assert abs(station - 1006) < .01
            if target == "canvas":
                expect(canvas).to_have_attribute("data-frame-camera", "driver")
                expect(canvas).to_have_attribute("data-frame-progress", progress)
            else:
                expect(drive.locator(".drive-canvas-host svg path").first).to_be_attached()
            # A retry loop can display a transient frame while repeatedly downloading the engine.
            modules = [Path(urlsplit(u).path).name for u in requests if u.endswith(".wasm")]
            assert sum(name.startswith("portable-") for name in modules) == 1, modules
            # The pacing test also starts playback, which loads the separate stereo mixer.
            assert sum(name.startswith("engine-") for name in modules) == int(scenario == "slow-auto"), modules
            assert not errors, (scenario, errors[:4])
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            print("Recovered", scenario, target, track, round(station), "m", flush=True)
        finally:
            page.close()


def main():
    layouts = [r["id"] for r in dataset("tracks-season26")]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--dist", type=Path, default=ROOT / "dist", help="Directory to serve")
    parser.add_argument("--executable", help="Use an existing browser binary")
    all_layouts = [r["id"] for name in ("tracks", "tracks-grandprix", "tracks-season26") for r in dataset(name)]
    parser.add_argument("--pavement", action="store_true", help="Check both map modes in both directions on all layouts")
    parser.add_argument("--track", action="append", choices=all_layouts, help="Repeat to check a subset")
    parser.add_argument("--replay", action="store_true", help="Check 3D and replay controls in place of edits")
    parser.add_argument("--switch", action="store_true", help="Also switch between WebGL and CPU on the first replay")
    parser.add_argument("--recovery", action="store_true", help="Test five rendering failures and slow playback at Albert Park")
    args = parser.parse_args()
    if args.pavement and (args.replay or args.switch or args.recovery):
        parser.error("Use --pavement separately from 3D checks")
    if not args.pavement and args.track and set(args.track) - set(layouts):
        parser.error("Use --pavement to check earlier layouts")
    if args.recovery and (args.track or args.replay or args.switch):
        parser.error("Run --recovery on its own")
    if args.switch and not args.replay:
        parser.error("--switch requires --replay")
    dist = args.dist
    if not (dist / "index.html").is_file():
        parser.error("Run npm run build first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Build, directory=str(dist))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as api:
                runtime = getattr(api, args.browser)
                browser = runtime.launch(headless=True, executable_path=args.executable)
                try:
                    url = f"http://127.0.0.1:{server.server_port}/"
                    if args.recovery:
                        recovery(browser, url)
                        return
                    page = browser.new_page(locale="en-US", viewport={"width": 390, "height": 844},
                                            is_mobile=True, has_touch=True)
                    if args.pavement:
                        pavement(page, url, args.track or all_layouts)
                    elif args.replay:
                        replay(page, url, args.track or layouts, args.switch)
                    else:
                        run(page, url, args.track or layouts)
                finally:
                    browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
