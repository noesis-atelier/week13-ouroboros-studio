"use strict";

// Thursday's guide, "A curve that forgets": the record, the seven sketch states, the two PyTorch files and the
// built page agree. Paths are written out here instead of taken from scripts/guide.cjs, so a mistake there
// cannot hide from these tests.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, before, after } = require("node:test");

const { buildAll } = require("./scripts/build.cjs");

const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const topic = JSON.parse(read("guide/topic.json"));
const STATES = [0, 1, 2, 3, 4, 5, 6]; // as pasted, after each of the five changes, after the optional extra
const states = STATES.map((n) => read(`guide/state-${n}.js`));
const PYTORCH = ["train/eight_weights.py", "train/forget_nano.py"];
const pytorch = Object.fromEntries(PYTORCH.map((file) => [file, read(file)]));
// The five changes, then the optional extra, each with the state it starts from.
const steps = [...topic.changes.map((c, i) => ({ c, label: `change ${c.n}`, from: i })), { c: topic.extra, label: "the extra", from: 5 }];

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
const decode = (html) =>
  html.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => {
    const key = name.toLowerCase();
    if (key.startsWith("#x")) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith("#")) return String.fromCodePoint(parseInt(key.slice(1), 10));
    assert.ok(key in ENTITIES, `unexpected entity ${whole}`);
    return ENTITIES[key];
  });
const textOf = (html) => decode(html.replace(/<[^>]*>/g, ""));
const flat = (text) => text.replace(/\s+/g, " ").trim();
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? decode(m[1]) : null;
};
const lineCount = (text) => text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
const article = (guide, id) => guide.match(new RegExp(`<article id="${id}"[\\s\\S]*?</article>`))[0];

// The text a change adds: between the longest common start and end of before and after, widened to whole words.
function added(c) {
  const word = (ch) => ch !== undefined && /\w/.test(ch);
  const max = Math.min(c.before.length, c.after.length);
  let start = 0;
  while (start < max && c.before[start] === c.after[start]) start += 1;
  let end = 0;
  while (end < max - start && c.before[c.before.length - 1 - end] === c.after[c.after.length - 1 - end]) end += 1;
  while (start > 0 && word(c.before[start - 1])) start -= 1;
  while (end > 0 && word(c.before[c.before.length - end])) end -= 1;
  return c.after.slice(start, c.after.length - end);
}

// Every string in the record, for finding `code` the record quotes.
const recordStrings = [];
(function collect(value) {
  if (typeof value === "string") recordStrings.push(value);
  else if (value && typeof value === "object") Object.values(value).forEach(collect);
})(topic);

let distDir;
const pages = {};
const heroes = {};
before(() => {
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), "week13-guide-"));
  buildAll(__dirname, distDir);
  for (const name of ["index.html", "portable.html"]) {
    const html = fs.readFileSync(path.join(distDir, name), "utf8");
    const guide = html.match(/<section id="guide"[\s\S]*?<\/section>/);
    assert.ok(guide, `${name}: no <section id="guide">`);
    pages[name] = guide[0];
    heroes[name] = html.match(/<p class="hero-guide[\s\S]*?<\/p>/)[0];
  }
});
after(() => {
  if (distDir) fs.rmSync(distDir, { recursive: true, force: true });
});

test("A. Replay: each change's before occurs exactly once in the state before it, and replacing it gives the next state file; the same for the extra", () => {
  assert.equal(topic.changes.length, 5, "the record holds five changes");
  topic.changes.forEach((c, i) => assert.equal(c.n, i + 1, "changes are numbered 1 to 5, in order"));
  for (const { c, label, from } of steps) {
    const prev = states[from];
    const at = prev.indexOf(c.before);
    assert.ok(at >= 0, `${label}: its before text is not in state-${from}.js`);
    assert.equal(prev.indexOf(c.before, at + 1), -1, `${label}: its before text occurs more than once in state-${from}.js`);
    assert.notEqual(c.before, c.after, `${label}: before and after are the same`);
    const next = prev.slice(0, at) + c.after + prev.slice(at + c.before.length);
    assert.equal(next, states[from + 1], `${label}: replacing before with after in state-${from}.js does not give state-${from + 1}.js`);
  }
});

