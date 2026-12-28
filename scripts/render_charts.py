#!/usr/bin/env python3
"""Generate data-driven SVG Pareto charts (with 95% Wilson CIs) and synced HTML tables from site/benchmarks.json."""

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


def wilson_95(k: float, n: int, z: float = 1.959963984540054) -> tuple[float, float]:
    if n <= 0:
        return (0.0, 0.0)
    p = max(0.0, min(1.0, k / n))
    denom = 1.0 + z * z / n
    center = (p + z * z / (2.0 * n)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + z * z / (4.0 * n)) / n)) / denom
    return (round(max(0.0, center - half) * 100.0, 1), round(min(1.0, center + half) * 100.0, 1))


def short_label(name: str) -> str:
    repl = {
        "OpenSkydive-9B-preview (v0.2, 3-Lane)": "OpenSkydive-9B v0.2",
        "OpenSkydive-9B-preview (v0.2, plain)": "OpenSkydive-9B (plain)",
        "Holo-3.1 agent (published)": "Holo-3.1 agent (ext)",
        "OpenCUA-72B (published)": "OpenCUA-72B (ext)",
        "UI-TARS-1.5 7B (published)": "UI-TARS-1.5 7B (ext)",
        "OpenSkydive-9B-preview (v0.2, SASH stream)": "OpenSkydive-9B v0.2",
        "OpenSkydive-9B-preview (v0.2 + DeepSeek)": "OpenSkydive-9B v0.2",
        "OpenSkydive-9B-preview (v0.2, action_only)": "OpenSkydive-9B v0.2",
        "OpenSkydive-9B-preview (v0.2, reasoning)": "OpenSkydive-9B v0.2 (r)",
        "Human baseline": "Human (ref)",
        "Dexter-1 + gpt-6.2-sol": "Dexter-1 + gpt-6.2 (ext)",
        "Browser-Use (gemini-3-flash)": "Browser-Use (ext)",
        "Open-Skydive-Reflex-4B-v5.0 (Q5_K_M GGUF, 2-stage zoom)": "Reflex-4B v5 Q5 zoom",
        "Open-Skydive-Reflex-4B-v5.0 (Q4_K_M GGUF, 2-stage zoom)": "Reflex-4B v5 Q4 zoom",
        "Open-Skydive-Reflex-4B-v5.0 (Q5_K_M GGUF, 1-stage)": "Reflex-4B v5 Q5 1-stg",
        "Open-Skydive-Reflex-4B-v5.0 (Q4_K_M GGUF, 1-stage)": "Reflex-4B v5 Q4 1-stg",
        "Open-Skydive-Reflex-4B-v5.0 (Stage 1 crisp)": "Reflex-4B v5 1-stage",
        "Open-Skydive-Reflex-4B-v5.0 (2-stage 768px zoom)": "Reflex-4B v5 zoom",
        "Open-Skydive-Reflex-4B-v5.0 (1920x1088 Stage 1)": "Reflex-4B v5 1-stage",
        "Open-Skydive-Reflex-4B-v5.0 (1920x1088 crisp)": "Reflex-4B v5 crisp",
        "Open-Skydive-Reflex-4B-v5.0 (768x448 reflex)": "Reflex-4B v5 reflex",
        "Open-Skydive-Reflex-4B-v5.0 (Q5_K_M GGUF)": "Reflex-4B v5 Q5",
        "Open-Skydive-Reflex-4B-v5.0 (Q4_K_M GGUF)": "Reflex-4B v5 Q4",
        "Open-Skydive-Reflex-4B-v5.0 (bf16)": "Reflex-4B v5",
        "Open-Skydive-Reflex-4B-v5.0": "Reflex-4B v5",
        "Open-Skydive-Reflex-4B-v3 (1920x1088 crisp)": "Reflex-4B v3 crisp",
        "Open-Skydive-Reflex-4B-v3 (768x448 reflex)": "Reflex-4B v3 reflex",
        "Open-Skydive-Reflex-4B-v3 (bf16)": "Reflex-4B v3",
        "Open-Skydive-Reflex-4B-v3 (Q8_0 GGUF)": "Reflex-4B v3 Q8",
        "Open-Skydive-Reflex-4B-v3 (Q4_K_M GGUF)": "Reflex-4B v3 Q4",
        "Swooplet-Omni-2B (Q8_0, 2-look)": "Swooplet 2-look",
        "Swooplet-Omni-2B (Q8_0, 1-look)": "Swooplet 1-look",
        "Swooplet-Omni-2B (Q8_0 GGUF)": "Swooplet Q8",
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
        "Deixis-0.8B-Games (Q8_0 GGUF)": "Deixis-0.8B-G Q8",
        "Deixis-4B-Games (Q8_0 GGUF)": "Deixis-4B-G Q8",
        "Deixis-4B-Games (Q4_K_M GGUF)": "Deixis-4B-G Q4",
        "Deixis-4B-Games": "Deixis-4B-Games",
        "LFM3-VL-2B-CU (Q8_0 GGUF)": "LFM3-VL 2B",
        "LFM3-VL-2B-CU (Q8_0)": "LFM3-VL 2B",
        "LFM3-VL-2B-CU (Q8_0 + DSpark-Q4_0)": "LFM3-2B-CU + DSpark",
        "Echo Vision 1 (Q4_K_M GGUF, zoom)": "Echo Vision 1 Q4 zoom",
        "Echo Vision 1 (Q8_0 GGUF, zoom)": "Echo Vision 1 Q8 zoom",
        "Echo Vision 1 (Q8_0 GGUF)": "Echo Vision 1 Q8",
        "Echo Vision 1 (Q4_K_M GGUF)": "Echo Vision 1 Q4",
        "SkyDuplex-Qwen3.5-4B (Q4_K_M GGUF)": "SkyDuplex 4B Q4",
        "Dexter-1 0.8B (30 Hz closed-loop)": "Dexter-1 30 Hz",
        "Dexter-CN-M2 0.8B (2-step fovea)": "Dexter-CN-M2 0.8B",
        "DeskForge-Qwen3.5-4B (v1.1 bf16)": "DeskForge 4B v1.1",
        "DeskForge-Gemma4-E4B (bf16)": "DeskForge Gemma4 E4B",
        "Lumi-VL-8B-CUA (merged bf16, 4 MP)": "Lumi-VL-8B 4MP",
        "Lumi-VL-8B-CUA (merged bf16, 2 MP)": "Lumi-VL-8B 2MP",
        "Lumi-VL-8B-CUA (merged bf16)": "Lumi-VL-8B",
        "ComputerUse-Qwen3.5-9B (bf16)": "ComputerUse 9B",
        "Fara1.5-27B (bf16)": "Fara1.5-27B",
        "Holo4-35B-A3B (bf16)": "Holo4-35B-A3B",
        "Holo4-35B-A3B (Q4_K_M GGUF)": "Holo4-35B Q4",
        "Holo4-27B (Q4_K_M GGUF)": "Holo4-27B Q4",
        "Holo4-27B (FP8)": "Holo4-27B FP8",
        "DeskForge-Gemma4-E4B (bf16)": "DeskForge Gemma4 E4B",
        "NorthCUA-Nano 9B (direct)": "NorthCUA 9B",
        "NorthCUA-Nano (9B bf16)": "NorthCUA 9B",
        "NorthCUA-Nano-9B": "NorthCUA 9B",
        "NorthCUA-Mini (35B-A3B bf16)": "NorthCUA-Mini 35B",
        "UI-Venus-Ground-7B": "UI-Venus 7B",
        "Qwen3-VL-4B-Instruct": "Qwen3-VL 4B",
        "Qwen3-VL-8B-Instruct": "Qwen3-VL 8B",
        "Qwen3-VL-30B-A3B-Instruct": "Qwen3-VL 30B",
        "UI-TARS-1.5-7B (bf16)": "UI-TARS 7B",
        "UI-TARS-1.5-7B": "UI-TARS 7B",
        "UI-TARS-1.5 7B": "UI-TARS 7B",
        "Fara-7B (Q8_0 GGUF)": "Fara-7B Q8",
        "Holo4-27B (bf16)": "Holo4-27B",
        "Holo4-27B": "Holo4-27B",
        "Holo2-30B-A3B (bf16)": "Holo2-30B",
        "Holo2-30B-A3B": "Holo2-30B",
        "Holo-3.1-9B": "Holo-3.1 9B",
        "Holo-3.1-9B (Q8_0 GGUF)": "Holo-3.1 9B Q8",
        "Holo-3.1-9B (Q4_K_M GGUF)": "Holo-3.1 9B Q4",
        "Holo-3.1-4B": "Holo-3.1 4B",
        "Holo-3.1-4B (Q8_0 GGUF)": "Holo-3.1 4B Q8",
        "Holo-3.1-4B (Q4_K_M GGUF)": "Holo-3.1 4B Q4",
        "Holo-3.1-0.8B": "Holo-3.1 0.8B",
        "Holo-3.1-0.8B (Q8_0 GGUF)": "Holo-3.1 0.8B Q8",
        "Holo-3.1-0.8B (Q4_K_M GGUF)": "Holo-3.1 0.8B Q4",
        "Holo2-4B (Q8_0 GGUF)": "Holo2-4B Q8",
        "Holo2-4B (Q4_K_M GGUF)": "Holo2-4B Q4",
        "Holo1.5-7B": "Holo1.5 7B",
        "Holo1.5-3B": "Holo1.5 3B",
        "GUI-Owl-1.5-4B (Q8_0 GGUF)": "GUI-Owl-1.5 4B Q8",
        "GUI-Owl-1.5-8B (Q4_K_M GGUF)": "GUI-Owl-1.5 8B Q4",
        "GUI-Owl-1.5-8B (Q8_0 GGUF)": "GUI-Owl-1.5 8B Q8",
        "GUI-Owl-1.5-32B (bf16)": "GUI-Owl-1.5 32B",
        "GUI-Owl-1.5-32B": "GUI-Owl-1.5 32B",
        "MAI-UI-8B (Q8_0 GGUF)": "MAI-UI-8B Q8",
    }
    if name in repl:
        return repl[name]
    s = name
    s = s.replace(" (Q8_0 GGUF)", " Q8").replace(" (Q4_K_M GGUF)", " Q4").replace(" (bf16)", "")
    s = s.replace("Open-Skydive-Reflex-", "Reflex-").replace("OpenSkydive-9B-preview", "OpenSkydive-9B")
    return s


