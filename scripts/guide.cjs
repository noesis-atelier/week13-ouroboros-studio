"use strict";

// Thursday's guide, "Checks itself, then gets fooled": the build takes every code block and every
// line of the guide that comes from the record out of guide/, so the page cannot drift from those files.
// index.html holds the hand-written parts and one <!-- guide:NAME --> marker per filled-in block.

const fs = require("node:fs");
const path = require("node:path");

const GUIDE_DIR = "guide";
const STATE_COUNT = 6; // the sketch as pasted, then one state after each of the five changes
const stateFile = (n) => `${GUIDE_DIR}/state-${n}.js`;
const stillFile = (n) => `images/checks-itself-state-${n}.png`;
const STILL_SIZE = { width: 1356, height: 716 };

// What each still shows. The stills are frames of the six states, in the files named by stillFile().
const STILL_ALT = [
  "The sketch as pasted: a ring of teal dots joined by thin lines, a white circle around one dot and a larger teal dot on another. On the right, two columns of six words, headed the poem and the machine.",
  "After change 1: the same ring and columns, with words: 30 in teal above the columns.",
  "After change 2 and one click: words: 5, and only a few dots and lines left where the ring was.",
  "After change 3 and two clicks: words: 1. No ring is left, only the white circle and the teal dot, and the machine column shows the word \"but\" six times.",
  "After change 4 and two clicks: the full ring is back, and the count reads words: 30.",
  "After change 5 and two clicks: words: 27, a denser web of lines, and the machine column showing single letters and one blank row.",
];

const MARKERS = ["intro", "sketch", "glance", "total", "changes", "slips", "checked", "unchecked", "show", "say"];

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

function loadGuide(rootDir) {
  const topic = JSON.parse(fs.readFileSync(path.join(rootDir, GUIDE_DIR, "topic.json"), "utf8"));
  const states = Array.from({ length: STATE_COUNT }, (_, n) =>
    fs.readFileSync(path.join(rootDir, stateFile(n)), "utf8")
  );
  return { topic, states };
}

