/*
 * ============================================================
 * PRACTICE (/practice) — the code, learned the way it's taught
 * ============================================================
 *
 * Not a game: the fundamentals the games then reinforce. The watch's
 * practice (apps/garmin, Practice.mc), on the page, and Koch's groups
 * beside it (the station's shelved copy practice, back):
 *
 *   send     a character shown: key it. Judged when you pause (a
 *            letter's gap). Right, the next in the order; wrong, its
 *            marks shown and sounded, and again
 *   copy     a character sounded: key it back by ear (? till then).
 *            Right, the next; wrong, the right one shown and sounded
 *            again. From the order's first six, one more every five
 *            right in a row
 *   groups   Koch's: five groups of five at full speed, from the
 *            characters you have; typed back, scored; 90% and one more
 *   today    the day's review (core/practice.js): eight of what's
 *            learned, the most due, each sounded and keyed back as in
 *            copy. Got first time, it's spaced further off; missed,
 *            it's back tomorrow (and keyed till it's right). All eight,
 *            and the day's done: the days running go up by one. The
 *            app's practice widget shows the same (/practice/#today)
 *
 * Each character's progress is the watch's (core/practice.js NEED):
 * got right three times running, in send or copy, and it's learned.
 * The order's letters along the top say how far:
 *
 *   K M U R E S N A P T L …     faint: not yet · graphite: on the way
 *                               paper: learned · brass: the one now
 *
 * Right in send, the next is there at once, the verdict said under it
 * for a moment (SAID): a run of right ones goes as fast as you key.
 * Right in copy, a short pause (QUICK) before the next is sounded, so
 * it doesn't come in under the last one's words. Wrong, a longer one
 * (PAUSE), to see and hear what it was; keying in either skips it.
 * The last part of a pause (QUIET) the verdict's gone:
 *
 *   send, right   keyed ─┤ M shown, ✓ K, right ─┤ key it
 *                        └──────── SAID ────────┘
 *   copy, right   keyed ─┤ ✓ K, right ┤ listen ┤ ▪ ▬ the next
 *                        └─ QUICK − QUIET ┘└ QUIET ┘
 *   wrong         keyed ─┤ ✕ again ··········┤ key it ┤ ▪ ▬ sounded again
 *                        └─── PAUSE − QUIET ──┘└ QUIET ┘
 *
 * A letter's judged when you stop keying for a letter's gap (three
 * units), never less than GAP_MIN: a hand still finding the next mark
 * isn't cut off.
 *
 * Each letter keyed in send or copy is counted too, right or wrong,
 * its speed, how true its marks and gaps, and how long from asked
 * (shown; in copy, sounded) to the first key: the profile shows them,
 * a character at a time (core/letter-stats.js, game/letter-log.js).
 *
 * Kept on this device: the mode and order, each character's count
 * ("dot-dash:mastery", as the watch keeps it, for a sync later), Koch's
 * count, the longest rows, each learned one's spacing ("dot-dash:review")
 * and the day's review ("dot-dash:daily").
 */
import { ENCODE, DECODE } from "../core/morse.js";
import { timing } from "../core/keyer.js";
import { ORDERS, ORDER_NAMES, KOCH_MIN, PASS, NEED, groups, score, learned, right as gotRight, wrong as gotWrong, dayOf, dailyFor, reviewed, doneWith, running } from "../core/practice.js";
import { siteOrigin } from "../core/where.js";
import { playMarks } from "../shared/play-marks.js";
import { $, el, toast } from "../shared/dom.js";
import { keep, kept, keptJSON } from "../game/store.js";
import { createSpeed } from "../game/speed.js";
import { createPaddles, chord } from "../game/paddles.js";
import { createShare } from "../game/share.js";
import { applyLinked, withSettings } from "../game/link.js";
import { createLetterLog } from "../game/letter-log.js";

const PAUSE = 1300, QUICK = 700, QUIET = 300, SAID = 700, GAP_MIN = 450, GAP_MAX = 1000;
const KEEP = "dot-dash:practice", MASTERY = "dot-dash:mastery", KOCH = "dot-dash:koch", BEST = "dot-dash:practice-best";
const REVIEW_KEY = "dot-dash:review", DAILY_KEY = "dot-dash:daily";
const MODES = ["send", "copy", "groups", "today"];
const COPY_FIRST = 6, COPY_STEP = 5;

