"""Time three seconds of playback from the Play gesture on a local production build.

Use a software-only host to compare Auto with explicitly requesting WebGL.
This measures wall time to the chosen replay positions in the browser,
not hardware frame rate or latency to the physical display.
"""

import argparse
import csv
import functools
import runpy
import sys
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright

# Use the same local HTTP content encoding, MIME types and cache policy as the UI checks.
BUILD = runpy.run_path("tests/check-grand-prix.py")["Build"]

# Observe, once per display callback, the newest distinct position available
# to paint. WebGL draws synchronously in React's layout effect. A raster worker
# stamps its position when the corresponding pixels reach the canvas.
SAMPLER = r"""() => {
    const v = document.querySelector('.drive-viewport')
    const label = document.querySelector('.playback-time')
    function clock() {
        const [m,s] = label.firstChild.textContent.trim().split(':').map(Number)
        return Math.round((60*m+s)*1000)
    }
    const baseline = clock()
    if (!Number.isFinite(baseline)) throw new Error('Missing playback clock')
    const result = {
        initial: v.dataset.renderer, startMs: baseline, changedMs: '', firstMs: '',
        oneSecondMs: '', threeSecondsMs: '', firstPositions: 0, laterPositions: 0
    }
    let previous = Number(v.dataset.progress)
    let goal1, goal3
    document.querySelector('button[aria-label="Play lap"]').addEventListener('click', () => {
        const start = performance.now()
        function sample() {
            const now = performance.now() - start
            const progress = Number(v.dataset.progress)
            const elapsed = clock() - baseline
            if (!goal1 && elapsed >= 1000) goal1 = progress
            if (!goal3 && elapsed >= 3000) goal3 = progress
            const renderer = v.dataset.renderer
            if (v.dataset.renderStatus === 'ready') {
                const drawn = Number(renderer === 'canvas' ?
                    v.querySelector('.drive-canvas-host canvas')?.dataset.frameProgress : progress)
                if (drawn > previous) {
                    if (!result.firstMs) result.firstMs = Math.round(now)
                    if (!result.changedMs && result.initial !== renderer) result.changedMs = Math.round(now)
                    if (result.oneSecondMs) result.laterPositions++
                    else result.firstPositions++
                    if (goal1 && drawn >= goal1 && !result.oneSecondMs) result.oneSecondMs = Math.round(now)
                    if (goal3 && drawn >= goal3) {
                        result.threeSecondsMs = Math.round(now)
                        result.final = renderer
                        window.playbackTiming = result
                        document.querySelector('button[aria-label="Pause playback"]').click()
                        return
                    }
                    previous = drawn
                }
            }
            requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
    }, {capture:true, once:true})
}"""


def measure(browser, url, mode):
    page = browser.new_page(locale="en-US", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    try:
        page.set_default_timeout(540_000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        if mode == "webgl":
            page.add_init_script("localStorage.setItem('smartrace.cockpit.v2',JSON.stringify({graphics:'webgl'}))")
        page.goto(url, wait_until="domcontentloaded")
        drive = page.locator(".drive-viewport")
        expect(drive).to_have_attribute("data-render-status", "ready", timeout=540_000)
        page.evaluate("document.fonts.ready")
        page.evaluate(SAMPLER)
        page.get_by_role("button", name="Play lap", exact=True).tap()
        page.wait_for_function("() => !!window.playbackTiming")
        row = page.evaluate("window.playbackTiming")
        assert not errors, errors[:5]
        assert row["final"] in {"webgl", "canvas"}
        assert mode == "auto" or row["initial"] == row["final"] == "webgl"
        assert 0 < row["firstMs"] <= row["oneSecondMs"] < row["threeSecondsMs"], row
        return row
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=Path("dist"))
    parser.add_argument("--browser", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--executable")
    parser.add_argument("--pairs", type=int, default=4)
    args = parser.parse_args()
    if not (args.dist / "index.html").is_file() or args.pairs < 1:
        parser.error("Supply a production build and a positive number of pairs")
    expect.set_options(timeout=540_000)
    fields = ["browser", "layout", "trial", "mode", "initial", "final", "startMs", "firstMs",
              "changedMs", "oneSecondMs", "threeSecondsMs", "firstPositions", "laterPositions"]
    writer = csv.DictWriter(sys.stdout, fields, lineterminator="\n")
    writer.writeheader()
    with ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(BUILD, directory=str(args.dist))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as api:
                browser = getattr(api, args.browser).launch(headless=True, executable_path=args.executable)
                print(args.browser, browser.version, file=sys.stderr)
                try:
                    for index in range(args.pairs):
                        start = None
                        track, metres = [("madrid-gp", 1440), ("suzuka-gp", 2505)][index % 2]
                        query = urlencode({"view": "driver", "track": track, "car": "aeroFormula", "at": metres})
                        url = f"http://127.0.0.1:{server.server_port}/?{query}"
                        modes = ("webgl", "auto") if index % 4 in {0, 3} else ("auto", "webgl")
                        for mode in modes:
                            print(index + 1, track, mode, flush=True, file=sys.stderr)
                            row = measure(browser, url, mode)
                            if start is None:
                                start = row["startMs"]
                            assert row["startMs"] == start
                            print(row, flush=True, file=sys.stderr)
                            writer.writerow(dict(browser=args.browser, layout=track, trial=index+1, mode=mode, **row))
                            sys.stdout.flush()
                finally:
                    browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
