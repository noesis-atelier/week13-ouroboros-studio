# Week 13 · Two Ways a Machine Forgets (`week13-ouroboros-studio`)

An approachable, anti-slop live manifest for **NYU ITP ICM Week 13 Final** running **two real pretrained PyTorch micro-models** directly in the browser with zero boot CDNs and `< 1e-4` verified JS↔PyTorch numerical parity:

- **Live Unified Manifest (Root):** [https://noesis-atelier.github.io/week13-ouroboros-studio/](https://noesis-atelier.github.io/week13-ouroboros-studio/)
  - **Thursday's guide · Checks itself, then gets fooled:** a short p5.js sketch to paste into the p5 web editor and five changes to type by hand in class, with a still after each one. Details: [Thursday's guide](#thursdays-guide-checks-itself-then-gets-fooled).
  - **Interactive Learning Harness · [learn.html](https://noesis-atelier.github.io/week13-ouroboros-studio/learn.html):** the same sketch and five changes, one step at a time, for learning and the final: type each change in a practice editor, guess what it will do, run the sketch live and look inside its table, with a diagram at every step. Linked at the top of Thursday's guide. Details: [The learning page](#the-learning-page-learnhtml).
  - **Part I · The Speaking Machine (`Ouroboros-Nano`):** Real 2-layer, 2-head PyTorch Transformer (`14,448` weights) contrasting `G8` Model Collapse (`5%` vocab, `2%` rare tail) vs. Titans-Rescued (`62%` vocab, `54%` rare tail — `27×` rare survival) with live room typing and opt-in Week-11 harmonic drone.
  - **Part II · The Silent World (`JEPA-Nano`):** a small JEPA-style model (`644` weights) trained twice from one configuration. The two checkpoints differ only in the guard, a VICReg-style term that keeps the model's two-number summaries spread out. On held-out data the `guard=0` checkpoint gives nearly the same summary for every input (spread `0.0018`, `R² 1.6%`), and the `guard=1` checkpoint does not (spread `0.9170`, `R² 99.9%`). Over 10 seeds the model collapsed without the guard in 10 of 10 and never with it; with it, the orb's position read back cleanly in 8 of 10. Details: [JEPA-Nano: one configuration, guard on and off](#jepa-nano-one-configuration-guard-on-and-off).
  - **Part III · Synthesis:** Plain-English comparison table of Parts I and II, and the commands that retrain both models.
- **Single-File Portable Edition:** [portable.html](https://noesis-atelier.github.io/week13-ouroboros-studio/portable.html)
- **Sealed Asset Manifest:** [MANIFEST.json](https://noesis-atelier.github.io/week13-ouroboros-studio/MANIFEST.json)

![Epigraph engraving: converging wave streams](images/quiet_machines_epigraph.png)

## Reproducible PyTorch Pretraining (`uv` + PyTorch CPU, Seed `2026`)

Both real neural checkpoints are trained reproducibly on CPU in seconds and exported to JSON under [`weights/`](weights/):

```bash
# Part I — Ouroboros-Nano (14,448 weights, G0..G8 Collapse vs Titans-Rescued)
uv run --no-project --index-url https://download.pytorch.org/whl/cpu \
  --with torch --with numpy train/train_ouroboros_nano.py

# Part II — JEPA-Nano (644 weights, one configuration run with guard=0 and guard=1)
just train-jepa
```

| Model | File | Params | Collapsed Checkpoint | Rescued / Guarded Checkpoint | JS↔PyTorch Parity |
|---|---|---:|---|---|---|
| **Ouroboros-Nano** | [`weights/ouroboros-nano-weights.json`](weights/ouroboros-nano-weights.json) | `14,448` | `G8`: `5%` vocab, `2%` rare tail, `‖ΔW‖ = 68.18` | `G8`: `62%` vocab, `54%` rare tail (`27×`), `‖ΔW‖ = 20.13` | `< 1e-4` (`npm test`) |
| **JEPA-Nano** | [`weights/jepa-nano-weights.json`](weights/jepa-nano-weights.json) | `644` | `guard=0`: spread `0.0018`, `R² 1.6%`, `MSE 0.000004` (held-out data) | `guard=1`: spread `0.9170`, `R² 99.9%`, `MSE 0.000378` (held-out data) | `< 1e-4` (`npm test`) |

## JEPA-Nano: one configuration, guard on and off

`just train-jepa` runs [`train/train_jepa_nano.py`](train/train_jepa_nano.py) with `torch==2.15.0` and `numpy==2.5.4` pinned in the script header. The script has one training configuration (`CONFIG`) and runs it twice per seed, from the same data, the same initial weights and the same batch order. The two runs differ in one number, `guard` (0 or 1), which multiplies the VICReg-style variance and covariance terms of the loss. The page shows the pair for seed `2026`.

The script stops with an error if the two runs of a pair were not given the same settings, optimizer, initial weights, data and batches, or if a held-out sample also appears in the training or probe-fitting data. The weights file records the sha256 of the script that wrote it, and `npm test` fails if the script has changed since.

- **Probe on held-out data.** A least-squares straight line from the two-number summary to the orb's position is fitted on 2,600 fresh samples and scored (R²) on 2,600 other fresh samples. The model trained on neither. R² is not clamped, so it can be negative.
- **Spread.** The standard deviation of each summary number over the same held-out samples, averaged over the two numbers.
- **Labels.** "collapsed" means spread below `0.08`; "clean map" means not collapsed and R² of at least `85%`. Both limits are the ones `jepa-nano.test.cjs` already asserted for the pair on the page.

Output of `just train-jepa`, 10 seeds:

```
seed  guard  spread  held-out R2  one-step MSE  label
2026  0      0.0018         1.6%  0.000004      collapsed
2026  1      0.9170        99.9%  0.000378      clean map
2027  0      0.0223        49.6%  0.000004      collapsed
2027  1      0.8410        56.8%  0.001127      neither
2028  0      0.0019        -0.9%  0.000004      collapsed
2028  1      0.9356        99.9%  0.001649      clean map
2029  0      0.0018         0.8%  0.000004      collapsed
2029  1      0.8235        99.9%  0.001190      clean map
2030  0      0.0175        48.5%  0.000003      collapsed
2030  1      0.9023        51.2%  0.001841      neither
2031  0      0.0098        48.4%  0.000003      collapsed
2031  1      0.8654        99.9%  0.000302      clean map
2032  0      0.0021        -0.4%  0.000005      collapsed
2032  1      0.8924        99.9%  0.000809      clean map
2033  0      0.0017        -0.6%  0.000004      collapsed
2033  1      0.8779        99.9%  0.000344      clean map
2034  0      0.0019        13.0%  0.000005      collapsed
2034  1      0.8288        99.9%  0.000174      clean map
2035  0      0.0019         1.5%  0.000005      collapsed
2035  1      0.8790        99.8%  0.000231      clean map
[JEPA-Nano] guard=0: collapsed (spread < 0.08) in 10 of 10 seeds; clean map (not collapsed and held-out R2 >= 85%) in 0 of 10; neither in 0 of 10
[JEPA-Nano] guard=1: collapsed (spread < 0.08) in 0 of 10 seeds; clean map (not collapsed and held-out R2 >= 85%) in 8 of 10; neither in 2 of 10
```

What this shows, and what it does not:

- Without the guard the spread was at most `0.0223` in every seed. With the guard it was at least `0.8235` in every seed. In this setup the guard is what prevents the collapse.
- The guard does not guarantee a clean map. In 2 of 10 seeds the summaries stayed spread out but position read back at only R² `51.2%` and R² `56.8%`.
- R² alone does not detect collapse. In seeds 2027, 2030 and 2031 the model without the guard scored 48–50% while its spread stayed below `0.03`: a straight-line fit ignores how small the summaries are.
- These are measurements of one 644-weight model on a simulated orb. They say nothing about larger models.

## Thursday's guide: Checks itself, then gets fooled

The first section of the root page is the guide for the Week 13 final: one short p5.js sketch, pasted into a new sketch in the p5 web editor, and five changes typed by hand, two `DATA` and three `LOGIC`, 162 characters in all. The sketch counts the entries in its own table, an if-line acts on that count, and the last change shows the count passing the check while the sketch only spells letters. The sketch, its changes, the measurements and the guide were written with AI assistants.

| File | What it is |
|---|---|
| [`guide/state-0.js`](guide/state-0.js) | The sketch to paste |
| `guide/state-1.js` to [`guide/state-5.js`](guide/state-5.js) | The sketch after each change |
| [`guide/topic.json`](guide/topic.json) | The record: for each change its kind, where to make it, the exact `before` and `after` text, what you see, what was measured and what is not claimed; the source behind the idea, the likely slips, what was and was not checked, and the order in class. It keeps only the keys the page and the tests read |
| `images/checks-itself-state-0.png` to [`images/checks-itself-state-5.png`](images/checks-itself-state-5.png) | One still per state |

`npm run build` fills the guide into the page from these files ([`scripts/guide.cjs`](scripts/guide.cjs)): every code block, and every text that comes from the record. The page stays static. It loads no p5.js; the sketch runs in the p5 web editor.

[`guide.test.cjs`](guide.test.cjs) replays the five changes (each `before` occurs exactly once in the state before it, and replacing it with `after` gives the next state file exactly). It also checks that every code block on the built page equals its file, that the highlighted text is the only text a change adds, that at least two changes are `DATA` and two are `LOGIC`, that each line a change's `where` names is a line the change writes or, for an insertion, the line it goes after, that the record's character count for each change is the keys it needs, that the sentence under a change whose highlight ends with a `}` the editor adds says not to type that `}`, and that the counts in the record (69 words, 30 different words, 27 different characters) are the ones the poem gives. It also checks that `guide/topic.json` holds no key that nothing reads, that the page speaks of a replay of the word logic only where a record text cites one, and then also says it is not a run of the sketch in a browser, and that the source behind the idea is linked once, at the end of "What the sketch does".

## The learning page: learn.html

[`learn.html`](learn.html) is the page to learn the sketch and its five changes from, before and for the final. Each step has three moves: type the change in a practice editor, guess what it will do and run it, then read why. A diagram of the sketch stands at every step, and under the running sketch you can look inside its table. It is revision k4 of the page with three changes for this site: the rehearsal sheet it asks you to print is Thursday's guide on the root page, a quiet link at the top leads back to the root page, and Run on code that cannot be read no longer leaves the tick on "Guess, then run". `npm run build` serves it as it is.

Unlike the root page it loads code from outside the site: p5.js 2.4.0, which runs the sketch, and CodeMirror 6, the editor component of the p5 web editor, both from jsDelivr, each file pinned to a version and an SRI hash.

[`learn.test.cjs`](learn.test.cjs) checks that undoing those three changes gives revision k4 byte for byte, that the six sketch states in it are `guide/state-0.js` to `guide/state-5.js` byte for byte, that it loads only the pinned files, each with its SRI hash, that `MANIFEST.json` lists it with its byte length and sha256, that the root page and `learn.html` link to each other, and that it says nothing that only made sense in a chat.

## Local Verification & Build

Requires **Node.js >= 22** (zero `npm install` needed).

```bash
npm test       # Built-in Node unit & PyTorch parity tests (*.test.cjs)
npm run build  # Emit dist/: index.html, learn.html, portable.html, weights/*.js and MANIFEST.json
just check     # Full gate: npm test + npm run build + zizmor + gitleaks
just train-jepa  # Retrain JEPA-Nano and print the held-out probe (needs uv; not part of the gate)
```

## Governance & License

- **License:** [MIT](LICENSE)
- **SPDX-OSI Upstreams:** [UPSTREAM.md](UPSTREAM.md) and [upstream-map.toml](upstream-map.toml)
- **CI/CD:** SHA-pinned GitHub Pages workflow ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)) hardened with `step-security/harden-runner` and least-privilege job permissions.