/* ---------- what's kept ---------- */
const saved = keptJSON(KEEP);
let mode = MODES.includes(saved.mode) ? saved.mode : "send";
/* the widget's way in: /practice/#today */
if (location.hash === "#today") { mode = "today"; history.replaceState(null, "", location.pathname + location.search); }
let orderKey = saved.order in ORDERS ? saved.order : "koch";
let counts = keptJSON(MASTERY);
let known = Math.max(KOCH_MIN, Number(kept(KOCH)) || KOCH_MIN);
const bests = keptJSON(BEST);
const save = () => keep(KEEP, JSON.stringify({ mode, order: orderKey }));

const speed = createSpeed({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), wpmKey: "dot-dash:practice-wpm", fwpmKey: "dot-dash:practice-fwpm", start: 18, change: () => speed.show() });
applyLinked({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), show: () => speed.show() });
const order = () => ORDERS[orderKey];
const unit = () => 1200 / speed.wpm();

/* ---------- the state of the one being practised ---------- */
let at = 0;               // send: where in the order
let pool = COPY_FIRST;    // copy: how many of the order it draws from
let ch = "";              // the one now
let code = "";            // as keyed so far
let verdict = "", was = "", quiet = false, ahead = false;
let streak = 0, newBest = false;
let sent = [];            // groups: what was sounded
let review = keptJSON(REVIEW_KEY);
/** @type {import("../core/practice.js").Daily | null} */
let daily = null;         // today: the day's review
let firstTry = true;      // today: not missed yet (so it counts as got)
let askedAt = 0;          // when the one now was asked for (shown, or sounded through)
let firstAt = null;       // its first key down
const log = createLetterLog("practice");
const timers = new Set();
const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
const hush = () => { timers.forEach(clearTimeout); timers.clear(); };

/* ---------- drawn ---------- */
function marksOf(c, dim = false) {
  return [...c].map(m => el("span", `${m === "." ? "m-dot" : "m-dash"}${dim ? " dim" : ""}`, m === "." ? "●" : "▬"));
}

function draw() {
  document.body.dataset.mode = mode;
  for (const b of document.querySelectorAll(".modes button")) b.setAttribute("aria-checked", String(b.dataset.mode === mode));
  if (mode === "today") return drawToday();
  /* the order's letters, as the watch's ring: how far each is */
  const now = mode === "send" ? ch : null;
  const reach = mode === "copy" ? Math.min(pool, order().length) : mode === "groups" ? Math.min(known, order().length) : order().length;
  $("#learned").replaceChildren(...[...order()].map((c, i) => {
    const n = counts[c] ?? 0;
    const s = el("span", [learned(counts, c) ? "got" : n ? "way" : "", c === now ? "here" : "", i >= reach ? "out" : ""].filter(Boolean).join(" "), c);
    s.title = learned(counts, c) ? `${c}: learned` : `${c}: ${n} of ${NEED} right running`;
    return s;
  }));
  const done = [...order()].filter(c => learned(counts, c)).length;
  $("#score").textContent = `${done}/${order().length}`;
  if (mode === "groups") return drawGroups();
  const best = bests[mode] ?? 0;
  $("#row-line").replaceChildren(`${mode} · ${streak} in a row`, ...(best ? [el("span", newBest ? "best new" : "best", ` · best ${best}`)] : []));
  /* send: the character; copy: ? till it's got wrong (then it's shown) */
  const shown = mode === "send" || verdict === "wrong" ? ch : "?";
  $("#ch").textContent = shown;
  $("#ch").classList.toggle("unknown", shown === "?");
  $("#keyed").replaceChildren(...(code ? marksOf(code) : verdict === "wrong" ? marksOf(ENCODE[ch], true) : []));
  const v = quiet ? "" : verdict;
  const say = v === "right" ? `${was}, right` : v === "wrong" ? (mode === "send" ? "it's that: again" : "it was that: again")
    : mode === "copy" && listening ? "listen" : "key it";
  $("#say").className = `say ${v}`;
  $("#say").textContent = (v === "right" ? "✓ " : v === "wrong" ? "✕ " : "") + say;
}

