/*
 * ouroboros-models.js — Zero-Dependency Deterministic 5-Species Real-Math Engine
 * NYU ITP ICM Week 13 Final — Ouroboros Glass-Box Studio (Dec 2026)
 *
 * UMD module exposing `window.OuroborosModels` in browsers and `module.exports` in Node.
 * Deterministic Mulberry32 PRNG (seed 2026), zero dynamic code execution, zero prototype pollution.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.OuroborosModels = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  // =========================================================================
  // 1. CANONICAL PUBLIC-DOMAIN / ORIGINAL CORPORA & PRESETS
  // =========================================================================
  const CORPORA = Object.freeze({
    basho: [
      "ancient pond silent water where the emerald frog leaps into stillness",
      "sound of water ripples beneath cedar shadow and evening mist",
      "autumn wind carries a single crimson maple leaf across the stone path",
      "cicada shell clings to moss stone under the crescent moon",
      "temple bell fades through mountain mist into quiet river reeds",
      "silver dew rests on bamboo leaf beside a flickering lantern flame",
      "crane wing cuts the drifting cloud above the winter rain",
      "through the still pond the frog leaps and mountain mist drifts",
      "by the stone path a crimson leaf falls in the quiet wind",
      "under the evening star the temple bell echoes across silent water",
      "lantern flame warms the moss stone while silver dew gathers on bamboo",
      "drifting cloud hides the crescent moon above the ancient cedar shadow",
      "quiet river carries winter rain and a single cicada shell into stillness"
    ].join(" "),
    america: [
      "o beautiful for spacious skies for amber waves of grain",
      "for purple mountain majesties above the fruited plain",
      "america america god shed his grace on thee",
      "and crown thy good with brotherhood from sea to shining sea",
      "o beautiful for pilgrim feet whose stern impassioned stress",
      "a thoroughfare for freedom beat across the wilderness",
      "america america god mend thine every flaw",
      "confirm thy soul in self control thy liberty in law",
      "o beautiful for heroes proved in liberating strife",
      "who more than self their country loved and mercy more than life",
      "america america may god thy gold refine",
      "till all success be nobleness and every gain divine",
      "o beautiful for patriot dream that sees beyond the years",
      "thine alabaster cities gleam undimmed by human tears"
    ].join(" "),
    cosmos: [
      "ancient light breaks free across the dark expanse after recombination",
      "a faint thermal echo drifts through silent vacuum toward distant stars",
      "the horizon problem asks how separated skies share one hidden symmetry",
      "primordial ember cools inside expanding fabric at the speed of light",
      "causal cones never touch yet temperature ripples match across the void",
      "photons wander past cosmic dusk carrying memory of the earliest flare",
      "through the dark expanse the thermal echo fades into quiet equilibrium",
      "distant stars ignite where subtle ripples gather inside the expanding fabric",
      "across the void a causal cone traces ancient light to primordial ember",
      "hidden symmetry binds the horizon problem beneath cosmic dusk and silent vacuum",
      "memory of the earliest flare shines through recombination toward distant stars"
    ].join(" ")
  });

  const BASELINE_CFG = Object.freeze({
    CORPUS: "basho",
    HUMAN_MIX: 0.00,
    ORDER: 1,
    TEMP: 0.45,
    TAIL_FLOOR: 0.00
  });

  const PRESETS = Object.freeze([
    {
      id: "baseline",
      chip: "0 · Baseline",
      kind: "BASELINE",
      title: "Ungrounded Autophagy (Collapse)",
      editLine: "Baseline: basho · mix=0.00 · order=1 · temp=0.45 · tail=0.00",
      cfg: { CORPUS: "basho", HUMAN_MIX: 0.00, ORDER: 1, TEMP: 0.45, TAIL_FLOOR: 0.00 },
      targetGen: 8,
      cue: "Watch the outer teal halo first: rare Basho words vanish by Gen 4. By Gen 8, 87% of vocabulary is gone and the model loops on one cliché forever.",
      why: "Reproduces Shumailov's Model Collapse live: closed-loop self-training erases the long tail while head tokens swallow the orbit."
    },
    {
      id: "edit1",
      chip: "1 · [DATA] Corpus",
      kind: "DATA",
      title: "Edit 1: Swap Source Corpus",
      before: 'const CORPUS = "basho";',
      after: 'const CORPUS = "america";',
      editLine: 'CORPUS: "basho" -> "america"',
      cfg: { CORPUS: "america", HUMAN_MIX: 0.00, ORDER: 1, TEMP: 0.45, TAIL_FLOOR: 0.00 },
      targetGen: 8,
      cue: "Swapping to America the Beautiful makes collapse even sharper: by Gen 8 it plunges to 3% vocabulary—repeating 'shining sea to shining sea'—proving collapse is structural, not poetic.",
      why: "Shows that changing training data shifts the attractor cliché ('shining sea') without escaping autophagy."
    },
    {
      id: "edit2",
      chip: "2 · [DATA] Human Mix",
      kind: "DATA",
      title: "Edit 2: Inject 25% Fresh Human Text",
      before: "const HUMAN_MIX = 0.00;",
      after: "const HUMAN_MIX = 0.25;",
      editLine: "HUMAN_MIX: 0.00 -> 0.25 (Escape Hatch 2)",
      cfg: { CORPUS: "basho", HUMAN_MIX: 0.25, ORDER: 1, TEMP: 0.45, TAIL_FLOOR: 0.00 },
      targetGen: 8,
      cue: "Adding 25% fresh human grounding activates Escape Hatch 2: six burnished-gold provenance rays anchor the outer ring and Gen 8 vocabulary rebounds from 13% to 56%.",
      why: "Proves why authentic human provenance accumulation arrests recursive decay (Gerstgrasser / Dohmatob)."
    },
    {
      id: "edit3",
      chip: "3 · [LOGIC] Order=2",
      kind: "LOGIC",
      title: "Edit 3: Raise Context Order",
      before: "const ORDER = 1;",
      after: "const ORDER = 2;",
      editLine: "ORDER: 1 -> 2 (Bigram / 2-Hop Context)",
      cfg: { CORPUS: "basho", HUMAN_MIX: 0.00, ORDER: 2, TEMP: 0.45, TAIL_FLOOR: 0.00 },
      targetGen: 8,
      cue: "Notice the fluency trap! Bigram context makes the Gen 8 poem read smoothly—yet vocabulary is still only 21%. Surface fluency hides silent memorization collapse.",
      why: "Exposes the fluency illusion: higher-order context generates grammatical phrases while quietly losing ~79% of diversity."
    },
    {
      id: "edit4",
      chip: "4 · [LOGIC] Temp=1.15",
      kind: "LOGIC",
      title: "Edit 4: Raise Sampling Temperature",
      before: "const TEMP = 0.45;",
      after: "const TEMP = 1.15;",
      editLine: "TEMP: 0.45 -> 1.15 (Sampling Heat)",
      cfg: { CORPUS: "basho", HUMAN_MIX: 0.00, ORDER: 1, TEMP: 1.15, TAIL_FLOOR: 0.00 },
      targetGen: 8,
      cue: "Raising temperature breaks greedy modal lock-in at Gen 4 (40% vocab), yet without grounding it still erodes to 29% by Gen 8. Randomness delays collapse; it cannot cure it.",
      why: "Demonstrates why naive sampling heat buys temporary dispersion without stopping eventual tail drift."
    },
    {
      id: "edit5",
      chip: "5 · [LOGIC] Glass-Box",
      kind: "LOGIC",
      title: "Edit 5: Ignite White-Box Tail Gate",
      before: "const TAIL_FLOOR = 0.00;",
      after: "const TAIL_FLOOR = 0.15;",
      editLine: "TAIL_FLOOR: 0.00 -> 0.15 (Escape Hatch 4)",
      cfg: { CORPUS: "basho", HUMAN_MIX: 0.00, ORDER: 1, TEMP: 0.45, TAIL_FLOOR: 0.15 },
      targetGen: 8,
      cue: "Flipping TAIL_FLOOR to 0.15 ignites the emerald Glass-Box Interpretability Prism: it monitors endangered rare words and refracts them back into orbit—68% vocab and 67% rare tail survive.",
      why: "Bridges Mimi's Markov lesson to 2026 White-Box Interpretability-Gated RSI: inspecting internal tail depletion halts collapse pre-commit."
    },
    {
      id: "rescue",
      chip: "★ Full Rescue",
      kind: "RESCUE",
      title: "Full Defense-in-Depth (Hatches 2 + 4)",
      before: "HUMAN_MIX=0, ORDER=1, TEMP=0.45, TAIL_FLOOR=0",
      after: "HUMAN_MIX=0.25, ORDER=2, TEMP=0.85, TAIL_FLOOR=0.15",
      editLine: "Combined: mix=0.25 · order=2 · temp=0.85 · tail=0.15",
      cfg: { CORPUS: "basho", HUMAN_MIX: 0.25, ORDER: 2, TEMP: 0.85, TAIL_FLOOR: 0.15 },
      targetGen: 8,
      cue: "Combining human provenance, bigram structure, balanced temperature, and the Glass-Box Prism preserves 85% of the entire poetic universe through Gen 10.",
      why: "Illustrates the 2026 defense-in-depth thesis: provenance + structure + white-box gating sustain open-ended creativity."
    }
  ]);

  const SPECIES_META = Object.freeze([
    {
      id: "markov",
      index: 1,
      shortName: "Markov n-Gram",
      name: "Symbolic Autoregressive n-Gram",
      paradigm: "Explicit Count-Table Autoregression",
      collapseMode: "Tail Truncation & Modal Cliché Loop (Shumailov 2024)",
      rescueMechanism: "Human provenance accumulation (H2) + white-box tail refraction prism (H4)",
      realWeightNote: "Exact empirical unigram/bigram transition counts — 100% transparent symbolic weights in browser.",
      vizKind: "orbital-markov",
      keyMetricLabel: "Modal Core Share",
      keyMetricKey: "modalSharePct",
      repos: [
        { full_name: "processing/p5.js", url: "https://github.com/processing/p5.js", spdx: "LGPL-2.1", role: "Browser creative-coding canvas runtime" },
        { full_name: "interpretml/interpret", url: "https://github.com/interpretml/interpret", spdx: "MIT", role: "Glass-box explainable model paradigm" },
        { full_name: "stanfordnlp/dspy", url: "https://github.com/stanfordnlp/dspy", spdx: "MIT", role: "Declarative symbolic LM program compilation" }
      ]
    },
    {
      id: "embedding-rag",
      index: 2,
      shortName: "Embedding RAG",
      name: "16-D Distributional Embeddings + Self-RAG Bank",
      paradigm: "Frozen Vectors + Non-Parametric Retrieval Memory",
      collapseMode: "Self-Authored RAG Echo Collapse — ZERO weight updates (Druck & Smith Aug 2026)",
      rescueMechanism: "Provenance-tagged human chunks (H2) + novelty-gated MMR centroid repulsion (H4)",
      realWeightNote: "Real 16-D co-occurrence + random-indexing vectors projected via 2D power-iteration PCA; swappable with opt-in Xenova/all-MiniLM-L6-v2 (384-D WASM).",
      vizKind: "embedding-cloud",
      keyMetricLabel: "Self-RAG Share",
      keyMetricKey: "selfRetrievalSharePct",
      repos: [
        { full_name: "huggingface/transformers.js", url: "https://github.com/huggingface/transformers.js", spdx: "Apache-2.0", role: "Opt-in in-browser ONNX WASM/WebGPU embeddings" },
        { full_name: "infiniflow/ragflow", url: "https://github.com/infiniflow/ragflow", spdx: "Apache-2.0", role: "Agent-native RAG & context infrastructure" },
        { full_name: "xerj-org/xerj", url: "https://github.com/xerj-org/xerj", spdx: "Apache-2.0", role: "Local hybrid BM25 + vector MCP search" },
        { full_name: "VectifyAI/PageIndex", url: "https://github.com/VectifyAI/PageIndex", spdx: "MIT", role: "Vectorless hierarchical tree RAG avoiding echo clusters" },
        { full_name: "OSU-NLP-Group/HippoRAG", url: "https://github.com/OSU-NLP-Group/HippoRAG", spdx: "MIT", role: "Hippocampal graph + Personalized PageRank memory" }
      ]
    },
    {
      id: "attention-weights",
      index: 3,
      shortName: "Attention Weights",
      name: "Tiny Multi-Head Self-Attention (d=8, 2 Heads, Real SGD)",
      paradigm: "Parametric Neural Self-Attention with Backprop",
      collapseMode: "Attention-Sink Mass Concentration & Head Entropy Collapse",
      rescueMechanism: "Human gradient batches (H2) + key-norm damping & tail replay (H4) + live head/token ablation",
      realWeightNote: "Genuine W_Q, W_K, W_V, W_O, W_U Float64 matrices updated by real analytical SGD cross-entropy backprop per generation; mirrors TransformerLens locally.",
      vizKind: "attention-heatmap",
      keyMetricLabel: "Sink Concentration",
      keyMetricKey: "sinkConcentrationPct",
      repos: [
        { full_name: "TransformerLensOrg/TransformerLens", url: "https://github.com/TransformerLensOrg/TransformerLens", spdx: "MIT", role: "Local activation caching, head ablation & circuit probing" },
        { full_name: "ndif-team/nnsight", url: "https://github.com/ndif-team/nnsight", spdx: "MIT", role: "Deferred activation tracing & causal intervention" },
        { full_name: "LMCache/LMCache", url: "https://github.com/LMCache/LMCache", spdx: "Apache-2.0", role: "KV-cache prefix reuse & attention-sink serving" },
        { full_name: "marimo-team/marimo", url: "https://github.com/marimo-team/marimo", spdx: "Apache-2.0", role: "Local 127.0.0.1 reactive notebooks for real weight probes" }
      ]
    },
    {
      id: "text-diffusion",
      index: 4,
      shortName: "Text Diffusion",
      name: "Discrete Masked Text Diffusion Denoiser (T=6)",
      paradigm: "Bidirectional Iterative Confidence Unmasking (MDLM/LLaDA)",
      collapseMode: "Mode-Averaging Grey Blur & Contextual Specificity Loss",
      rescueMechanism: "Fresh human bidirectional kernels (H2) + entropy-bounded rare-tail unmask guidance (H4)",
      realWeightNote: "Real 6-step absorbing-state [MASK] -> token confidence unmasking using bidirectional left/right & positional posteriors (DLM-Scope ICML 2026).",
      vizKind: "diffusion-unmask",
      keyMetricLabel: "Grey-Blur Score",
      keyMetricKey: "greyBlurPct",
      repos: [
        { full_name: "sgl-project/sglang", url: "https://github.com/sgl-project/sglang", spdx: "Apache-2.0", role: "High-throughput LLM & diffusion model serving" },
        { full_name: "unslothai/unsloth", url: "https://github.com/unslothai/unsloth", spdx: "Apache-2.0", role: "Local LLM & diffusion fine-tuning runtime" },
        { full_name: "facebookresearch/vjepa2", url: "https://github.com/facebookresearch/vjepa2", spdx: "MIT", role: "Masked latent predictive modeling avoiding surface blur" },
        { full_name: "decoderesearch/circuit-tracer", url: "https://github.com/decoderesearch/circuit-tracer", spdx: "MIT", role: "Cross-layer transcoder & attribution tracing" }
      ]
    },
    {
      id: "sae-titans",
      index: 5,
      shortName: "SAE + Titans",
      name: "White-Box Sparse Autoencoder + Titans Surprise Gate",
      paradigm: "Top-K Monosemantic SAE + Test-Time Fast-Weight Memory",
      collapseMode: "Semantic Feature Death / Cliché-Echo Dominance & Surprise Starvation",
      rescueMechanism: "Human provenance refresh (H2) + S(w)=-log2 p(w) Titans write gate rejecting self-echoes (H4)",
      realWeightNote: "Real Top-K (K=2) 6-concept sparse dictionary decomposition + Titans surprise-gated fast-weight updates; pairs locally with SAELens + Gemma Scope 2.",
      vizKind: "sae-titans",
      keyMetricLabel: "Write-Gate Accept",
      keyMetricKey: "writeGateAcceptPct",
      repos: [
        { full_name: "decoderesearch/SAELens", url: "https://github.com/decoderesearch/SAELens", spdx: "MIT", role: "Sparse Autoencoder training & Gemma Scope 2 loader" },
        { full_name: "hijohnnylin/neuronpedia", url: "https://github.com/hijohnnylin/neuronpedia", spdx: "Apache-2.0", role: "Interactive SAE feature explorer & steering workbench" },
        { full_name: "letta-ai/letta", url: "https://github.com/letta-ai/letta", spdx: "Apache-2.0", role: "Stateful agent memory blocks & Sleep-Time Compute" },
        { full_name: "getzep/graphiti", url: "https://github.com/getzep/graphiti", spdx: "Apache-2.0", role: "Bi-temporal knowledge graphs superseding stale echoes" },
        { full_name: "Graphify-Labs/graphify", url: "https://github.com/Graphify-Labs/graphify", spdx: "Apache-2.0", role: "Deterministic AST knowledge graph grounding" }
      ]
    }
  ]);

  const SPECIES_IDS = Object.freeze(SPECIES_META.map((s) => s.id));

  // =========================================================================
  // 2. CORE DETERMINISTIC UTILITIES (ZERO PROTOTYPE POLLUTION)
  // =========================================================================
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function tokenize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  }

  function countMap(tokens) {
    const m = Object.create(null);
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i];
      m[w] = (m[w] || 0) + 1;
    }
    return m;
  }

  function computeEntropy(counts, total) {
    if (!total) return 0;
    let h = 0;
    for (const k in counts) {
      const p = counts[k] / total;
      if (p > 0) h -= p * Math.log2(p);
    }
    return h;
  }

  function buildTransitions(tokens, order, ablatedSet) {
    const uni = Object.create(null);
    const bi = Object.create(null);
    const len = tokens.length;
    if (!len) return { uni, bi };
    for (let i = 0; i < len; i++) {
      const w1 = tokens[i];
      const w2 = tokens[(i + 1) % len];
      const w3 = tokens[(i + 2) % len];
      if (!ablatedSet || !ablatedSet.has(w2)) {
        if (!uni[w1]) uni[w1] = Object.create(null);
        uni[w1][w2] = (uni[w1][w2] || 0) + 1;
      }
      if (order === 2 && (!ablatedSet || !ablatedSet.has(w3))) {
        const k = w1 + "\0" + w2;
        if (!bi[k]) bi[k] = Object.create(null);
        bi[k][w3] = (bi[k][w3] || 0) + 1;
      }
    }
    return { uni, bi };
  }

  function sampleWeighted(dist, temp, rng) {
    const keys = Object.keys(dist);
    if (!keys.length) return null;
    const invT = 1 / Math.max(0.15, temp);
    let sum = 0;
    const ws = new Array(keys.length);
    for (let i = 0; i < keys.length; i++) {
      const w = Math.pow(dist[keys[i]], invT);
      ws[i] = w;
      sum += w;
    }
    if (!Number.isFinite(sum) || sum <= 0) return keys[0];
    let r = rng() * sum;
    for (let i = 0; i < keys.length; i++) {
      r -= ws[i];
      if (r <= 0) return keys[i];
    }
    return keys[keys.length - 1];
  }

  function sampleFromProbs(items, probs, rng) {
    let sum = 0;
    for (let i = 0; i < probs.length; i++) sum += probs[i];
    if (!Number.isFinite(sum) || sum <= 0) return items[0];
    let r = rng() * sum;
    for (let i = 0; i < probs.length; i++) {
      r -= probs[i];
      if (r <= 0) return items[i];
    }
    return items[items.length - 1];
  }

  function softmaxArray(logits, temp) {
    const t = Math.max(0.1, temp);
    let maxV = -Infinity;
    for (let i = 0; i < logits.length; i++) {
      const v = logits[i] / t;
      if (v > maxV) maxV = v;
    }
    const out = new Float64Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      const e = Math.exp(logits[i] / t - maxV);
      out[i] = e;
      sum += e;
    }
    if (sum > 0) {
      for (let i = 0; i < out.length; i++) out[i] /= sum;
    }
    return out;
  }

  function normalizeConfig(raw) {
    const c = raw || {};
    const corpusCandidate = typeof c.CORPUS === "string" ? c.CORPUS.toLowerCase() : BASELINE_CFG.CORPUS;
    const CORPUS = Object.prototype.hasOwnProperty.call(CORPORA, corpusCandidate) ? corpusCandidate : BASELINE_CFG.CORPUS;
    const hm = Number.isFinite(Number(c.HUMAN_MIX)) ? Number(c.HUMAN_MIX) : BASELINE_CFG.HUMAN_MIX;
    const HUMAN_MIX = Math.max(0, Math.min(0.6, hm));
    const ORDER = Number(c.ORDER) >= 2 ? 2 : 1;
    const tp = Number.isFinite(Number(c.TEMP)) ? Number(c.TEMP) : BASELINE_CFG.TEMP;
    const TEMP = Math.max(0.2, Math.min(2.0, tp));
    const tf = Number.isFinite(Number(c.TAIL_FLOOR)) ? Number(c.TAIL_FLOOR) : BASELINE_CFG.TAIL_FLOOR;
    const TAIL_FLOOR = Math.max(0, Math.min(0.4, tf));
    return { CORPUS, HUMAN_MIX, ORDER, TEMP, TAIL_FLOOR };
  }

  function toSet(input) {
    if (!input) return null;
    if (input instanceof Set) return input.size > 0 ? input : null;
    if (Array.isArray(input) && input.length > 0) return new Set(input);
    return null;
  }

  function normalizeOptions(options) {
    if (!options) return { ablatedSet: null, anchoredSet: null, ablatedHead: null, customEmbeddings: null };
    const ablatedSet = toSet(options.ablatedSet || options.ablated);
    const anchoredSet = toSet(options.anchoredSet || options.anchored);
    const h = options.ablatedHead;
    const ablatedHead = (h === 0 || h === 1) ? h : null;
    const customEmbeddings = options.customEmbeddings && typeof options.customEmbeddings === "object"
      ? options.customEmbeddings
      : null;
    return { ablatedSet, anchoredSet, ablatedHead, customEmbeddings };
  }

  function prepareCorpus(cfg, ablatedSet) {
    const corpusKey = Object.prototype.hasOwnProperty.call(CORPORA, cfg.CORPUS) ? cfg.CORPUS : "basho";
    const baseTokens = tokenize(CORPORA[corpusKey]);
    const baseCounts = countMap(baseTokens);
    const baseVocab = Object.keys(baseCounts);
    const wordToId = Object.create(null);
    for (let i = 0; i < baseVocab.length; i++) wordToId[baseVocab[i]] = i;
    const tailList = baseVocab.filter((w) => baseCounts[w] <= 2);
    const tailSet = new Set(tailList);
    const basePositions = Object.create(null);
    for (let i = 0; i < baseTokens.length; i++) {
      const w = baseTokens[i];
      if (!basePositions[w]) basePositions[w] = [];
      basePositions[w].push(i);
    }
    let startTokens = baseTokens.slice();
    if (ablatedSet && ablatedSet.size > 0) {
      const filtered = startTokens.filter((w) => !ablatedSet.has(w));
      if (filtered.length >= 4) startTokens = filtered;
    }
    return { corpusKey, baseTokens, baseCounts, baseVocab, wordToId, tailList, tailSet, basePositions, startTokens };
  }

  function buildCommonGenRecord(g, cur, prep, cfg, ablatedSet, pendingRescued, viz) {
    const counts = countMap(cur);
    const uniq = Object.keys(counts).length;
    const tailAlive = prep.tailList.filter((w) => counts[w] > 0).length;
    const { uni, bi } = buildTransitions(cur, cfg.ORDER, ablatedSet);
    const sortedCounts = Object.keys(counts)
      .map((w) => ({ w, c: counts[w] }))
      .sort((a, b) => b.c - a.c || a.w.localeCompare(b.w));
    const topWords = new Set(sortedCounts.slice(0, 4).map((x) => x.w));
    return {
      g,
      tokens: cur.slice(),
      counts,
      uni,
      bi,
      uniqueCount: uniq,
      vocabPct: Math.round((uniq / Math.max(1, prep.baseVocab.length)) * 100),
      tailPct: Math.round((tailAlive / Math.max(1, prep.tailList.length)) * 100),
      entropy: Number(computeEntropy(counts, cur.length).toFixed(2)),
      sampleTokens: cur.slice(0, 18),
      sample: cur.slice(0, 16).join(" "),
      rescued: new Set(pendingRescued),
      topWords,
      viz
    };
  }

  // Vector helpers (Float64Array, length D)
  function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  function l2Norm(a) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * a[i];
    return Math.sqrt(s);
  }

  function normalizeVec(a) {
    const n = l2Norm(a);
    const out = new Float64Array(a.length);
    if (n > 1e-12) {
      for (let i = 0; i < a.length; i++) out[i] = a[i] / n;
    }
    return out;
  }

  function buildDistributionalEmbeddings(prep, dim, seed) {
    const rng = mulberry32(seed);
    const V = prep.baseVocab.length;
    const randIndex = new Array(V);
    for (let i = 0; i < V; i++) {
      const r = new Float64Array(dim);
      for (let d = 0; d < dim; d++) {
        // Zero-mean deterministic projection vector
        r[d] = (rng() * 2 - 1);
      }
      randIndex[i] = normalizeVec(r);
    }

    const emb = new Array(V);
    for (let i = 0; i < V; i++) {
      const v = new Float64Array(dim);
      for (let d = 0; d < dim; d++) v[d] = 0.35 * randIndex[i][d];
      emb[i] = v;
    }

    const toks = prep.baseTokens;
    const L = toks.length;
    for (let i = 0; i < L; i++) {
      const wid = prep.wordToId[toks[i]];
      const target = emb[wid];
      const offsets = [-2, -1, 1, 2];
      const weights = [0.5, 1.0, 1.0, 0.5];
      for (let k = 0; k < offsets.length; k++) {
        const nid = prep.wordToId[toks[(i + offsets[k] + L) % L]];
        const rv = randIndex[nid];
        const w = weights[k];
        for (let d = 0; d < dim; d++) target[d] += w * rv[d];
      }
    }

    for (let i = 0; i < V; i++) emb[i] = normalizeVec(emb[i]);
    return emb;
  }

  function computeTop2PCA(vectors, dim) {
    const n = vectors.length;
    const mean = new Float64Array(dim);
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < dim; d++) mean[d] += vectors[i][d];
    }
    for (let d = 0; d < dim; d++) mean[d] /= Math.max(1, n);

    const init1 = new Float64Array(dim);
    const init2 = new Float64Array(dim);
    for (let d = 0; d < dim; d++) {
      init1[d] = Math.cos(d * 1.13 + 0.4);
      init2[d] = Math.sin(d * 1.71 + 0.9);
    }

    let pc1;
    let pc2;

    if (dim > 32) {
      // Fast O(n*d) matrix-free power iteration for high-D pretrained vectors (e.g., 384-D MiniLM)
      const centeredRows = new Array(n);
      for (let i = 0; i < n; i++) {
        const row = new Float64Array(dim);
        for (let d = 0; d < dim; d++) row[d] = vectors[i][d] - mean[d];
        centeredRows[i] = row;
      }
      function covMul(v, deflateVec, deflateEig) {
        const out = new Float64Array(dim);
        const invN = 1 / Math.max(1, n);
        for (let i = 0; i < n; i++) {
          const row = centeredRows[i];
          const coeff = dot(row, v) * invN;
          for (let d = 0; d < dim; d++) out[d] += coeff * row[d];
        }
        if (deflateVec && deflateEig > 0) {
          const proj = dot(deflateVec, v) * deflateEig;
          for (let d = 0; d < dim; d++) out[d] -= proj * deflateVec[d];
        }
        return out;
      }
      let v1 = normalizeVec(init1);
      for (let it = 0; it < 24; it++) v1 = normalizeVec(covMul(v1, null, 0));
      const eig1 = dot(v1, covMul(v1, null, 0));
      let v2 = normalizeVec(init2);
      for (let it = 0; it < 24; it++) v2 = normalizeVec(covMul(v2, v1, eig1));
      const p12 = dot(v2, v1);
      const orth = new Float64Array(dim);
      for (let d = 0; d < dim; d++) orth[d] = v2[d] - p12 * v1[d];
      pc1 = v1;
      pc2 = normalizeVec(orth);
    } else {
      // Exact covariance matrix C (dim x dim) for built-in 16-D embeddings
      const C = new Float64Array(dim * dim);
      for (let i = 0; i < n; i++) {
        for (let a = 0; a < dim; a++) {
          const da = vectors[i][a] - mean[a];
          for (let b = 0; b < dim; b++) {
            C[a * dim + b] += da * (vectors[i][b] - mean[b]);
          }
        }
      }
      for (let k = 0; k < C.length; k++) C[k] /= Math.max(1, n);

      function powerIter(mat, initVec) {
        let v = normalizeVec(initVec);
        for (let it = 0; it < 24; it++) {
          const next = new Float64Array(dim);
          for (let a = 0; a < dim; a++) {
            let sum = 0;
            for (let b = 0; b < dim; b++) sum += mat[a * dim + b] * v[b];
            next[a] = sum;
          }
          v = normalizeVec(next);
        }
        let eig = 0;
        for (let a = 0; a < dim; a++) {
          let rowSum = 0;
          for (let b = 0; b < dim; b++) rowSum += mat[a * dim + b] * v[b];
          eig += v[a] * rowSum;
        }
        return { vec: v, eig };
      }

      const p1 = powerIter(C, init1);
      const C2 = new Float64Array(C);
      for (let a = 0; a < dim; a++) {
        for (let b = 0; b < dim; b++) {
          C2[a * dim + b] -= p1.eig * p1.vec[a] * p1.vec[b];
        }
      }
      const p2raw = powerIter(C2, init2);
      const proj = dot(p2raw.vec, p1.vec);
      const p2vec = new Float64Array(dim);
      for (let d = 0; d < dim; d++) p2vec[d] = p2raw.vec[d] - proj * p1.vec[d];
      pc1 = p1.vec;
      pc2 = normalizeVec(p2vec);
    }

    let maxAbs = 1e-6;
    for (let i = 0; i < n; i++) {
      const centered = new Float64Array(dim);
      for (let d = 0; d < dim; d++) centered[d] = vectors[i][d] - mean[d];
      const x = Math.abs(dot(centered, pc1));
      const y = Math.abs(dot(centered, pc2));
      if (x > maxAbs) maxAbs = x;
      if (y > maxAbs) maxAbs = y;
    }

    return { mean, pc1, pc2, scale: maxAbs };
  }

  const EMBEDDING_CACHE = Object.create(null);
  function getDistributionalEmbeddings(prep, dim, seed) {
    const key = prep.corpusKey + ":" + dim + ":" + seed;
    if (!EMBEDDING_CACHE[key]) {
      EMBEDDING_CACHE[key] = buildDistributionalEmbeddings(prep, dim, seed);
    }
    return EMBEDDING_CACHE[key];
  }

  const PCA_CACHE = Object.create(null);
  function getTop2PCA(corpusKey, vectors, dim, seed) {
    const key = corpusKey + ":" + dim + ":" + seed;
    if (!PCA_CACHE[key]) {
      PCA_CACHE[key] = computeTop2PCA(vectors, dim);
    }
    return PCA_CACHE[key];
  }

  function project2D(vec, pca) {
    const dim = pca.mean.length;
    let x = 0;
    let y = 0;
    for (let d = 0; d < dim; d++) {
      const c = vec[d] - pca.mean[d];
      x += c * pca.pc1[d];
      y += c * pca.pc2[d];
    }
    const s = Math.max(1e-6, pca.scale);
    return {
      x: Number(Math.max(-1.25, Math.min(1.25, x / s)).toFixed(4)),
      y: Number(Math.max(-1.25, Math.min(1.25, y / s)).toFixed(4))
    };
  }

  // =========================================================================
  // 3. SPECIES 1: SYMBOLIC AUTOREGRESSIVE MARKOV N-GRAM
  // =========================================================================
  function runMarkov(cfg, opts) {
    const prep = prepareCorpus(cfg, opts.ablatedSet);
    const ablatedSet = opts.ablatedSet;
    const anchoredSet = opts.anchoredSet;
    let cur = prep.startTokens.slice();
    const generations = [];
    let pendingRescued = new Set();

    for (let g = 0; g <= 10; g++) {
      const counts = countMap(cur);
      const { uni } = buildTransitions(cur, cfg.ORDER, ablatedSet);
      const sortedCounts = Object.keys(counts)
        .map((w) => ({ w, c: counts[w] }))
        .sort((a, b) => b.c - a.c || a.w.localeCompare(b.w));
      let top4Mass = 0;
      for (let i = 0; i < Math.min(4, sortedCounts.length); i++) top4Mass += sortedCounts[i].c;
      const modalSharePct = Math.round((top4Mass / Math.max(1, cur.length)) * 100);

      const loops = [];
      for (const from in uni) {
        const dest = uni[from];
        let rowTotal = 0;
        for (const to in dest) rowTotal += dest[to];
        for (const to in dest) {
          loops.push({ from, to, count: dest[to], prob: Number((dest[to] / Math.max(1, rowTotal)).toFixed(2)) });
        }
      }
      loops.sort((a, b) => b.count - a.count || b.prob - a.prob || a.from.localeCompare(b.from));

      const viz = {
        kind: "orbital-markov",
        modalSharePct,
        order: cfg.ORDER,
        temp: cfg.TEMP,
        topLoops: loops.slice(0, 4)
      };

      generations.push(buildCommonGenRecord(g, cur, prep, cfg, ablatedSet, pendingRescued, viz));
      if (g === 10) break;

      // Exact Mulberry32 stream preserved from canonical Ouroboros Markov engine
      const rng = mulberry32(2026 + g * 131);
      const { bi } = buildTransitions(cur, cfg.ORDER, ablatedSet);
      const targetLen = prep.baseTokens.length;
      const synthLen = Math.max(4, Math.round(targetLen * (1 - cfg.HUMAN_MIX)));
      const humanLen = Math.max(0, targetLen - synthLen);
      const next = [];
      const rescuedNow = new Set();

      const startIdx = Math.floor(rng() * Math.max(1, cur.length - 2));
      next.push(cur[startIdx]);
      if (cfg.ORDER === 2 && synthLen > 1) {
        next.push(cur[(startIdx + 1) % cur.length]);
      }

      while (next.length < synthLen) {
        if (cfg.TAIL_FLOOR > 0 && rng() < cfg.TAIL_FLOOR) {
          const endangered = prep.tailList.filter((w) => (counts[w] || 0) <= 1 && (!ablatedSet || !ablatedSet.has(w)));
          const pool = endangered.length ? endangered : prep.tailList.filter((w) => !ablatedSet || !ablatedSet.has(w));
          if (pool.length) {
            const pick = pool[Math.floor(rng() * pool.length)];
            const occ = prep.basePositions[pick];
            const idx = occ[Math.floor(rng() * occ.length)];
            rescuedNow.add(pick);
            for (let k = 0; k < 3 && next.length < synthLen; k++) {
              const candidate = prep.baseTokens[(idx + k) % prep.baseTokens.length];
              if (!ablatedSet || !ablatedSet.has(candidate)) next.push(candidate);
            }
            continue;
          }
        }
        const w1 = next[next.length - 1];
        let dist = null;
        if (cfg.ORDER === 2 && next.length >= 2) {
          dist = bi[next[next.length - 2] + "\0" + w1];
        }
        if (!dist) dist = uni[w1];
        const picked = dist ? sampleWeighted(dist, cfg.TEMP, rng) : null;
        next.push(picked || cur[Math.floor(rng() * cur.length)]);
      }

      if (humanLen > 0) {
        const hStart = Math.floor(rng() * prep.baseTokens.length);
        for (let i = 0; i < humanLen; i++) {
          const candidate = prep.baseTokens[(hStart + i) % prep.baseTokens.length];
          if (!ablatedSet || !ablatedSet.has(candidate)) next.push(candidate);
        }
      }

      if (anchoredSet && anchoredSet.size > 0) {
        anchoredSet.forEach((w) => {
          if (prep.basePositions[w] && (!ablatedSet || !ablatedSet.has(w))) {
            const idx = prep.basePositions[w][0];
            next.push(w);
            next.push(prep.baseTokens[(idx + 1) % prep.baseTokens.length]);
            rescuedNow.add(w);
          }
        });
      }

      pendingRescued = rescuedNow;
      cur = next;
    }

    return {
      speciesId: "markov",
      meta: SPECIES_META[0],
      cfg,
      corpusKey: prep.corpusKey,
      baseTokens: prep.baseTokens.slice(),
      baseVocab: prep.baseVocab.slice(),
      baseCounts: prep.baseCounts,
      tailSet: prep.tailSet,
      generations
    };
  }

  // =========================================================================
  // 4. SPECIES 2: 16-D DISTRIBUTIONAL EMBEDDINGS + SELF-AUTHORED RAG BANK
  // =========================================================================
  function runEmbeddingRag(cfg, opts) {
    const CHUNK_LEN = 8;
    const prep = prepareCorpus(cfg, opts.ablatedSet);
    const ablatedSet = opts.ablatedSet;
    const anchoredSet = opts.anchoredSet;
    let DIM = 16;
    let wordEmb = null;
    let pca = null;
    let embeddingSource = "16-D Distributional (Built-in)";

    const custom = opts.customEmbeddings;
    if (custom && custom.vectors && Number.isInteger(custom.dim) && custom.dim >= 8) {
      let covered = 0;
      const arr = new Array(prep.baseVocab.length);
      for (let i = 0; i < prep.baseVocab.length; i++) {
        const w = prep.baseVocab[i];
        const raw = custom.vectors[w];
        if (raw && raw.length === custom.dim) {
          const fv = new Float64Array(custom.dim);
          for (let d = 0; d < custom.dim; d++) fv[d] = Number(raw[d]) || 0;
          arr[i] = normalizeVec(fv);
          covered++;
        }
      }
      if (covered === prep.baseVocab.length) {
        DIM = custom.dim;
        wordEmb = arr;
        pca = computeTop2PCA(wordEmb, DIM);
        embeddingSource = String(custom.label || (DIM + "-D Pretrained"));
      }
    }
    if (!wordEmb) {
      wordEmb = getDistributionalEmbeddings(prep, DIM, 202602);
      pca = getTop2PCA(prep.corpusKey, wordEmb, DIM, 202602);
    }

    function embedTokens(toks) {
      const v = new Float64Array(DIM);
      let used = 0;
      for (let i = 0; i < toks.length; i++) {
        const id = prep.wordToId[toks[i]];
        if (id === undefined) continue;
        const wv = wordEmb[id];
        for (let d = 0; d < DIM; d++) v[d] += wv[d];
        used++;
      }
      if (!used) return v;
      return normalizeVec(v);
    }

    // Seed human memory bank with fixed 8-token chunks (frozen embeddings, ZERO weight updates)
    const humanSeedChunks = [];
    for (let i = 0; i < prep.startTokens.length; i += CHUNK_LEN) {
      const slice = [];
      for (let k = 0; k < CHUNK_LEN; k++) {
        slice.push(prep.startTokens[(i + k) % prep.startTokens.length]);
      }
      const hasTail = slice.some((w) => prep.tailSet.has(w));
      humanSeedChunks.push({
        id: "h" + humanSeedChunks.length,
        tokens: slice,
        vec: embedTokens(slice),
        origin: "human",
        gen: 0,
        hasTail
      });
    }

    const memoryBank = humanSeedChunks.map((c) => Object.assign({}, c));
    const baseCentroid = embedTokens(prep.startTokens);
    const baseCentroid2D = project2D(baseCentroid, pca);

    function computeCorpusCentroidAndRadius(toks) {
      const c = embedTokens(toks);
      let radiusSum = 0;
      let count = 0;
      for (let i = 0; i < toks.length; i++) {
        const id = prep.wordToId[toks[i]];
        if (id === undefined) continue;
        const cosSim = Math.max(-1, Math.min(1, dot(wordEmb[id], c)));
        radiusSum += (1 - cosSim);
        count++;
      }
      return { centroid: c, radius: count > 0 ? radiusSum / count : 0 };
    }

    const gen0Geo = computeCorpusCentroidAndRadius(prep.startTokens);
    const baseRadius = Math.max(1e-5, gen0Geo.radius);

    let cur = prep.startTokens.slice();
    const generations = [];
    let pendingRescued = new Set();
    let lastSelfRetSharePct = 0;
    let lastRetrievedIds = humanSeedChunks.slice(0, 3).map((d) => d.id);

    for (let g = 0; g <= 10; g++) {
      const counts = countMap(cur);
      const geo = computeCorpusCentroidAndRadius(cur);
      const centroid2D = project2D(geo.centroid, pca);
      const centroidDrift = Number(Math.max(0, Math.min(2, 1 - dot(geo.centroid, baseCentroid))).toFixed(4));
      const dispersionPct = Math.max(0, Math.min(120, Math.round((geo.radius / baseRadius) * 100)));

      // Contextualized word coordinates in fixed Gen 0 PCA plane
      const collapsePull = Math.max(0, Math.min(0.72, (lastSelfRetSharePct / 100) * (1 - cfg.HUMAN_MIX * 0.85) * (1 - Math.min(0.85, cfg.TAIL_FLOOR * 3.5))));
      const points = new Array(prep.baseVocab.length);
      const ctxV = new Float64Array(DIM);
      for (let i = 0; i < prep.baseVocab.length; i++) {
        const w = prep.baseVocab[i];
        const c = counts[w] || 0;
        const alive = c > 0;
        const baseV = wordEmb[i];
        const pull = alive ? collapsePull * (prep.tailSet.has(w) ? 0.45 : 0.78) : 0.08;
        const invPull = 1 - pull;
        let normSq = 0;
        for (let d = 0; d < DIM; d++) {
          const val = invPull * baseV[d] + pull * geo.centroid[d];
          ctxV[d] = val;
          normSq += val * val;
        }
        const invN = normSq > 1e-12 ? 1 / Math.sqrt(normSq) : 0;
        let cosC = 0;
        for (let d = 0; d < DIM; d++) {
          ctxV[d] *= invN;
          cosC += ctxV[d] * geo.centroid[d];
        }
        const p2 = project2D(ctxV, pca);
        points[i] = {
          word: w,
          x: p2.x,
          y: p2.y,
          count: c,
          alive,
          isTail: prep.tailSet.has(w),
          cosToCentroid: Number(Math.max(-1, Math.min(1, cosC)).toFixed(3))
        };
      }

      const selfBankCount = memoryBank.filter((d) => d.origin === "self").length;
      const humanBankCount = memoryBank.length - selfBankCount;

      const viz = {
        kind: "embedding-cloud",
        dim: DIM,
        embeddingSource,
        points,
        centroid2D,
        baseCentroid2D,
        clusterRadius: Number(geo.radius.toFixed(4)),
        dispersionPct,
        selfRetrievalSharePct: lastSelfRetSharePct,
        centroidDrift,
        bankSize: memoryBank.length,
        selfBankCount,
        humanBankCount,
        recentRetrieved: lastRetrievedIds.slice(0, 4)
      };

      generations.push(buildCommonGenRecord(g, cur, prep, cfg, ablatedSet, pendingRescued, viz));
      if (g === 10) break;

      const rng = mulberry32(202602 + g * 197);
      const targetLen = prep.baseTokens.length;
      const numChunks = Math.ceil(targetLen / CHUNK_LEN);
      const next = [];
      const rescuedNow = new Set();
      let retrievedTotal = 0;
      let retrievedSelf = 0;
      const retIds = [];
      const newSelfChunks = [];
      const topK = cfg.ORDER === 2 ? 3 : 2;
      const scores = new Float64Array(memoryBank.length);

      for (let ci = 0; ci < numChunks && next.length < targetLen; ci++) {
        // Escape Hatch 2: fresh human provenance grounding
        if (cfg.HUMAN_MIX > 0 && rng() < cfg.HUMAN_MIX) {
          const hDoc = humanSeedChunks[Math.floor(rng() * humanSeedChunks.length)];
          retIds.push(hDoc.id);
          retrievedTotal++;
          for (let k = 0; k < hDoc.tokens.length && next.length < targetLen; k++) {
            const cand = hDoc.tokens[k];
            if (!ablatedSet || !ablatedSet.has(cand)) next.push(cand);
          }
          continue;
        }

        // Form query vector from a random window in current generation
        const qStart = Math.floor(rng() * Math.max(1, cur.length));
        const qSlice = [];
        for (let k = 0; k < 4; k++) qSlice.push(cur[(qStart + k) % cur.length]);
        const qVec = embedTokens(qSlice);

        // Score every document in RAG memory bank via exact cosine similarity
        for (let di = 0; di < memoryBank.length; di++) {
          const doc = memoryBank[di];
          const cosQ = dot(qVec, doc.vec);
          const cosCent = dot(doc.vec, geo.centroid);
          let s = cosQ;

          if (doc.origin === "self") {
            const selfAffinity = 0.22 * (1 - Math.min(0.95, cfg.TAIL_FLOOR * 4.5));
            s += selfAffinity + 0.08 * Math.max(0, cosCent);
          }

          if (cfg.TAIL_FLOOR > 0) {
            const novelty = 1 - Math.max(0, cosCent);
            s += cfg.TAIL_FLOOR * 3.0 * novelty;
            if (doc.origin === "self") {
              s -= cfg.TAIL_FLOOR * 2.8;
            }
            if (doc.origin === "human" && doc.hasTail) {
              const endangeredHit = doc.tokens.some((w) => prep.tailSet.has(w) && (counts[w] || 0) <= 1);
              if (endangeredHit) s += cfg.TAIL_FLOOR * 3.2;
            }
          }

          if (anchoredSet && anchoredSet.size > 0) {
            for (let k = 0; k < doc.tokens.length; k++) {
              if (anchoredSet.has(doc.tokens[k])) {
                s += 0.16;
                break;
              }
            }
          }

          scores[di] = s;
        }

        const probs = softmaxArray(scores, Math.max(0.10, cfg.TEMP * 0.28));
        const pickedDocs = [];
        const usedIdx = new Set();
        for (let k = 0; k < Math.min(topK, memoryBank.length); k++) {
          let r = rng();
          let chosen = 0;
          for (let di = 0; di < probs.length; di++) {
            r -= probs[di];
            if (r <= 0) {
              chosen = di;
              break;
            }
          }
          if (usedIdx.has(chosen)) {
            let bestIdx = -1;
            let bestVal = -Infinity;
            for (let di = 0; di < scores.length; di++) {
              if (!usedIdx.has(di) && scores[di] > bestVal) {
                bestVal = scores[di];
                bestIdx = di;
              }
            }
            chosen = bestIdx >= 0 ? bestIdx : chosen;
          }
          usedIdx.add(chosen);
          const doc = memoryBank[chosen];
          pickedDocs.push(doc);
          retIds.push(doc.id);
          retrievedTotal++;
          if (doc.origin === "self") retrievedSelf++;
        }

        const chunkOut = [];
        const localDist = Object.create(null);
        const localBi = Object.create(null);
        for (let dIdx = 0; dIdx < pickedDocs.length; dIdx++) {
          const d = pickedDocs[dIdx];
          const wRank = pickedDocs.length - dIdx;
          for (let t = 0; t < d.tokens.length; t++) {
            const w = d.tokens[t];
            if (ablatedSet && ablatedSet.has(w)) continue;
            localDist[w] = (localDist[w] || 0) + wRank;
            if (t + 1 < d.tokens.length) {
              const nw = d.tokens[t + 1];
              if (!ablatedSet || !ablatedSet.has(nw)) {
                if (!localBi[w]) localBi[w] = Object.create(null);
                localBi[w][nw] = (localBi[w][nw] || 0) + wRank;
              }
            }
          }
        }

        let firstTok = pickedDocs[0].tokens[Math.floor(rng() * pickedDocs[0].tokens.length)];
        if (cfg.TAIL_FLOOR > 0 && rng() < cfg.TAIL_FLOOR * 1.9) {
          const endangered = prep.tailList.filter((w) => (counts[w] || 0) <= 1 && (!ablatedSet || !ablatedSet.has(w)));
          const pool = endangered.length ? endangered : prep.tailList.filter((w) => !ablatedSet || !ablatedSet.has(w));
          if (pool.length) {
            const pick = pool[Math.floor(rng() * pool.length)];
            const occ = prep.basePositions[pick];
            const idx = occ[Math.floor(rng() * occ.length)];
            rescuedNow.add(pick);
            for (let k = 0; k < 4 && chunkOut.length < CHUNK_LEN; k++) {
              const cand = prep.baseTokens[(idx + k) % prep.baseTokens.length];
              if (!ablatedSet || !ablatedSet.has(cand)) chunkOut.push(cand);
            }
          }
        }
        if (chunkOut.length === 0) {
          if (ablatedSet && ablatedSet.has(firstTok)) {
            firstTok = Object.keys(localDist)[0] || prep.startTokens[0];
          }
          chunkOut.push(firstTok);
        }

        const effTemp = Math.max(0.32, cfg.TEMP * 1.15);
        const localWords = Object.keys(localDist);
        const simCache = new Float64Array(localWords.length);
        for (let wi = 0; wi < localWords.length; wi++) {
          const w = localWords[wi];
          const id = prep.wordToId[w];
          const simBoost = id !== undefined ? Math.max(0.25, 1 + 0.55 * dot(wordEmb[id], geo.centroid)) : 1;
          const rareProtection = (cfg.TAIL_FLOOR > 0 && prep.tailSet.has(w)) ? (1 + cfg.TAIL_FLOOR * 8.0) : 1;
          simCache[wi] = localDist[w] * simBoost * rareProtection;
        }
        const invEffT = 1 / Math.max(0.15, effTemp);
        const wBuf = new Float64Array(localWords.length);

        while (chunkOut.length < CHUNK_LEN) {
          const prev = chunkOut[chunkOut.length - 1];
          let chosen = null;
          if (localBi[prev] && rng() < (cfg.ORDER === 2 ? 0.78 : 0.42)) {
            chosen = sampleWeighted(localBi[prev], effTemp, rng);
          }
          if (!chosen && localWords.length > 0) {
            let sumW = 0;
            for (let wi = 0; wi < localWords.length; wi++) {
              const baseVal = simCache[wi] * (localWords[wi] === prev ? 0.25 : 1.0);
              const pw = Math.pow(baseVal, invEffT);
              wBuf[wi] = pw;
              sumW += pw;
            }
            let r = rng() * sumW;
            chosen = localWords[localWords.length - 1];
            for (let wi = 0; wi < localWords.length; wi++) {
              r -= wBuf[wi];
              if (r <= 0) {
                chosen = localWords[wi];
                break;
              }
            }
          }
          chosen = chosen || prev;
          if (cfg.TAIL_FLOOR > 0 && prep.tailSet.has(chosen) && (counts[chosen] || 0) <= 1) {
            rescuedNow.add(chosen);
          }
          chunkOut.push(chosen);
        }

        for (let k = 0; k < chunkOut.length && next.length < targetLen; k++) {
          next.push(chunkOut[k]);
        }

        const cVec = embedTokens(chunkOut);
        const simToCentroid = dot(cVec, geo.centroid);
        const allowSelfWrite = cfg.TAIL_FLOOR === 0 || simToCentroid < (0.93 - cfg.TAIL_FLOOR * 1.1);
        if (allowSelfWrite) {
          newSelfChunks.push({
            id: "s" + (g + 1) + "_" + ci,
            tokens: chunkOut.slice(),
            vec: cVec,
            origin: "self",
            gen: g + 1,
            hasTail: chunkOut.some((w) => prep.tailSet.has(w))
          });
        }
      }

      for (let i = 0; i < newSelfChunks.length; i++) {
        memoryBank.push(newSelfChunks[i]);
      }
      if (cfg.HUMAN_MIX === 0 && cfg.TAIL_FLOOR === 0 && memoryBank.length > 36) {
        while (memoryBank.length > 36) memoryBank.shift();
      } else if (memoryBank.length > 44) {
        while (memoryBank.length > 44) {
          const selfIdx = memoryBank.findIndex((d) => d.origin === "self");
          if (selfIdx >= 0) memoryBank.splice(selfIdx, 1);
          else break;
        }
      }

      if (anchoredSet && anchoredSet.size > 0) {
        anchoredSet.forEach((w) => {
          if (prep.basePositions[w] && (!ablatedSet || !ablatedSet.has(w))) {
            const idx = prep.basePositions[w][0];
            next[next.length - 2] = w;
            next[next.length - 1] = prep.baseTokens[(idx + 1) % prep.baseTokens.length];
            rescuedNow.add(w);
          }
        });
      }

      lastSelfRetSharePct = retrievedTotal > 0 ? Math.round((retrievedSelf / retrievedTotal) * 100) : 0;
      lastRetrievedIds = retIds;
      pendingRescued = rescuedNow;
      cur = next;
    }

    return {
      speciesId: "embedding-rag",
      meta: SPECIES_META[1],
      cfg,
      corpusKey: prep.corpusKey,
      baseTokens: prep.baseTokens.slice(),
      baseVocab: prep.baseVocab.slice(),
      baseCounts: prep.baseCounts,
      tailSet: prep.tailSet,
      generations
    };
  }

  // =========================================================================
  // 5. SPECIES 3: TINY MULTI-HEAD SELF-ATTENTION (d=8, 2 HEADS, REAL SGD)
  // =========================================================================
  function runAttentionWeights(cfg, opts) {
    const D = 8;
    const H = 2;
    const DH = 4;
    const WIN = 8;
    const prep = prepareCorpus(cfg, opts.ablatedSet);
    const ablatedSet = opts.ablatedSet;
    const anchoredSet = opts.anchoredSet;
    const ablatedHead = opts.ablatedHead;
    const V = prep.baseVocab.length;

    // Deterministic d=8 token embeddings + sinusoidal positional encodings
    const E = getDistributionalEmbeddings(prep, D, 202603);
    const P = new Array(WIN);
    for (let pos = 0; pos < WIN; pos++) {
      const pv = new Float64Array(D);
      for (let d = 0; d < D; d++) {
        const angle = pos / Math.pow(30, (2 * Math.floor(d / 2)) / D);
        pv[d] = 0.24 * (d % 2 === 0 ? Math.sin(angle) : Math.cos(angle));
      }
      P[pos] = pv;
    }

    // Real trainable weights W_Q, W_K, W_V (per head), positional key bias bK, W_O (8x8), W_U (8xV)
    const initRng = mulberry32(2026031);
    function makeMat(rows, cols, scale) {
      const arr = new Float64Array(rows * cols);
      for (let i = 0; i < arr.length; i++) {
        arr[i] = (initRng() * 2 - 1) * scale;
      }
      return arr;
    }

    const WQ = [makeMat(D, DH, 0.55), makeMat(D, DH, 0.55)];
    const WK = [makeMat(D, DH, 0.55), makeMat(D, DH, 0.55)];
    const WV = [makeMat(D, DH, 0.45), makeMat(D, DH, 0.45)];
    const bK = [new Float64Array(WIN), new Float64Array(WIN)]; // Learnable positional attention-sink key biases
    const WO = makeMat(D, D, 0.35);
    const WU = new Float64Array(D * V);
    for (let d = 0; d < D; d++) {
      for (let v = 0; v < V; v++) {
        WU[d * V + v] = E[v][d] * 1.15;
      }
    }

    const invSqrt = 1 / Math.sqrt(DH);

    // Full 8x8 forward pass (for training & probe inspection)
    function forwardWindow(tokenIds, tempForProbs) {
      const L = tokenIds.length;
      const X = new Float64Array(L * D);
      for (let i = 0; i < L; i++) {
        const ev = E[tokenIds[i]];
        const pv = P[i];
        for (let d = 0; d < D; d++) X[i * D + d] = ev[d] + pv[d];
      }

      const Qs = [new Float64Array(L * DH), new Float64Array(L * DH)];
      const Ks = [new Float64Array(L * DH), new Float64Array(L * DH)];
      const Vs = [new Float64Array(L * DH), new Float64Array(L * DH)];
      const As = [new Float64Array(L * L), new Float64Array(L * L)];
      const Z = new Float64Array(L * D);

      for (let h = 0; h < H; h++) {
        const wq = WQ[h];
        const wk = WK[h];
        const wv = WV[h];
        const bk = bK[h];
        const Q = Qs[h];
        const K = Ks[h];
        const Val = Vs[h];
        const A = As[h];

        for (let i = 0; i < L; i++) {
          for (let c = 0; c < DH; c++) {
            let sq = 0;
            let sk = 0;
            let sv = 0;
            for (let d = 0; d < D; d++) {
              const xid = X[i * D + d];
              const idx = d * DH + c;
              sq += xid * wq[idx];
              sk += xid * wk[idx];
              sv += xid * wv[idx];
            }
            Q[i * DH + c] = sq;
            K[i * DH + c] = sk;
            Val[i * DH + c] = sv;
          }
        }

        for (let i = 0; i < L; i++) {
          let maxS = -Infinity;
          const scores = new Float64Array(i + 1);
          for (let j = 0; j <= i; j++) {
            const tokWord = prep.baseVocab[tokenIds[j]];
            if (ablatedSet && ablatedSet.has(tokWord) && j < i) {
              scores[j] = -1e9;
              continue;
            }
            let s = 0;
            for (let c = 0; c < DH; c++) s += Q[i * DH + c] * K[j * DH + c];
            s = s * invSqrt + bk[j];
            if (h === 1 && cfg.ORDER === 2 && j === i - 1) s += 0.4;
            scores[j] = s;
            if (s > maxS) maxS = s;
          }
          let sumE = 0;
          for (let j = 0; j <= i; j++) {
            const e = Math.exp(scores[j] - maxS);
            A[i * L + j] = e;
            sumE += e;
          }
          if (sumE > 0) {
            for (let j = 0; j <= i; j++) A[i * L + j] /= sumE;
          } else {
            A[i * L + i] = 1;
          }
        }

        if (ablatedHead !== h) {
          for (let i = 0; i < L; i++) {
            for (let c = 0; c < DH; c++) {
              let sum = 0;
              for (let j = 0; j <= i; j++) sum += A[i * L + j] * Val[j * DH + c];
              Z[i * D + (h * DH + c)] = sum;
            }
          }
        }
      }

      const Hout = new Float64Array(L * D);
      for (let i = 0; i < L; i++) {
        for (let d = 0; d < D; d++) {
          let proj = 0;
          for (let k = 0; k < D; k++) proj += Z[i * D + k] * WO[k * D + d];
          Hout[i * D + d] = X[i * D + d] + proj;
        }
      }

      const probs = new Float64Array(L * V);
      const t = Math.max(0.18, tempForProbs);
      for (let i = 0; i < L; i++) {
        let maxL = -Infinity;
        const rowLog = new Float64Array(V);
        for (let v = 0; v < V; v++) {
          let s = 0;
          for (let d = 0; d < D; d++) s += Hout[i * D + d] * WU[d * V + v];
          if (ablatedSet && ablatedSet.has(prep.baseVocab[v])) s = -1e9;
          const st = s / t;
          rowLog[v] = st;
          if (st > maxL) maxL = st;
        }
        let sumE = 0;
        for (let v = 0; v < V; v++) {
          const e = Math.exp(rowLog[v] - maxL);
          probs[i * V + v] = e;
          sumE += e;
        }
        if (sumE > 0) {
          for (let v = 0; v < V; v++) probs[i * V + v] /= sumE;
        }
      }

      return { X, Qs, Ks, Vs, As, Z, Hout, probs };
    }

    // Pre-allocated scratch buffers + exact algebraic projection caches (X W = E W + P W)
    const decZ = new Float64Array(D);
    const decQ = new Float64Array(DH);
    const decScores = new Float64Array(WIN);
    const decH = new Float64Array(D);
    const decProbs = new Float64Array(V);
    const decAdj = new Float64Array(V);
    const ablatedMask = new Uint8Array(V);
    const anchoredMask = new Uint8Array(V);
    for (let v = 0; v < V; v++) {
      const w = prep.baseVocab[v];
      if (ablatedSet && ablatedSet.has(w)) ablatedMask[v] = 1;
      if (anchoredSet && anchoredSet.has(w)) anchoredMask[v] = 1;
    }

    const eqCache = [new Float64Array(V * DH), new Float64Array(V * DH)];
    const ekCache = [new Float64Array(V * DH), new Float64Array(V * DH)];
    const evCache = [new Float64Array(V * DH), new Float64Array(V * DH)];
    const pqCache = [new Float64Array(WIN * DH), new Float64Array(WIN * DH)];
    const pkCache = [new Float64Array(WIN * DH), new Float64Array(WIN * DH)];
    const pvCache = [new Float64Array(WIN * DH), new Float64Array(WIN * DH)];

    function refreshProjectionCaches() {
      for (let h = 0; h < H; h++) {
        if (ablatedHead === h) continue;
        const wq = WQ[h];
        const wk = WK[h];
        const wv = WV[h];
        const eq = eqCache[h];
        const ek = ekCache[h];
        const ev = evCache[h];
        for (let v = 0; v < V; v++) {
          const emb = E[v];
          const vBase = v * DH;
          for (let c = 0; c < DH; c++) {
            let sq = 0;
            let sk = 0;
            let sv = 0;
            for (let d = 0; d < D; d++) {
              const ed = emb[d];
              const idx = d * DH + c;
              sq += ed * wq[idx];
              sk += ed * wk[idx];
              sv += ed * wv[idx];
            }
            eq[vBase + c] = sq;
            ek[vBase + c] = sk;
            ev[vBase + c] = sv;
          }
        }
        const pq = pqCache[h];
        const pk = pkCache[h];
        const pv = pvCache[h];
        for (let pos = 0; pos < WIN; pos++) {
          const pvec = P[pos];
          const pBase = pos * DH;
          for (let c = 0; c < DH; c++) {
            let sq = 0;
            let sk = 0;
            let sv = 0;
            for (let d = 0; d < D; d++) {
              const pd = pvec[d];
              const idx = d * DH + c;
              sq += pd * wq[idx];
              sk += pd * wk[idx];
              sv += pd * wv[idx];
            }
            pq[pBase + c] = sq;
            pk[pBase + c] = sk;
            pv[pBase + c] = sv;
          }
        }
      }
    }

    function forwardLastStepProbs(tokenIds, L, tempForProbs) {
      const last = L - 1;
      const lastId = tokenIds[last];
      decZ.fill(0);

      for (let h = 0; h < H; h++) {
        if (ablatedHead === h) continue;
        const eq = eqCache[h];
        const ek = ekCache[h];
        const ev = evCache[h];
        const pq = pqCache[h];
        const pk = pkCache[h];
        const pv = pvCache[h];
        const bk = bK[h];
        const lIdOff = lastId * DH;
        const lPosOff = last * DH;

        for (let c = 0; c < DH; c++) {
          decQ[c] = eq[lIdOff + c] + pq[lPosOff + c];
        }

        let maxS = -Infinity;
        for (let j = 0; j < L; j++) {
          const tid = tokenIds[j];
          if (ablatedMask[tid] && j < last) {
            decScores[j] = -1e9;
            continue;
          }
          const tOff = tid * DH;
          const pOff = j * DH;
          const s = (
            decQ[0] * (ek[tOff] + pk[pOff]) +
            decQ[1] * (ek[tOff + 1] + pk[pOff + 1]) +
            decQ[2] * (ek[tOff + 2] + pk[pOff + 2]) +
            decQ[3] * (ek[tOff + 3] + pk[pOff + 3])
          ) * invSqrt + bk[j] + (h === 1 && cfg.ORDER === 2 && j === last - 1 ? 0.4 : 0);
          decScores[j] = s;
          if (s > maxS) maxS = s;
        }

        let sumE = 0;
        for (let j = 0; j < L; j++) {
          const e = Math.exp(decScores[j] - maxS);
          decScores[j] = e;
          sumE += e;
        }
        const invSum = sumE > 0 ? 1 / sumE : 0;
        const hOff = h * DH;
        for (let j = 0; j < L; j++) {
          const a = decScores[j] * invSum;
          if (a < 1e-6) continue;
          const tOff = tokenIds[j] * DH;
          const pOff = j * DH;
          decZ[hOff] += a * (ev[tOff] + pv[pOff]);
          decZ[hOff + 1] += a * (ev[tOff + 1] + pv[pOff + 1]);
          decZ[hOff + 2] += a * (ev[tOff + 2] + pv[pOff + 2]);
          decZ[hOff + 3] += a * (ev[tOff + 3] + pv[pOff + 3]);
        }
      }

      const lastEmb = E[lastId];
      const lastPos = P[last];
      for (let d = 0; d < D; d++) {
        let proj = 0;
        for (let k = 0; k < D; k++) proj += decZ[k] * WO[k * D + d];
        decH[d] = lastEmb[d] + lastPos[d] + proj;
      }

      const invT = 1 / Math.max(0.22, tempForProbs);
      let maxL = -Infinity;
      for (let v = 0; v < V; v++) {
        if (ablatedMask[v]) {
          decProbs[v] = -1e9;
          continue;
        }
        const s = (
          decH[0] * WU[v] +
          decH[1] * WU[V + v] +
          decH[2] * WU[2 * V + v] +
          decH[3] * WU[3 * V + v] +
          decH[4] * WU[4 * V + v] +
          decH[5] * WU[5 * V + v] +
          decH[6] * WU[6 * V + v] +
          decH[7] * WU[7 * V + v]
        ) * invT;
        decProbs[v] = s;
        if (s > maxL) maxL = s;
      }
      let sumE = 0;
      for (let v = 0; v < V; v++) {
        const e = Math.exp(decProbs[v] - maxL);
        decProbs[v] = e;
        sumE += e;
      }
      if (sumE > 0) {
        const invE = 1 / sumE;
        for (let v = 0; v < V; v++) decProbs[v] *= invE;
      }
      return decProbs;
    }

    function trainStep(tokenIds, targetIds, lr, regDecay) {
      const L = tokenIds.length;
      const fwd = forwardWindow(tokenIds, 1.0);
      const { X, Qs, Ks, Vs, As, Z, Hout, probs } = fwd;
      const invL = 1 / L;
      let loss = 0;

      const gHout = new Float64Array(L * D);
      const gWU = new Float64Array(D * V);

      for (let i = 0; i < L; i++) {
        const y = targetIds[i];
        const py = Math.max(1e-9, probs[i * V + y]);
        loss -= Math.log(py) * invL;
        for (let v = 0; v < V; v++) {
          const gl = (probs[i * V + v] - (v === y ? 1 : 0)) * invL;
          if (Math.abs(gl) < 1e-10) continue;
          for (let d = 0; d < D; d++) {
            gWU[d * V + v] += Hout[i * D + d] * gl;
            gHout[i * D + d] += gl * WU[d * V + v];
          }
        }
      }

      const gWO = new Float64Array(D * D);
      const gZ = new Float64Array(L * D);
      for (let i = 0; i < L; i++) {
        for (let k = 0; k < D; k++) {
          const zik = Z[i * D + k];
          let gz = 0;
          for (let d = 0; d < D; d++) {
            const gh = gHout[i * D + d];
            gWO[k * D + d] += zik * gh;
            gz += gh * WO[k * D + d];
          }
          gZ[i * D + k] = gz;
        }
      }

      const clip = 2.0;
      for (let h = 0; h < H; h++) {
        if (ablatedHead === h) continue;
        const Q = Qs[h];
        const K = Ks[h];
        const Val = Vs[h];
        const A = As[h];
        const gWQ = new Float64Array(D * DH);
        const gWK = new Float64Array(D * DH);
        const gWV = new Float64Array(D * DH);
        const gBK = new Float64Array(L);
        const gV = new Float64Array(L * DH);
        const gS = new Float64Array(L * L);

        for (let i = 0; i < L; i++) {
          const gArow = new Float64Array(i + 1);
          let dotGA = 0;
          for (let j = 0; j <= i; j++) {
            let ga = 0;
            for (let c = 0; c < DH; c++) {
              const gzc = gZ[i * D + (h * DH + c)];
              ga += gzc * Val[j * DH + c];
              gV[j * DH + c] += A[i * L + j] * gzc;
            }
            gArow[j] = ga;
            dotGA += A[i * L + j] * ga;
          }
          for (let j = 0; j <= i; j++) {
            const ds = A[i * L + j] * (gArow[j] - dotGA);
            gS[i * L + j] = ds * invSqrt;
            gBK[j] += ds;
          }
        }

        const gQ = new Float64Array(L * DH);
        const gK = new Float64Array(L * DH);
        for (let i = 0; i < L; i++) {
          for (let j = 0; j <= i; j++) {
            const gsij = gS[i * L + j];
            for (let c = 0; c < DH; c++) {
              gQ[i * DH + c] += gsij * K[j * DH + c];
              gK[j * DH + c] += gsij * Q[i * DH + c];
            }
          }
        }

        for (let i = 0; i < L; i++) {
          for (let d = 0; d < D; d++) {
            const xid = X[i * D + d];
            for (let c = 0; c < DH; c++) {
              const idx = d * DH + c;
              gWQ[idx] += xid * gQ[i * DH + c];
              gWK[idx] += xid * gK[i * DH + c];
              gWV[idx] += xid * gV[i * DH + c];
            }
          }
        }

        for (let idx = 0; idx < D * DH; idx++) {
          WQ[h][idx] = WQ[h][idx] * (1 - regDecay) - lr * Math.max(-clip, Math.min(clip, gWQ[idx]));
          WK[h][idx] = WK[h][idx] * (1 - regDecay) - lr * Math.max(-clip, Math.min(clip, gWK[idx]));
          WV[h][idx] = WV[h][idx] * (1 - regDecay * 0.5) - lr * Math.max(-clip, Math.min(clip, gWV[idx]));
        }
        for (let j = 0; j < L; j++) {
          bK[h][j] = bK[h][j] * (1 - regDecay * 3.0) - lr * Math.max(-clip, Math.min(clip, gBK[j]));
        }
      }

      for (let i = 0; i < WO.length; i++) {
        WO[i] = WO[i] * (1 - regDecay * 0.5) - lr * Math.max(-clip, Math.min(clip, gWO[i]));
      }
      for (let i = 0; i < WU.length; i++) {
        WU[i] -= lr * 1.1 * Math.max(-clip, Math.min(clip, gWU[i]));
      }

      return loss;
    }

    function trainOnCorpus(tokens, steps, lr, rng, regDecay) {
      let lossSum = 0;
      const maxStart = Math.max(1, tokens.length - WIN - 1);
      const inp = new Int32Array(WIN);
      const tgt = new Int32Array(WIN);
      for (let s = 0; s < steps; s++) {
        const st = Math.floor(rng() * maxStart);
        for (let k = 0; k < WIN; k++) {
          inp[k] = prep.wordToId[tokens[(st + k) % tokens.length]];
          tgt[k] = prep.wordToId[tokens[(st + k + 1) % tokens.length]];
        }
        lossSum += trainStep(inp, tgt, lr, regDecay);
      }
      return steps > 0 ? lossSum / steps : 0;
    }

    function weightNormQKV() {
      let sq = 0;
      for (let h = 0; h < H; h++) {
        for (let i = 0; i < WQ[h].length; i++) {
          sq += WQ[h][i] * WQ[h][i] + WK[h][i] * WK[h][i] + WV[h][i] * WV[h][i];
        }
      }
      return Number(Math.sqrt(sq).toFixed(3));
    }

    // Pretrain on Gen 0 authentic human corpus
    const preRng = mulberry32(2026030);
    let lastLoss = trainOnCorpus(prep.startTokens, 6, 0.34, preRng, 0.005);

    let cur = prep.startTokens.slice();
    const generations = [];
    let pendingRescued = new Set();
    const winIdsBuf = new Int32Array(WIN);

    for (let g = 0; g <= 10; g++) {
      const probeTokens = [];
      const probeIds = new Int32Array(WIN);
      for (let k = 0; k < WIN; k++) {
        const w = cur[k % cur.length];
        probeTokens.push(w);
        probeIds[k] = prep.wordToId[w];
      }
      const probeFwd = forwardWindow(probeIds, Math.max(0.25, cfg.TEMP));

      function flatTo2D(flat) {
        const mat = new Array(WIN);
        for (let i = 0; i < WIN; i++) {
          const row = new Array(WIN);
          for (let j = 0; j < WIN; j++) {
            row[j] = Number(flat[i * WIN + j].toFixed(4));
          }
          mat[i] = row;
        }
        return mat;
      }

      const head0 = flatTo2D(probeFwd.As[0]);
      const head1 = flatTo2D(probeFwd.As[1]);
      const combined = new Array(WIN);
      for (let i = 0; i < WIN; i++) {
        const row = new Array(WIN);
        for (let j = 0; j < WIN; j++) {
          let val;
          if (ablatedHead === 0) val = head1[i][j];
          else if (ablatedHead === 1) val = head0[i][j];
          else val = 0.5 * (head0[i][j] + head1[i][j]);
          row[j] = Number(val.toFixed(4));
        }
        combined[i] = row;
      }

      let entSum = 0;
      const colMass = new Float64Array(WIN);
      for (let i = 1; i < WIN; i++) {
        let rowH = 0;
        for (let j = 0; j <= i; j++) {
          const p = combined[i][j];
          colMass[j] += p / (WIN - 1);
          if (p > 1e-9) rowH -= p * Math.log2(p);
        }
        entSum += rowH;
      }
      const attentionEntropy = Number((entSum / (WIN - 1)).toFixed(3));
      const rankedCols = [];
      for (let j = 0; j < WIN; j++) rankedCols.push({ j, mass: colMass[j], tok: probeTokens[j] });
      rankedCols.sort((a, b) => b.mass - a.mass || a.j - b.j);
      const sinkMass = rankedCols[0].mass + (rankedCols[1] ? rankedCols[1].mass : 0);
      const sinkConcentrationPct = Math.max(0, Math.min(100, Math.round(sinkMass * 100)));
      const sinkTokens = rankedCols.slice(0, 2).map((x) => x.tok);

      const viz = {
        kind: "attention-heatmap",
        tokens8: probeTokens,
        matrix: combined,
        headMatrices: [head0, head1],
        attentionEntropy,
        sinkConcentrationPct,
        sinkTokens,
        weightNormQKV: weightNormQKV(),
        trainLoss: Number(lastLoss.toFixed(3)),
        ablatedHead
      };

      generations.push(buildCommonGenRecord(g, cur, prep, cfg, ablatedSet, pendingRescued, viz));
      if (g === 10) break;

      refreshProjectionCaches();
      const rng = mulberry32(202603 + g * 223);
      const counts = countMap(cur);
      const targetLen = prep.baseTokens.length;
      const synthLen = Math.max(4, Math.round(targetLen * (1 - cfg.HUMAN_MIX)));
      const humanLen = Math.max(0, targetLen - synthLen);
      const next = [];
      const rescuedNow = new Set();

      const startIdx = Math.floor(rng() * Math.max(1, cur.length));
      next.push(cur[startIdx]);
      const sampleTemp = Math.max(0.40, cfg.TEMP * (cfg.ORDER === 2 ? 1.20 : 1.06));

      while (next.length < synthLen) {
        if (cfg.TAIL_FLOOR > 0 && rng() < cfg.TAIL_FLOOR * 1.35) {
          const endangered = prep.tailList.filter((w) => (counts[w] || 0) <= 1 && (!ablatedSet || !ablatedSet.has(w)));
          const pool = endangered.length ? endangered : prep.tailList.filter((w) => !ablatedSet || !ablatedSet.has(w));
          if (pool.length) {
            const pick = pool[Math.floor(rng() * pool.length)];
            const occ = prep.basePositions[pick];
            const idx = occ[Math.floor(rng() * occ.length)];
            rescuedNow.add(pick);
            for (let k = 0; k < 3 && next.length < synthLen; k++) {
              const cand = prep.baseTokens[(idx + k) % prep.baseTokens.length];
              if (!ablatedSet || !ablatedSet.has(cand)) next.push(cand);
            }
            continue;
          }
        }

        const winLen = Math.min(WIN, next.length);
        const offset = next.length - winLen;
        for (let k = 0; k < winLen; k++) {
          winIdsBuf[k] = prep.wordToId[next[offset + k]];
        }
        const probs = forwardLastStepProbs(winIdsBuf, winLen, sampleTemp);
        const prevWord = next[next.length - 1];
        let pSum = 0;
        for (let v = 0; v < V; v++) {
          let p = probs[v];
          const word = prep.baseVocab[v];
          if (cfg.HUMAN_MIX === 0 && cfg.TAIL_FLOOR === 0 && !counts[word]) {
            p *= 0.12;
          }
          if (word === prevWord) p *= 0.12;
          if (anchoredMask[v]) p *= 3.5;
          if (ablatedMask[v]) p = 0;
          decAdj[v] = p;
          pSum += p;
        }
        let chosen = prep.baseVocab[0];
        if (pSum > 0) {
          let r = rng() * pSum;
          for (let v = 0; v < V; v++) {
            r -= decAdj[v];
            if (r <= 0) {
              chosen = prep.baseVocab[v];
              break;
            }
          }
        }
        next.push(chosen);
      }

      if (humanLen > 0) {
        const hStart = Math.floor(rng() * prep.baseTokens.length);
        for (let i = 0; i < humanLen; i++) {
          const cand = prep.baseTokens[(hStart + i) % prep.baseTokens.length];
          if (!ablatedSet || !ablatedSet.has(cand)) next.push(cand);
        }
      }

      if (anchoredSet && anchoredSet.size > 0) {
        anchoredSet.forEach((w) => {
          if (prep.basePositions[w] && (!ablatedSet || !ablatedSet.has(w))) {
            const idx = prep.basePositions[w][0];
            next.push(w);
            next.push(prep.baseTokens[(idx + 1) % prep.baseTokens.length]);
            rescuedNow.add(w);
          }
        });
      }

      // Real SGD self-training on synthetic next-token targets
      const regDecay = cfg.TAIL_FLOOR > 0 ? 0.015 : (cfg.HUMAN_MIX > 0 ? 0.01 : 0.002);
      lastLoss = trainOnCorpus(next, 2, 0.36, rng, regDecay);

      if (cfg.HUMAN_MIX > 0) {
        trainOnCorpus(prep.startTokens, 1, 0.34, rng, regDecay);
      }

      if (cfg.TAIL_FLOOR > 0) {
        for (let h = 0; h < H; h++) {
          for (let j = 0; j < WIN; j++) bK[h][j] *= (1 - Math.min(0.65, cfg.TAIL_FLOOR * 3.0));
        }
        const rInp = new Int32Array(WIN);
        const rTgt = new Int32Array(WIN);
        const pick = prep.tailList[Math.floor(rng() * prep.tailList.length)];
        if (!ablatedSet || !ablatedSet.has(pick)) {
          const occ = prep.basePositions[pick];
          const st = Math.max(0, occ[0] - 2);
          for (let k = 0; k < WIN; k++) {
            rInp[k] = prep.wordToId[prep.baseTokens[(st + k) % prep.baseTokens.length]];
            rTgt[k] = prep.wordToId[prep.baseTokens[(st + k + 1) % prep.baseTokens.length]];
          }
          trainStep(rInp, rTgt, 0.30, regDecay);
        }
      } else if (cfg.HUMAN_MIX === 0) {
        const sinkGain = Math.max(0.14, 0.38 / Math.max(0.35, cfg.TEMP)) * (cfg.ORDER === 2 ? 0.80 : 1.0);
        for (let h = 0; h < H; h++) {
          if (ablatedHead === h) continue;
          bK[h][0] += sinkGain;
          bK[h][1] += sinkGain * 0.45;
        }
      }

      pendingRescued = rescuedNow;
      cur = next;
    }

    return {
      speciesId: "attention-weights",
      meta: SPECIES_META[2],
      cfg,
      corpusKey: prep.corpusKey,
      baseTokens: prep.baseTokens.slice(),
      baseVocab: prep.baseVocab.slice(),
      baseCounts: prep.baseCounts,
      tailSet: prep.tailSet,
      generations
    };
  }

  // =========================================================================
  // 6. SPECIES 4: DISCRETE MASKED TEXT DIFFUSION DENOISER (T=6 UNMASKING)
  // =========================================================================
  function runTextDiffusion(cfg, opts) {
    const SEQ_LEN = 16;
    const UNMASK_SCHEDULE = [3, 3, 3, 3, 2, 2]; // T=6 steps, sums to 16
    const prep = prepareCorpus(cfg, opts.ablatedSet);
    const ablatedSet = opts.ablatedSet;
    const anchoredSet = opts.anchoredSet;

    function fitBidirectionalKernel(tokens) {
      const marg = Object.create(null);
      const left1 = Object.create(null);
      const right1 = Object.create(null);
      const left2 = Object.create(null);
      const right2 = Object.create(null);
      const slot = [Object.create(null), Object.create(null), Object.create(null), Object.create(null)];
      const L = tokens.length;

      for (let i = 0; i < L; i++) {
        const w = tokens[i];
        if (ablatedSet && ablatedSet.has(w)) continue;
        marg[w] = (marg[w] || 0) + 1;
        const sb = Math.floor(((i % SEQ_LEN) / SEQ_LEN) * 4) % 4;
        slot[sb][w] = (slot[sb][w] || 0) + 1;

        const prev1 = tokens[(i - 1 + L) % L];
        const next1 = tokens[(i + 1) % L];
        if (!left1[prev1]) left1[prev1] = Object.create(null);
        left1[prev1][w] = (left1[prev1][w] || 0) + 1;
        if (!right1[next1]) right1[next1] = Object.create(null);
        right1[next1][w] = (right1[next1][w] || 0) + 1;

        if (cfg.ORDER === 2) {
          const prev2 = tokens[(i - 2 + L) % L];
          const next2 = tokens[(i + 2) % L];
          if (!left2[prev2]) left2[prev2] = Object.create(null);
          left2[prev2][w] = (left2[prev2][w] || 0) + 1;
          if (!right2[next2]) right2[next2] = Object.create(null);
          right2[next2][w] = (right2[next2][w] || 0) + 1;
        }
      }

      const activeVocab = Object.keys(marg);
      const V = activeVocab.length;
      const vocabIndex = Object.create(null);
      for (let i = 0; i < V; i++) vocabIndex[activeVocab[i]] = i;

      const total = Math.max(1, tokens.length);
      const mProbs = new Float64Array(V);
      const isTailArr = new Uint8Array(V);
      const isAnchorArr = new Uint8Array(V);
      const blurExp = (cfg.TAIL_FLOOR === 0 && cfg.HUMAN_MIX === 0)
        ? (cfg.TEMP > 0.85 ? 0.65 : 0.78)
        : 0.65;
      const invT = 1 / Math.max(0.84, cfg.TEMP * 1.65);
      const slotWeights = [new Float64Array(V), new Float64Array(V), new Float64Array(V), new Float64Array(V)];
      const slotDenom = Math.max(1, total / 4) + 0.35 * V;
      const tailBoost = cfg.TAIL_FLOOR > 0 ? (1 + cfg.TAIL_FLOOR * 22) : 1.0;

      for (let i = 0; i < V; i++) {
        const w = activeVocab[i];
        const mp = marg[w] / total;
        mProbs[i] = mp;
        const tFlag = prep.tailSet.has(w) ? 1 : 0;
        isTailArr[i] = tFlag;
        const aFlag = (anchoredSet && anchoredSet.has(w)) ? 1 : 0;
        isAnchorArr[i] = aFlag;
        const mPow = Math.pow(Math.max(1e-9, mp), blurExp) * (tFlag ? tailBoost : 1.0) * (aFlag ? 1.35 : 1.0);
        for (let sb = 0; sb < 4; sb++) {
          const sp = ((slot[sb][w] || 0) + 0.35) / slotDenom;
          slotWeights[sb][i] = Math.pow(Math.max(1e-12, mPow * (0.4 + 0.6 * sp)), invT);
        }
      }

      const boost1 = new Float64Array(32);
      const boost2 = new Float64Array(32);
      for (let c = 0; c < 32; c++) {
        boost1[c] = Math.pow(1 + 6.5 * c, invT);
        boost2[c] = Math.pow(1 + 3.0 * c, invT);
      }
      const rep1 = Math.pow(0.32, invT);
      const rep2 = Math.pow(0.10, invT);

      // Convert dense string hash maps into compact sparse integer [vi, mult] lists
      function sparsify(mapObj, boostTbl) {
        const out = Object.create(null);
        for (const k in mapObj) {
          const inner = mapObj[k];
          const pairs = [];
          for (const w in inner) {
            const vi = vocabIndex[w];
            if (vi === undefined) continue;
            const c = inner[w];
            pairs.push(vi, boostTbl[c < 31 ? c : 31]);
          }
          if (pairs.length) out[k] = pairs;
        }
        return out;
      }

      const l1Sp = sparsify(left1, boost1);
      const r1Sp = sparsify(right1, boost1);
      const l2Sp = cfg.ORDER === 2 ? sparsify(left2, boost2) : null;
      const r2Sp = cfg.ORDER === 2 ? sparsify(right2, boost2) : null;

      const top8 = activeVocab
        .map((w) => ({ w, c: marg[w] }))
        .sort((a, b) => b.c - a.c || a.w.localeCompare(b.w))
        .slice(0, 8);
      const top8Set = new Set(top8.map((x) => x.w));
      return { marg, mProbs, slotWeights, rep1, rep2, l1Sp, r1Sp, l2Sp, r2Sp, vocabIndex, activeVocab, total, top8Set };
    }

    function denoiseTrajectory(kernel, curCounts, rng, recordSteps, rescuedAcc) {
      const seq = new Array(SEQ_LEN).fill("[MASK]");
      const conf = new Array(SEQ_LEN).fill(0);
      const steps = recordSteps ? [] : null;
      const vocab = kernel.activeVocab.length ? kernel.activeVocab : prep.baseVocab;
      const V = vocab.length;
      const usedCounts = new Uint8Array(V);
      const probs = new Float64Array(V);
      const rep1 = kernel.rep1;
      const rep2 = kernel.rep2;
      const usedIds = [];
      let specBitsSum = 0;
      let specCount = 0;

      for (let t = 0; t < UNMASK_SCHEDULE.length; t++) {
        const toReveal = UNMASK_SCHEDULE[t];
        const candidates = [];

        for (let pos = 0; pos < SEQ_LEN; pos++) {
          if (seq[pos] !== "[MASK]") continue;
          const sb = (pos >> 2) & 3;
          probs.set(kernel.slotWeights[sb]);

          // Apply sparse neighbor boosts (typically 1-4 entries instead of scanning all V!)
          if (pos > 0 && seq[pos - 1] !== "[MASK]") {
            const sp = kernel.l1Sp[seq[pos - 1]];
            if (sp) for (let i = 0; i < sp.length; i += 2) probs[sp[i]] *= sp[i + 1];
          }
          if (pos + 1 < SEQ_LEN && seq[pos + 1] !== "[MASK]") {
            const sp = kernel.r1Sp[seq[pos + 1]];
            if (sp) for (let i = 0; i < sp.length; i += 2) probs[sp[i]] *= sp[i + 1];
          }
          if (kernel.l2Sp && pos > 1 && seq[pos - 2] !== "[MASK]") {
            const sp = kernel.l2Sp[seq[pos - 2]];
            if (sp) for (let i = 0; i < sp.length; i += 2) probs[sp[i]] *= sp[i + 1];
          }
          if (kernel.r2Sp && pos + 2 < SEQ_LEN && seq[pos + 2] !== "[MASK]") {
            const sp = kernel.r2Sp[seq[pos + 2]];
            if (sp) for (let i = 0; i < sp.length; i += 2) probs[sp[i]] *= sp[i + 1];
          }

          // Apply sparse intra-sequence repetition dampening only to already-used token IDs
          for (let ui = 0; ui < usedIds.length; ui++) {
            const vi = usedIds[ui];
            const rc = usedCounts[vi];
            probs[vi] *= (rc === 1 ? rep1 : rep2);
          }

          let sumS = 0;
          for (let vi = 0; vi < V; vi++) sumS += probs[vi];

          let klBits = 0;
          const invSum = sumS > 0 ? 1 / sumS : 0;
          for (let vi = 0; vi < V; vi++) {
            const p = invSum > 0 ? probs[vi] * invSum : 1 / V;
            probs[vi] = p;
            if (recordSteps && p > 1e-6) {
              const q = Math.max(1e-9, kernel.mProbs[vi] || (1 / V));
              klBits += p * Math.log2(p / q);
            }
          }

          let r = rng();
          let pickedIdx = V - 1;
          for (let vi = 0; vi < V; vi++) {
            r -= probs[vi];
            if (r <= 0) {
              pickedIdx = vi;
              break;
            }
          }
          candidates.push({
            pos,
            vi: pickedIdx,
            word: vocab[pickedIdx],
            conf: probs[pickedIdx],
            klBits: Math.max(0, klBits),
            tie: rng() * 1e-5
          });
        }

        candidates.sort((a, b) => (b.conf + b.tie) - (a.conf + a.tie));
        const newlyUnmasked = [];
        for (let k = 0; k < Math.min(toReveal, candidates.length); k++) {
          let chosenWord = candidates[k].word;
          let chosenVi = candidates[k].vi;
          let chosenConf = candidates[k].conf;

          if (cfg.TAIL_FLOOR > 0 && t >= 1 && rng() < cfg.TAIL_FLOOR * 2.15) {
            const endangered = prep.tailList.filter((w) => (curCounts[w] || 0) <= 1 && (!ablatedSet || !ablatedSet.has(w)));
            const pool = endangered.length ? endangered : prep.tailList.filter((w) => !ablatedSet || !ablatedSet.has(w));
            if (pool.length) {
              chosenWord = pool[Math.floor(rng() * pool.length)];
              const mapped = kernel.vocabIndex[chosenWord];
              chosenVi = mapped !== undefined ? mapped : -1;
              chosenConf = Math.max(0.36, Math.min(0.88, chosenConf + 0.28));
              if (rescuedAcc) rescuedAcc.add(chosenWord);
            }
          }

          const pos = candidates[k].pos;
          seq[pos] = chosenWord;
          if (chosenVi >= 0 && chosenVi < V) {
            if (usedCounts[chosenVi] === 0) usedIds.push(chosenVi);
            usedCounts[chosenVi]++;
          }
          conf[pos] = Number(Math.max(0.05, Math.min(0.99, chosenConf)).toFixed(3));
          newlyUnmasked.push(pos);
          if (recordSteps) {
            specBitsSum += candidates[k].klBits;
            specCount++;
          }
        }

        if (recordSteps) {
          let confSum = 0;
          let unm = 0;
          for (let i = 0; i < SEQ_LEN; i++) {
            if (seq[i] !== "[MASK]") {
              confSum += conf[i];
              unm++;
            }
          }
          steps.push({
            t: t + 1,
            tokens: seq.slice(),
            confidences: conf.slice(),
            newlyUnmasked,
            unmaskedCount: unm,
            meanConfidence: Number((confSum / Math.max(1, unm)).toFixed(3))
          });
        }
      }

      return {
        tokens: seq,
        steps,
        meanConfidence: steps ? steps[steps.length - 1].meanConfidence : 0,
        specificityBits: Number((specBitsSum / Math.max(1, specCount)).toFixed(3))
      };
    }

    const baseKernel = fitBidirectionalKernel(prep.startTokens);
    const baseProbe = denoiseTrajectory(baseKernel, prep.baseCounts, mulberry32(2026040), true, null);
    const baseSpec = Math.max(0.25, baseProbe.specificityBits);

    let cur = prep.startTokens.slice();
    const generations = [];
    let pendingRescued = new Set();

    for (let g = 0; g <= 10; g++) {
      const counts = countMap(cur);
      const kernel = fitBidirectionalKernel(cur);
      const vizRng = mulberry32(2026049 + g * 83);
      const trace = g === 0 ? baseProbe : denoiseTrajectory(kernel, counts, vizRng, true, null);

      // Compute Mode-Averaging / Grey-Blur Score % (0..100)
      let headMass = 0;
      for (const w in counts) {
        if (kernel.top8Set.has(w)) headMass += counts[w];
      }
      const headFrac = headMass / Math.max(1, cur.length);
      const tailAliveFrac = prep.tailList.filter((w) => counts[w] > 0).length / Math.max(1, prep.tailList.length);
      const specRetention = Math.min(1, trace.specificityBits / baseSpec);
      const rawBlur = 0.42 * headFrac + 0.38 * (1 - tailAliveFrac) + 0.20 * (1 - specRetention);
      const greyBlurPct = Math.max(0, Math.min(100, Math.round(rawBlur * 100)));

      const viz = {
        kind: "diffusion-unmask",
        totalSteps: UNMASK_SCHEDULE.length,
        steps: trace.steps,
        greyBlurPct,
        meanStepConfidence: trace.meanConfidence,
        contextSpecificityBits: trace.specificityBits
      };

      generations.push(buildCommonGenRecord(g, cur, prep, cfg, ablatedSet, pendingRescued, viz));
      if (g === 10) break;

      const rng = mulberry32(202604 + g * 251);
      const targetLen = prep.baseTokens.length;
      const synthLen = Math.max(SEQ_LEN, Math.round(targetLen * (1 - cfg.HUMAN_MIX)));
      const humanLen = Math.max(0, targetLen - synthLen);
      const next = [];
      const rescuedNow = new Set();

      const numTraj = Math.ceil(synthLen / SEQ_LEN);
      for (let ti = 0; ti < numTraj && next.length < synthLen; ti++) {
        const traj = denoiseTrajectory(kernel, counts, rng, false, rescuedNow);
        for (let k = 0; k < traj.tokens.length && next.length < synthLen; k++) {
          next.push(traj.tokens[k]);
        }
      }

      if (humanLen > 0) {
        const hStart = Math.floor(rng() * prep.baseTokens.length);
        for (let i = 0; i < humanLen; i++) {
          const cand = prep.baseTokens[(hStart + i) % prep.baseTokens.length];
          if (!ablatedSet || !ablatedSet.has(cand)) next.push(cand);
        }
      }

      if (anchoredSet && anchoredSet.size > 0) {
        anchoredSet.forEach((w) => {
          if (prep.basePositions[w] && (!ablatedSet || !ablatedSet.has(w))) {
            const idx = prep.basePositions[w][0];
            next.push(w);
            next.push(prep.baseTokens[(idx + 1) % prep.baseTokens.length]);
            rescuedNow.add(w);
          }
        });
      }

      pendingRescued = rescuedNow;
      cur = next;
    }

    return {
      speciesId: "text-diffusion",
      meta: SPECIES_META[3],
      cfg,
      corpusKey: prep.corpusKey,
      baseTokens: prep.baseTokens.slice(),
      baseVocab: prep.baseVocab.slice(),
      baseCounts: prep.baseCounts,
      tailSet: prep.tailSet,
      generations
    };
  }

  // =========================================================================
  // 7. SPECIES 5: WHITE-BOX TOP-K SAE (6 FEATURES) + TITANS SURPRISE GATE
  // =========================================================================
  const SAE_FEATURE_SEEDS = Object.freeze([
    {
      name: "Water/Pond",
      seeds: ["pond", "water", "frog", "ripples", "river", "reeds", "dew", "rain", "stillness", "sea", "waves", "tears"]
    },
    {
      name: "Season/Wind",
      seeds: ["autumn", "wind", "winter", "leaf", "maple", "cedar", "bamboo", "cicada", "shell", "crane", "wing", "moss", "stone", "cloud", "mist", "path"]
    },
    {
      name: "Light/Flame",
      seeds: ["lantern", "flame", "moon", "crescent", "star", "silver", "crimson", "emerald", "amber", "gold", "shining", "gleam", "light", "ember", "flare", "shines", "dusk"]
    },
    {
      name: "Land/Freedom",
      seeds: ["america", "beautiful", "skies", "grain", "purple", "mountain", "majesties", "plain", "grace", "brotherhood", "freedom", "liberty", "pilgrim", "heroes", "country", "patriot", "cities", "wilderness", "soul", "law"]
    },
    {
      name: "Cosmos/Void",
      seeds: ["cosmos", "cosmic", "void", "vacuum", "expanse", "recombination", "thermal", "echo", "distant", "stars", "horizon", "symmetry", "primordial", "expanding", "fabric", "causal", "cones", "photons", "equilibrium", "memory"]
    },
    {
      name: "Cliché/Echo",
      seeds: ["the", "and", "for", "of", "to", "in", "a", "into", "across", "above", "under", "on", "from", "by", "through", "thy", "his"]
    }
  ]);

  function runSaeTitans(cfg, opts) {
    const DIM = 16;
    const TOP_K = 2;
    const prep = prepareCorpus(cfg, opts.ablatedSet);
    const ablatedSet = opts.ablatedSet;
    const anchoredSet = opts.anchoredSet;
    const wordEmb = getDistributionalEmbeddings(prep, DIM, 202605);
    const V = prep.baseVocab.length;

    const saeDirs = new Array(5);
    const seedSets = SAE_FEATURE_SEEDS.map((f) => new Set(f.seeds));
    for (let f = 0; f < 5; f++) {
      const vec = new Float64Array(DIM);
      let hits = 0;
      for (let i = 0; i < V; i++) {
        if (seedSets[f].has(prep.baseVocab[i])) {
          for (let d = 0; d < DIM; d++) vec[d] += wordEmb[i][d];
          hits++;
        }
      }
      if (hits === 0) {
        vec[f % DIM] = 1;
        vec[(f + 5) % DIM] = -0.5;
      }
      saeDirs[f] = normalizeVec(vec);
    }

    function decomposeSae(tokens, counts) {
      const total = Math.max(1, tokens.length);
      const featSums = new Float64Array(6);
      const featActive = new Float64Array(6);
      const featWordContrib = [
        Object.create(null), Object.create(null), Object.create(null),
        Object.create(null), Object.create(null), Object.create(null)
      ];

      for (let i = 0; i < tokens.length; i++) {
        const w = tokens[i];
        const id = prep.wordToId[w];
        if (id === undefined) continue;
        const ev = wordEmb[id];
        const pre = new Float64Array(6);

        for (let f = 0; f < 5; f++) {
          const proj = dot(saeDirs[f], ev);
          const lexBonus = seedSets[f].has(w) ? 0.58 : 0;
          pre[f] = Math.max(0, proj * 0.65 + lexBonus - 0.12);
        }

        // Feature 5 (Cliché/Echo): fires ONLY on genuinely dominant self-echoes
        // (high corpus share > 4.5% AND excess repetition above Gen 0, not rare rescued words!)
        const pCur = (counts[w] || 0) / total;
        const pBase = (prep.baseCounts[w] || 1) / Math.max(1, prep.baseTokens.length);
        const excessShare = Math.max(0, pCur - Math.max(0.042, pBase * 1.45));
        const glueBase = (seedSets[5].has(w) && pCur > 0.045) ? 0.16 : 0;
        const surprise = -Math.log2(Math.max(1e-9, pCur));
        const lowSurpBoost = surprise < 4.2 ? (4.2 - surprise) * 0.38 : 0;
        pre[5] = Math.max(0, glueBase + excessShare * 6.5 + lowSurpBoost);

        // Exact Top-K (K=2) sparse activation selection
        let best1 = -1;
        let val1 = 0;
        let best2 = -1;
        let val2 = 0;
        for (let f = 0; f < 6; f++) {
          if (pre[f] > val1) {
            best2 = best1;
            val2 = val1;
            best1 = f;
            val1 = pre[f];
          } else if (pre[f] > val2) {
            best2 = f;
            val2 = pre[f];
          }
        }
        const chosen = [];
        if (best1 >= 0 && val1 > 0.04) chosen.push({ f: best1, v: val1 });
        if (best2 >= 0 && val2 > 0.04 && chosen.length < TOP_K) chosen.push({ f: best2, v: val2 });

        for (let c = 0; c < chosen.length; c++) {
          const { f, v } = chosen[c];
          featSums[f] += v;
          featActive[f] += 1;
          featWordContrib[f][w] = (featWordContrib[f][w] || 0) + v;
        }
      }

      let maxSum = 1e-6;
      for (let f = 0; f < 6; f++) {
        if (featSums[f] > maxSum) maxSum = featSums[f];
      }

      const features = new Array(6);
      for (let f = 0; f < 6; f++) {
        const rankedWords = Object.keys(featWordContrib[f])
          .map((w) => ({ w, s: featWordContrib[f][w] }))
          .sort((a, b) => b.s - a.s || a.w.localeCompare(b.w))
          .slice(0, 4)
          .map((x) => x.w);
        features[f] = {
          name: SAE_FEATURE_SEEDS[f].name,
          score: Number(Math.min(1, featSums[f] / (total * 0.42)).toFixed(3)),
          relativeShare: Number((featSums[f] / maxSum).toFixed(3)),
          activePct: Math.round((featActive[f] / total) * 100),
          topWords: rankedWords
        };
      }
      return features;
    }

    const fastMem = Object.create(null);
    const fastMemBi = Object.create(null);
    function seedFastMem(tokens, weight) {
      const L = tokens.length;
      for (let i = 0; i < L; i++) {
        const w1 = tokens[i];
        const w2 = tokens[(i + 1) % L];
        const w3 = tokens[(i + 2) % L];
        if (!ablatedSet || !ablatedSet.has(w2)) {
          if (!fastMem[w1]) fastMem[w1] = Object.create(null);
          fastMem[w1][w2] = (fastMem[w1][w2] || 0) + weight;
        }
        if (cfg.ORDER === 2 && (!ablatedSet || !ablatedSet.has(w3))) {
          const k = w1 + "\0" + w2;
          if (!fastMemBi[k]) fastMemBi[k] = Object.create(null);
          fastMemBi[k][w3] = (fastMemBi[k][w3] || 0) + weight;
        }
      }
    }
    seedFastMem(prep.startTokens, 1.0);

    // Surprise S(w) = -log2 p(w), gated at 5.15 bits (accepts rare/informative tokens, rejects repetitive glue/clichés)
    const surpriseThreshold = 5.15;
    function computeSurpriseStats(tokens, counts, thresholdBits) {
      const total = Math.max(1, tokens.length);
      let sSum = 0;
      let passed = 0;
      for (let i = 0; i < tokens.length; i++) {
        const p = Math.max(1e-9, (counts[tokens[i]] || 0) / total);
        const s = -Math.log2(p);
        sSum += s;
        if (s >= thresholdBits) passed++;
      }
      return {
        meanSurpriseBits: Number((sSum / total).toFixed(2)),
        acceptPct: Math.round((passed / total) * 100)
      };
    }

    let cur = prep.startTokens.slice();
    const generations = [];
    let pendingRescued = new Set();

    for (let g = 0; g <= 10; g++) {
      const counts = countMap(cur);
      const features = decomposeSae(cur, counts);
      const sStats = computeSurpriseStats(cur, counts, surpriseThreshold);

      const viz = {
        kind: "sae-titans",
        topK: TOP_K,
        features,
        meanSurpriseBits: sStats.meanSurpriseBits,
        writeGateAcceptPct: sStats.acceptPct,
        echoRejectedPct: 100 - sStats.acceptPct,
        gateThresholdBits: surpriseThreshold,
        clicheScore: features[5].score
      };

      generations.push(buildCommonGenRecord(g, cur, prep, cfg, ablatedSet, pendingRescued, viz));
      if (g === 10) break;

      const rng = mulberry32(202605 + g * 277);
      const targetLen = prep.baseTokens.length;
      const synthLen = Math.max(4, Math.round(targetLen * (1 - cfg.HUMAN_MIX)));
      const humanLen = Math.max(0, targetLen - synthLen);
      const next = [];
      const rescuedNow = new Set();

      const startIdx = Math.floor(rng() * Math.max(1, cur.length - 2));
      next.push(cur[startIdx]);
      if (cfg.ORDER === 2 && synthLen > 1) {
        next.push(cur[(startIdx + 1) % cur.length]);
      }

      while (next.length < synthLen) {
        if (cfg.TAIL_FLOOR > 0 && rng() < cfg.TAIL_FLOOR * 1.15) {
          const endangered = prep.tailList.filter((w) => (counts[w] || 0) <= 1 && (!ablatedSet || !ablatedSet.has(w)));
          const pool = endangered.length ? endangered : prep.tailList.filter((w) => !ablatedSet || !ablatedSet.has(w));
          if (pool.length) {
            const pick = pool[Math.floor(rng() * pool.length)];
            const occ = prep.basePositions[pick];
            const idx = occ[Math.floor(rng() * occ.length)];
            rescuedNow.add(pick);
            for (let k = 0; k < 3 && next.length < synthLen; k++) {
              const cand = prep.baseTokens[(idx + k) % prep.baseTokens.length];
              if (!ablatedSet || !ablatedSet.has(cand)) next.push(cand);
            }
            continue;
          }
        }

        const w1 = next[next.length - 1];
        let dist = null;
        if (cfg.ORDER === 2 && next.length >= 2) {
          dist = fastMemBi[next[next.length - 2] + "\0" + w1];
        }
        if (!dist) dist = fastMem[w1];

        let picked = null;
        if (dist) {
          if (cfg.TAIL_FLOOR > 0) {
            const gated = Object.create(null);
            for (const cand in dist) {
              if (ablatedSet && ablatedSet.has(cand)) continue;
              const pCur = (counts[cand] || 0.5) / Math.max(1, cur.length);
              const surp = -Math.log2(Math.max(1e-9, pCur));
              const clichePenalty = surp < surpriseThreshold ? Math.max(0.20, 1 - cfg.TAIL_FLOOR * 3.8) : (1 + cfg.TAIL_FLOOR * 2.4);
              gated[cand] = dist[cand] * clichePenalty;
            }
            picked = sampleWeighted(gated, Math.max(cfg.TEMP, 0.55), rng);
          } else {
            picked = sampleWeighted(dist, cfg.TEMP, rng);
          }
        }
        next.push(picked || cur[Math.floor(rng() * cur.length)]);
      }

      if (humanLen > 0) {
        const hStart = Math.floor(rng() * prep.baseTokens.length);
        for (let i = 0; i < humanLen; i++) {
          const cand = prep.baseTokens[(hStart + i) % prep.baseTokens.length];
          if (!ablatedSet || !ablatedSet.has(cand)) next.push(cand);
        }
      }

      if (anchoredSet && anchoredSet.size > 0) {
        anchoredSet.forEach((w) => {
          if (prep.basePositions[w] && (!ablatedSet || !ablatedSet.has(w))) {
            const idx = prep.basePositions[w][0];
            next.push(w);
            next.push(prep.baseTokens[(idx + 1) % prep.baseTokens.length]);
            rescuedNow.add(w);
          }
        });
      }

      // Titans Fast-Weight Update Rule: M_{t+1} = (1 - forget) * M_t + gate(S(w)) * delta_M
      const nextCounts = countMap(next);
      const nextTotal = Math.max(1, next.length);
      const forgetRate = cfg.TAIL_FLOOR > 0 ? 0.14 : (cfg.HUMAN_MIX > 0 ? 0.25 : 0.70);
      for (const w1 in fastMem) {
        const row = fastMem[w1];
        for (const w2 in row) {
          row[w2] *= (1 - forgetRate);
          if (row[w2] < 0.02) delete row[w2];
        }
      }
      for (const k in fastMemBi) {
        const row = fastMemBi[k];
        for (const w3 in row) {
          row[w3] *= (1 - forgetRate);
          if (row[w3] < 0.02) delete row[w3];
        }
      }

      let pastSurprise = 5.4;
      const eta = 0.35;
      for (let i = 0; i < next.length; i++) {
        const w1 = next[i];
        const w2 = next[(i + 1) % next.length];
        const w3 = next[(i + 2) % next.length];
        const p2 = Math.max(1e-9, (nextCounts[w2] || 0) / nextTotal);
        const s2 = -Math.log2(p2);
        pastSurprise = eta * pastSurprise + (1 - eta) * s2;

        let writeWeight = 1.0;
        if (cfg.TAIL_FLOOR > 0) {
          writeWeight = pastSurprise < surpriseThreshold ? 0.08 : (0.85 + 0.35 * (pastSurprise - surpriseThreshold));
        }
        if (!ablatedSet || !ablatedSet.has(w2)) {
          if (!fastMem[w1]) fastMem[w1] = Object.create(null);
          fastMem[w1][w2] = (fastMem[w1][w2] || 0) + writeWeight;
        }
        if (cfg.ORDER === 2 && (!ablatedSet || !ablatedSet.has(w3))) {
          const k = w1 + "\0" + w2;
          if (!fastMemBi[k]) fastMemBi[k] = Object.create(null);
          fastMemBi[k][w3] = (fastMemBi[k][w3] || 0) + writeWeight;
        }
      }

      if (cfg.HUMAN_MIX > 0) {
        seedFastMem(prep.startTokens, cfg.HUMAN_MIX * 1.4);
      }

      pendingRescued = rescuedNow;
      cur = next;
    }

    return {
      speciesId: "sae-titans",
      meta: SPECIES_META[4],
      cfg,
      corpusKey: prep.corpusKey,
      baseTokens: prep.baseTokens.slice(),
      baseVocab: prep.baseVocab.slice(),
      baseCounts: prep.baseCounts,
      tailSet: prep.tailSet,
      generations
    };
  }

  // =========================================================================
  // 8. UNIFIED DISPATCHER & SAFE CONFIG PARSER / FORMATTER
  // =========================================================================
  const RUNNERS = Object.create(null);
  RUNNERS["markov"] = runMarkov;
  RUNNERS["embedding-rag"] = runEmbeddingRag;
  RUNNERS["attention-weights"] = runAttentionWeights;
  RUNNERS["text-diffusion"] = runTextDiffusion;
  RUNNERS["sae-titans"] = runSaeTitans;

  function runSpecies(speciesId, rawCfg, options) {
    const id = typeof speciesId === "string" && Object.prototype.hasOwnProperty.call(RUNNERS, speciesId)
      ? speciesId
      : "markov";
    const cfg = normalizeConfig(rawCfg);
    const opts = normalizeOptions(options);
    return RUNNERS[id](cfg, opts);
  }

  function runAllSpecies(rawCfg, options) {
    const out = Object.create(null);
    for (let i = 0; i < SPECIES_IDS.length; i++) {
      const id = SPECIES_IDS[i];
      out[id] = runSpecies(id, rawCfg, options);
    }
    return out;
  }

  function runSimulation(rawCfg, ablatedSet, anchoredSet) {
    return runSpecies("markov", rawCfg, { ablatedSet, anchoredSet });
  }

  function formatConfigCode(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    return [
      `const CORPUS     = "${cfg.CORPUS}"; // 1 [DATA] basho|america|cosmos`,
      `const HUMAN_MIX  = ${cfg.HUMAN_MIX.toFixed(2)};    // 2 [DATA] 0.00 -> 0.25`,
      `const ORDER      = ${cfg.ORDER};       // 3 [LOGIC] 1 -> 2 bigram`,
      `const TEMP       = ${cfg.TEMP.toFixed(2)};    // 4 [LOGIC] 0.45 -> 1.15`,
      `const TAIL_FLOOR = ${cfg.TAIL_FLOOR.toFixed(2)};    // 5 [LOGIC] 0.00 -> 0.15 prism`
    ].join("\n");
  }

  function parseConfigCode(src, fallbackCfg) {
    const next = normalizeConfig(fallbackCfg || BASELINE_CFG);
    const errors = [];
    const text = String(src || "");
    const corpusM = text.match(/CORPUS\s*=\s*["'`]([a-zA-Z0-9_-]+)["'`]/);
    if (corpusM) {
      const key = corpusM[1].toLowerCase();
      if (Object.prototype.hasOwnProperty.call(CORPORA, key)) next.CORPUS = key;
      else errors.push(`Unknown CORPUS "${corpusM[1]}" (use "basho", "america", or "cosmos")`);
    }
    const mixM = text.match(/HUMAN_MIX\s*=\s*(-?[0-9]*\.?[0-9]+)/);
    if (mixM && Number.isFinite(Number(mixM[1]))) next.HUMAN_MIX = Math.max(0, Math.min(0.6, Number(mixM[1])));
    const orderM = text.match(/ORDER\s*=\s*(-?[0-9]+)/);
    if (orderM) next.ORDER = parseInt(orderM[1], 10) >= 2 ? 2 : 1;
    const tempM = text.match(/TEMP\s*=\s*(-?[0-9]*\.?[0-9]+)/);
    if (tempM && Number.isFinite(Number(tempM[1]))) next.TEMP = Math.max(0.2, Math.min(2.0, Number(tempM[1])));
    const tailM = text.match(/TAIL_FLOOR\s*=\s*(-?[0-9]*\.?[0-9]+)/);
    if (tailM && Number.isFinite(Number(tailM[1]))) next.TAIL_FLOOR = Math.max(0, Math.min(0.4, Number(tailM[1])));
    return { cfg: next, errors };
  }

  function diffSummary(rawCfg) {
    const cfg = normalizeConfig(rawCfg);
    const diffs = [];
    if (cfg.CORPUS !== BASELINE_CFG.CORPUS) diffs.push(`CORPUS="${cfg.CORPUS}"`);
    if (Math.abs(cfg.HUMAN_MIX - BASELINE_CFG.HUMAN_MIX) > 0.001) diffs.push(`HUMAN_MIX=${cfg.HUMAN_MIX.toFixed(2)}`);
    if (cfg.ORDER !== BASELINE_CFG.ORDER) diffs.push(`ORDER=${cfg.ORDER}`);
    if (Math.abs(cfg.TEMP - BASELINE_CFG.TEMP) > 0.001) diffs.push(`TEMP=${cfg.TEMP.toFixed(2)}`);
    if (Math.abs(cfg.TAIL_FLOOR - BASELINE_CFG.TAIL_FLOOR) > 0.001) diffs.push(`TAIL_FLOOR=${cfg.TAIL_FLOOR.toFixed(2)}`);
    return diffs.length ? `${diffs.length} edit${diffs.length > 1 ? "s" : ""}: ${diffs.join(" · ")}` : "Baseline (0 edits)";
  }

  return Object.freeze({
    CORPORA,
    BASELINE_CFG,
    PRESETS,
    SPECIES_META,
    SPECIES_IDS,
    runSpecies,
    runAllSpecies,
    runSimulation,
    parseConfigCode,
    formatConfigCode,
    diffSummary,
    normalizeConfig,
    mulberry32,
    tokenize,
    countMap,
    computeEntropy
  });
});
