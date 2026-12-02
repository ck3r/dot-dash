/*
 * ============================================================
 * NIBBLE (/nibble) — a letter hidden in thirteen units of time
 * ============================================================
 *
 * Wordle, in Morse time. A letter is a row of units: a dit one unit
 * of sound, a dah three, a unit of silence between them. The longest
 * letters (J, Q and Y, a dit and three dahs among them) take thirteen,
 * so every letter fits in a row of thirteen:
 *
 *   E   ▮ · · · · · · · · · · · ·
 *   K   ▮▮▮ ▮ ▮▮▮ · · · · · · · ·
 *   Y   ▮▮▮ ▮ ▮▮▮ ▮▮▮
 *
 * Key a guess (the dit puts down a unit, the dah three, the gap
 * between them is put in for you; or tap a unit to fill or empty it)
 * and the units you filled are told:
 *
 *   green    the letter sounds here too
 *   yellow   the letter is silent here
 *
 * The units you left empty are never told. That alone would leave a
 * way round it: fill all thirteen and the colours give the whole
 * letter back. So a guess must read as a letter (the row says what
 * it reads as while it's keyed), the way Wordle takes only words: the
 * most a guess can fill is its own letter's sound.
 *
 *   ▮▮▮▮▮▮▮▮▮▮▮▮▮   reads as nothing: not a guess
 *   ▮▮▮ ▮ ▮▮▮ ▮▮▮   Y: a guess, nine units told
 *
 * Five guesses. Played well it takes three at most (any letter, the
 * best opening and the best after it; tests/nibble.cjs has the
 * working), so five leaves room for a hand still learning.
 *
 *   playing ── found, or the fifth guess ──▶ done (the card)
 *      ▲                                      │
 *      └────────────── next letter ───────────┘
 */
import { DECODE, ENCODE } from "../core/morse.js";
import { WIDTH, TRIES, LETTERS, unitsOf, readUnits, tell } from "../core/nibble.js";
import { siteOrigin } from "../core/where.js";
import { playMarks } from "../shared/play-marks.js";
import { $, el } from "../shared/dom.js";
import { keep, keptJSON } from "../game/store.js";
import { createPaddles, chord } from "../game/paddles.js";
import { createShare } from "../game/share.js";
import { createWin } from "../game/win.js";

const STORE = "dot-dash:nibble";

const board = $("#board"), say = $("#say"), card = $("#card");
const stats = { streak: 0, best: 0, played: 0, found: 0, ...keptJSON(STORE) };

let answer, rows, cur, done;

/* the next letter: any but the last few, so it doesn't come round again soon */
function next() {
  const recent = stats.recent ?? [];
  const pool = [...LETTERS].filter(c => !recent.includes(c));
  answer = pool[Math.floor(Math.random() * pool.length)];
  stats.recent = [...recent, answer].slice(-8);
  keep(STORE, JSON.stringify(stats));
  rows = [];
  cur = Array(WIDTH).fill(0);
  done = false;
  document.body.dataset.state = "playing";
  card.hidden = true;
  win.rest();
  say.textContent = "";
  draw();
}

/* the board: a row a guess, the one being keyed brass-edged, the rest empty */
function draw() {
  board.textContent = "";
  for (let r = 0; r < TRIES; r++) {
    const row = el("div", "row");
    row.setAttribute("role", "row");
    const told = rows[r], keyed = r === rows.length && !done;
    if (keyed) row.classList.add("here");
    const units = told ? told.units : keyed ? cur : Array(WIDTH).fill(0);
    units.forEach((u, i) => {
      const cell = el("button", "unit");
      cell.type = "button";
      cell.setAttribute("role", "gridcell");
      if (u) cell.classList.add("on");
      if (told?.told[i]) cell.classList.add(told.told[i]);
      if (keyed) cell.addEventListener("click", () => { cur[i] = cur[i] ? 0 : 1; draw(); });
      else cell.tabIndex = -1;
      row.append(cell);
    });
    const code = readUnits(units);
    const reads = el("span", "reads", told ? told.letter : keyed ? (code && DECODE[code]) || (units.some(Boolean) ? "?" : "") : "");
    row.append(reads);
    row.setAttribute("aria-label", told ? `guess ${r + 1}: ${told.letter}, ${told.told.filter(t => t === "right").length} right, ${told.told.filter(t => t === "wrong").length} silent` : keyed ? `guess ${r + 1}, being keyed` : `guess ${r + 1}`);
    board.append(row);
  }
}

