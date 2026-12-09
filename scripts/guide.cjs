"use strict";

// Thursday's guide: the build takes every code block and every line of the guide that comes from the
// record out of guide/ (and the run commands out of the two PyTorch files in train/), so the page cannot
// drift from those files. index.html holds the hand-written parts and one <!-- guide:NAME --> marker per
// filled-in block.

const fs = require("node:fs");
const path = require("node:path");

const GUIDE_DIR = "guide";
const STATE_COUNT = 7; // the sketch as pasted, one state after each of the five changes, then the optional extra
const EXTRA_STATE = 6;
const stateFile = (n) => `${GUIDE_DIR}/state-${n}.js`;
const stillFile = (n) => `images/never-forgets-state-${n}.png`;
const STILL_SIZE = { width: 1360, height: 720 };
const PYTORCH_FILES = ["train/eight_weights.py", "train/forget_nano.py"];

// What each still shows. The stills are frames of the seven states, in the files named by stillFile().
const STILL_ALT = [
  "The sketch as pasted: an amber curve passes through four white dots on the left and misses the four teal dots on the right. The labels read lesson A off by 0 px and lesson B off by 59 px; eight amber numbers along the bottom are the weights.",
  "After change 1 and a click: the curve now passes through the four teal dots and misses the third and fourth white dots. Lesson A off by 44 px, lesson B off by 1 px.",
  "After change 2: the same curve, with eight faint amber hills along the bottom, one above each number, each overlapping its neighbours.",
  "After change 3 and a click: the curve passes through all eight dots. Both labels read off by 2 px.",
  "After change 4 and a click: the curve passes through the teal dots and the fourth white dot, and misses the second and third white dots. Lesson A off by 28 px.",
  "After change 5 and a click: the hills are narrow spikes. The curve is a flat line with one spike through each dot, and both labels read off by 0 px.",
  "After the optional extra, before any click: the same narrow spikes through all eight dots, and both labels read off by 0 px. The weights are 30, -10, -50, 50, -60, 60, -40, 30.",
];

const MARKERS = [
  "head", "intro", "sketch", "glance", "total", "changes", "extra",
  "run-eight", "run-forget", "slips", "checked", "unchecked", "upstream", "show", "say",
];

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Record text is plain text in which `backticks` mark code.
function prose(text) {
  return escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}

