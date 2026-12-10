"use strict";

// learn.html, the learning page for the final: revision k4 of "Checks itself, then gets fooled", with three changes
// for this site and nothing else. It is served as it is, listed in MANIFEST.json, and linked from the root page and back.

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, before, after } = require("node:test");

const { buildAll } = require("./scripts/build.cjs");

const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");
const learn = read("learn.html");

// Revision k4 as it was finished, before the changes for this site.
const K4 = { bytes: 171585, sha256: "ae9d010ac092fc7af65c9439f67efb96d9bcfd8f9b21131665f1bbe992dbcb02" };

// The changes for this site, each as [the text in k4, the text in learn.html]. To revise the page on purpose,
// change this list and K4 with it.
const DEEP_H1 = ".m.deep h1 { margin-bottom: 10px; font-size: 21px; line-height: 1.25; letter-spacing: 0; color: rgba(var(--ink), .74); }\n";
const NO_START = "      put(errLine, fill(T.running.no_start, { m: clean(bad && bad.message) || 'the code could not be read' }));\n";
const SITE_CHANGES = [
  // (a) The rehearsal sheet is the guide on the root page, which is the part of it that prints.
  [
    "<p>Print the rehearsal sheet (sent earlier in this chat): the same five changes, with a picture after each.",
    '<p>Print the rehearsal sheet, <a href="./#guide">the guide on the Week 13 page</a>: the same five changes, with a picture after each.',
  ],
  // (b) Run on code that cannot be read redraws the guide before it returns.
  [`${NO_START}      return;\n`, `${NO_START}      guide();\n      return;\n`],
  // (c) A quiet link back to the root page, above the title: its rule, then the link.
  [
    DEEP_H1,
    `${DEEP_H1}/* the way back to the Week 13 page: one quiet link above the title */\n` +
      ".m .home { margin: 0 0 14px; font-size: 15.5px; font-style: italic; }\n",
  ],
  ['<main class="m">\n  <h1>', '<main class="m">\n  <nav class="home" aria-label="Week 13"><a href="./">Week 13 demo guide</a></nav>\n  <h1>'],
];

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
const decode = (html) =>
  html.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => {
    const key = name.toLowerCase();
    if (key.startsWith("#x")) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return String.fromCodePoint(parseInt(key.slice(1), 10));
    assert.ok(key in ENTITIES, `unexpected entity ${whole}`);
    return ENTITIES[key];
  });
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? decode(m[1]) : null;
};
const textOf = (html) => decode(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
const anchors = (html) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => ({ tag: m[0], at: m.index, href: attr(m[0], "href") }));

let distDir;
let manifest;
before(() => {
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), "week13-learn-"));
  buildAll(__dirname, distDir);
  manifest = JSON.parse(fs.readFileSync(path.join(distDir, "MANIFEST.json"), "utf8"));
});
after(() => {
  if (distDir) fs.rmSync(distDir, { recursive: true, force: true });
});

test("L1. learn.html is revision k4 with the three changes for this site and nothing else: undone, they give k4 byte for byte", () => {
  let k4 = learn;
  for (const [was, now] of SITE_CHANGES) {
    assert.equal(k4.split(now).length - 1, 1, `learn.html should hold this change exactly once: ${JSON.stringify(now)}`);
    k4 = k4.replace(now, () => was);
  }
  // So the sketch states, the CDN addresses and their SRI hashes, the palette, the pictures and the script are k4's.
  assert.equal(Buffer.byteLength(k4, "utf8"), K4.bytes, "undone, learn.html is not as long as k4");
  assert.equal(sha256(k4), K4.sha256, "undone, learn.html is not k4");
});

test("L2. The six sketch states in learn.html are guide/state-0.js to guide/state-5.js, byte for byte", () => {
  const data = learn.match(/<script type="application\/json" id="lesson-data">([\s\S]*?)<\/script>/);
  assert.ok(data, "learn.html holds no lesson data");
  const { states } = JSON.parse(data[1]);
  assert.equal(states.length, 6, "the lesson data should hold six states");
  states.forEach((state, n) => assert.equal(state, read(`guide/state-${n}.js`), `the lesson's state ${n} is not guide/state-${n}.js`));

  // Without scripts the page shows the sketch as pasted as text: that is state-0.js too.
  const sketches = [...learn.matchAll(/<textarea\b[^>]*>([\s\S]*?)<\/textarea>/g)];
  assert.equal(sketches.length, 1, "learn.html should show the sketch as text once");
  assert.equal(decode(sketches[0][1]).replace(/^\n/, ""), read("guide/state-0.js"), "the sketch as text is not guide/state-0.js");
});

