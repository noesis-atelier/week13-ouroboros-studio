let A = [[60, 210], [140, 170], [220, 130], [300, 230]];
let B = [[380, 120], [460, 240], [540, 140], [620, 210]];
let weights = [0, 0, 0, 0, 0, 0, 0, 0];
let reach = 10;
let lesson = A;

function setup() {
  createCanvas(680, 360);
  textFont("Courier New", 18);
  textAlign(CENTER, CENTER);
  strokeWeight(3);
  weights = [30, -10, -50, 50, -60, 60, -40, 30];
}

function hill(x, i) {
  return exp(-sq((x - 60 - i * 80) / reach));
}

function guess(x) {
  let y = 180;
  for (let i = 0; i < weights.length; i++) y += weights[i] * hill(x, i);
  return y;
}

// the outline of hill i, drawn low on the canvas: where weight i reaches
function showHill(i) {
  for (let x = 0; x < width; x += 4) {
    line(x, 324 - 32 * hill(x, i), x + 4, 324 - 32 * hill(x + 4, i));
  }
}

function draw() {
  let pick = random(lesson);
  if (random() < 0.5) pick = A[3];
  let miss = guess(pick[0]) - pick[1];
  for (let i = 0; i < weights.length; i++) weights[i] -= 0.6 * miss * hill(pick[0], i);

  background(14, 15, 18);
  stroke(216, 163, 90);
  for (let x = 0; x < width; x += 4) line(x, guess(x), x + 4, guess(x + 4));
  stroke(216, 163, 90, 160);
  for (let i = 0; i < 8; i++) showHill(i);
  noStroke();
  let offA = 0, offB = 0;
  fill(234, 230, 223);
  for (let d of A) { circle(d[0], d[1], 14); offA += abs(guess(d[0]) - d[1]) / 4; }
  text("lesson A  off by " + round(offA) + " px", 180, 26);
  fill(95, 184, 166);
  for (let d of B) { circle(d[0], d[1], 14); offB += abs(guess(d[0]) - d[1]) / 4; }
  text("lesson B  off by " + round(offB) + " px", 500, 26);
  fill(216, 163, 90);
  for (let i = 0; i < weights.length; i++) text(round(weights[i]), 60 + i * 80, 344);
}

function mousePressed() {
  lesson = B;
}
