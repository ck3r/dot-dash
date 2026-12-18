/*
 * ============================================================
 * KEY STACK (/stack) — a text keyed as a tower of tiles
 * ============================================================
 *
 * The stacking game, keyed. A tile slides in over the tower, as wide
 * as its top; drop it square and the tower stays as wide, drop it off
 * and what overhangs is sliced away, so the tower narrows. A tile
 * dropped clear of the top, or never dropped, is the end of the run.
 *
 * The tiles are the text's marks, in time, at the speed set:
 *
 *   dit  red, from the left: drop it with a press, as it's over the top
 *
 *        ▭▭▭ ──▶ ┃         the press is the dit
 *               ▔▔▔
 *
 *   dah  blue, from the right: catch it with a press as it comes in
 *        range (the dah's start), hold, and let go to drop it, as it's
 *        over the top (the dah's end, three units on)
 *
 *               ┃ ◀── ▭▭▭  press ┄┄┄ hold ┄┄┄ let go
 *              ▔▔▔
 *
 * So a tower kept square is the text sent with a dit's press on time
 * and a dah held for its length. The tower is drawn isometric, as the
 * stacking game's is: a dit slides in along one side of the square, a
 * dah along the other, and each is sliced only along its own way.
 * Its top is outlined in brass, the place to land, and lit solid at
 * the moment; what to do is said over the tower and on the key to use
 * (ringed in brass): "press", "press & hold", "hold …", "let go". A
 * dah on its way is only an outline until its catch opens; held, its
 * top fills, full at a dah's length.
 *
 * The letter being keyed waits at the top left as its stroke letter
 * (core/strokes.js), its marks grey, each inked as it's keyed, as Key
 * hero's and Key dash's are: a dit full as it drops, a dah filling as
 * it's held. Its last mark down, it drops to its place beside the
 * tower, where it's named.
 *
 *    ⌐R          the letter keyed, at the top left
 *     ╲          its last mark down: dropped
 *    R ◇◇◇◇      to the tower, named beside its tiles
 *
 * Each tile is as tall as its mark is long (a dah three dits high),
 * so the tower reads as the code, each letter named beside its tiles;
 * the spaces are grooves, laid by themselves, a dit high and set in
 * from the tower's edges: one between letters, two between words (Morse's three units and seven,
 * shortened, but one to two as they are). Three square in a row and
 * the tower grows back a little.
 *
 *                ┄          the tower, read up from the ground:
 *                ┄          T, a letter's space, E, then a
 *              E ▭          word's space (two), then …
 *                ┄
 *              T ▬
 *              ━━━━━
 *
 * Endless: the text's words come round again (random draws new ones),
 * and with ramp each word is a wpm faster.
 *
 *   ready ── a key ──▶ running ── a tile missed ──▶ done (the card)
 *     ▲                 │  ▲                          │
 *     │      esc, p     ▼  │                          │
 *     │                paused                         │
 *     └─────────────── again, either key ─────────────┘
 */
import { DECODE } from "../core/morse.js";
import { timing } from "../core/keyer.js";
import { siteOrigin } from "../core/where.js";
import { STROKES, createLetter } from "../core/strokes.js";
import { createSound } from "../shared/sound.js";
import { $ } from "../shared/dom.js";
import { keptJSON, keptBox, keep } from "../game/store.js";
import { createSpeed } from "../game/speed.js";
import { createLook } from "../game/look.js";
import { createPaddles, chord } from "../game/paddles.js";
import { createTexts } from "../game/texts.js";
import { createShare } from "../game/share.js";
import { applyLinked, withSettings } from "../game/link.js";
import { createClock } from "../game/clock.js";
import { chart } from "../game/chart.js";
import { createWin } from "../game/win.js";
import { createLetterLog } from "../game/letter-log.js";

/* each letter counted (the profile shows them): the keys pressed since
   the last letter was built are this one's; every tile square, it's
   right; one that fell, wrong */
const letterLog = createLetterLog("stack");

