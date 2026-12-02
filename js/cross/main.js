/*
 * ============================================================
 * KEY CROSS (/cross) — a word down the page, a letter's marks a row
 * ============================================================
 *
 * A crossword in Morse. The clue is for a word; the word runs down
 * the page a letter to a row, and each row is filled with its
 * letter's marks, keyed. A row is as long as its letter's code, as a
 * crossword gives its answers' lengths, so the shape of the grid is
 * the first hint:
 *
 *   what a ham talks on
 *
 *     ● ▬ ●       ?        each row its own hints, on asking, from
 *     ● ▬         ?        least given away to most:
 *     □ □ □       ?          1 dah · under A, a dit · Romeo
 *     □ □         ?
 *     □ □ □       ?
 *
 * It trains the way round the other games don't: from a letter to
 * its marks, recalled. The word from the clue, its letters from the
 * word, their marks from memory. What a row reads as isn't shown
 * while it's keyed (it would give the marks away by trying them);
 * check, and the rows right go green with their letters, the wrong
 * shake. Solved: the card, with how many checks and hints it took.
 *
 * The day's puzzle is everyone's (core/cross.js), and "next" goes on
 * through the rest.
 */
import { ENCODE } from "../core/morse.js";
import { PUZZLES, hintsFor, rowRight, puzzleOf, dayOf } from "../core/cross.js";
import { siteOrigin } from "../core/where.js";
import { playMarks } from "../shared/play-marks.js";
import { $, el } from "../shared/dom.js";
import { keep, keptJSON } from "../game/store.js";
import { createPaddles, chord } from "../game/paddles.js";
import { createShare } from "../game/share.js";
import { createWin } from "../game/win.js";

const STORE = "dot-dash:cross";
const grid = $("#grid"), say = $("#say"), card = $("#card");
const stats = { solved: [], ...keptJSON(STORE) };

let index, word, rows, here, checks, hintsTaken, solved;

function load(i) {
  index = i;
  [word] = PUZZLES[i];
  rows = [...word].map(ch => ({ ch, marks: "", hints: 0, right: false }));
  here = 0; checks = 0; hintsTaken = 0; solved = false;
  $("#clue").textContent = PUZZLES[i][1];
  $("#which").textContent = i === puzzleOf(dayOf()) ? "today's" : `no. ${i + 1}`;
  card.hidden = true;
  win.rest();
  say.textContent = "";
  document.body.dataset.state = "playing";
  draw();
}

function draw() {
  grid.textContent = "";
  rows.forEach((row, r) => {
    const line = el("div", "row");
    if (r === here && !solved) line.classList.add("here");
    if (row.right) line.classList.add("right");
    line.addEventListener("click", () => { if (!solved && !row.right) { here = r; draw(); } });
    const cells = el("span", "cells");
    for (let k = 0; k < ENCODE[row.ch].length; k++) {
      const m = row.marks[k];
      cells.append(el("i", m === "." ? "dot" : m === "-" ? "dash" : ""));
    }
    line.append(cells);
    line.append(el("b", "found", row.right ? row.ch : ""));
    const hints = el("span", "hints", hintsFor(row.ch).slice(0, row.hints).join(" · "));
    line.append(hints);
    if (!row.right && row.hints < 3) {
      const ask = el("button", "hint", "?");
      ask.type = "button";
      ask.title = "a hint for this letter";
      ask.addEventListener("click", event => { event.stopPropagation(); row.hints++; hintsTaken++; here = r; draw(); });
      line.append(ask);
    }
    line.setAttribute("aria-label", `letter ${r + 1}: ${ENCODE[row.ch].length} marks${row.right ? `, ${row.ch}` : ""}`);
    grid.append(line);
  });
}

/* a mark keyed into the row here; full, on to the next one not right */
function put(lane) {
  if (solved) return;
  const row = rows[here];
  if (row.marks.length >= ENCODE[row.ch].length) return;
  row.marks += lane;
  say.textContent = "";
  if (row.marks.length === ENCODE[row.ch].length) moveOn();
  draw();
}

