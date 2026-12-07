"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const QS = require("./quiet-studies.js");

const BANNED_PURPLE_HEXES = [
  "#7c3aed",
  "#8b5cf6",
  "#a855f7",
  "#6366f1",
  "#9333ea",
  "#c084fc",
  "#4f46e5",
  "#6d28d9",
  "#9d4edd",
  "#a78bfa",
  "#818cf8"
];

function createMockCanvas(cssW) {
  const fills = [];
  const texts = [];
  const fonts = [];
  const listeners = Object.create(null);

  const ctx = {
    font: '16px "Courier New", monospace',
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    textAlign: "left",
    textBaseline: "alphabetic",
    lineCap: "butt",
    setTransform() {},
    save() {},
    restore() {},
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, fill: this.fillStyle });
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    bezierCurveTo() {},
    arc() {},
    stroke() {},
    measureText(str) {
      const m = /(\d+(?:\.\d+)?)px/.exec(this.font);
      const px = m ? Number(m[1]) : 16;
      return { width: String(str).length * px * 0.56 };
    },
    fillText(txt, x, y) {
      const m = /(\d+(?:\.\d+)?)px/.exec(this.font);
      const px = m ? Number(m[1]) : 16;
      fonts.push(px);
      texts.push({
        txt: String(txt),
        x,
        y,
        px,
        align: this.textAlign,
        baseline: this.textBaseline,
        fill: this.fillStyle
      });
    }
  };

  return {
    width: 0,
    height: 0,
    clientWidth: cssW,
    getBoundingClientRect() {
      return {
        left: 0,
        top: 0,
        width: cssW,
        height: Math.round((cssW * 360) / 680)
      };
    },
    getContext(kind) {
      return kind === "2d" ? ctx : null;
    },
    addEventListener(name, fn) {
      listeners[name] = fn;
    },
    removeEventListener(name) {
      delete listeners[name];
    },
    _fills: fills,
    _texts: texts,
    _fonts: fonts,
    _listeners: listeners
  };
}

