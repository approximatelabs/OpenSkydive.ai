# openskydive.ai

Public website, open ecosystem directory, same-GPU benchmarks, and raw `/for-ai/` data hub for [OpenSkydive](https://openskydive.ai), maintained by [Approximate Labs](https://approximatelabs.com/).

- **Live site:** https://openskydive.ai
- **Model code & harness:** https://github.com/approximatelabs/OpenSkydive
- **Open weights (Hugging Face):** https://huggingface.co/approximatelabs/OpenSkydive-9B-preview
- **Community:** https://discord.gg/c8BhwSZxCK

Pull requests for UI improvements, responsive/accessibility fixes, new ecosystem entries, corrections, and reproducible benchmark additions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Repository layout

Static web files live cleanly under `site/` with zero build step; Cloudflare Pages Functions live at `functions/` so Cloudflare deploys only `site/` + `functions/` and never exposes repo metadata publicly.

```text
site/                       Static web root deployed to Cloudflare Pages
├── index.html              Landing page (hero, launch film, mission, visitor poll)
├── how-it-works/           Turn-based vs. live control explainer & stack breakdown
├── ecosystem/              Filterable directory of 45+ open models, apps & clients
├── benchmarks/             Same-GPU charts & tables (LiveBench, OSWorld, ComponentBench, DeixisBench, ScreenSpot-Pro-100)
├── research/               OpenSkydive-9B release logs, training progress & recordings
├── for-ai/                 Raw JSON outputs, manifests, methodology.md & disambiguation.md
├── assets/                 Stylesheets (site.css, reference.css), scripts, fonts & artwork
├── ecosystem.json          Machine-readable ecosystem catalog (v3.0)
├── benchmarks.json         Machine-readable benchmark results (v3.0)
├── llms.txt, llms-full.txt Summaries for AI agents & search crawlers
├── robots.txt, sitemap.xml Crawler configuration
functions/                  Cloudflare Pages Functions (/api/waitlist, /api/interest)
bench/                      Open, reproducible same-GPU benchmark runner (720p & LiveBench v0.1)
scripts/render_charts.py    Generates data-driven SVG Pareto charts & tables from site/benchmarks.json
scripts/validate.py         Local & CI integrity + privacy checks
.github/                    CODEOWNERS and PR validation workflow
wrangler.toml.example       Example local Wrangler config (pages_build_output_dir = "site")
```

## Local preview

No bundler or Node install is required to work on the UI:

```bash
python3 -m http.server 8000 --directory site
# Open http://localhost:8000
```

Waitlist and visitor-poll POST requests are automatically stubbed on `localhost` so local UI testing never needs Cloudflare KV.

To test Cloudflare Pages Functions (`functions/api/waitlist.js` and `functions/api/interest.js`) locally:

```bash
npx wrangler pages dev site
```

## Desktop app

With Node.js 22.12 or later, install the desktop development dependencies and launch the app:

```bash
npm ci
npm start
```

Run `npm run package` to bundle an app for your current operating system and architecture in `dist/`. Local builds are unsigned. Run `npm run test:desktop` for a desktop smoke test.

The desktop app bundles the full site, including its videos and benchmark data. External links open in your default browser. The waitlist and visitor poll require an internet connection and use the live OpenSkydive site.

## Validation before opening a PR

Run the same checks that run in GitHub Actions CI:

```bash
python3 scripts/validate.py
node --check functions/api/waitlist.js
node --check functions/api/interest.js
```

## Deployment & PR security

- **Automatic CD on merge to `main`:** `.github/workflows/deploy.yml` runs **only on `push` to `main`** (never on pull requests), validates `site/` and `functions/`, deploys to Cloudflare Pages (`openskydive`) using a least-privilege API token scoped solely to Pages Write + `openskydive.ai` Cache Purge, purges the edge cache, and smoke-tests `/`, `/api/waitlist`, and `/api/interest`.
- **Zero KV exposure on external PRs:** `WAITLIST_KV` is bound to Production only in Cloudflare Pages (unbound on Preview), and PR workflows (`.github/workflows/ci.yml`) run with `contents: read` and zero secrets.
- **Branch protection:** `main` requires passing `validate` CI, CODEOWNERS review on all paths (including `functions/`, `.github/`, `scripts/`, and `site/robots.txt`), and GitHub secret scanning + push protection.

## License

Website source code is licensed under [Apache-2.0](LICENSE). Bundled fonts (`DM Sans`, `IBM Plex Mono`) carry their respective OFL licenses in `site/assets/fonts/`.