test("L3. Only pinned CodeMirror 6 modules and p5.js 2.4.0 load from outside the site, each with its SRI hash", () => {
  const map = learn.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(map, "learn.html has no import map");
  const { imports, integrity } = JSON.parse(map[1]);
  const urls = Object.values(imports);
  assert.equal(urls.length, 14, "the import map should name 14 modules");
  for (const url of urls) {
    assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\/npm\/(?:@[a-z0-9-]+\/)?[a-z0-9-]+@\d+\.\d+\.\d+\/[\w./-]+\.js$/, `not a pinned jsDelivr file: ${url}`);
    assert.match(integrity[url] || "", /^sha384-[A-Za-z0-9+/]{64}$/, `no SRI hash for ${url}`);
  }
  assert.deepEqual(Object.keys(integrity).sort(), [...urls].sort(), "the import map's hashes are not for exactly its modules");
  for (const name of ["state", "view", "language", "autocomplete", "commands", "lang-javascript"]) {
    assert.match(imports[`@codemirror/${name}`] || "", /@6\.\d+\.\d+\//, `@codemirror/${name} is not CodeMirror 6`);
  }

  const scripts = [...learn.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((tag) => attr(tag, "src") !== null);
  assert.deepEqual(
    scripts,
    ['<script src="https://cdn.jsdelivr.net/npm/p5@2.4.0/lib/p5.min.js" integrity="sha384-rcP1CPdkMPs3RfZNrF0DgxdaFM1t5rcIw5CmGbe+Y/2EVHpXRuKoaRqnjQfkg8/a" crossorigin="anonymous">'],
    "the one script file learn.html loads should be p5.js 2.4.0 with its SRI hash"
  );
  assert.doesNotMatch(learn, /<link\b[^>]*\bhref="https?:/i, "learn.html should load no stylesheet or font from outside");
});

test("L4. The build serves learn.html as it is, and MANIFEST.json lists it with its byte length and sha256", () => {
  const served = fs.readFileSync(path.join(distDir, "learn.html"));
  assert.ok(served.equals(fs.readFileSync(path.join(__dirname, "learn.html"))), "dist/learn.html differs from learn.html");
  const listed = manifest.assets.filter((asset) => asset.path === "learn.html");
  assert.deepEqual(listed, [{ path: "learn.html", bytes: served.length, sha256: sha256(served) }], "MANIFEST.json should list learn.html once, as served");
  assert.equal(manifest.asset_count, manifest.assets.length, "asset_count");
  assert.equal(manifest.total_bytes, manifest.assets.reduce((sum, asset) => sum + asset.bytes, 0), "total_bytes");
});

test("L5. The root page links to learn.html at the top of Thursday's guide, and learn.html links back to the root page", () => {
  for (const name of ["index.html", "portable.html"]) {
    const html = fs.readFileSync(path.join(distDir, name), "utf8");
    const links = anchors(html).filter((a) => a.href === "./learn.html");
    assert.equal(links.length, 1, `${name} should link to ./learn.html once`);
    assert.equal(textOf(links[0].tag), "Interactive Learning Harness — practice all five changes step by step", `${name}: the link's text`);
    const guide = html.match(/<section id="guide"[\s\S]*?<\/section>/);
    assert.ok(guide, `${name}: no <section id="guide">`);
    const at = guide[0].indexOf(links[0].tag);
    assert.ok(at > 0 && at < guide[0].indexOf("<h3"), `${name}: the link to learn.html should stand in the guide, before its first heading`);
  }

  // Back: one quiet link to the root page, above the title, and the rehearsal sheet is the guide there.
  const home = learn.match(/<nav class="home"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(home && home.index < learn.indexOf("<h1>"), "learn.html should have its link home above the title");
  assert.deepEqual(anchors(home[1]).map((a) => [a.href, textOf(a.tag)]), [["./", "Week 13 demo guide"]], "learn.html: the link home");
  const local = anchors(learn).map((a) => a.href).filter((href) => !/^https:\/\//.test(href));
  assert.deepEqual(local, ["./", "./#guide"], "learn.html: its links within the site");
  assert.match(read("index.html"), /<section id="guide"/, "the root page has no guide for ./#guide to point at");
});

test("L6. learn.html says nothing that only made sense in a chat or on one computer", () => {
  const page = learn.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  const shown = textOf(page.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "").replace(/<(?:title|desc)\b[^>]*>[\s\S]*?<\/(?:title|desc)>/g, ""));
  assert.ok(shown.includes("Print the rehearsal sheet, the guide on the Week 13 page: the same five changes"), "the In class text about the rehearsal sheet");
  for (const phrase of [/sent earlier in this chat/i, /this chat/i, /this Mac\b/i, /the owner/i, /\borca\b/i]) {
    assert.doesNotMatch(learn, phrase, `learn.html says ${phrase}`);
  }
  // No address that leads only to one computer.
  assert.doesNotMatch(learn, /\/Users\/|\/home\/|file:\/\/|localhost|127\.0\.0\.1/, "learn.html names a local address");
});

test("L7. Run on code that cannot be read redraws the guide before it returns, so Guess, then run keeps no tick from the run before", () => {
  const start = learn.match(/\n  function startSketch\(\) \{\n([\s\S]*?)\n  \}\n/);
  assert.ok(start, "learn.html has no startSketch()");
  const body = start[1];
  // The tick on Guess, then run is answered[at], which Run clears first; guide() is what draws the ticks.
  assert.match(learn, /var done = \[changeIn\(\), !!answered\[at\], !!whySeen\[at\]\]/, "guide() no longer ticks Guess, then run from answered[at]");
  const cleared = body.indexOf("answered[n] = false;");
  const branch = body.match(/\n    if \(typeof make !== 'function'\) \{\n([\s\S]*?)\n    \}\n/);
  assert.ok(branch, "startSketch() no longer stops on code that cannot be read");
  assert.ok(cleared >= 0 && cleared < branch.index, "startSketch() should clear the answer before it can stop");
  const lines = branch[1].split("\n").map((line) => line.trim());
  assert.deepEqual(lines.slice(-3), [NO_START.trim(), "guide();", "return;"], "on code that cannot be read, guide() should run right before return");
});
