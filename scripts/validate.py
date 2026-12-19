#!/usr/bin/env python3
"""Integrity and privacy validator for openskydive.ai (runs locally and in CI)."""

from __future__ import annotations

import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from render_research import render

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
SKIP_DIRS = {".git", ".wrangler", "node_modules", "__pycache__", "scratch"}
TEXT_EXTS = {".html", ".css", ".js", ".json", ".xml", ".txt", ".md", ".yml", ".yaml"}

SECRET_PATTERNS = [
    (re.compile(r"/home/[a-zA-Z0-9._-]+/"), "local /home/ filesystem path"),
    (re.compile(r"/Users/[a-zA-Z0-9._-]+/"), "local /Users/ filesystem path"),
    (re.compile(r"/data/[a-zA-Z0-9._-]+/"), "local /data/ filesystem path"),
    (re.compile(r"\[local-path\]"), "redacted [local-path] placeholder"),
    (re.compile(r"(?:sk-|gho_|ghp_|hf_)[A-Za-z0-9]{16,}"), "potential API token"),
    (re.compile(r"\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b"), "Tailscale / CGNAT IP"),
]

ASSET_REF_RE = re.compile(r"""(?:src|href|poster)=["'](/[^"'?#]+)["']""")

# Only these two public URLs contain the same segment as a private data root.
PUBLIC_RESEARCH_URL = re.compile(
    r"""(?<![\w./-])(?:https://openskydive\.ai)?/research/data/(?:datasets|environments)/(?=["'?#\s<]|$)"""
)


def iter_files(base: Path):
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for name in sorted(filenames):
            yield Path(dirpath) / name


def main() -> int:
    errors: list[str] = []
    json_count = 0
    html_count = 0

    if not SITE.is_dir():
        print("FAILED: missing site/ directory", file=sys.stderr)
        return 1

    # 1. Validate all JSON files under site/
    for p in iter_files(SITE):
        rel = p.relative_to(ROOT).as_posix()
        if p.suffix == ".json":
            json_count += 1
            try:
                json.loads(p.read_text(encoding="utf-8"))
            except Exception as exc:
                errors.append(f"Invalid JSON in {rel}: {exc}")

    # 2. Validate site/sitemap.xml
    sitemap = SITE / "sitemap.xml"
    if not sitemap.exists():
        errors.append("Missing site/sitemap.xml")
    else:
        try:
            ET.parse(sitemap)
        except Exception as exc:
            errors.append(f"Invalid site/sitemap.xml: {exc}")

    # 3. Validate internal asset/page references in site/**/*.html
    for p in iter_files(SITE):
        if p.suffix != ".html":
            continue
        html_count += 1
        rel = p.relative_to(ROOT).as_posix()
        text = p.read_text(encoding="utf-8")
        for match in ASSET_REF_RE.finditer(text):
            ref = match.group(1)
            if ref.startswith("/api/"):
                continue
            target = SITE / ref.lstrip("/")
            if ref.endswith("/"):
                ok = (target / "index.html").is_file()
            else:
                ok = target.is_file() or (target / "index.html").is_file()
            if not ok:
                errors.append(f"Broken internal link in {rel}: {ref}")

    # 4. Scan repo text files for leaked local paths, placeholders, IPs, or tokens
    for p in iter_files(ROOT):
        if p.suffix not in TEXT_EXTS or p.name == "validate.py":
            continue
        rel = p.relative_to(ROOT).as_posix()
        text = p.read_text(encoding="utf-8", errors="ignore")
        text = PUBLIC_RESEARCH_URL.sub("", text)
        for rx, label in SECRET_PATTERNS:
            m = rx.search(text)
            if m:
                errors.append(f"Disallowed {label} in {rel}: {m.group(0)!r}")

    if not errors:
        for path, content in render().items():
            if not path.is_file() or path.read_bytes() != content:
                errors.append(f"Stale {path.relative_to(ROOT)}. Run python3 scripts/render_research.py")

    if errors:
        print(f"FAILED ({len(errors)} error(s)):", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(f"OK: validated {html_count} HTML pages, {json_count} JSON files, sitemap.xml, internal links, and privacy scan.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
