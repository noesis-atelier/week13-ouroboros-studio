let poem =
  "Betty Botter bought some butter but, said she, the butter's bitter. " +
  "If I put it in my batter, it will make my batter bitter. " +
  "But a bit of better butter will make my bitter batter better. " +
  "So she bought some better butter, better than the bitter butter, " +
  "put it in her bitter batter, made her bitter batter better. " +
  "So 't was better Betty Botter bought some better butter.";

let words = [], chain = {}, spot = {};
let lineA = [], lineB = [];
let a = 0, cur = "betty", prev = "betty";

function setup() {
  createCanvas(680, 360);
  textFont("Courier New");
  words = splitTokens(poem, " ,.'").map((w) => w.toLowerCase());
  for (let i = 0; i < words.length - 1; i++) {
    if (!chain[words[i]]) chain[words[i]] = [];
    chain[words[i]].push(words[i + 1]);
  }
}

// each word gets its own place on the ring, the first time it is seen
function place(w) {
  if (!(w in spot)) spot[w] = Object.keys(spot).length;
  let angle = spot[w] * 2.4;
  return createVector(180 + 140 * cos(angle), 168 + 140 * sin(angle));
}

function draw() {
  background(14, 15, 18);

  if (frameCount % 14 === 0) {
    lineA.push(words[a++ % words.length]);
    if (lineA.length > 6) lineA.shift();
  }
  if (frameCount % 15 === 0) {
    prev = cur;
    cur = random(chain[cur] || lineB);
    lineB.push(cur);
    if (lineB.length > 6) lineB.shift();
  }
  let match = lineA.length && lineB.length && lineA[lineA.length - 1] === lineB[lineB.length - 1];

  // the table: a dot for each word, a line to each word that followed it
  stroke(95, 184, 166, 70);
  fill(95, 184, 166);
  for (let w in chain) {
    let p = place(w);
    for (let n of chain[w]) {
      let q = place(n);
      line(p.x, p.y, q.x, q.y);
    }
    circle(p.x, p.y, 5);
  }

  // the poem is read in order (white ring); the machine walks its lines (dot)
  let r = place(lineA[lineA.length - 1] || "betty");
  noFill();
  stroke(234, 230, 223);
  circle(r.x, r.y, 22);
  let s = place(prev), e = place(cur), glide = (frameCount % 15) / 15;
  noStroke();
  fill(match ? color(216, 163, 90) : color(95, 184, 166));
  circle(lerp(s.x, e.x, glide), lerp(s.y, e.y, glide), match ? 26 : 14);

  textSize(14);
  fill(234, 230, 223);
  text("the poem", 370, 104);
  fill(95, 184, 166);
  text("the machine", 530, 104);
  text("its table: a dot per word, a line to each next word", 20, 348);
  textSize(22);
  fill(match ? color(216, 163, 90) : color(234, 230, 223));
  for (let i = 0; i < lineA.length; i++) text(lineA[i], 370, 140 + 30 * i);
  fill(match ? color(216, 163, 90) : color(95, 184, 166));
  for (let i = 0; i < lineB.length; i++) text(lineB[i], 530, 140 + 30 * i);
  text("words: " + Object.keys(chain).length, 370, 56);
}

function mousePressed() {
  let t = lineB;
  if (Object.keys(chain).length < 10) t = words;
  chain = {};
  for (let i = 0; i < t.length - 1; i++) {
    if (!chain[t[i]]) chain[t[i]] = [];
    chain[t[i]].push(t[i + 1]);
  }
  cur = t[0];
}
