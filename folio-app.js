/* ============================================================================
 * folio-app.js — "Two Ways a Machine Forgets" Unified Root Manifest App
 * Runs BOTH real pretrained PyTorch models live in browser at 60fps:
 *   Part I  : Ouroboros-Nano (2L·2H·d=24 Transformer, 14,448 real weights)
 *   Part II : JEPA-Nano (LeCun World Model, 644 real weights, VICReg vs Collapse)
 * Zero external dependencies · Zero eval · Zero Math.random
 * ============================================================================ */
(function () {
  "use strict";

  const Nano = window.OuroborosNano;
  const Jepa = window.JepaNano;
  if (!Nano || !Jepa) {
    console.error("[folio] Missing OuroborosNano or JepaNano runtime module.");
    return;
  }

  const WEEK11_RATIOS = [1, 1.125, 1.25, 1.34, 1.5, 1.67, 1.875, 2];
  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  // =========================================================================
  // 1. SHARED THEME, PALETTE & TOAST
  // =========================================================================
  function isLight() {
    return document.documentElement.classList.contains("light");
  }

  function pal() {
    if (isLight()) {
      return {
        bg: "#f6f2e8",
        ink: "#1c1a17",
        gold: "#9c5c12",
        teal: "#1f6e5f",
        ember: "#b53c28",
        muted: "#5c5850",
        rule: "rgba(28, 26, 23, 0.14)",
        grid: "rgba(31, 110, 95, 0.34)",
        goldArc: "rgba(156, 92, 18, 0.44)",
        tealArc: "rgba(31, 110, 95, 0.42)",
        emberArc: "rgba(181, 60, 40, 0.50)",
        leaf: "rgba(92, 88, 80, 0.55)",
      };
    }
    return {
      bg: "#0e0f12",
      ink: "#eae6df",
      gold: "#d8a35a",
      teal: "#5fb8a6",
      ember: "#d96b57",
      muted: "#96938c",
      rule: "rgba(234, 230, 223, 0.14)",
      grid: "rgba(95, 184, 166, 0.28)",
      goldArc: "rgba(216, 163, 90, 0.44)",
      tealArc: "rgba(95, 184, 166, 0.44)",
      emberArc: "rgba(217, 107, 87, 0.52)",
      leaf: "rgba(234, 230, 223, 0.44)",
    };
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.opacity = "0"; }, 2400);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(`Copied ${label}`),
        () => fallbackCopy(text, label)
      );
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(`Copied ${label}`);
    } catch (_) {
      showToast(`Unable to copy ${label}`);
    }
    document.body.removeChild(ta);
  }

  // =========================================================================
  // 2. OPT-IN WEEK-11 JUST-INTONATION AUDIO (MUTED BY DEFAULT)
  // =========================================================================
  const audio = {
    on: false,
    ctx: null,
    osc: null,
    filter: null,
    gain: null,
  };

  function ensureAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audio.ctx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 146.83;
      filter.type = "lowpass";
      filter.frequency.value = 300;
      gain.gain.value = 0.0001;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      audio.ctx = ctx;
      audio.osc = osc;
      audio.filter = filter;
      audio.gain = gain;
    }
    if (audio.ctx.state === "suspended") {
      audio.ctx.resume().catch(() => {});
    }
    return audio.ctx;
  }

  function updateDrone(vocabPct) {
    if (!audio.on || !audio.ctx || document.hidden) return;
    const now = audio.ctx.currentTime;
    const sev = Math.max(0, Math.min(1, 1 - vocabPct / 100));
    audio.gain.gain.setTargetAtTime(0.006 + sev * 0.022, now, 0.25);
    audio.filter.frequency.setTargetAtTime(250 + sev * 480, now, 0.25);
    audio.osc.frequency.setTargetAtTime(146.83 * (1 - sev * 0.045), now, 0.25);
  }

  function playChord(richness, isHighlight) {
    if (!audio.on || document.hidden) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const r = Math.max(0, Math.min(1, richness));
    const voices = isHighlight ? 3 : (r < 0.25 ? 1 : 2);
    const baseHz = isHighlight ? 293.66 : 220.0;
    for (let i = 0; i < voices; i++) {
      const idx = isHighlight ? [0, 2, 4][i] : Math.min(WEEK11_RATIOS.length - 1, Math.round(r * 5) + i * 2);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = !isHighlight && r < 0.25 ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(baseHz * WEEK11_RATIOS[idx % WEEK11_RATIOS.length], now + i * 0.055);
      gain.gain.setValueAtTime(0.0001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(isHighlight ? 0.032 : 0.022, now + i * 0.055 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + (isHighlight ? 0.62 : 0.34));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + (isHighlight ? 0.68 : 0.4));
    }
  }

  function silenceAudio() {
    if (audio.ctx && audio.gain) {
      audio.gain.gain.setTargetAtTime(0.0001, audio.ctx.currentTime, 0.08);
    }
    if (audio.ctx && audio.ctx.state === "running") {
      audio.ctx.suspend().catch(() => {});
    }
  }

  // =========================================================================
  // 3. PART I — THE SPEAKING MACHINE (OUROBOROS-NANO REAL PYTORCH WEIGHTS)
  // =========================================================================
  const lang = {
    engine: null,
    cfg: { lineage: "collapse", temp: 0.72, ablateSink: 0 },
    activeGen: 0,
    lastHumanAt: performance.now(),
    lastStepAt: performance.now(),
    rng: Nano.mulberry32(2026),
    contextIds: [],
    ribbon: [],
    ash: [],
    pulses: [],
    typingBuffer: "",
    lastForward: null,
    paused: false,
  };

  function formatLangCode(c) {
    return [
      `// Part I — Speaking Machine (14,448 PyTorch weights)`,
      `let lineage    = "${c.lineage}"; // "collapse" | "rescued"`,
      `let temp       = ${c.temp.toFixed(2)};       // sampling heat 0.25..1.6`,
      `let ablateSink = ${c.ablateSink};          // 0 normal, 1 cut sink`,
      ``,
      `function stepSpeech(model, context, silenceSec) {`,
      `  let gen = lineage === "collapse"`,
      `    ? Math.min(8, Math.floor(silenceSec / 4) * 2) : 8;`,
      `  let out = model.sampleNext(lineage, gen, context, {`,
      `    temp: temp, ablateSink: ablateSink === 1`,
      `  });`,
      `  drawAttentionArcs(out.attnL1, out.sinkMass);`,
      `  drawWordRibbon(out.word, out.isTail, out.surprise);`,
      `  return out;`,
      `}`,
      ``,
      `function onHumanWord(word) {`,
      `  silenceSec = 0; // room speech breaks the echo loop`,
      `  context.push(model.encodeWord(word).id);`,
      `}`,
    ].join("\n");
  }

  function parseLangCode(text, fallback) {
    const next = Object.assign({}, fallback);
    let parsed = 0;
    const mLin = text.match(/\blet\s+lineage\s*=\s*["'](collapse|rescued)["']/i);
    if (mLin) { next.lineage = mLin[1].toLowerCase(); parsed++; }
    const mTemp = text.match(/\blet\s+temp\s*=\s*(-?\d+(?:\.\d+)?)/);
    if (mTemp) {
      next.temp = Math.max(0.25, Math.min(1.6, Math.round(parseFloat(mTemp[1]) * 100) / 100));
      parsed++;
    }
    const mSink = text.match(/\blet\s+ablateSink\s*=\s*(0|1|true|false)/i);
    if (mSink) {
      next.ablateSink = mSink[1] === "1" || mSink[1].toLowerCase() === "true" ? 1 : 0;
      parsed++;
    }
    return { cfg: next, parsed };
  }

  function updateLangReadout() {
    const el = document.getElementById("lang-status");
    const tryBtn = document.getElementById("btn-lang-try");
    if (!lang.lastForward || !el) return;
    const m = lang.lastForward.metrics;
    const tag = lang.cfg.lineage === "rescued" ? "TITANS-RESCUED" : "COLLAPSE WEIGHTS";
    const sinkTag = lang.cfg.ablateSink ? " · SINK CUT" : "";
    el.textContent = `${tag} · G${lang.activeGen} · ${m.vocabPct}% VOCAB${sinkTag}`;
    el.className = `tabular-nums ${
      lang.cfg.lineage === "rescued"
        ? "ink-teal"
        : lang.activeGen >= 4
        ? "ink-ember"
        : "ink-gold"
    }`;
    if (tryBtn) {
      tryBtn.textContent = lang.cfg.lineage === "rescued" ? "Back to Collapse" : "Try Rescue";
    }
  }

  function resetLang() {
    if (!lang.engine) return;
    const seedWords = ["verbalizable", "thoughts", "form", "a", "workspace", "of", "quiet", "glass"];
    lang.activeGen = lang.cfg.lineage === "rescued" ? 8 : 0;
    lang.lastHumanAt = performance.now();
    lang.contextIds = seedWords.map((w) => lang.engine.encodeWord(w).id);
    lang.ribbon = seedWords.map((w, idx) => ({
      id: lang.contextIds[idx],
      word: w,
      kind: lang.engine.tailSet.has(lang.contextIds[idx]) ? "tail" : "seed",
      age: 0,
      surpriseBits: 2.0,
    }));
    lang.ash = [];
    lang.pulses = [];
    lang.lastForward = lang.engine.forward(lang.cfg.lineage, lang.activeGen, lang.contextIds, {
      temp: lang.cfg.temp,
      ablateSink: Boolean(lang.cfg.ablateSink),
    });
    updateLangReadout();
  }

  function spawnAsh(word) {
    if (!word || word === ".") return;
    const lane = lang.ash.length % 4;
    const nx = 0.14 + lane * 0.23 + ((lang.ash.length * 7) % 10) * 0.004;
    const item = { word, lane, nx, ny: 0.67, vy: 0.011 + lane * 0.002, alpha: 0.5 };
    const idx = lang.ash.findIndex((a) => a.lane === lane);
    if (idx >= 0) lang.ash[idx] = item;
    else lang.ash.push(item);
  }

  function stepLang() {
    if (!lang.engine) return;
    const sampled = lang.engine.sampleNext(lang.cfg.lineage, lang.activeGen, lang.contextIds, {
      temp: lang.cfg.temp,
      rng: lang.rng,
      ablateSink: Boolean(lang.cfg.ablateSink),
      avoidRepeat: lang.cfg.lineage === "rescued",
    });
    lang.lastForward = sampled;
    const recent = lang.ribbon.slice(-4).map((r) => r.word);
    const isRepeat = recent.includes(sampled.word) && sampled.word !== ".";
    const collapsedRegime = lang.cfg.lineage === "collapse" && lang.activeGen >= 4 && sampled.metrics.vocabPct <= 25;
    let kind = "model";
    if (collapsedRegime && isRepeat) kind = "loop";
    else if (sampled.isTail || sampled.surpriseBits >= 3.2) kind = "tail";

    lang.contextIds.push(sampled.id);
    if (lang.contextIds.length > lang.engine.architecture.blockSize) lang.contextIds.shift();

    lang.ribbon.push({
      id: sampled.id,
      word: sampled.word,
      kind,
      age: 0,
      surpriseBits: sampled.surpriseBits,
    });
    if (lang.ribbon.length > 8) {
      const evicted = lang.ribbon.shift();
      if (evicted && (evicted.kind === "tail" || evicted.kind === "human") && lang.activeGen >= 2) {
        spawnAsh(evicted.word);
      }
    }
    updateDrone(sampled.metrics.vocabPct);
    playChord(sampled.metrics.vocabPct / 100, false);
    updateLangReadout();
  }

  function feedRoomWord(rawWord) {
    if (!lang.engine) return;
    const clean = String(rawWord || "").trim().toLowerCase().replace(/[^a-z'-]/g, "");
    if (!clean) return;
    const enc = lang.engine.encodeWord(clean);
    lang.lastHumanAt = performance.now();
    if (lang.cfg.lineage === "collapse" && lang.activeGen > 0) {
      lang.activeGen = Math.max(0, lang.activeGen - 4);
    }
    lang.contextIds.push(enc.id);
    if (lang.contextIds.length > lang.engine.architecture.blockSize) lang.contextIds.shift();
    lang.ribbon.push({
      id: enc.id,
      word: clean,
      kind: "human",
      age: 0,
      surpriseBits: 5.4,
    });
    if (lang.ribbon.length > 8) lang.ribbon.shift();
    lang.pulses.push({ t: 0, word: clean });
    lang.lastForward = lang.engine.forward(lang.cfg.lineage, lang.activeGen, lang.contextIds, {
      temp: lang.cfg.temp,
      ablateSink: Boolean(lang.cfg.ablateSink),
    });
    updateDrone(lang.lastForward.metrics.vocabPct);
    playChord(0.95, true);
    updateLangReadout();
    showToast(`Fed human word "${clean}" into Ouroboros-Nano`);
  }

  function drawLangCanvas(canvas, now, dt) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(260, Math.round(rect.width));
    const cssH = Math.max(180, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const p = pal();
    const compact = cssW < 460;
    const W = cssW;
    const H = cssH;

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);

    // Silence starvation in collapse mode: 0 -> 2 -> 4 -> 6 -> 8 every 4.5s
    if (!lang.paused && lang.cfg.lineage === "collapse") {
      const silenceSec = (now - lang.lastHumanAt) / 1000;
      const targetGen = Math.min(8, Math.floor(silenceSec / 4.5) * 2);
      if (targetGen !== lang.activeGen) {
        lang.activeGen = targetGen;
        updateLangReadout();
      }
    }
    if (!lang.paused && now - lang.lastStepAt >= (reducedMotion ? 1600 : 950)) {
      lang.lastStepAt = now;
      stepLang();
    }

    const fwd = lang.lastForward;
    const vocabPct = fwd ? fwd.metrics.vocabPct : 100;
    const sinkPct = fwd ? Math.round(fwd.sinkPct) : 0;
    const entBits = fwd ? fwd.logitEntropy.toFixed(2) : "0.00";

    // Top telemetry row (>= 12px mono, zero overlap)
    ctx.font = '12px ui-monospace, "SF Mono", "Courier New", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = lang.cfg.lineage === "rescued" ? p.teal : (lang.activeGen >= 4 ? p.ember : p.gold);
    ctx.fillText(`G${lang.activeGen} · ${vocabPct}% VOCAB`, 16, 20);

    ctx.textAlign = "right";
    ctx.fillStyle = p.muted;
    ctx.fillText(compact ? `SINK ${sinkPct}%` : `SINK ${sinkPct}% · ENTROPY ${entBits}b`, W - 16, 20);

    // Focal horizontal hairline
    const midY = H * 0.54;
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, midY);
    ctx.lineTo(W - 16, midY);
    ctx.stroke();

    // Visible Baskerville word ribbon (4 mobile / 5 desktop, safe padding)
    const maxVis = compact ? 4 : 5;
    const vis = lang.ribbon.slice(-maxVis);
    const padX = compact ? 44 : 62;
    const spanX = Math.max(120, W - padX * 2);
    const stepX = vis.length > 1 ? spanX / (vis.length - 1) : 0;
    const xs = vis.map((_, i) => (vis.length === 1 ? W * 0.5 : padX + i * stepX));

    // Real Layer-2 Q*K^T attention arcs from newest word back to attended context tokens
    if (fwd && fwd.combinedAttn && fwd.combinedAttn.length >= 2 && vis.length >= 2) {
      const mat = fwd.combinedAttn;
      const lastRow = mat.length - 1;
      const toX = xs[vis.length - 1];
      let maxVisW = 0.001;
      const visWeights = [];
      for (let i = 0; i < vis.length - 1; i++) {
        const offsetFromEnd = vis.length - 1 - i;
        const srcIdx = Math.max(0, lastRow - offsetFromEnd);
        const w = mat[lastRow][srcIdx] || 0;
        visWeights.push(w);
        if (w > maxVisW) maxVisW = w;
      }
      for (let i = 0; i < vis.length - 1; i++) {
        const wAvg = visWeights[i];
        if (wAvg < 0.006) continue;
        const rel = wAvg / maxVisW;
        const fromX = xs[i];
        const arcH = Math.min(H * 0.34, 24 + (toX - fromX) * 0.24 + rel * 48);
        ctx.beginPath();
        ctx.moveTo(toX, midY - 18);
        ctx.quadraticCurveTo((fromX + toX) * 0.5, midY - 18 - arcH, fromX, midY - 18);
        const isSink = i === 0 && !lang.cfg.ablateSink && wAvg > 0.22;
        ctx.strokeStyle = isSink ? p.emberArc : (lang.cfg.lineage === "rescued" ? p.tealArc : p.goldArc);
        ctx.lineWidth = Math.max(1.1, Math.min(3.2, 0.9 + rel * 2.2));
        ctx.stroke();
      }
    }

    // Expanding golden ripples when human speaks
    for (let i = lang.pulses.length - 1; i >= 0; i--) {
      const pu = lang.pulses[i];
      pu.t += dt * 1.15;
      if (pu.t >= 1) { lang.pulses.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(xs[xs.length - 1] || W * 0.5, midY, 12 + pu.t * 105, 0, Math.PI * 2);
      ctx.strokeStyle = p.gold;
      ctx.globalAlpha = (1 - pu.t) * 0.55;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Draw words cleanly on center ribbon
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const baseSize = compact ? 16 : 21;
    for (let i = 0; i < vis.length; i++) {
      const item = vis[i];
      const isNewest = i === vis.length - 1;
      const isPunct = item.word === ".";
      const sz = isNewest ? baseSize + 2 : baseSize;
      ctx.font = `${isNewest ? "600 " : ""}${sz}px Baskerville, Charter, Georgia, serif`;
      if (isPunct) ctx.fillStyle = p.muted;
      else if (item.kind === "human") ctx.fillStyle = p.gold;
      else if (item.kind === "tail") ctx.fillStyle = p.teal;
      else if (item.kind === "loop") ctx.fillStyle = p.ember;
      else ctx.fillStyle = p.ink;
      ctx.globalAlpha = isPunct ? 0.55 : (isNewest ? 1 : 0.74 + (i / vis.length) * 0.22);
      ctx.fillText(isPunct ? "·" : item.word, xs[i], midY);
    }
    ctx.globalAlpha = 1;

    // Gentle non-overlapping ash floor of evicted rare words
    ctx.font = '13px Baskerville, Charter, Georgia, serif';
    ctx.textAlign = "center";
    for (let i = lang.ash.length - 1; i >= 0; i--) {
      const a = lang.ash[i];
      a.ny += a.vy * dt;
      a.alpha -= dt * 0.055;
      if (a.alpha <= 0.02 || a.ny > 0.88) { lang.ash.splice(i, 1); continue; }
      ctx.fillStyle = p.muted;
      ctx.globalAlpha = a.alpha;
      ctx.fillText(a.word, a.nx * W, a.ny * H);
    }
    ctx.globalAlpha = 1;

    // Bottom calm live typing prompt (>= 12px)
    ctx.font = '12px ui-monospace, "SF Mono", "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (lang.typingBuffer.length > 0) {
      ctx.fillStyle = p.gold;
      ctx.fillText(`room > ${lang.typingBuffer}_`, W * 0.5, H - 18);
    } else {
      ctx.fillStyle = p.muted;
      ctx.fillText(
        compact ? "type a word + enter to rescue" : "type any word + enter on keyboard — silence starves collapse weights",
        W * 0.5,
        H - 18
      );
    }
  }

  // =========================================================================
  // 4. PART II — THE SILENT WORLD (JEPA-NANO REAL PYTORCH WORLD MODEL)
  // =========================================================================
  const world = {
    wm: null,
    cfg: { guard: 0, horizon: 5, noise: 1 },
    p: [0.0, 0.0],
    v: [0.0, 0.0],
    act: [0.0, 0.0],
    pointerActive: false,
    pointerTarget: [0.0, 0.0],
    leaves: [0, 0, 0, 0, 0, 0],
    trail: [],
    latTrail: [],
    rng: Jepa.mulberry32(2026),
    gridBounds: { cx: 0, cy: 0, span: 1.8 },
    lastPhysAt: performance.now(),
    phase: 0,
  };

  function formatWorldCode(c) {
    return [
      `// Part II — Silent World Model (644 PyTorch weights)`,
      `let guard   = ${c.guard}; // 0 = collapse, 1 = VICReg unfold`,
      `let horizon = ${c.horizon}; // latent dream steps ahead (1..8)`,
      `let noise   = ${c.noise}; // 1 = 6 twinkling leaves, 0 = calm`,
      ``,
      `function stepWorld(jepa, orb, action, leaves) {`,
      `  let mode = guard === 1 ? "grounded" : "collapsed";`,
      `  let obs  = [orb.px, orb.py, orb.vx, orb.vy,`,
      `              ...leaves]; // 10-D noisy sensors`,
      ``,
      `  // Encode world without decoding a single pixel`,
      `  let z     = jepa.encode(mode, obs);`,
      `  // Dream future trajectory purely in 2-D latent`,
      `  let dream = jepa.rollout(mode, obs, action, horizon);`,
      ``,
      `  drawManifold(jepa.manifoldGrid, mode);`,
      `  drawDreamArc(z, dream, horizon);`,
      `  return { z, dream };`,
      `}`,
    ].join("\n");
  }

  function parseWorldCode(text, fallback) {
    const next = Object.assign({}, fallback);
    let parsed = 0;
    const mGuard = text.match(/\blet\s+guard\s*=\s*(0|1|true|false)/i);
    if (mGuard) {
      next.guard = mGuard[1] === "1" || mGuard[1].toLowerCase() === "true" ? 1 : 0;
      parsed++;
    }
    const mHor = text.match(/\blet\s+horizon\s*=\s*(-?\d+(?:\.\d+)?)/);
    if (mHor) {
      next.horizon = Math.max(1, Math.min(8, Math.round(parseFloat(mHor[1]))));
      parsed++;
    }
    const mNoise = text.match(/\blet\s+noise\s*=\s*(0|1|true|false)/i);
    if (mNoise) {
      next.noise = mNoise[1] === "1" || mNoise[1].toLowerCase() === "true" ? 1 : 0;
      parsed++;
    }
    return { cfg: next, parsed };
  }

  function computeGridBounds(grid) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const row of grid) {
      for (const cell of row) {
        minX = Math.min(minX, cell.zg[0]);
        maxX = Math.max(maxX, cell.zg[0]);
        minY = Math.min(minY, cell.zg[1]);
        maxY = Math.max(maxY, cell.zg[1]);
      }
    }
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const span = Math.max(0.5, Math.max(maxX - minX, maxY - minY) * 0.54);
    return { cx, cy, span };
  }

  function updateWorldReadout() {
    const el = document.getElementById("world-status");
    const tryBtn = document.getElementById("btn-world-try");
    if (!world.wm || !el) return;
    const mode = world.cfg.guard === 1 ? "grounded" : "collapsed";
    const m = world.wm.metricsOf(mode);
    if (mode === "grounded") {
      el.textContent = `GUARD=1 VICREG · R² ${m.physicsR2Pct}% · ${m.noiseFilteredPct}% NOISE CUT · H=${world.cfg.horizon}`;
      el.className = "tabular-nums ink-teal";
    } else {
      el.textContent = `GUARD=0 COLLAPSED · MSE ${m.predMse.toFixed(5)} · R² ${m.physicsR2Pct}%`;
      el.className = "tabular-nums ink-ember";
    }
    if (tryBtn) {
      tryBtn.textContent = world.cfg.guard === 1 ? "Back to Collapse" : "Try Unfold (H=8)";
    }
  }

  function resetWorld() {
    world.p = [0.0, 0.0];
    world.v = [0.0, 0.0];
    world.act = [0.0, 0.0];
    world.trail = [];
    world.latTrail = [];
    world.pointerActive = false;
    world.phase = 0;
    updateWorldReadout();
  }

  function nextGauss() {
    // Deterministic Box-Muller via mulberry32
    const u1 = Math.max(1e-6, world.rng());
    const u2 = world.rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  function drawWorldCanvas(canvas, now, dt) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(260, Math.round(rect.width));
    const cssH = Math.max(180, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const p = pal();
    const W = cssW;
    const H = cssH;
    const half = W * 0.5;
    const compact = W < 460;

    // Step viscous orb physics + 6 independent noise leaves at ~20Hz so motion feels silk-smooth
    if (now - world.lastPhysAt >= (reducedMotion ? 90 : 48)) {
      world.lastPhysAt = now;
      world.phase += 0.055;
      let tx, ty;
      if (world.pointerActive) {
        tx = world.pointerTarget[0];
        ty = world.pointerTarget[1];
      } else {
        tx = Math.sin(world.phase) * 0.72;
        ty = Math.sin(world.phase * 1.5) * 0.56;
      }
      // Desired action pointing smoothly toward cursor / autopilot target
      const ax = Math.max(-1, Math.min(1, (tx - 0.92 * world.p[0]) / 0.32));
      const ay = Math.max(-1, Math.min(1, (ty - 0.92 * world.p[1]) / 0.32));
      world.act = [ax, ay];
      const next = Jepa.stepPhysics(world.p, world.v, world.act);
      world.p = next.p;
      world.v = next.v;

      for (let i = 0; i < 6; i++) {
        world.leaves[i] = world.cfg.noise ? nextGauss() * 0.9 : 0;
      }

      world.trail.push([world.p[0], world.p[1]]);
      if (world.trail.length > 26) world.trail.shift();

      if (world.wm) {
        const mode = world.cfg.guard === 1 ? "grounded" : "collapsed";
        const obs = [world.p[0], world.p[1], world.v[0], world.v[1], ...world.leaves];
        const z = world.wm.encode(mode, obs);
        world.latTrail.push(z);
        if (world.latTrail.length > 24) world.latTrail.shift();
      }
    }

    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);

    // Center divider between Physical World (left) and Latent Space (right)
    ctx.strokeStyle = p.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(half, 14);
    ctx.lineTo(half, H - 14);
    ctx.stroke();

    const padTop = 38;
    const padBot = 36;
    const arenaSize = Math.max(96, Math.min(half - 34, H - padTop - padBot));
    const leftCx = half * 0.5;
    const rightCx = half + half * 0.5;
    const boxCy = padTop + (H - padTop - padBot) * 0.5;
    const rHalf = arenaSize * 0.5;

    // --- LEFT HALF: NOISY 10-D PHYSICAL WORLD ---
    ctx.font = '12px ui-monospace, "SF Mono", "Courier New", monospace';
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = p.muted;
    ctx.fillText(compact ? "WORLD · 10-D" : "PHYSICAL WORLD · 10-D SENSORS", leftCx, 20);

    // Subtle square arena frame
    ctx.strokeStyle = p.rule;
    ctx.strokeRect(leftCx - rHalf, boxCy - rHalf, arenaSize, arenaSize);

    // Subtle crosshair inside physical arena
    ctx.beginPath();
    ctx.moveTo(leftCx - rHalf, boxCy);
    ctx.lineTo(leftCx + rHalf, boxCy);
    ctx.moveTo(leftCx, boxCy - rHalf);
    ctx.lineTo(leftCx, boxCy + rHalf);
    ctx.strokeStyle = p.rule;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 6 unpredictable "twinkling noise leaves" (channels obs[4..9])
    for (let i = 0; i < 6; i++) {
      const baseAngle = (i / 6) * Math.PI * 2 + 0.4;
      const lx = leftCx + Math.cos(baseAngle) * (rHalf * 0.66) + world.leaves[i] * 14;
      const ly = boxCy + Math.sin(baseAngle) * (rHalf * 0.66) + world.leaves[(i + 2) % 6] * 14;
      const radius = world.cfg.noise ? 2.2 + Math.abs(world.leaves[i]) * 2.2 : 1.6;
      ctx.beginPath();
      ctx.arc(lx, ly, radius, 0, Math.PI * 2);
      ctx.fillStyle = p.leaf;
      ctx.globalAlpha = world.cfg.noise ? 0.38 + Math.min(0.45, Math.abs(world.leaves[i]) * 0.35) : 0.16;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Orb motion trail
    if (world.trail.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < world.trail.length; i++) {
        const tx = leftCx + world.trail[i][0] * (rHalf * 0.86);
        const ty = boxCy + world.trail[i][1] * (rHalf * 0.86);
        if (i === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      }
      ctx.strokeStyle = p.ink;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const orbX = leftCx + world.p[0] * (rHalf * 0.86);
    const orbY = boxCy + world.p[1] * (rHalf * 0.86);

    // Action force vector a_t
    const vecX = orbX + world.act[0] * 24;
    const vecY = orbY + world.act[1] * 24;
    ctx.beginPath();
    ctx.moveTo(orbX, orbY);
    ctx.lineTo(vecX, vecY);
    ctx.strokeStyle = p.gold;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Luminous physical orb
    ctx.beginPath();
    ctx.arc(orbX, orbY, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = p.ink;
    ctx.fill();
    ctx.strokeStyle = p.gold;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = p.muted;
    ctx.fillText(compact ? "orb + 6 noise leaves" : "steer orb · 6 random noise leaves", leftCx, H - 17);

    // --- RIGHT HALF: REAL PYTORCH JEPA-NANO 2-D LATENT MANIFOLD ---
    const mode = world.cfg.guard === 1 ? "grounded" : "collapsed";
    const isGrounded = mode === "grounded";
    ctx.fillStyle = isGrounded ? p.teal : p.ember;
    ctx.fillText(
      compact
        ? (isGrounded ? "LATENT · VICREG" : "LATENT · COLLAPSED")
        : (isGrounded ? "JEPA LATENT · VICREG MANIFOLD" : "JEPA LATENT · COLLAPSED"),
      rightCx,
      20
    );

    ctx.strokeStyle = p.rule;
    ctx.strokeRect(rightCx - rHalf, boxCy - rHalf, arenaSize, arenaSize);

    if (!world.wm) return;
    const b = world.gridBounds;
    const toLatScreen = (z) => [
      rightCx + ((z[0] - b.cx) / b.span) * (rHalf * 0.84),
      boxCy + ((z[1] - b.cy) / b.span) * (rHalf * 0.84),
    ];

    // Draw real PyTorch 5x5 learned manifoldGrid (unfolded teal lattice vs collapsed speck!)
    const grid = world.wm.manifoldGrid;
    if (grid && grid.length) {
      const key = isGrounded ? "zg" : "zc";
      ctx.strokeStyle = isGrounded ? p.grid : p.emberArc;
      ctx.lineWidth = 1;
      for (let r = 0; r < grid.length; r++) {
        ctx.beginPath();
        for (let c = 0; c < grid[r].length; c++) {
          const [sx, sy] = toLatScreen(grid[r][c][key]);
          if (c === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      for (let c = 0; c < grid[0].length; c++) {
        ctx.beginPath();
        for (let r = 0; r < grid.length; r++) {
          const [sx, sy] = toLatScreen(grid[r][c][key]);
          if (r === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    }

    // Current real PyTorch encoding + multi-step latent dream rollout
    const obs = [world.p[0], world.p[1], world.v[0], world.v[1], ...world.leaves];
    const dream = world.wm.rollout(mode, obs, world.act, world.cfg.horizon);
    const [zx, zy] = toLatScreen(dream[0]);

    if (!isGrounded) {
      // Collapsed crosshair pointing to the dead ember point so students immediately spot it
      ctx.strokeStyle = p.emberArc;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(rightCx - rHalf + 8, zy);
      ctx.lineTo(rightCx + rHalf - 8, zy);
      ctx.moveTo(zx, boxCy - rHalf + 8);
      ctx.lineTo(zx, boxCy + rHalf - 8);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(zx, zy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = p.ember;
      ctx.fill();
    } else {
      // Latent trail
      if (world.latTrail.length > 1) {
        ctx.beginPath();
        for (let i = 0; i < world.latTrail.length; i++) {
          const [lx, ly] = toLatScreen(world.latTrail[i]);
          if (i === 0) ctx.moveTo(lx, ly);
          else ctx.lineTo(lx, ly);
        }
        ctx.strokeStyle = p.teal;
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Golden multi-step latent imagination rollout (zero pixel decoding!)
      ctx.beginPath();
      for (let i = 0; i < dream.length; i++) {
        const [dx, dy] = toLatScreen(dream[i]);
        if (i === 0) ctx.moveTo(dx, dy);
        else ctx.lineTo(dx, dy);
      }
      ctx.strokeStyle = p.gold;
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 1; i < dream.length; i++) {
        const [dx, dy] = toLatScreen(dream[i]);
        ctx.beginPath();
        ctx.arc(dx, dy, i === dream.length - 1 ? 4.8 : 2.9, 0, Math.PI * 2);
        ctx.fillStyle = p.gold;
        ctx.globalAlpha = 0.5 + (i / dream.length) * 0.5;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Current grounded latent state dot (teal)
      ctx.beginPath();
      ctx.arc(zx, zy, 6, 0, Math.PI * 2);
      ctx.fillStyle = p.teal;
      ctx.fill();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Bottom right telemetry (>= 12px mono, zero overlap)
    const m = world.wm.metricsOf(mode);
    ctx.fillStyle = isGrounded ? p.teal : p.ember;
    ctx.fillText(
      isGrounded
        ? (compact ? `R² ${m.physicsR2Pct}% · H=${world.cfg.horizon}` : `R² ${m.physicsR2Pct}% · ${m.noiseFilteredPct}% noise cut · H=${world.cfg.horizon}`)
        : (compact ? `MSE 0.00002 · 1 dot` : `MSE ${m.predMse.toFixed(5)} · R² ${m.physicsR2Pct}% · 1 dead dot`),
      rightCx,
      H - 17
    );
  }

  // =========================================================================
  // 5. STANDALONE P5.JS EXPORT & MIMI'S GOOGLE SHEET TSV
  // =========================================================================
  const STANDALONE_P5 = [
    `// Two Ways a Machine Forgets — NYU ITP ICM Week 13 (p5.js)`,
    `// Paste into https://editor.p5js.org · Type to rescue speech`,
    `let lineage = "collapse"; // "collapse" | "rescued"`,
    `let guard   = 0;          // 0 = JEPA dot, 1 = unfold map`,
    `let horizon = 5;          // imagined future steps (1..8)`,
    ``,
    `let poem = "ancient pond silent water emerald frog leaps " +`,
    `  "cedar shadow evening mist crimson maple stone path moon";`,
    `let words = [], chain = {}, line = [], px = 0, py = 0, cur = "ancient";`,
    ``,
    `function setup() {`,
    `  createCanvas(680, 360); textAlign(CENTER, CENTER);`,
    `  randomSeed(2026); words = splitTokens(poem, " ");`,
    `  for (let i = 0; i < words.length - 1; i++) {`,
    `    (chain[words[i]] = chain[words[i]] || []).push(words[i + 1]);`,
    `  }`,
    `}`,
    ``,
    `function draw() {`,
    `  background(14, 15, 18);`,
    `  // Top half: Speaking Machine (Model Collapse vs Rescue)`,
    `  if (frameCount % 36 === 0) {`,
    `    cur = lineage === "rescued" ? random(words) : random(chain[cur] || words);`,
    `    line.push(cur); if (line.length > 5) line.shift();`,
    `  }`,
    `  fill(lineage === "rescued" ? "#5fb8a6" : "#d8a35a");`,
    `  textFont("Baskerville"); textSize(22);`,
    `  text(line.join("   "), width / 2, 92);`,
    `  // Bottom half: Silent World (JEPA Collapse vs Dreaming)`,
    `  let ax = constrain(map(mouseX, 40, width / 2 - 20, -1, 1), -1, 1);`,
    `  let ay = constrain(map(mouseY, 185, height - 20, -1, 1), -1, 1);`,
    `  px = constrain(0.92 * px + 0.22 * ax, -1, 1);`,
    `  py = constrain(0.92 * py + 0.22 * ay, -1, 1);`,
    `  fill(234, 230, 223); noStroke();`,
    `  circle(width * 0.25 + px * 95, 265 + py * 60, 11);`,
    `  let scale = guard ? 1 : 0.03;`,
    `  let zx = px, zy = py;`,
    `  for (let h = 0; h <= horizon; h++) {`,
    `    fill(h === 0 ? (guard ? "#5fb8a6" : "#d96b57") : "#d8a35a");`,
    `    circle(width * 0.75 + zx * 95 * scale, 265 + zy * 60 * scale, h ? 5 : 11);`,
    `    zx = constrain(0.92 * zx + 0.22 * ax * pow(0.92, h), -1, 1);`,
    `    zy = constrain(0.92 * zy + 0.22 * ay * pow(0.92, h), -1, 1);`,
    `  }`,
    `}`,
    `function keyPressed() { if (key === "r") lineage = "rescued"; }`,
  ].join("\n");

  const CHANGE_LOG_TSV = [
    ["Edit #", "Type", "Part", "Small Live Change", "What Changed & Why It's Interesting"].join("\t"),
    ["1", "DATA", "Part I (LLM)", "Type a classmate's word into live stage", "Breaks G8 echo loop in real time; golden attention pulse pulls starved weights back toward human richness."].join("\t"),
    ["2", "DATA", "Part I (LLM)", 'lineage = "collapse" -> "rescued"', "Swaps real PyTorch checkpoints from 5% vocab collapse to 62% Titans-rescued survival (27x rare tail) hands-free."].join("\t"),
    ["3", "LOGIC", "Part I (LLM)", "ablateSink = 0 -> 1", "Cuts Layer-2 Attention Sink at position 0; attention arcs scatter off the anchor and live logit entropy jumps."].join("\t"),
    ["4", "LOGIC", "Part II (JEPA)", "guard = 0 -> 1", "Replaces collapsed JEPA (MSE 0.00002, R2 1.2%) with VICReg-grounded JEPA (R2 99.9%, 86.7% noise leaves ignored)."].join("\t"),
    ["5", "LOGIC", "Part II (JEPA)", "horizon = 5 -> 8", "Extends pure latent imagination 8 steps ahead of cursor without decoding a single pixel."].join("\t"),
  ].join("\n");

  // =========================================================================
  // 6. WIRE EVENTS, LOAD REAL WEIGHTS & START 60FPS LOOP
  // =========================================================================
  async function loadWeightsBundle(globalKey, urlPath) {
    if (window[globalKey]) return window[globalKey];
    const resp = await fetch(urlPath);
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${urlPath}`);
    return resp.json();
  }

  function syncThemeButton() {
    const btn = document.getElementById("btn-theme");
    if (btn) btn.textContent = isLight() ? "Paper" : "Dark";
  }

  function wireUI() {
    // Theme toggle + host themechange listener
    const btnTheme = document.getElementById("btn-theme");
    if (btnTheme) {
      btnTheme.addEventListener("click", () => {
        document.documentElement.classList.toggle("light");
        syncThemeButton();
      });
    }
    window.addEventListener("themechange", syncThemeButton);
    syncThemeButton();

    // Sound toggle (opt-in, muted by default)
    const btnSound = document.getElementById("btn-sound");
    const soundLabel = document.getElementById("sound-label");
    if (btnSound) {
      btnSound.addEventListener("click", () => {
        audio.on = !audio.on;
        btnSound.setAttribute("aria-pressed", String(audio.on));
        if (soundLabel) soundLabel.textContent = audio.on ? "Sound: On" : "Sound: Off";
        if (audio.on) {
          ensureAudio();
          updateDrone(lang.lastForward ? lang.lastForward.metrics.vocabPct : 100);
          playChord(0.8, true);
          showToast("Week-11 harmonic drone enabled");
        } else {
          silenceAudio();
          showToast("Sound muted");
        }
      });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) silenceAudio();
    });

    // Part I: Room word form, whisper words, transport, code editor
    const form = document.getElementById("room-word-form");
    const input = document.getElementById("room-word-input");
    if (form && input) {
      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const w = input.value.trim();
        if (w) {
          feedRoomWord(w);
          input.value = "";
        }
      });
    }
    document.querySelectorAll("[data-whisper]").forEach((btn) => {
      btn.addEventListener("click", () => feedRoomWord(btn.getAttribute("data-whisper")));
    });

    const btnLangPause = document.getElementById("btn-lang-pause");
    if (btnLangPause) {
      btnLangPause.addEventListener("click", () => {
        lang.paused = !lang.paused;
        btnLangPause.textContent = lang.paused ? "Play" : "Pause";
      });
    }
    const btnLangStep = document.getElementById("btn-lang-step");
    if (btnLangStep) btnLangStep.addEventListener("click", stepLang);
    const btnLangReset = document.getElementById("btn-lang-reset");
    if (btnLangReset) {
      btnLangReset.addEventListener("click", () => {
        lang.cfg = { lineage: "collapse", temp: 0.72, ablateSink: 0 };
        const ed = document.getElementById("code-lang");
        if (ed) ed.value = formatLangCode(lang.cfg);
        resetLang();
        showToast("Reset Part I to G0 collapse weights");
      });
    }

    const codeLang = document.getElementById("code-lang");
    const applyLangCode = () => {
      if (!codeLang) return;
      const { cfg, parsed } = parseLangCode(codeLang.value, lang.cfg);
      if (parsed === 0) {
        showToast("Edit lineage, temp, or ablateSink and press Apply");
        return;
      }
      lang.cfg = cfg;
      lang.activeGen = cfg.lineage === "rescued" ? 8 : Math.min(lang.activeGen, 8);
      codeLang.value = formatLangCode(lang.cfg);
      if (lang.engine) {
        lang.lastForward = lang.engine.forward(lang.cfg.lineage, lang.activeGen, lang.contextIds, {
          temp: lang.cfg.temp,
          ablateSink: Boolean(lang.cfg.ablateSink),
        });
      }
      updateLangReadout();
      playChord(lang.cfg.lineage === "rescued" ? 0.9 : 0.25, true);
      showToast(`Applied Part I: lineage="${lang.cfg.lineage}", temp=${lang.cfg.temp}, ablateSink=${lang.cfg.ablateSink}`);
    };
    const btnLangApply = document.getElementById("btn-lang-apply");
    if (btnLangApply) btnLangApply.addEventListener("click", applyLangCode);
    if (codeLang) {
      codeLang.value = formatLangCode(lang.cfg);
      codeLang.addEventListener("keydown", (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
          ev.preventDefault();
          applyLangCode();
        }
      });
    }

    const btnLangTry = document.getElementById("btn-lang-try");
    if (btnLangTry) {
      btnLangTry.addEventListener("click", () => {
        const nextLineage = lang.cfg.lineage === "rescued" ? "collapse" : "rescued";
        lang.cfg.lineage = nextLineage;
        lang.activeGen = nextLineage === "rescued" ? 8 : 6;
        if (codeLang) codeLang.value = formatLangCode(lang.cfg);
        if (lang.engine) {
          lang.lastForward = lang.engine.forward(lang.cfg.lineage, lang.activeGen, lang.contextIds, {
            temp: lang.cfg.temp,
            ablateSink: Boolean(lang.cfg.ablateSink),
          });
        }
        updateLangReadout();
        playChord(nextLineage === "rescued" ? 0.92 : 0.15, true);
        showToast(nextLineage === "rescued" ? "Switched to real Titans-Rescued PyTorch weights (62% vocab)" : "Back to Collapse weights (starves to 5% vocab)");
      });
    }

    const btnLangCopy = document.getElementById("btn-lang-copy");
    if (btnLangCopy) btnLangCopy.addEventListener("click", () => copyText(STANDALONE_P5, "standalone p5.js sketch"));

    // Direct keyboard room typing when not inside input/textarea
    document.addEventListener("keydown", (ev) => {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key === "Enter" || ev.key === " ") {
        if (lang.typingBuffer.trim().length > 0) {
          ev.preventDefault();
          const w = lang.typingBuffer.trim();
          lang.typingBuffer = "";
          feedRoomWord(w);
        }
      } else if (ev.key === "Backspace" && lang.typingBuffer.length > 0) {
        ev.preventDefault();
        lang.typingBuffer = lang.typingBuffer.slice(0, -1);
      } else if (/^[a-zA-Z'-]$/.test(ev.key) && lang.typingBuffer.length < 20) {
        lang.typingBuffer += ev.key.toLowerCase();
      }
    });

    // Part II: Pointer steering on left half of world canvas + code editor + buttons
    const worldCanvas = document.getElementById("world-canvas");
    if (worldCanvas) {
      const updatePointer = (ev) => {
        const rect = worldCanvas.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        const half = rect.width * 0.5;
        if (x >= 0 && x <= half && y >= 0 && y <= rect.height) {
          const padTop = 38;
          const padBot = 36;
          const arena = Math.max(96, Math.min(half - 34, rect.height - padTop - padBot));
          const cx = half * 0.5;
          const cy = padTop + (rect.height - padTop - padBot) * 0.5;
          const nx = Math.max(-1, Math.min(1, (x - cx) / (arena * 0.43)));
          const ny = Math.max(-1, Math.min(1, (y - cy) / (arena * 0.43)));
          world.pointerActive = true;
          world.pointerTarget = [nx, ny];
        }
      };
      worldCanvas.addEventListener("pointermove", updatePointer);
      worldCanvas.addEventListener("pointerdown", updatePointer);
      worldCanvas.addEventListener("pointerleave", () => { world.pointerActive = false; });
    }

    const codeWorld = document.getElementById("code-world");
    const applyWorldCode = () => {
      if (!codeWorld) return;
      const { cfg, parsed } = parseWorldCode(codeWorld.value, world.cfg);
      if (parsed === 0) {
        showToast("Edit guard, horizon, or noise and press Apply");
        return;
      }
      world.cfg = cfg;
      world.latTrail = [];
      codeWorld.value = formatWorldCode(world.cfg);
      updateWorldReadout();
      playChord(world.cfg.guard === 1 ? 0.95 : 0.12, true);
      showToast(`Applied Part II: guard=${world.cfg.guard}, horizon=${world.cfg.horizon}, noise=${world.cfg.noise}`);
    };
    const btnWorldApply = document.getElementById("btn-world-apply");
    if (btnWorldApply) btnWorldApply.addEventListener("click", applyWorldCode);
    if (codeWorld) {
      codeWorld.value = formatWorldCode(world.cfg);
      codeWorld.addEventListener("keydown", (ev) => {
        if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
          ev.preventDefault();
          applyWorldCode();
        }
      });
    }

    const setWorldMode = (guardVal, horizonVal) => {
      world.cfg.guard = guardVal;
      if (typeof horizonVal === "number") world.cfg.horizon = horizonVal;
      world.latTrail = [];
      if (codeWorld) codeWorld.value = formatWorldCode(world.cfg);
      updateWorldReadout();
      playChord(guardVal === 1 ? 0.95 : 0.12, true);
    };

    const btnWCol = document.getElementById("btn-world-collapse");
    if (btnWCol) btnWCol.addEventListener("click", () => { setWorldMode(0); showToast("JEPA guard=0: Representation Collapse (1 dead ember dot)"); });
    const btnWGnd = document.getElementById("btn-world-grounded");
    if (btnWGnd) btnWGnd.addEventListener("click", () => { setWorldMode(1); showToast("JEPA guard=1: VICReg unfolds 99.9% physics manifold"); });
    const btnWRst = document.getElementById("btn-world-reset");
    if (btnWRst) btnWRst.addEventListener("click", () => { setWorldMode(0, 5); resetWorld(); showToast("Reset Part II to guard=0, horizon=5"); });
    const btnWTry = document.getElementById("btn-world-try");
    if (btnWTry) {
      btnWTry.addEventListener("click", () => {
        if (world.cfg.guard === 1) {
          setWorldMode(0, 5);
          showToast("Back to guard=0 (Representation Collapse)");
        } else {
          setWorldMode(1, 8);
          showToast("Unfolded VICReg manifold + 8-step latent dreaming!");
        }
      });
    }
    const btnWCopy = document.getElementById("btn-world-copy");
    if (btnWCopy) btnWCopy.addEventListener("click", () => copyText(STANDALONE_P5, "standalone p5.js sketch"));

    // Part III Class Kit actions
    const btnTsv = document.getElementById("btn-copy-tsv");
    if (btnTsv) btnTsv.addEventListener("click", () => copyText(CHANGE_LOG_TSV, "5-edit TSV for Mimi's Google Sheet"));
    const btnPrint = document.getElementById("btn-print-card");
    if (btnPrint) btnPrint.addEventListener("click", () => window.print());
    const btnStandalone = document.getElementById("btn-copy-standalone");
    if (btnStandalone) btnStandalone.addEventListener("click", () => copyText(STANDALONE_P5, "standalone sketch.js for editor.p5js.org"));
  }

  async function boot() {
    wireUI();
    try {
      const [ouroBundle, jepaBundle] = await Promise.all([
        loadWeightsBundle("__OUROBOROS_NANO_WEIGHTS__", "weights/ouroboros-nano-weights.json"),
        loadWeightsBundle("__JEPA_NANO_WEIGHTS__", "weights/jepa-nano-weights.json"),
      ]);
      lang.engine = Nano.createEngine(ouroBundle);
      world.wm = Jepa.createWorldModel(jepaBundle);
      world.gridBounds = computeGridBounds(world.wm.manifoldGrid);

      resetLang();
      resetWorld();

      const langCanvas = document.getElementById("lang-canvas");
      const worldCanvas = document.getElementById("world-canvas");
      let prev = performance.now();

      function tick(now) {
        const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
        prev = now;
        if (langCanvas) drawLangCanvas(langCanvas, now, dt);
        if (worldCanvas) drawWorldCanvas(worldCanvas, now, dt);
        window.requestAnimationFrame(tick);
      }
      window.requestAnimationFrame(tick);
    } catch (err) {
      console.error("[folio] Failed to hydrate real PyTorch weights:", err);
      showToast("Error loading PyTorch weights bundle");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