/* a mark keyed: after the last one, a unit of silence first */
function put(lane) {
  if (done) return;
  const end = cur.lastIndexOf(1) + 1;
  const from = end ? end + 1 : 0, len = lane === "." ? 1 : 3;
  if (from + len > WIDTH) return tellOff("no room: thirteen units at most");
  for (let k = 0; k < len; k++) cur[from + k] = 1;
  say.textContent = "";
  draw();
}

/* the last run of sound taken back, whatever it was */
function back() {
  if (done) return;
  let i = cur.lastIndexOf(1);
  while (i >= 0 && cur[i]) cur[i--] = 0;
  say.textContent = "";
  draw();
}

function tellOff(text) {
  say.textContent = text;
  const row = board.querySelector(".row.here");
  row?.classList.remove("nope");
  void row?.offsetWidth;        // so the shake starts again
  row?.classList.add("nope");
}

function guess() {
  if (done) return next();
  const code = readUnits(cur), letter = code && DECODE[code];
  if (!letter || !LETTERS.includes(letter)) return tellOff(code ? `${letter ?? code} isn't a letter` : "that reads as no letter: a dit is one unit, a dah three, a unit between");
  if (rows.some(r => r.letter === letter)) return tellOff(`${letter}, guessed already`);
  const units = unitsOf(ENCODE[answer]);
  rows.push({ letter, units: cur, told: tell(cur, units) });
  cur = Array(WIDTH).fill(0);
  say.textContent = "";
  playMarks(code);
  if (letter === answer) finish(true);
  else if (rows.length === TRIES) finish(false);
  draw();
}

function finish(found) {
  done = true;
  document.body.dataset.state = "done";
  stats.played++;
  if (found) { stats.found++; stats.streak++; stats.best = Math.max(stats.best, stats.streak); }
  else stats.streak = 0;
  keep(STORE, JSON.stringify(stats));
  $("#c-letter").textContent = answer;
  $("#c-how").textContent = found ? `in ${rows.length} of ${TRIES}` : "not this time";
  const marks = $("#c-marks");
  marks.textContent = "";
  for (const m of ENCODE[answer]) marks.append(el("i", m === "." ? "dot" : "dash"));
  $("#c-streak").textContent = stats.streak;
  $("#c-best").textContent = stats.best;
  $("#c-found").textContent = `${stats.found} of ${stats.played}`;
  setTimeout(() => {
    card.hidden = false;
    if (found) win.key();
    hear();
    $("#again").focus();
  }, 500);
}

const hear = () => playMarks(ENCODE[answer], { lights: [...$("#c-marks").children] });
$("#c-marks").addEventListener("click", hear);

/* the round as squares, the letter kept back: green, yellow, and black for untold */
function result() {
  if (!done) return "";
  const head = `nibble ${rows.at(-1).letter === answer ? rows.length : "×"}/${TRIES}`;
  const lines = rows.map(r => r.told.map(t => (t === "right" ? "🟩" : t === "wrong" ? "🟨" : "⬛")).join(""));
  return [head, ...lines, link()].join("\n");
}
const link = () => `${siteOrigin()}/nibble/`;

const win = createWin({ frame: card });
createShare({
  toggle: $("#share-toggle"),
  menu: $("#share"),
  copy: { link, result },
  native: () => ({ title: "nibble · dot-da.sh", text: result() || "A Morse code puzzle: a letter hidden in thirteen units of time.", url: link() }),
});

/* the keys: the pads, [ ], 1 3 (game/paddles.js); a press lights the pad */
const pads = { ".": $('.key[data-lane="."]'), "-": $('.key[data-lane="-"]') };
createPaddles({
  pads,
  press(lane) { pads[lane].classList.add("down"); put(lane); },
  release(lane) { pads[lane].classList.remove("down"); },
  keydown(event) {
    if (chord(event)) return false;
    if (event.key === "Enter") { event.preventDefault(); guess(); return true; }
    if (event.key === "Backspace") { event.preventDefault(); back(); return true; }
    if (event.key === "Escape" && !done) { cur.fill(0); say.textContent = ""; draw(); return true; }
    return false;
  },
});
$("#back").addEventListener("click", back);
$("#guess").addEventListener("click", guess);
$("#again").addEventListener("click", next);
$("#card-close").addEventListener("click", () => { card.hidden = true; });

next();
