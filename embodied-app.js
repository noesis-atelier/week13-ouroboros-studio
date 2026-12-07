/* ============================================================================
 * embodied-app.js — "Feed the Ouroboros" Embodied Real-Weights Stage
 * Runs real pretrained PyTorch Ouroboros-Nano weights (G0..G8 Collapse vs
 * Titans-Rescued) with Live Room Typing + Week-11 Just-Intonation Sound.
 * Zero external dependencies · Zero eval · Zero Math.random
 * ============================================================================ */
(function () {
  "use strict";

  const Nano = window.OuroborosNano;
  if (!Nano) {
    console.error("[embodied] OuroborosNano engine missing.");
    return;
  }

  const WEEK11_RATIOS = [1, 1.125, 1.25, 1.34, 1.5, 1.67, 1.875, 2];
  const reducedMotion = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  const DEFAULT_CFG = {
    lineage: "collapse",
    gen: 0,
    temp: 0.72,
    ablateSink: 0,
    ablateHead: -1,
    autoStarve: 1,
  };

  const state = {
    engine: null,
    bundle: null,
    cfg: Object.assign({}, DEFAULT_CFG),
    activeGen: 0,
    starveProgress: 0, // 0 = freshly fed by room, 1 = starved to G8
    lastHumanFeedAt: performance.now(),
    rng: Nano.mulberry32(2026),
    contextIds: [],
    ribbon: [], // [{ id, word, kind: 'seed'|'human'|'tail'|'loop'|'model', age, surpriseBits }]
    ash: [], // sparse non-overlapping evicted rare words
    pulses: [], // expanding golden ripples when a room word lands
    typingBuffer: "",
    lastStepAt: performance.now(),
    lastForward: null,
    paused: false,
    soundOn: false,
    audioCtx: null,
    droneOsc: null,
    droneGain: null,
    droneFilter: null,
    humanWordsFed: 0,
  };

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
        goldGlow: "rgba(156, 92, 18, 0.16)",
        tealArc: "rgba(31, 110, 95, 0.42)",
        emberArc: "rgba(181, 60, 40, 0.48)",
      };
    }
    return {
      bg: "#0e0f12",
      ink: "#eae6df",
      gold: "#d8a35a",
      teal: "#5fb8a6",
      ember: "#d96b57",
      muted: "#8e9096",
      rule: "rgba(234, 230, 223, 0.14)",
      goldGlow: "rgba(216, 163, 90, 0.18)",
      tealArc: "rgba(95, 184, 166, 0.42)",
      emberArc: "rgba(217, 107, 87, 0.52)",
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

  // =========================================================================
  // 1. WEEK-11 JUST-INTONATION ENTROPY AUDIO (OPT-IN, MUTED BY DEFAULT)
  // =========================================================================
  function ensureAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!state.audioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = 146.83; // D3 quiet mineral drone
      filter.type = "lowpass";
      filter.frequency.value = 320;
      gain.gain.value = 0.0001;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      state.audioCtx = ctx;
      state.droneOsc = osc;
      state.droneFilter = filter;
      state.droneGain = gain;
    }
    if (state.audioCtx.state === "suspended") {
      state.audioCtx.resume().catch(() => {});
    }
    return state.audioCtx;
  }

  function updateDroneTexture(entropyBits, vocabPct) {
    if (!state.soundOn || !state.audioCtx || document.hidden) return;
    const now = state.audioCtx.currentTime;
    const collapseSeverity = Math.max(0, Math.min(1, 1 - vocabPct / 100));
    // Collapse sharpens a stark drone; high survival keeps drone barely audible beneath chords
    const targetGain = 0.006 + collapseSeverity * 0.026;
    const targetCutoff = 260 + collapseSeverity * 520;
    const targetHz = 146.83 * (1 - collapseSeverity * 0.05);
    state.droneGain.gain.setTargetAtTime(targetGain, now, 0.25);
    state.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.25);
    state.droneOsc.frequency.setTargetAtTime(targetHz, now, 0.25);
  }

  function playHarmonicBloom(entropyBits, vocabPct, isHumanFeed) {
    if (!state.soundOn || document.hidden) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const richness = Math.max(0, Math.min(1, (vocabPct / 100) * 0.65 + (Math.min(entropyBits, 2.5) / 2.5) * 0.35));
    const voices = isHumanFeed ? 4 : (richness < 0.28 ? 1 : (richness < 0.55 ? 2 : 3));
    const baseHz = isHumanFeed ? 293.66 : 220.0; // D4 bloom on human word, A3 model pulse
    const maxIdx = Math.max(0, Math.round(richness * (WEEK11_RATIOS.length - 1)));

    for (let i = 0; i < voices; i++) {
      const ratioIdx = isHumanFeed
        ? [0, 2, 4, 7][i]
        : Math.min(maxIdx, (i * 2 + (state.activeGen % 2)) % (maxIdx + 1));
      const freq = baseHz * WEEK11_RATIOS[ratioIdx];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = !isHumanFeed && richness < 0.25 ? "sawtooth" : (i === 0 ? "sine" : "triangle");
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      const peak = isHumanFeed ? 0.036 : (richness < 0.25 ? 0.024 : 0.028);
      gain.gain.setValueAtTime(0.0001, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(peak, now + i * 0.06 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + (isHumanFeed ? 0.72 : 0.38));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + (isHumanFeed ? 0.78 : 0.44));
    }
  }

  function silenceAudio() {
    if (state.audioCtx && state.droneGain) {
      state.droneGain.gain.setTargetAtTime(0.0001, state.audioCtx.currentTime, 0.08);
    }
    if (state.audioCtx && state.audioCtx.state === "running") {
      state.audioCtx.suspend().catch(() => {});
    }
  }

  // =========================================================================
  // 2. SAFE CONFIG EDITOR PARSER (ZERO EVAL)
  // =========================================================================
  function formatConfigCode(c) {
    return [
      `let lineage    = "${c.lineage}"; // "collapse" | "rescued"`,
      `let gen        = ${c.gen};          // 0, 2, 4, 6, 8 (PyTorch)`,
      `let temp       = ${c.temp.toFixed(2)};       // sampling heat (0.25..1.6)`,
      `let ablateSink = ${c.ablateSink};          // 0 = normal, 1 = ablate`,
    ].join("\n");
  }

  function parseConfigCode(text, fallback) {
    const next = Object.assign({}, fallback);
    let parsed = 0;
    const mLin = text.match(/\blet\s+lineage\s*=\s*["'](collapse|rescued)["']/i);
    if (mLin) { next.lineage = mLin[1].toLowerCase(); parsed++; }

    const mGen = text.match(/\blet\s+gen\s*=\s*(-?\d+(?:\.\d+)?)/);
    if (mGen) {
      const g = Math.max(0, Math.min(8, Math.round(parseFloat(mGen[1]) / 2) * 2));
      next.gen = g;
      parsed++;
    }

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

  // =========================================================================
  // 3. LIVE REAL-WEIGHTS SIMULATION & ROOM FEEDING
  // =========================================================================
  function resetRibbon() {
    const eng = state.engine;
    const seedWords = ["verbalizable", "thoughts", "form", "a", "workspace", "of", "quiet", "glass"];
    state.contextIds = seedWords.map((w) => eng.encodeWord(w).id);
    state.ribbon = seedWords.map((w, idx) => ({
      id: state.contextIds[idx],
      word: w,
      kind: eng.tailSet.has(state.contextIds[idx]) ? "tail" : "seed",
      age: 0,
      surpriseBits: 2.0,
    }));
    state.ash = [];
    state.pulses = [];
    state.lastForward = eng.forward(state.cfg.lineage, state.activeGen, state.contextIds, {
      temp: state.cfg.temp,
      ablateSink: Boolean(state.cfg.ablateSink),
      ablateHead: state.cfg.ablateHead,
    });
    updateUIReadouts();
  }

  function spawnAsh(word) {
    if (!word || word === ".") return;
    // Place in 4 distinct horizontal lanes so ash words NEVER collide
    const lane = state.ash.length % 4;
    const nx = 0.14 + lane * 0.23 + ((state.ash.length * 7) % 10) * 0.004;
    const existing = state.ash.findIndex((a) => a.lane === lane);
    const item = {
      word,
      lane,
      nx,
      ny: 0.68,
      vy: 0.012 + lane * 0.002,
      alpha: 0.52,
    };
    if (existing >= 0) state.ash[existing] = item;
    else state.ash.push(item);
  }

  function stepNeuralGeneration() {
    const eng = state.engine;
    if (!eng) return;

    const sampled = eng.sampleNext(state.cfg.lineage, state.activeGen, state.contextIds, {
      temp: state.cfg.temp,
      rng: state.rng,
      ablateSink: Boolean(state.cfg.ablateSink),
      ablateHead: state.cfg.ablateHead,
      avoidRepeat: state.cfg.lineage === "rescued",
    });

    state.lastForward = sampled;
    const recentWords = state.ribbon.slice(-4).map((r) => r.word);
    const isRepeat = recentWords.includes(sampled.word) && sampled.word !== ".";
    const isCollapsedRegime = state.cfg.lineage === "collapse" && state.activeGen >= 4 && sampled.metrics.vocabPct <= 25;

    let kind = "model";
    if (isCollapsedRegime && isRepeat) kind = "loop";
    else if (sampled.isTail || sampled.surpriseBits >= 3.2) kind = "tail";

    state.contextIds.push(sampled.id);
    if (state.contextIds.length > eng.architecture.blockSize) {
      state.contextIds.shift();
    }

    state.ribbon.push({
      id: sampled.id,
      word: sampled.word,
      kind,
      age: 0,
      surpriseBits: sampled.surpriseBits,
    });
    if (state.ribbon.length > 9) {
      const evicted = state.ribbon.shift();
      if (evicted && (evicted.kind === "tail" || evicted.kind === "human") && state.activeGen >= 2) {
        spawnAsh(evicted.word);
      }
    }

    updateDroneTexture(sampled.logitEntropy, sampled.metrics.vocabPct);
    playHarmonicBloom(sampled.logitEntropy, sampled.metrics.vocabPct, false);
    updateUIReadouts();
  }

  function feedHumanWord(rawWord) {
    const eng = state.engine;
    if (!eng) return;
    const clean = String(rawWord || "").trim().toLowerCase().replace(/[^a-z'-]/g, "");
    if (!clean) return;

    const enc = eng.encodeWord(clean);
    state.humanWordsFed += 1;
    state.lastHumanFeedAt = performance.now();
    state.starveProgress = 0;

    // Human provenance pulls starved collapse weights back toward G0 / rescues the loop
    if (state.cfg.lineage === "collapse" && state.activeGen > 0) {
      state.activeGen = Math.max(0, state.activeGen - 4);
    }

    state.contextIds.push(enc.id);
    if (state.contextIds.length > eng.architecture.blockSize) {
      state.contextIds.shift();
    }

    state.ribbon.push({
      id: enc.id,
      word: clean,
      kind: "human",
      age: 0,
      surpriseBits: 5.5,
      inVocab: enc.inVocab,
    });
    if (state.ribbon.length > 9) state.ribbon.shift();

    state.pulses.push({ t: 0, word: clean });

    // Recompute real PyTorch forward pass conditioned immediately on the room's new word!
    state.lastForward = eng.forward(state.cfg.lineage, state.activeGen, state.contextIds, {
      temp: state.cfg.temp,
      ablateSink: Boolean(state.cfg.ablateSink),
      ablateHead: state.cfg.ablateHead,
    });

    updateDroneTexture(state.lastForward.logitEntropy, state.lastForward.metrics.vocabPct);
    playHarmonicBloom(state.lastForward.logitEntropy, state.lastForward.metrics.vocabPct, true);
    updateUIReadouts();
    showToast(`Fed human word "${clean}"${enc.inVocab ? " (real trained embedding)" : " (OOV tail anchor)"}`);
  }

  function commitTypingBuffer() {
    const word = state.typingBuffer.trim();
    state.typingBuffer = "";
    if (word) feedHumanWord(word);
  }

  // =========================================================================
  // 4. OBSIDIAN CANVAS RENDERER (REAL Q·K ATTENTION ARCS + LIVE ROOM TYPING)
  // =========================================================================
  const canvas = document.getElementById("embodied-canvas");
  const ctx = canvas.getContext("2d");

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

  function drawStage(now) {
    const { w, h } = resizeCanvas();
    const c = pal();
    const narrow = w < 540;

    // 1. Update silence/starvation progression in Collapse lineage
    if (!state.paused && state.cfg.autoStarve && state.cfg.lineage === "collapse") {
      const silentSec = (now - state.lastHumanFeedAt) / 1000;
      const baseFloor = state.cfg.gen / 8;
      // After 4s of room silence, gently starve from baseFloor -> 1.0 over 18 seconds
      const drift = silentSec > 4 ? Math.min(1, (silentSec - 4) / 18) : 0;
      state.starveProgress = Math.max(baseFloor, drift);
      const targetGen = state.starveProgress < 0.2 ? 0
        : (state.starveProgress < 0.42 ? 2
        : (state.starveProgress < 0.65 ? 4
        : (state.starveProgress < 0.85 ? 6 : 8)));
      if (targetGen !== state.activeGen) {
        state.activeGen = targetGen;
        updateUIReadouts();
      }
    } else {
      state.activeGen = state.cfg.gen;
      state.starveProgress = state.cfg.lineage === "collapse" ? state.activeGen / 8 : 0;
    }

    // Step real Transformer inference every ~1.35s
    if (!state.paused && state.engine && now - state.lastStepAt >= 1350) {
      state.lastStepAt = now;
      stepNeuralGeneration();
    }

    // Background wash
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle expanding golden ripples when a room word lands
    for (let i = state.pulses.length - 1; i >= 0; i--) {
      const p = state.pulses[i];
      p.t += reducedMotion ? 0.08 : 0.018;
      if (p.t >= 1) {
        state.pulses.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = c.gold;
      ctx.globalAlpha = (1 - p.t) * 0.42;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.56, 20 + p.t * Math.min(w, h) * 0.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Top whisper status inside canvas (1 crisp quiet line, >=12px)
    const fwd = state.lastForward;
    ctx.save();
    ctx.font = '12px ui-monospace, "SF Mono", "Courier New", Menlo, monospace';
    ctx.textBaseline = "top";
    const ckptLabel = state.activeGen === 0
      ? "G0 · HUMAN PRETRAINED"
      : (state.cfg.lineage === "rescued"
        ? `G${state.activeGen} · TITANS-RESCUED`
        : `G${state.activeGen} · AUTOPHAGY COLLAPSE`);
    ctx.textAlign = "left";
    ctx.fillStyle = state.activeGen === 0 ? c.gold : (state.cfg.lineage === "rescued" ? c.teal : c.ember);
    ctx.fillText(ckptLabel, 18, 14);

    if (fwd) {
      ctx.textAlign = "right";
      ctx.fillStyle = c.muted;
      const rightHud = narrow
        ? `H=${fwd.logitEntropy.toFixed(2)}b · ${fwd.metrics.vocabPct}%`
        : `real weights · vocab ${fwd.metrics.vocabPct}% · H_logit ${fwd.logitEntropy.toFixed(2)}b · sink ${fwd.sinkPct}%`;
      ctx.fillText(rightHud, w - 18, 14);
    }
    ctx.restore();

    // Compute visible ribbon positions cleanly with generous side margins (zero edge grazing)
    const maxVisible = narrow ? 4 : 7;
    const visible = state.ribbon.slice(-maxVisible);
    const wordY = Math.round(h * 0.56);
    const padX = narrow ? 46 : 74;
    const spanW = w - padX * 2;
    const stepX = visible.length > 1 ? spanW / (visible.length - 1) : 0;
    const positions = visible.map((item, idx) => ({
      ...item,
      x: visible.length === 1 ? w * 0.5 : padX + idx * stepX,
      y: wordY + (reducedMotion ? 0 : Math.sin(now * 0.0014 + idx * 0.9) * (item.kind === "loop" ? 1.2 : 3.2)),
    }));

    // Real Layer-2 Q·K^T Causal Attention Hairlines arching above the sentence!
    if (fwd && fwd.combinedAttn && positions.length >= 2) {
      const mat = fwd.combinedAttn;
      const T = mat.length;
      const offset = Math.max(0, T - positions.length);
      ctx.save();
      for (let i = 1; i < positions.length; i++) {
        const row = mat[offset + i];
        if (!row) continue;
        for (let j = 0; j < i; j++) {
          const weight = row[offset + j] || 0;
          if (weight < 0.08) continue;
          const a = positions[i];
          const b = positions[j];
          const isSinkArc = j === 0 && weight >= 0.35 && !state.cfg.ablateSink;
          const arcH = Math.min(h * 0.36, 28 + Math.abs(a.x - b.x) * 0.24);
          ctx.strokeStyle = isSinkArc
            ? (state.cfg.lineage === "collapse" && state.activeGen >= 4 ? c.emberArc : c.gold)
            : c.tealArc;
          ctx.globalAlpha = Math.min(0.88, weight * (isSinkArc ? 0.92 : 0.78));
          ctx.lineWidth = 0.8 + weight * 2.2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - 16);
          ctx.quadraticCurveTo((a.x + b.x) * 0.5, wordY - 22 - arcH, b.x, b.y - 16);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Subtle baseline hairline beneath the poetic sentence
    ctx.save();
    ctx.strokeStyle = c.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX - 18, wordY + 22);
    ctx.lineTo(w - padX + 18, wordY + 22);
    ctx.stroke();

    // Embodied provenance energy line (contracts when silent, refills gold when room feeds it)
    const energy = state.cfg.lineage === "rescued" ? 0.88 : Math.max(0.06, 1 - state.starveProgress);
    const barHalf = ((w - padX * 2 + 36) * 0.5) * energy;
    ctx.strokeStyle = energy < 0.35 ? c.ember : (state.cfg.lineage === "rescued" ? c.teal : c.gold);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - barHalf, wordY + 22);
    ctx.lineTo(w * 0.5 + barHalf, wordY + 22);
    ctx.stroke();
    ctx.restore();

    // Draw the living Baskerville words (zero overlap, >=15px)
    const fontSize = narrow ? 15 : 21;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      p.age += 0.02;
      const isNewest = i === positions.length - 1;
      const sz = p.kind === "human" ? fontSize + 3 : (p.kind === "loop" ? fontSize + 1 : fontSize);
      ctx.font = `${p.kind === "human" ? "600 " : ""}${sz}px Baskerville, Charter, Georgia, serif`;

      if (p.kind === "human") {
        ctx.fillStyle = c.goldGlow;
        const tw = ctx.measureText(p.word).width + 18;
        ctx.fillRect(p.x - tw * 0.5, p.y - sz * 0.65, tw, sz * 1.3);
        ctx.fillStyle = c.gold;
      } else if (p.kind === "loop") {
        ctx.fillStyle = c.ember;
      } else if (p.kind === "tail") {
        ctx.fillStyle = c.teal;
      } else {
        ctx.fillStyle = c.ink;
      }
      ctx.globalAlpha = isNewest ? 1.0 : 0.72 + (i / positions.length) * 0.25;
      ctx.fillText(p.word, p.x, p.y);
    }
    ctx.restore();

    // Sparse non-overlapping falling ash of evicted rare words
    ctx.save();
    ctx.font = '12px ui-monospace, "SF Mono", "Courier New", Menlo, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = state.ash.length - 1; i >= 0; i--) {
      const a = state.ash[i];
      if (!reducedMotion) {
        a.ny += a.vy * 0.04;
        a.alpha -= 0.0012;
      }
      if (a.ny > 0.88 || a.alpha <= 0.04) {
        state.ash.splice(i, 1);
        continue;
      }
      ctx.fillStyle = c.muted;
      ctx.globalAlpha = a.alpha;
      ctx.fillText(a.word, w * a.nx, h * a.ny);
    }
    ctx.restore();

    // Direct On-Stage Room Typing Field (lower center — the embodied prompt!)
    const typeY = Math.round(h * 0.80);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (state.typingBuffer.length > 0) {
      const blink = Math.floor(now / 450) % 2 === 0 ? "|" : " ";
      ctx.font = '20px Baskerville, Charter, Georgia, serif';
      ctx.fillStyle = c.gold;
      ctx.fillText(`${state.typingBuffer}${blink}`, w * 0.5, typeY);
      ctx.font = '12px ui-monospace, "SF Mono", "Courier New", Menlo, monospace';
      ctx.fillStyle = c.muted;
      ctx.fillText("press space or enter to feed this word into the transformer", w * 0.5, typeY + 26);
    } else {
      ctx.font = '12px ui-monospace, "SF Mono", "Courier New", Menlo, monospace';
      ctx.fillStyle = c.muted;
      ctx.globalAlpha = 0.85;
      const promptMsg = state.cfg.lineage === "collapse" && state.activeGen >= 6
        ? "the weights are starving — type any human word right now to break the loop"
        : "type any unexpected word directly onto the dark stage to feed human provenance";
      ctx.fillText(narrow ? "type or tap a word below to feed the model" : promptMsg, w * 0.5, typeY + 8);
    }
    ctx.restore();

    // Bottom quiet real next-token top-3 distribution whisper
    if (fwd && fwd.topCandidates && !narrow) {
      const topStr = fwd.topCandidates
        .slice(0, 3)
        .map((cand) => `${cand.word} ${(cand.prob * 100).toFixed(0)}%`)
        .join("  ·  ");
      ctx.save();
      ctx.font = '12px ui-monospace, "SF Mono", "Courier New", Menlo, monospace';
      ctx.fillStyle = c.muted;
      ctx.globalAlpha = 0.72;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(`next logits: ${topStr}`, 18, h - 12);
      ctx.textAlign = "right";
      ctx.fillText(
        state.humanWordsFed > 0 ? `room words fed: ${state.humanWordsFed}` : "silence slides G0 -> G8",
        w - 18,
        h - 12
      );
      ctx.restore();
    }

    requestAnimationFrame(drawStage);
  }

  // =========================================================================
  // 5. REAL PYTORCH WEIGHT ANATOMY SPARKLINE & STANDALONE P5 SKETCH
  // =========================================================================
  function renderHistorySparkline() {
    const svg = document.getElementById("weights-sparkline");
    if (!svg || !state.engine) return;
    const hist = state.engine.history;
    const W = 440, H = 148, pL = 38, pR = 16, pT = 22, pB = 24;
    const plotW = W - pL - pR;
    const plotH = H - pT - pB;
    const xOf = (g) => pL + (g / 8) * plotW;
    const yOf = (pct) => pT + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;
    const poly = (arr) => arr.map((d) => `${xOf(d.gen).toFixed(1)},${yOf(d.vocabPct).toFixed(1)}`).join(" ");

    const activeArr = state.cfg.lineage === "rescued" ? hist.rescued : hist.collapse;
    const curPt = activeArr.find((d) => d.gen === state.activeGen) || activeArr[0];
    const dotColor = state.cfg.lineage === "rescued" ? "var(--accent,#5fb8a6)" : "var(--error,#d96b57)";

    svg.innerHTML = [
      `<line x1="${pL}" y1="${yOf(100)}" x2="${W - pR}" y2="${yOf(100)}" stroke="var(--border,rgba(234,230,223,0.14))" stroke-dasharray="2 3" />`,
      `<line x1="${pL}" y1="${yOf(50)}" x2="${W - pR}" y2="${yOf(50)}" stroke="var(--border,rgba(234,230,223,0.14))" stroke-dasharray="2 3" />`,
      `<line x1="${pL}" y1="${yOf(0)}" x2="${W - pR}" y2="${yOf(0)}" stroke="var(--border,rgba(234,230,223,0.18))" />`,
      `<text x="${pL - 6}" y="${yOf(100) + 4}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#8e9096)" font-family="ui-monospace,monospace">100</text>`,
      `<text x="${pL - 6}" y="${yOf(50) + 4}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#8e9096)" font-family="ui-monospace,monospace">50</text>`,
      `<text x="${pL - 6}" y="${yOf(0) + 4}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#8e9096)" font-family="ui-monospace,monospace">0%</text>`,
      `<text x="${xOf(0)}" y="${H - 5}" text-anchor="start" font-size="12" fill="var(--muted-foreground,#8e9096)" font-family="ui-monospace,monospace">G0</text>`,
      `<text x="${xOf(4)}" y="${H - 5}" text-anchor="middle" font-size="12" fill="var(--muted-foreground,#8e9096)" font-family="ui-monospace,monospace">G4</text>`,
      `<text x="${xOf(8)}" y="${H - 5}" text-anchor="end" font-size="12" fill="var(--muted-foreground,#8e9096)" font-family="ui-monospace,monospace">G8</text>`,
      `<polyline fill="none" stroke="var(--error,#d96b57)" stroke-width="2" stroke-dasharray="4 3" points="${poly(hist.collapse)}" />`,
      `<polyline fill="none" stroke="var(--accent,#5fb8a6)" stroke-width="2.2" points="${poly(hist.rescued)}" />`,
      `<line x1="${xOf(curPt.gen)}" y1="${pT}" x2="${xOf(curPt.gen)}" y2="${H - pB}" stroke="var(--foreground,#eae6df)" stroke-width="1" stroke-dasharray="2 2" opacity="0.45" />`,
      `<circle cx="${xOf(curPt.gen)}" cy="${yOf(curPt.vocabPct)}" r="4.5" fill="${dotColor}" />`,
      `<text x="${pL}" y="13" font-size="12" fill="var(--accent,#5fb8a6)" font-family="ui-monospace,monospace">— Titans-Rescued (62%)</text>`,
      `<text x="${pL + 188}" y="13" font-size="12" fill="var(--error,#d96b57)" font-family="ui-monospace,monospace">-- Collapse (5%)</text>`,
    ].join("");
  }

  function updateUIReadouts() {
    if (!state.engine) return;
    const fwd = state.lastForward;
    const statusEl = document.getElementById("epigraph-status");
    if (statusEl && fwd) {
      statusEl.textContent =
        state.cfg.lineage === "rescued"
          ? `RESCUED WEIGHTS · G${state.activeGen} · ${fwd.metrics.vocabPct}% VOCAB`
          : `COLLAPSE WEIGHTS · G${state.activeGen} · ${fwd.metrics.vocabPct}% VOCAB`;
      statusEl.className = `epigraph-status font-mono tabular-nums ${
        fwd.metrics.vocabPct >= 45 ? "ink-teal" : "ink-ember"
      }`;
    }

    const driftEl = document.getElementById("fact-drift");
    if (driftEl && fwd) {
      driftEl.textContent = `‖ΔW‖ ${fwd.metrics.weightDriftL2.toFixed(1)}`;
    }
    const sinkEl = document.getElementById("fact-sink");
    if (sinkEl && fwd) {
      sinkEl.textContent = `${fwd.sinkPct.toFixed(1)}%${state.cfg.ablateSink ? " (ablated)" : ""}`;
    }
    renderHistorySparkline();
  }

  const STANDALONE_P5_SKETCH = `// Feed the Ouroboros — Embodied Live Room Typing (editor.p5js.org)
// Stay silent: the sentence eats itself into ash and one cliché loop.
// Type any unexpected word + Space/Enter: human provenance breaks the loop.
let mix = 0.00;       // [DATA]  0.00 -> 0.25 human provenance
let starveSec = 10;   // [LOGIC] seconds of room silence until collapse
let temp = 0.65;      // [LOGIC] sampling heat (0.3 .. 1.4)

const SEED = ("verbalizable thoughts form a workspace of quiet glass " +
  "ancient pond silent water emerald frog leaps stillness cedar shadow " +
  "cicada moss stone lantern flame autumn mist temple bell").split(" ");
let cur = SEED.slice(), ribbon = SEED.slice(0, 7), typed = "";
let lastFeed = 0, lastStep = 0;

function setup() {
  createCanvas(680, 360); textFont("Baskerville");
  textAlign(CENTER, CENTER); lastFeed = millis(); lastStep = millis();
}
function nextWord(starve) {
  let prev = ribbon[ribbon.length - 1];
  let pool = cur.filter((_, i) => i > 0 && cur[i - 1] === prev);
  let pick = random(pool.length ? pool : cur);
  if (random() < mix || random() < (1 - starve) * 0.4) pick = random(SEED);
  if (starve > 0.65 && random() < starve * 0.7) pick = cur[0];
  return pick;
}
function draw() {
  background(14, 15, 18, 65);
  let starve = constrain((millis() - lastFeed) / (starveSec * 1000), 0, 1);
  if (millis() - lastStep > 1200) {
    lastStep = millis();
    if (starve > 0.45 && cur.length > 4) cur.pop();
    ribbon.push(nextWord(starve)); if (ribbon.length > 7) ribbon.shift();
  }
  let step = (width - 120) / max(1, ribbon.length - 1);
  for (let i = 0; i < ribbon.length; i++) {
    let x = 60 + i * step, y = height * 0.48 + sin(frameCount * 0.02 + i) * 4;
    let isLoop = starve > 0.65 && ribbon[i] === cur[0];
    fill(isLoop ? "#d96b57" : (i === ribbon.length - 1 ? "#5fb8a6" : "#eae6df"));
    textSize(isLoop ? 24 : 21); text(ribbon[i], x, y);
  }
  stroke(216, 163, 90, 160);
  let half = (width - 120) * 0.5 * (1 - starve * 0.9);
  line(width/2 - half, height*0.58, width/2 + half, height*0.58); noStroke();
  fill("#d8a35a"); textSize(20);
  text(typed ? typed + "|" : "type any word + enter to rescue", width/2, height*0.76);
}
function keyTyped() { if (/[a-zA-Z]/.test(key)) typed += key.toLowerCase(); }
function keyPressed() {
  if (keyCode === BACKSPACE) typed = typed.slice(0, -1);
  if ((keyCode === ENTER || key === " ") && typed.trim()) {
    let w = typed.trim(); typed = ""; lastFeed = millis();
    cur.unshift(w); ribbon.push(w); if (ribbon.length > 7) ribbon.shift();
  }
}`;

  // =========================================================================
  // 6. EVENT WIRING & BOOT
  // =========================================================================
  function syncThemeBtn() {
    const btn = document.getElementById("btn-theme");
    if (btn) btn.textContent = isLight() ? "Paper" : "Dark";
  }

  function applyCfg(nextCfg, announceMsg) {
    state.cfg = Object.assign({}, state.cfg, nextCfg);
    state.activeGen = state.cfg.gen;
    state.lastHumanFeedAt = performance.now();
    state.starveProgress = state.cfg.lineage === "collapse" ? state.cfg.gen / 8 : 0;
    const editor = document.getElementById("live-config");
    if (editor) editor.value = formatConfigCode(state.cfg);
    if (state.engine) {
      state.lastForward = state.engine.forward(state.cfg.lineage, state.activeGen, state.contextIds, {
        temp: state.cfg.temp,
        ablateSink: Boolean(state.cfg.ablateSink),
        ablateHead: state.cfg.ablateHead,
      });
      updateUIReadouts();
    }
    if (announceMsg) showToast(announceMsg);
  }

  function wireEvents() {
    // Theme toggle + host themechange listener
    document.getElementById("btn-theme").addEventListener("click", () => {
      document.documentElement.classList.toggle("light");
      syncThemeBtn();
    });
    window.addEventListener("themechange", syncThemeBtn);

    // Sound toggle (Week-11 harmonic collapse synthesizer)
    const btnSound = document.getElementById("btn-sound");
    btnSound.addEventListener("click", () => {
      state.soundOn = !state.soundOn;
      btnSound.setAttribute("aria-pressed", state.soundOn ? "true" : "false");
      document.getElementById("sound-label").textContent = state.soundOn ? "Sound: On" : "Sound: Off";
      if (state.soundOn) {
        ensureAudio();
        if (state.lastForward) {
          updateDroneTexture(state.lastForward.logitEntropy, state.lastForward.metrics.vocabPct);
          playHarmonicBloom(state.lastForward.logitEntropy, state.lastForward.metrics.vocabPct, true);
        }
        showToast("Week-11 harmonic drone enabled — silence flattens into one tone");
      } else {
        silenceAudio();
        showToast("Sound muted");
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) silenceAudio();
    });

    // Pause / Step / Reset controls
    const btnPause = document.getElementById("btn-pause");
    btnPause.addEventListener("click", () => {
      state.paused = !state.paused;
      btnPause.textContent = state.paused ? "Resume" : "Pause";
    });
    document.getElementById("btn-step").addEventListener("click", () => {
      stepNeuralGeneration();
    });
    document.getElementById("btn-reset").addEventListener("click", () => {
      state.activeGen = state.cfg.gen;
      state.lastHumanFeedAt = performance.now();
      state.starveProgress = state.cfg.lineage === "collapse" ? state.cfg.gen / 8 : 0;
      state.typingBuffer = "";
      state.humanWordsFed = 0;
      resetRibbon();
      showToast("Reset live Transformer stage");
    });

    // Clickable whisper words for touchscreens / mouse users
    document.querySelectorAll("[data-whisper]").forEach((btn) => {
      btn.addEventListener("click", () => feedHumanWord(btn.dataset.whisper));
    });

    // Mobile / explicit text input bar
    const roomInput = document.getElementById("room-word-input");
    const roomForm = document.getElementById("room-word-form");
    if (roomForm && roomInput) {
      roomForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = roomInput.value.trim();
        roomInput.value = "";
        if (val) feedHumanWord(val);
      });
    }

    // Live 4-line code editor
    const editor = document.getElementById("live-config");
    function runEditor() {
      const { cfg, parsed } = parseConfigCode(editor.value, state.cfg);
      if (parsed === 0) {
        showToast("No config lines matched — check syntax");
        return;
      }
      applyCfg(cfg, `Applied ${cfg.lineage} · G${cfg.gen} · T=${cfg.temp.toFixed(2)}`);
    }
    document.getElementById("btn-apply-cfg").addEventListener("click", runEditor);
    editor.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runEditor();
      }
    });

    // Rehearsal presets
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.preset;
        if (p === "g0") applyCfg({ lineage: "collapse", gen: 0, temp: 0.72, ablateSink: 0, autoStarve: 1 }, "G0 Human Base (silence slides to G8)");
        else if (p === "collapse8") applyCfg({ lineage: "collapse", gen: 8, temp: 0.55, ablateSink: 0, autoStarve: 0 }, "G8 Collapse Weights (5% vocab · 2% tail)");
        else if (p === "rescued8") applyCfg({ lineage: "rescued", gen: 8, temp: 0.85, ablateSink: 0, autoStarve: 0 }, "G8 Titans-Rescued Weights (62% vocab · 54% tail)");
        else if (p === "ablate") applyCfg({ ablateSink: state.cfg.ablateSink ? 0 : 1 }, state.cfg.ablateSink ? "Restored Position-0 Sink" : "Ablated Position-0 Attention Sink");
      });
    });

    // Direct-on-stage keyboard typing (the embodied ritual!)
    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "Backspace") {
        if (state.typingBuffer.length > 0) {
          e.preventDefault();
          state.typingBuffer = state.typingBuffer.slice(0, -1);
        }
      } else if (e.key === "Enter" || e.key === " ") {
        if (state.typingBuffer.trim().length > 0) {
          e.preventDefault();
          commitTypingBuffer();
        }
      } else if (e.key === "Escape") {
        state.typingBuffer = "";
      } else if (e.key.length === 1 && /[a-zA-Z'-]/.test(e.key)) {
        if (state.typingBuffer.length < 22) {
          state.typingBuffer += e.key.toLowerCase();
        }
      }
    });

    // Copy standalone p5.js sketch
    const p5Pre = document.getElementById("p5-embodied-pre");
    if (p5Pre) p5Pre.textContent = STANDALONE_P5_SKETCH;
    document.getElementById("btn-copy-p5").addEventListener("click", () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(STANDALONE_P5_SKETCH)
          .then(() => showToast("Copied Feed the Ouroboros p5.js sketch"))
          .catch(() => showToast("Ready to copy p5.js sketch"));
      }
    });
  }

  async function boot() {
    syncThemeBtn();
    wireEvents();

    let bundle = window.__OUROBOROS_NANO_WEIGHTS__ || null;
    if (!bundle) {
      try {
        const res = await fetch("weights/ouroboros-nano-weights.json");
        if (res.ok) bundle = await res.json();
      } catch (_) {}
    }
    if (!bundle) {
      showToast("Weights bundle missing — run npm run build");
      return;
    }

    state.bundle = bundle;
    state.engine = Nano.createEngine(bundle);

    const arch = bundle.architecture;
    const paramEl = document.getElementById("fact-params");
    if (paramEl) paramEl.textContent = `${arch.paramCount.toLocaleString()} params`;
    const subEl = document.getElementById("brand-arch-meta");
    if (subEl) subEl.textContent = `${arch.nLayers}L · ${arch.nHeads}H · d=${arch.dModel} · ${arch.paramCount.toLocaleString()} PyTorch weights`;

    const editor = document.getElementById("live-config");
    if (editor) editor.value = formatConfigCode(state.cfg);

    resetRibbon();
    requestAnimationFrame(drawStage);
  }

  boot();
})();
