# Week 13 · Ouroboros Glass-Box Studio

Deterministic, zero-dependency observatory of recursive model collapse across **five genuine model species** (`Gen 0` to `Gen 10`), built for **NYU ITP ICM Week 13 Final**.

- **Live 5-Species Studio:** [https://noesis-atelier.github.io/week13-ouroboros-studio/](https://noesis-atelier.github.io/week13-ouroboros-studio/)
- **Quiet Machines — Anti-Slop Poetic Manifest (~30-line Studies):** [manifest.html](https://noesis-atelier.github.io/week13-ouroboros-studio/manifest.html)
- **Feed the Ouroboros — Embodied Real-Weights Stage (`Ouroboros-Nano` PyTorch):** [embodied.html](https://noesis-atelier.github.io/week13-ouroboros-studio/embodied.html) *(live room typing + Week-11 harmonic drone + `14,448` real PyTorch weights, JS↔PyTorch parity `< 1e-4`)*
- **Reproducible PyTorch Pretraining Script:** [train/train_ouroboros_nano.py](train/train_ouroboros_nano.py) → [weights/ouroboros-nano-weights.json](weights/ouroboros-nano-weights.json)
- **Single-File Portable Editions:** [portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/portable.html) · [quiet-manifest-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/quiet-manifest-portable.html) · [embodied-portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/embodied-portable.html)
- **Sealed Asset Manifest:** [MANIFEST.json](https://noesis-atelier.github.io/week13-ouroboros-studio/MANIFEST.json) *(deterministic SHA-256 digests and byte sizes)*
- **Pure p5.js Web Editor Sketch:** [ouroboros-p5-sketch.js](ouroboros-p5-sketch.js)

![Five Model Species Specimen Plate](images/ouroboros_five_species_plate.png)

## Five Deterministic Model Species (`ouroboros-models.js`)

Organized into three focused views (**1 · Studio**, **2 · Plates & Models**, **3 · Class Kit** with printable 3×5 rehearsal card), all five architectures run deterministically in-browser (Mulberry32 seed `2026`, zero external boot dependencies, zero faked animations) over three built-in corpora (`basho`, `america`, `cosmos`):

| # | Species ID | Architecture | Collapse Mechanism Exposed |
|---|---|---|---|
| 1 | `markov` | Symbolic Autoregressive n-Gram (Order 1 / 2) | Discrete long-tail extinction and modal loop lock-in |
| 2 | `embedding-rag` | 16-D Distributional Embeddings (default) + Opt-In Live Pretrained `all-MiniLM-L6-v2` (384-D WASM via `Transformers.js v3`) + Cosine Self-RAG | Self-authored retrieval centroid drift with zero weight updates |
| 3 | `attention-weights` | Single-Layer 2-Head Self-Attention (`d=8`, real `W_Q`, `W_K`, `W_V` gradient updates) | Attention-sink concentration and routing entropy collapse |
| 4 | `text-diffusion` | Discrete Masked Text Diffusion (`T=6` iterative unmasking steps) | Recursive mode-averaging and grey-blur homogenization |
| 5 | `sae-titans` | Top-K Sparse Autoencoder (6 latent features) + Titans Surprise Write-Gate (`S(w) = -log2 p(w)`) | White-box feature inspection and surprise-gated tail preservation |

## Five Hand-Typed Class Demo Edits (`[DATA]` + `[LOGIC]`)

Both the interactive studio and the standalone `p5.js` sketch share the same five single-line edits at the top of the configuration block:

| Edit | Layer | Parameter | Baseline -> Edited | Mechanism |
|---|---|---|---|---|
| 1 | `[DATA]` | `CORPUS` | `"basho"` -> `"america"` or `"cosmos"` | Swaps source distribution and tail density |
| 2 | `[DATA]` | `HUMAN_MIX` | `0.00` -> `0.25` | Escape Hatch 2: fresh human-anchored token injection |
| 3 | `[LOGIC]` | `ORDER` | `1` -> `2` | Expands Markov context window from unigram to bigram |
| 4 | `[LOGIC]` | `TEMP` | `0.45` -> `1.15` | Raises sampling temperature to resist modal sharpness |
| 5 | `[LOGIC]` | `TAIL_FLOOR` | `0.00` -> `0.15` | Escape Hatch 4: glass-box rare-tail preservation gate |

## Pure `p5.js` Web Editor Quickstart

1. Open [https://editor.p5js.org](https://editor.p5js.org).
2. Copy the complete contents of [`ouroboros-p5-sketch.js`](ouroboros-p5-sketch.js) into `sketch.js` and press **Play**.
3. Controls:
   - `SPACE` — Play / pause automatic generation stepping (`Gen 0`..`10`)
   - `RIGHT` / `LEFT` — Step forward or backward one generation
   - `R` — Reset to `Gen 0`
4. Modify lines 8–12 (`CORPUS`, `HUMAN_MIX`, `ORDER`, `TEMP`, `TAIL_FLOOR`) live in class to contrast collapse against human-anchored and glass-box rescue regimes.

## Local Verification & Build

Requires **Node.js >= 22** (zero `npm install` needed).

```bash
npm test       # Run built-in Node test suite across all 5 model species (*.test.cjs)
npm run build  # Emit dist/, dist/portable.html, and deterministic dist/MANIFEST.json
just check     # Full gate: npm test + npm run build + zizmor + gitleaks
```

## Governance & License

- **License:** [MIT](LICENSE)
- **SPDX-OSI Upstreams:** [UPSTREAM.md](UPSTREAM.md) and [upstream-map.toml](upstream-map.toml)
- **CI/CD:** SHA-pinned GitHub Pages workflow ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)) hardened with `step-security/harden-runner` and least-privilege job permissions.
