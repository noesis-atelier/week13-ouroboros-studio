"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// ouroboros.txt is the file the guide asks you to upload to the p5 editor.
// It must stay identical to POETIC_SEED_LINES in the training script.
function readSeedLinesFromTrainingScript() {
  const src = fs.readFileSync(path.join(__dirname, "train", "train_ouroboros_nano.py"), "utf8");
  const block = src.match(/^POETIC_SEED_LINES = \[\n([\s\S]*?)\n\]$/m);
  assert.ok(block, "POETIC_SEED_LINES = [ ... ] not found in train/train_ouroboros_nano.py");
  return block[1].split("\n").map((row) => {
    const m = row.match(/^\s*"([^"\\]*)",?$/);
    assert.ok(m, `Unexpected line inside POETIC_SEED_LINES: ${JSON.stringify(row)}`);
    return m[1];
  });
}

test("ouroboros.txt matches POETIC_SEED_LINES in train/train_ouroboros_nano.py, line for line", () => {
  const seedLines = readSeedLinesFromTrainingScript();
  const text = fs.readFileSync(path.join(__dirname, "ouroboros.txt"), "utf8");
  assert.ok(text.endsWith("\n") && !text.endsWith("\n\n"), "ouroboros.txt must end with exactly one newline");
  assert.doesNotMatch(text, /\r/, "ouroboros.txt must use \\n line endings");
  assert.deepEqual(text.slice(0, -1).split("\n"), seedLines);
  assert.equal(seedLines.length, 24);
});
