# Contributing to openskydive.ai

Pull requests adding open-source computer-use projects, corrections, UI improvements, and reproducible benchmark results are very welcome.

## Adding or updating a project in `/ecosystem/`

1. Add or update the entry in `site/ecosystem.json` with accurate `layer`, `category`, `open_weights`, `mode` (`turn-based` vs. `live-motor` / `duplex-voice`), `platforms`, `license`, and a clear, plain-English `summary` and `caveat`.
2. Add the matching `<article>` (or table row) in `site/ecosystem/index.html` using the same `id`, `data-cat`, `data-weights`, and `data-os` attributes so search and filters work cleanly.
3. Mirror `site/ecosystem.json` to `site/for-ai/ecosystem/catalog.json` and update its `bytes` and `sha256` entry in `site/for-ai/index.json`.
4. Run the local validator before opening your PR:
   ```bash
   python3 scripts/validate.py
   ```

## Research registries

Add a record to `site/research/datasets.json` or `site/research/environments.json` using the existing fields and a unique ID. Link the original release. Give the split, sample rate, units and calculation behind each estimate. Reserve `measured` for tokenizer counts backed by a log. Keep evaluation examples out of training even when the license allows reuse. For environments, explain how to reset the task and check the result.

Run `python3 scripts/render_research.py` and `python3 scripts/validate.py`. Include the generated rows, research map counts, mirrors and catalog changes with your PR.

## Submitting benchmark results

- All same-GPU comparisons on `/benchmarks/` run our open harness in `bench/`.
- To submit an open-weight model for same-GPU verification on our hardware, open an issue or PR with the Hugging Face repo ID, exact prompt template, and coordinate format (normalized `0..1000` vs. pixel).
- If you edit `site/benchmarks.json`, regenerate synced SVG charts and tables with:
  ```bash
  python3 scripts/render_charts.py
  python3 scripts/validate.py
  ```

## Style & accuracy rules

- Keep prose plain, direct, and factual (no hype or unverified claims).
- Clearly distinguish open-weight models from bring-your-own-model (BYO) turn-based desktop shells and closed-backend Skydive clients.
- Never include private file paths, personal hostnames, or API keys anywhere in diffs or logs.