def repo_url(repo: str) -> str:
    if repo.startswith("http"):
        return repo
    return f"https://huggingface.co/{repo}"


def pareto_frontier(points: list[dict]) -> set[str]:
    """Points non-dominated in (lower time, higher rate), excluding external reference baselines."""
    measured = [p for p in points if not p.get("external")]
    ordered = sorted(measured, key=lambda p: (p["time"], -p["rate"]))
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
    x_ticks: list[float],
    y_max: float,
    y_ticks: list[int],
    x_label: str = "Step latency (ms, log scale)",
    x_unit: str = "ms",
    cutoff_x: float | None = 200.0,
    cutoff_label: str = "200 ms · 5 Hz live",
    always_label: set[str] | None = None,
    max_labels: int = 16,
) -> str:
    W, H = 920, 395
    ml, mr, mt, mb = 62, 32, 46, 50
    pw, ph = W - ml - mr, H - mt - mb

    def sx(t: float) -> float:
        clamped = max(x_min, min(x_max, t))
        return ml + pw * (math.log(clamped / x_min) / math.log(x_max / x_min))

    def sy(r: float) -> float:
        clamped = max(0.0, min(y_max, r))
        return mt + ph * (1.0 - clamped / y_max)

    front = pareto_frontier(points)
    front_pts = sorted([p for p in points if p["name"] in front], key=lambda p: p["time"])
    has_own = any("OpenSkydive" in p["name"] for p in points)
    has_ext = any(p.get("external") for p in points)
    has_ci = any("ci_lo" in p and "ci_hi" in p for p in points)
    x_cut = sx(cutoff_x) if cutoff_x is not None else None

    parts: list[str] = []
    parts.append(f'<div class="auto-pareto" id="{chart_id}-chart">')
    parts.append(
        f'  <div class="axis-title"><span>{html.escape(y_label)}</span>'
        '<span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 13 3 3M3 11V3h8"/></svg>Faster &amp; higher</span></div>'
    )
    legend_items = []
    if has_own:
        legend_items.append('<span class="lg-item"><i class="lg-dot own"></i>OpenSkydive</span>')
    legend_items.append('<span class="lg-item"><i class="lg-dot front"></i>Same-GPU Pareto frontier</span>')
    if has_ext:
        legend_items.append('<span class="lg-item"><i class="lg-dot ext"></i>External leaderboard ref</span>')
    legend_items.append(f'<span class="lg-item"><i class="lg-dot other"></i>Other configs ({len(points)} total)</span>')
    if has_ci:
        legend_items.append('<span class="lg-item"><i class="lg-ci"></i>95% Wilson CI whiskers (hover any dot)</span>')
    parts.append(f'  <div class="chart-legend" aria-hidden="true">{"".join(legend_items)}</div>')
    parts.append(
        f'  <svg class="auto-plot" viewBox="0 0 {W} {H}" role="img" aria-labelledby="{chart_id}-title">'
    )
    parts.append(f'    <title id="{chart_id}-title">{html.escape(title)} ({len(points)} model configs)</title>')

    # Live zone (<= cutoff_x)
    if x_cut is not None and x_cut > ml:
        parts.append(f'    <rect x="{ml:.1f}" y="{mt}" width="{x_cut - ml:.1f}" height="{ph}" fill="#eff4ff"/>')

    # Y grid & labels
    for yt in y_ticks:
        yy = sy(yt)
        parts.append(f'    <line x1="{ml}" y1="{yy:.1f}" x2="{W - mr}" y2="{yy:.1f}" stroke="#d6dfe8" stroke-width="1"/>')
        parts.append(f'    <text x="{ml - 10}" y="{yy + 4:.1f}" text-anchor="end" fill="#475569" font-size="13">{yt}%</text>')

    # X grid & labels
    for xt in x_ticks:
        xx = sx(xt)
        parts.append(f'    <line x1="{xx:.1f}" y1="{mt}" x2="{xx:.1f}" y2="{mt + ph}" stroke="#e7ecf1" stroke-width="1"/>')
        if x_unit == "s":
            lbl = f"{xt:g}s"
        else:
            lbl = f"{int(xt):,}" if xt < 10000 else f"{int(xt) // 1000}k"
        parts.append(f'    <text x="{xx:.1f}" y="{mt + ph + 22}" text-anchor="middle" fill="#475569" font-size="13">{lbl}</text>')

    # Axes border
    parts.append(f'    <path d="M{ml} {mt}V{mt + ph}H{W - mr}" fill="none" stroke="#0b1023" stroke-width="1.2"/>')

    # Cutoff line
    if x_cut is not None and ml < x_cut < W - mr:
        parts.append(f'    <line x1="{x_cut:.1f}" y1="{mt}" x2="{x_cut:.1f}" y2="{mt + ph}" stroke="#ff4c0b" stroke-width="1.6" stroke-dasharray="6 5"/>')
        parts.append(f'    <text x="{x_cut + 8:.1f}" y="{mt - 14}" fill="#bd3100" font-size="13" font-weight="650">{html.escape(cutoff_label)}</text>')

    # Pareto frontier dashed line
    if len(front_pts) >= 2:
        d_str = " ".join(
            f'{"M" if i == 0 else "L"}{sx(p["time"]):.1f} {sy(p["rate"]):.1f}'
            for i, p in enumerate(front_pts)
        )
        parts.append(f'    <path d="{d_str}" fill="none" stroke="#0735e8" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.55"/>')

    # Subtle vertical 95% Wilson CI whiskers for OpenSkydive & Pareto frontier points
    for p in points:
        if "ci_lo" not in p or "ci_hi" not in p:
            continue
        is_own = "OpenSkydive" in p["name"]
        is_f = p["name"] in front
        if not (is_own or is_f):
            continue
        px = sx(p["time"])
        y_lo = sy(p["ci_lo"])
        y_hi = sy(p["ci_hi"])
        col = "#ff4c0b" if is_own else "#0735e8"
        parts.append(
            f'    <g pointer-events="none" stroke="{col}" stroke-width="1.5" opacity="0.34">'
            f'<line x1="{px:.1f}" y1="{y_hi:.1f}" x2="{px:.1f}" y2="{y_lo:.1f}"/>'
            f'<line x1="{px - 3.5:.1f}" y1="{y_hi:.1f}" x2="{px + 3.5:.1f}" y2="{y_hi:.1f}"/>'
            f'<line x1="{px - 3.5:.1f}" y1="{y_lo:.1f}" x2="{px + 3.5:.1f}" y2="{y_lo:.1f}"/></g>'
        )

    # Draw all points (other gray first, external next, Pareto blue next, OpenSkydive orange on top)
    ordered = sorted(
        points,
        key=lambda p: (
            3 if "OpenSkydive" in p["name"] else (2 if p["name"] in front else (1 if p.get("external") else 0)),
            p["rate"],
        ),
    )
    for p in ordered:
        px, py = sx(p["time"]), sy(p["rate"])
        is_own = "OpenSkydive" in p["name"]
        is_ext = bool(p.get("external"))
        is_f = p["name"] in front
        is_hi = is_own or is_ext or "Dexter" in p["name"]
        tip = p.get("tip") or f'{p["name"]}: {p["rate"]:.1f}% at {p["time"]:.1f} {x_unit}'
        esc_tip = html.escape(tip, quote=True)
        if is_ext:
            # Hollow teal-bordered ring for external leaderboard references
            parts.append(
                f'    <g class="pt" tabindex="0" data-tip="{esc_tip}"><title>{esc_tip}</title>'
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="6.2" fill="#ffffff" stroke="#0f766e" stroke-width="2.6"/></g>'
            )
        else:
            fill = "#ff4c0b" if is_own else ("#0735e8" if is_f else "#64748b")
            r = 7.0 if is_own else (6.3 if is_f or is_hi else 4.8)
            parts.append(
                f'    <g class="pt" tabindex="0" data-tip="{esc_tip}"><title>{esc_tip}</title>'
                f'<circle cx="{px:.1f}" cy="{py:.1f}" r="{r}" fill="{fill}" stroke="#ffffff" stroke-width="1.8"/></g>'
            )

    # Collision-free label placement: OpenSkydive first, external refs & Pareto frontier next, always_label last
    always_set = always_label or set()
    own_selected: list[tuple[float, float]] = []
    skip_own: set[str] = set()
    for p in sorted([q for q in points if "OpenSkydive" in q["name"]], key=lambda q: (-q["rate"], q["time"])):
        qx, qy = sx(p["time"]), sy(p["rate"])
        if any(math.hypot(qx - ox, qy - oy) < 12.0 for ox, oy in own_selected):
            skip_own.add(p["name"])
        else:
            own_selected.append((qx, qy))
    to_label = [
        p for p in points
        if ("OpenSkydive" in p["name"] and p["name"] not in skip_own)
        or p.get("external")
        or p["name"] in front
        or p["name"] in always_set
    ]
    to_label.sort(
        key=lambda p: (
            0 if "OpenSkydive" in p["name"] else (1 if p.get("external") else (2 if p["name"] in front else 3)),
            -p["rate"],
            p["time"],
        )
    )

    placed: list[tuple[float, float, float, float]] = []
    if x_cut is not None and ml < x_cut < W - mr:
        placed.append((x_cut + 2, mt - 30, x_cut + 150, mt - 6))

    dot_meta: list[tuple[str, float, float, bool]] = [
        (p["name"], sx(p["time"]), sy(p["rate"]), ("OpenSkydive" in p["name"] or p["name"] in front or bool(p.get("external"))))
        for p in points
    ]

    def inside_bounds(box: tuple[float, float, float, float]) -> bool:
        x1, y1, x2, y2 = box
        return x1 >= ml + 4 and x2 <= W - 6 and y1 >= 12 and y2 <= mt + ph - 2

    def hits_placed(box: tuple[float, float, float, float]) -> bool:
        x1, y1, x2, y2 = box
        for ox1, oy1, ox2, oy2 in placed:
            if not (x2 < ox1 or x1 > ox2 or y2 < oy1 or y1 > oy2):
                return True
        return False

    def dot_collisions(box: tuple[float, float, float, float], self_name: str) -> tuple[int, int]:
        x1, y1, x2, y2 = box
        key_hits = 0
        gray_hits = 0
        for dname, dx, dy, is_key in dot_meta:
            pad = 10.5 if (is_key or dname == self_name) else 7.5
            if not (x2 < dx - pad or x1 > dx + pad or y2 < dy - pad or y1 > dy + pad):
                if is_key or dname == self_name:
                    key_hits += 1
                else:
                    gray_hits += 1
        return key_hits, gray_hits

    candidates_offsets = [
        (13, 2, "start"),
        (-13, 2, "end"),
        (12, -12, "start"),
        (-12, -12, "end"),
        (12, 18, "start"),
        (-12, 18, "end"),
        (0, -24, "middle"),
        (0, 26, "middle"),
        (22, -22, "start"),
        (-22, -22, "end"),
        (22, 26, "start"),
        (-22, 26, "end"),
        (30, -8, "start"),
        (-30, -8, "end"),
        (30, 16, "start"),
        (-30, 16, "end"),
        (0, -38, "middle"),
        (0, 40, "middle"),
        (18, -40, "start"),
        (-18, -40, "end"),
        (18, 42, "start"),
        (-18, 42, "end"),
        (46, -26, "start"),
        (-46, -26, "end"),
        (46, 30, "start"),
        (-46, 30, "end"),
        (54, -4, "start"),
        (-54, -4, "end"),
        (32, -52, "start"),
        (-32, -52, "end"),
        (32, 54, "start"),
        (-32, 54, "end"),
        (68, -36, "start"),
        (-68, -36, "end"),
        (68, 40, "start"),
        (-68, 40, "end"),
        (0, -56, "middle"),
        (0, 58, "middle"),
        (82, -18, "start"),
        (-82, -18, "end"),
        (82, 22, "start"),
        (-82, 22, "end"),
        (52, -64, "start"),
        (-52, -64, "end"),
        (52, 66, "start"),
        (-52, 66, "end"),
        (100, -44, "start"),
        (-100, -44, "end"),
        (100, 46, "start"),
        (-100, 46, "end"),
    ]

    labeled_count = 0
    for p in to_label:
        is_own = "OpenSkydive" in p["name"]
        is_ext = bool(p.get("external"))
        is_front = p["name"] in front
        must_place = is_own or is_ext or is_front
        if labeled_count >= max_labels and not must_place:
            continue
        px, py = sx(p["time"]), sy(p["rate"])
        lbl = short_label(p["name"])
        if x_unit == "s":
            sub = f'{p["rate"]:.1f}% · {p["time"]:.2f}s' if p["time"] < 10 else f'{p["rate"]:.1f}% · {p["time"]:.1f}s'
        else:
            sub = f'{p["rate"]:.0f}% · {p["time"]:.0f}ms' if p["time"] < 999.5 else f'{p["rate"]:.0f}% · {p["time"]/1000:.1f}s'
        w_est = max(len(lbl), len(sub)) * 6.9 + 10
        h_est = 28

        def box_for(dx: float, dy: float, anchor: str):
            lx, ly = px + dx, py + dy
            if anchor == "start":
                bx1, bx2 = lx, lx + w_est
            elif anchor == "end":
                bx1, bx2 = lx - w_est, lx
            else:
                bx1, bx2 = lx - w_est / 2, lx + w_est / 2
            by1, by2 = ly - 12, ly + h_est - 12
            return lx, ly, (bx1 - 3, by1 - 2, bx2 + 3, by2 + 2)

        chosen = None
        for dx, dy, anchor in candidates_offsets:
            lx, ly, box = box_for(dx, dy, anchor)
            if not inside_bounds(box) or hits_placed(box):
                continue
            kh, gh = dot_collisions(box, p["name"])
            if kh == 0 and gh == 0:
                chosen = (lx, ly, anchor, box)
                break

        if not chosen and (must_place or len(points) <= 25):
            best_score = None
            for idx, (dx, dy, anchor) in enumerate(candidates_offsets):
                lx, ly, box = box_for(dx, dy, anchor)
                if not inside_bounds(box) or hits_placed(box):
                    continue
                kh, gh = dot_collisions(box, p["name"])
                if kh > 0:
                    continue
                score = (gh, idx)
                if best_score is None or score < best_score:
                    best_score = score
                    chosen = (lx, ly, anchor, box)

        if not chosen and (is_own or is_ext):
            best_score = None
            for idx, (dx, dy, anchor) in enumerate(candidates_offsets):
                lx, ly, box = box_for(dx, dy, anchor)
                if not inside_bounds(box) or hits_placed(box):
                    continue
                kh, gh = dot_collisions(box, p["name"])
                score = (kh, gh, idx)
                if best_score is None or score < best_score:
                    best_score = score
                    chosen = (lx, ly, anchor, box)

        if not chosen:
            continue
        lx, ly, anchor, box = chosen
        placed.append(box)
        labeled_count += 1
        col = "#bd3100" if is_own else ("#0f766e" if is_ext else ("#0735e8" if is_front else "#1e293b"))
        if abs(lx - px) > 13 or abs(ly - py) > 16:
            tx = lx - 4 if anchor == "start" else (lx + 4 if anchor == "end" else lx)
            ty = ly - 2 if ly < py else ly - 10
            parts.append(
                f'    <line pointer-events="none" x1="{px:.1f}" y1="{py:.1f}" x2="{tx:.1f}" y2="{ty:.1f}" stroke="{col}" stroke-width="1.15" opacity="0.6"/>'
            )
        parts.append(
            f'    <g pointer-events="none" font-size="12.2" text-anchor="{anchor}" style="paint-order:stroke fill" stroke="#ffffff" stroke-width="4.5" stroke-linejoin="round">'
            f'<text x="{lx:.1f}" y="{ly:.1f}" fill="{col}" font-weight="720">{html.escape(lbl)}</text>'
            f'<text x="{lx:.1f}" y="{ly + 14:.1f}" fill="#475569" font-size="11" font-weight="550">{html.escape(sub)}</text></g>'
        )

    parts.append('  </svg>')
    parts.append(f'  <div class="time-title"><span>← Faster</span>{html.escape(x_label)}<span>Slower →</span></div>')
    parts.append('</div>')
    return "\n".join(parts)


