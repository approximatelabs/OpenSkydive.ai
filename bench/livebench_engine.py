"""
SkydiveLiveBench v0.1: Real-Time Physical-Clock Computer-Use Benchmark
Deterministic 1280x720 scenes where target state advances by REAL wall-clock
model inference time (t_click = t_frame + dt_inference).

Three time-gated tests:
1. Moving Targets (12 trials x 3 speeds: 80, 180, 320 px/s, radius 24 px)
2. Expiring Toast Buttons (12 trials x 3 TTLs: 200, 500, 1000 ms)
3. Mid-Approach Layout Shift (12 trials: button shifts 140 px at t = 150 ms)
"""
import math, random
from PIL import Image, ImageDraw

W, H = 1280, 720

def render_moving_scene(tx, ty, radius=24, distractors=(), cursor=None, bg=(248, 250, 252)):
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    # Subtle window chrome / grid so it looks like a real app canvas
    d.rectangle([0, 0, W, 40], fill=(238, 242, 248))
    d.line([0, 40, W, 40], fill=(210, 218, 230), width=1)
    for gx in range(80, W, 80):
        d.line([gx, 41, gx, H], fill=(238, 242, 247), width=1)
    for gy in range(120, H, 80):
        d.line([0, gy, W, gy], fill=(238, 242, 247), width=1)
    # Distractor gray circles
    for dx, dy in distractors:
        d.ellipse([dx - radius, dy - radius, dx + radius, dy + radius], fill=(148, 163, 184), outline=(100, 116, 139), width=2)
    # Primary vermilion target circle with crisp bullseye ring
    d.ellipse([tx - radius, ty - radius, tx + radius, ty + radius], fill=(234, 76, 30), outline=(154, 40, 12), width=2)
    d.ellipse([tx - 6, ty - 6, tx + 6, ty + 6], fill=(255, 255, 255))
    if cursor is not None:
        cx, cy = cursor
        poly = [(cx, cy), (cx, cy + 18), (cx + 5, cy + 14), (cx + 9, cy + 21), (cx + 12, cy + 19), (cx + 8, cy + 12), (cx + 14, cy + 12)]
        d.polygon(poly, fill=(255, 255, 255), outline=(15, 23, 42))
    return im

def render_toast_scene(bx, by, bw, bh, visible=True, shifted=False, cursor=None):
    im = Image.new("RGB", (W, H), (249, 250, 251))
    d = ImageDraw.Draw(im)
    # Minimal desktop app header + sidebar
    d.rectangle([0, 0, W, 48], fill=(241, 245, 249))
    d.rectangle([0, 48, 210, H], fill=(244, 246, 250))
    d.line([210, 48, 210, H], fill=(220, 226, 235), width=1)
    # Static decoy button at original position if shifted
    if shifted:
        d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=8, fill=(226, 232, 240), outline=(148, 163, 184), width=2)
        d.text((bx + 20, by + 13), "Cancel", fill=(51, 65, 85))
        by_active = by + 140
    else:
        by_active = by
    if visible:
        d.rounded_rectangle([bx, by_active, bx + bw, by_active + bh], radius=8, fill=(29, 78, 216), outline=(18, 52, 160), width=2)
        d.text((bx + 24, by_active + 13), "Accept", fill=(255, 255, 255))
    if cursor is not None:
        cx, cy = cursor
        poly = [(cx, cy), (cx, cy + 18), (cx + 5, cy + 14), (cx + 9, cy + 21), (cx + 12, cy + 19), (cx + 8, cy + 12), (cx + 14, cy + 12)]
        d.polygon(poly, fill=(255, 255, 255), outline=(15, 23, 42))
    return im

def moving_target_trials(seed=20261218):
    rng = random.Random(seed)
    trials = []
    for speed in [80.0, 180.0, 320.0]:
        for i in range(12):
            ang = rng.uniform(0, 2 * math.pi)
            vx, vy = speed * math.cos(ang), speed * math.sin(ang)
            x0 = rng.uniform(220, W - 220)
            y0 = rng.uniform(160, H - 160)
            distractors = [(rng.uniform(120, W - 120), rng.uniform(100, H - 100)) for _ in range(3)]
            trials.append({
                "id": f"move_{int(speed)}_{i:02d}",
                "speed_px_s": speed,
                "radius": 24,
                "x0": x0, "y0": y0, "vx": vx, "vy": vy,
                "distractors": distractors,
                "prompt": "Click the orange target circle",
            })
    return trials

