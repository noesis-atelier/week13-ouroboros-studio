# Week 13 · Two Ways a Machine Forgets (`week13-ouroboros-studio`)

An approachable, anti-slop live manifest for **NYU ITP ICM Week 13 Final** running **two real pretrained PyTorch micro-models** directly in the browser with zero boot CDNs and `< 1e-4` verified JS↔PyTorch numerical parity:

- **Live Unified Manifest (Root):** [https://noesis-atelier.github.io/week13-ouroboros-studio/](https://noesis-atelier.github.io/week13-ouroboros-studio/)
  - **Part I · The Speaking Machine (`Ouroboros-Nano`):** Real 2-layer, 2-head PyTorch Transformer (`14,448` weights) contrasting `G8` Model Collapse (`5%` vocab, `2%` rare tail) vs. Titans-Rescued (`62%` vocab, `54%` rare tail — `27×` rare survival) with live room typing and opt-in Week-11 harmonic drone.
  - **Part II · The Silent World (`JEPA-Nano`):** Real PyTorch LeCun World Model (`644` weights) contrasting unguarded Representation Collapse (`MSE 0.00002`, `R² 1.2%` — entire world crushed to 1 dot) vs. `VICReg` Grounded Manifold (`R² 99.9%`, `86.7%` random leaf noise filtered automatically, 8-step pure latent dreaming with zero pixel decoding).
  - **Part III · Synthesis & Dec 10 Class Kit:** Plain-English comparison table, 5 hand-typed `[DATA]` + `[LOGIC]` class edits, 1-click **Copy TSV** for Mimi's Google Sheet, and printable **3×5 index card** (`@media print`).
- **Companion Views (All Live):**
  - **5-Species Glass-Box Lab:** [lab.html](https://noesis-atelier.github.io/week13-ouroboros-studio/lab.html) *(Markov, 16-D / opt-in 384-D MiniLM Embeddings + RAG, Attention Weights, Text Diffusion, SAE + Titans)*
  - **Quiet Machines (5 ~30-Line Poetic Studies):** [manifest.html](https://noesis-atelier.github.io/week13-ouroboros-studio/manifest.html)
  - **Full-Stage Embodied Transformer:** [embodied.html](https://noesis-atelier.github.io/week13-ouroboros-studio/embodied.html)
- **Single-File Portable Editions:** [portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/portable.html) · [lab-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/lab-portable.html) · [quiet-manifest-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/quiet-manifest-portable.html) · [embodied-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/embodied-portable.html)
- **Standalone `p5.js` Sketch (~48 lines for `editor.p5js.org`):** [ouroboros-p5-sketch.js](ouroboros-p5-sketch.js)
- **Sealed Asset Manifest:** [MANIFEST.json](https://noesis-atelier.github.io/week13-ouroboros-studio/MANIFEST.json)

![Quiet Machines Epigraph Engraving](images/quiet_machines_epigraph.png)

## Reproducible PyTorch Pretraining (`uv` + PyTorch CPU, Seed `2026`)

Both real neural checkpoints are trained reproducibly on CPU in seconds and exported to JSON under [`weights/`](weights/):

```bash
# Part I — Ouroboros-Nano (14,448 weights, G0..G8 Collapse vs Titans-Rescued)
uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
  --with torch --with numpy train/train_ouroboros_nano.py

# Part II — JEPA-Nano (644 weights, Collapsed guard=0 vs VICReg Grounded guard=1)
uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
  --with torch --with numpy train/train_jepa_nano.py
```

| Model | File | Params | Collapsed Checkpoint | Rescued / Guarded Checkpoint | JS↔PyTorch Parity |
|---|---|---:|---|---|---|
| **Ouroboros-Nano** | [`weights/ouroboros-nano-weights.json`](weights/ouroboros-nano-weights.json) | `14,448` | `G8`: `5%` vocab, `2%` rare tail, `‖ΔW‖ = 68.18` | `G8`: `62%` vocab, `54%` rare tail (`27×`), `‖ΔW‖ = 20.13` | `< 1e-4` (`npm test`) |
| **JEPA-Nano** | [`weights/jepa-nano-weights.json`](weights/jepa-nano-weights.json) | `644` | `guard=0`: `MSE 0.000018`, `std 0.004`, `R² 1.2%` | `guard=1`: `std 0.908`, `R² 99.9%`, `86.7%` noise cut | `< 1e-4` (`npm test`) |

## Five Hand-Typed Class Demo Edits (`2 [DATA]` + `3 [LOGIC]`)

| # | Type | Small Live Change | What Changes & Why It's Interesting |
|---|---|---|---|
| 1 | `[DATA]` | Part I · Type a classmate's word into stage | Breaks the G8 echo loop live; golden ripple pulls starved weights back toward human richness |
| 2 | `[DATA]` | `lineage = "collapse"` → `"rescued"` | Swaps `5%` collapse weights for `62%` Titans-rescued weights (`27×` rare tail) hands-free |
| 3 | `[LOGIC]` | `ablateSink = 0` → `1` | Cuts real Layer-2 Attention Sink at pos 0; arcs scatter and entropy rises measurably |
| 4 | `[LOGIC]` | `guard = 0` → `1` | Unfolds collapsed JEPA dot (`R² 1.2%`) into `99.9%` teal physics map ignoring `86.7%` noise leaves |
| 5 | `[LOGIC]` | `horizon = 5` → `8` | Extends pure latent imagination 8 steps ahead of cursor with zero pixel generation |

## Local Verification & Build

Requires **Node.js >= 22** (zero `npm install` needed).

```bash
npm test       # 31 built-in Node unit & PyTorch parity tests (*.test.cjs)
npm run build  # Emit dist/, portable editions, weights/*.js, and MANIFEST.json
just check     # Full gate: npm test + npm run build + zizmor + gitleaks
```

## Governance & License

- **License:** [MIT](LICENSE)
- **SPDX-OSI Upstreams:** [UPSTREAM.md](UPSTREAM.md) and [upstream-map.toml](upstream-map.toml)
- **CI/CD:** SHA-pinned GitHub Pages workflow ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)) hardened with `step-security/harden-runner` and least-privilege job permissions.
