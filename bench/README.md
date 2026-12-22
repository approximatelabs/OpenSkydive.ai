# OpenSkydive Open Benchmark Harness (`bench/`)

Reproducible single-GPU interactive and component suites used to generate the same-hardware model tables and charts on [openskydive.ai/benchmarks](https://openskydive.ai/benchmarks/).

All results published on the site run on identical hardware (**1x NVIDIA RTX PRO 6000 Blackwell Max-Q, 96 GB**) so speed and accuracy are directly comparable across PyTorch `bf16`, native SASH `fp8` KV, and quantized `llama.cpp` GGUF models.

## Suites included

| Suite | Runner / Manifest | Items | What it tests |
| --- | --- | ---: | --- |
| **SkydiveCapBench v0.1** | `bench/skydive_capbench.py` | 17 | Deterministic real-browser (Playwright Chromium 1280x720) closed-loop interactive suite across 6 real-Skydive dimensions: multi-step workflows (4), pixel-only canvas & drag (3), live dynamic UI & latency traps (3), safety & refusal (3), zero-click visual guide (2), and mid-task goal pivots (2). |
| **Open 720p Grounding** | `bench/run_bench.py --suite 720p` | 19 | Controlled 1280x720 desktop UI clicks across 4 synthetic scenes (`site/assets/bench/suite_720p/`), including 7 small controls (<28 px). |
| **Live Reaction Probe** | `bench/run_bench.py --suite livebench` | 84 | Synthetic physical-clock latency diagnostic (`livebench_engine.py`): 36 moving targets (80/180/320 px/s), 36 expiring toasts (200/500/1000 ms), and 12 layout shifts (150 ms + decoy button). |
| **DeixisBench EN150** | `site/for-ai/benchmarks/deixisbench_en150_manifest.json` | 150 | Stratified English slice of [`eschatialabs/DeixisBench`](https://huggingface.co/datasets/eschatialabs/DeixisBench) (CC-BY-4.0): 50 clicks, 50 drags, 50 missing-target refusals. |
| **ScreenSpot-Pro-100** | `site/for-ai/benchmarks/screenspot_pro100_manifest.json` | 100 | Stratified 10-app slice of [`likaixin/ScreenSpot-Pro`](https://huggingface.co/likaixin/ScreenSpot-Pro) (62 text + 38 tiny toolbar icons across Blender, Photoshop, Premiere, PyCharm, Android Studio, Excel, AutoCAD, SolidWorks, macOS, Linux). |

> **Note:** End-to-end multi-step desktop workflows (**OSWorld**) and live browser widgets (**ComponentBench**) require full VM environments and are documented separately on [openskydive.ai/benchmarks](https://openskydive.ai/benchmarks/) and [openskydive.ai/research](https://openskydive.ai/research/).

## Quickstart (any OpenAI-compatible local server)

Point `skydive_capbench.py` or `run_bench.py` at any vision model served via `llama-server`, `vLLM`, `SGLang`, or `Ollama`:

```bash
pip install pillow requests playwright
playwright install chromium

python3 bench/skydive_capbench.py \
  --endpoint http://127.0.0.1:8080/v1/chat/completions \
  --model my-local-model \
  --out my_capbench_result.json

python3 bench/run_bench.py \
  --suite 720p \
  --endpoint http://127.0.0.1:8080/v1/chat/completions \
  --model my-local-model \
  --out my_720p_result.json

python3 bench/run_bench.py \
  --suite livebench \
  --endpoint http://127.0.0.1:8080/v1/chat/completions \
  --model my-local-model \
  --out my_livebench_result.json
```

### Closed-loop Live Reaction evaluation

For continuous / multi-step cursor controllers (such as Dexter-1 or local CPU homing models), `bench/livebench_engine.py` also exposes `evaluate_closed_loop(name, repo, runtime, step_fn, reset_fn=...)`. On each step it re-renders the live `1280x720` scene at the current wall-clock timestamp with the live cursor drawn (`cursor=`) and dynamic state transitions (`visible=(t_ms <= ttl_ms)` for toasts and `shifted=(t_ms > 150)` for layout shifts).

In addition to `step_p50_ms`, `evaluate_closed_loop()` reports `click_p50_ms` (median total wall-clock time to click) and splits layout-shift trials into `shift_pre_150ms_trials` / `shift_pre_150ms_hits` (landed before the 150 ms shift) vs. `shift_post_150ms_trials` / `shift_post_150ms_hits` (crossed 150 ms and re-homed onto the shifted button).

```python
from bench.livebench_engine import evaluate_closed_loop

def step_fn(pil_img, prompt, t_clock_sec, cursor_xy):
    # Return (next_cursor_xy, clicked_bool, step_latency_ms)
    ...

res = evaluate_closed_loop("my-motor", "local", "CPU", step_fn, reset_fn=reset_state)
```

## Submitting results via PR

1. Run the suite and save your raw JSON output.
2. Include your exact GPU, precision/quantization, runtime version, and resolution/cropping mode.
3. Open a PR on [approximatelabs/OpenSkydive.ai](https://github.com/approximatelabs/OpenSkydive.ai) — maintainers will verify and re-run open-weight models on our canonical RTX PRO 6000 for the apples-to-apples leaderboard.
