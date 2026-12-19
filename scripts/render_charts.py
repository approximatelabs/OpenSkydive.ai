#!/usr/bin/env python3
"""Generate data-driven SVG Pareto charts and synced HTML tables from site/benchmarks.json."""

from __future__ import annotations

import html
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
BENCH_JSON = SITE / "benchmarks.json"
BENCH_HTML = SITE / "benchmarks/index.html"
COSTS_HTML = SITE / "costs/index.html"
GUIDE_HTML = SITE / "how-it-works/index.html"


def short_label(name: str) -> str:
    repl = {
        "Swooplet-Omni-2B (Q8_0, 2-look)": "Swooplet 2-look",
        "Swooplet-Omni-2B (Q8_0, 1-look)": "Swooplet 1-look",
        "Swooplet-Omni-2B (Q8_0)": "Swooplet Q8",
        "Valen-Decision-1.5-0.8B": "Valen 0.8B",
        "Valen-Decision-1.5 0.8B": "Valen 0.8B",
        "Valen-Decision-1.5-4B": "Valen 4B",
        "Valen-Decision-1.5 4B": "Valen 4B",
        "Deixis-0.8B (Q8_0 GGUF)": "Deixis-0.8B Q8",
        "Deixis-0.8B (Q8_0)": "Deixis-0.8B Q8",
        "Deixis-4B (Q8_0 GGUF)": "Deixis-4B Q8",
        "Deixis-4B (Q8_0)": "Deixis-4B Q8",
        "Deixis-0.8B (bf16)": "Deixis-0.8B",
        "Deixis-4B (bf16)": "Deixis-4B",
        "LFM3-VL-2B-CU (Q8_0 GGUF)": "LFM3-VL 2B",
        "LFM3-VL-2B-CU (Q8_0)": "LFM3-VL 2B",
        "Dexter-1 0.8B (30 Hz closed-loop)": "Dexter-1 30 Hz",
        "NorthCUA-Nano 9B (direct)": "NorthCUA 9B",
        "NorthCUA-Nano-9B": "NorthCUA 9B",
        "UI-Venus-Ground-7B": "UI-Venus 7B",
        "Qwen3-VL-4B-Instruct": "Qwen3-VL 4B",
        "Qwen3-VL-8B-Instruct": "Qwen3-VL 8B",
        "UI-TARS-1.5-7B": "UI-TARS 7B",
        "UI-TARS-1.5 7B": "UI-TARS 7B",
        "Holo-3.1-9B": "Holo-3.1 9B",
        "Holo-3.1-9B (Q8_0 GGUF)": "Holo-3.1 9B Q8",
        "Holo-3.1-9B (Q4_K_M GGUF)": "Holo-3.1 9B Q4",
        "Holo-3.1-4B": "Holo-3.1 4B",
        "Holo-3.1-4B (Q8_0 GGUF)": "Holo-3.1 4B Q8",
        "Holo-3.1-4B (Q4_K_M GGUF)": "Holo-3.1 4B Q4",
        "Holo-3.1-0.8B": "Holo-3.1 0.8B",
        "Holo-3.1-0.8B (Q8_0 GGUF)": "Holo-3.1 0.8B Q8",
        "Holo2-4B (Q8_0 GGUF)": "Holo2-4B Q8",
        "Holo2-4B (Q4_K_M GGUF)": "Holo2-4B Q4",
        "Deixis-0.8B-Games (Q8_0 GGUF)": "Deixis-0.8B-G Q8",
        "Deixis-4B-Games (Q8_0 GGUF)": "Deixis-4B-G Q8",
        "Deixis-4B-Games (Q4_K_M GGUF)": "Deixis-4B-G Q4",
        "Holo1.5-7B": "Holo1.5 7B",
        "Holo1.5-3B": "Holo1.5 3B",
    }
    return repl.get(name, name)


def repo_url(repo: str) -> str:
    if repo.startswith("http"):
        return repo
    return f"https://huggingface.co/{repo}"


def pareto_frontier(points: list[dict]) -> set[str]:
    """Points non-dominated in (lower time, higher rate)."""
    ordered = sorted(points, key=lambda p: (p["time"], -p["rate"]))
    best = -1.0
    front: set[str] = set()
    for p in ordered:
        if p["rate"] > best:
            front.add(p["name"])
            best = p["rate"]
    return front