// The command in a PyTorch file's header comment ("... Run: <command>"), without an optional " [seed]".
function runCommand(source, file) {
  const m = source.match(/^#.*\bRun: (.+)$/m);
  if (!m) throw new Error(`${file} has no "Run: <command>" line in its header.`);
  return m[1].replace(/ \[seed\]$/, "");
}

function loadGuide(rootDir) {
  const topic = JSON.parse(fs.readFileSync(path.join(rootDir, GUIDE_DIR, "topic.json"), "utf8"));
  const states = Array.from({ length: STATE_COUNT }, (_, n) =>
    fs.readFileSync(path.join(rootDir, stateFile(n)), "utf8")
  );
  const runs = Object.fromEntries(
    PYTORCH_FILES.map((file) => [file, runCommand(fs.readFileSync(path.join(rootDir, file), "utf8"), file)])
  );
  return { topic, states, runs };
}

// The part of `before` that a change replaces, and the part of `after` it puts there: everything between
// the longest common start and the longest common end, widened to whole words, because a student
// double-clicks a word and types its replacement (`80` becomes `10`, not `8` becomes `1`).
function changedSpan(before, after) {
  const word = (ch) => ch !== undefined && /\w/.test(ch);
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1;
  while (start > 0 && word(before[start - 1])) start -= 1;
  while (end > 0 && word(before[before.length - end])) end -= 1;
  return {
    old: [start, before.length - end],
    new: [start, after.length - end],
  };
}

function codeBlock(text, from, { id = "", mark = null, markClass = "", extraClass = "" } = {}) {
  const idAttr = id ? ` id="${id}"` : "";
  let inner = escapeHtml(text);
  if (mark && mark[1] > mark[0]) {
    inner =
      escapeHtml(text.slice(0, mark[0])) +
      `<mark class="${markClass}">${escapeHtml(text.slice(mark[0], mark[1]))}</mark>` +
      escapeHtml(text.slice(mark[1]));
  }
  const cls = extraClass ? `guide-code ${extraClass}` : "guide-code";
  return `<pre class="${cls}" data-from="${from}"><code${idAttr}>${inner}</code></pre>`;
}

function still(n) {
  const label = n === 0 ? "The sketch as pasted" : n === EXTRA_STATE ? "After the optional extra" : `After change ${n}`;
  return [
    `<figure class="guide-still">`,
    `<img src="${stillFile(n)}" alt="${escapeHtml(STILL_ALT[n])}" width="${STILL_SIZE.width}" height="${STILL_SIZE.height}" loading="lazy" decoding="async" />`,
    `<figcaption class="guide-caption font-mono">${label}: one frame</figcaption>`,
    `</figure>`,
  ].join("\n");
}

const kindTag = (kind) =>
  `<span class="guide-tag font-mono ${kind === "DATA" ? "ink-gold" : "ink-teal"}">${escapeHtml(kind)}</span>`;

// "3. Half its practice re-reads lesson A" -> "Half its practice re-reads lesson A"; "Extra. Import ..." -> "Import ..."
const shortTitle = (change) => change.title.replace(/^(\d+|Extra)\.\s+/, "");

function lineCount(text) {
  return text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
}

// One step of the guide: a change, or the optional extra. `from` names where its code comes from in the record.
function renderStep(c, { id, number, from, stillState, optional = false }) {
  const span = changedSpan(c.before, c.after);
  const typed = c.after.slice(span.new[0], span.new[1]);
  const keys = `${c.typed_characters} characters`;
  const howTo = [
    span.old[1] > span.old[0]
      ? `Delete the struck-out text in Before and type the highlighted text in its place: ${keys}.`
      : `Type only the highlighted part: ${keys}, counting each Enter but not the spaces at the start of a line.`,
    /\{\n/.test(typed) && !c.steps
      ? "When you type <code>{</code>, the editor adds the closing <code>}</code> by itself: don't type it again."
      : "",
    c.steps ? "Step by step, as the keys were pressed in the editor, below." : "",
  ].filter(Boolean).join(" ");
  const tag = optional ? `<span class="guide-tag font-mono muted">OPTIONAL</span> ${kindTag(c.kind)}` : kindTag(c.kind);
  return [
    `<article id="${id}" class="guide-step${optional ? " guide-optional" : ""}" data-kind="${escapeHtml(c.kind)}">`,
    `<h3 class="guide-h3 font-serif"><span class="guide-num font-mono">${number}</span> ${tag} ${prose(shortTitle(c))}</h3>`,
    `<dl class="guide-facts">`,
    `<dt>Where</dt><dd>${prose(c.where)}</dd>`,
    `<dt>Before</dt><dd>${codeBlock(c.before, `${from}/before`, { mark: span.old, markClass: "guide-old" })}</dd>`,
    `<dt>After</dt><dd>${codeBlock(c.after, `${from}/after`, { mark: span.new, markClass: "guide-new" })}` +
      `<p class="guide-caption">${howTo}</p></dd>`,
    ...(c.steps
      ? [`<dt>Step by step</dt><dd><ol class="guide-keys">${c.steps.map((step) => `<li>${prose(step)}</li>`).join("")}</ol></dd>`]
      : []),
    `<dt>You see</dt><dd><p>${prose(c.caption)}</p>${still(stillState)}</dd>`,
    `<dt>Training</dt><dd>${prose(c.training)}</dd>`,
    `<dt>In PyTorch</dt><dd>${prose(c.platform)}</dd>`,
    `<dt>Measured</dt><dd>${prose(c.measured)}</dd>`,
    `<dt>Not claimed</dt><dd>${prose(c.not_claimed)}</dd>`,
    `</dl>`,
    `</article>`,
  ].join("\n");
}

function renderBlocks({ topic, states, runs }) {
  const { base, changes, mistakes, extra } = topic;

  const head = [
    `<h2 id="guide-heading" class="part-title font-serif">${prose(topic.name)}</h2>`,
    `<p class="part-question font-serif">${prose(topic.title)}</p>`,
  ].join("\n");

  const intro = [
    `<p>${prose(topic.story)}</p>`,
    still(0),
    `<dl class="guide-facts">`,
    `<dt>You see</dt><dd>${prose(base.caption)}</dd>`,
    `<dt>Weights</dt><dd>${prose(topic.real_weights)}</dd>`,
    `<dt>Training</dt><dd>${prose(base.training)}</dd>`,
    `<dt>In PyTorch</dt><dd>${prose(base.platform)}</dd>`,
    `<dt>Measured</dt><dd>${prose(base.measured)}</dd>`,
    `<dt>Not claimed</dt><dd>${prose(base.not_claimed)}</dd>`,
    `</dl>`,
  ].join("\n");

  const sketch = [
    `<div class="guide-code-head font-mono">`,
    `<span class="muted">sketch.js · ${lineCount(states[0])} lines</span>`,
    `<button type="button" class="text-btn ink-gold no-print" data-copy="guide-state-0" data-copy-label="the sketch">Copy the sketch</button>`,
    `</div>`,
    codeBlock(states[0], stateFile(0), { id: "guide-state-0", extraClass: "guide-code-full" }),
  ].join("\n");

  const glance = changes
    .map(
      (c) =>
        `<tr><td data-label="#" class="font-mono"><a class="guide-link" href="#change-${c.n}">${c.n}</a></td>` +
        `<td data-label="Kind">${kindTag(c.kind)}</td>` +
        `<td data-label="Change">${prose(shortTitle(c))}</td>` +
        `<td data-label="To type" class="tabular-nums">${c.typed_characters} characters</td></tr>`
    )
    .join("\n");

  const steps = changes
    .map((c) =>
      renderStep(c, { id: `change-${c.n}`, number: c.n, from: `${GUIDE_DIR}/topic.json#changes/${c.n}`, stillState: c.n })
    )
    .join("\n\n");

  const extraStep = renderStep(extra, {
    id: "extra",
    number: "+",
    from: `${GUIDE_DIR}/topic.json#extra`,
    stillState: EXTRA_STATE,
    optional: true,
  });

  const run = (file) => codeBlock(runs[file], `${file}#run`);

  const slips = mistakes
    .map(
      (m) =>
        `<tr><td data-label="Slip">${prose(m.slip)}</td>` +
        `<td data-label="What happens">${prose(m.what_happens)}</td>` +
        `<td data-label="How to recover">${prose(m.recover)}</td></tr>`
    )
    .join("\n");

  const say = `<blockquote class="guide-say font-serif"><p>${prose(topic.say)}</p></blockquote>`;

  const total = `<p class="guide-caption">${topic.total_typed_characters} characters to type in all. Each count is the keys you press: it counts Enter, not the spaces at the start of a line, not the arrow keys, and not a closing bracket the editor adds by itself.</p>`;

  // How far the checking has come, and what was not checked, as the record says.
  const checked = `<li>${prose(topic.editor)}</li>`;
  const unchecked =
    `<li>Not checked:<ul class="guide-list">` +
    topic.not_checked.map((item) => `<li>${prose(item)}</li>`).join("") +
    `</ul></li>`;

  const upstream = `<a class="guide-link" href="${escapeHtml(topic.upstream.url)}">${prose(topic.upstream.text)}</a>`;

  // The order to show it in class, as the record lists it.
  const show = `<ol class="guide-list guide-setup">${topic.run_of_show.map((item) => `<li>${prose(item)}</li>`).join("")}</ol>`;

  return {
    head, intro, sketch, glance, total, changes: steps, extra: extraStep,
    "run-eight": run(PYTORCH_FILES[0]), "run-forget": run(PYTORCH_FILES[1]),
    slips, checked, unchecked, upstream, show, say,
  };
}

// Replace each <!-- guide:NAME --> marker in the page with its block. A missing or repeated marker stops the build.
function fillGuide(html, guide) {
  const blocks = renderBlocks(guide);
  let out = html;
  for (const name of MARKERS) {
    const marker = `<!-- guide:${name} -->`;
    const count = out.split(marker).length - 1;
    if (count !== 1) throw new Error(`index.html must hold ${marker} exactly once (found ${count}).`);
    out = out.replace(marker, () => blocks[name]);
  }
  const left = out.match(/<!--\s*guide:[^>]*-->/);
  if (left) throw new Error(`index.html holds an unknown guide marker: ${left[0]}`);
  return out;
}

module.exports = {
  GUIDE_DIR,
  STATE_COUNT,
  STILL_SIZE,
  PYTORCH_FILES,
  stateFile,
  stillFile,
  loadGuide,
  fillGuide,
};
