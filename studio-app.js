/* ============================================================================
 * studio-app.js — Ouroboros Glass-Box Studio (5-Species SOTA UI & Renderers)
 * Consumes window.OuroborosModels (zero external CDNs, zero eval, Seed 2026)
 * ============================================================================ */
(function () {
  "use strict";

  const OM = window.OuroborosModels;
  if (!OM) {
    console.error("[ouroboros] OuroborosModels UMD module missing.");
    return;
  }

  const { CORPORA, BASELINE_CFG, PRESETS, SPECIES_META } = OM;
  const WEEK11_RATIOS = [1, 1.125, 1.25, 1.34, 1.5, 1.67, 1.875, 2];
  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  const ATLAS_PANELS = [
    { idx: 1, presetId: "baseline", shortLabel: "I · Collapse", detail: "Basho · 13%" },
    { idx: 2, presetId: "edit1", shortLabel: "II · Singularity", detail: "America · 3%" },
    { idx: 3, presetId: "edit2", shortLabel: "III · Provenance", detail: "Human 25% · 56%" },
    { idx: 4, presetId: "rescue", shortLabel: "IV · Prism Rescue", detail: "H2+H4 · 85%" }
  ];

  const SPECIES_HINTS = {
    "markov": "Click any orbiting word to dissect transitions",
    "embedding-rag": "Click any 2D PCA vector to inspect cosine & drift",
    "attention-weights": "Click any 8×8 causal cell or ablate Head 0/1 below",
    "text-diffusion": "Scrub T=0..5 unmask step or click any revealed tile",
    "sae-titans": "Click any of the 6 SAE concepts to inspect top tokens"
  };

  const SPECIES_ROMAN = ["I", "II", "III", "IV", "V"];
  const SPECIES_KEY_LABELS = [
    "I · Markov",
    "II · Embeddings",
    "III · Attention",
    "IV · Diffusion",
    "V · SAE+Titans"
  ];

  // =========================================================================
  // 1. CACHES & APPLICATION STATE
  // =========================================================================
  const baselineCache = Object.create(null);
  const presetCache = Object.create(null);

  function getSpeciesMeta(id) {
    return SPECIES_META.find((s) => s.id === id) || SPECIES_META[0];
  }

  function getBaselineSim(speciesId, customEmbeddings) {
    const hasCustom = Boolean(speciesId === "embedding-rag" && customEmbeddings && customEmbeddings.vectors);
    const cacheKey = hasCustom ? `${speciesId}:custom:${customEmbeddings.label || "ext"}` : speciesId;
    if (!baselineCache[cacheKey]) {
      baselineCache[cacheKey] = OM.runSpecies(
        speciesId,
        BASELINE_CFG,
        hasCustom ? { customEmbeddings } : null
      );
    }
    return baselineCache[cacheKey];
  }

  function getPresetSim(speciesId, preset) {
    const key = `${speciesId}:${preset.id}`;
    if (!presetCache[key]) {
      presetCache[key] = OM.runSpecies(speciesId, preset.cfg, null);
    }
    return presetCache[key];
  }

  const state = {
    mainView: "studio",
    speciesId: "markov",
    cfg: Object.assign({}, BASELINE_CFG),
    activePresetId: "baseline",
    sim: null,
    baselineSim: null,
    genIdx: 0,
    playing: !reducedMotion,
    lastStepAt: performance.now(),
    particles: Object.create(null),
    embParticles: Object.create(null),
    selectedWord: null,
    hoveredWord: null,
    ablated: new Set(),
    anchored: new Set(),
    ablatedHead: null,
    attnView: "combined",
    selectedAttnCell: null,
    hoveredAttnCell: null,
    diffusionStep: 5,
    diffReplaying: false,
    diffReplayLastAt: 0,
    selectedSaeFeature: null,
    hoveredSaeFeature: null,
    usePretrainedEmb: false,
    minilmLoading: false,
    minilmExtractor: null,
    minilmCache: Object.create(null),
    hitTargets: [],
    soundOn: false,
    audioCtx: null,
    customLogs: [],
    pulsePhase: 0,
    activeDiagramEngine: "d2"
  };

  // =========================================================================
  // 2. HELPERS, AUDIO & MINERAL THEME PALETTE
  // =========================================================================
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
    ));
  }

  function isLight() {
    return document.documentElement.classList.contains("light");
  }

  function tokenColor(name, darkFallback, lightFallback) {
    const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (val) return val;
    return isLight() ? lightFallback : darkFallback;
  }

  function getCanvasPalette() {
    const light = isLight();
    return {
      light,
      bg: tokenColor("--background", "#0d0f12", "#f6f2e9"),
      card: tokenColor("--card", "#13161c", "#fcf9f2"),
      sidebar: tokenColor("--sidebar", "#0f1217", "#efe9db"),
      ring: tokenColor("--border", "#242933", "#d3c8b4"),
      muted: tokenColor("--muted-foreground", "#98938a", "#5a5347"),
      ink: tokenColor("--foreground", "#ece7dd", "#1c1915"),
      gold: tokenColor("--primary", "#d99b43", "#9f6318"),
      teal: tokenColor("--accent", "#4ec9b0", "#0f766e"),
      emerald: tokenColor("--success", "#52c987", "#167948"),
      coral: tokenColor("--error", "#e06c58", "#b93824"),
      brass: light ? "#7c5a2a" : "#c7a368",
      cyan: light ? "#1f6f78" : "#67c7c4",
      ash: light ? "#9b9385" : "#4b515c"
    };
  }

  function formatSpeciesKeyMetric(speciesId, gen) {
    const v = gen.viz || {};
    if (speciesId === "markov") return { label: "Modal Core", value: `${v.modalSharePct}%`, bad: v.modalSharePct >= 35 };
    if (speciesId === "embedding-rag") return { label: "Self-RAG Share", value: `${v.selfRetrievalSharePct}% · Disp ${v.dispersionPct}%`, bad: v.selfRetrievalSharePct >= 60 };
    if (speciesId === "attention-weights") return { label: "Sink Mass", value: `${v.sinkConcentrationPct}% · H=${v.attentionEntropy.toFixed(2)}b`, bad: v.sinkConcentrationPct >= 75 };
    if (speciesId === "text-diffusion") return { label: "Grey-Blur", value: `${v.greyBlurPct}% · Spec ${v.contextSpecificityBits.toFixed(2)}b`, bad: v.greyBlurPct >= 65 };
    return { label: "Write-Gate", value: `${v.writeGateAcceptPct}% · Cliché ${v.clicheScore.toFixed(2)}`, bad: v.writeGateAcceptPct < 35 };
  }

  function formatSpeciesMetricShort(speciesId, gen) {
    const v = gen.viz || {};
    if (speciesId === "markov") return `Modal ${v.modalSharePct}%`;
    if (speciesId === "embedding-rag") return `Self-RAG ${v.selfRetrievalSharePct}% · Drift ${v.centroidDrift.toFixed(2)}`;
    if (speciesId === "attention-weights") return `Sink ${v.sinkConcentrationPct}% · H=${v.attentionEntropy.toFixed(2)}b`;
    if (speciesId === "text-diffusion") return `Blur ${v.greyBlurPct}% · Spec ${v.contextSpecificityBits.toFixed(2)}b`;
    return `Gate ${v.writeGateAcceptPct}% · Surp ${v.meanSurpriseBits.toFixed(1)}b`;
  }

  function ensureAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!state.audioCtx) state.audioCtx = new AudioCtx();
    if (state.audioCtx.state === "suspended") state.audioCtx.resume().catch(() => {});
    return state.audioCtx;
  }

  function playGenerationChord(gen) {
    if (!state.soundOn || document.hidden || !gen) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const diversity = Math.max(0, Math.min(1, gen.vocabPct / 100));
    const maxIndex = Math.max(0, Math.round(diversity * (WEEK11_RATIOS.length - 1)));
    const noteCount = diversity < 0.22 ? 1 : (diversity < 0.5 ? 2 : 3);
    const baseHz = state.cfg.CORPUS === "america" ? 220 : (state.cfg.CORPUS === "cosmos" ? 196 : 261.63);

    for (let i = 0; i < noteCount; i++) {
      const ratioIdx = Math.min(maxIndex, (gen.g + i * 2) % (maxIndex + 1));
      const freq = baseHz * WEEK11_RATIOS[ratioIdx];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = diversity < 0.25 ? "sawtooth" : (i === 0 ? "sine" : "triangle");
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      const peak = diversity < 0.25 ? 0.032 : 0.042;
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(peak, now + i * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.48);
    }
  }

  function stopAudio() {
    if (state.audioCtx && state.audioCtx.state === "running") {
      state.audioCtx.suspend().catch(() => {});
    }
  }

  // =========================================================================
  // 3. CANVAS ENGINE & 5 DEDICATED REAL-MATH SPECIES RENDERERS
  // =========================================================================
  const canvas = document.getElementById("ouro-canvas");
  const ctx = canvas.getContext("2d");

  function initParticles(sim) {
    const oldM = state.particles;
    const nextM = Object.create(null);
    const oldE = state.embParticles;
    const nextE = Object.create(null);
    const n = sim.baseVocab.length;
    for (let i = 0; i < n; i++) {
      const w = sim.baseVocab[i];
      const prev = oldM[w];
      const angle = prev ? prev.angle : ((Math.PI * 2) / n) * i - Math.PI * 0.5;
      nextM[w] = {
        word: w,
        angle,
        r: prev ? prev.r : 110,
        x: prev ? prev.x : 300,
        y: prev ? prev.y : 200,
        radius: prev ? prev.radius : 6,
        isTail: sim.tailSet.has(w),
        tone: i % 3
      };
      const prevE = oldE[w];
      nextE[w] = {
        word: w,
        x: prevE ? prevE.x : 0,
        y: prevE ? prevE.y : 0,
        init: Boolean(prevE && prevE.init)
      };
    }
    state.particles = nextM;
    state.embParticles = nextE;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(280, Math.floor(rect.width));
    const h = Math.max(300, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function clipLabel(text, maxPx) {
    if (ctx.measureText(text).width <= maxPx) return text;
    let out = text;
    while (out.length > 2 && ctx.measureText(out + "…").width > maxPx) {
      out = out.slice(0, -1);
    }
    return out + "…";
  }

  function blendRgb(c1, c2, t) {
    const k = Math.max(0, Math.min(1, t));
    const r = Math.round(c1[0] + (c2[0] - c1[0]) * k);
    const g = Math.round(c1[1] + (c2[1] - c1[1]) * k);
    const b = Math.round(c1[2] + (c2[2] - c1[2]) * k);
    return `rgb(${r},${g},${b})`;
  }

  // --- SPECIES 1: ORBITAL MARKOV CONSTELLATION ---
  function drawMarkov(w, h, pal, sim, gen) {
    const cx = w * 0.5;
    const cy = h * 0.54;
    const maxR = Math.min(w * 0.34, h * 0.34);

    const bgGrad = ctx.createRadialGradient(cx, cy, maxR * 0.08, cx, cy, maxR * 1.45);
    bgGrad.addColorStop(0, pal.light ? "rgba(159,99,24,0.06)" : "rgba(217,155,67,0.07)");
    bgGrad.addColorStop(0.6, pal.light ? "rgba(15,118,110,0.03)" : "rgba(78,201,176,0.035)");
    bgGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Calibrated orbital rings
    const ringRadii = [maxR * 0.34, maxR * 0.68, maxR * 1.02];
    ctx.save();
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 1;
    for (let i = 0; i < ringRadii.length; i++) {
      ctx.setLineDash(i === 2 ? [3, 5] : []);
      ctx.globalAlpha = i === 2 ? 0.65 : 0.45;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadii[i], 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Clean top-center orbital legend (zero orb or perimeter-arc collisions!)
    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.muted;
    ctx.globalAlpha = 0.82;
    ctx.fillText(w < 420 ? "CORE (INNER) · RARE TAIL (OUTER)" : "INNER RING: MODAL CORE  ·  OUTER HALO: RARE TAIL", cx, 16);
    ctx.restore();

    // Ouroboros Serpent Perimeter Arc
    const survivalFrac = Math.max(0.06, gen.vocabPct / 100);
    ctx.save();
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.strokeStyle = gen.vocabPct < 30 ? pal.coral : (gen.vocabPct >= 60 ? pal.emerald : pal.gold);
    ctx.globalAlpha = 0.72;
    const startA = -Math.PI * 0.5 + state.pulsePhase * 0.14;
    const endA = startA + Math.PI * 2 * survivalFrac;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * 1.12, startA, endA);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(endA) * maxR * 1.12, cy + Math.sin(endA) * maxR * 1.12, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Hatch 2: Golden Provenance Anchor Rays
    if (state.cfg.HUMAN_MIX > 0) {
      ctx.save();
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.32 + 0.12 * Math.sin(state.pulsePhase * 2);
      for (let i = 0; i < 6; i++) {
        const a = ((Math.PI * 2) / 6) * i + state.pulsePhase * 0.08;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * maxR * 1.32, cy + Math.sin(a) * maxR * 1.32);
        ctx.lineTo(cx + Math.cos(a) * maxR * 1.03, cy + Math.sin(a) * maxR * 1.03);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Hatch 4: Hexagonal Emerald Glass-Box Prism
    if (state.cfg.TAIL_FLOOR > 0) {
      ctx.save();
      ctx.strokeStyle = pal.emerald;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = ((Math.PI * 2) / 6) * i + state.pulsePhase * 0.2;
        const px = cx + Math.cos(a) * maxR * 1.19;
        const py = cy + Math.sin(a) * maxR * 1.19;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Smoothly update word orb orbits
    const totalTokens = Math.max(1, gen.tokens.length);
    for (let i = 0; i < sim.baseVocab.length; i++) {
      const wWord = sim.baseVocab[i];
      const p = state.particles[wWord];
      if (!p) continue;
      const count = gen.counts[wWord] || 0;
      const alive = count > 0 && !state.ablated.has(wWord);
      const freq = count / totalTokens;
      const targetR = alive ? maxR * (1.01 - Math.min(freq / 0.14, 1) * 0.74) : maxR * 1.24;
      const speed = reducedMotion ? 0 : (alive ? (0.0014 + (1 - Math.min(freq * 7, 0.85)) * 0.0026) : 0.0003);
      p.angle += speed;
      p.r += (targetR - p.r) * (reducedMotion ? 1 : 0.1);
      p.x = cx + Math.cos(p.angle) * p.r + (alive ? 0 : Math.cos(i) * 8);
      p.y = cy + Math.sin(p.angle) * p.r + (alive ? 0 : 10 + Math.sin(i) * 6);
      p.radius = alive ? Math.max(4.5, Math.min(15, 4.5 + freq * 75)) : 2.5;
    }

    // Curved Markov transition arcs
    ctx.save();
    const maxEdges = Math.min(gen.tokens.length - 1, 80);
    for (let i = 0; i < maxEdges; i++) {
      const a = state.particles[gen.tokens[i]];
      const b = state.particles[gen.tokens[i + 1]];
      if (!a || !b || a === b) continue;
      const focusMatch = state.selectedWord && (a.word === state.selectedWord);
      const dimOther = Boolean(state.selectedWord && !focusMatch);
      ctx.strokeStyle = focusMatch
        ? pal.teal
        : (a.isTail || b.isTail ? pal.teal : (gen.vocabPct < 30 ? pal.coral : pal.gold));
      ctx.lineWidth = focusMatch ? 2.1 : 1;
      ctx.globalAlpha = dimOther ? 0.04 : (focusMatch ? 0.85 : (pal.light ? 0.22 : 0.16));
      ctx.beginPath();
      const mx = (a.x + b.x) * 0.5 + (cx - (a.x + b.x) * 0.5) * 0.24;
      const my = (a.y + b.y) * 0.5 + (cy - (a.y + b.y) * 0.5) * 0.24;
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    // Selected word outgoing percentages
    if (state.selectedWord && state.particles[state.selectedWord]) {
      const srcP = state.particles[state.selectedWord];
      const dist = gen.uni[state.selectedWord];
      if (dist) {
        const entries = Object.keys(dist)
          .map((k) => ({ k, c: dist[k] }))
          .sort((a, b) => b.c - a.c)
          .slice(0, 5);
        const sum = entries.reduce((acc, x) => acc + x.c, 0) || 1;
        ctx.save();
        ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
        for (let i = 0; i < entries.length; i++) {
          const dstP = state.particles[entries[i].k];
          if (!dstP) continue;
          const pct = Math.round((entries[i].c / sum) * 100);
          ctx.strokeStyle = pal.emerald;
          ctx.lineWidth = 2.2;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.moveTo(srcP.x, srcP.y);
          ctx.lineTo(dstP.x, dstP.y);
          ctx.stroke();
          ctx.fillStyle = pal.ink;
          ctx.textAlign = "center";
          ctx.fillText(`${pct}%`, (srcP.x + dstP.x) * 0.5, (srcP.y + dstP.y) * 0.5 - 4);
        }
        ctx.restore();
      }
    }

    // Prism rescue beams
    if (gen.rescued && gen.rescued.size > 0 && state.cfg.TAIL_FLOOR > 0) {
      ctx.save();
      ctx.strokeStyle = pal.emerald;
      ctx.lineWidth = 1.25;
      ctx.globalAlpha = 0.44;
      gen.rescued.forEach((word) => {
        const p = state.particles[word];
        if (!p) return;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(p.angle) * maxR * 1.18, cy + Math.sin(p.angle) * maxR * 1.18);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      });
      ctx.restore();
    }

    // Word orbs + hitboxes
    const labeled = [];
    for (let i = 0; i < sim.baseVocab.length; i++) {
      const word = sim.baseVocab[i];
      const p = state.particles[word];
      if (!p) continue;
      const count = gen.counts[word] || 0;
      const isAblated = state.ablated.has(word);
      const alive = count > 0 && !isAblated;
      const isRescued = gen.rescued && gen.rescued.has(word);
      const isSel = state.selectedWord === word || state.hoveredWord === word;

      state.hitTargets.push({ kind: "word", word, cx: p.x, cy: p.y, r: Math.max(14, p.radius + 6) });

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, isSel ? p.radius + 2.5 : p.radius, 0, Math.PI * 2);
      if (!alive) {
        ctx.fillStyle = pal.ash;
        ctx.globalAlpha = isAblated ? 0.18 : 0.34;
      } else if (isRescued) {
        ctx.fillStyle = pal.emerald;
        ctx.globalAlpha = 0.96;
      } else if (gen.vocabPct < 30 && gen.topWords.has(word)) {
        ctx.fillStyle = pal.coral;
        ctx.globalAlpha = 0.94;
      } else if (p.isTail) {
        ctx.fillStyle = p.tone === 0 ? pal.teal : (p.tone === 1 ? pal.emerald : pal.brass);
        ctx.globalAlpha = 0.92;
      } else {
        ctx.fillStyle = pal.gold;
        ctx.globalAlpha = 0.92;
      }
      ctx.fill();

      if (isSel || isRescued || state.anchored.has(word)) {
        ctx.strokeStyle = isSel ? pal.ink : pal.emerald;
        ctx.lineWidth = isSel ? 2 : 1.4;
        ctx.globalAlpha = 0.95;
        ctx.stroke();
      }
      ctx.restore();

      const priority = isSel ? 100 : (isRescued ? 60 : (gen.topWords.has(word) ? 50 : (alive && p.isTail && count >= 2 ? 30 : 0)));
      if (alive && priority > 0) {
        labeled.push({
          word,
          x: p.x,
          y: p.y - p.radius - 9,
          priority,
          isSel,
          isRescued,
          isTail: p.isTail,
          isCollapsed: gen.vocabPct < 30 && gen.topWords.has(word)
        });
      }
    }

    drawCollisionLabels(w, h, pal, labeled, [
      { x: cx, y: cy, w: 112, h: 52 },
      { x: cx, y: 16, w: w, h: 28 }
    ], w < 440 ? 7 : 12);

    // Center KPI
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = gen.vocabPct < 30 ? pal.coral : (gen.vocabPct >= 60 ? pal.emerald : pal.gold);
    ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`${gen.vocabPct}%`, cx, cy - 7);
    ctx.fillStyle = pal.muted;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(`vocab · G${gen.g}`, cx, cy + 13);
    ctx.restore();
  }

  function drawCollisionLabels(w, h, pal, labeled, reserved, maxCount) {
    labeled.sort((a, b) => b.priority - a.priority);
    const placed = reserved.slice();
    ctx.save();
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let drawn = 0;
    for (let i = 0; i < labeled.length && drawn < maxCount; i++) {
      const item = labeled[i];
      const tw = ctx.measureText(item.word).width + 12;
      const th = 18;
      const candidates = [
        { x: item.x, y: item.y },
        { x: item.x, y: item.y + 28 },
        { x: item.x + 28, y: item.y + 12 },
        { x: item.x - 28, y: item.y + 12 }
      ];
      let chosen = null;
      for (let c = 0; c < candidates.length; c++) {
        const cxPos = Math.max(tw * 0.5 + 8, Math.min(w - tw * 0.5 - 8, candidates[c].x));
        const cyPos = Math.max(18, Math.min(h - 18, candidates[c].y));
        const collides = placed.some((b) =>
          Math.abs(b.x - cxPos) < (b.w + tw) * 0.5 && Math.abs(b.y - cyPos) < (b.h + th) * 0.5
        );
        if (!collides) {
          chosen = { x: cxPos, y: cyPos };
          break;
        }
      }
      if (!chosen && !item.isSel) continue;
      const pos = chosen || {
        x: Math.max(tw * 0.5 + 8, Math.min(w - tw * 0.5 - 8, item.x)),
        y: Math.max(18, Math.min(h - 18, item.y))
      };
      placed.push({ x: pos.x, y: pos.y, w: tw, h: th });
      drawn += 1;
      ctx.fillStyle = pal.bg;
      ctx.globalAlpha = 0.84;
      ctx.fillRect(pos.x - tw * 0.5, pos.y - 8, tw, 16);
      ctx.fillStyle = item.isSel
        ? pal.ink
        : (item.isRescued ? pal.emerald : (item.isCollapsed ? pal.coral : (item.isTail ? pal.teal : pal.ink)));
      ctx.globalAlpha = item.isSel ? 1 : 0.94;
      ctx.fillText(item.word, pos.x, pos.y);
    }
    ctx.restore();
  }

  // --- SPECIES 2: 2D PCA VECTOR CLOUD + SELF-RAG CENTROID DRIFT ---
  function drawEmbeddingRag(w, h, pal, sim, gen) {
    const viz = gen.viz;
    const narrow = w < 460;
    const padT = narrow ? 38 : 34;
    const padB = 34;
    const padSide = 26;
    const plotW = w - padSide * 2;
    const plotH = h - padT - padB;
    const halfSpan = Math.min(plotW, plotH) * 0.45;
    const ox = w * 0.5;
    const oy = padT + plotH * 0.5;
    const mapX = (x) => ox + x * halfSpan;
    const mapY = (y) => oy - y * halfSpan;

    // Minimalist Top HUD (shows active vector source — 16-D Built-in or 384-D Pretrained MiniLM)
    const srcLabel = viz.embeddingSource || "16-D Distributional (Built-in)";
    const isPretrained = /384-D|MiniLM|Pretrained/i.test(srcLabel);
    ctx.save();
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = isPretrained ? pal.teal : pal.muted;
    ctx.fillText(
      narrow ? (isPretrained ? "384-D MINILM -> 2D PCA" : "16-D FROZEN -> 2D PCA") : `${srcLabel.toUpperCase()} -> 2D PCA`,
      14,
      18
    );
    ctx.textAlign = "right";
    ctx.fillStyle = viz.centroidDrift >= 0.2 ? pal.coral : pal.muted;
    ctx.fillText(`Drift ${viz.centroidDrift.toFixed(3)}`, w - 14, 18);
    ctx.restore();

    // PCA coordinate frame & crosshairs
    ctx.save();
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.65;
    ctx.strokeRect(ox - halfSpan * 1.12, oy - halfSpan * 1.06, halfSpan * 2.24, halfSpan * 2.12);
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(ox - halfSpan * 1.12, oy);
    ctx.lineTo(ox + halfSpan * 1.12, oy);
    ctx.moveTo(ox, oy - halfSpan * 1.06);
    ctx.lineTo(ox, oy + halfSpan * 1.06);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = pal.muted;
    ctx.globalAlpha = 0.78;
    ctx.textAlign = "right";
    ctx.fillText("PC1", ox + halfSpan * 1.09, oy - 6);
    ctx.textAlign = "left";
    ctx.fillText("PC2", ox + 6, oy - halfSpan * 0.94);
    ctx.restore();

    // Hatch 2 golden anchor corner ticks
    if (state.cfg.HUMAN_MIX > 0) {
      ctx.save();
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.75;
      const bx0 = ox - halfSpan * 1.12;
      const by0 = oy - halfSpan * 1.06;
      const bx1 = ox + halfSpan * 1.12;
      const by1 = oy + halfSpan * 1.06;
      const arm = 14;
      [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]].forEach(([x, y, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(x, y + dy * arm);
        ctx.lineTo(x, y);
        ctx.lineTo(x + dx * arm, y);
        ctx.stroke();
      });
      ctx.restore();
    }

    const baseCx = mapX(viz.baseCentroid2D.x);
    const baseCy = mapY(viz.baseCentroid2D.y);
    const curCx = mapX(viz.centroid2D.x);
    const curCy = mapY(viz.centroid2D.y);

    // Cosine Cluster Radius Ring around current centroid
    const radiusPx = Math.max(18, Math.min(halfSpan * 1.02, viz.clusterRadius * halfSpan * 1.18));
    ctx.save();
    ctx.strokeStyle = viz.dispersionPct < 55 ? pal.coral : (viz.dispersionPct >= 80 ? pal.emerald : pal.gold);
    ctx.fillStyle = viz.dispersionPct < 55
      ? (pal.light ? "rgba(185,56,36,0.07)" : "rgba(224,108,88,0.09)")
      : (pal.light ? "rgba(15,118,110,0.06)" : "rgba(78,201,176,0.07)");
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(curCx, curCy, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Hatch 4 hexagonal MMR repulsion field
    if (state.cfg.TAIL_FLOOR > 0) {
      ctx.save();
      ctx.strokeStyle = pal.emerald;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.65;
      const hr = Math.max(26, radiusPx * 1.12);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = ((Math.PI * 2) / 6) * i + state.pulsePhase * 0.14;
        const px = curCx + Math.cos(a) * hr;
        const py = curCy + Math.sin(a) * hr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Vector points + smooth interpolation
    const totalTokens = Math.max(1, gen.tokens.length);
    const labeled = [];
    for (let i = 0; i < viz.points.length; i++) {
      const pt = viz.points[i];
      const ep = state.embParticles[pt.word] || { word: pt.word, x: pt.x, y: pt.y, init: false };
      if (!ep.init || reducedMotion) {
        ep.x = pt.x;
        ep.y = pt.y;
        ep.init = true;
      } else {
        ep.x += (pt.x - ep.x) * 0.14;
        ep.y += (pt.y - ep.y) * 0.14;
      }
      state.embParticles[pt.word] = ep;

      const px = mapX(ep.x);
      const py = mapY(ep.y);
      const isAblated = state.ablated.has(pt.word);
      const alive = pt.alive && !isAblated;
      const isRescued = gen.rescued && gen.rescued.has(pt.word);
      const isSel = state.selectedWord === pt.word || state.hoveredWord === pt.word;
      const freq = pt.count / totalTokens;
      const rDot = alive ? Math.max(4, Math.min(12.5, 4 + freq * 64)) : 2.6;

      state.hitTargets.push({ kind: "word", word: pt.word, cx: px, cy: py, r: Math.max(13, rDot + 6) });

      // Projection ray for selected or top collapsed vectors
      if (alive && (isSel || (viz.selfRetrievalSharePct >= 50 && gen.topWords.has(pt.word)))) {
        ctx.save();
        ctx.strokeStyle = isSel ? pal.teal : pal.coral;
        ctx.lineWidth = isSel ? 1.8 : 1;
        ctx.globalAlpha = isSel ? 0.8 : 0.25;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(curCx, curCy);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, isSel ? rDot + 2.5 : rDot, 0, Math.PI * 2);
      if (!alive) {
        ctx.fillStyle = pal.ash;
        ctx.globalAlpha = isAblated ? 0.16 : 0.30;
      } else if (isRescued) {
        ctx.fillStyle = pal.emerald;
        ctx.globalAlpha = 0.96;
      } else if (gen.vocabPct < 30 && gen.topWords.has(pt.word)) {
        ctx.fillStyle = pal.coral;
        ctx.globalAlpha = 0.94;
      } else if (pt.isTail) {
        ctx.fillStyle = pal.teal;
        ctx.globalAlpha = 0.92;
      } else {
        ctx.fillStyle = pal.gold;
        ctx.globalAlpha = 0.92;
      }
      ctx.fill();
      if (isSel || isRescued || state.anchored.has(pt.word)) {
        ctx.strokeStyle = isSel ? pal.ink : pal.emerald;
        ctx.lineWidth = isSel ? 2 : 1.4;
        ctx.stroke();
      }
      ctx.restore();

      const prio = isSel ? 100 : (isRescued ? 65 : (gen.topWords.has(pt.word) ? 55 : (alive && pt.isTail && pt.count >= 2 ? 28 : 0)));
      if (alive && prio > 0) {
        labeled.push({
          word: pt.word,
          x: px,
          y: py - rDot - 9,
          priority: prio,
          isSel,
          isRescued,
          isTail: pt.isTail,
          isCollapsed: gen.vocabPct < 30 && gen.topWords.has(pt.word)
        });
      }
    }

    // Gen 0 Base Centroid (hollow gold diamond)
    ctx.save();
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(baseCx, baseCy - 7);
    ctx.lineTo(baseCx + 7, baseCy);
    ctx.lineTo(baseCx, baseCy + 7);
    ctx.lineTo(baseCx - 7, baseCy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Centroid Drift Vector Arrow (Base -> Current)
    const driftPx = Math.hypot(curCx - baseCx, curCy - baseCy);
    if (driftPx > 4) {
      const ang = Math.atan2(curCy - baseCy, curCx - baseCx);
      ctx.save();
      ctx.strokeStyle = viz.centroidDrift >= 0.2 ? pal.coral : pal.gold;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(baseCx, baseCy);
      ctx.lineTo(curCx, curCy);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(curCx, curCy);
      ctx.lineTo(curCx - Math.cos(ang - 0.45) * 9, curCy - Math.sin(ang - 0.45) * 9);
      ctx.lineTo(curCx - Math.cos(ang + 0.45) * 9, curCy - Math.sin(ang + 0.45) * 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Current Centroid Crosshair
    ctx.save();
    ctx.strokeStyle = viz.selfRetrievalSharePct >= 60 ? pal.coral : pal.emerald;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(curCx - 7, curCy);
    ctx.lineTo(curCx + 7, curCy);
    ctx.moveTo(curCx, curCy - 7);
    ctx.lineTo(curCx, curCy + 7);
    ctx.stroke();
    ctx.restore();

    drawCollisionLabels(w, h, pal, labeled, [
      { x: curCx, y: curCy, w: 32, h: 32 },
      { x: baseCx, y: baseCy, w: 32, h: 32 },
      { x: w * 0.5, y: 24, w: w, h: 40 },
      { x: w * 0.5, y: h - 18, w: w, h: 30 }
    ], narrow ? 7 : 12);

    // Bottom HUD
    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = pal.muted;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const bankLine = narrow
      ? `Bank: ${viz.humanBankCount}H/${viz.selfBankCount}S · R=${viz.clusterRadius.toFixed(2)}`
      : `RAG Bank: ${viz.humanBankCount} human / ${viz.selfBankCount} self  ·  Centroid Drift: ${viz.centroidDrift.toFixed(3)}  ·  Radius: ${viz.clusterRadius.toFixed(3)}`;
    ctx.fillText(bankLine, 14, h - 16);
    ctx.restore();
  }

  // --- SPECIES 3: 8x8 LIVE ATTENTION WEIGHT MATRIX HEATMAP ---
  function drawAttentionHeatmap(w, h, pal, sim, gen) {
    const viz = gen.viz;
    const narrow = w < 540;
    const activeMat = state.attnView === "0"
      ? viz.headMatrices[0]
      : (state.attnView === "1" ? viz.headMatrices[1] : viz.matrix);
    const viewingAblated = viz.ablatedHead !== null && state.attnView === String(viz.ablatedHead);

    let gridX, gridY, gridSize, labelW;
    if (narrow) {
      labelW = 68;
      gridSize = Math.min(w - labelW - 18, h - 122);
      gridX = labelW + Math.floor((w - labelW - 12 - gridSize) * 0.5);
      gridY = 82;
    } else {
      labelW = 86;
      const sidePanelW = 196;
      gridSize = Math.min(h - 92, w - labelW - sidePanelW - 24);
      gridX = labelW + 10;
      gridY = 58 + Math.floor((h - 92 - gridSize) * 0.5);
    }
    const cell = gridSize / 8;

    // Top / Side Telemetry HUD
    ctx.save();
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    if (narrow) {
      ctx.textAlign = "left";
      ctx.fillStyle = viz.sinkConcentrationPct >= 75 ? pal.coral : (viz.sinkConcentrationPct >= 55 ? pal.gold : pal.emerald);
      ctx.fillText(`Sink: ${viz.sinkConcentrationPct}%`, 12, 16);
      ctx.textAlign = "right";
      ctx.fillStyle = pal.teal;
      ctx.fillText(`Attn H: ${viz.attentionEntropy.toFixed(2)}b`, w - 12, 16);
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = pal.muted;
      const headStatus = viz.ablatedHead === null ? "H0+H1 Active" : `Head ${viz.ablatedHead} ABLATED`;
      ctx.fillText(`${headStatus} · ‖QKV‖=${viz.weightNormQKV.toFixed(2)} · L=${viz.trainLoss.toFixed(2)}`, 12, 34);
    } else {
      ctx.textAlign = "left";
      ctx.fillStyle = pal.muted;
      const viewLabel = state.attnView === "combined" ? "COMBINED (2 HEADS)" : `HEAD ${state.attnView} WEIGHTS`;
      ctx.fillText(`8×8 CAUSAL SELF-ATTENTION · ${viewLabel}`, 14, 20);

      // Right-hand telemetry panel
      const rx = gridX + gridSize + 24;
      let ry = gridY + 12;
      const drawStat = (label, val, color) => {
        ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = pal.muted;
        ctx.fillText(label, rx, ry);
        ry += 18;
        ctx.font = "600 15px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = color;
        ctx.fillText(val, rx, ry);
        ry += 28;
      };
      drawStat("SINK CONCENTRATION", `${viz.sinkConcentrationPct}%`, viz.sinkConcentrationPct >= 75 ? pal.coral : (viz.sinkConcentrationPct >= 55 ? pal.gold : pal.emerald));
      drawStat("ATTENTION ENTROPY", `${viz.attentionEntropy.toFixed(3)} bits`, viz.attentionEntropy < 0.8 ? pal.coral : pal.teal);
      drawStat("QKV WEIGHT NORM", `${viz.weightNormQKV.toFixed(3)} (L=${viz.trainLoss.toFixed(2)})`, pal.ink);
      drawStat(
        "HEAD STATUS",
        viz.ablatedHead === null ? "Both Active" : `Head ${viz.ablatedHead} Ablated`,
        viz.ablatedHead === null ? pal.emerald : pal.gold
      );

      // Compact mineral colorbar legend
      const barY = Math.min(gridY + gridSize - 26, ry + 6);
      const barW = Math.min(156, w - rx - 14);
      if (barW > 60) {
        const steps = 24;
        for (let s = 0; s < steps; s++) {
          const frac = s / (steps - 1);
          ctx.fillStyle = attentionCellColor(frac, pal, false);
          ctx.fillRect(rx + (barW / steps) * s, barY, Math.ceil(barW / steps) + 1, 10);
        }
        ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = pal.muted;
        ctx.textAlign = "left";
        ctx.fillText("0.0", rx, barY + 22);
        ctx.textAlign = "center";
        ctx.fillText("0.5", rx + barW * 0.5, barY + 22);
        ctx.textAlign = "right";
        ctx.fillText("1.0", rx + barW, barY + 22);
        ctx.textAlign = "left";
      }
    }
    ctx.restore();

    // Key column labels (top of matrix, >=12px)
    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    for (let j = 0; j < 8; j++) {
      const kx = gridX + j * cell + cell * 0.5;
      const isSinkCol = viz.sinkConcentrationPct >= 70 && j <= 1;
      ctx.fillStyle = isSinkCol ? pal.coral : pal.muted;
      const shortTok = narrow ? `k${j}` : clipLabel(viz.tokens8[j], Math.max(24, cell - 2));
      ctx.fillText(shortTok, kx, gridY - 6);
    }
    ctx.restore();

    // Query row labels (left of matrix, >=12px)
    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 8; i++) {
      const qy = gridY + i * cell + cell * 0.5;
      const isRowSel = state.selectedAttnCell && state.selectedAttnCell.i === i;
      ctx.fillStyle = isRowSel ? pal.gold : pal.ink;
      ctx.fillText(clipLabel(viz.tokens8[i], labelW - 10), gridX - 8, qy);
    }
    ctx.restore();

    // 8x8 Matrix cells
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const x = gridX + j * cell;
        const y = gridY + i * cell;
        if (j > i) {
          // Causal masked upper triangle
          ctx.fillStyle = pal.sidebar;
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = pal.ring;
          ctx.lineWidth = 0.7;
          ctx.strokeRect(x, y, cell, cell);
          ctx.beginPath();
          ctx.moveTo(x + 4, y + cell - 4);
          ctx.lineTo(x + cell - 4, y + 4);
          ctx.globalAlpha = 0.25;
          ctx.stroke();
          ctx.globalAlpha = 1;
          continue;
        }

        const val = activeMat[i][j];
        const isSinkCell = j <= 1 && val >= 0.52;
        const isSel = state.selectedAttnCell && state.selectedAttnCell.i === i && state.selectedAttnCell.j === j;
        const isHov = state.hoveredAttnCell && state.hoveredAttnCell.i === i && state.hoveredAttnCell.j === j;

        state.hitTargets.push({ kind: "attn-cell", i, j, x, y, w: cell, h: cell });

        ctx.fillStyle = attentionCellColor(val, pal, isSinkCell);
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = isSel ? pal.ink : (isHov ? pal.gold : pal.ring);
        ctx.lineWidth = isSel ? 2 : (isHov ? 1.5 : 0.8);
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

        // Numeric cell label (>=12px) when spacious or hovered/selected
        if (cell >= 34 || isSel || isHov) {
          ctx.save();
          ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = val >= 0.44
            ? (pal.light ? "#fcf9f2" : "#0d0f12")
            : pal.ink;
          const txt = val >= 0.995 ? "1.0" : val.toFixed(2).replace(/^0/, "");
          ctx.fillText(txt, x + cell * 0.5, y + cell * 0.5);
          ctx.restore();
        }
      }
    }

    // Attention-Sink bottom bracket under cols 0..1
    if (viz.sinkConcentrationPct >= 70) {
      ctx.save();
      const sy = gridY + gridSize + 8;
      ctx.strokeStyle = pal.coral;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gridX + 2, sy);
      ctx.lineTo(gridX + cell * 2 - 2, sy);
      ctx.stroke();
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = pal.coral;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`SINK (${viz.sinkTokens.join(", ")})`, gridX, sy + 4);
      ctx.restore();
    } else {
      ctx.save();
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = pal.muted;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("Rows = Query · Cols = Key (lower triangle = causal)", gridX, gridY + gridSize + 8);
      ctx.restore();
    }

    if (viewingAblated) {
      ctx.save();
      ctx.fillStyle = pal.light ? "rgba(246,242,233,0.78)" : "rgba(13,15,18,0.78)";
      ctx.fillRect(gridX + 8, gridY + gridSize * 0.42, gridSize - 16, 36);
      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gridX + 8, gridY + gridSize * 0.42, gridSize - 16, 36);
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = pal.gold;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`HEAD ${viz.ablatedHead} ABLATED (ZEROED OUTPUT)`, gridX + gridSize * 0.5, gridY + gridSize * 0.42 + 18);
      ctx.restore();
    }
  }

  function attentionCellColor(val, pal, isSink) {
    const v = Math.max(0, Math.min(1, val));
    if (pal.light) {
      const base = [243, 237, 224];
      const teal = [15, 118, 110];
      const gold = [159, 99, 24];
      const coral = [185, 56, 36];
      if (isSink) return blendRgb(gold, coral, (v - 0.5) * 2);
      if (v < 0.35) return blendRgb(base, teal, v / 0.35);
      return blendRgb(teal, gold, (v - 0.35) / 0.65);
    }
    const base = [19, 22, 28];
    const teal = [78, 201, 176];
    const gold = [217, 155, 67];
    const coral = [224, 108, 88];
    if (isSink) return blendRgb(gold, coral, (v - 0.5) * 2);
    if (v < 0.35) return blendRgb(base, teal, v / 0.35);
    return blendRgb(teal, gold, (v - 0.35) / 0.65);
  }

  // --- SPECIES 4: 6-STEP MASKED TEXT DIFFUSION UNMASKING LATTICE (T=0..5) ---
  function drawTextDiffusion(w, h, pal, sim, gen) {
    const viz = gen.viz;
    const stepIdx = Math.max(0, Math.min(viz.steps.length - 1, state.diffusionStep));
    const stepObj = viz.steps[stepIdx];
    const narrow = w < 460;

    // Top HUD
    ctx.save();
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.ink;
    ctx.fillText(
      narrow ? `DIFFUSION T=${stepIdx}/5 (${stepObj.unmaskedCount}/16)` : `MASKED DIFFUSION · STEP T=${stepIdx}/5 (${stepObj.unmaskedCount}/16 UNMASKED)`,
      14,
      18
    );
    ctx.textAlign = "right";
    ctx.fillStyle = viz.greyBlurPct >= 65 ? pal.coral : (viz.greyBlurPct >= 40 ? pal.gold : pal.emerald);
    ctx.fillText(`Grey-Blur: ${viz.greyBlurPct}%`, w - 14, 18);
    ctx.restore();

    // 6-Step Interactive Timeline Strip (T0..T5)
    const ribY = 36;
    const ribH = 30;
    const ribPad = 14;
    const ribGap = 6;
    const ribW = (w - ribPad * 2 - ribGap * 5) / 6;
    for (let s = 0; s < 6; s++) {
      const rx = ribPad + s * (ribW + ribGap);
      const isCur = s === stepIdx;
      const isDone = s < stepIdx;
      const st = viz.steps[s];
      state.hitTargets.push({ kind: "diff-step", step: s, x: rx, y: ribY, w: ribW, h: ribH });

      ctx.save();
      ctx.fillStyle = isCur
        ? (pal.light ? "rgba(159,99,24,0.16)" : "rgba(217,155,67,0.18)")
        : (isDone ? pal.card : pal.sidebar);
      ctx.strokeStyle = isCur ? pal.gold : (isDone ? pal.teal : pal.ring);
      ctx.lineWidth = isCur ? 1.8 : 1;
      ctx.fillRect(rx, ribY, ribW, ribH);
      ctx.strokeRect(rx, ribY, ribW, ribH);

      ctx.font = isCur ? "600 12px ui-monospace, SFMono-Regular, Menlo, monospace" : "12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = isCur ? pal.gold : (isDone ? pal.ink : pal.muted);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = ribW >= 72 ? `T${s} · ${st.unmaskedCount}/16` : `T${s}`;
      ctx.fillText(label, rx + ribW * 0.5, ribY + ribH * 0.5);
      ctx.restore();
    }

    // 4x4 Confidence Unmasking Lattice (16 token slots)
    const gridX = 14;
    const gridY = 78;
    const gridW = w - 28;
    const gridH = h - gridY - 38;
    const gap = 8;
    const tileW = (gridW - gap * 3) / 4;
    const tileH = (gridH - gap * 3) / 4;

    for (let pos = 0; pos < 16; pos++) {
      const col = pos % 4;
      const row = Math.floor(pos / 4);
      const tx = gridX + col * (tileW + gap);
      const ty = gridY + row * (tileH + gap);

      const tok = stepObj.tokens[pos];
      const conf = stepObj.confidences[pos];
      const isMasked = tok === "[MASK]";
      const isNew = stepObj.newlyUnmasked.indexOf(pos) !== -1;
      const isRescued = !isMasked && gen.rescued && gen.rescued.has(tok);
      const isTail = !isMasked && sim.tailSet.has(tok);
      const isBlurLoop = !isMasked && viz.greyBlurPct >= 65 && gen.topWords.has(tok);
      const isSel = !isMasked && (state.selectedWord === tok || state.hoveredWord === tok);

      state.hitTargets.push({ kind: "diff-tile", pos, word: isMasked ? null : tok, conf, isMasked, x: tx, y: ty, w: tileW, h: tileH });

      ctx.save();
      if (isMasked) {
        ctx.fillStyle = pal.sidebar;
        ctx.fillRect(tx, ty, tileW, tileH);
        ctx.strokeStyle = pal.ring;
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + 0.5, ty + 0.5, tileW - 1, tileH - 1);
        ctx.setLineDash([]);
        ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = pal.muted;
        ctx.globalAlpha = 0.72;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(tileW < 76 ? "MASK" : "[MASK]", tx + tileW * 0.5, ty + tileH * 0.5);
      } else {
        let accent = pal.gold;
        let bgTint = pal.light ? "rgba(159,99,24,0.08)" : "rgba(217,155,67,0.10)";
        if (isRescued) {
          accent = pal.emerald;
          bgTint = pal.light ? "rgba(22,121,72,0.10)" : "rgba(82,201,135,0.13)";
        } else if (isBlurLoop) {
          accent = pal.coral;
          bgTint = pal.light ? "rgba(185,56,36,0.10)" : "rgba(224,108,88,0.13)";
        } else if (isTail) {
          accent = pal.teal;
          bgTint = pal.light ? "rgba(15,118,110,0.09)" : "rgba(78,201,176,0.12)";
        }

        ctx.fillStyle = pal.card;
        ctx.fillRect(tx, ty, tileW, tileH);
        ctx.fillStyle = bgTint;
        ctx.fillRect(tx, ty, tileW, tileH);

        ctx.strokeStyle = isSel ? pal.ink : (isNew ? pal.emerald : accent);
        ctx.lineWidth = isSel ? 2.2 : (isNew ? 1.8 : 1.1);
        ctx.strokeRect(tx + 0.5, ty + 0.5, tileW - 1, tileH - 1);

        // Word label (>=12px)
        ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = isBlurLoop ? pal.coral : (isRescued ? pal.emerald : pal.ink);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const wordY = tileH >= 54 ? ty + tileH * 0.39 : ty + tileH * 0.42;
        ctx.fillText(clipLabel(tok, tileW - 10), tx + tileW * 0.5, wordY);

        // Confidence progress bar + score
        const barPad = 8;
        const barY = ty + tileH - 12;
        const barW = Math.max(10, tileW - barPad * 2);
        ctx.fillStyle = pal.ring;
        ctx.fillRect(tx + barPad, barY, barW, 5);
        ctx.fillStyle = accent;
        ctx.fillRect(tx + barPad, barY, barW * Math.max(0.05, Math.min(1, conf)), 5);

        if (tileH >= 58 && tileW >= 96) {
          ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = isNew ? pal.emerald : pal.muted;
          ctx.textAlign = "center";
          ctx.fillText(isNew ? `NEW · ${Math.round(conf * 100)}%` : `p=${conf.toFixed(2)}`, tx + tileW * 0.5, barY - 10);
        }
      }
      ctx.restore();
    }

    // Bottom status bar
    ctx.save();
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = pal.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const foot = narrow
      ? `Conf: ${stepObj.meanConfidence.toFixed(2)} · Spec: ${viz.contextSpecificityBits.toFixed(2)}b`
      : `Mean Conf: ${stepObj.meanConfidence.toFixed(3)} · Specificity: ${viz.contextSpecificityBits.toFixed(2)} bits · Emerald = newly unmasked`;
    ctx.fillText(clipLabel(foot, w - 28), 14, h - 15);
    ctx.restore();
  }

  // --- SPECIES 5: 6-FEATURE SAE SPECTROGRAM + TITANS SURPRISE WRITE-GATE ---
  function drawSaeTitans(w, h, pal, sim, gen) {
    const viz = gen.viz;
    const narrow = w < 520;
    const featColors = [pal.teal, pal.emerald, pal.gold, pal.brass, pal.cyan, pal.coral];
    const splitY = Math.round(h * 0.65);

    // Top HUD
    ctx.save();
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.ink;
    ctx.fillText(w < 420 ? `TOP-K=${viz.topK} SAE (6)` : (narrow ? `TOP-K=${viz.topK} SAE (6 CONCEPTS)` : `WHITE-BOX TOP-K=${viz.topK} SPARSE AUTOENCODER (6 LATENT CONCEPTS)`), 14, 18);
    ctx.textAlign = "right";
    ctx.fillStyle = viz.clicheScore >= 0.45 ? pal.coral : pal.emerald;
    ctx.fillText(w < 420 ? `Cliché: ${viz.clicheScore.toFixed(2)}` : `Cliché/Echo: ${viz.clicheScore.toFixed(2)}`, w - 14, 18);
    ctx.restore();

    // 6-Feature Activation Spectrogram
    const topY = 34;
    const availH = splitY - topY - 8;
    const rowH = availH / 6;

    for (let i = 0; i < viz.features.length; i++) {
      const f = viz.features[i];
      const ry = topY + i * rowH;
      const isDormant = f.score < 0.04;
      const isSel = state.selectedSaeFeature === i || state.hoveredSaeFeature === i;
      const color = featColors[i] || pal.teal;

      state.hitTargets.push({ kind: "sae-feat", index: i, feature: f, x: 10, y: ry, w: w - 20, h: rowH - 2 });

      ctx.save();
      if (isSel) {
        ctx.fillStyle = pal.light ? "rgba(159,99,24,0.08)" : "rgba(217,155,67,0.10)";
        ctx.fillRect(10, ry, w - 20, rowH - 2);
      }

      if (narrow) {
        // 2-line responsive row for mobile 360px
        ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textBaseline = "top";
        ctx.textAlign = "left";
        ctx.fillStyle = isDormant ? pal.muted : (i === 5 ? pal.coral : pal.ink);
        ctx.fillText(f.name, 14, ry + 2);

        ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "right";
        ctx.fillStyle = isDormant ? pal.muted : color;
        const toks = isDormant ? "DORMANT" : f.topWords.slice(0, 2).join("·");
        ctx.fillText(`${toks} ${f.score.toFixed(2)}`, w - 14, ry + 2);

        const barX = 14;
        const barW = w - 28;
        const barY = ry + rowH - 11;
        ctx.fillStyle = pal.sidebar;
        ctx.fillRect(barX, barY, barW, 7);
        ctx.fillStyle = isDormant ? pal.ash : color;
        ctx.globalAlpha = isDormant ? 0.35 : 0.92;
        ctx.fillRect(barX, barY, barW * Math.max(0.015, Math.min(1, f.score)), 7);
      } else {
        // Crisp 3-column desktop spectrogram row
        const nameW = 114;
        const tokW = Math.min(182, Math.floor(w * 0.28));
        const scoreW = 74;
        const barX = 14 + nameW;
        const barW = Math.max(80, w - barX - scoreW - tokW - 22);
        const midY = ry + rowH * 0.5;

        ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = isDormant ? pal.muted : (i === 5 ? pal.coral : pal.ink);
        ctx.fillText(f.name, 14, midY);

        // Spectrogram track + calibration ticks
        const barH = Math.min(14, Math.max(9, rowH - 14));
        const barY = midY - barH * 0.5;
        ctx.fillStyle = pal.sidebar;
        ctx.fillRect(barX, barY, barW, barH);
        ctx.strokeStyle = pal.ring;
        ctx.lineWidth = 1;
        ctx.strokeRect(barX, barY, barW, barH);
        for (let t = 1; t <= 3; t++) {
          const tx = barX + barW * (t * 0.25);
          ctx.beginPath();
          ctx.moveTo(tx, barY);
          ctx.lineTo(tx, barY + barH);
          ctx.globalAlpha = 0.45;
          ctx.stroke();
        }
        ctx.globalAlpha = isDormant ? 0.35 : 0.92;
        ctx.fillStyle = isDormant ? pal.ash : color;
        ctx.fillRect(barX, barY, barW * Math.max(0.01, Math.min(1, f.score)), barH);
        ctx.globalAlpha = 1;

        // Score + activePct
        ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "right";
        ctx.fillStyle = isDormant ? pal.muted : color;
        ctx.fillText(`${f.score.toFixed(2)}`, barX + barW + 40, midY);
        ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = pal.muted;
        ctx.fillText(`${f.activePct}%`, barX + barW + scoreW, midY);

        // Top words
        ctx.textAlign = "left";
        ctx.fillStyle = isDormant ? pal.muted : pal.ink;
        const wordStr = isDormant ? "DORMANT" : f.topWords.slice(0, 3).join(" · ");
        ctx.fillText(clipLabel(wordStr, tokW - 6), barX + barW + scoreW + 12, midY);
      }
      ctx.restore();
    }

    // Hairline separator between SAE & Titans Gate
    ctx.save();
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(14, splitY);
    ctx.lineTo(w - 14, splitY);
    ctx.stroke();
    ctx.restore();

    // Zone 2: Titans Surprise Write-Gate Gauge
    const gY = splitY + 16;
    ctx.save();
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.gold;
    ctx.fillText(narrow ? "TITANS GATE S(w)=−log₂p" : "TITANS SURPRISE WRITE-GATE · S(w) = −log₂ p(w)", 14, gY);
    ctx.textAlign = "right";
    ctx.fillStyle = viz.meanSurpriseBits >= viz.gateThresholdBits ? pal.emerald : pal.coral;
    ctx.fillText(`Mean: ${viz.meanSurpriseBits.toFixed(2)}b (θ=${viz.gateThresholdBits}b)`, w - 14, gY);

    // Surprise scale bar (0..8 bits)
    const meterX = 14;
    const meterW = w - 28;
    const meterY = gY + 14;
    const meterH = 14;
    const maxBits = 8.0;
    const surpFrac = Math.max(0.02, Math.min(1, viz.meanSurpriseBits / maxBits));
    const thrFrac = Math.max(0.05, Math.min(0.95, viz.gateThresholdBits / maxBits));

    ctx.fillStyle = pal.sidebar;
    ctx.fillRect(meterX, meterY, meterW, meterH);
    ctx.strokeStyle = pal.ring;
    ctx.strokeRect(meterX, meterY, meterW, meterH);
    ctx.fillStyle = viz.meanSurpriseBits >= viz.gateThresholdBits ? pal.emerald : pal.coral;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(meterX, meterY, meterW * surpFrac, meterH);
    ctx.globalAlpha = 1;

    // Gold threshold needle at θ = 5.15 bits
    const thrX = meterX + meterW * thrFrac;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(thrX, meterY - 4);
    ctx.lineTo(thrX, meterY + meterH + 4);
    ctx.stroke();

    // Accept vs Echo-Reject Split Gauge
    const splitBarY = meterY + meterH + 14;
    const splitBarH = 14;
    const accFrac = Math.max(0, Math.min(1, viz.writeGateAcceptPct / 100));
    ctx.fillStyle = pal.emerald;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(meterX, splitBarY, meterW * accFrac, splitBarH);
    ctx.fillStyle = pal.coral;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(meterX + meterW * accFrac, splitBarY, meterW * (1 - accFrac), splitBarH);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = pal.ring;
    ctx.strokeRect(meterX, splitBarY, meterW, splitBarH);

    // Labels beneath split gauge (>=12px)
    const lblY = splitBarY + splitBarH + 13;
    ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = pal.emerald;
    ctx.fillText(`ACCEPT: ${viz.writeGateAcceptPct}%`, meterX, lblY);
    ctx.textAlign = "right";
    ctx.fillStyle = pal.coral;
    ctx.fillText(`ECHO REJECTED: ${viz.echoRejectedPct}%`, meterX + meterW, lblY);
    ctx.restore();
  }

  // Master frame loop
  function drawFrame(now) {
    if (state.mainView !== "studio") return;
    const { w, h } = resizeCanvas();
    const pal = getCanvasPalette();
    const sim = state.sim;
    if (!sim) return;

    if (state.playing && now - state.lastStepAt >= 1500) {
      state.lastStepAt = now;
      setGeneration((state.genIdx + 1) % sim.generations.length, true);
    }

    if (state.diffReplaying && state.speciesId === "text-diffusion" && now - state.diffReplayLastAt >= 420) {
      state.diffReplayLastAt = now;
      if (state.diffusionStep < 5) {
        setDiffusionStep(state.diffusionStep + 1);
      } else {
        state.diffReplaying = false;
      }
    }

    state.pulsePhase = reducedMotion ? 0 : now * 0.0012;
    const gen = sim.generations[state.genIdx];

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);
    state.hitTargets = [];

    if (state.speciesId === "markov") {
      drawMarkov(w, h, pal, sim, gen);
    } else if (state.speciesId === "embedding-rag") {
      drawEmbeddingRag(w, h, pal, sim, gen);
    } else if (state.speciesId === "attention-weights") {
      drawAttentionHeatmap(w, h, pal, sim, gen);
    } else if (state.speciesId === "text-diffusion") {
      drawTextDiffusion(w, h, pal, sim, gen);
    } else {
      drawSaeTitans(w, h, pal, sim, gen);
    }
  }

  function animate(now) {
    drawFrame(now);
    requestAnimationFrame(animate);
  }

  // =========================================================================
  // 4. TUFTE TELEMETRY SPARKLINE, FIG. 1 SPECIES KEYS & FIG. 3 PHASE ATLAS
  // =========================================================================
  function renderTelemetrySvg() {
    const svg = document.getElementById("telemetry-svg");
    const sim = state.sim;
    const base = state.baselineSim;
    if (!sim || !base) return;

    const W = 420, H = 132, pL = 38, pR = 14, pT = 18, pB = 22;
    const plotW = W - pL - pR;
    const plotH = H - pT - pB;
    const xOf = (g) => pL + (g / 10) * plotW;
    const yOf = (pct) => pT + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;
    const poly = (arr, key) => arr.map((d) => `${xOf(d.g).toFixed(1)},${yOf(d[key]).toFixed(1)}`).join(" ");
    const curG = state.genIdx;
    const curPt = sim.generations[curG];

    svg.innerHTML = [
      `<line x1="${pL}" y1="${yOf(100)}" x2="${W - pR}" y2="${yOf(100)}" stroke="var(--border,#242933)" stroke-dasharray="2 3" />`,
      `<line x1="${pL}" y1="${yOf(50)}" x2="${W - pR}" y2="${yOf(50)}" stroke="var(--border,#242933)" stroke-dasharray="2 3" />`,
      `<line x1="${pL}" y1="${yOf(0)}" x2="${W - pR}" y2="${yOf(0)}" stroke="var(--border,#242933)" />`,
      `<text x="${pL - 6}" y="${yOf(100) + 4}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">100</text>`,
      `<text x="${pL - 6}" y="${yOf(50) + 4}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">50</text>`,
      `<text x="${pL - 6}" y="${yOf(0) + 4}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">0%</text>`,
      `<text x="${xOf(0)}" y="${H - 5}" text-anchor="start" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">G0</text>`,
      `<text x="${xOf(5)}" y="${H - 5}" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">G5</text>`,
      `<text x="${xOf(10)}" y="${H - 5}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">G10</text>`,
      `<polyline fill="none" stroke="var(--error,#e06c58)" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.68" points="${poly(base.generations, "vocabPct")}" />`,
      `<polyline fill="none" stroke="var(--accent,#4ec9b0)" stroke-width="2" points="${poly(sim.generations, "tailPct")}" />`,
      `<polyline fill="none" stroke="var(--primary,#d99b43)" stroke-width="2.4" points="${poly(sim.generations, "vocabPct")}" />`,
      `<line x1="${xOf(curG)}" y1="${pT}" x2="${xOf(curG)}" y2="${H - pB}" stroke="var(--foreground,#ece7dd)" stroke-width="1" stroke-dasharray="2 2" opacity="0.5" />`,
      `<circle cx="${xOf(curG)}" cy="${yOf(curPt.vocabPct)}" r="4.5" fill="var(--primary,#d99b43)" />`,
      `<circle cx="${xOf(curG)}" cy="${yOf(curPt.tailPct)}" r="3.8" fill="var(--accent,#4ec9b0)" />`,
      `<text x="${pL + 2}" y="12" font-size="12" fill="var(--primary,#d99b43)" font-family="ui-monospace,monospace">— Vocab %</text>`,
      `<text x="${pL + 92}" y="12" font-size="12" fill="var(--accent,#4ec9b0)" font-family="ui-monospace,monospace">— Rare Tail %</text>`,
      `<text x="${pL + 206}" y="12" font-size="12" fill="var(--error,#e06c58)" font-family="ui-monospace,monospace">-- Base</text>`
    ].join("");
  }

  function renderSpeciesPlateKeys() {
    const keyWrap = document.getElementById("species-plate-keys");
    const rescuePreset = PRESETS.find((p) => p.id === "rescue");

    keyWrap.innerHTML = SPECIES_META.map((sp, idx) => {
      const baseG8 = getBaselineSim(sp.id).generations[8];
      const rescG8 = getPresetSim(sp.id, rescuePreset).generations[8];
      return `
        <button type="button" data-species-plate="${sp.id}" aria-pressed="${state.speciesId === sp.id ? "true" : "false"}" class="phase-key-btn">
          <span class="phase-key-title">${escapeHtml(SPECIES_KEY_LABELS[idx])}</span>
          <span class="phase-key-sub muted-ink tabular-nums">${baseG8.vocabPct}% → ${rescG8.vocabPct}% @ G8</span>
          <span class="phase-key-sub ink-primary">Open in Studio ↗</span>
        </button>
      `;
    }).join("");

    keyWrap.querySelectorAll("[data-species-plate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setSpecies(btn.dataset.speciesPlate, true);
        activateMainView("studio");
        window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
      });
    });
  }

  function renderPhaseAtlasSvgAndKeys() {
    const svg = document.getElementById("phase-atlas-svg");
    const keyWrap = document.getElementById("phase-atlas-keys");
    const W = 688, H = 384, colW = W / 4;
    const parts = [`<rect x="0" y="0" width="${W}" height="${H}" fill="var(--background,#0d0f12)" />`];

    ATLAS_PANELS.forEach((ap, idx) => {
      const preset = PRESETS.find((p) => p.id === ap.presetId);
      const sim = getPresetSim("markov", preset);
      const g8 = sim.generations[8];
      const cx = colW * idx + colW * 0.5;
      const cy = 192;
      const maxR = 62;

      if (idx > 0) {
        parts.push(`<line x1="${colW * idx}" y1="22" x2="${colW * idx}" y2="${H - 22}" stroke="var(--border,#242933)" />`);
      }
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${maxR}" fill="none" stroke="var(--border,#242933)" stroke-dasharray="3 4" />`);

      if (preset.cfg.HUMAN_MIX > 0) {
        for (let r = 0; r < 6; r++) {
          const a = ((Math.PI * 2) / 6) * r;
          parts.push(`<line x1="${(cx + Math.cos(a) * 74).toFixed(1)}" y1="${(cy + Math.sin(a) * 74).toFixed(1)}" x2="${(cx + Math.cos(a) * 58).toFixed(1)}" y2="${(cy + Math.sin(a) * 58).toFixed(1)}" stroke="var(--primary,#d99b43)" stroke-width="1.4" opacity="0.7" />`);
        }
      }
      if (preset.cfg.TAIL_FLOOR > 0) {
        const hex = [];
        for (let hIdx = 0; hIdx < 6; hIdx++) {
          const a = ((Math.PI * 2) / 6) * hIdx - Math.PI / 6;
          hex.push(`${(cx + Math.cos(a) * 70).toFixed(1)},${(cy + Math.sin(a) * 70).toFixed(1)}`);
        }
        parts.push(`<polygon points="${hex.join(" ")}" fill="none" stroke="var(--accent,#4ec9b0)" stroke-width="1.6" />`);
      }

      const total = Math.max(1, g8.tokens.length);
      const n = sim.baseVocab.length;
      for (let i = 0; i < n; i++) {
        const wWord = sim.baseVocab[i];
        const count = g8.counts[wWord] || 0;
        const alive = count > 0;
        const freq = count / total;
        const a = ((Math.PI * 2) / n) * i - Math.PI * 0.5;
        const rad = alive ? maxR * (0.98 - Math.min(freq / 0.14, 1) * 0.72) : maxR * 1.15;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        const rDot = alive ? Math.max(2.6, Math.min(7.5, 2.6 + freq * 36)) : 1.5;
        const fill = !alive
          ? "var(--muted-foreground,#98938a)"
          : (g8.vocabPct < 30 ? "var(--error,#e06c58)" : (sim.tailSet.has(wWord) ? "var(--accent,#4ec9b0)" : "var(--primary,#d99b43)"));
        parts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rDot.toFixed(1)}" fill="${fill}" opacity="${alive ? "0.9" : "0.25"}" />`);
      }

      const labelColor = g8.vocabPct < 30 ? "var(--error,#e06c58)" : (g8.vocabPct >= 60 ? "var(--success,#52c987)" : "var(--primary,#d99b43)");
      parts.push(`<text x="${cx}" y="44" text-anchor="middle" font-size="12" font-weight="600" fill="var(--foreground,#ece7dd)" font-family="ui-monospace,monospace">${ap.shortLabel}</text>`);
      parts.push(`<text x="${cx}" y="${H - 44}" text-anchor="middle" font-size="13" font-weight="600" fill="${labelColor}" font-family="ui-monospace,monospace">${g8.vocabPct}% vocab</text>`);
      parts.push(`<text x="${cx}" y="${H - 24}" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">H=${g8.entropy.toFixed(2)} bits</text>`);
    });

    svg.innerHTML = parts.join("");

    keyWrap.innerHTML = ATLAS_PANELS.map((ap) => `
      <button type="button" data-atlas-load="${ap.presetId}" aria-pressed="${state.activePresetId === ap.presetId ? "true" : "false"}" class="phase-key-btn">
        <span class="phase-key-title">${escapeHtml(ap.shortLabel)}</span>
        <span class="phase-key-sub muted-ink">${escapeHtml(ap.detail)} · Open ↗</span>
      </button>
    `).join("");

    keyWrap.querySelectorAll("[data-atlas-load]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = PRESETS.find((x) => x.id === btn.dataset.atlasLoad);
        if (!preset) return;
        state.ablated.clear();
        state.anchored.clear();
        state.playing = false;
        document.getElementById("btn-play").textContent = "Play";
        applyConfig(preset.cfg, preset.id, 8, false);
        activateMainView("studio");
        window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
        playGenerationChord(state.sim.generations[8]);
        showToast(`Loaded ${preset.title} from Fig. 3 Atlas`);
      });
    });
  }

  // =========================================================================
  // 5. OPT-IN REAL WEIGHTS LAB RECIPES & SOTA DIAGRAM-AS-CODE WORKBENCH
  // =========================================================================
  const RECIPE_A_CODE = `// Tier 1 Opt-In Browser Pretrained Embeddings (Transformers.js v3 + MiniLM)
// Call ONLY inside a user click handler — never on initial page boot!
// First click downloads ~23 MB q8 ONNX + ~4 MB WASM (cached in Cache API).
export async function loadPretrainedEmbedder(onProgress) {
  const { pipeline } = await import(
    "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3"
  );
  const extractor = await pipeline(
    "feature-extraction",
    "Xenova/all-MiniLM-L6-v2",
    {
      dtype: "q8", // 384-D unit vectors trained on >1B pairs
      progress_callback: (evt) => {
        if (evt.status === "progress" && typeof onProgress === "function") {
          onProgress(Math.round(evt.progress));
        }
      }
    }
  );

  return async function embedChunks(texts) {
    const tensor = await extractor(texts, { pooling: "mean", normalize: true });
    return tensor.tolist(); // Array<Array<number>> of shape [N, 384]
  };
}

export function cosineSimilarity(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(-1, Math.min(1, dot));
}`;

  const RECIPE_B_CODE = `# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = [
#   "marimo>=0.26.0",
#   "torch>=2.5.0",
#   "transformer-lens>=2.15.0,<4.0.0",
#   "sae-lens>=6.54.0",
# ]
# ///
# Launch locally on loopback ONLY (zero public port exposure):
#   uv run marimo edit --host 127.0.0.1 --port 2718 ouroboros_real_weights.py

import marimo

app = marimo.App(width="medium")


@app.cell
def load_gemma_scope_2():
    import torch
    from sae_lens import SAE, HookedSAETransformer

    device = "mps" if torch.backends.mps.is_available() else ("cuda" if torch.cuda.is_available() else "cpu")
    model = HookedSAETransformer.from_pretrained("gemma-3-1b-it", device=device, dtype=torch.bfloat16)
    sae, _, _ = SAE.from_pretrained(
        release="gemma-scope-2-1b-it-res",
        sae_id="layer_12/width_16k/canonical",
        device=device,
    )
    return device, model, sae, torch


@app.cell
def compare_human_vs_collapsed(model, sae, torch):
    prompts = {
        "gen0_human": "ancient pond silent water where the emerald frog leaps into stillness",
        "gen8_collapse": "silent water silent water through silent water across silent water",
    }
    rows = []
    for label, text in prompts.items():
        with torch.no_grad():
            _, cache = model.run_with_cache(text, names_filter=[sae.cfg.hook_name])
            feat_acts = sae.encode(cache[sae.cfg.hook_name][0])
            l0_active = float((feat_acts > 0).float().sum(dim=-1).mean().item())
            top_vals, top_ids = feat_acts.mean(dim=0).topk(5)
            rows.append({
                "regime": label,
                "mean_L0_active_features": round(l0_active, 2),
                "top5_feature_ids": top_ids.tolist(),
                "top5_activations": [round(float(v), 3) for v in top_vals.tolist()],
            })
    return (rows,)`;

  const DIAGRAM_SPECS = {
    d2: {
      filename: "ouroboros_5species.d2",
      cli: "d2 --layout=tala --theme=200 ouroboros_5species.d2 ouroboros_5species.svg",
      tag: "D2 0.10.0 · Open-Source TALA",
      mime: "text/plain;charset=utf-8",
      code: `# Ouroboros Glass-Box Studio — 5-Species Architecture (D2 0.10.0 TALA)
# Compile: d2 --layout=tala --theme=200 ouroboros_5species.d2 ouroboros_5species.svg

direction: right

corpus: "Gen 0 Human Seed\\n(Basho | America | Cosmos)" {
  shape: document
}

engine: "5-Species Real-Math Core (Seed 2026)\\nMarkov | 16-D RAG | 2-Head Attn | Diffusion | SAE+Titans" {
  shape: rectangle
}

prism: "Escape Hatch 4\\nGlass-Box Tail / MMR / Surprise Gate" {
  shape: hexagon
}

anchor: "Escape Hatch 2\\nHuman Provenance Mix (HUMAN_MIX)" {
  shape: cylinder
}

stage: "60fps Studio Canvas\\nProbe · Head Ablation · p5 · Mimi TSV" {
  shape: oval
}

corpus -> engine: "tokenize()"
engine -> prism: "monitor tail / sink / blur / cliché"
prism -> engine: "rescue endangered concepts"
anchor -> engine: "inject 25% authentic human spans"
engine -> engine: "recursive autophagy (Gen g -> g+1)"
engine -> stage: "real viz payload + metrics"`
    },
    mermaid: {
      filename: "ouroboros_5species.mmd",
      cli: "mise exec -- mmdc -i ouroboros_5species.mmd -o ouroboros_5species.svg",
      tag: "Mermaid 12.2.0 · ELK Renderer",
      mime: "text/plain;charset=utf-8",
      code: `---
config:
  layout: elk
  theme: dark
---
flowchart LR
  H["Gen 0 Human Seed<br/>Basho / America / Cosmos"] --> E["5-Species Real-Math Engine<br/>Markov · RAG · Attn · Diffusion · SAE"]
  E -->|"Recursive Autophagy (Gen g -> g+1)"| E
  G{"Escape Hatch 4:<br/>Glass-Box Tail / Surprise Gate"} -->|"Refract Rare Tail Pre-Commit"| E
  E --> G
  P[("Escape Hatch 2:<br/>Fresh Human Anchor 25%")] --> E
  E --> V["60fps Interactive Stage<br/>Circuit Probe · Head Ablation · TSV"]`
    },
    typst: {
      filename: "ouroboros_handout.typ",
      cli: "typst compile --root . ouroboros_handout.typ ouroboros_handout.pdf",
      tag: "Typst 0.15.1 + @preview/cetz:0.5.2",
      mime: "text/plain;charset=utf-8",
      code: `// Ouroboros Glass-Box Studio — Printable ITP Handout (study-harness)
// Inherits Charter / Palatino / Menlo from /typst/handout.typ (0 font warnings)
#import "/typst/handout.typ": *
#import "@preview/cetz:0.5.2"

#show: handout.with(
  title: [Ouroboros Glass-Box Studio — 5 Model Species],
  subtitle: [Recursive Model Collapse vs. Escape Hatches 2 + 4 (ICM Week 13)],
)

#figure(
  cetz.canvas({
    import cetz.draw: *
    circle((0, 0), radius: 2.2, stroke: (dash: "dashed", paint: gray))
    circle((0, 0), radius: 0.85, stroke: rgb("#e06c58"))
    // Hexagonal Glass-Box Interpretability Prism (Hatch 4)
    polygon((0, 0), 6, radius: 2.55, stroke: rgb("#4ec9b0") + 1.2pt)
    content((0, 0), [*13% -> 85%*])
    content((0, 2.95), [5 Species: Markov · RAG · Attention · Diffusion · SAE+Titans])
  }),
  caption: [Fig. 1 — Concentric collapse core vs. hexagonal Glass-Box Prism.]
)`
    },
    svg: {
      filename: "ouroboros_5species.svg",
      cli: "Inline zero-dependency semantic SVG (Darkroom + Warm Paper)",
      tag: "Native Vector · 12px Floor",
      mime: "image/svg+xml;charset=utf-8",
      code: ""
    }
  };

  function buildArchitectureSvgMarkup() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 326">
  <rect x="0" y="0" width="600" height="326" fill="var(--background,#0d0f12)" />
  <defs>
    <marker id="arr-ouro" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--muted-foreground,#98938a)" />
    </marker>
    <marker id="arr-teal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent,#4ec9b0)" />
    </marker>
    <marker id="arr-gold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--primary,#d99b43)" />
    </marker>
  </defs>
  <!-- Node 1: Gen 0 Human Seed -->
  <rect x="16" y="48" width="136" height="64" rx="6" fill="var(--card,#13161c)" stroke="var(--primary,#d99b43)" stroke-width="1.5" />
  <text x="84" y="73" text-anchor="middle" font-size="12" font-weight="600" fill="var(--foreground,#ece7dd)" font-family="ui-monospace,monospace">Gen 0 Seed</text>
  <text x="84" y="93" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">Basho · America</text>
  <!-- Node 2: 5-Species Real-Math Core -->
  <rect x="202" y="48" width="196" height="64" rx="6" fill="var(--card,#13161c)" stroke="var(--error,#e06c58)" stroke-width="1.6" />
  <text x="300" y="73" text-anchor="middle" font-size="12" font-weight="600" fill="var(--foreground,#ece7dd)" font-family="ui-monospace,monospace">5-Species Core</text>
  <text x="300" y="93" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">Mkv·RAG·Attn·Diff·SAE</text>
  <!-- Autophagy Self-Loop -->
  <path d="M 346 48 C 346 22, 254 22, 254 44" fill="none" stroke="var(--error,#e06c58)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#arr-ouro)" />
  <text x="300" y="15" text-anchor="middle" font-size="12" fill="var(--error,#e06c58)" font-family="ui-monospace,monospace">Autophagy g -> g+1</text>
  <!-- Node 3: Live Studio & Exports -->
  <rect x="448" y="48" width="136" height="64" rx="6" fill="var(--card,#13161c)" stroke="var(--border,#2a303c)" stroke-width="1.5" />
  <text x="516" y="73" text-anchor="middle" font-size="12" font-weight="600" fill="var(--foreground,#ece7dd)" font-family="ui-monospace,monospace">Studio Output</text>
  <text x="516" y="93" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">Canvas · p5 · TSV</text>
  <!-- Hatch 2: Human Provenance Anchor -->
  <rect x="42" y="224" width="204" height="66" rx="6" fill="var(--card,#13161c)" stroke="var(--primary,#d99b43)" stroke-width="1.6" />
  <text x="144" y="250" text-anchor="middle" font-size="12" font-weight="600" fill="var(--primary,#d99b43)" font-family="ui-monospace,monospace">Hatch 2 · Provenance</text>
  <text x="144" y="270" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">HUMAN_MIX = 0.25</text>
  <!-- Hatch 4: Glass-Box Prism Gate -->
  <polygon points="344,257 374,222 526,222 556,257 526,292 374,292" fill="var(--card,#13161c)" stroke="var(--accent,#4ec9b0)" stroke-width="1.8" />
  <text x="450" y="252" text-anchor="middle" font-size="12" font-weight="600" fill="var(--accent,#4ec9b0)" font-family="ui-monospace,monospace">Hatch 4 · Glass-Box</text>
  <text x="450" y="272" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#98938a)" font-family="ui-monospace,monospace">TAIL_FLOOR = 0.15</text>
  <!-- Connecting Arrows (zero overlaps with labels) -->
  <line x1="152" y1="80" x2="198" y2="80" stroke="var(--muted-foreground,#98938a)" stroke-width="1.6" marker-end="url(#arr-ouro)" />
  <line x1="398" y1="80" x2="444" y2="80" stroke="var(--muted-foreground,#98938a)" stroke-width="1.6" marker-end="url(#arr-ouro)" />
  <path d="M 166 224 L 254 116" fill="none" stroke="var(--primary,#d99b43)" stroke-width="1.7" marker-end="url(#arr-gold)" />
  <path d="M 326 112 L 414 218" fill="none" stroke="var(--accent,#4ec9b0)" stroke-width="1.6" stroke-dasharray="4 3" marker-end="url(#arr-teal)" />
  <path d="M 456 222 L 364 116" fill="none" stroke="var(--success,#52c987)" stroke-width="1.7" marker-end="url(#arr-teal)" />
  <text x="128" y="170" text-anchor="middle" font-size="12" fill="var(--primary,#d99b43)" font-family="ui-monospace,monospace">+25% human</text>
  <text x="498" y="170" text-anchor="middle" font-size="12" fill="var(--success,#52c987)" font-family="ui-monospace,monospace">rescue tail</text>