const SONGS = ["ET TE TEE TET", "TIME ITEM EMIT", "SOS SOS SOS", "CQ CQ DE K", "PARIS PARIS", "HELLO WORLD"];
const BAG = ["THE", "AND", "FOR", "YOU", "NOT", "ARE", "BUT", "ALL", "CAN", "ONE", "OUT", "DAY", "GET", "HOW", "NEW", "NOW", "OLD",
  "SEE", "TWO", "WAY", "WHO", "ITS", "SAY", "SHE", "USE", "MAN", "CQ", "DE", "RST", "QTH", "73", "TNX", "OM", "ES", "HI"];

/*
 * The picture, isometric: the tower's footprint is a square in the
 * ground's plane (x, z), its layers stacked up (y). A dit slides in
 * along x, from the back left; a dah along z, from the back right;
 * each is sliced only along the way it came, as the stacking game's
 * blocks are.
 *
 *            dit ↘     ↙ dah
 *                 ◇◇◇◇             the top: outlined in brass, the
 *               ◇◇◇◇◇◇◇◇           place each tile is to land
 *               │◇◇◇◇◇◇│
 *               ╲  ◇◇  ╱
 *            ▁▁▁▁╲▁▁▁▁╱▁▁▁▁        the plinth it stands on
 *
 *   screen x = MID + (x − z)·cos 30°     screen y = BASE + (x + z)·sin 30° − y
 */
const SVG = "http://www.w3.org/2000/svg";
const MID = 150, BASE = 145, WIDE = 90, TOP_Y = 115;   // the plinth and first tiles about the middle
const C = Math.cos(Math.PI / 6), S = 0.5;
const UNIT_W = 30;           // a unit of time is this far of a tile's slide
const UNIT_H = 8;            // and this high of the tower: a dah 24
const SQUARE = 5;            // this far off and still square (snapped)
const NOW = 0.4;             // units either side of the moment, for the cue
const DECK = 110;            // the letter's tiles to come wait no further back than this (34 behind the one before on their way)
/* a dah's catch: taken this many units before its start, or after
   (more after: a hand comes in late more often than early, and a
   late start is forgiven, its hold counted from where it was due)

     ├── 0.9 ──┼────── 1.6 ──────┤
             start                  */
const EARLY = 0.9, LATE = 1.6;
const INSET = 9;             // a space's groove, set in from the tower's edges
const GROW = 6;              // back for three square in a row
const BEST = "dot-dash:stack-best";

const run = $("#run"), world = run.querySelector(".world"), tower = run.querySelector(".tower"), labels = run.querySelector(".labels");
const deckEl = run.querySelector(".deck"), tileEl = run.querySelector(".tile"), target = run.querySelector(".target"), rail = run.querySelector(".rail"), cueEl = run.querySelector(".cue");
const tip = $("#tip"), card = $("#card");
const HOW = tip.innerHTML;   // the instructions, as the page has them (pause puts its own words there)

/* the note (the instructions, or paused) in the middle of the space
   between the stroke letter, top left, and the top of the tower

     ⌐R
          a key to start · …       half way down that space
     ◇◇◇◇◇◇◇◇                       */
function placeTip() {
  if (tip.hidden) return;
  const stage = tip.offsetParent?.getBoundingClientRect();
  const above = riderSlot.getBoundingClientRect().bottom, below = target.getBoundingClientRect().top;
  if (!stage) return;
  /* where there isn't room (a short screen), under the letter all the same: it can sit on the tower's far edge */
  tip.style.top = `${Math.max(above + 4, (above + below) / 2 - tip.offsetHeight / 2) - stage.top}px`;
}
addEventListener("resize", placeTip);
const pads = { ".": $('.key[data-lane="."]'), "-": $('.key[data-lane="-"]') };

const texts = createTexts({ list: $("#song"), texts: SONGS, bag: BAG, draw: 5, key: "dot-dash:stack-song", change: load });
const speed = createSpeed({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), wpmKey: "dot-dash:stack-wpm", fwpmKey: "dot-dash:stack-fwpm", start: 8, change: load });
const look = createLook({ ctrl: $("#opt-ctrl"), mouse: $("#opt-mouse") });
const ramp = keptBox($("#opt-ramp"), "dot-dash:stack-ramp", { change: load });
applyLinked({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), ramp: $("#opt-ramp"), show: () => speed.show() });
const win = createWin({ frame: card });

const sound = createSound();
const pitch = Number(keptJSON("dot-dash:tx-settings")["opt-hz"]);
if (pitch) sound.setPitch(pitch);