function moveOn() {
  for (let k = 1; k <= rows.length; k++) {
    const r = (here + k) % rows.length;
    if (!rows[r].right && rows[r].marks.length < ENCODE[rows[r].ch].length) { here = r; return; }
  }
}

function back() {
  if (solved) return;
  let row = rows[here];
  /* an empty row: back into the one before, as a crossword's cursor goes */
  if (!row.marks && here > 0 && !rows[here - 1].right) { here--; row = rows[here]; }
  row.marks = row.marks.slice(0, -1);
  draw();
}

function check() {
  if (solved) return next();
  if (rows.some(r => r.marks.length < ENCODE[r.ch].length)) return tellOff("fill every row first");
  checks++;
  let wrong = 0;
  for (const row of rows) {
    row.right = rowRight(row.marks, row.ch);
    if (!row.right) { wrong++; row.marks = ""; }
  }
  if (!wrong) return finish();
  here = rows.findIndex(r => !r.right);
  draw();
  tellOff(`${wrong} row${wrong > 1 ? "s" : ""} not right: keyed again`);
}

function tellOff(text) {
  say.textContent = text;
  grid.classList.remove("nope");
  void grid.offsetWidth;
  grid.classList.add("nope");
}

function finish() {
  solved = true;
  document.body.dataset.state = "done";
  if (!stats.solved.includes(index)) stats.solved.push(index);
  keep(STORE, JSON.stringify(stats));
  draw();
  $("#c-word").textContent = word;
  $("#c-clue").textContent = PUZZLES[index][1];
  $("#c-checks").textContent = checks;
  $("#c-hints").textContent = hintsTaken;
  $("#c-solved").textContent = `${stats.solved.length} of ${PUZZLES.length}`;
  setTimeout(() => {
    card.hidden = false;
    if (checks === 1 && !hintsTaken) win.key();
    /* the word, sounded */
    playMarks([...word].map(c => ENCODE[c]).join(" "));
    $("#again").focus();
  }, 500);
}

/* the next puzzle: on from this one, the first not yet solved */
function next() {
  for (let k = 1; k <= PUZZLES.length; k++) {
    const i = (index + k) % PUZZLES.length;
    if (!stats.solved.includes(i)) return load(i);
  }
  load((index + 1) % PUZZLES.length);
}

const win = createWin({ frame: card });

const pads = { ".": $('.key[data-lane="."]'), "-": $('.key[data-lane="-"]') };
createPaddles({
  pads,
  press(lane) { pads[lane].classList.add("down"); put(lane); },
  release(lane) { pads[lane].classList.remove("down"); },
  keydown(event) {
    if (chord(event)) return false;
    if (event.key === "Enter") { event.preventDefault(); check(); return true; }
    if (event.key === "Backspace") { event.preventDefault(); back(); return true; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!solved) { here = (here + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length; draw(); }
      return true;
    }
    if (event.key === "?") { event.preventDefault(); const row = rows[here]; if (!row.right && row.hints < 3) { row.hints++; hintsTaken++; draw(); } return true; }
    return false;
  },
});
$("#back").addEventListener("click", back);
$("#check").addEventListener("click", check);
$("#again").addEventListener("click", next);
$("#card-close").addEventListener("click", () => { card.hidden = true; });

/* share: the page, and how it went (not the word) */
const link = () => `${siteOrigin()}/cross/`;
const result = () => (solved ? `key cross ${$("#which").textContent}: ${"🟩".repeat(word.length)} in ${checks} check${checks > 1 ? "s" : ""}, ${hintsTaken} hint${hintsTaken === 1 ? "" : "s"} · ${link()}` : "");
createShare({
  toggle: $("#share-toggle"),
  menu: $("#share"),
  copy: { link, result },
  native: () => ({ title: "key cross · dot-da.sh", text: result() || "A crossword in Morse: a word down the page, each letter's marks a row.", url: link() }),
});

load(puzzleOf(dayOf()));
