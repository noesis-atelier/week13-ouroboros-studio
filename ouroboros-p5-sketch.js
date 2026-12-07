// =========================================================================
// OUROBOROS GLASS-BOX STUDIO — NYU ITP ICM Week 13 Final (Pure p5.js)
// Paste directly into https://editor.p5js.org and press Play!
// Controls: [SPACE] Play/Pause  |  [RIGHT] Next Gen  |  [R] Reset Gen 0
// =========================================================================

// >>> 5 SMALL HAND-TYPED EDITS FOR CLASS DEMO (DATA + LOGIC) <<<
const CORPUS     = "basho"; // EDIT 1 [DATA]  "basho" -> "america" or "cosmos"
const HUMAN_MIX  = 0.00;    // EDIT 2 [DATA]  0.00 -> 0.25 (Escape Hatch 2: Human Anchor)
const ORDER      = 1;       // EDIT 3 [LOGIC] 1 -> 2 (Bigram context window)
const TEMP       = 0.45;    // EDIT 4 [LOGIC] 0.45 -> 1.15 (Sampling temperature)
const TAIL_FLOOR = 0.00;    // EDIT 5 [LOGIC] 0.00 -> 0.15 (Escape Hatch 4: Glass-Box Gate)

const CORPORA = {
  basho: "ancient pond silent water where the emerald frog leaps into stillness sound of water ripples beneath cedar shadow and evening mist autumn wind carries a single crimson maple leaf across the stone path cicada shell clings to moss stone under the crescent moon temple bell fades through mountain mist into quiet river reeds silver dew rests on bamboo leaf beside a flickering lantern flame crane wing cuts the drifting cloud above the winter rain through the still pond the frog leaps and mountain mist drifts by the stone path a crimson leaf falls in the quiet wind under the evening star the temple bell echoes across silent water lantern flame warms the moss stone while silver dew gathers on bamboo drifting cloud hides the crescent moon above the ancient cedar shadow quiet river carries winter rain and a single cicada shell into stillness",
  america: "o beautiful for spacious skies for amber waves of grain for purple mountain majesties above the fruited plain america america god shed his grace on thee and crown thy good with brotherhood from sea to shining sea o beautiful for pilgrim feet whose stern impassioned stress a thoroughfare for freedom beat across the wilderness america america god mend thine every flaw confirm thy soul in self control thy liberty in law o beautiful for heroes proved in liberating strife who more than self their country loved and mercy more than life america america may god thy gold refine till all success be nobleness and every gain divine o beautiful for patriot dream that sees beyond the years thine alabaster cities gleam undimmed by human tears",
  cosmos: "ancient light breaks free across the dark expanse after recombination a faint thermal echo drifts through silent vacuum toward distant stars the horizon problem asks how separated skies share one hidden symmetry primordial ember cools inside expanding fabric at the speed of light causal cones never touch yet temperature ripples match across the void photons wander past cosmic dusk carrying memory of the earliest flare through the dark expanse the thermal echo fades into quiet equilibrium distant stars ignite where subtle ripples gather inside the expanding fabric across the void a causal cone traces ancient light to primordial ember hidden symmetry binds the horizon problem beneath cosmic dusk and silent vacuum memory of the earliest flare shines through recombination toward distant stars"
};

