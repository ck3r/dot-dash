/*
 * ============================================================
 * MONKEY (/monkey) — hear a letter, answer with the letter
 * ============================================================
 *
 * The game for the ear (docs/games.md's monKey). Key hero and Key
 * dash train the sending hand; this trains copying. A letter sounds
 * at full speed, and you type it (or tap it) before the next one
 * comes. Nothing is drawn while it sounds: no dots and dashes to
 * count, which is the habit that stalls copying at ten words a
 * minute. A letter is learned as a sound, whole.
 *
 *            ◉              sounding: only that something is
 *        ━━━━━━━━───        then the time to answer, running out
 *    K M R S K U  r  A      heard so far; r missed (it was R)
 *
 * The time to answer is the space between letters: the Farnsworth
 * gap at the speed set (wpm the letters, farns. the speed overall,
 * so the lower farns., the longer the gap), never under MIN_WAIT.
 * Answer sooner and the next letter comes sooner.
 *
 *   letter ▮▮▮ ▮ ▮▮▮ ─ gap: answer ─▶ next letter
 *                       right: next at once
 *                       wrong, or the gap runs out: a strike; the
 *                       letter is named and sounded again, then on
 *
 * Three strikes and the run is over. Every five right in a row
 * heals a third, and, with ramp, takes the speed a step on: farns.
 * up a word a minute until it meets wpm, then both together.
 *
 * The letters come from a set, by the tree's levels rather than
 * Koch's order (Koch as a mode of its own is shelved; roadmap.md):
 * the one- and two-mark letters, then the three-mark ones too, then
 * all the letters, then the numbers as well.
 *
 *   ready ── a key ──▶ running ── three strikes ──▶ done (the card)
 *     ▲                 │  ▲                          │
 *     │      esc, ␣     ▼  │                          │
 *     │                paused                         │
 *     └─────────────── again, enter ──────────────────┘
 */
import { ENCODE } from "../core/morse.js";
import { timing } from "../core/keyer.js";
import { siteOrigin } from "../core/where.js";
import { playMarks } from "../shared/play-marks.js";
import { $, el } from "../shared/dom.js";
import { keep, kept, keptJSON, keptBox } from "../game/store.js";
import { createSpeed } from "../game/speed.js";
import { createStrikes } from "../game/strikes.js";
import { createShare } from "../game/share.js";
import { applyLinked, withSettings } from "../game/link.js";
import { createWin } from "../game/win.js";

/* the sets, by the tree's levels */
const SETS = [
  ["two", "E T I A N M", "ETIANM"],
  ["three", "+ S U R W D K G O", "ETIANMSURWDKGO"],
  ["letters", "A to Z", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
  ["all", "A to Z, 0 to 9", "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"],
];
const MIN_WAIT = 700;      // ms: the least time to answer, however fast
const RUN = 5;             // right in a row: a third healed, and a ramp step
const SHOW_HEARD = 14;     // letters along the bottom
const BEST = "dot-dash:monkey-best";

const ear = $("#ear"), clock = $("#clock"), tip = $("#tip"), heard = $("#heard");
const card = $("#card"), answers = $("#answers");

/* the settings */
const select = $("#set");
for (const [id, name] of SETS) select.append(new Option(name, id));
select.value = SETS.some(s => s[0] === kept("dot-dash:monkey-set")) ? kept("dot-dash:monkey-set") : "two";
select.addEventListener("change", () => { keep("dot-dash:monkey-set", select.value); select.blur(); load(); });
const firstVisit = kept("dot-dash:monkey-fwpm") === null;
const speed = createSpeed({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), wpmKey: "dot-dash:monkey-wpm", fwpmKey: "dot-dash:monkey-fwpm", start: 18, change: load });
/* farns. starts low: the space between letters is the time to answer */
if (firstVisit) $("#opt-fwpm").value = 6;
const ramp = keptBox($("#opt-ramp"), "dot-dash:monkey-ramp", { fallback: true, change: load });
applyLinked({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), ramp: $("#opt-ramp"), show: () => speed.show() });