</svg>`;
  }

  function renderDiagramWorkbench() {
    const eng = state.activeDiagramEngine;
    const spec = DIAGRAM_SPECS[eng] || DIAGRAM_SPECS.d2;
    const svgMarkup = buildArchitectureSvgMarkup();
    DIAGRAM_SPECS.svg.code = svgMarkup;

    document.getElementById("diag-preview-svg").innerHTML = svgMarkup.replace(/^<svg[^>]*>|<\/svg>$/g, "");
    document.getElementById("diag-cli-cmd").textContent = spec.cli;
    document.getElementById("diag-filename").textContent = spec.filename;
    document.getElementById("diag-meta-tag").textContent = spec.tag;
    document.getElementById("diag-code-view").textContent = spec.code;

    document.querySelectorAll("[data-diag-engine]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.diagEngine === eng ? "true" : "false");
    });
  }

  // =========================================================================
  // 6. SPOKEN CLASS CUES, LIVE POEM, PROBE, DASHBOARD, PLAYBOOK, P5 & MIMI
  // =========================================================================
  function buildSpokenCue(speciesId, preset, sim) {
    const g8 = sim.generations[8];
    if (speciesId === "markov" && preset) return preset.cue;
    const meta = getSpeciesMeta(speciesId);
    const baseG8 = getBaselineSim(speciesId).generations[8];
    const k = formatSpeciesKeyMetric(speciesId, g8);

    if (speciesId === "embedding-rag") {
      return `${meta.shortName} (ZERO weight updates): Gen 8 keeps ${g8.vocabPct}% vocab (${g8.tailPct}% rare tail) vs ${baseG8.vocabPct}% collapsed baseline. ${k.label}: ${k.value} — proving Self-Authored RAG echo collapses frozen embeddings unless provenance or MMR novelty gating intervenes.`;
    }
    if (speciesId === "attention-weights") {
      const ablNote = state.ablatedHead !== null ? ` Head ${state.ablatedHead} is currently ablated.` : " Try clicking Ablate Head 0 or Head 1 below the canvas.";
      return `${meta.shortName} (real SGD on W_Q/W_K/W_V): Gen 8 keeps ${g8.vocabPct}% vocab (${g8.tailPct}% tail) vs ${baseG8.vocabPct}% baseline. ${k.label}: ${k.value}.${ablNote}`;
    }
    if (speciesId === "text-diffusion") {
      return `${meta.shortName} (T=6 masked unmasking): Gen 8 retains ${g8.vocabPct}% vocab vs ${baseG8.vocabPct}% baseline, with ${k.label}: ${k.value}. Scrub T=0..5 to watch how collapse turns iterative denoising into mode-averaged grey blur.`;
    }
    if (speciesId === "sae-titans") {
      const lead = g8.viz.features.slice(0, 5).sort((a, b) => b.score - a.score)[0];
      return `${meta.shortName} (6-concept SAE + Titans S(w)=-log2 p(w)): Gen 8 retains ${g8.vocabPct}% vocab vs ${baseG8.vocabPct}% baseline. ${k.label}: ${k.value}; top semantic concept: ${lead ? lead.name : "N/A"}.`;
    }
    return `Custom live config (${OM.diffSummary(state.cfg)}): Gen 8 retains ${g8.vocabPct}% vocabulary and ${g8.tailPct}% rare tail (${g8.entropy.toFixed(2)} bits).`;
  }

  function renderLivePoem(gen) {
    const el = document.getElementById("live-poem");
    const label = document.getElementById("poem-gen-label");
    const meta = getSpeciesMeta(state.speciesId);
    label.textContent = gen.g === 0
      ? `Gen 0 · Authentic Human Seed (${meta.shortName})`
      : `Gen ${gen.g} · ${meta.shortName} Recursive Output`;

    const html = gen.sampleTokens.map((w) => {
      const safe = escapeHtml(w);
      if (gen.rescued && gen.rescued.has(w)) return `<span class="poem-rescued">${safe}</span>`;
      if (gen.vocabPct < 35 && gen.topWords.has(w)) return `<span class="poem-loop">${safe}</span>`;
      if (state.sim.tailSet.has(w)) return `<span class="poem-rare">${safe}</span>`;
      return safe;
    }).join(" ");
    el.innerHTML = `&ldquo;${html}&hellip;&rdquo;`;
  }

  function renderCircuitProbe() {
    const wordEl = document.getElementById("probe-word");
    const metaEl = document.getElementById("probe-meta");
    const actEl = document.getElementById("probe-actions");
    const transEl = document.getElementById("probe-transitions");
    const btnAbl = document.getElementById("btn-ablate-word");
    const btnAnc = document.getElementById("btn-anchor-word");
    const gen = state.sim.generations[state.genIdx];

    // Special case: Attention cell inspected
    if (state.speciesId === "attention-weights" && state.selectedAttnCell) {
      const { i, j } = state.selectedAttnCell;
      const v = gen.viz;
      const qTok = v.tokens8[i];
      const kTok = v.tokens8[j];
      const comb = v.matrix[i][j];
      const h0 = v.headMatrices[0][i][j];
      const h1 = v.headMatrices[1][i][j];
      state.selectedWord = kTok;
      wordEl.textContent = `Q[${i}] "${qTok}" -> K[${j}] "${kTok}"`;
      metaEl.textContent = `[Combined ${(comb * 100).toFixed(1)}% · H0 ${(h0 * 100).toFixed(1)}% · H1 ${(h1 * 100).toFixed(1)}%]`;
      actEl.classList.remove("hidden");
      btnAbl.textContent = state.ablated.has(kTok) ? `Restore "${kTok}"` : `Ablate "${kTok}"`;
      btnAnc.textContent = state.anchored.has(kTok) ? `Unpin "${kTok}"` : `Anchor "${kTok}"`;
      transEl.textContent = `Causal attention weight from query token "${qTok}" to key token "${kTok}". Sink tokens: ${v.sinkTokens.join(", ")} (${v.sinkConcentrationPct}% mass).`;
      return;
    }

    // Special case: SAE feature inspected without a specific word
    if (state.speciesId === "sae-titans" && state.selectedSaeFeature !== null && !state.selectedWord) {
      const f = gen.viz.features[state.selectedSaeFeature];
      wordEl.textContent = `Latent #${state.selectedSaeFeature + 1}: ${f.name}`;
      metaEl.textContent = `[score ${f.score.toFixed(3)} · active ${f.activePct}% · share ${Math.round(f.relativeShare * 100)}%]`;
      actEl.classList.add("hidden");
      transEl.textContent = f.topWords.length
        ? `Top activating tokens: ${f.topWords.join(" · ")}. Titans write-gate accepts ${gen.viz.writeGateAcceptPct}% of tokens above ${gen.viz.gateThresholdBits} bits surprise.`
        : `This SAE concept is dormant at Gen ${gen.g} (semantic feature death). Turn on HUMAN_MIX or TAIL_FLOOR to restore it.`;
      return;
    }

    const w = state.selectedWord;
    if (!w || !state.sim || !state.sim.baseCounts[w]) {
      wordEl.textContent = state.speciesId === "attention-weights" ? "click any 8×8 cell" : "click canvas element";
      metaEl.textContent = "";
      actEl.classList.add("hidden");
      transEl.textContent = SPECIES_HINTS[state.speciesId] + " — or silence (Ablate) / pin (Anchor) any token live.";
      return;
    }

    const baseC = state.sim.baseCounts[w] || 0;
    const curC = gen.counts[w] || 0;
    const tier = state.sim.tailSet.has(w) ? "RARE TAIL" : "CORE HEAD";
    const isAbl = state.ablated.has(w);
    const isAnc = state.anchored.has(w);

    wordEl.textContent = `"${w}"`;
    metaEl.textContent = `[${tier} · G0:${baseC} -> G${gen.g}:${isAbl ? "ABLATED" : curC}]`;
    actEl.classList.remove("hidden");
    btnAbl.textContent = isAbl ? "Restore Word" : "Ablate (Silence)";
    btnAnc.textContent = isAnc ? "Unpin Anchor" : "Anchor (Pin)";

    if (isAbl) {
      transEl.textContent = `"${w}" is silenced (ablated) across all recursive generations. Click Restore Word to bring it back.`;
      return;
    }

    if (state.speciesId === "embedding-rag") {
      const pt = gen.viz.points.find((p) => p.word === w);
      const cosStr = pt ? `PCA (${pt.x.toFixed(2)}, ${pt.y.toFixed(2)}) · cos(centroid) = ${pt.cosToCentroid.toFixed(3)}` : "";
      transEl.textContent = curC > 0
        ? `${cosStr}  |  RAG Bank: ${gen.viz.humanBankCount} human / ${gen.viz.selfBankCount} self chunks (Self-RAG Share ${gen.viz.selfRetrievalSharePct}%).`
        : `"${w}" dropped out of retrieved RAG generations by Gen ${gen.g}. ${cosStr}. Click Anchor (Pin) to hold it in orbit.`;
      return;
    }

    if (state.speciesId === "text-diffusion") {
      const st = gen.viz.steps[state.diffusionStep];
      const idx = st.tokens.indexOf(w);
      const confInfo = idx >= 0 ? `Slot #${idx + 1} unmasked at conf=${st.confidences[idx].toFixed(3)}` : `Not in current 16-slot sample at T=${state.diffusionStep}`;
      transEl.textContent = `${confInfo}  |  Grey-Blur: ${gen.viz.greyBlurPct}% · Context Specificity: ${gen.viz.contextSpecificityBits.toFixed(2)} bits.`;
      return;
    }

    if (state.speciesId === "sae-titans") {
      const pCur = curC / Math.max(1, gen.tokens.length);
      const surp = pCur > 0 ? (-Math.log2(pCur)).toFixed(2) : "∞";
      const gatePass = pCur > 0 && (-Math.log2(pCur)) >= gen.viz.gateThresholdBits ? "ACCEPTED by Titans gate" : "REJECTED as repetitive echo";
      transEl.textContent = `Token surprise S("${w}") = ${surp} bits (threshold θ = ${gen.viz.gateThresholdBits} bits -> ${gatePass}).`;
      return;
    }

    const dist = gen.uni[w];
    if (!dist) {
      transEl.textContent = `"${w}" went extinct before Gen ${gen.g} (0 outgoing transitions left). Click Anchor (Pin) or turn on TAIL_FLOOR to rescue it.`;
      return;
    }
    const entries = Object.keys(dist).map((k) => ({ k, c: dist[k] })).sort((a, b) => b.c - a.c).slice(0, 6);
    const total = entries.reduce((acc, x) => acc + x.c, 0) || 1;
    transEl.textContent = "Outgoing transitions: " + entries.map((e) => `${w} -> ${e.k} (${Math.round((e.c / total) * 100)}%)`).join("   |   ");
  }

  function syncSpeciesControlsVisibility() {
    const bar = document.getElementById("species-controls-bar");
    const cAttn = document.getElementById("ctrl-attention");
    const cDiff = document.getElementById("ctrl-diffusion");
    const cRag = document.getElementById("ctrl-rag");
    const cSae = document.getElementById("ctrl-sae");

    cAttn.classList.add("hidden");
    cDiff.classList.add("hidden");
    cRag.classList.add("hidden");
    cSae.classList.add("hidden");

    if (state.speciesId === "markov") {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");
    if (state.speciesId === "attention-weights") cAttn.classList.remove("hidden");
    else if (state.speciesId === "text-diffusion") cDiff.classList.remove("hidden");
    else if (state.speciesId === "embedding-rag") cRag.classList.remove("hidden");
    else if (state.speciesId === "sae-titans") cSae.classList.remove("hidden");
  }

  const SPECIES_SHORT_MODE = {
    "markov": "Tail Extinction",
    "embedding-rag": "0-Weight Echo",
    "attention-weights": "Attention Sink",
    "text-diffusion": "Grey-Blur",
    "sae-titans": "Surprise Gate"
  };

  function syncMiniLMControls(gen) {
    const summaryEl = document.getElementById("rag-bank-summary");
    const loadBtn = document.getElementById("btn-load-minilm");
    const toggleBtn = document.getElementById("btn-toggle-minilm");
    if (!summaryEl || !loadBtn || !toggleBtn) return;

    const hasCached = Boolean(state.minilmCache[state.cfg.CORPUS]);
    const usingLive = Boolean(state.usePretrainedEmb && hasCached);
    const shortSrc = usingLive ? "384-D MiniLM (Pretrained)" : "16-D Built-in (0 MB)";
    const bankText = gen && gen.viz
      ? `Bank ${gen.viz.humanBankCount}H/${gen.viz.selfBankCount}S`
      : "";

    summaryEl.textContent = `${shortSrc} · ${bankText}`;

    if (state.minilmLoading) {
      loadBtn.disabled = true;
      loadBtn.classList.remove("hidden");
      toggleBtn.classList.add("hidden");
      return;
    }

    loadBtn.disabled = false;
    if (hasCached) {
      loadBtn.classList.add("hidden");
      toggleBtn.classList.remove("hidden");
      toggleBtn.textContent = usingLive ? "Switch to 16-D Built-in" : "Switch to 384-D MiniLM";
      toggleBtn.setAttribute("aria-pressed", usingLive ? "true" : "false");
    } else if (state.minilmExtractor) {
      loadBtn.classList.remove("hidden");
      loadBtn.textContent = `Embed ${state.cfg.CORPUS.toUpperCase()} (384-D)`;
      toggleBtn.classList.add("hidden");
    } else {
      loadBtn.classList.remove("hidden");
      loadBtn.textContent = "Load Pretrained MiniLM (384-D)";
      toggleBtn.classList.add("hidden");
    }
  }

  function updateDashboard() {
    const sim = state.sim;
    const base = state.baselineSim;
    const gen = sim.generations[state.genIdx];
    const baseGen = base.generations[state.genIdx];
    const meta = getSpeciesMeta(state.speciesId);
    const spMetric = formatSpeciesKeyMetric(state.speciesId, gen);

    document.getElementById("active-species-banner").textContent = `${meta.index}/5 · ${meta.shortName}`;
    document.getElementById("species-collapse-subtitle").textContent = SPECIES_SHORT_MODE[state.speciesId] || meta.collapseMode;
    const spBadge = document.getElementById("stage-species-metric");
    spBadge.textContent = `${spMetric.label}: ${spMetric.value}`;
    spBadge.className = `tabular-nums ${spMetric.bad ? "tag-collapse" : "tag-rescue"}`;

    document.getElementById("stage-gen-badge").textContent = `GEN ${gen.g}/10`;
    document.getElementById("stage-corpus-badge").textContent = state.cfg.CORPUS.toUpperCase();
    const hintEl = document.getElementById("stage-hint");
    if (hintEl) hintEl.textContent = SPECIES_HINTS[state.speciesId];
    document.getElementById("gen-slider").value = String(gen.g);
    document.getElementById("gen-slider-val").textContent = `G${gen.g}`;

    const badges = [];
    if (state.cfg.HUMAN_MIX > 0) badges.push(`<span class="tag-data">H2: Human ${Math.round(state.cfg.HUMAN_MIX * 100)}%</span>`);
    if (state.cfg.ORDER === 2) badges.push(`<span class="tag-logic">Order-2</span>`);
    if (state.cfg.TEMP >= 0.9) badges.push(`<span class="tag-logic">Temp ${state.cfg.TEMP.toFixed(2)}</span>`);
    if (state.cfg.TAIL_FLOOR > 0) badges.push(`<span class="tag-rescue">H4: Prism ${Math.round(state.cfg.TAIL_FLOOR * 100)}%</span>`);
    if (state.speciesId === "attention-weights" && state.ablatedHead !== null) {
      badges.push(`<span class="tag-collapse">Head ${state.ablatedHead} Ablated</span>`);
    }
    if (state.speciesId === "embedding-rag" && state.usePretrainedEmb && state.minilmCache[state.cfg.CORPUS]) {
      badges.push(`<span class="tag-logic">384-D MiniLM</span>`);
    }
    document.getElementById("stage-hatch-badges").innerHTML = badges.join(" · ");

    const g8 = sim.generations[8];
    const st = document.getElementById("regime-status");
    if (g8.vocabPct >= 55) {
      st.className = "tag-rescue";
      st.textContent = `GROUNDED SURVIVAL · ${g8.vocabPct}% @ G8`;
    } else if (g8.vocabPct >= 25) {
      st.className = "tag-data";
      st.textContent = `DELAYED DECAY · ${g8.vocabPct}% @ G8`;
    } else {
      st.className = "tag-collapse";
      st.textContent = `COLLAPSE ATTRACTOR · ${g8.vocabPct}% @ G8`;
    }

    document.getElementById("telemetry-heading").textContent = `Autophagy Curve · ${meta.shortName}`;
    document.getElementById("kpi-vocab").textContent = `${gen.vocabPct}%`;
    const vDiff = gen.vocabPct - baseGen.vocabPct;
    document.getElementById("kpi-vocab-delta").textContent = `${vDiff >= 0 ? "+" : ""}${vDiff}pt vs base`;
    document.getElementById("kpi-tail").textContent = `${gen.tailPct}%`;
    const tDiff = gen.tailPct - baseGen.tailPct;
    document.getElementById("kpi-tail-delta").textContent = `${tDiff >= 0 ? "+" : ""}${tDiff}pt vs base`;
    document.getElementById("kpi-entropy").textContent = gen.entropy.toFixed(2);
    document.getElementById("kpi-entropy-delta").textContent = `bits · G${gen.g}`;

    document.getElementById("species-kpi-label").textContent = `${meta.shortName} · ${spMetric.label}`;
    const spKpiVal = document.getElementById("species-kpi-val");
    spKpiVal.textContent = spMetric.value;
    spKpiVal.className = `tabular-nums ${spMetric.bad ? "tag-collapse" : "tag-rescue"}`;

    if (state.speciesId === "embedding-rag") {
      syncMiniLMControls(gen);
    } else if (state.speciesId === "sae-titans") {
      document.getElementById("sae-gate-summary").textContent =
        `Top-K=${gen.viz.topK} SAE (6 Concepts) · Titans Gate θ=${gen.viz.gateThresholdBits}b · Accept ${gen.viz.writeGateAcceptPct}%`;
    }

    document.getElementById("code-diff-pill").textContent = OM.diffSummary(state.cfg);
    renderLivePoem(gen);
    renderCircuitProbe();
    renderTelemetrySvg();
  }

  function setGeneration(idx, playSound) {
    state.genIdx = Math.max(0, Math.min(10, idx));
    updateDashboard();
    if (playSound) playGenerationChord(state.sim.generations[state.genIdx]);
  }

  function setDiffusionStep(step) {
    state.diffusionStep = Math.max(0, Math.min(5, step));
    document.getElementById("diff-slider").value = String(state.diffusionStep);
    document.getElementById("diff-slider-val").textContent = `T${state.diffusionStep}`;
    document.querySelectorAll("[data-diff-step]").forEach((btn) => {
      btn.setAttribute("aria-pressed", Number(btn.dataset.diffStep) === state.diffusionStep ? "true" : "false");
    });
    renderCircuitProbe();
  }

  function getActiveCustomEmbeddings() {
    if (state.speciesId !== "embedding-rag" || !state.usePretrainedEmb) return null;
    return state.minilmCache[state.cfg.CORPUS] || null;
  }

  function rerunCurrentSpecies() {
    const activeEmb = getActiveCustomEmbeddings();
    const baseEmb = (state.speciesId === "embedding-rag" && state.usePretrainedEmb)
      ? (state.minilmCache[BASELINE_CFG.CORPUS] || null)
      : null;
    state.baselineSim = getBaselineSim(state.speciesId, baseEmb);
    state.sim = OM.runSpecies(state.speciesId, state.cfg, {
      ablatedSet: state.ablated,
      anchoredSet: state.anchored,
      ablatedHead: state.speciesId === "attention-weights" ? state.ablatedHead : null,
      customEmbeddings: activeEmb
    });
    initParticles(state.sim);
  }

  function setSpecies(speciesId, announce) {
    if (!OM.SPECIES_IDS.includes(speciesId)) return;
    state.speciesId = speciesId;
    state.selectedAttnCell = null;
    state.hoveredAttnCell = null;
    state.selectedSaeFeature = null;
    state.hoveredSaeFeature = null;
    state.diffReplaying = false;

    document.querySelectorAll("[data-species]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.species === speciesId ? "true" : "false");
    });
    document.querySelectorAll("[data-species-plate]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.speciesPlate === speciesId ? "true" : "false");
    });

    rerunCurrentSpecies();
    syncSpeciesControlsVisibility();

    const preset = PRESETS.find((p) => p.id === state.activePresetId);
    document.getElementById("demo-cue").textContent = buildSpokenCue(state.speciesId, preset, state.sim);

    updateDashboard();
    renderEditsPlaybook();
    renderMimiTable();
    if (announce) {
      const meta = getSpeciesMeta(speciesId);
      showToast(`Switched to Species ${SPECIES_ROMAN[meta.index - 1]}: ${meta.shortName}`);
    }
  }

  function applyConfig(nextCfg, presetId, targetGen, logCustom) {
    state.cfg = OM.normalizeConfig(nextCfg);
    state.activePresetId = presetId || null;
    rerunCurrentSpecies();

    document.getElementById("live-code-editor").value = OM.formatConfigCode(state.cfg);
    document.getElementById("code-feedback").textContent = "Parsed 5/5 · Seed 2026";

    const preset = PRESETS.find((p) => p.id === presetId);
    document.querySelectorAll("[data-preset-chip]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.presetChip === presetId ? "true" : "false");
    });
    document.querySelectorAll("[data-atlas-load]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.atlasLoad === presetId ? "true" : "false");
    });

    document.getElementById("demo-cue").textContent = buildSpokenCue(state.speciesId, preset, state.sim);

    if (logCustom) {
      const g0 = state.sim.generations[0];
      const g8 = state.sim.generations[8];
      const meta = getSpeciesMeta(state.speciesId);
      state.customLogs.push({
        step: `Custom #${state.customLogs.length + 1} (${meta.shortName})`,
        kind: "CUSTOM",
        editLine: OM.diffSummary(state.cfg),
        metrics: `${g0.vocabPct}%->${g8.vocabPct}% · Tail ${g8.tailPct}% · H=${g8.entropy.toFixed(2)}`,
        speciesMetric: formatSpeciesMetricShort(state.speciesId, g8),
        sample: g8.sample,
        why: `Live hand-typed experiment executed on ${meta.shortName}.`
      });
      renderMimiTable();
    }

    state.genIdx = typeof targetGen === "number" ? targetGen : 0;
    state.lastStepAt = performance.now();
    updateDashboard();
    renderP5Code();

    if (
      state.speciesId === "embedding-rag" &&
      state.usePretrainedEmb &&
      state.minilmExtractor &&
      !state.minilmCache[state.cfg.CORPUS] &&
      !state.minilmLoading
    ) {
      embedCorpusWithMiniLM(state.cfg.CORPUS);
    }
  }

  function renderStepChips() {
    const chipWrap = document.getElementById("step-chips");
    chipWrap.innerHTML = PRESETS.map((p) =>
      `<button type="button" data-preset-chip="${p.id}" aria-pressed="${p.id === state.activePresetId ? "true" : "false"}" class="chip-step">${escapeHtml(p.chip)}</button>`
    ).join("");

    chipWrap.querySelectorAll("[data-preset-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = PRESETS.find((x) => x.id === btn.dataset.presetChip);
        if (!p) return;
        state.ablated.clear();
        state.anchored.clear();
        state.playing = false;
        document.getElementById("btn-play").textContent = "Play";
        applyConfig(p.cfg, p.id, p.targetGen, false);
        playGenerationChord(state.sim.generations[state.genIdx]);
        showToast(`Loaded ${p.title} (${getSpeciesMeta(state.speciesId).shortName} @ G${p.targetGen})`);
      });
    });
  }

  function renderEditsPlaybook() {
    const meta = getSpeciesMeta(state.speciesId);
    const rescuePreset = PRESETS.find((p) => p.id === "rescue");
    const rescueG8 = getPresetSim(state.speciesId, rescuePreset).generations[8];
    const baseG8 = getBaselineSim(state.speciesId).generations[8];

    document.getElementById("edits-heading").textContent = `5 Small Hand-Typed Edits — ${meta.shortName}`;
    document.getElementById("btn-run-full-rescue").textContent = `Open Full Rescue (${rescueG8.vocabPct}% @ G8)`;

    const editsGrid = document.getElementById("edits-grid");
    editsGrid.innerHTML = PRESETS.filter((p) => p.id.startsWith("edit")).map((p) => {
      const s = getPresetSim(state.speciesId, p);
      const g8 = s.generations[8];
      const vDelta = g8.vocabPct - baseG8.vocabPct;
      const deltaStr = `${vDelta >= 0 ? "+" : ""}${vDelta}pt`;
      const tagCls = p.kind === "DATA" ? "tag-data" : "tag-logic";
      const spShort = formatSpeciesMetricShort(state.speciesId, g8);
      return `
        <article class="edit-card hairline-t">
          <div class="edit-card-top">
            <div class="edit-card-meta font-code">
              <span class="${tagCls}"><strong>[${p.kind}]</strong></span>
              <span class="muted-ink tabular-nums">G8: ${g8.vocabPct}% (${deltaStr}) · Tail ${g8.tailPct}%</span>
            </div>
            <h4 class="edit-card-title font-editorial">${escapeHtml(p.title)}</h4>
            <div class="code-area edit-diff-box font-code">
              <div class="muted-ink edit-diff-before">${escapeHtml(p.before)}</div>
              <div class="tag-rescue">${escapeHtml(p.after)}</div>
            </div>
            <div class="font-code muted-ink" style="font-size: 12px;">${escapeHtml(meta.shortName)}: <strong class="ink-strong">${escapeHtml(spShort)}</strong></div>
            <p class="edit-card-why muted-ink">${escapeHtml(p.why)}</p>
            <p class="edit-card-poem font-editorial">&ldquo;${escapeHtml(g8.sample)}&hellip;&rdquo;</p>
          </div>
          <button type="button" data-apply-edit="${p.id}" class="btn-subtle btn-block font-code">
            Open &amp; Watch Gen 8 in Studio
          </button>
        </article>
      `;
    }).join("");

    editsGrid.querySelectorAll("[data-apply-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = PRESETS.find((x) => x.id === btn.dataset.applyEdit);
        if (!p) return;
        state.playing = false;
        document.getElementById("btn-play").textContent = "Play";
        applyConfig(p.cfg, p.id, 8, false);
        activateMainView("studio");
        window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
        showToast(`Applied ${p.title} on ${meta.shortName}`);
      });
    });
  }

  function buildP5SketchText(syncCurrent) {
    const c = syncCurrent ? state.cfg : BASELINE_CFG;
    return `// =========================================================================
// OUROBOROS GLASS-BOX STUDIO — NYU ITP ICM Week 13 Final (Pure p5.js)
// Paste directly into https://editor.p5js.org and press Play!
// Controls: [SPACE] Play/Pause  |  [RIGHT] Next Gen  |  [R] Reset Gen 0
// =========================================================================

// >>> 5 SMALL HAND-TYPED EDITS FOR CLASS DEMO (DATA + LOGIC) <<<
const CORPUS     = "${c.CORPUS}"; // EDIT 1 [DATA]  "basho" -> "america" or "cosmos"
const HUMAN_MIX  = ${c.HUMAN_MIX.toFixed(2)};    // EDIT 2 [DATA]  0.00 -> 0.25 (Escape Hatch 2: Human Anchor)
const ORDER      = ${c.ORDER};       // EDIT 3 [LOGIC] 1 -> 2 (Bigram context window)
const TEMP       = ${c.TEMP.toFixed(2)};    // EDIT 4 [LOGIC] 0.45 -> 1.15 (Sampling temperature)
const TAIL_FLOOR = ${c.TAIL_FLOOR.toFixed(2)};    // EDIT 5 [LOGIC] 0.00 -> 0.15 (Escape Hatch 4: Glass-Box Gate)

const CORPORA = {
  basho: "${CORPORA.basho}",
  america: "${CORPORA.america}",
  cosmos: "${CORPORA.cosmos}"
};

let generations = [];
let baseVocab = [];
let tailSet = new Set();
let genIdx = 0;
let playing = true;
let lastStepMs = 0;
let particles = Object.create(null);

function setup() {
  createCanvas(820, 560);
  textFont("monospace");
  randomSeed(2026);
  noiseSeed(2026);
  buildAllGenerations();
  initParticles();
  lastStepMs = millis();
}

function draw() {
  background(13, 15, 18);
  const g = generations[genIdx];
  const cx = width * 0.5;
  const cy = height * 0.45;
  const maxR = min(width, height) * 0.34;

  if (playing && millis() - lastStepMs > 1400) {
    genIdx = (genIdx + 1) % generations.length;
    lastStepMs = millis();
  }

  noFill();
  stroke(255, 255, 255, 22);
  strokeWeight(1);
  circle(cx, cy, maxR * 0.65);
  circle(cx, cy, maxR * 1.35);
  circle(cx, cy, maxR * 2.05);

  if (HUMAN_MIX > 0) {
    stroke(217, 155, 67, 130);
    strokeWeight(1.5);
    circle(cx, cy, maxR * 2.16);
  }

  if (TAIL_FLOOR > 0) {
    stroke(78, 201, 176, 170);
    strokeWeight(2);
    beginShape();
    for (let i = 0; i < 6; i++) {
      const a = (TWO_PI / 6) * i + frameCount * 0.004;
      vertex(cx + cos(a) * maxR * 1.12, cy + sin(a) * maxR * 1.12);
    }
    endShape(CLOSE);
  }

  strokeWeight(1);
  for (let i = 0; i < min(g.tokens.length - 1, 70); i++) {
    const a = particles[g.tokens[i]];
    const b = particles[g.tokens[i + 1]];
    if (!a || !b) continue;
    const isRare = tailSet.has(a.word) || tailSet.has(b.word);
    stroke(isRare ? color(78, 201, 176, 36) : color(217, 155, 67, 28));
    line(a.x, a.y, b.x, b.y);
  }

  const total = g.tokens.length || 1;
  for (const word of baseVocab) {
    const p = particles[word];
    const count = g.counts[word] || 0;
    const alive = count > 0;
    const freq = count / total;
    const targetR = alive ? map(min(freq, 0.14), 0.14, 0, maxR * 0.24, maxR * 1.02) : maxR * 1.28;
    p.angle += alive ? (0.002 + (1 - min(freq * 6, 0.85)) * 0.004) : 0.0005;
    p.r = lerp(p.r, targetR, 0.08);
    p.x = cx + cos(p.angle) * p.r;
    p.y = cy + sin(p.angle) * p.r + (alive ? 0 : 18);

    const sz = alive ? constrain(6 + freq * 130, 6, 26) : 3;
    noStroke();
    if (!alive) fill(110, 114, 122, 65);
    else if (g.vocabPct < 30 && count >= 3) fill(224, 108, 88, 235);
    else if (tailSet.has(word)) fill(78, 201, 176, 230);
    else fill(217, 155, 67, 225);
    circle(p.x, p.y, sz);

    if (alive && (count >= 3 || (tailSet.has(word) && g.rescued.has(word)))) {
      fill(236, 231, 221, count >= 3 ? 235 : 195);
      textSize(12);
      textAlign(CENTER, CENTER);
      text(word, p.x, p.y - sz * 0.5 - 9);
    }
  }

  noStroke();
  fill(236, 231, 221);
  textAlign(LEFT, TOP);
  textSize(13);
  text(\`OUROBOROS GLASS-BOX  |  CORPUS: \${CORPUS.toUpperCase()}  |  GEN \${genIdx}/10\`, 22, 18);
  fill(165, 160, 152);
  textSize(12);
  text(\`Vocab: \${g.vocabPct}%   Rare Tail: \${g.tailPct}%   Entropy: \${g.entropy} bits   |   HUMAN_MIX=\${HUMAN_MIX}  ORDER=\${ORDER}  TEMP=\${TEMP}  TAIL_FLOOR=\${TAIL_FLOOR}\`, 22, 38);

  fill(22, 26, 32, 230);
  rect(20, height - 66, width - 40, 48, 8);
  fill(g.vocabPct < 30 ? color(224, 108, 88) : color(236, 231, 221));
  textAlign(CENTER, CENTER);
  textSize(13);
  text(\`"\${g.sample}"\`, width * 0.5, height - 42);
}

function keyPressed() {
  if (key === " ") playing = !playing;
  if (keyCode === RIGHT_ARROW) { playing = false; genIdx = (genIdx + 1) % generations.length; }
  if (keyCode === LEFT_ARROW)  { playing = false; genIdx = (genIdx + generations.length - 1) % generations.length; }
  if (key === "r" || key === "R") { genIdx = 0; lastStepMs = millis(); }
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildAllGenerations() {
  const baseTokens = (CORPORA[CORPUS] || CORPORA.basho).toLowerCase().trim().split(/\\s+/);
  const baseCounts = countWords(baseTokens);
  baseVocab = Object.keys(baseCounts);
  tailSet = new Set(baseVocab.filter(w => baseCounts[w] <= 2));
  const tailList = Array.from(tailSet);
  const basePositions = Object.create(null);
  baseTokens.forEach((w, i) => { (basePositions[w] = basePositions[w] || []).push(i); });

  let cur = baseTokens.slice();
  generations = [];

  for (let g = 0; g <= 10; g++) {
    const counts = countWords(cur);
    const uniq = Object.keys(counts).length;
    const tailAlive = tailList.filter(w => counts[w] > 0).length;
    generations.push({
      g, tokens: cur, counts,
      vocabPct: Math.round((uniq / baseVocab.length) * 100),
      tailPct: Math.round((tailAlive / max(1, tailList.length)) * 100),
      entropy: computeEntropy(counts, cur.length).toFixed(2),
      sample: cur.slice(0, 14).join(" "),
      rescued: new Set()
    });
    if (g === 10) break;

    const rng = mulberry32(2026 + g * 131);
    const { uni, bi } = buildChain(cur, ORDER);
    const synthLen = Math.round(baseTokens.length * (1 - HUMAN_MIX));
    const humanLen = baseTokens.length - synthLen;
    const next = [];
    const rescued = new Set();
    const start = Math.floor(rng() * max(1, cur.length - 2));
    next.push(cur[start]);
    if (ORDER === 2 && synthLen > 1) next.push(cur[(start + 1) % cur.length]);

    while (next.length < synthLen) {
      if (TAIL_FLOOR > 0 && rng() < TAIL_FLOOR) {
        const endangered = tailList.filter(w => (counts[w] || 0) <= 1);
        const pool = endangered.length ? endangered : tailList;
        const pick = pool[Math.floor(rng() * pool.length)];
        const idx = basePositions[pick][Math.floor(rng() * basePositions[pick].length)];
        rescued.add(pick);
        next.push(baseTokens[idx]);
        if (next.length < synthLen) next.push(baseTokens[(idx + 1) % baseTokens.length]);
        if (next.length < synthLen) next.push(baseTokens[(idx + 2) % baseTokens.length]);
        continue;
      }
      const w1 = next[next.length - 1];
      const dist = (ORDER === 2 && next.length >= 2 && bi[next[next.length - 2] + "\\0" + w1]) || uni[w1];
      next.push(dist ? sampleTemp(dist, TEMP, rng) : cur[Math.floor(rng() * cur.length)]);
    }
    if (humanLen > 0) {
      const hStart = Math.floor(rng() * baseTokens.length);
      for (let i = 0; i < humanLen; i++) next.push(baseTokens[(hStart + i) % baseTokens.length]);
    }
    generations[g].nextRescued = rescued;
    cur = next;
  }
  for (let g = 1; g < generations.length; g++) generations[g].rescued = generations[g - 1].nextRescued || new Set();
}

function initParticles() {
  particles = Object.create(null);
  baseVocab.forEach((word, i) => {
    particles[word] = { word, angle: (TWO_PI / baseVocab.length) * i, r: 120, x: width / 2, y: height / 2 };
  });
}

function countWords(arr) {
  const m = Object.create(null);
  for (const w of arr) m[w] = (m[w] || 0) + 1;
  return m;
}

function computeEntropy(counts, total) {
  let h = 0;
  for (const k in counts) { const p = counts[k] / total; if (p > 0) h -= p * Math.log2(p); }
  return h;
}

function buildChain(toks, order) {
  const uni = Object.create(null), bi = Object.create(null);
  for (let i = 0; i < toks.length; i++) {
    const w1 = toks[i], w2 = toks[(i + 1) % toks.length], w3 = toks[(i + 2) % toks.length];
    (uni[w1] = uni[w1] || Object.create(null))[w2] = (uni[w1][w2] || 0) + 1;
    if (order === 2) {
      const k = w1 + "\\0" + w2;
      (bi[k] = bi[k] || Object.create(null))[w3] = (bi[k][w3] || 0) + 1;
    }
  }
  return { uni, bi };
}

function sampleTemp(dist, temp, rng) {
  const keys = Object.keys(dist);
  const invT = 1 / Math.max(0.15, temp);
  let sum = 0;
  const ws = keys.map(k => { const w = Math.pow(dist[k], invT); sum += w; return w; });
  let r = rng() * sum;
  for (let i = 0; i < keys.length; i++) { r -= ws[i]; if (r <= 0) return keys[i]; }
  return keys[keys.length - 1];
}`;
  }

  function renderP5Code() {
    document.getElementById("p5-code-view").textContent = buildP5SketchText(
      document.getElementById("chk-sync-p5").checked
    );
  }

  function getMimiRows() {
    return PRESETS.map((p) => {
      const s = getPresetSim(state.speciesId, p);
      const g0 = s.generations[0];
      const g8 = s.generations[8];
      return {
        step: p.chip,
        kind: p.kind,
        editLine: p.editLine,
        metrics: `${g0.vocabPct}%->${g8.vocabPct}% · Tail ${g8.tailPct}% · H=${g8.entropy.toFixed(2)}`,
        speciesMetric: formatSpeciesMetricShort(state.speciesId, g8),
        sample: g8.sample,
        why: p.why
      };
    }).concat(state.customLogs);
  }

  function renderMimiTable() {
    const meta = getSpeciesMeta(state.speciesId);
    document.getElementById("mimi-heading").textContent = `Mimi's Class Change-Log — ${meta.shortName}`;
    document.getElementById("mimi-species-col").textContent = meta.keyMetricLabel;

    const tbody = document.getElementById("mimi-log-body");
    tbody.innerHTML = getMimiRows().map((r) => {
      const cls = r.kind === "DATA" ? "tag-data" : (r.kind === "LOGIC" ? "tag-logic" : (r.kind === "RESCUE" ? "tag-rescue" : "tag-collapse"));
      return `
        <tr>
          <td class="font-code" style="white-space: nowrap;">${escapeHtml(r.step)}</td>
          <td class="font-code ${cls}" style="white-space: nowrap;"><strong>${escapeHtml(r.kind)}</strong></td>
          <td class="font-code">${escapeHtml(r.editLine)}</td>
          <td class="font-code tabular-nums" style="white-space: nowrap;">${escapeHtml(r.metrics)}</td>
          <td class="font-code tabular-nums" style="white-space: nowrap;">${escapeHtml(r.speciesMetric)}</td>
          <td class="font-editorial" style="font-style: italic;">&ldquo;${escapeHtml(r.sample)}&rdquo;</td>
          <td class="muted-ink">${escapeHtml(r.why)}</td>
        </tr>
      `;
    }).join("");
  }

  // =========================================================================
  // 7. CLIPBOARD, DOWNLOAD, TOAST & CANVAS HIT-TESTING
  // =========================================================================
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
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
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(`Copied ${label}`);
    } catch (_) {
      showToast(`Ready to copy ${label}`);
    }
    document.body.removeChild(ta);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Downloaded ${filename}`);
  }

  function pickHitAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    // Check rectangular targets first (attn-cell, diff-step, diff-tile, sae-feat)
    for (let i = state.hitTargets.length - 1; i >= 0; i--) {
      const t = state.hitTargets[i];
      if (t.kind !== "word") {
        if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) return t;
      }
    }
    // Check circular word targets (closest wins)
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < state.hitTargets.length; i++) {
      const t = state.hitTargets[i];
      if (t.kind !== "word") continue;
      const d = Math.hypot(t.cx - x, t.cy - y);
      if (d <= t.r && d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    return best;
  }

  canvas.addEventListener("mousemove", (e) => {
    const hit = pickHitAt(e.clientX, e.clientY);
    state.hoveredWord = null;
    state.hoveredAttnCell = null;
    state.hoveredSaeFeature = null;

    if (!hit) {
      canvas.style.cursor = "crosshair";
      return;
    }
    canvas.style.cursor = "pointer";
    if (hit.kind === "word") state.hoveredWord = hit.word;
    else if (hit.kind === "attn-cell") state.hoveredAttnCell = { i: hit.i, j: hit.j };
    else if (hit.kind === "diff-tile" && hit.word) state.hoveredWord = hit.word;
    else if (hit.kind === "sae-feat") state.hoveredSaeFeature = hit.index;
  });

  canvas.addEventListener("mouseleave", () => {
    state.hoveredWord = null;
    state.hoveredAttnCell = null;
    state.hoveredSaeFeature = null;
  });

  canvas.addEventListener("click", (e) => {
    const hit = pickHitAt(e.clientX, e.clientY);
    if (!hit) return;

    if (hit.kind === "word") {
      state.selectedAttnCell = null;
      state.selectedSaeFeature = null;
      state.selectedWord = hit.word === state.selectedWord ? null : hit.word;
      renderCircuitProbe();
    } else if (hit.kind === "attn-cell") {
      state.selectedAttnCell = { i: hit.i, j: hit.j };
      renderCircuitProbe();
    } else if (hit.kind === "diff-step") {
      state.diffReplaying = false;
      setDiffusionStep(hit.step);
    } else if (hit.kind === "diff-tile") {
      if (hit.word) {
        state.selectedWord = hit.word === state.selectedWord ? null : hit.word;
        renderCircuitProbe();
      }
    } else if (hit.kind === "sae-feat") {
      state.selectedSaeFeature = hit.index;
      state.selectedWord = hit.feature.topWords[0] || null;
      renderCircuitProbe();
    }
  });

  // =========================================================================
  // 8. EVENT WIRING
  // =========================================================================
  // 5-Species Switcher
  document.querySelectorAll("[data-species]").forEach((btn) => {
    btn.addEventListener("click", () => setSpecies(btn.dataset.species, true));
  });

  // Attention Head Ablation & Matrix View Controls
  document.querySelectorAll("[data-ablate-head]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.ablateHead;
      state.ablatedHead = val === "none" ? null : parseInt(val, 10);
      document.querySelectorAll("[data-ablate-head]").forEach((b) => {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      rerunCurrentSpecies();
      const preset = PRESETS.find((p) => p.id === state.activePresetId);
      document.getElementById("demo-cue").textContent = buildSpokenCue(state.speciesId, preset, state.sim);
      updateDashboard();
      showToast(state.ablatedHead === null ? "Both attention heads active" : `Ablated Attention Head ${state.ablatedHead} live`);
    });
  });

  document.querySelectorAll("[data-attn-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.attnView = btn.dataset.attnView;
      document.querySelectorAll("[data-attn-view]").forEach((b) => {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
    });
  });

  // Diffusion Step Scrubber & Replay
  document.querySelectorAll("[data-diff-step]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.diffReplaying = false;
      setDiffusionStep(parseInt(btn.dataset.diffStep, 10) || 0);
    });
  });
  document.getElementById("diff-slider").addEventListener("input", (e) => {
    state.diffReplaying = false;
    setDiffusionStep(parseInt(e.target.value, 10) || 0);
  });
  document.getElementById("btn-diff-replay").addEventListener("click", () => {
    setDiffusionStep(0);
    state.diffReplaying = true;
    state.diffReplayLastAt = performance.now();
    showToast("Animating T=0 → T=5 iterative unmasking");
  });

  // All 3 Plates Art <-> SVG Toggles
  document.querySelectorAll("[data-plate]").forEach((plate) => {
    const art = plate.querySelector("[data-plate-art]");
    const svg = plate.querySelector("[data-plate-svg]");
    plate.querySelectorAll("[data-plate-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isSvg = btn.dataset.plateMode === "svg";
        art.classList.toggle("hidden", isSvg);
        svg.classList.toggle("hidden", !isSvg);
        plate.querySelectorAll("[data-plate-mode]").forEach((b) => {
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
      });
    });
  });

  // Opt-In Real Weights Recipes
  document.getElementById("recipe-a-code").textContent = RECIPE_A_CODE;
  document.getElementById("recipe-b-code").textContent = RECIPE_B_CODE;
  document.getElementById("btn-copy-recipe-a").addEventListener("click", () => copyText(RECIPE_A_CODE, "Transformers.js MiniLM recipe"));
  document.getElementById("btn-dl-recipe-a").addEventListener("click", () => downloadFile("ouroboros_minilm_bridge.mjs", RECIPE_A_CODE, "text/javascript;charset=utf-8"));
  document.getElementById("btn-copy-recipe-b").addEventListener("click", () => copyText(RECIPE_B_CODE, "local marimo Gemma Scope 2 recipe"));
  document.getElementById("btn-dl-recipe-b").addEventListener("click", () => downloadFile("ouroboros_real_weights.py", RECIPE_B_CODE, "text/x-python;charset=utf-8"));

  // Diagram Engine Switcher
  document.querySelectorAll("[data-diag-engine]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeDiagramEngine = btn.dataset.diagEngine;
      renderDiagramWorkbench();
    });
  });
  document.getElementById("btn-copy-diag").addEventListener("click", () => {
    const spec = DIAGRAM_SPECS[state.activeDiagramEngine];
    copyText(spec.code, spec.filename);
  });
  document.getElementById("btn-download-diag").addEventListener("click", () => {
    const spec = DIAGRAM_SPECS[state.activeDiagramEngine];
    downloadFile(spec.filename, spec.code, spec.mime);
  });

  // Circuit Probe Actions
  document.getElementById("btn-ablate-word").addEventListener("click", () => {
    const w = state.selectedWord;
    if (!w) return;
    if (state.ablated.has(w)) {
      state.ablated.delete(w);
      showToast(`Restored "${w}"`);
    } else {
      state.anchored.delete(w);
      state.ablated.add(w);
      showToast(`Ablated "${w}" across all generations`);
    }
    rerunCurrentSpecies();
    updateDashboard();
  });
  document.getElementById("btn-anchor-word").addEventListener("click", () => {
    const w = state.selectedWord;
    if (!w) return;
    if (state.anchored.has(w)) {
      state.anchored.delete(w);
      showToast(`Unpinned "${w}"`);
    } else {
      state.ablated.delete(w);
      state.anchored.add(w);
      showToast(`Anchored "${w}" against collapse`);
    }
    rerunCurrentSpecies();
    updateDashboard();
  });
  document.getElementById("btn-clear-word").addEventListener("click", () => {
    state.selectedWord = null;
    state.selectedAttnCell = null;
    state.selectedSaeFeature = null;
    renderCircuitProbe();
  });

  // Transport Controls
  document.getElementById("btn-play").addEventListener("click", () => {
    state.playing = !state.playing;
    state.lastStepAt = performance.now();
    document.getElementById("btn-play").textContent = state.playing ? "Pause" : "Play";
  });
  document.getElementById("btn-prev").addEventListener("click", () => {
    state.playing = false;
    document.getElementById("btn-play").textContent = "Play";
    setGeneration((state.genIdx + 10) % 11, true);
  });
  document.getElementById("btn-next").addEventListener("click", () => {
    state.playing = false;
    document.getElementById("btn-play").textContent = "Play";
    setGeneration((state.genIdx + 1) % 11, true);
  });
  document.getElementById("btn-reset").addEventListener("click", () => {
    state.ablated.clear();
    state.anchored.clear();
    state.ablatedHead = null;
    document.querySelectorAll("[data-ablate-head]").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.ablateHead === "none" ? "true" : "false");
    });
    rerunCurrentSpecies();
    setGeneration(0, true);
    showToast("Reset to Generation 0");
  });
  document.getElementById("gen-slider").addEventListener("input", (e) => {
    state.playing = false;
    document.getElementById("btn-play").textContent = "Play";
    setGeneration(parseInt(e.target.value, 10) || 0, true);
  });

  // Live Hand-Typed Config Execution (Zero eval!)
  function runEditorCode() {
    const { cfg, errors } = OM.parseConfigCode(
      document.getElementById("live-code-editor").value,
      state.cfg
    );
    if (errors.length) {
      document.getElementById("code-feedback").textContent = `Check syntax: ${errors[0]}`;
      showToast(errors[0]);
      return;
    }
    const matched = PRESETS.find((p) =>
      p.cfg.CORPUS === cfg.CORPUS &&
      Math.abs(p.cfg.HUMAN_MIX - cfg.HUMAN_MIX) < 0.005 &&
      p.cfg.ORDER === cfg.ORDER &&
      Math.abs(p.cfg.TEMP - cfg.TEMP) < 0.005 &&
      Math.abs(p.cfg.TAIL_FLOOR - cfg.TAIL_FLOOR) < 0.005
    );
    state.playing = false;
    document.getElementById("btn-play").textContent = "Play";
    applyConfig(cfg, matched ? matched.id : null, 8, !matched);
    playGenerationChord(state.sim.generations[state.genIdx]);
    showToast(`Executed on ${getSpeciesMeta(state.speciesId).shortName} -> G8 vocab ${state.sim.generations[8].vocabPct}%`);
  }

  document.getElementById("btn-run-code").addEventListener("click", runEditorCode);
  document.getElementById("live-code-editor").addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      runEditorCode();
    }
  });
  document.getElementById("btn-run-full-rescue").addEventListener("click", () => {
    const p = PRESETS.find((x) => x.id === "rescue");
    state.playing = false;
    document.getElementById("btn-play").textContent = "Play";
    applyConfig(p.cfg, p.id, 8, false);
    activateMainView("studio");
    window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    showToast(`Full Rescue active (${state.sim.generations[8].vocabPct}% vocab @ G8)`);
  });

  // 3-View Focused Workspace Navigation (Studio / Plates & Models / Class Kit)
  const mainViews = [
    { id: "studio", btn: "nav-studio", panel: "view-studio" },
    { id: "manifest", btn: "nav-manifest", panel: "view-manifest" },
    { id: "kit", btn: "nav-kit", panel: "view-kit" }
  ];
  function activateMainView(viewId) {
    const valid = mainViews.some((v) => v.id === viewId);
    const target = valid ? viewId : "studio";
    state.mainView = target;
    mainViews.forEach((v) => {
      const active = v.id === target;
      const btnEl = document.getElementById(v.btn);
      const panelEl = document.getElementById(v.panel);
      if (btnEl) btnEl.setAttribute("aria-selected", active ? "true" : "false");
      if (panelEl) panelEl.classList.toggle("hidden", !active);
    });
    if (target === "studio") {
      requestAnimationFrame((ts) => drawFrame(ts));
    }
  }
  document.querySelectorAll("[data-main-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activateMainView(btn.dataset.mainView);
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    });
  });

  // Jump from Species 5 SAE bar to Local Gemma Scope 2 Recipe inside Plates & Models
  const btnJumpRecipes = document.getElementById("btn-jump-recipes");
  if (btnJumpRecipes) {
    btnJumpRecipes.addEventListener("click", () => {
      activateMainView("manifest");
      const det = document.getElementById("section-recipes");
      if (det) {
        det.open = true;
        setTimeout(() => {
          det.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
        }, 40);
      }
    });
  }

  // Opt-In Live Pretrained Embeddings (Transformers.js v3 + Xenova/all-MiniLM-L6-v2, 384-D)
  // Strictly ZERO network requests on boot — dynamically imported ONLY on user click!
  const MINILM_MODULE_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1";

  async function embedCorpusWithMiniLM(corpusKey) {
    const loadBtn = document.getElementById("btn-load-minilm");
    if (!state.minilmExtractor) return;
    state.minilmLoading = true;
    if (loadBtn) {
      loadBtn.disabled = true;
      loadBtn.textContent = `Embedding ${corpusKey.toUpperCase()}…`;
    }
    try {
      const tokens = OM.tokenize(CORPORA[corpusKey] || CORPORA.basho);
      const uniqueWords = Array.from(new Set(tokens));
      const tensor = await state.minilmExtractor(uniqueWords, { pooling: "mean", normalize: true });
      const rows = typeof tensor.tolist === "function" ? tensor.tolist() : [];
      if (!rows.length || !Array.isArray(rows[0]) || rows[0].length < 8) {
        throw new Error("Unexpected MiniLM tensor output");
      }
      const vectors = Object.create(null);
      for (let i = 0; i < uniqueWords.length; i++) {
        vectors[uniqueWords[i]] = rows[i];
      }
      state.minilmCache[corpusKey] = {
        label: "384-D MiniLM (Pretrained)",
        dim: rows[0].length,
        vectors
      };
      state.usePretrainedEmb = true;
      state.minilmLoading = false;
      rerunCurrentSpecies();
      updateDashboard();
      showToast(`Live 384-D MiniLM active (${uniqueWords.length} ${corpusKey} words)`);
    } catch (_) {
      state.minilmLoading = false;
      state.usePretrainedEmb = false;
      syncMiniLMControls(state.sim && state.sim.generations[state.genIdx]);
      showToast("Offline or CDN blocked — staying on 16-D Built-in vectors");
    }
  }

  async function loadPretrainedMiniLM() {
    if (state.minilmLoading) return;
    const corpusKey = state.cfg.CORPUS;
    if (state.minilmCache[corpusKey]) {
      state.usePretrainedEmb = true;
      rerunCurrentSpecies();
      updateDashboard();
      showToast(`Switched to 384-D MiniLM (${corpusKey})`);
      return;
    }
    if (state.minilmExtractor) {
      await embedCorpusWithMiniLM(corpusKey);
      return;
    }

    const loadBtn = document.getElementById("btn-load-minilm");
    state.minilmLoading = true;
    if (loadBtn) {
      loadBtn.disabled = true;
      loadBtn.textContent = "Loading MiniLM WASM…";
    }
    try {
      const mod = await import(MINILM_MODULE_URL);
      if (mod.env) {
        mod.env.allowLocalModels = false;
      }
      state.minilmExtractor = await mod.pipeline(
        "feature-extraction",
        "Xenova/all-MiniLM-L6-v2",
        {
          dtype: "q8",
          progress_callback: (evt) => {
            if (loadBtn && evt && evt.status === "progress" && typeof evt.progress === "number") {
              loadBtn.textContent = `Loading MiniLM ${Math.round(evt.progress)}%…`;
            }
          }
        }
      );
      await embedCorpusWithMiniLM(corpusKey);
    } catch (_) {
      state.minilmLoading = false;
      state.usePretrainedEmb = false;
      syncMiniLMControls(state.sim && state.sim.generations[state.genIdx]);
      showToast("Offline or CDN blocked — staying on 16-D Built-in vectors");
    }
  }

  const btnLoadMiniLM = document.getElementById("btn-load-minilm");
  if (btnLoadMiniLM) {
    btnLoadMiniLM.addEventListener("click", () => { loadPretrainedMiniLM(); });
  }
  const btnToggleMiniLM = document.getElementById("btn-toggle-minilm");
  if (btnToggleMiniLM) {
    btnToggleMiniLM.addEventListener("click", () => {
      if (!state.minilmCache[state.cfg.CORPUS]) return;
      state.usePretrainedEmb = !state.usePretrainedEmb;
      rerunCurrentSpecies();
      updateDashboard();
      showToast(state.usePretrainedEmb ? "Switched to 384-D MiniLM (Pretrained)" : "Switched to 16-D Built-in vectors");
    });
  }

  // Masthead Actions (Sound, Snapshot PNG, Dual Theme)
  document.getElementById("btn-sound").addEventListener("click", () => {
    state.soundOn = !state.soundOn;
    document.getElementById("btn-sound").setAttribute("aria-pressed", state.soundOn ? "true" : "false");
    document.getElementById("sound-label").textContent = state.soundOn ? "Sound: On (W11)" : "Sound: Off";
    document.getElementById("sound-dot").style.backgroundColor = state.soundOn
      ? "var(--success,#52c987)"
      : "var(--muted-foreground,#98938a)";
    if (state.soundOn) {
      ensureAudio();
      playGenerationChord(state.sim.generations[state.genIdx]);
      showToast("Week-11 harmonic collapse audio enabled");
    } else {
      stopAudio();
      showToast("Audio muted");
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAudio();
  });

  document.getElementById("btn-snapshot").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    const fname = `ouroboros_${state.speciesId}_${state.cfg.CORPUS}_g${state.genIdx}.png`;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`Saved ${fname}`);
  });

  function syncThemeBtn() {
    document.getElementById("btn-theme").textContent = isLight() ? "Paper" : "Dark";
  }

  document.getElementById("btn-theme").addEventListener("click", () => {
    document.documentElement.classList.toggle("light");
    syncThemeBtn();
    drawFrame(performance.now());
  });
  window.addEventListener("themechange", () => {
    syncThemeBtn();
    drawFrame(performance.now());
  });

  // Class Kit 4-Tab Switcher (matches Dec 10 classroom priority order)
  const tabMap = [
    { btn: "tab-edits", panel: "panel-edits" },
    { btn: "tab-mimi", panel: "panel-mimi" },
    { btn: "tab-p5", panel: "panel-p5" },
    { btn: "tab-diagrams", panel: "panel-diagrams" }
  ];
  function activateKitTab(index) {
    tabMap.forEach((item, i) => {
      const active = i === index;
      document.getElementById(item.btn).setAttribute("aria-selected", active ? "true" : "false");
      document.getElementById(item.panel).classList.toggle("hidden", !active);
    });
  }
  tabMap.forEach((item, idx) => {
    document.getElementById(item.btn).addEventListener("click", () => activateKitTab(idx));
  });

  // Printable 3x5 Index Card Button
  const btnPrintCard = document.getElementById("btn-print-card");
  if (btnPrintCard) {
    btnPrintCard.addEventListener("click", () => {
      window.print();
    });
  }

  // p5.js & Mimi TSV/CSV Exporters
  document.getElementById("chk-sync-p5").addEventListener("change", renderP5Code);
  document.getElementById("btn-copy-p5").addEventListener("click", () =>
    copyText(buildP5SketchText(document.getElementById("chk-sync-p5").checked), "pure p5.js sketch.js")
  );
  document.getElementById("btn-download-p5").addEventListener("click", () =>
    downloadFile("ouroboros_p5_sketch.js", buildP5SketchText(document.getElementById("chk-sync-p5").checked), "text/javascript;charset=utf-8")
  );

  function csvCell(v) {
    return `"${String(v || "").replace(/"/g, '""')}"`;
  }
  document.getElementById("btn-copy-tsv").addEventListener("click", () => {
    const meta = getSpeciesMeta(state.speciesId);
    const header = ["Step", "Type", "Hand-Typed Code Edit", "G0->G8 Metrics", meta.keyMetricLabel, "Gen 8 Output Excerpt", "Why It Is Interesting"];
    const lines = [header.join("\t")].concat(
      getMimiRows().map((r) =>
        [r.step, r.kind, r.editLine, r.metrics, r.speciesMetric, r.sample, r.why]
          .map((x) => String(x).replace(/[\t\r\n]+/g, " "))
          .join("\t")
      )
    );
    copyText(lines.join("\n"), `TSV (${meta.shortName}) for Mimi's Google Sheet`);
  });
  document.getElementById("btn-download-csv").addEventListener("click", () => {
    const meta = getSpeciesMeta(state.speciesId);
    const header = ["Step", "Type", "Hand-Typed Code Edit", "G0->G8 Metrics", meta.keyMetricLabel, "Gen 8 Output Excerpt", "Why It Is Interesting"];
    const lines = [header.map(csvCell).join(",")].concat(
      getMimiRows().map((r) =>
        [r.step, r.kind, r.editLine, r.metrics, r.speciesMetric, r.sample, r.why].map(csvCell).join(",")
      )
    );
    downloadFile(`ouroboros_${state.speciesId}_mimi_changelog.csv`, lines.join("\n"), "text/csv;charset=utf-8");
  });

  // Scroll Progress Rule & Guarded Keyboard Shortcuts
  window.addEventListener("scroll", () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    document.getElementById("scroll-rule").style.width = `${Math.min(100, Math.round((window.scrollY / max) * 100))}%`;
  }, { passive: true });

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
    if (e.code === "Space") {
      e.preventDefault();
      state.playing = !state.playing;
      state.lastStepAt = performance.now();
      document.getElementById("btn-play").textContent = state.playing ? "Pause" : "Play";
    } else if (e.key === "ArrowRight") {
      state.playing = false;
      document.getElementById("btn-play").textContent = "Play";
      setGeneration((state.genIdx + 1) % 11, true);
    } else if (e.key === "ArrowLeft") {
      state.playing = false;
      document.getElementById("btn-play").textContent = "Play";
      setGeneration((state.genIdx + 10) % 11, true);
    } else if (e.key === "r" || e.key === "R") {
      setGeneration(0, true);
    } else if (e.key === "1") {
      activateMainView("studio");
    } else if (e.key === "2") {
      activateMainView("manifest");
    } else if (e.key === "3") {
      activateMainView("kit");
    }
  });

  // =========================================================================
  // 9. BOOT
  // =========================================================================
  syncThemeBtn();
  document.getElementById("btn-play").textContent = state.playing ? "Pause" : "Play";
  renderStepChips();
  renderSpeciesPlateKeys();
  renderPhaseAtlasSvgAndKeys();
  renderDiagramWorkbench();
  syncSpeciesControlsVisibility();
  applyConfig(BASELINE_CFG, "baseline", 0, false);
  renderEditsPlaybook();
  renderMimiTable();
  activateMainView("studio");
  requestAnimationFrame(animate);
})();