def detect_precision(name: str, runtime: str = "") -> str:
    combo = f"{name} {runtime}"
    if "SASH" in combo or "fp8" in combo.lower():
        if "DeepSeek" in combo:
            return "SASH 5 Hz VM + DeepSeek"
        if "action_only" in combo:
            return "SASH fp8 KV (action-only)"
        if "reasoning" in combo:
            return "SASH fp8 KV (reasoning)"
        return "SASH fp8 KV"
    if "Q5_K_M" in combo:
        return "Q5_K_M GGUF"
    if "Q4_K_M" in combo:
        return "Q4_K_M GGUF"
    if "Q8_0" in combo:
        return "Q8_0 GGUF"
    if "Q4_" in combo:
        return "Q4 GGUF"
    if "llama.cpp" in combo.lower() or "GGUF" in combo:
        return "GGUF"
    return "bf16 native"


def build_componentbench_table(cbench: dict, *, n_tasks: int = 96) -> str:
    rows = sorted(cbench.values(), key=lambda r: (-r["pass_pct"], r["median_wall_s"]))
    sample = rows[0] if rows else {}
    def col_tot(key: str, fallback: int) -> int:
        val = str(sample.get(key) or "")
        return int(val.split("/")[1]) if "/" in val else fallback
    t_txt = col_tot("text_inputs", 17)
    t_dd = col_tot("dropdowns", 19)
    t_sl = col_tot("sliders", 4)
    t_dr = col_tot("drag_and_drop", 4)
    t_tg = col_tot("toggles", 5)
    t_dt = col_tot("datepickers", 5)
    out = [
        f'        <table class="probe capbench-tbl" role="table" aria-label="ComponentBench v1_{n_tasks} live web widget results across {len(rows)} model configurations">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th scope="col" role="columnheader">Model &amp; runtime</th>',
        f'            <th scope="col" role="columnheader">Pass ({n_tasks}) &amp; 95% CI</th>',
        f'            <th scope="col" role="columnheader">Text ({t_txt})</th>',
        f'            <th scope="col" role="columnheader">Dropdowns ({t_dd})</th>',
        f'            <th scope="col" role="columnheader">Sliders ({t_sl})</th>',
        f'            <th scope="col" role="columnheader">Drag ({t_dr})</th>',
        f'            <th scope="col" role="columnheader">Toggles ({t_tg})</th>',
        f'            <th scope="col" role="columnheader">Date ({t_dt})</th>',
        '            <th scope="col" role="columnheader">Med wall / Step p50</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = r["model"]
        rt = detect_precision(name, r.get("runtime", ""))
        disp = name.replace(" (Q8_0 GGUF)", "").replace(" (Q4_K_M GGUF)", "").replace(" (bf16)", "").replace(" (9B bf16)", " (9B)").replace(" (35B-A3B bf16)", " (35B-A3B)")
        lo, hi = r.get("ci95") or wilson_95(r["passed"], r["total"])
        ov = f'<b>{r["pass_pct"]:.1f}%</b>' if r["pass_pct"] >= 65.0 else f'{r["pass_pct"]:.1f}%'
        wall = f'{r["median_wall_s"]:.2f}&nbsp;s'
        wall_b = f'<b>{wall}</b>' if r["median_wall_s"] <= 2.0 else wall
        p50 = f'{r["step_p50_ms"]:,.0f}&nbsp;ms'
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(rt)} · {r["vram_gb"]:.1f}&nbsp;GB</span></th>'
            f'<td role="cell" data-label="Pass (96)">{ov} <span>{r["passed"]}/{r["total"]} [{lo:.0f}-{hi:.0f}%]</span></td>'
            f'<td role="cell" data-label="Text">{html.escape(r["text_inputs"])}</td>'
            f'<td role="cell" data-label="Dropdowns">{html.escape(r["dropdowns"])}</td>'
            f'<td role="cell" data-label="Sliders">{html.escape(r["sliders"])}</td>'
            f'<td role="cell" data-label="Drag">{html.escape(r["drag_and_drop"])}</td>'
            f'<td role="cell" data-label="Toggles">{html.escape(r["toggles"])}</td>'
            f'<td role="cell" data-label="Date">{html.escape(r["datepickers"])}</td>'
            f'<td role="cell" data-label="Wall / Step">{wall_b} <span>{p50}</span></td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def build_ssp1581_table(ssp_full: dict) -> str:
    rows = sorted(ssp_full.values(), key=lambda r: (-r["overall_pct"], r["p50_ms"]))
    out = [
        f'        <table class="probe capbench-tbl" role="table" aria-label="Full ScreenSpot-Pro (N=1,581) high-confidence same-GPU results across {len(rows)} Pareto-frontier configurations">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th scope="col" role="columnheader">Model &amp; runtime</th>',
        '            <th scope="col" role="columnheader">Overall (1,581) &amp; 95% CI</th>',
        '            <th scope="col" role="columnheader">Text (977)</th>',
        '            <th scope="col" role="columnheader">Tiny icons (604)</th>',
        '            <th scope="col" role="columnheader">Dev / CAD / Creative</th>',
        '            <th scope="col" role="columnheader">Step p50</th>',
        '            <th scope="col" role="columnheader">VRAM</th>',
        '          </tr></thead>',
        '          <tbody role="rowgroup">',
    ]
    for r in rows:
        name = r["model"]
        rt = detect_precision(name, r.get("runtime", ""))
        disp = name.replace(" (Q8_0 GGUF)", "").replace(" (Q4_K_M GGUF)", "").replace(" (bf16)", "").replace(" (Q8_0, ", " (")
        lo, hi = r["ci95"]
        ov = f'<b>{r["overall_pct"]:.2f}%</b>' if r["overall_pct"] >= 54.0 else f'{r["overall_pct"]:.2f}%'
        ico = f'<b>{r["icon_pct"]:.1f}%</b>' if r["icon_pct"] >= 35.0 else f'{r["icon_pct"]:.1f}%'
        bg = r.get("by_group") or {}
        dev = bg.get("Dev", {}).get("pct", 0.0)
        cad = bg.get("CAD", {}).get("pct", 0.0)
        cre = bg.get("Creative", {}).get("pct", 0.0)
        p50 = f'{r["p50_ms"]:,.1f}&nbsp;ms'
        p50_b = f'<b>{p50}</b>' if r["p50_ms"] <= 200.0 else p50
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(rt)}</span></th>'
            f'<td role="cell" data-label="Overall">{ov} <span>{r["hits"]}/1581 [{lo:.1f}-{hi:.1f}%]</span></td>'
            f'<td role="cell" data-label="Text">{r["text_pct"]:.1f}%</td>'
            f'<td role="cell" data-label="Tiny icons">{ico}</td>'
            f'<td role="cell" data-label="Dev / CAD / Creative">{dev:.0f} / {cad:.0f} / {cre:.0f}%</td>'
            f'<td role="cell" data-label="Step p50">{p50_b}</td>'
            f'<td role="cell" data-label="VRAM">{r["vram_gb"]:.2f}&nbsp;GB</td>'
            f'</tr>'
        )
    out.append('          </tbody></table>')
    return "\n".join(out)