test("X. The extra: state-6.js is state-5.js plus one line", () => {
  const five = states[5].split("\n");
  const six = states[6].split("\n");
  assert.equal(six.length, five.length + 1, "state-6.js is not one line longer than state-5.js");
  const at = six.findIndex((line, i) => line !== five[i]);
  assert.deepEqual([...six.slice(0, at), ...six.slice(at + 1)], five, "state-6.js differs from state-5.js by more than one added line");
});

test("B. Every code block the built guide shows is the file, record text or command it names, and the highlight is all that changes", () => {
  const expected = new Map([["guide/state-0.js", states[0]]]);
  for (const { c } of steps) {
    const key = c === topic.extra ? "guide/topic.json#extra" : `guide/topic.json#changes/${c.n}`;
    expected.set(`${key}/before`, c.before);
    expected.set(`${key}/after`, c.after);
  }
  for (const file of PYTORCH) {
    const run = pytorch[file].match(/^#.*\bRun: (.+)$/m);
    assert.ok(run, `${file} has no Run line in its header`);
    expected.set(`${file}#run`, run[1].replace(/ \[seed\]$/, ""));
  }

  for (const [name, guide] of Object.entries(pages)) {
    assert.doesNotMatch(guide, /<!--\s*guide:/, `${name}: a build marker was left in the page`);

    const shown = new Map();
    let printed = 0;
    for (const [, attrs, inner] of guide.matchAll(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/g)) {
      const from = attr(attrs, "data-from");
      assert.ok(from, `${name}: a code block in the guide does not name its source`);
      if (from.startsWith("printed:")) {
        assert.ok(PYTORCH.includes(from.slice(8)), `${name}: printed output of an unknown file, ${from}`);
        printed += 1; // what a run printed: checked against the sketch and the record in test H
        continue;
      }
      assert.ok(expected.has(from), `${name}: a code block names an unknown source, ${from}`);
      assert.ok(!shown.has(from), `${name}: ${from} is shown twice`);
      shown.set(from, inner);
      assert.equal(textOf(inner), expected.get(from), `${name}: the code shown for ${from} differs from its source`);
    }
    assert.deepEqual([...shown.keys()].sort(), [...expected.keys()].sort(), `${name}: the guide must show the sketch, every before and after, and both run commands`);
    assert.equal(printed, 4, `${name}: the guide shows what eight_weights.py printed and the three runs of forget_nano.py`);

    // The highlighted text in After is what you type; everything outside it must already be in Before, in place.
    for (const { c, label } of steps) {
      const key = c === topic.extra ? "guide/topic.json#extra" : `guide/topic.json#changes/${c.n}`;
      const split = (inner, cls) => {
        const marks = [...inner.matchAll(new RegExp(`<mark class="${cls}">([\\s\\S]*?)</mark>`, "g"))];
        assert.ok(marks.length <= 1, `${name}: ${label} has more than one ${cls} highlight`);
        if (marks.length === 0) return null;
        const [m] = marks;
        return [textOf(inner.slice(0, m.index)), textOf(m[1]), textOf(inner.slice(m.index + m[0].length))];
      };
      const typed = split(shown.get(`${key}/after`), "guide-new");
      assert.ok(typed && typed[1].length > 0, `${name}: ${label} highlights nothing to type`);
      const [head, , tail] = typed;
      const removed = split(shown.get(`${key}/before`), "guide-old");
      const old = removed ? removed[1] : "";
      if (removed) assert.deepEqual([removed[0], removed[2]], [head, tail], `${name}: ${label}: before and after highlight different places`);
      assert.equal(head + old + tail, c.before, `${name}: ${label}: text outside the After highlight is not the Before text`);
    }

    // Inline code must be code from the sketch or the PyTorch files, or code the record quotes.
    const prose = guide.replace(/<pre\b[\s\S]*?<\/pre>/g, "");
    for (const [, inner] of prose.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g)) {
      const code = textOf(inner);
      const known =
        states.some((s) => s.includes(code)) ||
        Object.values(pytorch).some((s) => s.includes(code)) ||
        recordStrings.some((s) => s.includes(`\`${code}\``));
      assert.ok(known, `${name}: inline code "${code}" is in no state or PyTorch file and is not quoted in the record`);
    }
  }
});