/* ---------- a verdict, then a pause, then what's next ---------- */
let listening = false;
function afterVerdict(then, pause) {
  quiet = false;
  later(() => {
    quiet = true;
    if (mode === "send") onward();
    else listening = true;
    draw();
    later(then, QUIET);
  }, pause - QUIET);
}
/* send, right: the next now, the verdict said a moment under it */
function onAtOnce() {
  quiet = false;
  onward();
  later(() => { quiet = true; draw(); }, SAID);
}

function rowNow(n) {
  streak = n;
  if (n > (bests[mode] ?? 0)) { bests[mode] = n; newBest = true; keep(BEST, JSON.stringify(bests)); }
  if (!n) newBest = false;
}

function judge(keyed) {
  hush();
  if (!ch) return;
  log.letter({ ch, right: keyed === ENCODE[ch], unit: unit(), delay: firstAt !== null && firstAt >= askedAt ? firstAt - askedAt : null });
  firstAt = null;
  if (mode === "today") return judgeToday(keyed);
  if (keyed === ENCODE[ch]) {
    verdict = "right"; was = ch;
    rowNow(streak + 1);
    counts = gotRight(counts, ch);
    if (mode === "copy" && streak % COPY_STEP === 0) pool = Math.min(order().length, pool + 1);
    ahead = mode === "send";
    if (mode === "send") onAtOnce();
    else afterVerdict(next, QUICK);
  } else {
    verdict = "wrong";
    rowNow(0);
    counts = gotWrong(counts, ch);
    afterVerdict(hear, PAUSE);
  }
  keep(MASTERY, JSON.stringify(counts));
  draw();
}

/* send: on to the next in the order (once: the pause, or keying through it) */
function onward() {
  if (!ahead) return;
  ahead = false;
  at = (at + 1) % order().length;
  ch = order()[at];
  askedAt = performance.now();
}

/* copy: a new one from the pool, sounded (not the same twice running) */
function next() {
  const from = order().slice(0, Math.min(pool, order().length));
  let c;
  do c = from[Math.floor(Math.random() * from.length)];
  while (from.length > 1 && c === ch);
  ch = c;
  verdict = "";
  hear();
}

function hear() {
  if (mode === "groups") return playGroups();
  if (!ch) return;
  listening = false;
  if (mode === "copy" && verdict === "wrong") { /* shown and sounded again: then key it */ }
  const ms = playMarks(ENCODE[ch], { wpm: speed.wpm() });
  askedAt = performance.now() + (mode === "copy" || mode === "today" ? ms : 0);
  if (mode === "copy" || mode === "today") { listening = true; draw(); later(() => { listening = false; draw(); }, ms + 50); }
}

