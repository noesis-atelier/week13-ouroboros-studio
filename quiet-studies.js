/*
 * quiet-studies.js — Five ~34-Line Poetic Studies of 2026 Frontier AI
 * NYU ITP ICM Week 13 Final — Quiet Machines Topic Manifest
 *
 * UMD module exporting `window.QuietStudies` in browsers and `module.exports` in Node.
 * Zero external dependencies, deterministic Mulberry32 PRNG, zero dynamic code execution.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.QuietStudies = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof window !== "undefined" ? window : this), function () {
  "use strict";

  // =========================================================================
  // 1. CANONICAL DUAL PALETTE (Obsidian Darkroom & Warm Paper)
  // =========================================================================
  const PALETTE = Object.freeze({
    dark: Object.freeze({
      bg: "#0e0f12",
      ink: "#eae6df",
      gold: "#d8a35a",
      teal: "#5fb8a6",
      ember: "#d96b57",
      muted: "#888a90",
      rule: "rgba(234,230,223,0.14)"
    }),
    light: Object.freeze({
      bg: "#f6f2e8",
      ink: "#1c1a17",
      gold: "#9c5c12",
      teal: "#1f6e5f",
      ember: "#b53c28",
      muted: "#5c5850",
      rule: "rgba(28,26,23,0.14)"
    })
  });

  // =========================================================================
  // 2. DETERMINISTIC PRNG, COLOR & SAFE PARAMETER UTILITIES
  // =========================================================================
  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgb(hex) {
    const clean = String(hex).replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, alpha) {
    const rgb = hexToRgb(hex);
    return "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + clamp(alpha, 0, 1).toFixed(3) + ")";
  }

  function blendHex(hexA, hexB, t, alpha) {
    const u = clamp(t, 0, 1);
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const r = Math.round(lerp(a[0], b[0], u));
    const g = Math.round(lerp(a[1], b[1], u));
    const bl = Math.round(lerp(a[2], b[2], u));
    const al = alpha === undefined ? 1 : clamp(alpha, 0, 1);
    return "rgba(" + r + "," + g + "," + bl + "," + al.toFixed(3) + ")";
  }

  function sanitizeParams(schema, defaults, input) {
    const out = {};
    const src = input && typeof input === "object" ? input : {};
    const keys = Object.keys(schema);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const spec = schema[k];
      const hasVal = Object.prototype.hasOwnProperty.call(src, k);
      const raw = hasVal ? src[k] : defaults[k];
      if (spec.type === "enum") {
        out[k] = spec.values.indexOf(raw) !== -1 ? raw : defaults[k];
      } else {
        const num = typeof raw === "number" ? raw : Number(raw);
        if (Number.isFinite(num)) {
          const clamped = clamp(num, spec.min, spec.max);
          out[k] = spec.type === "int" ? Math.round(clamped) : clamped;
        } else {
          out[k] = defaults[k];
        }
      }
    }
    return out;
  }

  function makeParamParser(schema, defaults) {
    const lineRe = /^\s*(?:let|const|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*([^;\r\n]+?)\s*;?(?:\s*\/\/.*)?$/;
    const numRe = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
    const strRe = /^["']([a-zA-Z0-9_-]+)["']$/;

    return function parseParams(codeText, fallbackParams) {
      const base = sanitizeParams(schema, defaults, fallbackParams || defaults);
      const next = Object.assign({}, base);
      if (typeof codeText !== "string" || !codeText.trim()) {
        return { params: next, changedCount: 0, error: "Code is empty; keeping current parameters." };
      }

      const lines = codeText.split(/\r?\n/);
      let matchedAny = false;
      const errors = [];

      for (let i = 0; i < lines.length; i++) {
        const m = lineRe.exec(lines[i]);
        if (!m) continue;
        const key = m[1];
        const raw = m[2].trim();
        if (!Object.prototype.hasOwnProperty.call(schema, key)) continue;

        matchedAny = true;
        const spec = schema[key];
        if (spec.type === "enum") {
          const sm = strRe.exec(raw);
          if (!sm || spec.values.indexOf(sm[1]) === -1) {
            errors.push(key + " expects " + spec.values.map(function (v) { return '"' + v + '"'; }).join(" or "));
          } else {
            next[key] = sm[1];
          }
        } else {
          if (!numRe.test(raw)) {
            errors.push(key + " expects a plain number");
          } else {
            const val = Number(raw);
            if (!Number.isFinite(val)) {
              errors.push(key + " must be finite");
            } else {
              const clamped = clamp(val, spec.min, spec.max);
              next[key] = spec.type === "int" ? Math.round(clamped) : clamped;
            }
          }
        }
      }

      if (!matchedAny) {
        return { params: next, changedCount: 0, error: "No editable let parameters found." };
      }

      let changedCount = 0;
      const keys = Object.keys(schema);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const diff = typeof next[k] === "number"
          ? Math.abs(next[k] - base[k]) > 1e-9
          : next[k] !== base[k];
        if (diff) changedCount += 1;
      }

      return {
        params: next,
        changedCount: changedCount,
        error: errors.length ? errors[0] : null
      };
    };
  }

  // =========================================================================
  // 3. SHARED CANVAS LIFECYCLE SHELL (High-DPI, Responsive, Reduced Motion)
  // =========================================================================
  function createCanvasShell(canvas, schema, defaults, initialParams, implFactory) {
    const win = typeof window !== "undefined" ? window : null;
    const doc = typeof document !== "undefined" ? document : null;
    const ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;

    let params = sanitizeParams(schema, defaults, initialParams);
    let isLight = Boolean(doc && doc.documentElement && doc.documentElement.classList.contains("light"));
    let destroyed = false;
    let visible = true;
    let rafId = null;
    let lastTs = 0;
    let width = 680;
    let height = 360;
    let dpr = 1;
    let pointer = { x: 0.5, y: 0.5, active: false };

    function isReducedMotion() {
      return Boolean(win && win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }

    function palette() {
      return isLight ? PALETTE.light : PALETTE.dark;
    }

    function measureAndSize() {
      if (!canvas) return;
      let cssW = 680;
      if (typeof canvas.getBoundingClientRect === "function") {
        const rect = canvas.getBoundingClientRect();
        if (rect && rect.width > 40) cssW = rect.width;
      }
      if (cssW === 680 && canvas.clientWidth && canvas.clientWidth > 40) {
        cssW = canvas.clientWidth;
      }
      width = Math.max(240, Math.round(cssW));
      height = Math.max(150, Math.round(width * (360 / 680)));
      const rawDpr = win && win.devicePixelRatio ? win.devicePixelRatio : 1;
      dpr = clamp(rawDpr, 1, 2);

      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;
      if (ctx && typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    const impl = implFactory({
      getParams: function () { return params; },
      getPalette: palette,
      isLight: function () { return isLight; },
      getPointer: function () { return pointer; },
      getSize: function () { return { width: width, height: height }; },
      isReducedMotion: isReducedMotion
    });

    function drawCaption(text) {
      if (!ctx || !text) return;
      const pal = palette();
      const size = Math.max(12, Math.round(12 * clamp(width / 680, 1, 1.05)));
      ctx.save();
      ctx.font = size + 'px "Courier New", ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillStyle = rgba(pal.muted, isLight ? 0.88 : 0.78);
      ctx.fillText(text, width - 14, height - 10);
      ctx.restore();
    }

    function renderFrame(dt) {
      if (destroyed || !ctx) return;
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      const pal = palette();
      const caption = impl.draw(ctx, width, height, dt, pal);
      if (caption) drawCaption(caption);
    }

    function tick(ts) {
      if (destroyed) return;
      rafId = null;
      if (!visible) return;
      const dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
      lastTs = ts;
      renderFrame(isReducedMotion() ? 0 : dt);
      if (!isReducedMotion() && win && typeof win.requestAnimationFrame === "function") {
        rafId = win.requestAnimationFrame(tick);
      }
    }

    function ensureLoop() {
      if (destroyed) return;
      if (isReducedMotion()) {
        renderFrame(0);
        return;
      }
      if (visible && rafId === null && win && typeof win.requestAnimationFrame === "function") {
        lastTs = 0;
        rafId = win.requestAnimationFrame(tick);
      }
    }

    function cancelLoop() {
      if (rafId !== null && win && typeof win.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function handlePointerMove(ev) {
      if (destroyed || !canvas || typeof canvas.getBoundingClientRect !== "function") return;
      const rect = canvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      pointer.y = clamp((ev.clientY - rect.top) / rect.height, 0, 1);
      pointer.active = true;
      if (typeof impl.onPointer === "function") impl.onPointer(pointer);
      if (isReducedMotion()) renderFrame(0);
    }

    function handleClick(ev) {
      if (destroyed || !canvas) return;
      let nx = pointer.x;
      let ny = pointer.y;
      if (typeof canvas.getBoundingClientRect === "function") {
        const rect = canvas.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0 && typeof ev.clientX === "number") {
          nx = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
          ny = clamp((ev.clientY - rect.top) / rect.height, 0, 1);
        }
      }
      if (typeof impl.onClick === "function") impl.onClick(nx, ny);
      renderFrame(0);
    }

    function handleResize() {
      if (destroyed) return;
      measureAndSize();
      renderFrame(0);
    }

    let resizeObs = null;
    let intersectObs = null;

    if (canvas && typeof canvas.addEventListener === "function") {
      canvas.addEventListener("pointermove", handlePointerMove);
      canvas.addEventListener("click", handleClick);
    }
    if (typeof ResizeObserver === "function" && canvas) {
      resizeObs = new ResizeObserver(handleResize);
      resizeObs.observe(canvas);
    } else if (win && typeof win.addEventListener === "function") {
      win.addEventListener("resize", handleResize);
    }
    if (typeof IntersectionObserver === "function" && canvas) {
      intersectObs = new IntersectionObserver(function (entries) {
        if (!entries || !entries.length) return;
        visible = Boolean(entries[0].isIntersecting);
        if (visible) {
          ensureLoop();
        } else {
          cancelLoop();
        }
      }, { threshold: 0.02 });
      intersectObs.observe(canvas);
    }

    measureAndSize();
    impl.reset();
    renderFrame(0);
    ensureLoop();

    return {
      setParams: function (nextParams) {
        if (destroyed) return;
        params = sanitizeParams(schema, defaults, Object.assign({}, params, nextParams || {}));
        pointer.active = false;
        if (typeof impl.onParams === "function") impl.onParams(params);
        renderFrame(0);
        ensureLoop();
      },
      setTheme: function (nextLight) {
        if (destroyed) return;
        isLight = Boolean(nextLight);
        if (typeof impl.onTheme === "function") impl.onTheme(isLight);
        renderFrame(0);
      },
      reset: function () {
        if (destroyed) return;
        pointer.active = false;
        impl.reset();
        renderFrame(0);
        ensureLoop();
      },
      step: function () {
        if (destroyed) return;
        impl.step();
        renderFrame(0);
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        cancelLoop();
        if (canvas && typeof canvas.removeEventListener === "function") {
          canvas.removeEventListener("pointermove", handlePointerMove);
          canvas.removeEventListener("click", handleClick);
        }
        if (resizeObs) resizeObs.disconnect();
        else if (win && typeof win.removeEventListener === "function") {
          win.removeEventListener("resize", handleResize);
        }
        if (intersectObs) intersectObs.disconnect();
      }
    };
  }

  // =========================================================================
  // 4. STUDY I — ECHO & ASH (Model Collapse · Autophagy)
  // =========================================================================
  const ECHO_SEEDS = Object.freeze({
    basho: "ancient pond silent water frog leaps into silent water crimson leaf stone path cicada shell moss stone crescent moon lantern",
    betty: "betty botter bought butter but butter is bitter in my batter a bit of better butter makes bitter batter better"
  });

  const ECHO_SCHEMA = Object.freeze({
    corpus: { type: "enum", values: ["basho", "betty"] },
    mix: { type: "number", min: 0, max: 0.5 },
    floor: { type: "number", min: 0, max: 0.3 }
  });

  const ECHO_DEFAULTS = Object.freeze({
    corpus: "basho",
    mix: 0.0,
    floor: 0.0
  });

  function stepMarkovWords(baseWords, curWords, mix, floor, rng) {
    const freq = {};
    for (let i = 0; i < curWords.length; i++) {
      freq[curWords[i]] = (freq[curWords[i]] || 0) + 1;
    }
    // Start from the current generation's empirical distribution (mode-biased when mix=0)
    const startPool = [];
    for (let i = 0; i < curWords.length; i++) {
      const w = curWords[i];
      const reps = Math.min(5, 1 + Math.floor((freq[w] || 1) * 1.2));
      for (let r = 0; r < reps; r++) startPool.push(w);
    }
    const first = rng() < mix ? baseWords[0] : startPool[Math.floor(rng() * startPool.length)];
    const out = [first || baseWords[0]];
    const seenOut = {};
    seenOut[out[0]] = 1;

    for (let i = 1; i < baseWords.length; i++) {
      const prev = out[i - 1];
      const pool = [];
      for (let j = 0; j < curWords.length - 1; j++) {
        if (curWords[j] === prev) pool.push(curWords[j + 1]);
      }
      let pick;
      if (rng() < mix) {
        // Pour fresh human provenance directly at this position (Gerstgrasser data accumulation)
        pick = baseWords[i];
      } else if (rng() < floor) {
        // Interpretability tail rescue: lift underrepresented human words
        const rarePool = [];
        for (let r = 0; r < baseWords.length; r++) {
          if (!seenOut[baseWords[r]]) rarePool.push(baseWords[r]);
        }
        const src = rarePool.length ? rarePool : baseWords;
        pick = src[Math.floor(rng() * src.length)];
      } else if (pool.length) {
        // Sharpened autoregressive sampling (models low-temperature mode collapse)
        const weighted = [];
        for (let p = 0; p < pool.length; p++) {
          const w = pool[p];
          const copies = Math.min(6, 1 + Math.floor((freq[w] || 1) * 1.4));
          for (let c = 0; c < copies; c++) weighted.push(w);
        }
        pick = weighted[Math.floor(rng() * weighted.length)];
      } else {
        pick = startPool[Math.floor(rng() * startPool.length)];
      }
      out.push(pick);
      seenOut[pick] = (seenOut[pick] || 0) + 1;
    }
    return out;
  }

  function buildEchoAshP5(inputParams) {
    const p = sanitizeParams(ECHO_SCHEMA, ECHO_DEFAULTS, inputParams);
    return [
      'let corpus = "' + p.corpus + '";',
      "let mix = " + p.mix.toFixed(2) + ";",
      "let floor = " + p.floor.toFixed(2) + ";",
      "const SEEDS = {",
      '  basho: "ancient pond silent water frog leaps into " +',
      '    "silent water crimson leaf stone path cicada moss moon",',
      '  betty: "betty botter bought butter but butter is bitter" +',
      '    " in my batter a bit of better butter makes it better"',
      "};",
      "let src, cur, g = 0, scroll = 0;",
      "function nextGen(m) {",
      "  let out = [cur[0]];",
      "  for (let i = 1; i < src.length; i++) {",
      "    let pool = cur.filter((_, j) => j && cur[j-1] === out[i-1]);",
      "    let save = random() < m || random() < floor;",
      "    let alt = pool.length ? pool : cur;",
      "    out.push(random(save ? src : alt));",
      "  }",
      "  return out;",
      "}",
      "function setup() {",
      '  createCanvas(680, 360); textFont("Courier New");',
      '  randomSeed(2026); src = SEEDS[corpus].split(" ");',
      "  cur = src.slice();",
      "}",
      "function mousePressed() { cur = nextGen(mix); g = (g+1)%9; }",
      "function draw() {",
      "  background(14, 15, 18);",
      "  let m = mouseX > 0 ? map(mouseX, 0, width, 0, 0.5) : mix;",
      "  scroll = (scroll + 1.1) % (width + 220);",
      "  if (frameCount % 160 === 0) { cur = nextGen(m); g = (g+1)%9; }",
      "  for (let i = 0; i < 7; i++) {",
      "    let a = src[i % src.length], b = cur[i % cur.length];",
      "    let x = (i*116 - scroll + width*2) % (width+160) - 60;",
      "    let hit = a === b || b === cur[(i + 6) % cur.length];",
      "    textSize(hit ? 22 : 16);",
      '    fill(hit ? "#d8a35a" : "#eae6df"); text(a, x, 138);',
      '    fill(hit ? "#d96b57" : "#5fb8a6"); text(b, x, 220);',
      "  }",
      "}"
    ].join("\n");
  }

  function createEchoAshRenderer(canvas, initialParams) {
    return createCanvasShell(canvas, ECHO_SCHEMA, ECHO_DEFAULTS, initialParams, function (api) {
      let rng = mulberry32(202601);
      let baseWords = [];
      let uniqueBase = [];
      let streamWords = [];
      let ash = [];
      let gen = 0;
      let scroll = 0;
      let timer = 0;
      let rescueTick = 0;
      let laneCursor = 0;

      function effectiveMix() {
        const ptr = api.getPointer();
        const p = api.getParams();
        return ptr.active ? clamp(ptr.x * 0.5, 0, 0.5) : p.mix;
      }

      function computeAliveRatio() {
        const present = {};
        for (let i = 0; i < streamWords.length; i++) present[streamWords[i]] = true;
        let alive = 0;
        for (let i = 0; i < uniqueBase.length; i++) {
          if (present[uniqueBase[i]]) alive += 1;
        }
        return uniqueBase.length ? alive / uniqueBase.length : 1;
      }

      function spawnExtinctAsh(prevWords, nextWords) {
        const nextSet = {};
        for (let i = 0; i < nextWords.length; i++) nextSet[nextWords[i]] = true;
        const prevSet = {};
        for (let i = 0; i < prevWords.length; i++) prevSet[prevWords[i]] = true;
        const activeWords = {};
        for (let i = 0; i < ash.length; i++) activeWords[ash[i].word] = true;

        // 4 non-overlapping horizontal lanes strictly below botY and above bottom caption
        const lanes = [0.16, 0.39, 0.62, 0.84];
        const keys = Object.keys(prevSet);
        for (let i = 0; i < keys.length; i++) {
          const w = keys[i];
          if (!nextSet[w] && !activeWords[w]) {
            const lane = laneCursor % lanes.length;
            laneCursor += 1;
            const entry = {
              word: w,
              lane: lane,
              nx: lanes[lane],
              ny: 0.74 + (lane % 2) * 0.035,
              vy: 0.016 + rng() * 0.01,
              alpha: 0.78
            };
            // Replace any existing ash in the same lane so two ash words never overlap
            let replaced = false;
            for (let k = 0; k < ash.length; k++) {
              if (ash[k].lane === lane) {
                ash[k] = entry;
                replaced = true;
                break;
              }
            }
            if (!replaced) ash.push(entry);
            activeWords[w] = true;
          }
        }
      }

      function advanceGen() {
        const p = api.getParams();
        const m = effectiveMix();
        if (gen >= 8) {
          gen = 0;
          streamWords = baseWords.slice();
          ash = [];
          return;
        }
        const prev = streamWords.slice();
        streamWords = stepMarkovWords(baseWords, streamWords, m, p.floor, rng);
        gen += 1;
        spawnExtinctAsh(prev, streamWords);
      }

      function rebuildFromSeed() {
        const p = api.getParams();
        rng = mulberry32(p.corpus === "betty" ? 202611 : 202601);
        baseWords = ECHO_SEEDS[p.corpus].split(" ");
        const seen = {};
        uniqueBase = [];
        for (let i = 0; i < baseWords.length; i++) {
          if (!seen[baseWords[i]]) {
            seen[baseWords[i]] = true;
            uniqueBase.push(baseWords[i]);
          }
        }
        streamWords = baseWords.slice();
        ash = [];
        gen = 0;
        timer = 0;
        rescueTick = 0;
        laneCursor = 0;
        // Start at Gen 3 so collapse vs provenance rescue is immediately legible
        for (let k = 0; k < 3; k++) advanceGen();
      }

      return {
        reset: function () {
          scroll = 0;
          rebuildFromSeed();
        },
        onParams: function () {
          rebuildFromSeed();
        },
        step: function () {
          advanceGen();
          timer = 0;
        },
        onClick: function () {
          advanceGen();
          timer = 0;
        },
        draw: function (ctx, w, h, dt, pal) {
          const scale = w / 680;
          const m = effectiveMix();
          const p = api.getParams();
          const ptr = api.getPointer();

          if (dt > 0) {
            scroll = (scroll + dt * 52 * Math.max(0.75, scale)) % (w + 260);
            timer += dt;
            if (timer >= 2.8) {
              timer = 0;
              advanceGen();
            }
            // Live provenance pour when sweeping pointer X rightward
            if (ptr.active && m > 0.14) {
              rescueTick += dt;
              if (rescueTick >= 0.35 && computeAliveRatio() < 0.85) {
                rescueTick = 0;
                const slot = Math.floor(rng() * streamWords.length);
                streamWords[slot] = baseWords[Math.floor(rng() * baseWords.length)];
              }
            }
            for (let i = ash.length - 1; i >= 0; i--) {
              ash[i].ny += ash[i].vy * dt;
              ash[i].alpha -= dt * 0.11;
              if (ash[i].alpha <= 0.04 || ash[i].ny > 0.83) ash.splice(i, 1);
            }
          }

          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, w, h);

          // Quiet horizon hairline cleanly separating human (0.30h) and Markov (0.58h)
          const topY = Math.round(h * 0.30);
          const midY = Math.round(h * 0.44);
          const botY = Math.round(h * 0.58);

          ctx.strokeStyle = pal.rule;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(20, midY);
          ctx.lineTo(w - 20, midY);
          ctx.stroke();

          // Subtle golden provenance bar along horizon when mix or floor > 0
          const rescueStrength = clamp(m * 1.4 + p.floor * 1.8, 0, 1);
          if (rescueStrength > 0.02) {
            ctx.strokeStyle = rgba(pal.gold, 0.25 + rescueStrength * 0.55);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(20, midY);
            ctx.lineTo(20 + (w - 40) * rescueStrength, midY);
            ctx.stroke();
          }

          // Sparse, lane-separated falling ash strictly below botY and clear of bottom caption
          const ashFont = Math.max(12, Math.round(13 * Math.max(scale, 0.85)));
          const maxLanes = w < 460 ? 3 : 4;
          const narrowLanes = [0.20, 0.50, 0.80];
          ctx.font = ashFont + 'px "Courier New", ui-monospace, monospace';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          for (let i = 0; i < ash.length && i < maxLanes; i++) {
            const a = ash[i];
            const ax = w < 460 ? narrowLanes[i] * w : a.nx * w;
            const ay = w < 460 ? Math.round(h * 0.77) : Math.round(clamp(a.ny, 0.74, 0.83) * h);
            ctx.fillStyle = rgba(pal.muted, a.alpha * 0.68);
            ctx.fillText(a.word, ax, ay);
          }

          // Two parallel drifting Courier New streams (Sketch A idiom)
          const baseSize = Math.max(13, Math.round(16 * Math.max(scale, 0.78)));
          const hitSize = Math.max(15, Math.round(22 * Math.max(scale, 0.72)));
          const slots = w < 460 ? 5 : 7;
          const stride = (w + 180) / slots;

          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          for (let i = 0; i < slots; i++) {
            const aWord = baseWords[i % baseWords.length];
            const bWord = streamWords[i % streamWords.length];
            const prevB = streamWords[(i - 1 + streamWords.length) % streamWords.length];
            const px = ((i * stride - scroll) % (w + 180) + (w + 180)) % (w + 180) - 90;
            const collide = aWord === bWord;
            const cliche = bWord === prevB;

            if (collide) {
              ctx.strokeStyle = rgba(pal.gold, 0.42);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(px, topY + 12);
              ctx.lineTo(px, botY - 12);
              ctx.stroke();
            }

            ctx.font = (collide ? hitSize : baseSize) + 'px "Courier New", ui-monospace, monospace';
            ctx.fillStyle = collide ? pal.gold : pal.ink;
            ctx.fillText(aWord, px, topY);

            ctx.font = (collide || cliche ? hitSize : baseSize) + 'px "Courier New", ui-monospace, monospace';
            ctx.fillStyle = collide ? pal.gold : (cliche ? pal.ember : pal.teal);
            ctx.fillText(bWord, px, botY);
          }

          // Quiet margin labels strictly outside the river and ash bands (>=12px)
          const lblSize = Math.max(12, Math.round(12 * clamp(scale, 1, 1.05)));
          ctx.font = lblSize + 'px "Courier New", ui-monospace, monospace';
          ctx.textAlign = "left";
          ctx.fillStyle = rgba(pal.muted, 0.78);
          ctx.textBaseline = "top";
          ctx.fillText("human", 14, 10);
          ctx.textBaseline = "bottom";
          ctx.fillText("markov", 14, h - 10);

          const pct = Math.round(computeAliveRatio() * 100);
          return "gen " + gen + " · " + pct + "% alive · mix " + m.toFixed(2);
        }
      };
    });
  }

  // =========================================================================
  // 5. STUDY II — GRAVITY OF WORD ZERO (Attention Sinks & MechInterp)
  // =========================================================================
  const SINK_WORDS = Object.freeze([
    "First", "words", "anchor", "every", "thought", "that", "follows", "after."
  ]);

  const SINK_Q = Object.freeze([
    [0.7, 0.5, 0.2, 0.1],
    [0.2, 0.9, 0.4, 0.1],
    [0.8, 0.3, 0.6, 0.2],
    [0.3, 0.6, 0.7, 0.4],
    [0.2, 0.95, 0.5, 0.2],
    [0.4, 0.4, 0.85, 0.5],
    [0.3, 0.5, 0.7, 0.9],
    [0.4, 0.6, 0.6, 0.92]
  ]);

  const SINK_K = Object.freeze([
    [0.75, 0.4, 0.3, 0.2],
    [0.25, 0.92, 0.45, 0.15],
    [0.78, 0.35, 0.62, 0.2],
    [0.3, 0.55, 0.75, 0.35],
    [0.22, 0.9, 0.5, 0.25],
    [0.35, 0.45, 0.8, 0.5],
    [0.3, 0.52, 0.68, 0.88],
    [0.35, 0.58, 0.6, 0.9]
  ]);

  const SINK_SCHEMA = Object.freeze({
    temp: { type: "number", min: 0.15, max: 2.5 },
    sink: { type: "number", min: 0.0, max: 4.0 },
    ablate: { type: "int", min: 0, max: 1 }
  });

  const SINK_DEFAULTS = Object.freeze({
    temp: 0.70,
    sink: 1.40,
    ablate: 0
  });

  function computeAttentionRow(i, temp, sinkBias, ablate) {
    const scores = [];
    let maxScore = -1e9;
    const t = Math.max(0.1, temp);
    for (let j = 0; j <= i; j++) {
      if (ablate && j === 0) {
        scores.push(-1e9);
        continue;
      }
      let dot = 0;
      for (let d = 0; d < 4; d++) dot += SINK_Q[i][d] * SINK_K[j][d];
      const logit = (dot + (j === 0 ? sinkBias : 0)) / t;
      scores.push(logit);
      if (logit > maxScore) maxScore = logit;
    }
    const exps = [];
    let sum = 0;
    for (let j = 0; j <= i; j++) {
      const e = scores[j] < -1e6 ? 0 : Math.exp(scores[j] - maxScore);
      exps.push(e);
      sum += e;
    }
    const weights = [];
    for (let j = 0; j <= i; j++) {
      weights.push(sum > 0 ? exps[j] / sum : 0);
    }
    return weights;
  }

  function buildAttentionSinkP5(inputParams) {
    const p = sanitizeParams(SINK_SCHEMA, SINK_DEFAULTS, inputParams);
    return [
      "let temp = " + p.temp.toFixed(2) + ";",
      "let sink = " + p.sink.toFixed(2) + ";",
      "let ablate = " + p.ablate + ";",
      'const W = ("First words anchor every " +',
      '  "thought that follows after.").split(" ");',
      "const K = [0.4, 0.9, 0.6, 0.35, 0.95, 0.4, 0.85, 0.8];",
      "function attn(i, s) {",
      "  let r = [], hi = -99;",
      "  for (let j = 0; j <= i; j++) {",
      "    let v = ablate && !j ? -99 : (K[i]*K[j]+(j?0:s))/temp;",
      "    r.push(v); hi = max(hi, v);",
      "  }",
      "  r = r.map(v => v < -50 ? 0 : exp(v - hi));",
      "  let sum = r.reduce((a, b) => a + b, 0);",
      "  return r.map(e => sum > 0 ? e / sum : 0);",
      "}",
      'function setup() { createCanvas(680, 360);',
      '  textFont("Baskerville"); }',
      "function mousePressed() { ablate = ablate ? 0 : 1; }",
      "function draw() {",
      "  background(14, 15, 18, 64); textAlign(CENTER, CENTER);",
      "  let s = mouseX > 0 ? map(mouseX, 0, width, 0, 3.6) : sink;",
      "  let xs = W.map((_, i) => map(i, 0, W.length-1, 68, width-68));",
      "  for (let i = 1; i < W.length; i++) {",
      "    let row = attn(i, s);",
      "    for (let j = 0; j < i; j++) {",
      "      let w = row[j], a = 34 + (i - j) * 20;",
      "      if (w < 0.06) continue; noFill(); strokeWeight(0.6+w*2);",
      "      stroke(j ? 95 : 216, j ? 184 : 163, j ? 166 : 90, w*210);",
      "      bezier(xs[i],202, xs[i],202-a, xs[j],202-a, xs[j],202);",
      "    }",
      "  }",
      "  W.forEach((w, i) => {",
      "    let pull = !i || ablate ? 0 : attn(i, s)[0];",
      "    noStroke(); textSize(!i && !ablate ? 28 : 22);",
      "    if (!i) fill(ablate ? 115 : color(216, 163, 90));",
      "    else fill(234, 230, 223, 255 - pull * 130);",
      "    text(w, lerp(xs[i], xs[0] + 46, pull * 0.22), 218);",
      "  });",
      "}"
    ].join("\n");
  }

  function createAttentionSinkRenderer(canvas, initialParams) {
    return createCanvasShell(canvas, SINK_SCHEMA, SINK_DEFAULTS, initialParams, function (api) {
      let ablated = Boolean(api.getParams().ablate);
      let time = 0;
      let smoothSink = api.getParams().sink;

      function targetSink() {
        const ptr = api.getPointer();
        return ptr.active ? clamp(ptr.x * 3.8, 0, 3.8) : api.getParams().sink;
      }

      return {
        reset: function () {
          ablated = Boolean(api.getParams().ablate);
          smoothSink = api.getParams().sink;
          time = 0;
        },
        onParams: function (p) {
          ablated = Boolean(p.ablate);
          smoothSink = p.sink;
        },
        step: function () {
          ablated = !ablated;
        },
        onClick: function () {
          ablated = !ablated;
        },
        draw: function (ctx, w, h, dt, pal) {
          const p = api.getParams();
          const scale = w / 680;
          if (dt > 0) {
            time += dt;
            smoothSink = lerp(smoothSink, targetSink(), Math.min(1, dt * 8));
          } else {
            smoothSink = targetSink();
          }

          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, w, h);

          // Fit all 8 Baskerville words comfortably inside [pad, w - pad]
          const pad = w < 440 ? 10 : Math.max(18, Math.round(w * 0.055));
          let fontSize = Math.max(12, Math.round(23 * Math.max(scale, 0.56)));
          ctx.font = fontSize + 'px Baskerville, "Libre Baskerville", Georgia, serif';
          let totalW = 0;
          const widths = [];
          for (let i = 0; i < SINK_WORDS.length; i++) {
            const mw = ctx.measureText(SINK_WORDS[i]).width;
            widths.push(mw);
            totalW += mw;
          }
          const minGap = w < 440 ? 4 : Math.max(8, Math.round(12 * scale));
          const avail = w - pad * 2;
          if (totalW + minGap * (SINK_WORDS.length - 1) > avail && fontSize > 12) {
            const shrink = avail / (totalW + minGap * (SINK_WORDS.length - 1));
            fontSize = Math.max(12, Math.floor(fontSize * shrink));
            ctx.font = fontSize + 'px Baskerville, "Libre Baskerville", Georgia, serif';
            totalW = 0;
            for (let i = 0; i < SINK_WORDS.length; i++) {
              widths[i] = ctx.measureText(SINK_WORDS[i]).width;
              totalW += widths[i];
            }
          }

          const gap = Math.max(3, (avail - totalW) / (SINK_WORDS.length - 1));
          const baseX = [];
          let cursor = pad;
          for (let i = 0; i < SINK_WORDS.length; i++) {
            baseX.push(cursor + widths[i] * 0.5);
            cursor += widths[i] + gap;
          }

          const baseY = Math.round(h * 0.64);
          const rows = [];
          let avgSinkMass = 0;
          const drawX = [];
          const pullScale = w < 440 ? 0.08 : 0.16;
          for (let i = 0; i < SINK_WORDS.length; i++) {
            const row = computeAttentionRow(i, p.temp, smoothSink, ablated ? 1 : 0);
            rows.push(row);
            const sinkPull = i === 0 ? 0 : row[0];
            if (i > 0) avgSinkMass += sinkPull;
            const driftX = Math.sin(time * 0.7 + i * 0.8) * (1.2 * scale);
            const pulledX = i === 0
              ? baseX[0]
              : lerp(baseX[i], baseX[0] + Math.max(26, widths[0] * 0.9), sinkPull * pullScale);
            const loX = i === 0
              ? pad + widths[0] * 0.5
              : drawX[i - 1] + (widths[i - 1] + widths[i]) * 0.5 + 2.5;
            const hiX = Math.max(loX, w - pad - widths[i] * 0.5);
            drawX.push(clamp(pulledX + driftX, loX, hiX));
          }
          avgSinkMass /= (SINK_WORDS.length - 1);

          // Draw curved attention hairlines above the sentence
          const maxArc = Math.max(48, h * 0.44);
          ctx.lineCap = "round";
          for (let i = 1; i < SINK_WORDS.length; i++) {
            const row = rows[i];
            for (let j = 0; j < i; j++) {
              const weight = row[j];
              if (weight < 0.045) continue;
              const isSinkArc = j === 0;
              const span = (i - j) / (SINK_WORDS.length - 1);
              const arcH = Math.min(maxArc, (26 + span * maxArc * 0.88));
              const x1 = drawX[i];
              const x2 = drawX[j];
              const y0 = baseY - fontSize * 0.72;
              ctx.strokeStyle = isSinkArc
                ? rgba(pal.gold, 0.16 + weight * 0.80)
                : rgba(pal.teal, 0.14 + weight * 0.78);
              ctx.lineWidth = 0.65 + weight * 2.1;
              ctx.beginPath();
              ctx.moveTo(x1, y0);
              ctx.bezierCurveTo(x1, y0 - arcH, x2, y0 - arcH, x2, y0);
              ctx.stroke();
            }
          }

          // Subtle halo around word zero when active
          if (!ablated && avgSinkMass > 0.12) {
            ctx.strokeStyle = rgba(pal.gold, 0.15 + avgSinkMass * 0.45);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(drawX[0], baseY, fontSize * (0.9 + avgSinkMass * 0.35), 0, Math.PI * 2);
            ctx.stroke();
          }

          // Draw words in crisp Baskerville
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          for (let i = 0; i < SINK_WORDS.length; i++) {
            const isZero = i === 0;
            const pull = isZero ? 0 : rows[i][0];
            const sz = isZero && !ablated ? Math.round(fontSize * (1.06 + avgSinkMass * 0.16)) : fontSize;
            ctx.font = sz + 'px Baskerville, "Libre Baskerville", Georgia, serif';
            if (isZero) {
              ctx.fillStyle = ablated ? rgba(pal.muted, 0.55) : pal.gold;
            } else {
              ctx.fillStyle = rgba(pal.ink, 1 - pull * 0.52);
            }
            const wy = baseY + Math.sin(time * 0.9 + i * 0.7) * 1.6;
            ctx.fillText(SINK_WORDS[i], drawX[i], wy);

            if (isZero && !ablated) {
              ctx.strokeStyle = rgba(pal.gold, 0.55);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(drawX[0] - widths[0] * 0.45, wy + sz * 0.58);
              ctx.lineTo(drawX[0] + widths[0] * 0.45, wy + sz * 0.58);
              ctx.stroke();
            } else if (isZero && ablated) {
              ctx.strokeStyle = rgba(pal.ember, 0.78);
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(drawX[0] - widths[0] * 0.55, wy);
              ctx.lineTo(drawX[0] + widths[0] * 0.55, wy);
              ctx.stroke();
            }
          }

          const sinkPct = Math.round(avgSinkMass * 100);
          return ablated
            ? "word 0 ablated · semantic 100% · temp " + p.temp.toFixed(2)
            : "sink " + sinkPct + "% · temp " + p.temp.toFixed(2);
        }
      };
    });
  }

  // =========================================================================
  // 6. STUDY III — CRYSTALLIZE / GREY BLUR (Discrete Text Diffusion)
  // =========================================================================
  const DIFFUSION_SLOTS = Object.freeze([
    { orig: "Under",    safe: "In",     conf: 0.14, rare: false },
    { orig: "the",      safe: "the",    conf: 0.08, rare: false },
    { orig: "crescent", safe: "night",  conf: 0.74, rare: true  },
    { orig: "moon,",    safe: "sky,",   conf: 0.34, rare: false },
    { orig: "a",        safe: "a",      conf: 0.10, rare: false },
    { orig: "cicada",   safe: "sound",  conf: 0.88, rare: true  },
    { orig: "waits",    safe: "stays",  conf: 0.38, rare: false },
    { orig: "beside",   safe: "near",   conf: 0.24, rare: false },
    { orig: "the",      safe: "the",    conf: 0.11, rare: false },
    { orig: "cedar",    safe: "wooden", conf: 0.70, rare: true  },
    { orig: "lantern",  safe: "light",  conf: 0.92, rare: true  },
    { orig: "flame.",   safe: "glow.",  conf: 0.58, rare: true  }
  ]);

  const BLUR_SCHEMA = Object.freeze({
    gen: { type: "int", min: 0, max: 8 },
    anchor: { type: "number", min: 0.0, max: 1.0 },
    blur: { type: "number", min: 0.0, max: 1.0 }
  });

  const BLUR_DEFAULTS = Object.freeze({
    gen: 0,
    anchor: 0.0,
    blur: 0.65
  });

  function buildGreyBlurP5(inputParams) {
    const p = sanitizeParams(BLUR_SCHEMA, BLUR_DEFAULTS, inputParams);
    return [
      "let gen = " + p.gen + ";",
      "let anchor = " + p.anchor.toFixed(2) + ";",
      "let blur = " + p.blur.toFixed(2) + ";",
      "const SLOTS = [",
      '  ["Under","In",0.14,0], ["the","the",0.08,0],',
      '  ["crescent","night",0.74,1], ["moon,","sky,",0.34,0],',
      '  ["a","a",0.10,0], ["cicada","sound",0.88,1],',
      '  ["waits","stays",0.38,0], ["beside","near",0.24,0],',
      '  ["the","the",0.11,0], ["cedar","wooden",0.70,1],',
      '  ["lantern","light",0.92,1], ["flame.","glow.",0.58,1]',
      "];",
      "function setup() {",
      '  createCanvas(680, 360); textFont("Baskerville");',
      "}",
      "function mousePressed() { gen = (gen + 1) % 9; }",
      "function draw() {",
      "  background(14, 15, 18, 52); textAlign(CENTER, CENTER);",
      "  let t = mouseX > 0 ? constrain(mouseX / width, 0, 1)",
      "    : constrain(0.58 + 0.52*sin(frameCount*0.015 - 0.8),0,1);",
      "  let erode = (gen / 8) * blur * (1 - anchor * 0.85);",
      "  SLOTS.forEach((s, i) => {",
      "    let x = map(i % 6, 0, 5, 86, width - 86);",
      "    let y = i < 6 ? 146 : 216;",
      "    let open = t >= s[2];",
      "    let faded = s[3] && erode > (1.02 - s[2]);",
      '    let word = !open ? "[·]" : (faded ? s[1] : s[0]);',
      "    let dy = open ? 0 : sin(frameCount * 0.04 + i) * 5;",
      "    textSize(open ? 24 : 18);",
      "    if (!open) fill(136, 138, 144, 145);",
      "    else if (faded) fill(136, 138, 144, 215);",
      "    else fill(s[3] ? color(216,163,90) : color(234,230,223));",
      "    text(word, x, y + dy);",
      "  });",
      "}"
    ].join("\n");
  }

  function createGreyBlurRenderer(canvas, initialParams) {
    return createCanvasShell(canvas, BLUR_SCHEMA, BLUR_DEFAULTS, initialParams, function (api) {
      let gen = api.getParams().gen;
      let phase = 1.1;
      const masks = ["[·]", "[∶]", "[◌]"];

      return {
        reset: function () {
          gen = api.getParams().gen;
          phase = 1.1;
        },
        onParams: function (p) {
          gen = p.gen;
          phase = 1.25;
        },
        step: function () {
          gen = (gen + 1) % 9;
          phase = 1.25;
        },
        onClick: function () {
          gen = (gen + 1) % 9;
        },
        draw: function (ctx, w, h, dt, pal) {
          const p = api.getParams();
          const ptr = api.getPointer();
          const scale = w / 680;
          if (dt > 0) phase += dt * 0.55;

          const t = ptr.active
            ? clamp(ptr.x, 0, 1)
            : (api.isReducedMotion() ? 0.96 : clamp(0.60 + 0.52 * Math.sin(phase), 0.04, 1.0));
          const erode = (gen / 8) * p.blur * (1 - p.anchor * 0.85);

          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, w, h);

          // Delicate horizontal denoise progress thread at bottom
          const trackY = h - 34;
          const trackPad = Math.max(20, Math.round(w * 0.07));
          ctx.strokeStyle = pal.rule;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(trackPad, trackY);
          ctx.lineTo(w - trackPad, trackY);
          ctx.stroke();

          ctx.strokeStyle = rgba(pal.teal, 0.72);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(trackPad, trackY);
          ctx.lineTo(trackPad + (w - trackPad * 2) * t, trackY);
          ctx.stroke();

          // Fit 6 words per row with guaranteed non-overlapping typography (>=12px)
          const rowPad = Math.max(18, Math.round(w * 0.075));
          let fontSize = Math.max(12, Math.round(24 * Math.max(scale, 0.56)));
          ctx.font = fontSize + 'px Baskerville, "Libre Baskerville", Georgia, serif';
          const colSpan = (w - rowPad * 2) / 5;
          const widest = Math.max(
            ctx.measureText("crescent").width,
            ctx.measureText("lantern").width,
            ctx.measureText("cicada").width
          );
          if (widest > colSpan * 0.92 && fontSize > 12) {
            fontSize = Math.max(12, Math.floor(fontSize * ((colSpan * 0.92) / widest)));
          }

          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          let rareAlive = 0;
          let rareTotal = 0;

          for (let i = 0; i < DIFFUSION_SLOTS.length; i++) {
            const s = DIFFUSION_SLOTS[i];
            if (s.rare) rareTotal += 1;
            const col = i % 6;
            const row = i < 6 ? 0 : 1;
            const x = rowPad + col * colSpan;
            const y = Math.round(h * (row === 0 ? 0.38 : 0.59));

            const open = t >= s.conf;
            const settle = open ? clamp((t - s.conf) / 0.14, 0, 1) : 0;
            const faded = Boolean(s.rare && erode > (1.02 - s.conf));
            if (s.rare && !faded) rareAlive += 1;

            const shimmerIdx = Math.floor(phase * 3 + i) % masks.length;
            const label = open ? (faded ? s.safe : s.orig) : masks[shimmerIdx];
            const dy = open
              ? (1 - settle) * Math.sin(phase * 2 + i) * 4
              : Math.sin(phase * 2.2 + i * 0.9) * 4.5;

            const sz = open ? fontSize : Math.max(12, Math.round(fontSize * 0.78));
            ctx.font = sz + 'px Baskerville, "Libre Baskerville", Georgia, serif';

            if (!open) {
              ctx.fillStyle = rgba(pal.muted, 0.52);
            } else if (faded) {
              ctx.fillStyle = rgba(pal.muted, 0.78);
            } else if (s.rare) {
              ctx.fillStyle = blendHex(pal.teal, pal.gold, settle, 0.35 + settle * 0.65);
            } else {
              ctx.fillStyle = rgba(pal.ink, 0.35 + settle * 0.65);
            }
            ctx.fillText(label, x, y + dy);

            if (open && faded) {
              const tw = ctx.measureText(label).width;
              ctx.strokeStyle = rgba(pal.muted, 0.38);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x - tw * 0.45, y + fontSize * 0.56);
              ctx.lineTo(x + tw * 0.45, y + fontSize * 0.56);
              ctx.stroke();
            }
          }

          return "T " + t.toFixed(2) + " · gen " + gen + " · " + rareAlive + "/" + rareTotal + " rare crisp";
        }
      };
    });
  }

  // =========================================================================
  // 7. STUDY IV — NEVER FORGET (Titans Surprise Memory · Persistent Self)
  // =========================================================================
  const SURPRISE_STREAM = Object.freeze([
    "the", "quiet", "water", "again", "origami", "and", "the", "still",
    "water", "solstice", "again", "quiet", "cedar", "and", "the", "drift",
    "cicada", "still", "water", "again", "lantern", "the", "and", "quiet",
    "harbor", "drift", "still", "almanac", "again", "the", "water", "kestrel"
  ]);

  // Background language priors: common words start already-seen (low surprise S(w))
  const SURPRISE_PRIORS = Object.freeze({
    the: 5,
    and: 4,
    again: 4,
    water: 2,
    still: 1,
    quiet: 1,
    drift: 1
  });

  const SURPRISE_SPARKS = Object.freeze([
    "eclipse", "persimmon", "monsoon", "porcelain", "meridian", "vesper"
  ]);

  const SURPRISE_SCHEMA = Object.freeze({
    gate: { type: "int", min: 1, max: 3 },
    decay: { type: "number", min: 0.0, max: 1.0 },
    speed: { type: "number", min: 1.0, max: 3.0 }
  });

  const SURPRISE_DEFAULTS = Object.freeze({
    gate: 1,
    decay: 0.15,
    speed: 1.5
  });

  function buildSurpriseGateP5(inputParams) {
    const p = sanitizeParams(SURPRISE_SCHEMA, SURPRISE_DEFAULTS, inputParams);
    return [
      "let gate = " + p.gate + ";",
      "let decay = " + p.decay.toFixed(2) + ";",
      "let speed = " + p.speed.toFixed(1) + ";",
      'const S = ("the quiet water again origami and still " +',
      '  "water solstice cedar drift cicada lantern harbor " +',
      '  "almanac kestrel").split(" ");',
      "let seen = { the:5, and:4, again:4, water:2, still:1 };",
      "let river = [], sky = [], idx = 0;",
      'function setup() { createCanvas(680, 360);',
      '  textFont("Baskerville"); }',
      "function mousePressed() {",
      '  seen.eclipse = 0; S.unshift("eclipse");',
      "}",
      "function draw() {",
      "  background(14, 15, 18, 48); textAlign(CENTER, CENTER);",
      "  let g = mouseX > 0 ? round(map(mouseX,0,width,1,3)) : gate;",
      "  if (frameCount % max(22, round(60 / speed)) === 0) {",
      "    let w = S[idx++ % S.length];",
      "    seen[w] = (seen[w] || 0) + 1;",
      "    let rare = seen[w] <= g;",
      "    river.push({ w, x: width + 40, y: 266, rare });",
      "    if (rare && sky.length < 12) sky.push({",
      "      w, x: 84 + (sky.length * 103) % (width - 168),",
      "      y: 72 + (sky.length % 3) * 42, a: 255",
      "    });",
      "  }",
      "  stroke(234,230,223,28); line(44,212,width-44,212); noStroke();",
      "  sky.forEach(m => {",
      "    m.a = max(decay > 0 ? 45 : 225, m.a - decay * 0.28);",
      "    textSize(20); fill(216, 163, 90, m.a);",
      "    text(m.w, m.x, m.y + sin(frameCount*0.02 + m.x)*2);",
      "  });",
      "  river = river.filter(r => r.x > -80);",
      "  river.forEach(r => {",
      "    r.x -= speed * 1.1; r.y -= r.rare ? 0.35 : 0;",
      "    textSize(r.rare ? 21 : 16);",
      '    fill(r.rare ? "#d8a35a" : "rgba(136,138,144,0.45)");',
      "    text(r.w, r.x, r.y);",
      "  });",
      "}"
    ].join("\n");
  }

  function createSurpriseGateRenderer(canvas, initialParams) {
    return createCanvasShell(canvas, SURPRISE_SCHEMA, SURPRISE_DEFAULTS, initialParams, function (api) {
      let rng = mulberry32(202604);
      let seen = {};
      let totalSeen = 0;
      let streamIdx = 0;
      let sparkIdx = 0;
      let river = [];
      let sky = [];
      let spawnAccum = 0;
      let time = 0;

      function effectiveGate() {
        const ptr = api.getPointer();
        return ptr.active ? Math.round(clamp(1 + ptr.x * 2, 1, 3)) : api.getParams().gate;
      }

      function skyPosition(slotIndex) {
        const cols = 4;
        const rows = 3;
        const col = slotIndex % cols;
        const row = Math.floor(slotIndex / cols) % rows;
        const nx = 0.16 + (col / (cols - 1)) * 0.68 + ((row % 2) ? 0.04 : -0.02);
        const ny = 0.24 + row * 0.13;
        return { nx: clamp(nx, 0.13, 0.87), ny: clamp(ny, 0.22, 0.51) };
      }

      function emitToken(forcedWord) {
        const g = effectiveGate();
        const word = forcedWord || SURPRISE_STREAM[streamIdx++ % SURPRISE_STREAM.length];
        seen[word] = (seen[word] || 0) + 1;
        totalSeen += 1;
        const prob = seen[word] / Math.max(1, totalSeen);
        const surpriseBits = -Math.log2(Math.max(1e-6, prob));
        const passes = seen[word] <= g;

        river.push({
          word: word,
          nx: 1.04,
          ny: 0.72 + (rng() - 0.5) * 0.06,
          passes: passes,
          bits: surpriseBits,
          age: 0
        });

        if (passes) {
          let found = false;
          for (let i = 0; i < sky.length; i++) {
            if (sky[i].word === word) {
              sky[i].alpha = 1.0;
              sky[i].bits = surpriseBits;
              found = true;
              break;
            }
          }
          if (!found) {
            const pos = skyPosition(sky.length);
            sky.push({
              word: word,
              nx: pos.nx,
              ny: pos.ny,
              startNy: 0.72,
              progress: 0,
              alpha: 1.0,
              bits: surpriseBits,
              isRare: seen[word] === 1
            });
            if (sky.length > 12) sky.shift();
          }
        }
      }

      function seedInitialScene() {
        rng = mulberry32(202604);
        seen = Object.assign({}, SURPRISE_PRIORS);
        totalSeen = 18;
        streamIdx = 0;
        sparkIdx = 0;
        river = [];
        sky = [];
        spawnAccum = 0;
        time = 0;
        // Pre-populate 14 tokens with generous horizontal separation in the lower river
        for (let i = 0; i < 14; i++) {
          emitToken(null);
          for (let j = 0; j < river.length; j++) river[j].nx -= 0.22;
          for (let j = 0; j < sky.length; j++) sky[j].progress = Math.min(1, sky[j].progress + 0.32);
        }
        river = river.filter(function (r) { return r.nx > 0.10; });
      }

      return {
        reset: seedInitialScene,
        onParams: seedInitialScene,
        step: function () {
          const spark = SURPRISE_SPARKS[sparkIdx++ % SURPRISE_SPARKS.length];
          seen[spark] = 0;
          emitToken(spark);
        },
        onClick: function () {
          const spark = SURPRISE_SPARKS[sparkIdx++ % SURPRISE_SPARKS.length];
          seen[spark] = 0;
          emitToken(spark);
        },
        draw: function (ctx, w, h, dt, pal) {
          const p = api.getParams();
          const g = effectiveGate();
          const scale = w / 680;

          if (dt > 0) {
            time += dt;
            spawnAccum += dt * p.speed;
            if (spawnAccum >= 1.65) {
              spawnAccum = 0;
              emitToken(null);
            }
            for (let i = river.length - 1; i >= 0; i--) {
              const r = river[i];
              r.nx -= dt * 0.12 * p.speed;
              r.age += dt;
              // Keep rising rare tokens cleanly below horizon hairline (0.59h) and above bottom margin
              if (r.passes) r.ny = Math.max(0.67, r.ny - dt * 0.03);
              if (r.nx < -0.12) river.splice(i, 1);
            }
            for (let i = sky.length - 1; i >= 0; i--) {
              const m = sky[i];
              m.progress = Math.min(1, m.progress + dt * 0.75);
              if (p.decay > 0) {
                m.alpha = Math.max(0.18, m.alpha - dt * p.decay * 0.09);
              } else {
                m.alpha = 1.0;
              }
            }
          }

          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, w, h);

          // Horizon hairline separating persistent memory sky (top) and token river (bottom)
          const horizonY = Math.round(h * 0.59);
          ctx.strokeStyle = pal.rule;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(22, horizonY);
          ctx.lineTo(w - 22, horizonY);
          ctx.stroke();

          // Quiet left margin labels parked strictly clear of sky (top) and river (middle-lower)
          const lblSize = Math.max(12, Math.round(12 * clamp(scale, 1, 1.05)));
          ctx.font = lblSize + 'px "Courier New", ui-monospace, monospace';
          ctx.textAlign = "left";
          ctx.fillStyle = rgba(pal.muted, 0.74);
          ctx.textBaseline = "top";
          ctx.fillText("memory sky", 14, 10);
          ctx.textBaseline = "bottom";
          ctx.fillText("stream", 14, h - 10);

          // Upper memory sky etched words
          const skySize = Math.max(13, Math.round(20 * Math.max(scale, 0.65)));
          ctx.font = skySize + 'px Baskerville, "Libre Baskerville", Georgia, serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          for (let i = 0; i < sky.length; i++) {
            const m = sky[i];
            const ease = 1 - Math.pow(1 - m.progress, 3);
            const x = m.nx * w;
            const y = lerp(m.startNy * h, m.ny * h, ease) + Math.sin(time * 0.9 + i * 1.1) * 1.8;
            if (m.progress < 0.95) {
              ctx.strokeStyle = rgba(pal.gold, (1 - m.progress) * 0.45);
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x, horizonY);
              ctx.lineTo(x, y + 10);
              ctx.stroke();
            }
            ctx.fillStyle = m.isRare
              ? rgba(pal.gold, m.alpha)
              : rgba(pal.teal, m.alpha * 0.85);
            ctx.fillText(m.word, x, y);
          }

          // Lower river tokens strictly inside [0.67h, 0.77h], well above bottom labels
          const rareSize = Math.max(13, Math.round(19 * Math.max(scale, 0.68)));
          const ghostSize = Math.max(12, Math.round(15 * Math.max(scale, 0.72)));
          for (let i = 0; i < river.length; i++) {
            const r = river[i];
            const edgeFade = clamp(Math.min((r.nx - 0.04) * 5, (1.04 - r.nx) * 5), 0, 1);
            if (edgeFade <= 0.02) continue;
            ctx.font = (r.passes ? rareSize : ghostSize) + 'px Baskerville, "Libre Baskerville", Georgia, serif';
            ctx.fillStyle = r.passes
              ? rgba(pal.gold, 0.85 * edgeFade)
              : rgba(pal.muted, 0.42 * edgeFade);
            ctx.fillText(r.word, r.nx * w, clamp(r.ny, 0.67, 0.77) * h);
          }

          const thresholdBits = (-Math.log2(g / Math.max(4, totalSeen))).toFixed(1);
          return "gate " + g + " · S >= " + thresholdBits + "b · " + sky.length + " etched";
        }
      };
    });
  }

  // =========================================================================
  // 8. STUDY V — OUROBOROS WORKSPACE (Interpretability-Gated RSI Synthesis)
  // =========================================================================
  const WORKSPACE_LINE = "Verbalizable thoughts form a workspace.";
  const WORKSPACE_POOL = Object.freeze([
    "ancient", "pond", "silent", "water", "crimson", "leaf", "cicada", "lantern", "crescent", "dew"
  ]);

  const WORKSPACE_SCHEMA = Object.freeze({
    mix: { type: "number", min: 0.0, max: 0.5 },
    floor: { type: "number", min: 0.0, max: 0.3 },
    drift: { type: "number", min: 0, max: 24 }
  });

  const WORKSPACE_DEFAULTS = Object.freeze({
    mix: 0.10,
    floor: 0.00,
    drift: 18
  });

  function buildOuroborosWorkspaceP5(inputParams) {
    const p = sanitizeParams(WORKSPACE_SCHEMA, WORKSPACE_DEFAULTS, inputParams);
    return [
      "let mix = " + p.mix.toFixed(2) + ";",
      "let floor = " + p.floor.toFixed(2) + ";",
      "let drift = " + Math.round(p.drift) + ";",
      'const LINE = "' + WORKSPACE_LINE + '";',
      'const POOL = ("ancient pond silent water crimson leaf " +',
      '  "cicada lantern crescent dew").split(" ");',
      "let cur = POOL.slice(), scroll = 0;",
      "function setup() { createCanvas(680, 360); randomSeed(2026); }",
      "function mousePressed() {",
      "  cur = cur.map((w, i) => random() < mix + floor",
      "    ? random(POOL) : cur[(i + 1) % cur.length]);",
      "}",
      "function draw() {",
      "  background(14, 15, 18, 48);",
      "  let raw = mouseX > 0 ? constrain(mouseX / width, 0, 1)",
      "    : constrain(mix * 1.1 + floor * 3.8, 0, 1);",
      "  let focus = raw * raw;",
      '  textFont("Baskerville"); textSize(26);',
      "  textAlign(LEFT, CENTER);",
      '  let x = 76, ink = color("#eae6df"), gld = color("#d8a35a");',
      "  for (let i = 0; i < LINE.length; i++) {",
      "    let ch = LINE[i], t = frameCount * 0.025 + i * 0.45;",
      "    let dx = cos(t * 0.7) * drift * (1 - focus);",
      "    let dy = sin(t) * drift * 1.4 * (1 - focus);",
      "    fill(lerpColor(ink, gld, focus));",
      "    text(ch, x + dx, 148 + dy);",
      "    x += textWidth(ch);",
      "  }",
      '  textFont("Courier New"); textSize(14);',
      "  scroll = (scroll + 0.9) % (width + 180);",
      "  for (let i = 0; i < 8; i++) {",
      "    let w = focus < 0.25 ? cur[i % 2] : cur[i % cur.length];",
      "    let px = (i * 96 - scroll + width*2) % (width+140) - 50;",
      "    if (focus < 0.25) fill(217, 107, 87, 175);",
      "    else fill(95, 184, 166, 195);",
      "    text(w, px, 256);",
      "  }",
      "}"
    ].join("\n");
  }

  function createOuroborosWorkspaceRenderer(canvas, initialParams) {
    return createCanvasShell(canvas, WORKSPACE_SCHEMA, WORKSPACE_DEFAULTS, initialParams, function (api) {
      let rng = mulberry32(202605);
      let whisper = WORKSPACE_POOL.slice();
      let time = 0;
      let scroll = 0;
      let pulse = 0;
      let smoothFocus = 0;

      function targetFocus() {
        const ptr = api.getPointer();
        const p = api.getParams();
        if (ptr.active) {
          const raw = clamp(ptr.x, 0, 1);
          return raw * raw;
        }
        const rawParam = clamp(p.mix * 1.1 + p.floor * 3.8, 0, 1);
        return rawParam * rawParam;
      }

      function stepWhisper() {
        const p = api.getParams();
        const gate = clamp(p.mix + p.floor * 1.8, 0, 1);
        const next = [];
        for (let i = 0; i < WORKSPACE_POOL.length; i++) {
          if (rng() < gate) {
            next.push(WORKSPACE_POOL[Math.floor(rng() * WORKSPACE_POOL.length)]);
          } else {
            next.push(whisper[i % 2]);
          }
        }
        whisper = next;
        pulse = 1.0;
      }

      return {
        reset: function () {
          rng = mulberry32(202605);
          whisper = WORKSPACE_POOL.slice();
          time = 0;
          scroll = 0;
          pulse = 0;
          smoothFocus = targetFocus();
        },
        onParams: function () {
          smoothFocus = targetFocus();
          pulse = 0.65;
        },
        step: stepWhisper,
        onClick: stepWhisper,
        draw: function (ctx, w, h, dt, pal) {
          const p = api.getParams();
          const scale = w / 680;
          if (dt > 0) {
            time += dt;
            scroll = (scroll + dt * 44 * Math.max(0.75, scale)) % (w + 220);
            pulse = Math.max(0, pulse - dt * 1.4);
            smoothFocus = lerp(smoothFocus, targetFocus(), Math.min(1, dt * 7));
          } else {
            smoothFocus = targetFocus();
          }

          ctx.fillStyle = pal.bg;
          ctx.fillRect(0, 0, w, h);

          const focus = clamp(smoothFocus, 0, 1);

          // Subtle baseline rule illuminating as workspace crystallizes
          const lineY = Math.round(h * 0.44);
          const pad = Math.max(18, Math.round(w * 0.065));
          ctx.strokeStyle = blendHex(pal.muted, pal.gold, focus, 0.14 + focus * 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pad, lineY + 22);
          ctx.lineTo(w - pad, lineY + 22);
          ctx.stroke();

          // Fit "Verbalizable thoughts form a workspace." cleanly inside [pad, w - pad] (>=12px)
          let serifSize = Math.max(12, Math.round(26 * Math.max(scale, 0.56)));
          ctx.font = serifSize + 'px Baskerville, "Libre Baskerville", Georgia, serif';
          let fullWidth = ctx.measureText(WORKSPACE_LINE).width;
          const maxLineW = w - pad * 2;
          if (fullWidth > maxLineW && serifSize > 12) {
            serifSize = Math.max(12, Math.floor(serifSize * (maxLineW / fullWidth)));
            ctx.font = serifSize + 'px Baskerville, "Libre Baskerville", Georgia, serif';
            fullWidth = ctx.measureText(WORKSPACE_LINE).width;
          }

          // Upper Idiom: Sketch B letter-by-letter Baskerville ambient drift -> crisp focus
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          let curX = Math.max(pad, (w - fullWidth) * 0.5);
          const amp = p.drift * Math.max(0.55, scale) * (1 - focus);

          for (let i = 0; i < WORKSPACE_LINE.length; i++) {
            const ch = WORKSPACE_LINE[i];
            const cw = ctx.measureText(ch).width;
            const phase = time * 1.45 + i * 0.43;
            const dx = Math.cos(phase * 0.72) * amp;
            const dy = Math.sin(phase) * amp * 1.35;

            if (focus < 0.55 && ch !== " ") {
              ctx.fillStyle = rgba(pal.ember, (0.55 - focus) * 0.32);
              ctx.fillText(ch, curX + dx * 1.5, lineY + dy * 1.4 + 6);
            }

            const pulseGlow = pulse > 0 ? Math.max(0, 1 - Math.abs((i / WORKSPACE_LINE.length) - (1 - pulse)) * 4) : 0;
            const goldMix = clamp(focus * 0.85 + pulseGlow * 0.45, 0, 1);
            ctx.fillStyle = blendHex(pal.ink, pal.gold, goldMix, 0.56 + focus * 0.44);
            ctx.fillText(ch, curX + dx, lineY + dy);
            curX += cw;
          }

          // Lower Idiom: Sketch A quiet Courier New recursive Markov whisper
          const whisperY = Math.round(h * 0.74);
          const monoSize = Math.max(12, Math.round(14 * Math.max(scale, 0.85)));
          ctx.font = monoSize + 'px "Courier New", ui-monospace, monospace';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          const slots = w < 460 ? 6 : 8;
          const stride = (w + 180) / slots;
          const collapsed = focus < 0.25;
          for (let i = 0; i < slots; i++) {
            const word = collapsed ? whisper[i % 2] : WORKSPACE_POOL[i % WORKSPACE_POOL.length];
            const px = ((i * stride - scroll) % (w + 180) + (w + 180)) % (w + 180) - 90;
            ctx.fillStyle = collapsed
              ? rgba(pal.ember, 0.72)
              : rgba(pal.teal, 0.52 + focus * 0.42);
            ctx.fillText(word, px, whisperY);
          }

          const stateLabel = focus >= 0.55 ? "lucid" : (focus < 0.25 ? "looping" : "focusing");
          return "focus " + focus.toFixed(2) + " · floor " + p.floor.toFixed(2) + " · " + stateLabel;
        }
      };
    });
  }

  // =========================================================================
  // 9. EXPORTED FIVE-STUDY TOPIC MANIFEST REGISTRY
  // =========================================================================
  const STUDIES = Object.freeze([
    Object.freeze({
      id: "echo-ash",
      roman: "I",
      title: "Echo & Ash",
      topic: "Model Collapse · Autophagy",
      question: "What disappears first when a language model only reads its own yesterday?",
      citation: "Shumailov et al. (Nature 2024)",
      kinship: "Sibling to Betty Botter",
      interactionHint: "Sweep pointer X to pour fresh human provenance back in · Click to step a generation",
      classEdit: Object.freeze({
        kind: "DATA",
        before: "let mix = 0.00;",
        after: "let mix = 0.25;",
        why: "Injecting 25% fresh human provenance halts autophagy so rare Basho nouns return instead of drifting into ash."
      }),
      defaultParams: ECHO_DEFAULTS,
      buildP5Code: buildEchoAshP5,
      parseParams: makeParamParser(ECHO_SCHEMA, ECHO_DEFAULTS),
      createRenderer: createEchoAshRenderer
    }),
    Object.freeze({
      id: "attention-sink",
      roman: "II",
      title: "Gravity of Word Zero",
      topic: "Attention Sinks & MechInterp",
      question: "Why does every word in a transformer quietly lean back toward word zero?",
      citation: "Xiao et al. (StreamingLLM) · TransformerLens",
      kinship: "Sibling to Verbalizable Thoughts",
      interactionHint: "Sweep pointer X right to deepen the sink · Click word zero to ablate live",
      classEdit: Object.freeze({
        kind: "LOGIC",
        before: "let ablate = 0;",
        after: "let ablate = 1;",
        why: "Ablating word zero removes the softmax dump valve so gold sink arcs snap free into semantic teal relations."
      }),
      defaultParams: SINK_DEFAULTS,
      buildP5Code: buildAttentionSinkP5,
      parseParams: makeParamParser(SINK_SCHEMA, SINK_DEFAULTS),
      createRenderer: createAttentionSinkRenderer
    }),
    Object.freeze({
      id: "grey-blur",
      roman: "III",
      title: "Crystallize / Grey Blur",
      topic: "Discrete Text Diffusion · Denoising",
      question: "When noise clears all at once, do rare images survive—or blur into cliché?",
      citation: "Mercury · LLaDA (2025–2026)",
      kinship: "Sibling to Verbalizable Thoughts",
      interactionHint: "Sweep pointer X to denoise T = 0 → 1 · Click to advance collapse generation",
      classEdit: Object.freeze({
        kind: "DATA",
        before: "let gen = 0;",
        after: "let gen = 5;",
        why: "Advancing to generation 5 erodes low-confidence rare nouns into safe grey-blur clichés unless human anchor rescues them."
      }),
      defaultParams: BLUR_DEFAULTS,
      buildP5Code: buildGreyBlurP5,
      parseParams: makeParamParser(BLUR_SCHEMA, BLUR_DEFAULTS),
      createRenderer: createGreyBlurRenderer
    }),
    Object.freeze({
      id: "surprise-gate",
      roman: "IV",
      title: "Never Forget",
      topic: "Titans Surprise Memory · Persistent Self",
      question: "What makes a machine keep one rare sentence and let a hundred echoes pass?",
      citation: "Behrouz et al. (Titans 2025) · MemGPT / Letta",
      kinship: "Sibling to Verbalizable Thoughts",
      interactionHint: "Sweep pointer X to tune the surprise threshold · Click to send a rare spark",
      classEdit: Object.freeze({
        kind: "LOGIC",
        before: "let gate = 1;",
        after: "let gate = 3;",
        why: "Widening the surprise write-gate from 1 to 3 admits common recurring echoes into the persistent upper memory sky."
      }),
      defaultParams: SURPRISE_DEFAULTS,
      buildP5Code: buildSurpriseGateP5,
      parseParams: makeParamParser(SURPRISE_SCHEMA, SURPRISE_DEFAULTS),
      createRenderer: createSurpriseGateRenderer
    }),
    Object.freeze({
      id: "ouroboros-workspace",
      roman: "V",
      title: "Ouroboros Workspace",
      topic: "Interpretability-Gated RSI · Synthesis",
      question: "Can a recursive mind stay lucid if interpretability guards its own drift?",
      citation: "Week 13 Final Diptych · Betty Botter × Verbalizable Thoughts",
      kinship: "Fuses Both Week 12 Idioms",
      interactionHint: "Sweep pointer X right for interpretability-gated focus · Click to pulse a fresh cycle",
      classEdit: Object.freeze({
        kind: "LOGIC",
        before: "let floor = 0.00;",
        after: "let floor = 0.18;",
        why: "Raising the interpretability floor guards rare words in the whisper stream and pulls the scattered workspace into golden lucidity."
      }),
      defaultParams: WORKSPACE_DEFAULTS,
      buildP5Code: buildOuroborosWorkspaceP5,
      parseParams: makeParamParser(WORKSPACE_SCHEMA, WORKSPACE_DEFAULTS),
      createRenderer: createOuroborosWorkspaceRenderer
    })
  ]);

  return Object.freeze({
    PALETTE: PALETTE,
    STUDIES: STUDIES
  });
});
