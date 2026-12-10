"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { buildAll } = require("./scripts/build.cjs");

const PAGES_URL = "https://noesis-atelier.github.io/week13-ouroboros-studio/";
const REPO_FILE_URL = /^https:\/\/github\.com\/noesis-atelier\/week13-ouroboros-studio\/(?:blob|tree)\/main\//;
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

test("1. No dead links: local links on the built pages and in the README resolve", (t) => {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), "week13-dist-"));
  t.after(() => fs.rmSync(distDir, { recursive: true, force: true }));
  buildAll(__dirname, distDir);

  // A link is local if it is relative, or points at this site or at a file on this repository's main branch.
  const resolves = (target, relativeTo, anchors) => {
    const [file, anchor] = target.split("#");
    if (!file) return anchors.has(anchor);
    if (file.startsWith(PAGES_URL)) return fs.existsSync(path.join(distDir, file.slice(PAGES_URL.length) || "index.html"));
    if (REPO_FILE_URL.test(file)) return fs.existsSync(path.join(__dirname, file.replace(REPO_FILE_URL, "")));
    if (/^[a-z][a-z0-9+.-]*:/i.test(file)) return true; // another site: not checked
    return fs.existsSync(path.join(relativeTo, file));
  };
  const dead = [];

  for (const page of ["index.html", "learn.html"]) {
    // What a script holds is code, not markup: its tag stays, for its src.
    const html = fs.readFileSync(path.join(distDir, page), "utf8").replace(/(<script\b[^>]*>)[\s\S]*?(<\/script>)/gi, "$1$2");
    const ids = new Set(Array.from(html.matchAll(/(?<![\w-])id\s*=\s*["']([^"']+)["']/g), (m) => m[1]));
    for (const m of html.matchAll(/(?<![\w-])(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const target = m[1] ?? m[2] ?? m[3];
      if (!resolves(target, distDir, ids)) dead.push(`${page} -> ${target}`);
    }
  }

  const readme = read("README.md").replace(/^```[\s\S]*?^```/gm, ""); // code blocks hold no links or headings
  const headings = new Set(
    Array.from(readme.matchAll(/^#+ (.+)$/gm), (m) =>
      m[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-")
    )
  );
  const inline = Array.from(readme.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g), (m) => m[1]);
  const definitions = Array.from(readme.matchAll(/^\[[^\]]+\]:\s*<?([^\s>]+)/gm), (m) => m[1]);
  for (const target of [...inline, ...definitions]) {
    if (!resolves(target, __dirname, headings)) dead.push(`README.md -> ${target}`);
  }

  assert.deepEqual(dead, []);
});

test("2. Every Part II number on the page and in the README is the one in weights/jepa-nano-weights.json", () => {
  const bundle = JSON.parse(read("weights/jepa-nano-weights.json"));
  const sweep = bundle.seedSweep;
  const seeds = sweep.rows.length;
  const shipped = [bundle.checkpoints.collapsed.metrics, bundle.checkpoints.grounded.metrics]; // guard 0, guard 1
  const measured = sweep.rows.flatMap((row) => [row.guard0, row.guard1]);
  const key = { spread: "latentStd", "R²": "physicsR2Pct", MSE: "predMse" };
  const counts = new Set(["guard0", "guard1"].flatMap((arm) => Object.values(sweep[arm]).map((n) => `${n} of ${seeds}`)));

  // In reading order: a "guard=0" or "guard=1" marker, then the numbers stated after it in the same block.
  const TOKEN = /guard\s*=\s*([01])|(spread|R²|MSE) (-?\d+(?:\.\d+)?)|(\d+ of \d+)/gi;
  const sources = {
    "index.html": {
      text: read("index.html").replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ""),
      blockEnd: /<\/(?:p|td|th|li|pre|div|h\d|summary|figcaption)>/i,
    },
    "README.md": { text: read("README.md").replace(/`/g, ""), blockEnd: /[\n|]/ },
  };

  for (const [name, { text, blockEnd }] of Object.entries(sources)) {
    const stated = new Set();
    for (const rawBlock of text.split(blockEnd)) {
      const block = rawBlock.replace(/<\/?[a-z][^>]*>/gi, "").replace(/\s+/g, " ").trim();
      let arm = null;
      for (const [token, marker, kind, value, count] of block.matchAll(TOKEN)) {
        if (marker) {
          arm = Number(marker);
        } else if (count) {
          assert.ok(counts.has(count), `${name}: "${count}" is not a count of the ${seeds}-seed sweep, in "${block}"`);
          stated.add(count);
        } else {
          const metric = key[Object.keys(key).find((k) => k.toLowerCase() === kind.toLowerCase())];
          const allowed = (arm === null ? measured : [shipped[arm]]).map((m) => m[metric]);
          const whose = arm === null ? "not a measured value" : `not the guard=${arm} checkpoint's (${allowed[0]})`;
          assert.ok(allowed.includes(Number(value)), `${name}: "${token}" is ${whose}, in "${block}"`);
          if (arm !== null) stated.add(`${metric} of guard=${arm}`);
        }
      }
    }
    // Both checkpoints and the sweep counts must actually be stated, so the check cannot pass on silence.
    for (const fact of [
      "latentStd of guard=0", "physicsR2Pct of guard=0", "latentStd of guard=1", "physicsR2Pct of guard=1",
      `${sweep.guard0.collapsed} of ${seeds}`, `${sweep.guard1["clean map"]} of ${seeds}`,
    ]) {
      assert.ok(stated.has(fact), `${name} should state: ${fact}`);
    }
  }

  // The README's printed table must be the per-seed rows, line by line.
  const label = (m) =>
    m.latentStd < sweep.collapsedIfSpreadBelow
      ? "collapsed"
      : m.physicsR2Pct >= sweep.cleanMapIfR2PctAtLeast ? "clean map" : "neither";
  const printed = Array.from(
    read("README.md").matchAll(/^(\d{4}) +([01]) +(\d\.\d{4}) +(-?\d+\.\d)% +(\d\.\d{6}) +(collapsed|clean map|neither)$/gm)
  );
  assert.equal(new Set(printed.map((m) => `${m[1]}/${m[2]}`)).size, 2 * seeds, "README table: every seed, guard off and on");
  assert.equal(printed.length, 2 * seeds, "README table: no line twice");
  for (const [line, seed, arm, spread, r2, mse, stateLabel] of printed) {
    const row = sweep.rows.find((r) => r.seed === Number(seed));
    assert.ok(row, `README table: seed ${seed} is not in the sweep`);
    const m = row[`guard${arm}`];
    assert.deepEqual(
      [Number(spread), Number(r2), Number(mse), stateLabel],
      [m.latentStd, m.physicsR2Pct, m.predMse, label(m)],
      `README table line "${line}"`
    );
  }
});