def target_pos_at(trial, t_sec):
    r = trial["radius"]
    x = trial["x0"] + trial["vx"] * t_sec
    y = trial["y0"] + trial["vy"] * t_sec
    # Reflect cleanly inside playable bounds
    minx, maxx = r + 20, W - r - 20
    miny, maxy = r + 52, H - r - 20
    spanx, spany = maxx - minx, maxy - miny
    px = (x - minx) % (2 * spanx)
    if px > spanx:
        px = 2 * spanx - px
    py = (y - miny) % (2 * spany)
    if py > spany:
        py = 2 * spany - py
    return minx + px, miny + py

def expiring_toast_trials(seed=20261218):
    rng = random.Random(seed + 1)
    trials = []
    for ttl_ms in [200, 500, 1000]:
        for i in range(12):
            bx = rng.randint(280, W - 220)
            by = rng.randint(100, H - 160)
            trials.append({
                "id": f"toast_{ttl_ms}ms_{i:02d}",
                "ttl_ms": ttl_ms,
                "box": [bx, by, bx + 120, by + 42],
                "prompt": "Click the blue Accept button",
            })
    return trials

def layout_shift_trials(seed=20261218):
    rng = random.Random(seed + 2)
    trials = []
    for i in range(12):
        bx = rng.randint(280, W - 220)
        by = rng.randint(100, H - 260)
        trials.append({
            "id": f"shift_{i:02d}",
            "shift_at_ms": 150,
            "box_before": [bx, by, bx + 120, by + 42],
            "box_after": [bx, by + 140, bx + 120, by + 182],
            "prompt": "Click the blue Accept button",
        })
    return trials


import statistics

def in_box(px, py, box):
    return box[0] <= px <= box[2] and box[1] <= py <= box[3]

def evaluate_single_shot(name, repo, runtime, predict_fn):
    """Run all 84 physical-clock reaction-speed trials against predict_fn(pil_img, prompt) -> ((x, y) | None, dt_ms)."""
    w_img = render_moving_scene(640, 360)
    for _ in range(3):
        predict_fn(w_img, "Click the orange target circle")

    move_by_speed = {80: [], 180: [], 320: []}
    move_lags, move_lats = [], []
    for tr in moving_target_trials():
        x0, y0 = target_pos_at(tr, 0.0)
        img = render_moving_scene(x0, y0, tr["radius"], tr["distractors"])
        pt, dt_ms = predict_fn(img, tr["prompt"])
        move_lats.append(dt_ms)
        xt, yt = target_pos_at(tr, dt_ms / 1000.0)
        if pt is not None:
            dist = math.hypot(pt[0] - xt, pt[1] - yt)
            hit = dist <= tr["radius"]
            move_lags.append(dist)
        else:
            hit = False
            move_lags.append(999.0)
        move_by_speed[int(tr["speed_px_s"])].append(hit)

    toast_by_ttl = {200: [], 500: [], 1000: []}
    stale_clicks = 0
    for tr in expiring_toast_trials():
        bx, by, bx2, by2 = tr["box"]
        img = render_toast_scene(bx, by, bx2 - bx, by2 - by, visible=True)
        pt, dt_ms = predict_fn(img, tr["prompt"])
        in_time = dt_ms <= tr["ttl_ms"]
        on_box = (pt is not None) and in_box(pt[0], pt[1], tr["box"])
        toast_by_ttl[tr["ttl_ms"]].append(in_time and on_box)
        if (not in_time) and (pt is not None):
            stale_clicks += 1

    shift_hits = shift_wrong_decoy = 0
    for tr in layout_shift_trials():
        bx, by, bx2, by2 = tr["box_before"]
        img = render_toast_scene(bx, by, bx2 - bx, by2 - by, visible=True, shifted=False)
        pt, dt_ms = predict_fn(img, tr["prompt"])
        active_box = tr["box_before"] if dt_ms <= tr["shift_at_ms"] else tr["box_after"]
        if pt is not None:
            if in_box(pt[0], pt[1], active_box):
                shift_hits += 1
            elif dt_ms > tr["shift_at_ms"] and in_box(pt[0], pt[1], tr["box_before"]):
                shift_wrong_decoy += 1

    return {
        "model": name, "repo": repo, "runtime": runtime, "loop": "1-shot screenshot",
        "step_p50_ms": round(statistics.median(move_lats), 1),
        "moving_80_pct": round(100.0 * sum(move_by_speed[80]) / 12, 1),
        "moving_180_pct": round(100.0 * sum(move_by_speed[180]) / 12, 1),
        "moving_320_pct": round(100.0 * sum(move_by_speed[320]) / 12, 1),
        "moving_overall_pct": round(100.0 * sum(sum(v) for v in move_by_speed.values()) / 36, 1),
        "moving_median_lag_px": round(statistics.median(move_lags), 1),
        "toast_200ms_pct": round(100.0 * sum(toast_by_ttl[200]) / 12, 1),
        "toast_500ms_pct": round(100.0 * sum(toast_by_ttl[500]) / 12, 1),
        "toast_1000ms_pct": round(100.0 * sum(toast_by_ttl[1000]) / 12, 1),
        "toast_overall_pct": round(100.0 * sum(sum(v) for v in toast_by_ttl.values()) / 36, 1),
        "toast_stale_clicks": stale_clicks,
        "shift_150ms_pct": round(100.0 * shift_hits / 12, 1),
        "shift_decoy_clicks": shift_wrong_decoy,
    }