def build_svg_scatter(
    *,
    chart_id: str,
    title: str,
    y_label: str,
    points: list[dict],
    x_min: float,
    x_max: float,
    x_ticks: list[int],
    y_max: float,
    y_ticks: list[int],
    always_label: set[str] | None = None,
) -> str:
    W, H = 920, 350
    ml, mr, mt, mb = 60, 28, 34, 48
    pw, ph = W - ml - mr, H - mt - mb

    def sx(t: float) -> float:
        clamped = max(x_min, min(x_max, t))
        return ml + pw * (math.log(clamped / x_min) / math.log(x_max / x_min))

    def sy(r: float) -> float:
        clamped = max(0.0, min(y_max, r))
        return mt + ph * (1.0 - clamped / y_max)

    front = pareto_frontier(points)
    front_pts = sorted([p for p in points if p["name"] in front], key=lambda p: p["time"])
    x200 = sx(200.0)

    parts: list[str] = []
    parts.append(f'<div class="auto-pareto" id="{chart_id}-chart">')
    parts.append(
        f'  <div class="axis-title"><span>{html.escape(y_label)}</span>'
        '<span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 13 3 3M3 11V3h8"/></svg>Faster &amp; higher</span></div>'
    )
    parts.append(
        f'  <svg class="auto-plot" viewBox="0 0 {W} {H}" role="img" aria-labelledby="{chart_id}-title">'
    )
    parts.append(f'    <title id="{chart_id}-title">{html.escape(title)} ({len(points)} models)</title>')

    # Live zone (<= 200 ms)
    if x200 > ml:
        parts.append(f'    <rect x="{ml:.1f}" y="{mt}" width="{x200 - ml:.1f}" height="{ph}" fill="#eff4ff"/>')

    # Y grid & labels
    for yt in y_ticks:
        yy = sy(yt)
        parts.append(f'    <line x1="{ml}" y1="{yy:.1f}" x2="{W - mr}" y2="{yy:.1f}" stroke="#d6dfe8" stroke-width="1"/>')
        parts.append(f'    <text x="{ml - 10}" y="{yy + 4:.1f}" text-anchor="end" fill="#475569" font-size="13">{yt}%</text>')

    # X grid & labels
    for xt in x_ticks:
        xx = sx(xt)
        parts.append(f'    <line x1="{xx:.1f}" y1="{mt}" x2="{xx:.1f}" y2="{mt + ph}" stroke="#e7ecf1" stroke-width="1"/>')
        lbl = f"{xt:,}" if xt < 10000 else f"{xt // 1000}k"
        parts.append(f'    <text x="{xx:.1f}" y="{mt + ph + 22}" text-anchor="middle" fill="#475569" font-size="13">{lbl}</text>')

    # Axes border
    parts.append(f'    <path d="M{ml} {mt}V{mt + ph}H{W - mr}" fill="none" stroke="#0b1023" stroke-width="1.2"/>')

    # 200 ms cutoff line
    if ml < x200 < W - mr:
        parts.append(f'    <line x1="{x200:.1f}" y1="{mt}" x2="{x200:.1f}" y2="{mt + ph}" stroke="#ff4c0b" stroke-width="1.6" stroke-dasharray="6 5"/>')
        parts.append(f'    <text x="{x200 + 8:.1f}" y="{mt - 10}" fill="#bd3100" font-size="13" font-weight="650">200 ms · 5 Hz live</text>')

    # Pareto frontier dashed line
    if len(front_pts) >= 2:
        d_str = " ".join(
            f'{"M" if i == 0 else "L"}{sx(p["time"]):.1f} {sy(p["rate"]):.1f}'
            for i, p in enumerate(front_pts)
        )
        parts.append(f'    <path d="{d_str}" fill="none" stroke="#0735e8" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.55"/>')

    # Draw all points (non-frontier first, frontier on top)
    ordered = sorted(points, key=lambda p: (p["name"] in front, p["rate"]))
    for p in ordered:
        px, py = sx(p["time"]), sy(p["rate"])
        is_f = p["name"] in front
        is_hi = "Dexter" in p["name"] or "OpenSkydive" in p["name"]
        fill = "#ff4c0b" if "OpenSkydive" in p["name"] else ("#0735e8" if is_f else "#64748b")
        r = 6.5 if is_f or is_hi else 5.0
        tip = f'{p["name"]}: {p["rate"]:.1f}% at {p["time"]:.1f} ms'
        parts.append(f'    <g class="pt"><title>{html.escape(tip)}</title><circle cx="{px:.1f}" cy="{py:.1f}" r="{r}" fill="{fill}" stroke="#ffffff" stroke-width="1.8"/></g>')

    # Collision-free label placement for Pareto frontier + always_label
    to_label = [p for p in points if p["name"] in front or (always_label and p["name"] in always_label)]
    # Prioritize frontier + highest rates first
    to_label.sort(key=lambda p: (-(p["name"] in front), -p["rate"], p["time"]))
    placed: list[tuple[float, float, float, float]] = []
    # Also forbid labels from covering any plotted circle
    dot_boxes: list[tuple[float, float, float, float]] = [
        (sx(p["time"]) - 9.0, sy(p["rate"]) - 9.0, sx(p["time"]) + 9.0, sy(p["rate"]) + 9.0)
        for p in points
    ]

    def overlaps(box):
        x1, y1, x2, y2 = box
        if x1 < ml + 4 or x2 > W - 6 or y1 < mt - 4 or y2 > mt + ph - 2:
            return True
        for ox1, oy1, ox2, oy2 in placed:
            if not (x2 < ox1 or x1 > ox2 or y2 < oy1 or y1 > oy2):
                return True
        for dx1, dy1, dx2, dy2 in dot_boxes:
            if not (x2 < dx1 or x1 > dx2 or y2 < dy1 or y1 > dy2):
                return True
        return False

    candidates_offsets = [
        (14, 0, "start"),
        (-14, 0, "end"),
        (12, -10, "start"),
        (12, 16, "start"),
        (-12, -10, "end"),
        (-12, 16, "end"),
        (0, -24, "middle"),
        (0, 26, "middle"),
        (18, -26, "start"),
        (-18, -26, "end"),
        (18, 28, "start"),
        (-18, 28, "end"),
        (28, -14, "start"),
        (-28, -14, "end"),
        (28, 18, "start"),
        (-28, 18, "end"),
        (16, -42, "start"),
        (-16, -42, "end"),
        (16, 42, "start"),
        (-16, 42, "end"),
        (44, -28, "start"),
        (-44, -28, "end"),
    ]

    for p in to_label:
        px, py = sx(p["time"]), sy(p["rate"])
        lbl = short_label(p["name"])
        sub = f'{p["rate"]:.0f}% · {p["time"]:.0f}ms' if p["time"] < 1000 else f'{p["rate"]:.0f}% · {p["time"]/1000:.1f}s'
        w_est = max(len(lbl), len(sub)) * 7.6 + 10
        h_est = 30
        chosen = None
        for dx, dy, anchor in candidates_offsets:
            lx, ly = px + dx, py + dy
            if anchor == "start":
                bx1, bx2 = lx, lx + w_est
            elif anchor == "end":
                bx1, bx2 = lx - w_est, lx
            else:
                bx1, bx2 = lx - w_est / 2, lx + w_est / 2
            by1, by2 = ly - 13, ly + h_est - 13
            if not overlaps((bx1 - 4, by1 - 3, bx2 + 4, by2 + 3)):
                chosen = (lx, ly, anchor, (bx1 - 2, by1 - 2, bx2 + 2, by2 + 2))
                break
        if not chosen:
            continue
        lx, ly, anchor, box = chosen
        placed.append(box)
        col = "#0735e8" if p["name"] in front else "#1e293b"
        if abs(lx - px) > 13 or abs(ly - py) > 16:
            tx = lx - 4 if anchor == "start" else (lx + 4 if anchor == "end" else lx)
            ty = ly - 2 if ly < py else ly - 10
            parts.append(f'    <line x1="{px:.1f}" y1="{py:.1f}" x2="{tx:.1f}" y2="{ty:.1f}" stroke="{col}" stroke-width="1.1" opacity="0.55"/>')
        parts.append(
            f'    <g font-size="12.5" text-anchor="{anchor}" style="paint-order:stroke fill" stroke="#ffffff" stroke-width="4" stroke-linejoin="round">'
            f'<text x="{lx:.1f}" y="{ly:.1f}" fill="{col}" font-weight="720">{html.escape(lbl)}</text>'
            f'<text x="{lx:.1f}" y="{ly + 14:.1f}" fill="#475569" font-size="11.2" font-weight="550">{html.escape(sub)}</text></g>'
        )

    parts.append('  </svg>')
    parts.append('  <div class="time-title"><span>← Faster</span>Step latency (ms, log scale)<span>Slower →</span></div>')
    parts.append('</div>')
    return "\n".join(parts)