/* ---------- today: the day's review ---------- */
const learnedNow = () => [...order()].filter(c => learned(counts, c));
function today() {
  daily = dailyFor(keptJSON(DAILY_KEY), review, learnedNow(), dayOf());
  if (daily.set.length) keep(DAILY_KEY, JSON.stringify(daily));
}
/* the next of the set not yet got through, sounded; none: the day's done */
function nextToday() {
  if (!daily) today();
  const left = daily ? daily.set.filter(c => !daily?.done.includes(c)) : [];
  ch = left[0] ?? "";
  firstTry = true;
  verdict = "";
  if (ch) hear(); else draw();
}
function judgeToday(keyed) {
  if (!daily) return;
  const day = daily.day;
  if (keyed === ENCODE[ch]) {
    verdict = "right"; was = ch;
    rowNow(streak + 1);
    if (firstTry) review = reviewed(review, ch, true, day);
    daily = doneWith(daily, ch);
    afterVerdict(nextToday, QUICK);
  } else {
    verdict = "wrong";
    rowNow(0);
    if (firstTry) { review = reviewed(review, ch, false, day); firstTry = false; }
    afterVerdict(hear, PAUSE);
  }
  keep(REVIEW_KEY, JSON.stringify(review));
  keep(DAILY_KEY, JSON.stringify(daily));
  draw();
}
function drawToday() {
  const set = daily?.set ?? [], done = daily?.done ?? [];
  $("#learned").replaceChildren(...set.map(c => {
    const s = el("span", [done.includes(c) ? "got" : "way", c === ch && !done.includes(c) ? "here" : ""].filter(Boolean).join(" "), c);
    s.title = done.includes(c) ? `${c}: done today` : `${c}: to review`;
    return s;
  }));
  $("#score").textContent = `${done.length}/${set.length}`;
  const days = running(daily, dayOf());
  $("#row-line").textContent = `today · ${done.length} of ${set.length}` + (days ? ` · ${days} ${days === 1 ? "day" : "days"} running` : "");
  const over = set.length > 0 && !ch;
  const shown = !set.length ? "" : over ? "✓" : verdict === "wrong" ? ch : "?";
  $("#ch").textContent = shown;
  $("#ch").classList.toggle("unknown", shown === "?");
  $("#keyed").replaceChildren(...(code ? marksOf(code) : verdict === "wrong" ? marksOf(ENCODE[ch], true) : []));
  const v = quiet ? "" : verdict;
  const say = !set.length ? "nothing learned yet: send or copy first"
    : v === "right" ? `${was}, right` : v === "wrong" ? "it was that: again"
    : over ? "done for today: more tomorrow" : listening ? "listen" : "key it";
  $("#say").className = `say ${v}`;
  $("#say").textContent = (v === "right" ? "✓ " : v === "wrong" ? "✕ " : "") + say;
}
/* a new day while it's open: the next day's review */
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && mode === "today" && daily && daily.day !== dayOf()) start();
});

/* ---------- the keys: a letter judged when you pause ---------- */
let gapTimer = null;
const letterGap = () => Math.min(GAP_MAX, Math.max(GAP_MIN, 3 * unit()));
function press(lane, stamp = performance.now()) {
  if (mode === "groups") return;
  if (mode === "today" && (verdict === "right" || !ch)) return;   // (got: on to the next by itself; done: nothing to key)
  keys[lane].classList.add("down");
  /* keying in a verdict's pause skips it */
  if (verdict) { hush(); onward(); verdict = ""; quiet = false; listening = false; if (mode === "copy" && !ch) next(); }
  clearTimeout(gapTimer);
  if (!code) { log.reset(); firstAt = stamp; }
  log.press(lane, stamp);
  code += lane;
  playMarks(lane, { wpm: speed.wpm() });
  draw();
}
function release(lane, stamp = performance.now()) {
  keys[lane].classList.remove("down");
  if (mode === "groups" || !code) return;
  log.release(lane, stamp);
  clearTimeout(gapTimer);
  gapTimer = setTimeout(() => { const c = code; code = ""; judge(c); }, letterGap());
}

const keys = { ".": $('#keys [data-lane="."]'), "-": $('#keys [data-lane="-"]') };
createPaddles({
  pads: keys,
  ctrl: () => false,
  mouse: () => false,
  press, release,
  keydown(event) {
    if (share.isOpen()) { if (event.code === "Escape") share.open(false); return true; }
    if (event.target.closest?.("select, input, textarea")) return true;
    if (event.code === "Space" && !chord(event)) { event.preventDefault(); if (!event.repeat) hear(); return true; }
    return false;
  },
  clickable: ".modes, .settings, .corner-gear, .tray-slot, .groups, .hero-top, .share-menu",
});

/* ---------- groups: Koch's ---------- */
function newGroups() {
  sent = groups(known, { order: order() });
  $("#g-typed").value = "";
  $("#g-sent").replaceChildren();
  $("#g-check").disabled = false;
  $("#g-say").textContent = "play, then type what you hear: five groups of five";
}
/* the groups at wpm, the gaps stretched to farns. (play-marks reads a
   space as two units more: so many more as the stretch asks) */
