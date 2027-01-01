"""Compare two built SmartRace bundles in a real browser on the local host.

One run uses one headless browser process. Each pair starts a fresh context, opens a
Formula map from an empty cache, then reloads with its cache intact. Builds alternate.
Serve static files on loopback, with gzip for code and precompressed stock replays.
Record the populated map and following frame, then count response bodies once fonts
settle. This measures neither WebGL performance nor real mobile network latency.

    python scripts/benchmark-browser.py earlier/dist dist --browser webkit > results.csv
"""

import argparse
import contextlib
import csv
import gzip
import mimetypes
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


class LocalFile(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True

    def do_GET(self):
        path = urlsplit(self.path).path
        result = self.server.files.get(path)
        if result is None:
            self.send_error(404)
            return
        body, mime, zipped = result
        self.send_response(200)
        self.send_header("Content-Type", mime)
        if zipped:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(body)))
        cache = "public,max-age=31536000,immutable" if path.startswith("/assets/") else "no-store"
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.server.transfers.append((path, len(body)))
        self.wfile.write(body)

    def log_message(self, *args):
        pass


@contextlib.contextmanager
def serve(folder):
    files = {}
    for f in folder.rglob("*"):
        if not f.is_file() or f.suffix not in {
            ".js",
            ".css",
            ".woff",
            ".woff2",
            ".svg",
            ".slp",
            ".html",
            ".wasm",
        }:
            continue
        mime = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        encode = f.suffix in {".js", ".css", ".html", ".svg"}
        data = f.read_bytes()
        files["/" + f.relative_to(folder).as_posix()] = (
            gzip.compress(data, compresslevel=6, mtime=0) if encode else data,
            mime,
            encode or f.suffix == ".slp",
        )
    files["/"] = files["/index.html"]
    with ThreadingHTTPServer(("127.0.0.1", 0), LocalFile) as http:
        http.files = files
        http.transfers = []
        Thread(target=http.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{http.server_port}/", http.transfers
        finally:
            http.shutdown()


# Observe the first completed map. The second animation frame gives the browser
# a rendering opportunity between the DOM update and the timestamp.
OBSERVER = r"""
const observer = new MutationObserver(() => {
    const clock = document.querySelector('.playback-time span')
    if (clock && clock.textContent.includes(':') && document.querySelector('.track-svg .candidate-car')
        && document.querySelector('.trace-candidate[d]')) {
        observer.disconnect()
        const inserted = performance.now()
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const nav = performance.getEntriesByType('navigation')[0]
            const resources = performance.getEntriesByType('resource')
            const laps = resources.filter(e => e.name.endsWith('.slp'))
            const lastLap = laps.at(-1)
            window.mapClock = {
                clock: clock.textContent.split('/').pop().trim(), htmlMs: nav.responseEnd,
                domMs: inserted, frameMs: performance.now(), lapCount: laps.length,
                lapStartMs: lastLap?.startTime, lapEndMs: lastLap?.responseEnd,
                bodies: resources.reduce((n, r) => n + r.encodedBodySize, nav.encodedBodySize)
            }
        }))
    }
})
observer.observe(document, {childList:true, subtree:true, attributes:true, attributeFilter:['d']})
"""


def pair(browser, server, layout):
    url, transfers = server
    transfers.clear()
    ctx = browser.new_context(
        locale="en-US", viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True
    )
    errors = []
    page = ctx.new_page()
    page.set_default_timeout(120_000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400 else None)
    page.add_init_script(OBSERVER)
    try:
        page.goto(f"{url}?view=map&track={layout}&car=aeroFormula", wait_until="domcontentloaded")
        for cache in ("empty", "reload"):
            if cache == "reload":
                transfers.clear()
                page.reload(wait_until="domcontentloaded")
            page.wait_for_function("() => !!window.mapClock")
            # Do not interrupt still-loading font or image requests with reload.
            page.evaluate("document.fonts.ready")
            row = page.evaluate("window.mapClock")
            # Count actual responses as well as Resource Timing entries.
            # A preload and its consumer can appear separately, and a
            # cached reload may avoid the server altogether.
            batch = transfers.copy()
            laps = [path for path, size in batch if path.endswith(".slp")]
            assert not errors and row["lapCount"] >= 1, (layout, errors, row)
            assert 0 < row["htmlMs"] <= row["domMs"] <= row["frameMs"], row
            assert cache == "reload" or laps, (layout, cache, batch)
            assert all(path.endswith(f"/{layout}.aeroFormula.forward.slp") for path in laps)
            row.update(lapTransfers=len(laps), responses=len(batch), serverBytes=sum(s for _, s in batch))
            yield {"cache": cache, **{k: round(v, 2) if type(v) is float else v for k, v in row.items()}}
    finally:
        ctx.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--executable")
    parser.add_argument("--trials", type=int, default=10, help="measured trials after one warm-up")
    parser.add_argument("--track", action="append")
    args = parser.parse_args()
    layouts = args.track or ["cota-gp", "yas-marina-gp", "suzuka-gp", "singapore-gp"]
    if args.trials < 1:
        parser.error("Expected a positive trial count")

    def supported(folder):
        return {
            path.name.removesuffix(".aeroFormula.forward.slp")
            for path in folder.glob("assets/*/drive/laps/*.aeroFormula.forward.slp")
        }

    previous, current = supported(args.previous), supported(args.current)
    if not previous or not current:
        parser.error("Both arguments must be production build directories containing stock laps")
    if not set(layouts) <= current or len(set(layouts)) != len(layouts):
        parser.error("Choose distinct circuit IDs from the current build")
    headers = [
        "browser",
        "layout",
        "build",
        "trial",
        "cache",
        "clock",
        "htmlMs",
        "domMs",
        "frameMs",
        "lapCount",
        "lapStartMs",
        "lapEndMs",
        "bodies",
        "lapTransfers",
        "responses",
        "serverBytes",
    ]
    writer = csv.DictWriter(sys.stdout, headers, lineterminator="\n")
    writer.writeheader()
    with serve(args.previous) as old, serve(args.current) as new, sync_playwright() as api:
        runtime = getattr(api, args.browser)
        browser = runtime.launch(headless=True, executable_path=args.executable)
        print(args.browser, browser.version, file=sys.stderr)
        try:
            clocks = {}
            for trial in range(args.trials + 1):
                for i, layout in enumerate(layouts):
                    builds = [("current", new)]
                    if layout in previous:
                        builds.append(("previous", old))
                        if (trial + i) % 2:
                            builds.reverse()
                    for version, url in builds:
                        for row in pair(browser, url, layout):
                            clock = clocks.setdefault(layout, row["clock"])
                            assert clock == row["clock"], (layout, clock, row)
                            if trial:
                                writer.writerow(
                                    dict(
                                        browser=args.browser, layout=layout, build=version, trial=trial, **row
                                    )
                                )
                            print(
                                trial,
                                layout,
                                version,
                                row["cache"],
                                row["domMs"],
                                row["frameMs"],
                                row["lapCount"],
                                row["lapTransfers"],
                                row["serverBytes"],
                                file=sys.stderr,
                            )
        finally:
            browser.close()


if __name__ == "__main__":
    main()
