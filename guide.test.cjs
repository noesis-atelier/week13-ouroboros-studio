"use strict";

// Thursday's guide, "Checks itself, then gets fooled": the record, the six sketch states and the built page agree.
// Paths are written out here instead of taken from scripts/guide.cjs, so a mistake there cannot hide from these tests.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, before, after } = require("node:test");

const { buildAll } = require("./scripts/build.cjs");

const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const topic = JSON.parse(read("guide/topic.json"));
const states = [0, 1, 2, 3, 4, 5].map((n) => read(`guide/state-${n}.js`));

const ENTITIES = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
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

// Every string in the record, for finding `code` the record quotes.
const recordStrings = [];
(function collect(value) {
  if (typeof value === "string") recordStrings.push(value);
  else if (value && typeof value === "object") Object.values(value).forEach(collect);
})(topic);

let distDir;
const pages = {};
before(() => {
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), "week13-guide-"));
  buildAll(__dirname, distDir);
  for (const name of ["index.html", "portable.html"]) {
    const html = fs.readFileSync(path.join(distDir, name), "utf8");
    const guide = html.match(/<section id="guide"[\s\S]*?<\/section>/);
    assert.ok(guide, `${name}: no <section id="guide">`);
    pages[name] = guide[0];
  }
});
after(() => {
  if (distDir) fs.rmSync(distDir, { recursive: true, force: true });
});

test("A. Replay: each change's before occurs exactly once in the state before it, and replacing it gives the next state file", () => {
  assert.equal(topic.changes.length, 5, "the record holds five changes");
  topic.changes.forEach((change, i) => {
    assert.equal(change.n, i + 1, "changes are numbered 1 to 5, in order");
    const prev = states[i];
    const at = prev.indexOf(change.before);
    assert.ok(at >= 0, `change ${change.n}: its before text is not in state-${i}.js`);
    assert.equal(prev.indexOf(change.before, at + 1), -1, `change ${change.n}: its before text occurs more than once in state-${i}.js`);
    assert.notEqual(change.before, change.after, `change ${change.n}: before and after are the same`);
    const next = prev.slice(0, at) + change.after + prev.slice(at + change.before.length);
    assert.equal(next, states[i + 1], `change ${change.n}: replacing before with after in state-${i}.js does not give state-${i + 1}.js`);
  });
});

test("B. Every code block the built guide shows is the file or record text it names, and the highlight is all that changes", () => {
  const expected = new Map([["guide/state-0.js", states[0]]]);
  for (const c of topic.changes) {
    expected.set(`guide/topic.json#changes/${c.n}/before`, c.before);
    expected.set(`guide/topic.json#changes/${c.n}/after`, c.after);
  }

  for (const [name, guide] of Object.entries(pages)) {
    assert.doesNotMatch(guide, /<!--\s*guide:/, `${name}: a build marker was left in the page`);

    const shown = new Map();
    for (const [, attrs, inner] of guide.matchAll(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/g)) {
      const from = attr(attrs, "data-from");
      assert.ok(from, `${name}: a code block in the guide does not name its source`);
      assert.ok(expected.has(from), `${name}: a code block names an unknown source, ${from}`);
      assert.ok(!shown.has(from), `${name}: ${from} is shown twice`);
      shown.set(from, inner);
      assert.equal(textOf(inner), expected.get(from), `${name}: the code shown for ${from} differs from the file`);
    }
    assert.deepEqual([...shown.keys()].sort(), [...expected.keys()].sort(), `${name}: the guide must show the sketch and every before and after`);

    // The highlighted text in After is what you type; everything outside it must already be in Before, in place.
    for (const c of topic.changes) {
      const split = (inner, cls) => {
        const marks = [...inner.matchAll(new RegExp(`<mark class="${cls}">([\\s\\S]*?)</mark>`, "g"))];
        assert.ok(marks.length <= 1, `${name}: change ${c.n} has more than one ${cls} highlight`);
        if (marks.length === 0) return null;
        const [m] = marks;
        return [textOf(inner.slice(0, m.index)), textOf(m[1]), textOf(inner.slice(m.index + m[0].length))];
      };
      const added = split(shown.get(`guide/topic.json#changes/${c.n}/after`), "guide-new");
      assert.ok(added && added[1].length > 0, `${name}: change ${c.n} highlights nothing to type`);
      const [head, , tail] = added;
      const removed = split(shown.get(`guide/topic.json#changes/${c.n}/before`), "guide-old");
      const old = removed ? removed[1] : "";
      if (removed) assert.deepEqual([removed[0], removed[2]], [head, tail], `${name}: change ${c.n}: before and after highlight different places`);
      assert.equal(head + old + tail, c.before, `${name}: change ${c.n}: text outside the After highlight is not the Before text`);
    }

    // Inline code must be code from the sketch, or code the record quotes.
    const prose = guide.replace(/<pre\b[\s\S]*?<\/pre>/g, "");
    for (const [, inner] of prose.matchAll(/<code\b[^>]*>([\s\S]*?)<\/code>/g)) {
      const code = textOf(inner);
      const known = states.some((s) => s.includes(code)) || recordStrings.some((s) => s.includes(`\`${code}\``));
      assert.ok(known, `${name}: inline code "${code}" is in no state file and is not quoted in the record`);
    }
  }
});