const strikes = createStrikes({ element: $("#strikes") });
const win = createWin({ frame: card });

let state = "ready";
let pool, letter, wpm, fwpm, count, inRow, longest, mixed, answered, gen = 0;
const timers = [];
const later = (fn, ms) => { const g = gen; timers.push(setTimeout(() => g === gen && fn(), ms)); };
const hush = () => { gen++; timers.forEach(clearTimeout); timers.length = 0; ear.classList.remove("on"); clock.classList.remove("running"); };

const setState = next => {
  state = next;
  document.body.dataset.state = next;
  $("#pause").disabled = !(next === "running" || next === "paused");
  $("#restart").disabled = next === "ready";
  $("#pause").textContent = next === "paused" ? "go on" : "pause";
};

/* a new run, ready: the set's letters as the answers, the board clear */
function load() {
  hush();
  speed.show();          // the faders drawn as they're set (their fill, their numbers, farns.'s cap)
  pool = [...SETS.find(s => s[0] === select.value)[2]];
  answers.textContent = "";
  answers.style.setProperty("--cols", pool.length > 26 ? 6 : pool.length > 14 ? 6 : pool.length > 6 ? 5 : 3);
  for (const ch of pool) {
    const b = el("button", "answer", ch);
    b.type = "button";
    b.dataset.ch = ch;
    b.addEventListener("pointerdown", event => { event.preventDefault(); press(ch); });
    answers.append(b);
  }
  wpm = Number($("#opt-wpm").value);
  fwpm = Number($("#opt-fwpm").value);
  count = 0; inRow = 0; longest = 0; mixed = {}; letter = null;
  strikes.reset();
  win.rest();
  heard.textContent = "";
  $("#score").textContent = "0";
  card.hidden = true;
  tip.hidden = false;
  tip.innerHTML = "a letter sounds: type it before the next one comes · <b>any letter</b> to start";
  setState("ready");
}

/* the next letter: any of the set, but not three of one in a row */
function pick() {
  const last = heard.textContent.slice(-2);
  let ch;
  do ch = pool[Math.floor(Math.random() * pool.length)];
  while (pool.length > 1 && last === ch + ch);
  return ch;
}

function run() {
  if (state === "ready" || state === "paused") {
    setTray(false);
    tip.hidden = true;
    setState("running");
    present(letter);        // paused: the same letter again; ready: a new one
  }
}

/* a letter sounds; when it's done, the time to answer runs */
function present(again = null) {
  hush();
  letter = again ?? pick();
  answered = false;
  ear.classList.add("on");
  const sounds = playMarks(ENCODE[letter], { wpm });
  later(() => {
    ear.classList.remove("on");
    const wait = Math.max(MIN_WAIT, timing(wpm, fwpm).letter);
    clock.style.setProperty("--wait", `${wait}ms`);
    clock.classList.remove("running");
    void clock.offsetWidth;          // so it runs from full again
    clock.classList.add("running");
    later(() => missed(null), wait);
  }, sounds + 60);
}

function press(ch) {
  if (state === "ready") return run();
  if (state === "done") return;
  if (state !== "running" || answered || !letter) return;
  answered = true;
  const key = answers.querySelector(`[data-ch="${ch}"]`);
  key?.classList.add("down");
  setTimeout(() => key?.classList.remove("down"), 120);
  if (ch === letter) right();
  else missed(ch);
}

function put(ch, ok) {
  const s = el("span", ok ? "" : "miss", ok ? ch : ch.toLowerCase());
  heard.append(s);
  while (heard.children.length > SHOW_HEARD) heard.firstChild.remove();
}

function right() {
  hush();
  count++; inRow++;
  longest = Math.max(longest, inRow);
  $("#score").textContent = count;
  put(letter, true);
  letter = null;
  if (inRow % RUN === 0) {
    strikes.heal(1);
    if (ramp()) {
      if (fwpm < wpm) fwpm++;
      else if (wpm < 40) fwpm = ++wpm;
    }
  }
  later(present, 250);
}

/* wrong, or the time ran out (typed: null): a strike, and the letter
   named and sounded again, so the ear has it right before going on */