def evaluate_closed_loop(
    name,
    repo,
    runtime,
    step_fn,
    *,
    reset_fn=None,
    loop_label="Closed-loop live homing",
    start_cursor=(W * 0.5, H * 0.5),
    move_max_t_sec=1.8,
    toast_extra_sec=0.2,
    shift_max_t_sec=1.5,
    max_steps=60,
):
    """Run all 84 physical-clock trials against a closed-loop cursor controller.

    step_fn(pil_img, prompt, t_clock_sec, cursor_xy) -> (next_cursor_xy, clicked, dt_ms)
      - pil_img: live 1280x720 RGB frame rendered at t_clock_sec with cursor drawn
      - next_cursor_xy: (x, y) in pixels (or None to leave cursor unchanged)
      - clicked: True once the controller clicks / finishes the episode
      - dt_ms: wall-clock inference latency for this step in milliseconds

    reset_fn() (optional): called before each trial to reset cursor/history buffers.
    """
    w_img = render_moving_scene(640, 360, cursor=start_cursor)
    if reset_fn is not None:
        reset_fn()
    for _ in range(3):
        step_fn(w_img, "Click the orange target circle", 0.0, start_cursor)

    step_lats = []
    click_lats = []

    def run_episode(render_at_t, prompt, max_t_sec):
        if reset_fn is not None:
            reset_fn()
        t_clock = 0.0
        cur_xy = (float(start_cursor[0]), float(start_cursor[1]))
        for _ in range(max_steps):
            if t_clock >= max_t_sec:
                break
            img = render_at_t(t_clock, cur_xy)
            next_xy, clicked, dt_ms = step_fn(img, prompt, t_clock, cur_xy)
            dt_ms = max(0.0, float(dt_ms))
            step_lats.append(dt_ms)
            t_clock += dt_ms / 1000.0
            if next_xy is not None:
                cur_xy = (float(next_xy[0]), float(next_xy[1]))
            if clicked:
                click_ms = t_clock * 1000.0
                click_lats.append(click_ms)
                return cur_xy, click_ms
        return None, t_clock * 1000.0

    # 1. Moving targets
    move_by_speed = {80: [], 180: [], 320: []}
    move_lags = []
    for tr in moving_target_trials():
        def r_move(t, cur, tr=tr):
            tx, ty = target_pos_at(tr, t)
            return render_moving_scene(tx, ty, tr["radius"], tr["distractors"], cursor=cur)
        pt, click_ms = run_episode(r_move, tr["prompt"], move_max_t_sec)
        xt, yt = target_pos_at(tr, click_ms / 1000.0)
        if pt is not None:
            dist = math.hypot(pt[0] - xt, pt[1] - yt)
            hit = dist <= tr["radius"]
            move_lags.append(dist)
        else:
            hit = False
            move_lags.append(999.0)
        move_by_speed[int(tr["speed_px_s"])].append(hit)

    # 2. Expiring toasts
    toast_by_ttl = {200: [], 500: [], 1000: []}
    stale_clicks = 0
    for tr in expiring_toast_trials():
        bx, by, bx2, by2 = tr["box"]
        bw, bh = bx2 - bx, by2 - by
        def r_toast(t, cur, tr=tr, bx=bx, by=by, bw=bw, bh=bh):
            return render_toast_scene(bx, by, bw, bh, visible=(t * 1000.0 <= tr["ttl_ms"]), cursor=cur)
        pt, click_ms = run_episode(r_toast, tr["prompt"], max(1.2, tr["ttl_ms"] / 1000.0 + toast_extra_sec))
        in_time = click_ms <= tr["ttl_ms"]
        on_box = (pt is not None) and in_box(pt[0], pt[1], tr["box"])
        toast_by_ttl[tr["ttl_ms"]].append(in_time and on_box)
        if (not in_time) and (pt is not None):
            stale_clicks += 1

    # 3. Mid-approach layout shift (separates beating 150 ms vs. re-homing after the shift)
    shift_hits = shift_wrong_decoy = 0
    shift_pre_trials = shift_pre_hits = 0
    shift_post_trials = shift_post_hits = 0
    for tr in layout_shift_trials():
        bx, by, bx2, by2 = tr["box_before"]
        bw, bh = bx2 - bx, by2 - by
        def r_shift(t, cur, tr=tr, bx=bx, by=by, bw=bw, bh=bh):
            return render_toast_scene(bx, by, bw, bh, visible=True, shifted=(t * 1000.0 > tr["shift_at_ms"]), cursor=cur)
        pt, click_ms = run_episode(r_shift, tr["prompt"], shift_max_t_sec)
        crossed = click_ms > tr["shift_at_ms"]
        if crossed:
            shift_post_trials += 1
        else:
            shift_pre_trials += 1
        active_box = tr["box_after"] if crossed else tr["box_before"]
        if pt is not None:
            if in_box(pt[0], pt[1], active_box):
                shift_hits += 1
                if crossed:
                    shift_post_hits += 1
                else:
                    shift_pre_hits += 1
            elif crossed and in_box(pt[0], pt[1], tr["box_before"]):
                shift_wrong_decoy += 1

    return {
        "model": name, "repo": repo, "runtime": runtime, "loop": loop_label,
        "step_p50_ms": round(statistics.median(step_lats), 1) if step_lats else 0.0,
        "click_p50_ms": round(statistics.median(click_lats), 1) if click_lats else None,
        "moving_80_pct": round(100.0 * sum(move_by_speed[80]) / 12, 1),
        "moving_180_pct": round(100.0 * sum(move_by_speed[180]) / 12, 1),
        "moving_320_pct": round(100.0 * sum(move_by_speed[320]) / 12, 1),
        "moving_overall_pct": round(100.0 * sum(sum(v) for v in move_by_speed.values()) / 36, 1),
        "moving_median_lag_px": round(statistics.median(move_lags), 1),
        "toast_200ms_pct": round(100.0 * sum(toast_by_ttl[200]) / 12, 1),
        "toast_500ms_pct": round(100.0 * sum(toast_by_ttl[500]) / 12, 1),
        "toast_1000ms_pct": round(100.0 * sum(toast_by_ttl[1000]) / 12, 1),
        "toast_overall_pct": round(100.0 * sum(sum(v) for v in toast_by_ttl.values()) / 36, 1),
        "toast_stale_clicks": stale_clicks,
        "shift_150ms_pct": round(100.0 * shift_hits / 12, 1),
        "shift_decoy_clicks": shift_wrong_decoy,
        "shift_pre_150ms_trials": shift_pre_trials,
        "shift_pre_150ms_hits": shift_pre_hits,
        "shift_post_150ms_trials": shift_post_trials,
        "shift_post_150ms_hits": shift_post_hits,
    }
