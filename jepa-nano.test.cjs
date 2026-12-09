"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const Jepa = require("./jepa-nano.js");
const WEIGHTS_PATH = path.join(__dirname, "weights", "jepa-nano-weights.json");

function loadBundle() {
  assert.ok(fs.existsSync(WEIGHTS_PATH), "weights/jepa-nano-weights.json must exist");
  return JSON.parse(fs.readFileSync(WEIGHTS_PATH, "utf8"));
}

test("1. jepa-nano.js hygiene: zero eval, zero Math.random, zero path leaks", () => {
  const src = fs.readFileSync(path.join(__dirname, "jepa-nano.js"), "utf8");
  assert.doesNotMatch(src, /\beval\s*\(|new\s+Function\s*\(/);
  assert.doesNotMatch(src, /\bMath\.random\s*\(/);
  assert.doesNotMatch(src, /\/(?:Users|home)\/[a-zA-Z0-9._-]+/);
});

test("2. PyTorch <-> JS numerical parity (< 1e-4 on one reference input, grounded & collapsed encoder + predictor)", () => {
  const bundle = loadBundle();
  const wm = Jepa.createWorldModel(bundle);
  const ref = bundle.parityRef;

  const zg = wm.encode("grounded", ref.obs);
  const zpg = wm.predict("grounded", zg, ref.act);
  const zc = wm.encode("collapsed", ref.obs);

  for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(zg[i] - ref.groundedZ[i]) < 1e-4, `groundedZ[${i}] parity drift`);
    assert.ok(Math.abs(zpg[i] - ref.groundedPred[i]) < 1e-4, `groundedPred[${i}] parity drift`);
    assert.ok(Math.abs(zc[i] - ref.collapsedZ[i]) < 1e-4, `collapsedZ[${i}] parity drift`);
  }
});

test("3. Real PyTorch Representation Collapse (guard=0) vs VICReg-style Grounded Manifold (guard=1)", () => {
  const bundle = loadBundle();
  const c = bundle.checkpoints.collapsed.metrics;
  const g = bundle.checkpoints.grounded.metrics;

  // Collapsed JEPA cheats with near-zero prediction MSE and tiny latent std
  assert.ok(c.latentStd < 0.08, `Expected collapsed JEPA latentStd < 0.08, got ${c.latentStd}`);
  assert.ok(g.latentStd > 0.55, `Expected grounded JEPA latentStd > 0.55, got ${g.latentStd}`);
  assert.ok(g.physicsR2Pct >= 85, `Expected grounded JEPA physics R2 >= 85%, got ${g.physicsR2Pct}%`);
  assert.ok(g.noiseFilteredPct >= 65, `Expected grounded JEPA noise filtering >= 65%, got ${g.noiseFilteredPct}%`);
});

test("4. Grounded JEPA ignores twinkling noise leaves & rolls out smooth 8-step latent dreams", () => {
  const bundle = loadBundle();
  const wm = Jepa.createWorldModel(bundle);

  // Identical physical state, radically opposite random noise leaves
  const obsA = [0.4, -0.3, 0.05, -0.02, 1.5, -1.5, 1.2, -1.2, 1.4, -1.4];
  const obsB = [0.4, -0.3, 0.05, -0.02, -1.5, 1.5, -1.2, 1.2, -1.4, 1.4];
  const obsFar = [-0.6, 0.5, 0.05, -0.02, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];

  const zA = wm.encode("grounded", obsA);
  const zB = wm.encode("grounded", obsB);
  const zFar = wm.encode("grounded", obsFar);

  const noiseDist = Math.hypot(zA[0] - zB[0], zA[1] - zB[1]);
  const physDist = Math.hypot(zA[0] - zFar[0], zA[1] - zFar[1]);
  assert.ok(
    physDist > noiseDist * 4,
    `Grounded JEPA should separate physical states (${physDist.toFixed(3)}) far more than noise (${noiseDist.toFixed(3)})`
  );

  const path8 = wm.rollout("grounded", obsA, [0.7, 0.3], 8);
  assert.equal(path8.length, 9);
  for (const pt of path8) {
    assert.ok(Number.isFinite(pt[0]) && Number.isFinite(pt[1]));
  }
  const dreamSpan = Math.hypot(path8[8][0] - path8[0][0], path8[8][1] - path8[0][1]);
  assert.ok(dreamSpan > 0.15, `Expected non-trivial 8-step latent dream trajectory (span=${dreamSpan.toFixed(3)})`);
});

test("5. One training configuration: guard is read in one place, and the weights file came from this trainer", () => {
  const trainerPath = path.join(__dirname, "train", "train_jepa_nano.py");
  const src = fs.readFileSync(trainerPath, "utf8");

  // train(): the def line plus every indented or blank line after it.
  const fn = src.match(/^def train\(.*\n(?:[ \t].*\n|\n)*/m);
  assert.ok(fn, "train() must exist in train/train_jepa_nano.py");
  // guard itself (not guard_term or a CONFIG key) appears twice: the parameter and one multiplication.
  assert.equal((fn[0].match(/\bguard\b/g) || []).length, 2, "train() must read guard exactly once");
  assert.ok(fn[0].includes("+ guard * guard_term"), "guard must multiply the guard term of the loss");

  // The trainer stops if the two runs of a pair were given different settings, weights, data or batches.
  // This hash proves the weights file was written by that same source, so a trainer edit needs a retrain.
  const bundle = loadBundle();
  const sha256 = require("node:crypto").createHash("sha256").update(fs.readFileSync(trainerPath)).digest("hex");
  assert.equal(bundle.training.trainerSha256, sha256, "train/train_jepa_nano.py changed: run `just train-jepa`");

  // The CONFIG literal in the trainer, read as JSON (comments and the trailing comma dropped).
  const config = src.match(/^CONFIG = (\{[\s\S]*?^\})/m)[1].replace(/\s+#.*$/gm, "").replace(/,\s*\}$/, "}");
  assert.deepEqual(bundle.training.config, JSON.parse(config), "the weights file must record the trainer's CONFIG");
  assert.equal(bundle.training.config.seed, bundle.architecture.seed);
  for (const ckpt of Object.values(bundle.checkpoints)) {
    assert.deepEqual(Object.keys(ckpt).sort(), ["metrics", "tensors"], "no per-checkpoint training settings");
  }
});

test("6. Seed sweep: >= 5 seeds, the limits of test 3, counts match the rows, the shipped pair is one row", () => {
  const bundle = loadBundle();
  const sweep = bundle.seedSweep;
  assert.ok(sweep.rows.length >= 5, `Expected at least 5 seeds, got ${sweep.rows.length}`);
  assert.equal(new Set(sweep.rows.map((row) => row.seed)).size, sweep.rows.length, "seeds must be distinct");
  assert.equal(sweep.collapsedIfSpreadBelow, 0.08, "same limit as test 3 (latentStd < 0.08)");
  assert.equal(sweep.cleanMapIfR2PctAtLeast, 85, "same limit as test 3 (physicsR2Pct >= 85)");

  const label = (m) =>
    m.latentStd < sweep.collapsedIfSpreadBelow
      ? "collapsed"
      : m.physicsR2Pct >= sweep.cleanMapIfR2PctAtLeast ? "clean map" : "neither";
  for (const arm of ["guard0", "guard1"]) {
    const counts = { collapsed: 0, "clean map": 0, neither: 0 };
    for (const row of sweep.rows) counts[label(row[arm])] += 1;
    assert.deepEqual(sweep[arm], counts, `${arm} counts must match the per-seed rows`);
  }

  const shipped = sweep.rows.find((row) => row.seed === bundle.training.config.seed);
  assert.ok(shipped, "the shipped seed must be part of the sweep");
  for (const [arm, name] of [["guard0", "collapsed"], ["guard1", "grounded"]]) {
    const m = bundle.checkpoints[name].metrics;
    assert.deepEqual(shipped[arm], { latentStd: m.latentStd, physicsR2Pct: m.physicsR2Pct, predMse: m.predMse });
  }
});