test("B2. Every record text the guide shows is in the built page as the record has it", () => {
  const texts = [topic.story, topic.say, topic.base.caption, topic.base.measured, topic.base.not_claimed];
  for (const c of topic.changes) {
    texts.push(c.title.replace(/^\d+\.\s+/, ""), c.where, c.caption, c.measured, c.not_claimed);
  }
  for (const c of topic.changes) texts.push(...(c.steps || []));
  for (const m of topic.mistakes) texts.push(m.slip, m.what_happens, m.recover);
  texts.push(topic.editor, ...topic.not_checked, ...topic.run_of_show, topic.upstream.what, topic.upstream.text);
  for (const [name, guide] of Object.entries(pages)) {
    const pageText = flat(textOf(guide));
    for (const text of texts) {
      assert.ok(pageText.includes(flat(text.replace(/`/g, ""))), `${name}: the page does not show "${text}"`);
    }
  }
  // A replay of the word logic is not a run of the sketch: where a text the page shows cites one, a text the page shows says so.
  // Where none does, the page does not speak of one either.
  if (texts.some((text) => /replay of the word logic/i.test(text))) {
    assert.ok(texts.some((text) => /not a run of the sketch in a browser/.test(text)), "the record cites a replay of the word logic, and no text the page shows says what it is");
  } else {
    for (const [name, guide] of Object.entries(pages)) {
      assert.ok(!/replay of (its|the) word logic/i.test(flat(textOf(guide))), `${name}: the page speaks of a replay of the word logic, and no record text cites one`);
    }
  }
  for (const [name, guide] of Object.entries(pages)) {
    // The source behind the idea: once, as the last line of "What the sketch does", its citation the link.
    const links = [...guide.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]).filter((a) => attr(a, "href") === topic.upstream.url);
    assert.equal(links.length, 1, `${name}: the guide should link the source behind the idea once`);
    assert.equal(flat(textOf(links[0])), flat(topic.upstream.text.replace(/`/g, "")), `${name}: the source's link text is not the record's citation`);
    const intro = guide.match(/What the sketch does<\/h3>([\s\S]*?)<h3\b/);
    assert.ok(intro, `${name}: no "What the sketch does"`);
    const labels = [...intro[1].matchAll(/<dt>([^<]*)<\/dt>/g)].map((m) => m[1]);
    assert.equal(labels[labels.length - 1], "Behind it", `${name}: "What the sketch does" does not end with "Behind it"`);
    assert.ok(intro[1].includes(links[0]), `${name}: the source is not under "What the sketch does"`);
  }
  for (const [name, guide] of Object.entries(pages)) {
    const show = guide.match(/<h3 id="guide-show"[\s\S]*?<ol[^>]*>([\s\S]*?)<\/ol>/);
    assert.ok(show, `${name}: no In class, in order list`);
    const items = [...show[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => flat(textOf(m[1])));
    assert.deepEqual(items, topic.run_of_show.map((item) => flat(item.replace(/`/g, ""))), `${name}: the order in class is not the record's, in its order`);
  }
});

test("C. Kinds: every change is DATA or LOGIC, at least two of each, and the page labels each one as the record does", () => {
  const kinds = topic.changes.map((c) => c.kind);
  for (const kind of kinds) assert.ok(kind === "DATA" || kind === "LOGIC", `unknown kind ${kind}`);
  assert.ok(kinds.filter((k) => k === "DATA").length >= 2, `fewer than two DATA changes: ${kinds.join(", ")}`);
  assert.ok(kinds.filter((k) => k === "LOGIC").length >= 2, `fewer than two LOGIC changes: ${kinds.join(", ")}`);

  for (const [name, guide] of Object.entries(pages)) {
    const articles = [...guide.matchAll(/<article id="change-(\d+)"([^>]*)>([\s\S]*?)<\/article>/g)];
    const labels = articles.map(([, n, attrs, body]) => [
      Number(n),
      attr(attrs, "data-kind"),
      textOf(body.match(/<span class="guide-tag[^"]*">([^<]*)<\/span>/)[1]),
    ]);
    assert.deepEqual(labels, topic.changes.map((c) => [c.n, c.kind, c.kind]), `${name}: the steps' kinds differ from the record`);
    const glance = [...guide.matchAll(/<tr><td data-label="#"[\s\S]*?<\/tr>/g)].map((m) =>
      textOf(m[0].match(/<span class="guide-tag[^"]*">([^<]*)<\/span>/)[1])
    );
    assert.deepEqual(glance, kinds, `${name}: the at-a-glance table's kinds differ from the record`);
  }
});

test("D. The guide shows one still per state, in order, each the PNG it names, and links all six state files as served", () => {
  for (const [name, guide] of Object.entries(pages)) {
    const imgs = [...guide.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(imgs.map((tag) => attr(tag, "src")), [0, 1, 2, 3, 4, 5].map((n) => `images/checks-itself-state-${n}.png`), `${name}: stills`);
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
      const article = guide.match(new RegExp(`<article id="change-${c.n}"[\\s\\S]*?</article>`))[0];
      assert.ok(article.includes(`images/checks-itself-state-${c.n}.png`), `${name}: change ${c.n} does not show the still after it`);
    }

    const linked = new Set([...guide.matchAll(/\shref="(guide\/state-\d\.js)"/g)].map((m) => m[1]));
    assert.deepEqual([...linked].sort(), [0, 1, 2, 3, 4, 5].map((n) => `guide/state-${n}.js`), `${name}: state files linked`);
    for (const file of linked) {
      assert.equal(fs.readFileSync(path.join(distDir, file), "utf8"), read(file), `${file} as served differs from the repo`);
    }
  }
});

test("E. Each line number a change's where names is a line that change writes, or, for an insertion, the line it goes after", () => {
  topic.changes.forEach((c, i) => {
    const lines = (text) => text.replace(/\n$/, "").split("\n");
    const a = lines(states[i]);
    const b = lines(states[i + 1]);
    let top = 0;
    while (top < a.length && top < b.length && a[top] === b[top]) top += 1;
    let bottom = 0;
    while (bottom < a.length - top && bottom < b.length - top && a[a.length - 1 - bottom] === b[b.length - 1 - bottom]) bottom += 1;
    // An insertion leaves every line of the state before it in place; there the where may also name
    // the line the new text goes after, where the caret is put before pressing Enter.
    const insertion = top + bottom === a.length;
    const [first, last] = [insertion ? top : top + 1, b.length - bottom];
    const named = [...c.where.matchAll(/\bline (\d+)/gi)].map((m) => Number(m[1]));
    assert.ok(named.length > 0, `change ${c.n}: its where names no line`);
    for (const line of named) {
      assert.ok(line >= first && line <= last, `change ${c.n}: line ${line} is not one it writes or goes after (lines ${first} to ${last} of state-${i + 1}.js)`);
    }
  });
});

test("F. Numbers the code decides: the counts, the canvas width, the if-line's 10 and the sketch's length on the page come from the code", () => {
  // The poem as the sketch spells it: its string literals joined.
  const poemDecl = states[0].match(/^let poem =([\s\S]*?);$/m);
  assert.ok(poemDecl, "state-0.js declares no poem");
  const poem = [...poemDecl[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`)).join("");

  // p5's splitTokens(value, delims) splits on any one of the delimiter characters and drops empty pieces.
  const delims = states[0].match(/splitTokens\(poem, "([^"]*)"\)/);
  assert.ok(delims, "state-0.js no longer calls splitTokens(poem, \"...\")");
  const charClass = delims[1].replace(/[\\\]^-]/g, "\\$&");
  const words = poem.split(new RegExp(`[${charClass}]`)).filter(Boolean).map((w) => w.toLowerCase());
  const entries = (seq) => new Set(Array.from({ length: seq.length - 1 }, (_, i) => seq[i])).size; // keys of the next-word table
  const wordKeys = entries(words);
  const charKeys = entries(poem); // change 5 relearns from the poem's characters

  const mentions = (text, wanted) => assert.ok(text.includes(wanted), `"${wanted}" not in: ${text}`);
  mentions(topic.base.measured, `The poem has ${words.length} words, ${new Set(words).size} of them different`);
  mentions(topic.base.measured, `the ring holds ${wordKeys} dots`);
  mentions(topic.changes[0].caption, `\`words: ${wordKeys}\``);
  mentions(topic.changes[4].caption, `\`words: ${charKeys}\``);
  mentions(topic.changes[4].not_claimed, `${charKeys} is below the poem's ${wordKeys}`);
  mentions(topic.story, `falls from ${wordKeys}`);
  mentions(topic.story, `passes at ${charKeys}`);

  const threshold = states[4].match(/if \(Object\.keys\(chain\)\.length < (\d+)\)/);
  assert.ok(threshold, "state-4.js has no if-line");
  mentions(topic.story, `under ${threshold[1]}`);
  mentions(topic.changes[3].not_claimed, `The ${threshold[1]} is my number`);

  // Line 46, which the record and the page name, is where the machine falls back when its table has no next word.
  states.forEach((s, n) => assert.match(s.split("\n")[45], /cur = random\(chain\[cur\] \|\| \w+\);/, `line 46 of state-${n}.js is not the fallback line`));

  const canvases = states.map((s) => (s.match(/createCanvas\((\d+), (\d+)\)/) || [])[1]);
  assert.equal(new Set(canvases).size, 1, `the states draw on canvases of different widths: ${canvases}`);
  for (const [name, guide] of Object.entries(pages)) {
    const text = flat(textOf(guide));
    mentions(text, `The canvas is ${canvases[0]} px wide`);
    mentions(text, `compares that count with ${threshold[1]}`);
    mentions(text, `sketch.js · ${lineCount(states[0])} lines`);
    // A double click relearns and re-reads at once: the full count, the poem's words, or its characters after change 5.
    mentions(text, `so only the full count shows: words: ${wordKeys}, or words: ${charKeys} after change 5`);
  }
});

test("G. Characters to type: the record's count for each change is the keys it needs, and the page shows the record's counts", () => {
  // The keys you press: the text a change adds, without the spaces at the start of a line, and without
  // the closing } (and the line break before it) that the editor adds by itself after { and Enter.
  let total = 0;
  for (const c of topic.changes) {
    const max = Math.min(c.before.length, c.after.length);
    let start = 0;
    while (start < max && c.before[start] === c.after[start]) start += 1;
    let end = 0;
    while (end < max - start && c.before[c.before.length - 1 - end] === c.after[c.after.length - 1 - end]) end += 1;
    const added = c.after.slice(start, c.after.length - end);
    const unindented = added.split("\n").map((line) => line.trimStart()).join("\n");
    const autoClosed = (unindented.match(/\{\n/g) || []).length;
    const keys = unindented.length - 2 * autoClosed;
    assert.equal(c.typed_characters, keys, `change ${c.n}: the record says ${c.typed_characters} characters, the change needs ${keys}`);
    total += keys;
  }
  assert.equal(topic.total_typed_characters, total, "the record's total is not the sum of the five changes");

  for (const [name, guide] of Object.entries(pages)) {
    const rows = [...guide.matchAll(/<td data-label="To type"[^>]*>([^<]*)<\/td>/g)].map((m) => textOf(m[1]));
    assert.deepEqual(rows, topic.changes.map((c) => `${c.typed_characters} characters`), `${name}: the at-a-glance counts`);
    for (const c of topic.changes) {
      const article = guide.match(new RegExp(`<article id="change-${c.n}"[\\s\\S]*?</article>`))[0];
      assert.match(flat(textOf(article)), new RegExp(`: ${c.typed_characters} characters[,.]`), `${name}: change ${c.n} does not say how many characters to type`);
      // The highlight shows the whole change, the } the editor adds included; the sentence says not to type that }.
      const typed = article.match(/<mark class="guide-new">([\s\S]*?)<\/mark>/);
      const editorAdds = typed && /\{\n/.test(decode(typed[1])) && /\}\n?$/.test(decode(typed[1]));
      const sentence = flat(textOf(article.match(/<p class="guide-caption">([\s\S]*?)<\/p>/)[1]));
      if (editorAdds) {
        assert.ok(sentence.startsWith(`Type the highlighted part except its last }, which the editor adds by itself: ${c.typed_characters} characters`), `${name}: change ${c.n}'s highlight ends with the } the editor adds, and the sentence does not say to leave it out: ${sentence}`);
      } else {
        assert.ok(!sentence.includes("except its last }"), `${name}: change ${c.n} has no } the editor adds: ${sentence}`);
      }
    }
    assert.ok(flat(textOf(guide)).includes(`${total} characters to type in all`), `${name}: the total`);
  }
});

test("K. guide/topic.json holds only the keys the page and these tests read, at every level", () => {
  const allowed = {
    "": ["story", "say", "base", "changes", "total_typed_characters", "upstream", "mistakes", "not_checked", "editor", "run_of_show"],
    base: ["caption", "measured", "not_claimed"],
    upstream: ["text", "url", "what"],
    "changes[]": ["n", "kind", "title", "where", "before", "after", "typed_characters", "caption", "measured", "not_claimed", "steps"],
    "mistakes[]": ["slip", "what_happens", "recover"],
  };
  const objects = [
    ["", topic],
    ["base", topic.base],
    ["upstream", topic.upstream],
    ...topic.changes.map((c) => ["changes[]", c]),
    ...topic.mistakes.map((m) => ["mistakes[]", m]),
  ];
  for (const [where, object] of objects) {
    const extra = Object.keys(object).filter((key) => !allowed[where].includes(key));
    assert.deepEqual(extra, [], `guide/topic.json${where ? ` ${where}` : ""} holds keys nothing reads`);
    const missing = allowed[where].filter((key) => key !== "steps" && !(key in object));
    assert.deepEqual(missing, [], `guide/topic.json${where ? ` ${where}` : ""} lacks keys the page reads`);
  }
  for (const value of [...topic.changes.map((c) => c.steps).filter(Boolean), topic.not_checked, topic.run_of_show]) {
    assert.ok(Array.isArray(value) && value.every((item) => typeof item === "string"), "steps, not_checked and run_of_show must be lists of text");
  }
});