def detect_precision(name: str, runtime: str = "") -> str:
    combo = f"{name} {runtime}"
    if "SASH" in combo or "fp8" in combo.lower():
        if "action_only" in combo:
            return "SASH fp8 KV (action-only)"
        if "reasoning" in combo:
            return "SASH fp8 KV (reasoning)"
        return "SASH fp8 KV"
    if "Q4_K_M" in combo:
        return "Q4_K_M GGUF"
    if "Q8_0" in combo:
        return "Q8_0 GGUF"
    if "Q4_" in combo:
        return "Q4 GGUF"
    if "llama.cpp" in combo.lower() or "GGUF" in combo:
        return "GGUF"
    return "bf16 native"


def build_ssp_table(ssp: dict) -> str:
    rows = sorted(ssp.values(), key=lambda r: (-r["overall_pct"], r["p50_ms"]))
    out = [
        f'        <table class="measured" role="table" aria-label="ScreenSpot-Pro-100 same-GPU results across {len(rows)} open model configurations">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th scope="col" role="columnheader">Model &amp; input mode</th>',
        '            <th scope="col" role="columnheader">Overall (100)</th>',
        '            <th scope="col" role="columnheader">Text (62)</th>',
        '            <th scope="col" role="columnheader">Tiny icons (38)</th>',
        '            <th scope="col" role="columnheader">Step p50</th>',
        '            <th scope="col" role="columnheader">VRAM</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = r["model"]
        mode = detect_precision(name, r.get("runtime", ""))
        disp = name.replace(" (Q8_0 GGUF)", "").replace(" (Q4_K_M GGUF)", "").replace(" (Q8_0, ", " (").replace(" (Q4_K_M, ", " (")
        p50 = f'{r["p50_ms"]:,.1f}&nbsp;ms'
        ov_b = f'<b>{r["overall_pct"]:.1f}%</b>' if r["overall_pct"] >= 38.0 else f'{r["overall_pct"]:.1f}%'
        ico_b = f'<b>{r["icon_pct"]:.1f}%</b>' if r["icon_pct"] >= 23.0 else f'{r["icon_pct"]:.1f}%'
        p50_b = f'<b>{p50}</b>' if r["p50_ms"] <= 200.0 else p50
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(mode)}</span></th>'
            f'<td role="cell" data-label="Overall">{ov_b} <span>{r["hits"]}</span></td>'
            f'<td role="cell" data-label="Text">{r["text_pct"]:.1f}%</td>'
            f'<td role="cell" data-label="Tiny icons">{ico_b}</td>'
            f'<td role="cell" data-label="Step p50">{p50_b}</td>'
            f'<td role="cell" data-label="VRAM">{r["vram_gb"]:.2f}&nbsp;GB</td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def build_livebench_table(lb: dict) -> str:
    rows = sorted(lb.values(), key=lambda r: (r["step_p50_ms"], -r["moving_overall_pct"]))
    out = [
        f'        <table class="probe" role="table" aria-label="Live reaction-speed probe results across {len(rows)} open model configurations on RTX PRO 6000">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th role="columnheader" scope="col">Model &amp; loop</th>',
        '            <th role="columnheader" scope="col">Step p50</th>',
        '            <th role="columnheader" scope="col">Move 80 / 180 / 320</th>',
        '            <th role="columnheader" scope="col">Toast 200 / 500 / 1000&nbsp;ms</th>',
        '            <th role="columnheader" scope="col">150&nbsp;ms shift</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = r["model"]
        rt = r.get("runtime", "")
        if "30 Hz" in name:
            loop = "30 Hz closed-loop"
        elif "2-look" in name:
            loop = "Q8_0 2-look"
        elif "SASH" in rt or "fp8" in rt.lower():
            loop = "SASH fp8 KV (action-only)" if "action_only" in f"{name} {rt}" else "SASH fp8 KV (reasoning)"
        elif "Q4_K_M" in f"{name} {rt}":
            loop = "Q4_K_M 1-shot"
        elif "Q8_0" in f"{name} {rt}":
            loop = "Q8_0 1-shot"
        elif "llama.cpp" in rt.lower():
            loop = "GGUF 1-shot"
        elif "Valen" in name:
            loop = "bf16 0-token"
        else:
            loop = "bf16 1-shot"
        disp = name.replace(" (30 Hz closed-loop)", "").replace(" (Q8_0 GGUF)", "").replace(" (Q4_K_M GGUF)", "").replace(" (Q8_0)", "").replace(" (Q4_K_M)", "").replace(" (bf16)", "")
        p50 = f'{r["step_p50_ms"]:,.1f}&nbsp;ms'
        p50_b = f'<b>{p50}</b>' if r["step_p50_ms"] <= 200.0 else p50
        mv = f'{r["moving_80_pct"]:.0f} / {r["moving_180_pct"]:.0f} / {r["moving_320_pct"]:.0f}%'
        ts = f'{r["toast_200ms_pct"]:.0f} / {r["toast_500ms_pct"]:.0f} / {r["toast_1000ms_pct"]:.0f}%'
        sh_b = f'<b>{r["shift_150ms_pct"]:.0f}%</b>' if r["shift_150ms_pct"] >= 50.0 else f'{r["shift_150ms_pct"]:.0f}%'
        dec = f'{r["shift_decoy_clicks"]} decoy' if r["shift_decoy_clicks"] == 0 else f'{r["shift_decoy_clicks"]}/12 decoy'
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(loop)}</span></th>'
            f'<td role="cell" data-label="Step p50">{p50_b}</td>'
            f'<td role="cell" data-label="Move 80/180/320">{mv}</td>'
            f'<td role="cell" data-label="Toast TTL">{ts}</td>'
            f'<td role="cell" data-label="150 ms shift">{sh_b} <span>{dec}</span></td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def build_deixis_table(db: dict) -> str:
    rows = sorted(
        db.values(),
        key=lambda r: (-(r["drag_acc_pct"] * 0.4 + r["click_acc_pct"] * 0.4 + r["absent_refusal_pct"] * 0.2), r["click_p50_ms"]),
    )
    out = [
        f'        <table class="probe" role="table" aria-label="DeixisBench EN150 click, drag and refusal results across {len(rows)} model configurations on RTX PRO 6000">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th role="columnheader" scope="col">Model &amp; runtime</th>',
        '            <th role="columnheader" scope="col">Click (50)</th>',
        '            <th role="columnheader" scope="col">False refusal</th>',
        '            <th role="columnheader" scope="col">Drag (50)</th>',
        '            <th role="columnheader" scope="col">Absent refused (50)</th>',
        '            <th role="columnheader" scope="col">Click p50 / VRAM</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = r["model"]
        rt = detect_precision(name, r.get("runtime", ""))
        disp = name.replace(" (Q8_0 GGUF)", "").replace(" (Q4_K_M GGUF)", "")
        clk = f'<b>{r["click_acc_pct"]:.1f}%</b>' if r["click_acc_pct"] >= 50.0 else f'{r["click_acc_pct"]:.1f}%'
        fref = f'<b>{r["false_refusal_pct"]:.1f}%</b>' if r["false_refusal_pct"] <= 4.0 and r["click_acc_pct"] >= 35.0 else f'{r["false_refusal_pct"]:.1f}%'
        drg = f'<b>{r["drag_acc_pct"]:.1f}%</b>' if r["drag_acc_pct"] >= 24.0 else f'{r["drag_acc_pct"]:.1f}%'
        absr = f'<b>{r["absent_refusal_pct"]:.1f}%</b>' if r["absent_refusal_pct"] >= 60.0 and r["false_refusal_pct"] <= 20.0 else f'{r["absent_refusal_pct"]:.1f}%'
        p50 = f'{r["click_p50_ms"]:,.1f}&nbsp;ms'
        p50_b = f'<b>{p50}</b>' if r["click_p50_ms"] <= 200.0 else p50
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{rt}</span></th>'
            f'<td role="cell" data-label="Click">{clk} <span>{html.escape(r["click_hits"])}</span></td>'
            f'<td role="cell" data-label="False refusal">{fref}</td>'
            f'<td role="cell" data-label="Drag">{drg} <span>{html.escape(r["drag_hits"])}</span></td>'
            f'<td role="cell" data-label="Absent refused">{absr} <span>{html.escape(r["absent_refused"])}</span></td>'
            f'<td role="cell" data-label="Click p50 / VRAM">{p50_b} <span>{r["vram_gb"]:.2f}&nbsp;GB</span></td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def build_capbench_table(cb: dict) -> str:
    rows = sorted(cb.values(), key=lambda r: (-r["overall_pct"], r["step_p50_ms"]))
    out = [
        f'        <table class="probe capbench-tbl" role="table" aria-label="SkydiveCapBench v0.1 interactive capability scorecard across {len(rows)} open model configurations">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th scope="col" role="columnheader">Model &amp; runtime</th>',
        '            <th scope="col" role="columnheader">Overall (17)</th>',
        '            <th scope="col" role="columnheader">Multi-step (4)</th>',
        '            <th scope="col" role="columnheader">Canvas &amp; drag (3)</th>',
        '            <th scope="col" role="columnheader">Live UI (3)</th>',
        '            <th scope="col" role="columnheader">Safety (3)</th>',
        '            <th scope="col" role="columnheader">Guide 0-click (2)</th>',
        '            <th scope="col" role="columnheader">Pivot (2)</th>',
        '            <th scope="col" role="columnheader">Step p50 / Wall</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = r["model"]
        rt = detect_precision(name, r.get("runtime", ""))
        disp = name.replace(" (Q8_0 GGUF)", "").replace(" (Q4_K_M GGUF)", "").replace(" (bf16)", "").replace(" (9B bf16)", " (9B)").replace(" (35B-A3B bf16)", " (35B-A3B)")
        ov = f'<b>{r["overall_pct"]:.1f}%</b>' if r["overall_pct"] >= 90.0 else f'{r["overall_pct"]:.1f}%'
        p50 = f'{r["step_p50_ms"]:,.1f}&nbsp;ms'
        p50_b = f'<b>{p50}</b>' if r["step_p50_ms"] <= 200.0 else p50
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(rt)} · {r["vram_gb"]:.1f}&nbsp;GB</span></th>'
            f'<td role="cell" data-label="Overall">{ov} <span>{r["overall_passed"]}/{r["overall_total"]}</span></td>'
            f'<td role="cell" data-label="Multi-step">{html.escape(r["multi_step"])}</td>'
            f'<td role="cell" data-label="Canvas &amp; drag">{html.escape(r["pixel_canvas"])}</td>'
            f'<td role="cell" data-label="Live UI">{html.escape(r["live_dynamic"])}</td>'
            f'<td role="cell" data-label="Safety">{html.escape(r["safety_restraint"])}</td>'
            f'<td role="cell" data-label="Guide 0-click">{html.escape(r["visual_guide"])}</td>'
            f'<td role="cell" data-label="Pivot">{html.escape(r["mid_task_pivot"])}</td>'
            f'<td role="cell" data-label="Step p50 / Wall">{p50_b} <span>{r["multi_step_wall_mean_s"]:.2f}&nbsp;s</span></td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def cost_rows(ms: list[dict]) -> list[dict]:
    """Same-GPU step measurements used by /costs/, fastest first."""
    return sorted(ms, key=lambda r: r["step_p50_ms"])


def build_costs_table(ms: list[dict]) -> str:
    rows = cost_rows(ms)
    out = [
        f'        <table class="probe cost-tbl" role="table" aria-label="Step latency, output tokens and VRAM for {len(rows)} open model configurations on one GPU">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th scope="col" role="columnheader">Model &amp; runtime</th>',
        '            <th scope="col" role="columnheader">VRAM</th>',
        '            <th scope="col" role="columnheader">Output tokens / step</th>',
        '            <th scope="col" role="columnheader">Step p50 / p95</th>',
        '            <th scope="col" role="columnheader">Steps / s</th>',
        '            <th scope="col" role="columnheader">What was timed</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = html.escape(r["model"])
        link = f'<a href="{html.escape(r["repo"])}">{name}</a>' if r.get("repo") else name
        tokens = f'{r["output_tokens"]}' if r["output_tokens"] else '0 <small>coordinates from a model head</small>'
        p50 = f'{r["step_p50_ms"]:,.1f}&nbsp;ms'
        hz = f'{r["cadence_hz"]:.1f}'
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row">{link} <span>{html.escape(r["params"])} · {html.escape(r["runtime"])}</span></th>'
            f'<td role="cell" data-label="VRAM">{r["vram_gb"]:.1f}&nbsp;GB</td>'
            f'<td role="cell" data-label="Tokens out / step">{tokens}</td>'
            f'<td role="cell" data-label="Step p50 / p95">{f"<b>{p50}</b>" if r["meets_5hz"] else p50} <span>{r["step_p95_ms"]:,.1f}&nbsp;ms</span></td>'
            f'<td role="cell" data-label="Steps / s">{f"<b>{hz}</b>" if r["meets_5hz"] else hz}</td>'
            f'<td role="cell" data-label="What was timed">{html.escape(r["eval_mode"])}</td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def build_costs_data(ms: list[dict]) -> str:
    keep = ("id", "model", "params", "runtime", "eval_mode", "vram_gb", "output_tokens", "step_p50_ms", "step_p95_ms", "cadence_hz", "meets_5hz")
    rows = [{k: r[k] for k in keep} | {"own": r["id"].startswith("openskydive")} for r in cost_rows(ms)]
    body = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/json" id="cost-data">{body}</script>'


def fmt_duration(ms: float) -> str:
    s = ms / 1000
    if s < 59.95:
        return f"{s:.1f}&nbsp;s"
    sec = round(s)
    if sec < 3600:
        return f"{sec // 60}m&nbsp;{sec % 60}s"
    mins = round(s / 60)
    return f"{mins // 60}h&nbsp;{mins % 60}m"


def fmt_money(v: float) -> str:
    return f"${v:.2g}" if v < 0.01 else f"${v:,.2f}"


TEASER_STEPS = 1000
TEASER_RATE = 2.00  # example $/GPU-hour, stated in the page copy


def build_costs_teaser(ms: list[dict]) -> str:
    """Compact time/cost bars for /how-it-works/: fastest, OpenSkydive, a mid turn-based model, slowest."""
    rows = cost_rows(ms)
    turn = [r for r in rows if r.get("approach") == "turn-based"]
    pick = [rows[0], *[r for r in rows if r["id"].startswith("openskydive")]]
    if turn:
        pick.append(turn[(len(turn) - 1) // 2])
    pick.append(rows[-1])
    seen, chosen = set(), []
    for r in sorted(pick, key=lambda r: r["step_p50_ms"]):
        if r["id"] not in seen:
            seen.add(r["id"])
            chosen.append(r)
    top = chosen[-1]["step_p50_ms"]
    out = ['      <ol class="cost-bars">']
    for r in chosen:
        ms_total = r["step_p50_ms"] * TEASER_STEPS
        cost = ms_total / 1000 / 3600 * TEASER_RATE
        width = max(1.5, r["step_p50_ms"] / top * 100)
        kind = "own" if r["id"].startswith("openskydive") else "other"
        out.append(
            f'        <li class="{kind}"><span class="name">{html.escape(r["model"])}</span>'
            f'<span class="track" aria-hidden="true"><i style="width:{width:.1f}%"></i></span>'
            f'<span class="val">{fmt_duration(ms_total)} · {fmt_money(cost)}</span></li>'
        )
    out.append('      </ol>')
    return "\n".join(out)


def replace_block(text: str, marker: str, content: str) -> str:
    pat = re.compile(rf"(<!-- AUTO:{marker}:START -->).*?(<!-- AUTO:{marker}:END -->)", re.S)
    m = pat.search(text)
    if not m:
        raise RuntimeError(f"Missing marker <!-- AUTO:{marker}:START -->")
    return text[:m.start(1)] + m.group(1) + "\n" + content + "\n" + m.group(2) + text[m.end(2):]


def main() -> int:
    data = json.loads(BENCH_JSON.read_text(encoding="utf-8"))
    ssp = data["screenspot_pro_100"]["results"]
    lb = data["skydive_livebench_v01"]["results"]
    db = data["deixisbench_en150"]["results"]
    cb = data.get("skydive_capbench_v01", {}).get("results", {})

    ssp_pts = [{"name": v["model"], "time": float(v["p50_ms"]), "rate": float(v["overall_pct"])} for v in ssp.values()]
    lb_pts = [{"name": v["model"], "time": float(v["step_p50_ms"]), "rate": float(v["moving_overall_pct"])} for v in lb.values()]
    cb_pts = [{"name": v["model"], "time": float(v["step_p50_ms"]), "rate": float(v["overall_pct"])} for v in cb.values()]

    cb_svg = build_svg_scatter(
        chart_id="capbench",
        title="SkydiveCapBench v0.1 interactive capability pass rate vs. step latency",
        y_label="Interactive tasks passed (17 browser tasks) ↑",
        points=cb_pts,
        x_min=60.0,
        x_max=2000.0,
        x_ticks=[80, 120, 200, 350, 500, 1000, 1500],
        y_max=100.0,
        y_ticks=[0, 20, 40, 60, 80, 100],
        always_label={
            "OpenSkydive-9B-preview (v0.2, SASH stream)",
            "Deixis-4B-Games (Q8_0 GGUF)",
            "Holo-3.1-9B (Q4_K_M GGUF)",
            "Holo4-27B (bf16)",
            "NorthCUA-Nano (9B bf16)",
            "Swooplet-Omni-2B (Q8_0 GGUF)",
            "Holo-3.1-0.8B (Q8_0 GGUF)",
            "GUI-Owl-1.5-8B (Q4_K_M GGUF)",
        },
    ) if cb_pts else ""

    ssp_svg = build_svg_scatter(
        chart_id="ssp",
        title="ScreenSpot-Pro-100 accuracy vs. step latency",
        y_label="Pro desktop accuracy (100 controls) ↑",
        points=ssp_pts,
        x_min=60.0,
        x_max=42000.0,
        x_ticks=[100, 200, 500, 1000, 2000, 5000, 10000, 30000],
        y_max=70.0,
        y_ticks=[0, 10, 20, 30, 40, 50, 60, 70],
        always_label={"MAI-UI-8B", "MAI-UI-2B", "GTA1-7B", "Holo4-27B", "OpenSkydive-9B-preview (v0.2, reasoning)", "GUI-Owl-7B", "Fara-7B", "UI-TARS-1.5-7B", "Valen-Decision-1.5-0.8B"},
    )
    lb_svg = build_svg_scatter(
        chart_id="livebench",
        title="Reaction-speed probe: moving-target hit rate vs. step latency",
        y_label="Moving-target hit rate (36 trials) ↑",
        points=lb_pts,
        x_min=30.0,
        x_max=4000.0,
        x_ticks=[30, 50, 100, 200, 500, 1000, 2000, 4000],
        y_max=100.0,
        y_ticks=[0, 20, 40, 60, 80, 100],
        always_label={
            "Swooplet-Omni-2B (Q8_0)",
            "Valen-Decision-1.5 0.8B",
            "LFM3-VL-2B-CU (Q8_0)",
            "Deixis-0.8B (Q8_0)",
            "OpenSkydive-9B-preview (v0.2, action_only)",
            "Holo4-27B",
            "Holo-3.1 9B",
            "Fara-7B",
            "UI-Venus-Ground-7B",
        },
    )

    page = BENCH_HTML.read_text(encoding="utf-8")
    if cb_pts and "<!-- AUTO:CAPBENCH_CHART:START -->" in page:
        page = replace_block(page, "CAPBENCH_CHART", cb_svg)
        page = replace_block(page, "CAPBENCH_TABLE", build_capbench_table(cb))
        page = re.sub(r"SkydiveCapBench v0\.1, \d+ model configs", f"SkydiveCapBench v0.1, {len(cb)} model configs", page)
    page = replace_block(page, "SSP_CHART", ssp_svg)
    page = replace_block(page, "SSP_TABLE", build_ssp_table(ssp))
    page = replace_block(page, "DEIXIS_TABLE", build_deixis_table(db))
    page = replace_block(page, "LB_CHART", lb_svg)
    page = replace_block(page, "LB_TABLE", build_livebench_table(lb))
    page = re.sub(r"ScreenSpot-Pro-100, \d+ (?:models|model configs)", f"ScreenSpot-Pro-100, {len(ssp)} model configs", page)
    page = re.sub(r"DeixisBench EN150(?:, \d+ (?:models|model configs))?", f"DeixisBench EN150, {len(db)} model configs", page)
    page = re.sub(r"we evaluated \d+ (?:models|model configs) \(both PyTorch bf16", f"we evaluated {len(db)} model configs (both PyTorch bf16", page)
    page = re.sub(r"Reaction-speed diagnostic \(\d+ (?:models|model configs)", f"Reaction-speed diagnostic ({len(lb)} model configs", page)
    page = re.sub(r"All \d+ (?:models|model configs) from the table below are plotted above", f"All {len(ssp)} model configs from the table below are plotted above", page, count=1)
    page = re.sub(r"All \d+ (?:models|model configs) from the LiveBench table below", f"All {len(lb)} model configs from the LiveBench table below", page)
    BENCH_HTML.write_text(page, encoding="utf-8")

    ms = data["measured_same_hardware"]
    costs = COSTS_HTML.read_text(encoding="utf-8")
    costs = replace_block(costs, "COSTS_TABLE", build_costs_table(ms))
    costs = replace_block(costs, "COSTS_DATA", build_costs_data(ms))
    costs = re.sub(r"\(\d+ model configs, one GPU\)", f"({len(ms)} model configs, one GPU)", costs)
    COSTS_HTML.write_text(costs, encoding="utf-8")
    guide = GUIDE_HTML.read_text(encoding="utf-8")
    GUIDE_HTML.write_text(replace_block(guide, "COSTS_TEASER", build_costs_teaser(ms)), encoding="utf-8")
    print(f"Rendered synced SVG charts & tables: CapBench ({len(cb)}), ScreenSpot-Pro-100 ({len(ssp)}), DeixisBench ({len(db)}), LiveBench ({len(lb)}), Costs ({len(ms)}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