test("1. Source hygiene: zero eval/new Function/Math.random, zero path leaks, zero purple hexes", () => {
  const src = fs.readFileSync(path.join(__dirname, "quiet-studies.js"), "utf8");
  assert.doesNotMatch(src, /\beval\s*\(/, "quiet-studies.js must not call eval()");
  assert.doesNotMatch(src, /\bnew\s+Function\s*\(/, "quiet-studies.js must not call new Function()");
  assert.doesNotMatch(src, /Math\.random\s*\(/, "quiet-studies.js must not call Math.random()");
  assert.doesNotMatch(src, /\/Users\/|\/home\//, "quiet-studies.js must not leak local home paths");
  assert.doesNotMatch(src, /<\/script/i, "quiet-studies.js must not contain raw </script tags");

  const lower = src.toLowerCase();
  for (const hex of BANNED_PURPLE_HEXES) {
    assert.ok(!lower.includes(hex), `Banned purple/indigo hex found in quiet-studies.js: ${hex}`);
  }
});

test("2. Exact PALETTE and 5-study STUDIES contract matches Topic Manifest spec", () => {
  assert.deepEqual(QS.PALETTE, {
    dark: {
      bg: "#0e0f12",
      ink: "#eae6df",
      gold: "#d8a35a",
      teal: "#5fb8a6",
      ember: "#d96b57",
      muted: "#888a90",
      rule: "rgba(234,230,223,0.14)"
    },
    light: {
      bg: "#f6f2e8",
      ink: "#1c1a17",
      gold: "#9c5c12",
      teal: "#1f6e5f",
      ember: "#b53c28",
      muted: "#5c5850",
      rule: "rgba(28,26,23,0.14)"
    }
  });

  assert.ok(Array.isArray(QS.STUDIES));
  assert.equal(QS.STUDIES.length, 5);

  const expectedMeta = [
    ["echo-ash", "I", "Echo & Ash", "DATA"],
    ["attention-sink", "II", "Gravity of Word Zero", "LOGIC"],
    ["grey-blur", "III", "Crystallize / Grey Blur", "DATA"],
    ["surprise-gate", "IV", "Never Forget", "LOGIC"],
    ["ouroboros-workspace", "V", "Ouroboros Workspace", "LOGIC"]
  ];

  QS.STUDIES.forEach((study, idx) => {
    const [id, roman, title, editKind] = expectedMeta[idx];
    assert.equal(study.id, id);
    assert.equal(study.roman, roman);
    assert.equal(study.title, title);
    assert.ok(typeof study.topic === "string" && study.topic.length > 4);
    assert.ok(typeof study.question === "string" && study.question.endsWith("?"));
    assert.ok(typeof study.citation === "string" && study.citation.length > 4);
    assert.ok(typeof study.kinship === "string" && study.kinship.length > 4);
    assert.ok(typeof study.interactionHint === "string" && study.interactionHint.length > 8);
    assert.equal(study.classEdit.kind, editKind);
    assert.ok(study.classEdit.before.startsWith("let "));
    assert.ok(study.classEdit.after.startsWith("let "));
    assert.notEqual(study.classEdit.before, study.classEdit.after);
    assert.ok(typeof study.classEdit.why === "string" && study.classEdit.why.length > 12);
    assert.ok(study.defaultParams && Object.keys(study.defaultParams).length === 3);
    assert.equal(typeof study.buildP5Code, "function");
    assert.equal(typeof study.parseParams, "function");
    assert.equal(typeof study.createRenderer, "function");
  });
});

test("3. buildP5Code() produces concise (~24-40 line) valid p5.js syntax and round-trips classEdit", () => {
  for (const study of QS.STUDIES) {
    const code = study.buildP5Code(study.defaultParams);
    const lines = code.split("\n");
    assert.ok(
      lines.length >= 24 && lines.length <= 40,
      `${study.id} p5.js line count out of range (expected 24..40, got ${lines.length})`
    );

    // Syntax check only via vm.Script (never executed)
    assert.doesNotThrow(() => new vm.Script(code), `${study.id} default p5.js code failed syntax check`);
    assert.match(code, /function\s+setup\s*\(/, `${study.id} must define setup()`);
    assert.match(code, /function\s+draw\s*\(/, `${study.id} must define draw()`);
    assert.match(code, /createCanvas\(\s*680\s*,\s*360\s*\)/, `${study.id} must create 680x360 canvas`);

    // Exact verbatim classEdit.before match & Try Edit round-trip
    assert.ok(
      code.includes(study.classEdit.before),
      `${study.id} buildP5Code() must include verbatim classEdit.before: ${study.classEdit.before}`
    );
    const editedCode = code.replace(study.classEdit.before, study.classEdit.after);
    assert.doesNotThrow(() => new vm.Script(editedCode), `${study.id} edited p5.js code failed syntax check`);

    const parsed = study.parseParams(editedCode, study.defaultParams);
    assert.equal(parsed.error, null, `${study.id} classEdit parseParams returned error: ${parsed.error}`);
    assert.equal(parsed.changedCount, 1, `${study.id} classEdit should change exactly 1 param`);

    const rebuilt = study.buildP5Code(parsed.params);
    assert.ok(
      rebuilt.includes(study.classEdit.after),
      `${study.id} rebuilt p5.js code should contain classEdit.after`
    );
    assert.doesNotThrow(() => new vm.Script(rebuilt), `${study.id} rebuilt p5.js code failed syntax check`);
  }
});

test("4. parseParams() safely updates params, clamps bounds, and blocks injection/prototype pollution", () => {
  const s1 = QS.STUDIES[0]; // echo-ash
  const malicious = [
    'let __proto__ = "polluted";',
    'let constructor = "evil";',
    'let prototype = 999;',
    'let corpus = "betty"; // inline comment',
    "let mix = 9.99;",
    "let floor = -2.5;"
  ].join("\n");

  const res = s1.parseParams(malicious, s1.defaultParams);
  assert.equal(res.error, null);
  assert.equal(res.params.corpus, "betty");
  assert.equal(res.params.mix, 0.5);
  assert.equal(res.params.floor, 0);
  assert.equal(res.changedCount, 2);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(res.params, "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(res.params, "constructor"), false);

  // Code injection rejected without throwing
  const injected = 'let corpus = "basho";\nlet mix = process.exit(1);\nlet floor = 0.10;';
  const bad = s1.parseParams(injected, s1.defaultParams);
  assert.ok(typeof bad.error === "string" && bad.error.length > 0);
  assert.equal(bad.params.mix, s1.defaultParams.mix);
  assert.equal(bad.params.floor, 0.1);

  // Unknown enum rejected cleanly
  const badCorpus = 'let corpus = "invalid";\nlet mix = 0.25;';
  const badEnum = s1.parseParams(badCorpus, s1.defaultParams);
  assert.ok(typeof badEnum.error === "string" && badEnum.error.includes("corpus"));
  assert.equal(badEnum.params.corpus, "basho");
  assert.equal(badEnum.params.mix, 0.25);

  // Empty / missing let lines handled gracefully
  const empty = s1.parseParams("function draw() {}", s1.defaultParams);
  assert.ok(typeof empty.error === "string");
  assert.equal(empty.changedCount, 0);
  assert.deepEqual(empty.params, s1.defaultParams);

  // Integer rounding and bounds across studies
  const s2 = QS.STUDIES[1];
  const p2 = s2.parseParams("let temp = 0.01;\nlet sink = 99;\nlet ablate = 5;", s2.defaultParams);
  assert.equal(p2.error, null);
  assert.equal(p2.params.temp, 0.15);
  assert.equal(p2.params.sink, 4.0);
  assert.equal(p2.params.ablate, 1);

  const s4 = QS.STUDIES[3];
  const p4 = s4.parseParams("let gate = 2.6;\nlet decay = 0.4;\nlet speed = 10;", s4.defaultParams);
  assert.equal(p4.error, null);
  assert.equal(p4.params.gate, 3);
  assert.equal(p4.params.decay, 0.4);
  assert.equal(p4.params.speed, 3.0);
});

test("5. All 5 renderers honor >=12px typography at 680px & 360px, dual theme, pointer/click, and clean destroy", () => {
  for (const study of QS.STUDIES) {
    for (const cssW of [680, 360]) {
      const canvas = createMockCanvas(cssW);
      const renderer = study.createRenderer(canvas, study.defaultParams);

      assert.ok(canvas._texts.length > 0, `${study.id}@${cssW} must draw text on initial frame`);
      assert.equal(canvas._fills[0].fill, QS.PALETTE.dark.bg, `${study.id} defaults to dark obsidian bg`);

      for (const px of canvas._fonts) {
        assert.ok(px >= 12, `${study.id}@${cssW} drew font smaller than 12px (${px}px)`);
      }
      for (const t of canvas._texts) {
        assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y), `${study.id}@${cssW} drew non-finite coords`);
      }

      // Caption always sits inside canvas bounds
      const caption = canvas._texts[canvas._texts.length - 1];
      assert.ok(caption.x <= cssW && caption.x >= 0, `${study.id}@${cssW} caption clipped horizontally`);
      assert.ok(caption.y <= Math.round((cssW * 360) / 680) && caption.y >= 12, `${study.id}@${cssW} caption clipped vertically`);

      // Dual theme switching
      const beforeFills = canvas._fills.length;
      renderer.setTheme(true);
      assert.equal(canvas._fills[beforeFills].fill, QS.PALETTE.light.bg, `${study.id} setTheme(true) must paint Warm Paper bg`);
      const beforeDark = canvas._fills.length;
      renderer.setTheme(false);
      assert.equal(canvas._fills[beforeDark].fill, QS.PALETTE.dark.bg, `${study.id} setTheme(false) must restore Obsidian bg`);

      // Pointer move + click + step + reset
      if (canvas._listeners.pointermove) {
        canvas._listeners.pointermove({ clientX: cssW * 0.85, clientY: 120 });
      }
      if (canvas._listeners.click) {
        canvas._listeners.click({ clientX: cssW * 0.15, clientY: 160 });
      }
      renderer.step();
      renderer.reset();

      // Destroy cleans up all event listeners & safely no-ops
      renderer.destroy();
      assert.equal(Object.keys(canvas._listeners).length, 0, `${study.id} destroy() leaked DOM listeners`);
      assert.doesNotThrow(() => {
        renderer.setParams(study.defaultParams);
        renderer.setTheme(true);
        renderer.step();
        renderer.reset();
        renderer.destroy();
      });
    }
  }
});

test("6. Real-math pedagogical deltas on all 5 studies under classEdit & exact determinism", () => {
  const lastCaption = (canvas) => canvas._texts[canvas._texts.length - 1].txt;

  // Study I: Echo & Ash (mix=0.00 collapses vs mix=0.25 rescues alive%)
  {
    const s = QS.STUDIES[0];
    const c1 = createMockCanvas(680);
    const r1 = s.createRenderer(c1, { corpus: "basho", mix: 0.0, floor: 0.0 });
    const baseCap = lastCaption(c1);
    const basePct = Number(/(\d+)% alive/.exec(baseCap)[1]);
    r1.setParams({ mix: 0.25 });
    const editCap = lastCaption(c1);
    const editPct = Number(/(\d+)% alive/.exec(editCap)[1]);
    assert.ok(editPct > basePct + 15, `Study I mix=0.25 should rescue alive% (${basePct}% -> ${editPct}%)`);
    r1.destroy();
  }

  // Study II: Gravity of Word Zero (ablate 0 -> 1 flips to 100% semantic)
  {
    const s = QS.STUDIES[1];
    const c = createMockCanvas(680);
    const r = s.createRenderer(c, s.defaultParams);
    assert.match(lastCaption(c), /^sink \d+%/);
    r.setParams({ ablate: 1 });
    assert.match(lastCaption(c), /word 0 ablated · semantic 100%/);
    r.destroy();
  }

  // Study III: Crystallize / Grey Blur (gen 0 -> 5 erodes rare words; anchor rescues)
  {
    const s = QS.STUDIES[2];
    const c = createMockCanvas(680);
    const r = s.createRenderer(c, { gen: 0, anchor: 0.0, blur: 0.65 });
    assert.match(lastCaption(c), /5\/5 rare crisp/);
    r.setParams({ gen: 5, anchor: 0.0 });
    const eroded = Number(/(\d+)\/5 rare crisp/.exec(lastCaption(c))[1]);
    assert.ok(eroded <= 2, `Study III gen=5 should erode rare slots (got ${eroded}/5)`);
    r.setParams({ gen: 5, anchor: 0.85 });
    const rescued = Number(/(\d+)\/5 rare crisp/.exec(lastCaption(c))[1]);
    assert.ok(rescued > eroded, `Study III anchor=0.85 should rescue rare slots (${eroded} -> ${rescued})`);
    r.destroy();
  }

  // Study IV: Never Forget (gate 1 -> 3 admits more tokens into upper sky)
  {
    const s = QS.STUDIES[3];
    const c = createMockCanvas(680);
    const r = s.createRenderer(c, { gate: 1, decay: 0.15, speed: 1.5 });
    const etched1 = Number(/(\d+) etched/.exec(lastCaption(c))[1]);
    r.setParams({ gate: 3 });
    const etched3 = Number(/(\d+) etched/.exec(lastCaption(c))[1]);
    assert.ok(etched3 > etched1, `Study IV gate=3 should admit more memories (${etched1} -> ${etched3})`);
    r.destroy();
  }

  // Study V: Ouroboros Workspace (floor 0.00 looping -> floor 0.18 lucid)
  {
    const s = QS.STUDIES[4];
    const c = createMockCanvas(680);
    const r = s.createRenderer(c, s.defaultParams);
    assert.match(lastCaption(c), /looping$/);
    r.setParams({ floor: 0.18 });
    assert.match(lastCaption(c), /lucid$/);
    r.destroy();
  }

  // Exact determinism across repeated runs for all 5 studies
  for (const study of QS.STUDIES) {
    const cA = createMockCanvas(680);
    const cB = createMockCanvas(680);
    const rA = study.createRenderer(cA, study.defaultParams);
    const rB = study.createRenderer(cB, study.defaultParams);
    rA.step();
    rB.step();
    assert.deepEqual(cA._texts, cB._texts, `${study.id} renderer must be deterministic`);
    rA.destroy();
    rB.destroy();
  }
});

test("7. Browser UMD global mounting (window.QuietStudies) works without CommonJS module/exports", () => {
  const src = fs.readFileSync(path.join(__dirname, "quiet-studies.js"), "utf8");
  const sandbox = { window: {}, globalThis: null };
  sandbox.globalThis = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);

  assert.ok(sandbox.window.QuietStudies, "window.QuietStudies must mount in browser UMD mode");
  assert.equal(sandbox.window.QuietStudies.STUDIES.length, 5);
  assert.equal(sandbox.window.QuietStudies.PALETTE.dark.bg, "#0e0f12");
  assert.equal(sandbox.window.QuietStudies.PALETTE.light.bg, "#f6f2e8");
});

test("8. Visual polish invariants: <= 64-char p5.js lines and zero 2D text overlaps at 680px & 326px", () => {
  for (const study of QS.STUDIES) {
    const lines = study.buildP5Code(study.defaultParams).split("\n");
    for (let i = 0; i < lines.length; i++) {
      assert.ok(
        lines[i].length <= 64,
        `${study.id} p5.js L${i + 1} exceeds 64 chars (${lines[i].length}c): ${lines[i]}`
      );
    }
  }

  for (const study of QS.STUDIES) {
    if (study.id === "ouroboros-workspace") continue; // letter-by-letter drift draws per-character glyphs
    for (const cssW of [680, 326]) {
      const canvas = createMockCanvas(cssW);
      const r = study.createRenderer(canvas, study.defaultParams);
      r.destroy();

      const boxes = canvas._texts.map((t) => {
        const w = t.txt.length * t.px * 0.56;
        let left = t.x;
        if (t.align === "center") left = t.x - w / 2;
        else if (t.align === "right") left = t.x - w;
        let top = t.y - t.px;
        if (t.baseline === "top") top = t.y;
        else if (t.baseline === "middle") top = t.y - t.px / 2;
        else if (t.baseline === "bottom") top = t.y - t.px;
        return { txt: t.txt, left, right: left + w, top, bottom: top + t.px };
      });

      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          assert.ok(
            !(ox > 0 && oy > 0),
            `${study.id}@${cssW} text overlap: "${a.txt}" vs "${b.txt}" (${Math.round(ox)}x${Math.round(oy)}px)`
          );
        }
      }
    }
  }
});