function missed(typed) {
  hush();
  answered = true;
  inRow = 0;
  put(letter, false);
  if (typed) {
    const k = `${letter} as ${typed}`;
    mixed[k] = (mixed[k] ?? 0) + 1;
  }
  const out = strikes.add(3);
  tip.hidden = false;
  tip.innerHTML = `that was <b>${letter}</b>${typed ? ` · not ${typed}` : ""}`;
  later(() => {
    const sounds = playMarks(ENCODE[letter], { wpm });
    later(() => {
      if (out) return finish();
      tip.hidden = true;
      letter = null;
      present();
    }, sounds + 900);
  }, 400);
}

function pause() {
  if (state !== "running") return;
  hush();
  setState("paused");
  tip.hidden = false;
  tip.innerHTML = "paused · <b>esc</b> or the space bar to go on";
}

function finish() {
  hush();
  setState("done");
  const best = keptJSON(BEST);
  const was = best[select.value] ?? 0;
  if (count > was) { best[select.value] = count; keep(BEST, JSON.stringify(best)); }
  $("#c-count").textContent = `${count} heard`;
  $("#c-best").textContent = count > was && was ? `a best: was ${was}` : `best ${Math.max(was, count)}`;
  $("#c-streak").textContent = longest;
  $("#c-speed").textContent = fwpm < wpm ? `${wpm} wpm, farns. ${fwpm}` : `${wpm} wpm`;
  const worst = Object.entries(mixed).sort((a, b) => b[1] - a[1]).slice(0, 3);
  $("#c-mixed").textContent = worst.length ? worst.map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(", ") : "none";
  tip.hidden = true;
  card.hidden = false;
  if (count > was && was) win.key();
  $("#again").focus();
}

/* the keyboard: a letter answers; esc and the space bar pause; r starts over; enter, again */
addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
  if (event.target.closest?.("select, input")) return;
  const k = event.key;
  if (state === "done" && k === "Enter") { event.preventDefault(); load(); return run(); }
  if ((k === "Escape" || k === " ") && (state === "running" || state === "paused")) {
    event.preventDefault();
    return state === "running" ? pause() : run();
  }
  if (k.toLowerCase() === "r" && state !== "ready" && state !== "running") { event.preventDefault(); return load(); }
  const ch = k.length === 1 ? k.toUpperCase() : "";
  if (!ch.trim()) return;
  if (state === "ready") { event.preventDefault(); return run(); }
  if (state === "running" && /[A-Z0-9]/.test(ch)) { event.preventDefault(); press(ch); }
});

/* the gear, as Key hero's: the settings in the answers' place */
function setTray(open) {
  $("#tray").hidden = !open;
  $("#gear").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("tray-open", open);
}
setTray(false);
$("#gear").addEventListener("click", () => { if (state === "running") pause(); setTray($("#tray").hidden); $("#gear").blur(); });
document.addEventListener("pointerdown", event => {
  if (!$("#tray").hidden && !event.target.closest("#tray, #gear")) setTray(false);
});
$("#pause").addEventListener("click", () => { $("#pause").blur(); state === "running" ? pause() : run(); });
$("#restart").addEventListener("click", () => { $("#restart").blur(); load(); });
$("#again").addEventListener("click", () => { load(); run(); });
$("#card-close").addEventListener("click", load);
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
addEventListener("blur", pause);

/* share: the page at this speed, and the run just played */
const link = () => withSettings(`${siteOrigin()}/monkey/`, { wpm: Number($("#opt-wpm").value), fwpm: Number($("#opt-fwpm").value), ramp: ramp() });
const result = () => (state === "done" ? `monKey: ${count} heard (${SETS.find(s => s[0] === select.value)[1]}) · ${$("#c-speed").textContent} · ${link()}` : "");
createShare({
  toggle: $("#share-toggle"),
  menu: $("#share"),
  copy: { link, result },
  native: () => ({ title: "monkey · dot-da.sh", text: result() || "A Morse code game for the ear: hear a letter, type it before the next one comes.", url: link() }),
  opened: pause,
});

load();