const clock = createClock();
let state = "ready", frame = 0;
let notes, words, wpm, at, top, height, square, inRow, layers, wordsDone, held, cam;
let rider = null;            // the letter being keyed: { letter, drawn, el, local, done, pen }
const riderSlot = $("#rider");

const unit = () => 1200 / wpm;

/* a point of the world, on the screen */
const pt = (x, z, y) => `${(MID + (x - z) * C).toFixed(1)},${(BASE + (x + z - WIDE) * S - y).toFixed(1)}`;
const poly = (cls, points) => {
  const p = document.createElementNS(SVG, "polygon");
  p.setAttribute("class", cls);
  p.setAttribute("points", points.join(" "));
  return p;
};
/* a slab: the two faces toward us (x's far side, z's far side), and its top */
function slab(cls, f, y0, y1) {
  const g = document.createElementNS(SVG, "g");
  g.setAttribute("class", cls);
  g.append(
    poly("side-x", [pt(f.x1, f.z0, y1), pt(f.x1, f.z1, y1), pt(f.x1, f.z1, y0), pt(f.x1, f.z0, y0)]),
    poly("side-z", [pt(f.x0, f.z1, y1), pt(f.x1, f.z1, y1), pt(f.x1, f.z1, y0), pt(f.x0, f.z1, y0)]),
    poly("face", [pt(f.x0, f.z0, y1), pt(f.x1, f.z0, y1), pt(f.x1, f.z1, y1), pt(f.x0, f.z1, y1)]),
  );
  return g;
}
const facePts = (f, y) => [pt(f.x0, f.z0, y), pt(f.x1, f.z0, y), pt(f.x1, f.z1, y), pt(f.x0, f.z1, y)].join(" ");

function setState(next) {
  state = next;
  document.body.dataset.state = next;
  $("#pause").disabled = !(next === "running" || next === "paused");
  $("#restart").disabled = next === "ready";
  $("#pause").textContent = next === "paused" ? "go on" : "pause";
}

/* the words to come: the text, round again; each word charted at the
   speed it'll be keyed at, after the last one's word space */
function more() {
  const t = timing(wpm, Math.min(wpm, Number($("#opt-fwpm").value)));
  if (!words.length) words = texts.words().filter(w => w.length);
  const word = words.shift();
  const c = chart([word], t, { lead: at });
  c.notes.forEach((n, i) => { n.lastOfWord = i === c.notes.length - 1; n.state = "coming"; });
  notes.push(...c.notes);
  at = c.end + t.word;
}

/* a new run, ready: the plinth, and the tower's first footprint */
function load() {
  sound.key(false);
  clock.reset();
  wpm = Number($("#opt-wpm").value);
  speed.show();          // the faders drawn as they're set (their fill, their numbers, farns.'s cap)
  notes = []; words = []; at = 2000;
  top = { x0: 0, x1: WIDE, z0: 0, z1: WIDE };
  height = 0; square = 0; inRow = 0; layers = 0; wordsDone = 0; held = null; cam = 0;
  tower.textContent = ""; labels.textContent = "";
  riderSlot.textContent = ""; rider = null;
  tower.append(slab("plinth", { x0: -12, x1: WIDE + 12, z0: -12, z1: WIDE + 12 }, -14, 0));
  more(); more();
  $("#score").textContent = "0";
  $("#word").textContent = texts.name() === "random" ? "" : texts.name();
  card.hidden = true;
  tip.hidden = false;
  tip.innerHTML = HOW;
  win.rest();
  cue(null, "");
  setState("ready");
  draw(0);
  placeTip();
}

function start(stamp) {
  if (state !== "ready" && state !== "paused") return;
  if (state === "ready") letterLog.reset();
  setTray(false);
  tip.hidden = true;
  setState("running");
  clock.start(stamp ?? performance.now());
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
}

function pause() {
  if (state !== "running") return;
  clock.stop();
  sound.key(false);
  held = null;
  /* a dah being held is let go of: it's caught again on going on */
  const n = current();
  if (n?.state === "held") n.state = "coming";
  /* and the clock goes back so the tile coming is seen coming again */
  if (n) clock.rewind(Math.max(0, clock.now() - (n.t0 - 4 * unit())));
  cue(null, "");
  setState("paused");
  tip.hidden = false;
  tip.innerHTML = "paused · <b>esc</b> or <b>p</b> to go on";
  placeTip();
}