test("B2. Every record text the guide shows is in the built page as the record has it", () => {
  const texts = [topic.name, topic.title, topic.story, topic.say, topic.real_weights, topic.editor, topic.upstream.text, ...topic.not_checked, ...topic.run_of_show];
  const { base } = topic;
  texts.push(base.caption, base.measured, base.not_claimed, base.training, base.platform);
  for (const { c } of steps) {
    texts.push(c.title.replace(/^(\d+|Extra)\.\s+/, ""), c.where, c.caption, c.measured, c.not_claimed, c.training, c.platform, ...(c.steps || []));
  }
  for (const m of topic.mistakes) texts.push(m.slip, m.what_happens, m.recover);
  for (const [name, guide] of Object.entries(pages)) {
    const pageText = flat(textOf(guide));
    for (const text of texts) {
      assert.ok(pageText.includes(flat(text.replace(/`/g, ""))), `${name}: the page does not show "${text}"`);
    }
    assert.ok(flat(textOf(heroes[name])).includes(topic.name), `${name}: the opening does not name the guide's sketch`);
    assert.match(guide, new RegExp(`href="${topic.upstream.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`), `${name}: the upstream link`);
  }
});

test("C. Kinds: every change is DATA or LOGIC, at least two of each; the page labels each as the record does, and marks the extra as optional and apart from the five", () => {
  const kinds = topic.changes.map((c) => c.kind);
  for (const kind of [...kinds, topic.extra.kind]) assert.ok(kind === "DATA" || kind === "LOGIC", `unknown kind ${kind}`);
  assert.ok(kinds.filter((k) => k === "DATA").length >= 2, `fewer than two DATA changes: ${kinds.join(", ")}`);
  assert.ok(kinds.filter((k) => k === "LOGIC").length >= 2, `fewer than two LOGIC changes: ${kinds.join(", ")}`);

  const tagOf = (body) => textOf(body.match(/<span class="guide-tag font-mono (?:ink-gold|ink-teal)">([^<]*)<\/span>/)[1]);
  for (const [name, guide] of Object.entries(pages)) {
    const articles = [...guide.matchAll(/<article id="([\w-]+)"([^>]*)>([\s\S]*?)<\/article>/g)];
    assert.deepEqual(articles.map((m) => m[1]), ["change-1", "change-2", "change-3", "change-4", "change-5", "extra"], `${name}: the steps, in order`);
    const labels = articles.map(([, , attrs, body]) => [attr(attrs, "data-kind"), tagOf(body)]);
    assert.deepEqual(labels, [...kinds, topic.extra.kind].map((k) => [k, k]), `${name}: the steps' kinds differ from the record`);
    assert.match(articles[5][3], /<span class="guide-tag font-mono muted">OPTIONAL<\/span>/, `${name}: the extra is not marked optional`);
    const glance = [...guide.matchAll(/<tr><td data-label="#"[\s\S]*?<\/tr>/g)].map((m) => tagOf(m[0]));
    assert.deepEqual(glance, kinds, `${name}: the at-a-glance table lists the five changes, and only them`);
  }
});

test("D. The guide shows one still per state, in order, each the PNG it names, and links all seven state files as served", () => {
  for (const [name, guide] of Object.entries(pages)) {
    const imgs = [...guide.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(imgs.map((tag) => attr(tag, "src")), STATES.map((n) => `images/never-forgets-state-${n}.png`), `${name}: stills`);
    for (const tag of imgs) {
      const src = attr(tag, "src");
      assert.ok((attr(tag, "alt") || "").length > 20, `${name}: ${src} has no real alt text`);
      const png = fs.readFileSync(path.join(distDir, src));
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${src} is not a PNG`);
      assert.deepEqual(
        [png.readUInt32BE(16), png.readUInt32BE(20)],
        [Number(attr(tag, "width")), Number(attr(tag, "height"))],
        `${name}: ${src} is not the size the page gives it`
      );
    }
    for (const c of topic.changes) {
      assert.ok(article(guide, `change-${c.n}`).includes(`images/never-forgets-state-${c.n}.png`), `${name}: change ${c.n} does not show the still after it`);
    }
    assert.ok(article(guide, "extra").includes("images/never-forgets-state-6.png"), `${name}: the extra does not show the still after it`);

    const linked = new Set([...guide.matchAll(/\shref="(guide\/state-\d\.js)"/g)].map((m) => m[1]));
    assert.deepEqual([...linked].sort(), STATES.map((n) => `guide/state-${n}.js`), `${name}: state files linked`);
    for (const file of linked) {
      assert.equal(fs.readFileSync(path.join(distDir, file), "utf8"), read(file), `${file} as served differs from the repo`);
    }
  }
});

test("E. Each line number a step's where names is a line that step writes, or, for an insertion, the line it goes after", () => {
  for (const { c, label, from } of steps) {
    const lines = (text) => text.replace(/\n$/, "").split("\n");
    const a = lines(states[from]);
    const b = lines(states[from + 1]);
    let top = 0;
    while (top < a.length && top < b.length && a[top] === b[top]) top += 1;
    let bottom = 0;
    while (bottom < a.length - top && bottom < b.length - top && a[a.length - 1 - bottom] === b[b.length - 1 - bottom]) bottom += 1;
    // An insertion leaves every line of the state before it in place; there the where may also name
    // the line the new text goes after, where the caret is put before pressing Enter.
    const insertion = top + bottom === a.length;
    const [first, last] = [insertion ? top : top + 1, b.length - bottom];
    const named = [...c.where.matchAll(/\bline (\d+)/gi)].map((m) => Number(m[1]));
    assert.ok(named.length > 0, `${label}: its where names no line`);
    for (const line of named) {
      assert.ok(line >= first && line <= last, `${label}: line ${line} is not one it writes or goes after (lines ${first} to ${last} of state-${from + 1}.js)`);
    }
  }
});

test("F. Numbers the code decides: the canvas, the sketch's length, the hills' places, and the extra's weights as the dots' heights", () => {
  const dots = (name) => JSON.parse(states[0].match(new RegExp(`^let ${name} = (\\[.*\\]);$`, "m"))[1]);
  const A = dots("A");
  const B = dots("B");
  const middle = Number(states[0].match(/let y = (\d+);/)[1]);
  const centre = states[0].match(/x - (\d+) - i \* (\d+)/).slice(1).map(Number);
  const weights = JSON.parse(states[6].match(/^ {2}weights = (\[.*\]);$/m)[1]);
  const mentions = (text, wanted) => assert.ok(text.includes(wanted), `"${wanted}" not in: ${text}`);

  // Each dot stands on its own hill's centre, so with narrow hills each weight is the dot's height off the middle line.
  [...A, ...B].forEach(([x], i) => assert.equal(x, centre[0] + i * centre[1], `dot ${i + 1} is not on hill ${i + 1}'s centre`));
  assert.deepEqual(weights, [...A, ...B].map(([, y]) => y - middle), "the extra's weights are not the dots' heights off the middle line");
  mentions(topic.extra.not_claimed, `the middle line, ${middle}`);
  mentions(topic.extra.not_claimed, `can also be read off lines 1 and 2`);
  assert.deepEqual([1, 2].map((n) => states[0].split("\n")[n - 1].slice(0, 7)), ["let A =", "let B ="], "lines 1 and 2 hold the dots");

  const canvases = states.map((s) => (s.match(/createCanvas\((\d+), (\d+)\)/) || [])[1]);
  assert.equal(new Set(canvases).size, 1, `the states draw on canvases of different widths: ${canvases}`);
  for (const [, guide] of Object.entries(pages)) {
    const text = flat(textOf(guide));
    mentions(text, `The canvas is ${canvases[0]} px wide`);
    mentions(text, `sketch.js · ${lineCount(states[0])} lines`);
    mentions(text, `${lineCount(pytorch["train/eight_weights.py"])} lines. It trains the sketch's eight weights`);
    mentions(text, `${lineCount(pytorch["train/forget_nano.py"])} lines. It trains the repository's small transformer`);
  }
});

test("G. Characters to type: the record's count for each step is the keys it needs, and the page shows the record's counts", () => {
  // The keys you press: the text a step adds (whole words), without the spaces at the start of a line, and
  // without the closing } (and the line break before it) that the editor adds by itself after { and Enter.
  let total = 0;
  for (const { c, label } of steps) {
    const unindented = added(c).split("\n").map((line) => line.trimStart()).join("\n");
    const keys = unindented.length - 2 * (unindented.match(/\{\n/g) || []).length;
    assert.equal(c.typed_characters, keys, `${label}: the record says ${c.typed_characters} characters, the step needs ${keys}`);
    if (c !== topic.extra) total += keys;
  }
  assert.equal(topic.total_typed_characters, total, "the record's total is not the sum of the five changes");

  for (const [name, guide] of Object.entries(pages)) {
    const rows = [...guide.matchAll(/<td data-label="To type"[^>]*>([^<]*)<\/td>/g)].map((m) => textOf(m[1]));
    assert.deepEqual(rows, topic.changes.map((c) => `${c.typed_characters} characters`), `${name}: the at-a-glance counts`);
    for (const { c, label } of steps) {
      const body = article(guide, c === topic.extra ? "extra" : `change-${c.n}`);
      assert.match(flat(textOf(body)), new RegExp(`: ${c.typed_characters} characters[,.]`), `${name}: ${label} does not say how many characters to type`);
    }
    assert.ok(flat(textOf(guide)).includes(`${total} characters to type in all`), `${name}: the total`);
  }
});

test("H. What the PyTorch files printed, as the guide shows it, agrees with the sketch's own formula and with the record", () => {
  const hill = (x, i, reach) => Math.exp(-(((x - 60 - i * 80) / reach) ** 2));
  const guess = (w, x, reach) => 180 + w.reduce((sum, wi, i) => sum + wi * hill(x, i, reach), 0);
  const offBy = (w, dots, reach) => dots.reduce((sum, [x, y]) => sum + Math.abs(guess(w, x, reach) - y), 0) / dots.length;
  const A = JSON.parse(states[0].match(/^let A = (\[.*\]);$/m)[1]);
  const B = JSON.parse(states[0].match(/^let B = (\[.*\]);$/m)[1]);
  const LINE = /^reach (\d+), (lesson A only|both lessons): weights (\[[-\d, ]+\]) \| lesson A off by (\d+\.\d\d) px, lesson B off by (\d+\.\d\d) px$/;

  for (const [name, guide] of Object.entries(pages)) {
    const blocks = [...guide.matchAll(/<pre\b[^>]*data-from="printed:([^"]+)"[^>]*>([\s\S]*?)<\/pre>/g)].map((m) => [m[1], textOf(m[2])]);
    const [eight, ...forget] = blocks;
    assert.equal(eight[0], "train/eight_weights.py", `${name}: the first printed block is eight_weights.py's`);
    const lines = eight[1].trimEnd().split("\n").map((line) => {
      const m = line.match(LINE);
      assert.ok(m, `${name}: not a line eight_weights.py prints: ${line}`);
      return { reach: Number(m[1]), both: m[2] === "both lessons", w: JSON.parse(m[3]), offA: Number(m[4]), offB: Number(m[5]) };
    });
    assert.deepEqual(lines.map((l) => [l.reach, l.both]), [[80, false], [80, true], [10, false], [10, true]], `${name}: the four runs, in order`);

    // The distances the sketch's own formula gives for the printed weights. The weights are printed rounded,
    // so the wide hills agree to within a pixel; with narrow hills they agree to the hundredth.
    for (const l of lines) {
      const tolerance = l.reach === 80 ? 1 : 0.005;
      assert.ok(Math.abs(offBy(l.w, A, l.reach) - l.offA) <= tolerance, `${name}: reach ${l.reach}: lesson A is not ${l.offA} px off for these weights`);
      assert.ok(Math.abs(offBy(l.w, B, l.reach) - l.offB) <= tolerance, `${name}: reach ${l.reach}: lesson B is not ${l.offB} px off for these weights`);
    }
    assert.equal(states[0].match(/let reach = (\d+);/)[1], "80", "the sketch starts with wide hills");
    assert.equal(states[5].match(/let reach = (\d+);/)[1], "10", "change 5 makes the hills narrow");
    assert.deepEqual(lines[3].w, JSON.parse(states[6].match(/^ {2}weights = (\[.*\]);$/m)[1]), `${name}: the extra types in what PyTorch printed for narrow hills and both lessons`);
    const listed = (w) => w.join(", ");
    assert.ok(topic.extra.platform.includes(listed(lines[0].w)), `${name}: the record's lesson-A-only weights differ from the printed ones`);
    assert.ok(topic.extra.not_claimed.includes(listed(lines[1].w)), `${name}: the record's both-lessons weights differ from the printed ones`);
    assert.ok(topic.base.measured.includes(`\`lesson B off by\` stayed at ${Math.round(lines[0].offB)}`), `${name}: the sketch's lesson B distance differs from PyTorch's`);

    // forget_nano.py: three runs, line 35 as it is and its two edits, as the record quotes them.
    assert.deepEqual(forget.map((b) => b[0]), ["train/forget_nano.py", "train/forget_nano.py", "train/forget_nano.py"], `${name}: the three runs of forget_nano.py`);
    const chances = forget.map(([, out]) => {
      const m = out.match(/^poem loss \d+\.\d\d -> \d+\.\d\d {2}\(chance per word (\d+%) -> (\d+\.\d\d%)\)\neveryday loss \d+\.\d\d -> \d+\.\d\d {2}\(chance per word \d+\.\d\d% -> \d+%\)\n$/);
      assert.ok(m, `${name}: not what forget_nano.py prints: ${out}`);
      return `${m[1]} to ${m[2]}`;
    });
    for (const chance of chances) assert.ok(recordStrings.some((s) => s.includes(chance)), `${name}: the record does not quote ${chance}`);
    assert.match(pytorch["train/forget_nano.py"].split("\n")[34], /^new_ids = b {2}#/, "line 35 of forget_nano.py is the one-line edit, as the guide says");
  }
});

test("K. guide/topic.json holds only the keys the page and these tests read, at every level", () => {
  const STEP = ["n", "kind", "title", "where", "steps", "before", "after", "typed_characters", "caption", "measured", "not_claimed", "training", "platform"];
  const allowed = {
    "": ["name", "title", "story", "say", "base", "changes", "total_typed_characters", "real_weights", "upstream", "mistakes", "not_checked", "editor", "run_of_show", "extra"],
    base: ["caption", "measured", "not_claimed", "training", "platform"],
    "changes[]": STEP,
    extra: STEP.filter((key) => key !== "n"),
    upstream: ["text", "url"],
    "mistakes[]": ["slip", "what_happens", "recover"],
  };
  const objects = [
    ["", topic],
    ["base", topic.base],
    ...topic.changes.map((c) => ["changes[]", c]),
    ["extra", topic.extra],
    ["upstream", topic.upstream],
    ...topic.mistakes.map((m) => ["mistakes[]", m]),
  ];
  for (const [where, object] of objects) {
    const extra = Object.keys(object).filter((key) => !allowed[where].includes(key));
    assert.deepEqual(extra, [], `guide/topic.json${where ? ` ${where}` : ""} holds keys nothing reads`);
    const missing = allowed[where].filter((key) => key !== "steps" && !(key in object));
    assert.deepEqual(missing, [], `guide/topic.json${where ? ` ${where}` : ""} lacks keys the page reads`);
  }
  for (const list of ["steps", "not_checked", "run_of_show"]) {
    for (const value of [...topic.changes, topic.extra, topic].map((o) => o[list]).filter(Boolean)) {
      assert.ok(value.every((item) => typeof item === "string"), `${list} holds something other than text`);
    }
  }
});
