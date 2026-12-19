#!/usr/bin/env python3
"""Headless Playwright layout & runtime QA across every HTML page in site/."""

from __future__ import annotations

import http.server
import socketserver
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"


def discover_paths() -> list[str]:
    paths = []
    for f in sorted(SITE.rglob("*.html")):
        rel = f.relative_to(SITE).as_posix()
        if rel == "index.html":
            paths.append("/")
        elif rel.endswith("/index.html"):
            paths.append("/" + rel[: -len("index.html")])
        else:
            paths.append("/" + rel)
    return paths


def launch_browser(pw):
    try:
        return pw.chromium.launch(headless=True)
    except Exception:
        cache = Path.home() / ".cache/ms-playwright"
        for pat in ("chromium-*/chrome-linux*/chrome", "chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell"):
            matches = sorted(cache.glob(pat), reverse=True)
            if matches:
                return pw.chromium.launch(headless=True, executable_path=str(matches[0]))
        raise


def main() -> int:
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(SITE), **kw)
        def log_message(self, *a):
            pass

    srv = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    pages = discover_paths()
    failures: list[str] = []
    try:
        with sync_playwright() as pw:
            br = launch_browser(pw)
            for vw, vh, label in ((1440, 900, "desktop"), (390, 844, "mobile")):
                ctx = br.new_context(viewport={"width": vw, "height": vh})
                for path in pages:
                    pg = ctx.new_page()
                    errs: list[str] = []
                    pg.on("pageerror", lambda e: errs.append(str(e)))
                    pg.goto(f"http://127.0.0.1:{port}{path}", wait_until="networkidle")
                    ov = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    status = "OK" if (ov == 0 and not errs) else "FAIL"
                    print(f"[{status:4s}] {label:7s} {path:24s} overflow={ov}px page_errors={len(errs)}")
                    if ov > 0:
                        failures.append(f"{label} {path}: horizontal overflow {ov}px")
                    for e in errs:
                        failures.append(f"{label} {path}: pageerror {e}")
                    pg.close()
                ctx.close()
            br.close()
    finally:
        srv.shutdown()

    if failures:
        print("\nQA FAILED:", file=sys.stderr)
        for f in failures:
            print(f"  - {f}", file=sys.stderr)
        return 1
    print(f"\nQA PASSED: {len(pages)} pages x 2 viewports (0px overflow, 0 page errors).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
