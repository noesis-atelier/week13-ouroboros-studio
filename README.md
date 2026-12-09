# Week 13 · Two Ways a Machine Forgets (`week13-ouroboros-studio`)

My NYU ITP ICM Week 13 final is five small edits, typed by hand in class, in the class's Markov chain sketch in the p5 web editor: see [Thursday's demo: five edits](https://noesis-atelier.github.io/week13-ouroboros-studio/#demo). Everything else in this repository is background.

The class presentation page for **NYU ITP ICM Week 13 Final**. As background it runs **two tiny models I trained in PyTorch** directly in the browser with zero boot CDNs; the browser matches PyTorch to four decimals on one test input (`npm test`):

- **Class presentation page (root):** [https://noesis-atelier.github.io/week13-ouroboros-studio/](https://noesis-atelier.github.io/week13-ouroboros-studio/)
  - **Thursday's demo: five edits:** a static, printable step-by-step guide to the five class edits, with [`ouroboros.txt`](ouroboros.txt) (my 24-line poem) to upload to the p5 editor.
  - **Part I · The Speaking Machine (`Ouroboros-Nano`):** 2-layer, 2-head transformer (`14,448` weights) retrained on its own output, contrasting `G8` Model Collapse (`5%` vocab, `2%` rare tail) vs. Rescued (`62%` vocab, `54%` rare tail — `27×` rare survival). The rescued lineage retrains on all the human lines plus an equal amount of its own output, chosen in 12-word pieces that prefer surprising and rare words. Live room typing switches to an earlier checkpoint; opt-in Week-11 harmonic drone.
  - **Part II · The Silent World (`JEPA-Nano`):** a small JEPA-style model (an idea Yann LeCun proposes; `644` weights) contrasting unguarded Representation Collapse (`MSE 0.00002`, `R² 1.2%` — nearly the same summary for every input) vs. a VICReg-style guard (`R² 99.9%` on training data; on the first layer, the weights on the six noise inputs are about 15% of the size of the weights on position; predicts 8 steps ahead without drawing images). The two checkpoints differ in four settings (the loss, 450 against 900 steps, weight decay 0.02 against 0.025, and the seed), so the picture cannot be credited to the guard alone; a clean retrain is planned after the final.
- **Background pages (not linked from the root page):**
  - **5-Species Glass-Box Lab:** [lab.html](https://noesis-atelier.github.io/week13-ouroboros-studio/lab.html) *(Markov, 16-D / opt-in 384-D MiniLM Embeddings + RAG, Attention Weights, Text Diffusion, SAE + surprise write-gate)*
  - **Quiet Machines (5 ~30-Line Poetic Studies):** [manifest.html](https://noesis-atelier.github.io/week13-ouroboros-studio/manifest.html)
  - **Full-Stage Embodied Transformer:** [embodied.html](https://noesis-atelier.github.io/week13-ouroboros-studio/embodied.html)
- **Single-File Portable Editions:** [portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/portable.html) · [lab-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/lab-portable.html) · [quiet-manifest-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/quiet-manifest-portable.html) · [embodied-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/embodied-portable.html)
- **Sealed Asset Manifest:** [MANIFEST.json](https://noesis-atelier.github.io/week13-ouroboros-studio/MANIFEST.json)

![Quiet Machines Epigraph Engraving](images/quiet_machines_epigraph.png)

## Reproducible PyTorch Pretraining (`uv` + PyTorch CPU, Seed `2026`)

Both models are trained reproducibly on CPU in seconds and exported to JSON under [`weights/`](weights/):

```bash
# Part I — Ouroboros-Nano (14,448 weights, G0..G8 Collapse vs Rescued)
uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
  --with torch --with numpy train/train_ouroboros_nano.py

# Part II — JEPA-Nano (644 weights, Collapsed guard=0 vs VICReg-style guard=1)
uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
  --with torch --with numpy train/train_jepa_nano.py
```

| Model | File | Params | Collapsed Checkpoint | Rescued / Guarded Checkpoint | Browser vs PyTorch |
|---|---|---:|---|---|---|
| **Ouroboros-Nano** | [`weights/ouroboros-nano-weights.json`](weights/ouroboros-nano-weights.json) | `14,448` | `G8`: `5%` vocab, `2%` rare tail, `‖ΔW‖ = 68.18` | `G8`: `62%` vocab, `54%` rare tail (`27×`), `‖ΔW‖ = 20.13` | four decimals, one test input (`npm test`) |
| **JEPA-Nano** | [`weights/jepa-nano-weights.json`](weights/jepa-nano-weights.json) | `644` | `guard=0`: `MSE 0.000018`, `std 0.004`, `R² 1.2%` | `guard=1`: `std 0.908`, `R² 99.9%` on training data, noise-input weights about 15% of the size of position weights | four decimals, one test input (`npm test`) |

## The Five Class Edits (short form)

In a duplicate of the class sketch [“2:5 Word Chain - Complete”](https://editor.p5js.org/icm4.0/sketches/7HnHdJRC-). Setup, exact lines, what to look for and a before-class checklist: [Thursday's demo: five edits](https://noesis-atelier.github.io/week13-ouroboros-studio/#demo).

| # | Type | Change |
|---|---|---|
| 1 | DATA | Line 20: read `ouroboros.txt` instead of `virgeon.txt` |
| 2 | DATA | A classmate's line, typed as a new last line of `ouroboros.txt` |
| 3 | LOGIC | A new `keyPressed()`: each key press, the chain forgets and learns again only from what it just said |
| 4 | DATA | Keep the human text: every generation learns from `human.concat([st])` |
| 5 | LOGIC | Line 30: always take the first next word, `next_possible_words[0]` |

## Local Verification & Build

Requires **Node.js >= 22** (zero `npm install` needed).

```bash
npm test       # 32 built-in Node unit & PyTorch parity tests (*.test.cjs)
npm run build  # Emit dist/, portable editions, weights/*.js, and MANIFEST.json
just check     # Full gate: npm test + npm run build + zizmor + gitleaks
```

## Governance & License

- **License:** [MIT](LICENSE)
- **SPDX-OSI Upstreams:** [UPSTREAM.md](UPSTREAM.md) and [upstream-map.toml](upstream-map.toml)
- **CI/CD:** SHA-pinned GitHub Pages workflow ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)) hardened with `step-security/harden-runner` and least-privilege job permissions.