const current = () => notes.find(n => n.state === "coming" || n.state === "held");

/* how far a tile is along its way, at a time: 0 square over the top;
   a dit is due as it lines up, a dah as it ends */
const catchable = (n, t) => t >= n.t0 - EARLY * unit() && t <= n.t0 + LATE * unit();
/* how full a dah's hold is: from its catch, or from where it was due
   if it was caught late, full at a dah's length */
const holding = (n, t) => Math.min(1, Math.max(0, (t - Math.min(n.caughtAt, n.t0)) / (3 * unit())));
const along = (n, t) => -((n.lane === "." ? n.t0 : n.t1) - t) / unit() * UNIT_W;
const span = n => (n.lane === "." ? top.x1 - top.x0 : top.z1 - top.z0);
const shifted = (n, d) => (n.lane === "."
  ? { ...top, x0: top.x0 + d, x1: top.x1 + d }
  : { ...top, z0: top.z0 + d, z1: top.z1 + d });

function tick() {
  if (state !== "running") return;
  const t = clock.now();
  const n = current();
  if (n) {
    /* gone by: a dah's catch let slip, or a tile past the top's far edge */
    if (n.lane === "-" && n.state === "coming" && t > n.t0 + LATE * unit()) return over(n, "the dah wasn't caught: press as it comes in, and hold");
    if (along(n, t) > span(n)) return over(n, "the tile went by");
  }
  if (notes.filter(x => x.state === "coming").length < 8) more();
  draw(t);
  frame = requestAnimationFrame(tick);
}

/*
 * What to do now, said three ways: on the key (the dit's pad or the
 * dah's, ringed in brass, its word on it), over the tower, and in the
 * top's outline, lit solid when it's the moment.
 *
 *   dit   ·········· press                (as it's over the top)
 *   dah   press & hold ── hold … ── let go (as it's over the top)
 */
function cue(lane, said, now = false) {
  /* the key only when there's something to do with it */
  const act = ["press", "press & hold", "hold …", "let go"].includes(said);
  for (const [l, pad] of Object.entries(pads)) {
    pad.dataset.cue = l === lane && act ? said : "";
    pad.classList.toggle("cue-now", l === lane && now);
  }
  cueEl.textContent = said;
  cueEl.setAttribute("class", `cue${now ? " now" : ""}${lane === "-" ? " dash" : lane === "." ? " dot" : ""}`);
  target.classList.toggle("now", now);
}

/*
 * The letter being keyed, at the top left: its stroke letter, laid out
 * in units (a dit 1, a dah 3, a unit between), its marks grey till
 * they're keyed. Inked as Key hero's is: each mark as full as it's
 * been keyed (a dah as it's held), the pen along the letter's strokes
 * up to the mark being keyed.
 */
function riderFor(letter) {
  const local = [];
  let at = 0;
  for (const n of letter.notes) { const len = n.lane === "." ? 1 : 3; local.push({ mark: n.lane, start: at, end: at + len }); at += len + 1; }
  const drawn = STROKES[letter.ch] ? createLetter(STROKES[letter.ch], local) : null;
  const el = document.createElement("div");
  el.className = "rider";
  if (drawn) el.append(drawn.el);
  else el.textContent = letter.ch;
  riderSlot.append(el);
  rider = { letter, drawn, el, local, done: local.map(() => 0), pen: 0 };
  inkRider();
}
function inkRider() {
  if (!rider?.drawn) return;
  rider.drawn.at(rider.pen);
  rider.done.forEach((d, i) => rider.drawn.mark(i, d));
}
/* its last mark down: it drops to where it's named beside the tower,
   and the name shows as it lands */
function dropRider(name) {
  const { el } = rider;
  rider = null;
  const from = el.getBoundingClientRect(), to = name.getBoundingClientRect();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !el.animate || !from.width) { el.remove(); name.classList.add("landed"); return; }
  const s = Math.max(0.2, to.height * 1.4 / from.height);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  el.classList.add("dropping");
  el.animate([{ transform: "none" }, { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.4 }], { duration: 420, easing: "cubic-bezier(.5,0,.9,.6)", fill: "forwards" })
    .finished.then(() => { el.remove(); name.classList.add("landed"); }, () => el.remove());
}