def build_ssp_table(ssp: dict) -> str:
    rows = sorted(ssp.values(), key=lambda r: (-r["overall_pct"], r["p50_ms"]))
    out = [
        f'        <table class="measured" role="table" aria-label="ScreenSpot-Pro-100 same-GPU results across {len(rows)} open model configurations">',
        '          <thead role="rowgroup"><tr role="row">',
        '            <th scope="col" role="columnheader">Model &amp; input mode</th>',
        '            <th scope="col" role="columnheader">Overall (100) &amp; 95% CI</th>',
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
        lo, hi = wilson_95(r["overall_pct"], 100)
        p50 = f'{r["p50_ms"]:,.1f}&nbsp;ms'
        ov_b = f'<b>{r["overall_pct"]:.1f}%</b>' if r["overall_pct"] >= 38.0 else f'{r["overall_pct"]:.1f}%'
        ico_b = f'<b>{r["icon_pct"]:.1f}%</b>' if r["icon_pct"] >= 23.0 else f'{r["icon_pct"]:.1f}%'
        p50_b = f'<b>{p50}</b>' if r["p50_ms"] <= 200.0 else p50
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(mode)}</span></th>'
            f'<td role="cell" data-label="Overall">{ov_b} <span>{r["hits"]} [{lo:.0f}-{hi:.0f}%]</span></td>'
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