function playGroups() {
  if (!sent.length || $("#g-check").disabled) newGroups();
  const t = timing(speed.wpm(), speed.fwpm());
  const more = Math.max(0, Math.round((t.letter / t.unit - 3) / 2));
  const gap = " " + " ".repeat(more);
  const morse = sent.map(g => [...g].map(c => ENCODE[c]).join(gap)).join(` /${gap}`);
  playMarks(morse, { wpm: speed.wpm() });
  $("#g-typed").focus({ preventScroll: true });
}
function drawGroups() {
  const set = order().slice(0, Math.min(known, order().length));
  $("#row-line").textContent = `groups · ${set.length} characters: ${[...set].join(" ")}`;
}
$("#g-play").addEventListener("click", () => { $("#g-play").blur(); playGroups(); });
$("#groups").addEventListener("submit", event => {
  event.preventDefault();
  if (!sent.length) return;
  const s = score(sent, $("#g-typed").value);
  const pct = Math.round(s.rate * 100);
  /* what was sent, each character right or wrong as typed */
  const got = $("#g-typed").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  let i = 0;
  $("#g-sent").replaceChildren(...sent.flatMap((g, k) => [...(k ? [" "] : []), ...[...g].map(c => el("span", got[i++] === c ? "ok" : "miss", c))]));
  const up = s.rate >= PASS && known < order().length;
  if (up) { known++; keep(KOCH, String(known)); }
  $("#g-say").textContent = `${s.right} of ${s.of}, ${pct}%` + (up ? ` · and a new one: ${order()[known - 1]}` : s.rate >= PASS ? " · all of them" : ` · ${Math.round(PASS * 100)}% for a new one`);
  $("#g-check").disabled = true;
  const set = order().slice(0, Math.min(known, order().length));
  $("#row-line").textContent = `groups · ${set.length} characters: ${[...set].join(" ")}`;
  draw();
});
/* play again before checking: the same groups again; after checking,
   a new set (the score stays up till then) */

/* ---------- the mode, the order, start over ---------- */
function start() {
  hush();
  clearTimeout(gapTimer);
  code = ""; verdict = ""; quiet = false; ahead = false; listening = false; firstAt = null;
  streak = 0; newBest = false;
  if (mode === "send") { at = Math.min(at, order().length - 1); ch = order()[at]; askedAt = performance.now(); }
  else if (mode === "copy") { ch = ""; pool = COPY_FIRST; }
  else if (mode === "today") { ch = ""; daily = null; }
  else { ch = ""; newGroups(); }
  draw();
  if (mode === "copy") next();
  if (mode === "today") nextToday();
}
for (const b of document.querySelectorAll(".modes button")) b.addEventListener("click", () => {
  b.blur();
  if (mode === b.dataset.mode) return;
  mode = b.dataset.mode;
  save();
  start();
});
for (const [k, name] of Object.entries(ORDER_NAMES)) $("#order").append(new Option(name, k));
$("#order").value = orderKey;
$("#order").addEventListener("change", () => { orderKey = $("#order").value; at = 0; save(); $("#order").blur(); start(); });
$("#forget").addEventListener("click", () => {
  counts = {}; known = KOCH_MIN; at = 0; review = {}; daily = null;
  keep(MASTERY, "{}"); keep(KOCH, String(KOCH_MIN)); keep(REVIEW_KEY, "{}"); keep(DAILY_KEY, "{}");
  toast("practice from the start");
  start();
});
$("#hear").addEventListener("click", () => { $("#hear").blur(); hear(); });

/* the gear, as Key hero's: the settings in the keys' place */
function setTray(open) {
  $("#tray").hidden = !open;
  $("#gear").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("tray-open", open);
}
setTray(false);
$("#gear").addEventListener("click", () => { setTray($("#tray").hidden); $("#gear").blur(); });
document.addEventListener("pointerdown", event => {
  if (!$("#tray").hidden && !event.target.closest("#tray, #gear")) setTray(false);
});

/* share: the page at this speed */
const link = () => withSettings(`${siteOrigin()}/practice/`, { wpm: speed.wpm(), fwpm: speed.fwpm() });
const share = createShare({
  toggle: $("#share-toggle"),
  menu: $("#share"),
  copy: { link },
  native: () => ({ title: "practice · dot-da.sh", text: "Morse code practice: send, copy, and Koch's groups.", url: link() }),
  opened: () => hush(),
});

speed.show();
start();