/* the tower and the tile coming, the camera on the top */
function draw(t) {
  const n = current();
  cam += (height - cam) * 0.15;
  world.setAttribute("transform", `translate(0 ${Math.max(0, cam - (BASE - TOP_Y)).toFixed(1)})`);
  run.dataset.top = `${top.x0.toFixed(1)} ${top.x1.toFixed(1)} ${top.z0.toFixed(1)} ${top.z1.toFixed(1)}`;
  /* the place to land: the top, outlined */
  target.setAttribute("points", facePts(top, height));
  tileEl.textContent = "";
  deckEl.textContent = "";
  if (n && rider?.letter !== n.letter) riderFor(n.letter);
  if (!n || state === "ready") { rail.setAttribute("visibility", "hidden"); return; }
  const d = along(n, t), h = (n.lane === "." ? 1 : 3) * UNIT_H, f = shifted(n, d);
  const caught = n.state === "held";
  const inRange = n.lane === "-" && !caught && catchable(n, t);
  tileEl.setAttribute("class", `tile ${n.lane === "." ? "dot" : "dash"}${caught ? " held" : ""}${inRange ? " catch" : ""}${n.lane === "-" && !caught && !inRange ? " coming" : ""}`);
  tileEl.dataset.along = d.toFixed(1);
  tileEl.append(slab("slab", f, height, height + h));
  /*
   * On deck: the rest of this letter's tiles, as ghosts, each where it
   * will land in the tower (on the one before it) and back along its
   * own way: where it is in time if that's near, else waiting at the
   * deck, so it's seen coming even when its time is close behind the
   * one before. Placed, the one before makes the next the tile coming.
   *
   *          ┄┄ next dit, on deck     next dah ┄┄
   *               ↘                ↙
   *                   ◇◇◇◇◇◇◇◇     the tile coming, over the top
   */
  const rest = n.letter.notes.slice(n.letter.notes.indexOf(n) + 1);
  let y = height + h;
  /* how far back the last tile on each way is: one on deck waits
     behind it (never in front of the tile it follows), 34 back */
  const behind = { ".": -Infinity, "-": -Infinity };
  behind[n.lane] = -d;
  const ghosts = rest.map(m => {
    const mh = (m.lane === "." ? 1 : 3) * UNIT_H;
    const at = Math.max(along(m, t), -Math.max(DECK, behind[m.lane] + 34));
    behind[m.lane] = -at;
    const g = slab(`on-deck ${m.lane === "." ? "dot" : "dash"}`, shifted(m, at), y, y + mh);
    y += mh;
    return g;
  });
  /* the highest (furthest back) first, so the nearer cover them */
  deckEl.append(...ghosts.reverse());
  /* a dah held: its top fills as it's held, full at a dah's length */
  if (caught) {
    const k = holding(n, t);
    tileEl.append(poly("meter", [facePts({ ...f, z1: f.z0 + (f.z1 - f.z0) * k }, height + h)]));
    /* and its stroke letter's dah, filling with it */
    const i = n.letter.notes.indexOf(n);
    if (rider?.letter === n.letter) { rider.done[i] = k; rider.pen = rider.local[i].start + 3 * k; inkRider(); }
  }
  /* its way in: a line from it to the top's middle */
  const mx = (top.x0 + top.x1) / 2, mz = (top.z0 + top.z1) / 2;
  const [ax, ay] = pt(n.lane === "." ? mx + d : mx, n.lane === "." ? mz : mz + d, height + h / 2).split(",");
  const [bx, by] = pt(mx, mz, height + h / 2).split(",");
  Object.entries({ x1: ax, y1: ay, x2: bx, y2: by }).forEach(([k, v]) => rail.setAttribute(k, v));
  rail.setAttribute("class", `rail ${n.lane === "." ? "dot" : "dash"}`);
  rail.setAttribute("visibility", d < 0 ? "visible" : "hidden");
  /* and what to do */
  const due = n.lane === "." ? n.t0 : n.t1, near = Math.abs(t - due) <= NOW * unit();
  if (n.lane === ".") cue(".", near ? "press" : "a dit coming", near);
  else if (caught) cue("-", near ? "let go" : "hold …", near);
  else cue("-", inRange ? "press & hold" : t < n.t0 ? "a dah coming" : "", inRange);
}