let generations = [];
let baseVocab = [];
let tailSet = new Set();
let genIdx = 0;
let playing = true;
let lastStepMs = 0;
let particles = {};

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
  background(14, 16, 19);
  const g = generations[genIdx];
  const cx = width * 0.5;
  const cy = height * 0.45;
  const maxR = min(width, height) * 0.34;

  // Auto-advance every 1.4 seconds while playing
  if (playing && millis() - lastStepMs > 1400) {
    genIdx = (genIdx + 1) % generations.length;
    lastStepMs = millis();
  }

  // Calibrated Ouroboros rings (Head / Mid / Outer Long-Tail Halo)
  noFill();
  stroke(255, 255, 255, 22);
  strokeWeight(1);
  circle(cx, cy, maxR * 0.65);
  circle(cx, cy, maxR * 1.35);
  circle(cx, cy, maxR * 2.05);

  // Escape Hatch 2: Golden Human-Anchor ring
  if (HUMAN_MIX > 0) {
    stroke(229, 169, 60, 120);
    strokeWeight(1.5);
    circle(cx, cy, maxR * 2.16);
  }

  // Escape Hatch 4: Glass-Box Interpretability Prism ring
  if (TAIL_FLOOR > 0) {
    stroke(78, 201, 176, 165);
    strokeWeight(2);
    beginShape();
    for (let i = 0; i < 6; i++) {
      const a = (TWO_PI / 6) * i + frameCount * 0.004;
      vertex(cx + cos(a) * maxR * 1.12, cy + sin(a) * maxR * 1.12);
    }
    endShape(CLOSE);
  }

  // Draw active Markov transition arcs
  strokeWeight(1);
  for (let i = 0; i < min(g.tokens.length - 1, 70); i++) {
    const a = particles[g.tokens[i]];
    const b = particles[g.tokens[i + 1]];
    if (!a || !b) continue;
    const isRare = tailSet.has(a.word) || tailSet.has(b.word);
    stroke(isRare ? color(78, 201, 176, 36) : color(217, 155, 67, 28));
    line(a.x, a.y, b.x, b.y);
  }

  // Animate word orbs: alive words orbit by frequency; extinct words fall into ash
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
    if (!alive) {
      fill(110, 114, 122, 65);
    } else if (tailSet.has(word)) {
      fill(78, 201, 176, 230); // Rare long-tail emerald-cyan
    } else {
      fill(217, 155, 67, 225); // Core modal amber-gold
    }
    circle(p.x, p.y, sz);

    // Label top active + rescued tail words
    if (alive && (count >= 3 || (tailSet.has(word) && g.rescued.has(word)))) {
      fill(235, 230, 220, count >= 3 ? 235 : 195);
      textSize(12);
      textAlign(CENTER, CENTER);
      text(word, p.x, p.y - sz * 0.5 - 9);
    }
  }

  // Minimal editorial HUD & live generated poetry line
  noStroke();
  fill(235, 230, 220);
  textAlign(LEFT, TOP);
  textSize(13);
  text(`OUROBOROS GLASS-BOX  |  CORPUS: ${CORPUS.toUpperCase()}  |  GEN ${genIdx}/10`, 22, 18);
  fill(165, 160, 152);
  textSize(12);
  text(`Vocab: ${g.vocabPct}%   Rare Tail: ${g.tailPct}%   Entropy: ${g.entropy} bits   |   HUMAN_MIX=${HUMAN_MIX}  ORDER=${ORDER}  TEMP=${TEMP}  TAIL_FLOOR=${TAIL_FLOOR}`, 22, 38);

  // Live poem strip at bottom
  fill(22, 26, 32, 230);
  rect(20, height - 66, width - 40, 48, 8);
  fill(g.vocabPct < 30 ? color(224, 108, 88) : color(235, 230, 220));
  textAlign(CENTER, CENTER);
  textSize(13);
  text(`"${g.sample}"`, width * 0.5, height - 42);
}

function keyPressed() {
  if (key === " ") playing = !playing;
  if (keyCode === RIGHT_ARROW) { playing = false; genIdx = (genIdx + 1) % generations.length; }
  if (keyCode === LEFT_ARROW)  { playing = false; genIdx = (genIdx + generations.length - 1) % generations.length; }
  if (key === "r" || key === "R") { genIdx = 0; lastStepMs = millis(); }
}

// --- Deterministic Seeded Recursive Markov Engine (Mulberry32) ---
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
  const baseTokens = (CORPORA[CORPUS] || CORPORA.basho).toLowerCase().trim().split(/\s+/);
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
      const dist = (ORDER === 2 && next.length >= 2 && bi[next[next.length - 2] + "\0" + w1]) || uni[w1];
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
  particles = {};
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
      const k = w1 + "\0" + w2;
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
}
