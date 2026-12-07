"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const M = require("./ouroboros-models.js");

const BANNED_WRAPPERS = [
  "oh-my-claudecode",
  "oh-my-codex",
  "oh-my-openagent",
  "oh-my-antigravity",
  "oh-my-pi",
  "ruflo",
  "claude-flow",
  "hcom",
  "BMAD-METHOD",
  "code-review-graph",
  "claude-squad",
  "archon",
  "claude-mem",
  "semble"
];

function assertNoNaNOrInfinity(value, trail = "root") {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `Non-finite number at ${trail}: ${value}`);
    return;
  }
  if (value instanceof Set) {
    for (const item of value) assertNoNaNOrInfinity(item, `${trail}.Set`);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoNaNOrInfinity(value[i], `${trail}[${i}]`);
    }
    return;
  }
  if (value && typeof value === "object") {
    for (const k of Object.keys(value)) {
      assertNoNaNOrInfinity(value[k], `${trail}.${k}`);
    }
  }
}

function serializeResult(res) {
  return JSON.stringify(res, (_k, v) => (v instanceof Set ? Array.from(v).sort() : v));
}

test("1. Module API, hygiene, zero eval/Math.random, zero path leaks, and OSI-clean SPECIES_META", () => {
  const src = fs.readFileSync(path.join(__dirname, "ouroboros-models.js"), "utf8");
  assert.doesNotMatch(src, /\beval\s*\(/, "Must not use eval()");
  assert.doesNotMatch(src, /\bnew\s+Function\s*\(/, "Must not use new Function()");
  assert.doesNotMatch(src, /Math\.random\s*\(/, "Must not use Math.random()");
  assert.doesNotMatch(src, /\/Users\/|\/home\//, "Must not leak local filesystem paths");

  assert.deepEqual(Object.keys(M.CORPORA), ["basho", "america", "cosmos"]);
  assert.deepEqual(M.SPECIES_IDS, [
    "markov",
    "embedding-rag",
    "attention-weights",
    "text-diffusion",
    "sae-titans"
  ]);
  assert.equal(M.SPECIES_META.length, 5);
  assert.equal(M.PRESETS.length, 7);

  for (const meta of M.SPECIES_META) {
    assert.ok(meta.id && meta.shortName && meta.paradigm && meta.collapseMode && meta.realWeightNote);
    assert.ok(Array.isArray(meta.repos) && meta.repos.length >= 3);
    for (const repo of meta.repos) {
      assert.ok(repo.full_name && repo.url.startsWith("https://github.com/") && repo.spdx);
      for (const banned of BANNED_WRAPPERS) {
        assert.ok(
          !repo.full_name.toLowerCase().includes(banned.toLowerCase()),
          `Banned wrapper referenced: ${repo.full_name}`
        );
      }
    }
  }
});

test("2. Species 1 (markov) reproduces all 7 canonical Gen 8 percentages exactly", () => {
  const expected = {
    baseline: 13,
    edit1: 3,
    edit2: 56,
    edit3: 21,
    edit4: 29,
    edit5: 68,
    rescue: 85
  };
  for (const preset of M.PRESETS) {
    const res = M.runSpecies("markov", preset.cfg);
    assert.equal(res.generations.length, 11);
    assert.equal(
      res.generations[8].vocabPct,
      expected[preset.id],
      `Markov preset ${preset.id} Gen 8 vocabPct mismatch`
    );
    assert.equal(res.generations[0].vocabPct, 100);
    assert.equal(res.generations[0].tailPct, 100);
  }
  // Drop-in compatibility alias
  const legacy = M.runSimulation(M.BASELINE_CFG);
  assert.equal(legacy.generations[8].vocabPct, 13);
});

test("3. Unified return contract & zero NaN/Infinity across all 5 species x 7 presets", () => {
  for (const sp of M.SPECIES_IDS) {
    for (const preset of M.PRESETS) {
      const res = M.runSpecies(sp, preset.cfg);
      assert.equal(res.speciesId, sp);
      assert.equal(res.corpusKey, preset.cfg.CORPUS);
      assert.ok(Array.isArray(res.baseVocab) && res.baseVocab.length > 50);
      assert.ok(res.tailSet instanceof Set && res.tailSet.size > 30);
      assert.equal(res.generations.length, 11);

      for (let g = 0; g <= 10; g++) {
        const gen = res.generations[g];
        assert.equal(gen.g, g);
        assert.ok(Array.isArray(gen.tokens) && gen.tokens.length >= 16);
        assert.equal(Object.getPrototypeOf(gen.counts), null, "counts map must be null-prototype");
        assert.equal(Object.getPrototypeOf(gen.uni), null, "uni map must be null-prototype");
        assert.equal(Object.getPrototypeOf(gen.bi), null, "bi map must be null-prototype");
        assert.ok(gen.vocabPct >= 0 && gen.vocabPct <= 100);
        assert.ok(gen.tailPct >= 0 && gen.tailPct <= 100);
        assert.ok(gen.entropy >= 0);
        assert.ok(Array.isArray(gen.sampleTokens) && gen.sampleTokens.length > 0);
        assert.equal(typeof gen.sample, "string");
        assert.ok(gen.rescued instanceof Set);
        assert.ok(gen.topWords instanceof Set);
        assert.ok(gen.viz && typeof gen.viz === "object");
      }
      assertNoNaNOrInfinity(res, `${sp}:${preset.id}`);
    }
  }
});

test("4. Distinct collapse vs rescue deltas on every one of the 5 species (Basho & Cosmos)", () => {
  const rescueCfg = M.PRESETS.find((p) => p.id === "rescue").cfg;
  const edit2Cfg = M.PRESETS.find((p) => p.id === "edit2").cfg;
  const edit5Cfg = M.PRESETS.find((p) => p.id === "edit5").cfg;

  for (const corpus of ["basho", "cosmos"]) {
    const baseCfg = { ...M.BASELINE_CFG, CORPUS: corpus };
    const rCfg = { ...rescueCfg, CORPUS: corpus };
    const hCfg = { ...edit2Cfg, CORPUS: corpus };
    const tCfg = { ...edit5Cfg, CORPUS: corpus };

    for (const sp of M.SPECIES_IDS) {
      const baseG8 = M.runSpecies(sp, baseCfg).generations[8];
      const rescG8 = M.runSpecies(sp, rCfg).generations[8];
      const humG8 = M.runSpecies(sp, hCfg).generations[8];
      const tailG8 = M.runSpecies(sp, tCfg).generations[8];

      const minRescue = corpus === "basho" ? 65 : 35;
      assert.ok(
        rescG8.vocabPct - baseG8.vocabPct >= minRescue,
        `${sp} (${corpus}) expected >=${minRescue}pp vocab rescue, got ${baseG8.vocabPct}% -> ${rescG8.vocabPct}%`
      );
      assert.ok(
        rescG8.tailPct - baseG8.tailPct >= minRescue,
        `${sp} (${corpus}) expected >=${minRescue}pp tail rescue, got ${baseG8.tailPct}% -> ${rescG8.tailPct}%`
      );
      assert.ok(
        humG8.vocabPct - baseG8.vocabPct >= 25,
        `${sp} (${corpus}) Edit 2 HUMAN_MIX should rescue >=25pp, got ${baseG8.vocabPct}% -> ${humG8.vocabPct}%`
      );
      assert.ok(
        tailG8.vocabPct - baseG8.vocabPct >= 25,
        `${sp} (${corpus}) Edit 5 TAIL_FLOOR should rescue >=25pp, got ${baseG8.vocabPct}% -> ${tailG8.vocabPct}%`
      );
    }
  }
});

test("5. Species 2 (embedding-rag) 16-D PCA geometry & Self-RAG collapse invariants", () => {
  const base = M.runSpecies("embedding-rag", M.BASELINE_CFG);
  const resc = M.runSpecies("embedding-rag", M.PRESETS[6].cfg);
  const g0 = base.generations[0].viz;
  const b8 = base.generations[8].viz;
  const r8 = resc.generations[8].viz;

  assert.equal(g0.kind, "embedding-cloud");
  assert.equal(g0.dim, 16);
  assert.equal(g0.points.length, base.baseVocab.length);
  assert.equal(g0.selfRetrievalSharePct, 0);
  assert.equal(g0.dispersionPct, 100);
  assert.equal(g0.centroidDrift, 0);

  for (const pt of b8.points) {
    assert.ok(pt.x >= -1.25 && pt.x <= 1.25, `x out of bounds for ${pt.word}`);
    assert.ok(pt.y >= -1.25 && pt.y <= 1.25, `y out of bounds for ${pt.word}`);
  }

  assert.ok(b8.selfRetrievalSharePct >= 80, `Expected high self-RAG share in baseline, got ${b8.selfRetrievalSharePct}%`);
  assert.ok(r8.selfRetrievalSharePct <= 30, `Expected low self-RAG share in rescue, got ${r8.selfRetrievalSharePct}%`);
  assert.ok(r8.dispersionPct - b8.dispersionPct >= 40, `Expected wide dispersion rescue, got ${b8.dispersionPct}% -> ${r8.dispersionPct}%`);
  assert.ok(b8.centroidDrift > r8.centroidDrift * 3, `Expected higher centroid drift in baseline: ${b8.centroidDrift} vs ${r8.centroidDrift}`);
});

test("6. Species 3 (attention-weights) 8x8 causal matrices, real SGD updates, sink collapse & head ablation", () => {
  const base = M.runSpecies("attention-weights", M.BASELINE_CFG);
  const resc = M.runSpecies("attention-weights", M.PRESETS[6].cfg);
  const g0 = base.generations[0].viz;
  const b8 = base.generations[8].viz;
  const r8 = resc.generations[8].viz;

  assert.equal(g0.kind, "attention-heatmap");
  assert.equal(b8.tokens8.length, 8);
  assert.equal(b8.matrix.length, 8);
  assert.equal(b8.headMatrices.length, 2);

  // Verify exact causal row-stochastic invariant on every row of matrix and both heads
  for (const mat of [b8.matrix, b8.headMatrices[0], b8.headMatrices[1], r8.matrix]) {
    for (let i = 0; i < 8; i++) {
      let rowSum = 0;
      for (let j = 0; j < 8; j++) {
        if (j > i) assert.equal(mat[i][j], 0, `Upper triangle (${i},${j}) must be 0`);
        assert.ok(mat[i][j] >= 0 && mat[i][j] <= 1);
        rowSum += mat[i][j];
      }
      assert.ok(Math.abs(rowSum - 1) < 0.005, `Row ${i} sum must equal 1, got ${rowSum}`);
    }
  }

  // Real SGD weight evolution + attention-sink collapse vs rescue
  assert.notEqual(g0.weightNormQKV, b8.weightNormQKV, "W_Q/W_K/W_V norm must evolve via real SGD");
  assert.ok(b8.sinkConcentrationPct >= 85, `Expected sink collapse >=85%, got ${b8.sinkConcentrationPct}%`);
  assert.ok(r8.sinkConcentrationPct <= 55, `Expected rescued sink <=55%, got ${r8.sinkConcentrationPct}%`);
  assert.ok(r8.attentionEntropy - b8.attentionEntropy >= 1.2, `Expected >=1.2 bits attention entropy rescue`);

  // Head ablation changes attention matrix and generated sequence
  const h0Abl = M.runSpecies("attention-weights", M.PRESETS[6].cfg, { ablatedHead: 0 });
  const h1Abl = M.runSpecies("attention-weights", M.PRESETS[6].cfg, { ablatedHead: 1 });
  assert.equal(h0Abl.generations[8].viz.ablatedHead, 0);
  assert.equal(h1Abl.generations[8].viz.ablatedHead, 1);
  assert.notEqual(h0Abl.generations[8].sample, resc.generations[8].sample);
  assert.notEqual(h1Abl.generations[8].sample, resc.generations[8].sample);
});

test("7. Species 4 (text-diffusion) T=6 iterative unmasking snapshots & grey-blur rescue", () => {
  const base = M.runSpecies("text-diffusion", M.BASELINE_CFG);
  const resc = M.runSpecies("text-diffusion", M.PRESETS[6].cfg);
  const b8 = base.generations[8].viz;
  const r8 = resc.generations[8].viz;

  assert.equal(b8.kind, "diffusion-unmask");
  assert.equal(b8.totalSteps, 6);
  assert.equal(b8.steps.length, 6);
  assert.equal(r8.steps.length, 6);

  for (const steps of [base.generations[0].viz.steps, b8.steps, r8.steps]) {
    let prevUnmasked = 0;
    for (let s = 0; s < 6; s++) {
      assert.equal(steps[s].t, s + 1);
      assert.equal(steps[s].tokens.length, 16);
      assert.equal(steps[s].confidences.length, 16);
      assert.ok(steps[s].unmaskedCount > prevUnmasked, "Unmasked token count must strictly increase");
      prevUnmasked = steps[s].unmaskedCount;
    }
    assert.equal(steps[5].unmaskedCount, 16);
    assert.ok(!steps[5].tokens.includes("[MASK]"), "Final step must have zero [MASK] tokens");
  }

  assert.ok(b8.greyBlurPct >= 75, `Expected high grey-blur in baseline, got ${b8.greyBlurPct}%`);
  assert.ok(r8.greyBlurPct <= 35, `Expected crisp rescued diffusion <=35% blur, got ${r8.greyBlurPct}%`);
});

test("8. Species 5 (sae-titans) 6-feature Top-K SAE & Titans surprise write-gate invariants", () => {
  const expectedNames = [
    "Water/Pond",
    "Season/Wind",
    "Light/Flame",
    "Land/Freedom",
    "Cosmos/Void",
    "Cliché/Echo"
  ];
  const base = M.runSpecies("sae-titans", M.BASELINE_CFG);
  const resc = M.runSpecies("sae-titans", M.PRESETS[6].cfg);
  const cosResc = M.runSpecies("sae-titans", { ...M.PRESETS[6].cfg, CORPUS: "cosmos" });

  const b8 = base.generations[8].viz;
  const r8 = resc.generations[8].viz;
  const c8 = cosResc.generations[8].viz;

  assert.equal(b8.kind, "sae-titans");
  assert.deepEqual(b8.features.map((f) => f.name), expectedNames);
  assert.ok(b8.clicheScore >= 0.75, `Expected Cliché/Echo dominance in baseline, got ${b8.clicheScore}`);
  assert.ok(r8.clicheScore <= 0.15, `Expected Cliché/Echo suppressed in rescue, got ${r8.clicheScore}`);
  assert.ok(r8.meanSurpriseBits - b8.meanSurpriseBits >= 2.5, `Expected >=2.5 bits surprise recovery`);
  assert.ok(r8.writeGateAcceptPct - b8.writeGateAcceptPct >= 50, `Expected >=50pp write-gate acceptance recovery`);

  // Corpus semantic fidelity: Cosmos/Void must lead on rescued cosmos corpus
  const topCosmos = c8.features.slice().sort((a, b) => b.score - a.score)[0];
  assert.equal(topCosmos.name, "Cosmos/Void");
});

test("9. Token ablation & anchoring work across all 5 species", () => {
  for (const sp of M.SPECIES_IDS) {
    const abl = M.runSpecies(sp, M.BASELINE_CFG, { ablatedSet: new Set(["pond", "water"]) });
    assert.equal(abl.generations[8].counts["pond"] || 0, 0, `${sp}: ablated 'pond' leaked at G8`);
    assert.equal(abl.generations[8].counts["water"] || 0, 0, `${sp}: ablated 'water' leaked at G8`);

    const anc = M.runSpecies(sp, M.BASELINE_CFG, { anchoredSet: new Set(["cicada"]) });
    assert.ok((anc.generations[8].counts["cicada"] || 0) >= 1, `${sp}: anchored 'cicada' missing at G8`);
    assert.ok(anc.generations[8].rescued.has("cicada"), `${sp}: anchored 'cicada' not marked rescued`);
  }
});

test("10. Exact determinism across repeated invocations for all 5 species", () => {
  for (const sp of M.SPECIES_IDS) {
    const a = M.runSpecies(sp, M.PRESETS[6].cfg);
    const b = M.runSpecies(sp, M.PRESETS[6].cfg);
    assert.equal(serializeResult(a), serializeResult(b), `Non-deterministic output detected in ${sp}`);
  }
});

test("11. Safe config parser, formatter, diffSummary, and prototype-pollution hardening", () => {
  const formatted = M.formatConfigCode(M.PRESETS[6].cfg);
  const parsed = M.parseConfigCode(formatted);
  assert.equal(parsed.errors.length, 0);
  assert.deepEqual(parsed.cfg, M.PRESETS[6].cfg);

  // Unknown / prototype-pollution corpus keys rejected cleanly
  const bad = M.parseConfigCode('const CORPUS = "__proto__"; const HUMAN_MIX = 9.9; const TEMP = -4;');
  assert.equal(bad.errors.length, 1);
  assert.equal(bad.cfg.CORPUS, "basho");
  assert.equal(bad.cfg.HUMAN_MIX, 0.6);
  assert.equal(bad.cfg.TEMP, 0.2);

  assert.equal(M.diffSummary(M.BASELINE_CFG), "Baseline (0 edits)");
  assert.match(M.diffSummary(M.PRESETS[6].cfg), /^4 edits:/);
});

test("12. Execution speed budget: all 5 species complete well under 200ms (target <80ms warm)", () => {
  // Single JIT warmup pass
  M.runAllSpecies(M.BASELINE_CFG);
  M.runAllSpecies(M.PRESETS[6].cfg);

  const t0 = performance.now();
  M.runAllSpecies(M.BASELINE_CFG);
  const dtBase = performance.now() - t0;

  const t1 = performance.now();
  M.runAllSpecies(M.PRESETS[6].cfg);
  const dtRescue = performance.now() - t1;

  assert.ok(dtBase < 200, `Baseline all-5 took ${dtBase.toFixed(1)}ms (>=200ms budget)`);
  assert.ok(dtRescue < 200, `Rescue all-5 took ${dtRescue.toFixed(1)}ms (>=200ms budget)`);
});

test("13. Browser UMD global mounting (window.OuroborosModels) works without CommonJS module/exports", () => {
  const vm = require("node:vm");
  const src = fs.readFileSync(path.join(__dirname, "ouroboros-models.js"), "utf8");
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src, sandbox);

  assert.ok(sandbox.OuroborosModels, "window.OuroborosModels must be defined");
  assert.equal(sandbox.OuroborosModels.SPECIES_META.length, 5);
  const res = sandbox.OuroborosModels.runSpecies("markov", sandbox.OuroborosModels.BASELINE_CFG);
  assert.equal(res.generations[8].vocabPct, 13);
});

test("14. Species 2 customEmbeddings supports 384-D pretrained vectors with fast matrix-free PCA", () => {
  const base = M.runSpecies("embedding-rag", M.BASELINE_CFG);
  assert.equal(base.generations[0].viz.dim, 16);
  assert.match(base.generations[0].viz.embeddingSource, /16-D/);

  const vectors = Object.create(null);
  base.baseVocab.forEach((word, idx) => {
    const v = new Float32Array(384);
    for (let d = 0; d < 384; d++) {
      v[d] = Math.sin((idx + 1) * 0.73 + d * 0.19) + 0.4 * Math.cos((idx + 3) * 1.11 - d * 0.07);
    }
    vectors[word] = v;
  });

  const t0 = performance.now();
  const customBase = M.runSpecies("embedding-rag", M.BASELINE_CFG, {
    customEmbeddings: { label: "384-D MiniLM (Pretrained)", dim: 384, vectors }
  });
  const customRescue = M.runSpecies("embedding-rag", M.PRESETS[6].cfg, {
    customEmbeddings: { label: "384-D MiniLM (Pretrained)", dim: 384, vectors }
  });
  const dt = performance.now() - t0;

  assert.equal(customBase.generations[0].viz.dim, 384);
  assert.equal(customBase.generations[0].viz.embeddingSource, "384-D MiniLM (Pretrained)");
  assert.equal(customBase.generations[8].viz.points.length, base.baseVocab.length);
  for (const pt of customBase.generations[8].viz.points) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y), "384-D PCA coords must be finite");
  }
  assert.ok(customRescue.generations[8].vocabPct > customBase.generations[8].vocabPct + 25,
    `384-D rescue (${customRescue.generations[8].vocabPct}%) must beat collapse (${customBase.generations[8].vocabPct}%)`);
  assert.ok(dt < 250, `384-D embedding-rag + PCA took ${dt.toFixed(1)}ms (>=250ms budget)`);
});