/* a tile down: what's over the top stays, the rest is sliced off */
function drop(n, t) {
  let d = along(n, t);
  if (Math.abs(d) <= SQUARE) d = 0;
  const f = shifted(n, d), key = n.lane === "." ? "x" : "z";
  const lo = Math.max(top[`${key}0`], f[`${key}0`]), hi = Math.min(top[`${key}1`], f[`${key}1`]);
  if (hi - lo <= 0) return over(n, "dropped clear of the tower");
  const h = (n.lane === "." ? 1 : 3) * UNIT_H;
  const isSquare = d === 0;
  n.state = "down";
  const kept = { ...top, [`${key}0`]: lo, [`${key}1`]: hi };
  /* the slice, falling away */
  if (!isSquare) {
    const cut = d < 0 ? { ...f, [`${key}1`]: lo } : { ...f, [`${key}0`]: hi };
    const s = slab(`slice ${n.lane === "." ? "dot" : "dash"}`, cut, height, height + h);
    tower.append(s);
    setTimeout(() => s.remove(), 600);
  }
  n.square = isSquare;
  inRow = isSquare ? inRow + 1 : 0;
  if (isSquare) square++;
  tower.append(slab(`layer ${n.lane === "." ? "dot" : "dash"}${isSquare ? " square" : ""}`, kept, height, height + h));
  height += h;
  /* three square in a row: a little of what was sliced, back */
  top = kept;
  if (isSquare && inRow % 3 === 0) {
    top = { x0: Math.max(0, kept.x0 - GROW / 2), x1: Math.min(WIDE, kept.x1 + GROW / 2), z0: Math.max(0, kept.z0 - GROW / 2), z1: Math.min(WIDE, kept.z1 + GROW / 2) };
  }
  layers++;
  $("#score").textContent = layers;
  /* its stroke letter: the mark inked, as full as it was keyed */
  const letter = n.letter, i = letter.notes.indexOf(n);
  if (rider?.letter === letter) {
    rider.done[i] = n.lane === "." ? 1 : holding(n, t);
    rider.pen = rider.local[i].end;
    inkRider();
  }
  /* its letter done: named beside it, at the tower's left */
  if (letter.notes.every(x => x.state === "down")) {
    letterLog.letter({ ch: letter.ch, right: letter.notes.every(x => x.square), unit: unit() });
    const lh = letter.notes.reduce((s, x) => s + (x.lane === "." ? 1 : 3) * UNIT_H, 0);
    const [lx, ly] = pt(0, WIDE + 12, height - lh / 2).split(",").map(Number);
    const txt = document.createElementNS(SVG, "text");
    txt.setAttribute("class", "name");
    txt.setAttribute("x", lx - 8);
    txt.setAttribute("y", ly + 4);
    txt.textContent = letter.ch;
    labels.append(txt);
    if (rider?.letter === letter) dropRider(txt);
    else txt.classList.add("landed");
  }
  /* its letter done: a ghost tile for the space after it; its word
     done, two, and with ramp, faster */
  if (letter.notes.at(-1) === n) {
    for (let k = n.lastOfWord ? 2 : 1; k > 0; k--) {
      /* set in from the tower's edges, a groove between the tiles,
         so it never reads as part of the tile under it */
      const inset = Math.min(INSET, (top.x1 - top.x0) / 4, (top.z1 - top.z0) / 4);
      const groove = { x0: top.x0 + inset, x1: top.x1 - inset, z0: top.z0 + inset, z1: top.z1 - inset };
      tower.append(slab(`ghost${n.lastOfWord ? " word" : ""}`, groove, height, height + UNIT_H));
      height += UNIT_H;
    }
  }
  if (n.lastOfWord) {
    wordsDone++;
    if (ramp() && wpm < 40) { wpm++; speed.show(wpm / speed.wpm()); }   // the numbers as fast as it now runs
  }
}