// The part of `before` that a change replaces, and the part of `after` it puts there:
// everything between the longest common start and the longest common end.
function changedSpan(before, after) {
  const max = Math.min(before.length, after.length);
  let start = 0;
  while (start < max && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1;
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
  return [
    `<figure class="guide-still">`,
    `<img src="${stillFile(n)}" alt="${escapeHtml(STILL_ALT[n])}" width="${STILL_SIZE.width}" height="${STILL_SIZE.height}" loading="lazy" decoding="async" />`,
    `<figcaption class="guide-caption font-mono">${n === 0 ? "The sketch as pasted" : `After change ${n}`}: one frame</figcaption>`,
    `</figure>`,
  ].join("\n");
}

const kindTag = (kind) =>
  `<span class="guide-tag font-mono ${kind === "DATA" ? "ink-gold" : "ink-teal"}">${escapeHtml(kind)}</span>`;

// "3. It hears only its own words" -> "It hears only its own words"
const shortTitle = (change) => change.title.replace(new RegExp(`^${change.n}\\.\\s+`), "");

function lineCount(text) {
  return text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;
}

function renderBlocks({ topic, states }) {
  const { base, changes, mistakes } = topic;

  const intro = [
    `<p>${prose(topic.story)}</p>`,
    still(0),
    `<dl class="guide-facts">`,
    `<dt>You see</dt><dd>${prose(base.caption)}</dd>`,
    `<dt>Measured</dt><dd>${prose(base.measured)}</dd>`,
    `<dt>Not claimed</dt><dd>${prose(base.not_claimed)}</dd>`,
    `<dt>Behind it</dt><dd>${prose(topic.upstream.what)} <a class="guide-link" href="${escapeHtml(topic.upstream.url)}">${prose(topic.upstream.text)}</a></dd>`,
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
    .map((c) => {
      const span = changedSpan(c.before, c.after);
      const from = `${GUIDE_DIR}/topic.json#changes/${c.n}`;
      const typed = c.after.slice(span.new[0], span.new[1]);
      const keys = `${c.typed_characters} characters`;
      // When you type {, the editor puts the closing } right after it, and Enter moves that } down a line (change 2's
      // steps say so). The highlight shows the }, as part of the change, so the sentence under it says to type the
      // highlighted part except that last }. It can say so only for one { and Enter whose } ends an insertion;
      // for anything else the build stops.
      const autoClosed = (typed.match(/\{\n/g) || []).length;
      const replaces = span.old[1] > span.old[0];
      if (autoClosed && (autoClosed > 1 || replaces || !/\}\n?$/.test(typed))) {
        throw new Error(`change ${c.n}: the guide can only say how to type one { whose } ends an insertion`);
      }
      const howTo = [
        replaces
          ? `Delete the struck-out text in Before and type the highlighted text in its place: ${keys}.`
          : autoClosed
            ? `Type the highlighted part except its last <code>}</code>, which the editor adds by itself: ${keys}, counting each Enter but not the spaces at the start of a line.`
            : `Type only the highlighted part: ${keys}, counting each Enter but not the spaces at the start of a line.`,
        c.steps ? "Step by step, as the keys were pressed in the editor, below." : "",
      ].filter(Boolean).join(" ");
      return [
        `<article id="change-${c.n}" class="guide-step" data-kind="${escapeHtml(c.kind)}">`,
        `<h3 class="guide-h3 font-serif"><span class="guide-num font-mono">${c.n}</span> ${kindTag(c.kind)} ${prose(shortTitle(c))}</h3>`,
        `<dl class="guide-facts">`,
        `<dt>Where</dt><dd>${prose(c.where)}</dd>`,
        `<dt>Before</dt><dd>${codeBlock(c.before, `${from}/before`, { mark: span.old, markClass: "guide-old" })}</dd>`,
        `<dt>After</dt><dd>${codeBlock(c.after, `${from}/after`, { mark: span.new, markClass: "guide-new" })}` +
          `<p class="guide-caption">${howTo}</p></dd>`,
        ...(c.steps
          ? [`<dt>Step by step</dt><dd><ol class="guide-keys">${c.steps.map((step) => `<li>${prose(step)}</li>`).join("")}</ol></dd>`]
          : []),
        `<dt>You see</dt><dd><p>${prose(c.caption)}</p>${still(c.n)}</dd>`,
        `<dt>Measured</dt><dd>${prose(c.measured)}</dd>`,
        `<dt>Not claimed</dt><dd>${prose(c.not_claimed)}</dd>`,
        `</dl>`,
        `</article>`,
      ].join("\n");
    })
    .join("\n\n");

  const slips = mistakes
    .map(
      (m) =>
        `<tr><td data-label="Slip">${prose(m.slip)}</td>` +
        `<td data-label="What happens">${prose(m.what_happens)}</td>` +
        `<td data-label="How to recover">${prose(m.recover)}</td></tr>`
    )
    .join("\n");

  const say = `<blockquote class="guide-say font-serif"><p>${prose(topic.say)}</p></blockquote>`;

  const total = `<p class="guide-caption">${topic.total_typed_characters} characters to type in all. Each count is the keys you press: it counts Enter, not the spaces at the start of a line and not a closing <code>}</code> the editor adds by itself.</p>`;

  // How far the checking has come, and what was not checked, as the record says.
  const checked = `<li>${prose(topic.editor)}</li>`;
  const unchecked =
    `<li>Not checked:<ul class="guide-list">` +
    topic.not_checked.map((item) => `<li>${prose(item)}</li>`).join("") +
    `</ul></li>`;

  // The order in class, as the record gives it.
  const show = `<ol class="guide-list guide-setup">${topic.run_of_show.map((item) => `<li>${prose(item)}</li>`).join("")}</ol>`;

  return { intro, sketch, glance, total, changes: steps, slips, checked, unchecked, show, say };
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
  stateFile,
  stillFile,
  loadGuide,
  fillGuide,
};