def deixis_composite(r: dict) -> float:
    return round(r["drag_acc_pct"] * 0.4 + r["click_acc_pct"] * 0.4 + r["absent_refusal_pct"] * 0.2, 1)


def build_deixis_table(db: dict) -> str:
    rows = sorted(
        db.values(),
        key=lambda r: (-deixis_composite(r), r["click_p50_ms"]),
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
        '            <th scope="col" role="columnheader">Overall (17) &amp; 95% CI</th>',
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
        lo, hi = wilson_95(r["overall_passed"], r["overall_total"])
        ov = f'<b>{r["overall_pct"]:.1f}%</b>' if r["overall_pct"] >= 90.0 else f'{r["overall_pct"]:.1f}%'
        p50 = f'{r["step_p50_ms"]:,.1f}&nbsp;ms'
        p50_b = f'<b>{p50}</b>' if r["step_p50_ms"] <= 200.0 else p50
        out.append(
            f'            <tr role="row">'
            f'<th role="rowheader" scope="row"><a href="{html.escape(repo_url(r["repo"]))}">{html.escape(disp)}</a> <span>{html.escape(rt)} · {r["vram_gb"]:.1f}&nbsp;GB</span></th>'
            f'<td role="cell" data-label="Overall">{ov} <span>{r["overall_passed"]}/{r["overall_total"]} [{lo:.0f}-{hi:.0f}%]</span></td>'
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
TEASER_RATE = 2.00


def build_costs_teaser(ms: list[dict]) -> str:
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


def build_playerbench_svg(pb_obj: dict) -> str:
    refs = pb_obj.get("external_references") or []
    res = pb_obj.get("results") or {}
    local_rows = sorted(res.values(), key=lambda x: (-float(x.get("pass_pct", 0.0)), float(x.get("median_win_s") or 99999)))
    if not local_rows:
        return ""

    W = 920.0
    left = 258.0
    right = 842.0
    bar_h = 26.0
    row_gap = 12.0
    top = 42.0
    divider_h = 28.0
    n_refs = len(refs)
    n_loc = len(local_rows)
    H = top + n_refs * (bar_h + row_gap) + divider_h + n_loc * (bar_h + row_gap) + 44.0
    x_max = 70.0

    def x_px(val: float) -> float:
        return left + (max(0.0, min(x_max, val)) / x_max) * (right - left)

    lines = [
        '<div class="auto-pareto" id="playerbench-chart">',
        '  <div class="axis-title"><span>PlayerBench unpaused real-time completion (50 games / 287 tasks, pause_count = 0) →</span><span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>Higher is better</span></div>',
        f'  <div class="chart-legend" aria-hidden="true"><span class="lg-item"><i class="lg-dot own"></i>OpenAI Skydive (ref)</span><span class="lg-item"><i class="lg-dot ext"></i>Human / paused refs</span><span class="lg-item"><i class="lg-dot front"></i>Same-GPU unpaused open models ({n_loc} complete)</span><span class="lg-item"><i class="lg-ci"></i>95% Wilson CI (N=287)</span></div>',
        f'  <svg class="auto-plot" viewBox="0 0 {int(W)} {int(H)}" role="img" aria-labelledby="playerbench-title">',
        f'    <title id="playerbench-title">PlayerBench unpaused real-time completion across {n_loc} same-GPU open models vs. Skydive and human baselines</title>',
    ]
    # Vertical gridlines
    y_bot = H - 30.0
    for tick in (0, 10, 20, 30, 40, 50, 60, 70):
        tx = x_px(tick)
        lines.append(f'    <line x1="{tx:.1f}" y1="{top - 10:.1f}" x2="{tx:.1f}" y2="{y_bot:.1f}" stroke="{"#0b1023" if tick == 0 else "#e7ecf1"}" stroke-width="{"1.2" if tick == 0 else "1"}"/>')
        lines.append(f'    <text x="{tx:.1f}" y="{y_bot + 19:.1f}" text-anchor="middle" fill="#475569" font-size="12.5">{tick}%</text>')

    y = top
    for r in refs:
        lbl = r["model"]
        val = float(r["pass_pct"])
        if "Skydive" in lbl:
            fill = "#ff4c0b"
            txt_fill = "#bd3100"
            short = "OpenAI Skydive (unpaused)"
        elif "Human" in lbl:
            fill = "#0f766e"
            txt_fill = "#0f766e"
            short = "Human (16 players, unpaused)"
        else:
            fill = "#94a3b8"
            txt_fill = "#475569"
            short = "Top paused turn-based (ext)"
        bw = max(2.0, x_px(val) - left)
        tip = f"{lbl}: {val:.1f}% · {r.get('note', '')}"
        lines.append(f'    <g class="pt" tabindex="0" data-tip="{html.escape(tip, quote=True)}"><title>{html.escape(tip)}</title>')
        lines.append(f'      <text x="{left - 12:.1f}" y="{y + bar_h * 0.67:.1f}" text-anchor="end" fill="{txt_fill}" font-size="12.8" font-weight="680">{html.escape(short)}</text>')
        lines.append(f'      <rect x="{left:.1f}" y="{y:.1f}" width="{bw:.1f}" height="{bar_h:.1f}" rx="4" fill="{fill}" opacity="0.9"/>')
        lines.append(f'      <text x="{left + bw + 8:.1f}" y="{y + bar_h * 0.67:.1f}" fill="{txt_fill}" font-size="12.5" font-weight="700">{val:.1f}%</text>')
        lines.append('    </g>')
        y += bar_h + row_gap

    # Divider
    div_y = y + 8.0
    lines.append(f'    <line x1="{left:.1f}" y1="{div_y:.1f}" x2="{right:.1f}" y2="{div_y:.1f}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="5 4"/>')
    lines.append(f'    <text x="{left + 4:.1f}" y="{div_y - 4:.1f}" fill="#475569" font-size="11.2" font-weight="600">Same-GPU RTX PRO 6000 open local runs (unpaused real-time, 287 tasks)</text>')
    y += divider_h

    for m in local_rows:
        name = m["model"]
        short = short_label(name)
        val = float(m["pass_pct"])
        ci = m.get("ci95") or list(wilson_95(m["passed"], m["total"]))
        mw = m.get("median_win_s")
        mw_txt = f" · {mw:.1f}s med win" if mw is not None else ""
        tip = f"{name}: {val:.2f}% ({m['passed']}/{m['total']}, 95% CI [{ci[0]:.1f}-{ci[1]:.1f}%]){mw_txt} · {m.get('runtime', '')}"
        bw = max(2.0, x_px(val) - left)
        x_lo = x_px(ci[0])
        x_hi = x_px(ci[1])
        cy = y + bar_h * 0.5
        lines.append(f'    <g class="pt" tabindex="0" data-tip="{html.escape(tip, quote=True)}"><title>{html.escape(tip)}</title>')
        lines.append(f'      <text x="{left - 12:.1f}" y="{y + bar_h * 0.67:.1f}" text-anchor="end" fill="#1e293b" font-size="12.8" font-weight="650">{html.escape(short)}</text>')
        lines.append(f'      <rect x="{left:.1f}" y="{y:.1f}" width="{bw:.1f}" height="{bar_h:.1f}" rx="4" fill="#0735e8"/>')
        lines.append(f'      <line x1="{x_lo:.1f}" y1="{cy:.1f}" x2="{x_hi:.1f}" y2="{cy:.1f}" stroke="#0b1023" stroke-width="1.5" opacity="0.65"/>')
        lines.append(f'      <line x1="{x_lo:.1f}" y1="{cy - 4:.1f}" x2="{x_lo:.1f}" y2="{cy + 4:.1f}" stroke="#0b1023" stroke-width="1.5" opacity="0.65"/>')
        lines.append(f'      <line x1="{x_hi:.1f}" y1="{cy - 4:.1f}" x2="{x_hi:.1f}" y2="{cy + 4:.1f}" stroke="#0b1023" stroke-width="1.5" opacity="0.65"/>')
        lines.append(f'      <text x="{max(left + bw, x_hi) + 9:.1f}" y="{y + bar_h * 0.67:.1f}" fill="#0735e8" font-size="12.5" font-weight="700">{val:.1f}% ({m["passed"]}/{m["total"]})</text>')
        lines.append('    </g>')
        y += bar_h + row_gap

    lines += [
        '  </svg>',
        '  <div class="time-title"><span>0%</span>Tasks completed across 50 live unpaused web games (287 tasks, pause_count = 0)<span>70%</span></div>',
        '</div>',
    ]
    return "\n".join(lines)


def main() -> int:
    data = json.loads(BENCH_JSON.read_text(encoding="utf-8"))
    ssp = data["screenspot_pro_100"]["results"]
    lb = data["skydive_livebench_v01"]["results"]
    db = data["deixisbench_en150"]["results"]
    cb = data.get("skydive_capbench_v01", {}).get("results", {})
    cbench_obj = data.get("componentbench_v1_96", {})
    cbench = cbench_obj.get("results", {})
    cbench300 = data.get("componentbench_v1_300", {}).get("results", {})
    ssp_full = data.get("screenspot_pro_full1581", {}).get("results", {})
    osw_obj = data.get("osworld_holdout60", {})
    osw = osw_obj.get("results", {})

    osw_pts = []
    for v in osw.values():
        lo, hi = v.get("ci95") or wilson_95(v["passed"], v["n_tasks"])
        wall_bit = f' · {v["median_win_wall_s"]:.1f}s med win ({v["median_wall_s"]:.1f}s all)' if v.get("median_win_wall_s") else ""
        osw_pts.append({
            "name": v["model"],
            "time": float(v["step_p50_ms"]),
            "rate": float(v["pass_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["pass_pct"]:.1f}% ({v["passed"]}/{v["n_tasks"]}, 95% CI [{lo:.1f}-{hi:.1f}%]) · {v["step_p50_ms"]:.0f} ms/step{wall_bit} · {v["vram_gb"]:.1f} GB',
        })
    for ref in osw_obj.get("external_references", []):
        osw_pts.append({
            "name": ref["model"],
            "time": float(ref["step_p50_ms"]),
            "rate": float(ref["pass_pct"]),
            "external": True,
            "tip": f'{ref["model"]}: {ref["pass_pct"]:.1f}% at ~{ref["step_p50_ms"]:.0f} ms/step ({ref["note"]})',
        })

    # ComponentBench v1_96 points (15 measured + 3 external references)
    cbench_pts = []
    for v in cbench.values():
        lo, hi = v.get("ci95") or wilson_95(v["passed"], v["total"])
        cbench_pts.append({
            "name": v["model"],
            "time": float(v["median_wall_s"]),
            "rate": float(v["pass_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["pass_pct"]:.1f}% ({v["passed"]}/{v["total"]}, 95% CI [{lo:.1f}-{hi:.1f}%]) · {v["median_wall_s"]:.2f}s med wall · {v["step_p50_ms"]:.0f}ms/step · {v["vram_gb"]:.1f} GB',
        })
    for ref in cbench_obj.get("external_references", []):
        cbench_pts.append({
            "name": ref["name"],
            "time": float(ref["wall_s"]),
            "rate": float(ref["pass_pct"]),
            "external": True,
            "tip": f'{ref["name"]}: {ref["pass_pct"]:.1f}% at {ref["wall_s"]:.1f}s ({ref["note"]})',
        })

    ssp_pts = []
    for v in ssp.values():
        lo, hi = wilson_95(float(v["overall_pct"]), 100)
        ssp_pts.append({
            "name": v["model"],
            "time": float(v["p50_ms"]),
            "rate": float(v["overall_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["overall_pct"]:.1f}% ({v["hits"]}, 95% CI [{lo:.1f}-{hi:.1f}%], icons {v["icon_pct"]:.1f}%) · {v["p50_ms"]:.1f} ms · {v["vram_gb"]:.1f} GB',
        })

    lb_pts = []
    for v in lb.values():
        k_est = round(float(v["moving_overall_pct"]) * 36.0 / 100.0)
        lo, hi = wilson_95(k_est, 36)
        lb_pts.append({
            "name": v["model"],
            "time": float(v["step_p50_ms"]),
            "rate": float(v["moving_overall_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["moving_overall_pct"]:.1f}% moving (95% CI [{lo:.1f}-{hi:.1f}%], {v["moving_80_pct"]:.0f}/{v["moving_180_pct"]:.0f}/{v["moving_320_pct"]:.0f}%) · {v["step_p50_ms"]:.1f} ms',
        })

    db_pts = [
        {
            "name": v["model"],
            "time": float(v["click_p50_ms"]),
            "rate": float(deixis_composite(v)),
            "tip": f'{v["model"]}: composite {deixis_composite(v):.1f}% (click {v["click_acc_pct"]:.0f}%, drag {v["drag_acc_pct"]:.0f}%, refused {v["absent_refusal_pct"]:.0f}%, N=50/split) · {v["click_p50_ms"]:.1f} ms',
        }
        for v in db.values()
    ]

    cb_pts = []
    for v in cb.values():
        lo, hi = wilson_95(v["overall_passed"], v["overall_total"])
        cb_pts.append({
            "name": v["model"],
            "time": float(v["step_p50_ms"]),
            "rate": float(v["overall_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["overall_pct"]:.1f}% ({v["overall_passed"]}/{v["overall_total"]}, 95% CI [{lo:.1f}-{hi:.1f}%]) · {v["step_p50_ms"]:.1f} ms/step · {v["multi_step_wall_mean_s"]:.2f}s wall · {v["vram_gb"]:.1f} GB',
        })

    cbench300_pts = []
    for v in cbench300.values():
        lo, hi = v.get("ci95") or wilson_95(v["passed"], v["total"])
        cbench300_pts.append({
            "name": v["model"],
            "time": float(v["median_wall_s"]),
            "rate": float(v["pass_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["pass_pct"]:.1f}% ({v["passed"]}/300, 95% CI [{lo:.1f}-{hi:.1f}%]) · {v["median_wall_s"]:.2f}s med wall · {v["step_p50_ms"]:.0f}ms/step · {v["vram_gb"]:.1f} GB',
        })

    cbench300_svg = build_svg_scatter(
        chart_id="componentbench300",
        title="High-confidence ComponentBench v1_300 (300 live widgets) success vs. wall-clock time",
        y_label="Widgets solved (300 live tasks) ↑",
        points=cbench300_pts,
        x_min=0.9,
        x_max=14.0,
        x_ticks=[1, 1.5, 2, 3, 4, 6, 10, 14],
        y_max=100.0,
        y_ticks=[0, 20, 40, 60, 80, 100],
        x_label="Median wall-clock time per widget across all 300 tasks (seconds, log scale)",
        x_unit="s",
        cutoff_x=2.0,
        cutoff_label="2.0 s · Snappy UI",
        always_label=set(cbench300.keys()),
        max_labels=15,
    ) if cbench300_pts else ""

    cbench_svg = build_svg_scatter(
        chart_id="componentbench",
        title="ComponentBench v1_96 live web widget success vs. wall-clock time",
        y_label="Widgets solved (96 live tasks) ↑",
        points=cbench_pts,
        x_min=1.0,
        x_max=60.0,
        x_ticks=[1, 2, 4, 8, 15, 30, 50],
        y_max=100.0,
        y_ticks=[0, 20, 40, 60, 80, 100],
        x_label="Wall-clock time per widget (seconds, log scale; median for v1_96, mean for external refs)",
        x_unit="s",
        cutoff_x=4.8,
        cutoff_label="4.8 s · Human ref",
        always_label={
            "Holo4-27B (bf16)",
            "OpenSkydive-9B-preview (v0.2 + DeepSeek)",
            "NorthCUA-Mini (35B-A3B bf16)",
            "NorthCUA-Nano (9B bf16)",
            "Holo-3.1-9B (Q4_K_M GGUF)",
            "Holo-3.1-4B (Q8_0 GGUF)",
            "Holo-3.1-4B (Q4_K_M GGUF)",
            "Deixis-4B-Games (Q8_0 GGUF)",
            "GUI-Owl-1.5-32B (bf16)",
            "GUI-Owl-1.5-4B (Q8_0 GGUF)",
            "GUI-Owl-1.5-8B (Q4_K_M GGUF)",
            "Open-Skydive-Reflex-4B-v5.0 (Q5_K_M GGUF)",
            "Open-Skydive-Reflex-4B-v5.0 (bf16)",
            "Fara-7B (Q8_0 GGUF)",
            "Holo-3.1-0.8B (Q8_0 GGUF)",
            "Swooplet-Omni-2B (Q8_0 GGUF)",
            "UI-TARS-1.5-7B (bf16)",
        },
        max_labels=16,
    ) if cbench_pts else ""

    cb_svg = build_svg_scatter(
        chart_id="capbench",
        title="SkydiveCapBench v0.1 interactive capability pass rate vs. step latency",
        y_label="Interactive tasks passed (17 browser tasks) ↑",
        points=cb_pts,
        x_min=60.0,
        x_max=2200.0,
        x_ticks=[80, 120, 200, 350, 500, 1000, 1500],
        y_max=100.0,
        y_ticks=[0, 20, 40, 60, 80, 100],
        always_label={
            "OpenSkydive-9B-preview (v0.2, SASH stream)",
            "Deixis-4B-Games (Q8_0 GGUF)",
            "Holo-3.1-4B (Q4_K_M GGUF)",
            "Holo-3.1-9B (Q4_K_M GGUF)",
            "NorthCUA-Nano (9B bf16)",
            "NorthCUA-Mini (35B-A3B bf16)",
            "Holo4-27B (bf16)",
            "Holo2-30B-A3B (bf16)",
            "Open-Skydive-Reflex-4B-v5.0 (bf16)",
            "Fara-7B (Q8_0 GGUF)",
            "UI-TARS-1.5-7B (bf16)",
            "Swooplet-Omni-2B (Q8_0 GGUF)",
            "Holo-3.1-0.8B (Q8_0 GGUF)",
            "MAI-UI-8B (Q8_0 GGUF)",
            "LFM3-VL-2B-CU (Q8_0 GGUF)",
        },
        max_labels=16,
    ) if cb_pts else ""

    ssp_full_pts = []
    for v in ssp_full.values():
        lo, hi = v["ci95"]
        ssp_full_pts.append({
            "name": v["model"],
            "time": float(v["p50_ms"]),
            "rate": float(v["overall_pct"]),
            "ci_lo": lo,
            "ci_hi": hi,
            "tip": f'{v["model"]}: {v["overall_pct"]:.2f}% ({v["hits"]}/1581, 95% CI [{lo:.1f}-{hi:.1f}%], text {v["text_pct"]:.1f}%, icons {v["icon_pct"]:.1f}%) · {v["p50_ms"]:.1f} ms · {v["vram_gb"]:.1f} GB',
        })

    ssp_full_svg = build_svg_scatter(
        chart_id="ssp1581",
        title="Full ScreenSpot-Pro (N=1,581) accuracy vs. step latency",
        y_label="Full ScreenSpot-Pro accuracy (1,581 controls) ↑",
        points=ssp_full_pts,
        x_min=65.0,
        x_max=3200.0,
        x_ticks=[80, 120, 200, 350, 500, 1000, 2000, 3000],
        y_max=80.0,
        y_ticks=[0, 20, 40, 60, 80],
        always_label=set(ssp_full.keys()),
        max_labels=15,
    ) if ssp_full_pts else ""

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
        always_label={
            "Holo-3.1-9B",
            "Holo-3.1-9B (Q4_K_M GGUF)",
            "Open-Skydive-Reflex-4B-v5.0 (2-stage 768px zoom)",
            "Holo-3.1-4B (Q4_K_M GGUF)",
            "Holo2-4B",
            "Holo-3.1-0.8B (Q8_0 GGUF)",
            "Swooplet-Omni-2B (Q8_0, 2-look)",
            "Valen-Decision-1.5-0.8B",
            "Deixis-0.8B (Q8_0 GGUF)",
            "OpenSkydive-9B-preview (v0.2, reasoning)",
            "MAI-UI-8B",
            "Holo4-27B",
            "NorthCUA-Mini (35B-A3B bf16)",
            "UI-TARS-1.5-7B",
            "Fara-7B",
        },
        max_labels=18,
    )

    db_svg = build_svg_scatter(
        chart_id="deixis",
        title="DeixisBench EN150 composite click, drag & refusal score vs. step latency",
        y_label="Composite score (40% click + 40% drag + 20% refusal) ↑",
        points=db_pts,
        x_min=60.0,
        x_max=3000.0,
        x_ticks=[80, 120, 200, 350, 500, 1000, 2000, 3000],
        y_max=70.0,
        y_ticks=[0, 10, 20, 30, 40, 50, 60, 70],
        always_label={
            "Deixis-4B-Games",
            "Deixis-4B-Games (Q8_0 GGUF)",
            "Deixis-4B",
            "Deixis-4B (Q8_0 GGUF)",
            "Deixis-0.8B (Q8_0 GGUF)",
            "Open-Skydive-Reflex-4B-v5.0 (bf16)",
            "Holo-3.1-9B (Q4_K_M GGUF)",
            "Holo4-27B",
            "Swooplet-Omni-2B (Q8_0 GGUF)",
            "OpenSkydive-9B-preview (v0.2, reasoning)",
            "NorthCUA-Mini (35B-A3B bf16)",
        },
        max_labels=14,
    )

    lb_svg = build_svg_scatter(
        chart_id="livebench",
        title="Reaction-speed probe: moving-target hit rate vs. step latency",
        y_label="Moving-target hit rate (36 trials) ↑",
        points=lb_pts,
        x_min=30.0,
        x_max=4200.0,
        x_ticks=[30, 50, 100, 200, 500, 1000, 2000, 4000],
        y_max=100.0,
        y_ticks=[0, 20, 40, 60, 80, 100],
        always_label={
            "Dexter-1 0.8B (30 Hz closed-loop)",
            "Swooplet-Omni-2B (Q8_0)",
            "Deixis-0.8B-Games (Q8_0 GGUF)",
            "Valen-Decision-1.5 0.8B",
            "LFM3-VL-2B-CU (Q8_0)",
            "Deixis-0.8B (Q8_0)",
            "Open-Skydive-Reflex-4B-v3 (768x448 reflex)",
            "Open-Skydive-Reflex-4B-v5.0 (768x448 reflex)",
            "OpenSkydive-9B-preview (v0.2, action_only)",
            "Holo-3.1 9B",
            "Holo4-27B",
            "Fara-7B",
            "UI-Venus-Ground-7B",
        },
        max_labels=14,
    )

    osw_svg = build_svg_scatter(
        chart_id="osworld",
        title="OSWorld Holdout-60 success vs. step latency",
        y_label="OSWorld desktop tasks solved (60 sealed tasks) ↑",
        points=osw_pts,
        x_min=95.0,
        x_max=3600.0,
        x_ticks=[100, 200, 500, 1000, 2000, 3000],
        y_max=85.0,
        y_ticks=[0, 20, 40, 60, 80],
        always_label=set(osw.keys()) | {r["model"] for r in osw_obj.get("external_references", [])},
        max_labels=14,
    ) if osw_pts else ""

    pb_obj = data.get("playerbench_realtime") or {}
    pb_svg = build_playerbench_svg(pb_obj)

    page = BENCH_HTML.read_text(encoding="utf-8")
    if pb_svg and "<!-- AUTO:PLAYERBENCH_CHART:START -->" in page:
        page = replace_block(page, "PLAYERBENCH_CHART", pb_svg)
        n_pb = len(pb_obj.get("results") or {})
        page = re.sub(r"Unpaused real-time control \(PlayerBench, 287 tasks, \d+ local models\)", f"Unpaused real-time control (PlayerBench, 287 tasks, {n_pb} local models)", page)
    if osw_pts and "<!-- AUTO:OSWORLD_CHART:START -->" in page:
        page = replace_block(page, "OSWORLD_CHART", osw_svg)
        n_uni = sum(1 for v in osw.values() if v.get("same_gpu_unified_harness"))
        page = re.sub(r"\d+ unified same-GPU open agents", f"{n_uni} unified same-GPU open agents", page)
    if cbench_pts and "<!-- AUTO:COMPONENTBENCH_CHART:START -->" in page:
        page = replace_block(page, "COMPONENTBENCH_CHART", cbench_svg)
        if "<!-- AUTO:COMPONENTBENCH_TABLE:START -->" in page:
            page = replace_block(page, "COMPONENTBENCH_TABLE", build_componentbench_table(cbench, n_tasks=96))
        page = re.sub(r"ComponentBench v1_96, \d+ model configs", f"ComponentBench v1_96, {len(cbench)} model configs", page)
    if cbench300 and "<!-- AUTO:COMPONENTBENCH300_CHART:START -->" in page:
        page = replace_block(page, "COMPONENTBENCH300_CHART", cbench300_svg)
        if "<!-- AUTO:COMPONENTBENCH300_TABLE:START -->" in page:
            page = replace_block(page, "COMPONENTBENCH300_TABLE", build_componentbench_table(cbench300, n_tasks=300))
        page = re.sub(r"ComponentBench v1_300 \(300 live widgets, \d+ Pareto configs", f"ComponentBench v1_300 (300 live widgets, {len(cbench300)} Pareto configs", page)
        page = re.sub(r"All \d+ same-GPU open CUA configs across 300", f"All {len(cbench300)} same-GPU open CUA configs across 300", page)
    if cb_pts and "<!-- AUTO:CAPBENCH_CHART:START -->" in page:
        page = replace_block(page, "CAPBENCH_CHART", cb_svg)
        if "<!-- AUTO:CAPBENCH_TABLE:START -->" in page:
            page = replace_block(page, "CAPBENCH_TABLE", build_capbench_table(cb))
        page = re.sub(r"SkydiveCapBench v0\.1, \d+ model configs", f"SkydiveCapBench v0.1, {len(cb)} model configs", page)
        page = re.sub(r"All \d+ verified model configurations", f"All {len(cb)} verified model configurations", page)
    if ssp_full_pts and "<!-- AUTO:SSP1581_CHART:START -->" in page:
        page = replace_block(page, "SSP1581_CHART", ssp_full_svg)
        if "<!-- AUTO:SSP1581_TABLE:START -->" in page:
            page = replace_block(page, "SSP1581_TABLE", build_ssp1581_table(ssp_full))
        page = re.sub(r"[Ff]ull ScreenSpot-Pro \(1,581 controls, \d+ Pareto configs", f"full ScreenSpot-Pro (1,581 controls, {len(ssp_full)} Pareto configs", page)
        page = re.sub(r"All \d+ promoted Pareto configs across all 1,581", f"All {len(ssp_full)} promoted Pareto configs across all 1,581", page)
    if "<!-- AUTO:SSP_CHART:START -->" in page:
        page = replace_block(page, "SSP_CHART", ssp_svg)
    if "<!-- AUTO:SSP_TABLE:START -->" in page:
        page = replace_block(page, "SSP_TABLE", build_ssp_table(ssp))
    if "<!-- AUTO:DEIXIS_CHART:START -->" in page:
        page = replace_block(page, "DEIXIS_CHART", db_svg)
        page = re.sub(r"All \d+ model configs on DeixisBench EN150", f"All {len(db)} model configs on DeixisBench EN150", page)
    if "<!-- AUTO:DEIXIS_TABLE:START -->" in page:
        page = replace_block(page, "DEIXIS_TABLE", build_deixis_table(db))
    if "<!-- AUTO:LB_CHART:START -->" in page:
        page = replace_block(page, "LB_CHART", lb_svg)
    if "<!-- AUTO:LB_TABLE:START -->" in page:
        page = replace_block(page, "LB_TABLE", build_livebench_table(lb))
    page = re.sub(r"ScreenSpot-Pro-100, \d+ (?:models|model configs)", f"ScreenSpot-Pro-100, {len(ssp)} model configs", page)
    page = re.sub(r"\(DeixisBench EN150, \d+ (?:models|model configs)\)", f"(DeixisBench EN150, {len(db)} model configs)", page)
    page = re.sub(r"we evaluated \d+ (?:models|model configs) \(both PyTorch bf16", f"we evaluated {len(db)} model configs (both PyTorch bf16", page)
    page = re.sub(r"Reaction-speed diagnostic \(\d+ (?:models|model configs)", f"Reaction-speed diagnostic ({len(lb)} model configs", page)
    page = re.sub(r"All \d+ (?:models|model configs) tested on identical RTX PRO 6000 hardware", f"All {len(ssp)} model configs tested on identical RTX PRO 6000 hardware", page)
    page = re.sub(r"All \d+ (?:models|model configs) on 84 deterministic physical-clock trials", f"All {len(lb)} model configs on 84 deterministic physical-clock trials", page)
    BENCH_HTML.write_text(page, encoding="utf-8")

    ms = data["measured_same_hardware"]
    costs = COSTS_HTML.read_text(encoding="utf-8")
    costs = replace_block(costs, "COSTS_TABLE", build_costs_table(ms))
    costs = replace_block(costs, "COSTS_DATA", build_costs_data(ms))
    costs = re.sub(r"\(\d+ model configs, one GPU\)", f"({len(ms)} model configs, one GPU)", costs)
    COSTS_HTML.write_text(costs, encoding="utf-8")
    guide = GUIDE_HTML.read_text(encoding="utf-8")
    GUIDE_HTML.write_text(replace_block(guide, "COSTS_TEASER", build_costs_teaser(ms)), encoding="utf-8")
    print(f"Rendered synced SVG charts & tables: ComponentBench ({len(cbench)}), CapBench ({len(cb)}), ScreenSpot-Pro-100 ({len(ssp)}), DeixisBench ({len(db)}), LiveBench ({len(lb)}), Costs ({len(ms)}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
