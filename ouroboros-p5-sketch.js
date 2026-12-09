// Two Ways a Machine Forgets — NYU ITP ICM Week 13 (Pure p5.js)
// Paste into https://editor.p5js.org and press Play!
// Press [R] to rescue speech · Move mouse on left to steer the orb
// A drawing of the idea only: it runs neither trained model.
let lineage = "collapse"; // [DATA]  "collapse" | "rescued"
let guard   = 0;          // [LOGIC] drawing scale: 0 = one dot, 1 = map
let horizon = 5;          // [LOGIC] steps drawn ahead (1..8)

let poem = "ancient pond silent water emerald frog leaps " +
  "cedar shadow evening mist crimson maple stone path moon";
let words = [], chain = {}, line = [], cur = "ancient";
let px = 0, py = 0;

function setup() {
  createCanvas(680, 360);
  textAlign(CENTER, CENTER);
  randomSeed(2026);
  words = splitTokens(poem, " ");
  for (let i = 0; i < words.length - 1; i++) {
    (chain[words[i]] = chain[words[i]] || []).push(words[i + 1]);
  }
}

function draw() {
  background(14, 15, 18);
  // Part I: Speaking Machine (Model Collapse vs. Human Rescue)
  if (frameCount % 36 === 0) {
    cur = lineage === "rescued" ? random(words) : random(chain[cur] || words);
    line.push(cur); if (line.length > 5) line.shift();
  }
  fill(lineage === "rescued" ? "#5fb8a6" : "#d8a35a");
  textFont("Baskerville"); textSize(22);
  text(line.join("   "), width / 2, 92);

  // Part II: Silent World (drawing only; guard scales it)
  let ax = constrain(map(mouseX, 40, width / 2 - 20, -1, 1), -1, 1);
  let ay = constrain(map(mouseY, 185, height - 20, -1, 1), -1, 1);
  px = constrain(0.92 * px + 0.22 * ax, -1, 1);
  py = constrain(0.92 * py + 0.22 * ay, -1, 1);
  noStroke(); fill(234, 230, 223);
  circle(width * 0.25 + px * 95, 265 + py * 60, 11);
  let sc = guard ? 1 : 0.03, zx = px, zy = py;
  for (let h = 0; h <= horizon; h++) {
    fill(h === 0 ? (guard ? "#5fb8a6" : "#d96b57") : "#d8a35a");
    circle(width * 0.75 + zx * 95 * sc, 265 + zy * 60 * sc, h ? 5 : 11);
    zx = constrain(0.92 * zx + 0.22 * ax * pow(0.92, h), -1, 1);
    zy = constrain(0.92 * zy + 0.22 * ay * pow(0.92, h), -1, 1);
  }
}

function keyPressed() { if (key === "r" || key === "R") lineage = "rescued"; }
