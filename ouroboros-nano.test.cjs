"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const Nano = require("./ouroboros-nano.js");
const WEIGHTS_PATH = path.join(__dirname, "weights", "ouroboros-nano-weights.json");

function loadBundle() {
  assert.ok(fs.existsSync(WEIGHTS_PATH), "weights/ouroboros-nano-weights.json must exist");
  return JSON.parse(fs.readFileSync(WEIGHTS_PATH, "utf8"));
}

test("1. ouroboros-nano.js hygiene: zero eval, zero Math.random, zero path leaks", () => {
  const src = fs.readFileSync(path.join(__dirname, "ouroboros-nano.js"), "utf8");
  assert.doesNotMatch(src, /\beval\s*\(|new\s+Function\s*\(/);
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\/(?:Users|home)\/[a-zA-Z0-9._-]+/);
});

test("2. Exact PyTorch <-> JS numerical parity (< 1e-4 on logits and Layer-0 Head-0 attention)", () => {
  const bundle = loadBundle();
  const engine = Nano.createEngine(bundle);
  const ref = bundle.parityRef;

  const out = engine.forward("base", 0, ref.promptIds, { temp: 1.0 });
  assert.equal(out.logits.length, ref.lastLogits.length);

  let maxLogitDiff = 0;
  for (let i = 0; i < ref.lastLogits.length; i++) {
    const d = Math.abs(out.logits[i] - ref.lastLogits[i]);
    if (d > maxLogitDiff) maxLogitDiff = d;
  }
  assert.ok(
    maxLogitDiff < 1e-4,
    `JS logits drifted from PyTorch dequantized ref: maxDiff=${maxLogitDiff}`
  );

  const jsAttn = out.attns[0][0];
  let maxAttnDiff = 0;
  for (let i = 0; i < ref.layer0Head0Attn.length; i++) {
    for (let j = 0; j < ref.layer0Head0Attn[i].length; j++) {
      const d = Math.abs(jsAttn[i][j] - ref.layer0Head0Attn[i][j]);
      if (d > maxAttnDiff) maxAttnDiff = d;
    }
  }
  assert.ok(
    maxAttnDiff < 1e-4,
    `JS attention drifted from PyTorch ref: maxDiff=${maxAttnDiff}`
  );
});

test("3. Real pretrained weights prove Collapse vs Titans-Rescued divergence across G0..G8", () => {
  const bundle = loadBundle();
  const arch = bundle.architecture;
  assert.equal(arch.nLayers, 2);
  assert.equal(arch.nHeads, 2);
  assert.ok(arch.paramCount >= 10000, `Expected real micro-Transformer >=10k params, got ${arch.paramCount}`);

  const cG8 = bundle.checkpoints.collapse.g8.metrics;
  const rG8 = bundle.checkpoints.rescued.g8.metrics;
  assert.ok(cG8.weightDriftL2 > 0.1, "Collapse weights must have undergone real SGD updates");
  assert.ok(rG8.weightDriftL2 > 0.1, "Rescued weights must have undergone real SGD updates");
  assert.ok(
    rG8.vocabPct >= cG8.vocabPct + 15,
    `Expected Rescued G8 vocab (${rG8.vocabPct}%) to exceed Collapse G8 (${cG8.vocabPct}%) by >=15pt`
  );
  assert.ok(
    rG8.tailPct > cG8.tailPct,
    `Expected Rescued G8 rare tail (${rG8.tailPct}%) > Collapse G8 (${cG8.tailPct}%)`
  );
});

test("4. Live mechanistic interventions (head ablation & sink ablation) alter real logits", () => {
  const bundle = loadBundle();
  const engine = Nano.createEngine(bundle);
  const prompt = bundle.evalPromptIds;

  const base = engine.forward("collapse", 8, prompt, { temp: 1.0 });
  const ablH0 = engine.forward("collapse", 8, prompt, { temp: 1.0, ablateHead: 0 });
  const ablSink = engine.forward("collapse", 8, prompt, { temp: 1.0, ablateSink: true });

  let diffH0 = 0;
  let diffSink = 0;
  for (let i = 0; i < base.logits.length; i++) {
    diffH0 += Math.abs(base.logits[i] - ablH0.logits[i]);
    diffSink += Math.abs(base.logits[i] - ablSink.logits[i]);
  }
  assert.ok(diffH0 > 1e-2, `Ablating Head 0 must change real Transformer logits (diff=${diffH0})`);
  assert.ok(diffSink > 1e-2, `Ablating Sink must change real Transformer logits (diff=${diffSink})`);
  assert.ok(
    ablSink.sinkPct < base.sinkPct,
    `Ablating sink must lower attention sink mass (${ablSink.sinkPct}% vs ${base.sinkPct}%)`
  );
});

test("5. Live room word encoding (in-vocab & arbitrary OOV) + deterministic fast sampling", () => {
  const bundle = loadBundle();
  const engine = Nano.createEngine(bundle);

  const inV = engine.encodeWord("workspace");
  assert.equal(inV.inVocab, true);
  assert.ok(inV.id > 0);

  const oov = engine.encodeWord("tangerine");
  assert.equal(oov.inVocab, false);
  assert.equal(oov.word, "tangerine");
  assert.ok(oov.id > 0);

  const t0 = performance.now();
  const rng1 = Nano.mulberry32(2026);
  const rng2 = Nano.mulberry32(2026);
  const s1 = engine.sampleNext("rescued", 8, bundle.evalPromptIds, { temp: 0.8, rng: rng1 });
  const s2 = engine.sampleNext("rescued", 8, bundle.evalPromptIds, { temp: 0.8, rng: rng2 });
  const elapsed = performance.now() - t0;

  assert.equal(s1.id, s2.id);
  assert.equal(s1.word, s2.word);
  assert.ok(Number.isFinite(s1.logitEntropy) && s1.logitEntropy > 0);
  assert.ok(Number.isFinite(s1.surpriseBits) && s1.surpriseBits >= 0);
  assert.ok(elapsed < 100, `Expected fast real forward pass (<100ms for 2 calls), took ${elapsed.toFixed(1)}ms`);
});