function over(n, why) {
  letterLog.letter({ ch: n.letter.ch, right: false, unit: unit() });
  cancelAnimationFrame(frame);
  sound.key(false);
  clock.stop();
  n.state = "fell";
  setState("done");
  cue(null, "");
  tileEl.classList.add("fell");
  rail.setAttribute("visibility", "hidden");
  const best = keptJSON(BEST), was = best.layers ?? 0;
  if (layers > was) keep(BEST, JSON.stringify({ layers }));
  $("#c-why").textContent = why;
  $("#c-layers").textContent = `${layers} tiles`;
  $("#c-best").textContent = layers > was && was ? `a best: was ${was}` : `best ${Math.max(was, layers)}`;
  $("#c-words").textContent = wordsDone;
  $("#c-square").textContent = layers ? `${square} of ${layers}` : "0";
  $("#c-speed").textContent = `${wpm} wpm`;
  setTimeout(() => {
    card.hidden = false;
    if (layers > was && was) win.key();
    $("#again").focus();
  }, 500);
}

/* the keys: either one is the key (a straight key's single lever too) */
createPaddles({
  pads,
  ctrl: look.ctrl,
  mouse: look.mouse,
  press(lane, stamp) {
    pads[lane].classList.add("down");
    if (state === "ready" || state === "paused") return start(stamp);
    if (state === "done") { if (card.hidden) return; load(); return start(stamp); }
    const t = clock.now(stamp), n = current();
    letterLog.press(lane, stamp);
    sound.key(true);
    held = lane;
    if (!n) return;
    if (n.lane === ".") return drop(n, t);
    /* a dah: caught only in range of its start; before that, nothing */
    if (n.state === "coming" && catchable(n, t)) { n.state = "held"; n.caughtAt = t; }
  },
  release(lane, stamp) {
    pads[lane].classList.remove("down");
    if (held !== lane) return;
    held = null;
    sound.key(false);
    letterLog.release(lane, stamp);      // (the last letter's, even as it fell)
    if (state !== "running") return;
    const n = current();
    if (n?.state === "held") drop(n, clock.now(stamp));
  },
  keydown(event) {
    if (chord(event)) return false;
    const k = event.key.toLowerCase();
    if ((k === "escape" || k === "p") && (state === "running" || state === "paused")) {
      event.preventDefault();
      state === "running" ? pause() : start();
      return true;
    }
    if (k === "r" && state !== "ready") { event.preventDefault(); load(); return true; }
    if (k === "enter" && state === "done") { event.preventDefault(); load(); start(); return true; }
    return false;
  },
  clickable: ".settings, .corner-gear, .tray-slot, .result, .hero-top, .share-menu",
});

/* the gear, as Key hero's: the settings in the keys' place */
function setTray(open) {
  $("#tray").hidden = !open;
  $("#gear").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("tray-open", open);
}
setTray(false);
$("#gear").addEventListener("click", () => { pause(); setTray($("#tray").hidden); $("#gear").blur(); });
document.addEventListener("pointerdown", event => {
  if (!$("#tray").hidden && !event.target.closest("#tray, #gear")) setTray(false);
});
$("#pause").addEventListener("click", () => { $("#pause").blur(); state === "running" ? pause() : start(); });
$("#restart").addEventListener("click", () => { $("#restart").blur(); load(); });
$("#again").addEventListener("click", () => { load(); start(); });
$("#card-close").addEventListener("click", load);
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
addEventListener("blur", pause);

/* share: the text and speed as a link, and the run just played */
const link = () => {
  const typed = texts.typed();
  const base = `${siteOrigin()}/stack/${typed ? `?/${typed.toLowerCase().replace(/ /g, "+")}` : ""}`;
  return withSettings(base, { wpm: Number($("#opt-wpm").value), fwpm: Number($("#opt-fwpm").value), ramp: ramp() });
};
const result = () => (state === "done" ? `key stack: ${layers} tiles, ${wordsDone} words, ${square} square · ${wpm} wpm · ${link()}` : "");
createShare({
  toggle: $("#share-toggle"),
  menu: $("#share"),
  copy: { link, result },
  native: () => ({ title: "key stack · dot-da.sh", text: result() || "A Morse code game: key a text as a tower of tiles.", url: link() }),
  opened: pause,
});

load();
