/*
 * ============================================================
 * KEY DASH (/dash) — a runner; the letters come at it as obstacles
 * ============================================================
 *
 * The game from docs/games.md, first drawn for the Garmin app
 * (/design/watch/app/): a runner, and a text coming at it a mark at a
 * time. A dot is a hurdle, jumped with the dit key; a dash is a beam
 * at head height, as long as a dash, ducked under with the dah key
 * held. The obstacles carry the code and stay as they are, so a
 * letter is learned by its shape coming at you; and each press sounds
 * its mark, so the hand hears what it sends.
 *
 *                  R A I N                    the word, at the top
 *         ⌐R                                  its stroke letter, over
 *          ●      ▮   ▔▔▔▔▔ ● ▔▔▔▔▔   ▮       the runner while it passes
 *        ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 *               THE  AND  FOR                 the words done
 *
 * The marks are laid out as keyed, at the speed set (wpm, and farns.
 * stretching the gaps): a letter's gap between letters, a word's
 * between words, and inside a letter a little more room than the
 * code's one unit (ROOM, below), so a hand learning can lead or lag a
 * little and still clear. Just after every dash, where the hand lets
 * go of the dah, hangs a brass crumb at head height: taken standing
 * up, missed still ducked. Three in a row and it
 * all goes bronze, each mark worth two, until one's missed, a mark
 * is hit, or a hurdle is landed on (keyed, but early: not perfect).
 * A crumb missed is a strike too, once a letter (and none in a hit's
 * grace), and the letter isn't clean: the dah held down through O or
 * M, one beam to the next, clears the beams but sends the dashes run
 * together, and that's a miskey.
 *
 * A hit is a strike (Key hero's boxes, game/strikes.js), a letter
 * cleared clean heals a third, three whole ones and the run is over.
 * And a hit is a stumble: the run slows to 5 wpm in a moment, then
 * picks up again to where it was cruising, so a miskey costs time as
 * a trip would:
 *
 *   wpm  15 ──────╮            ╭────── 15
 *                 │         ╱
 *         5       ╰──── ╱               ¼ s down, 1.5 wpm a second up
 *                hit
 *
 * (Already at 5 or under, it drops to three fifths, never under 3.)
 *
 * After a hit, a moment's grace (the runner blinks): what it touches
 * then costs no strike, so one miss is one strike. A jump come down
 * too early lands on the hurdle like a step and drops off the far
 * side: no hit, so no strike and no stumble (it was a dot, keyed);
 * but not clean either: the crumbs' run starts again, and its letter
 * heals nothing (a strike is for a miss; early is a lesser thing).
 * Touching a hurdle never changes the jump itself: one clipped on the
 * way up (a little late) still goes to its full height, and one only
 * grazed coming down falls as it was falling (through it: the hurdle
 * stays standing, dimmed a little). Only a runner come down
 * onto its top (its middle over the hurdle, from above) stands on it,
 * then falls off the far side as a jump falls.
 *
 * With ramp, a word cleared clean is a wpm faster to cruise at.
 *
 *   ready ── a key ──▶ running ── three strikes ──▶ done
 *     ▲                  │  ▲                         │
 *     │      esc, p, ␣   ▼  │                         │
 *     │                  paused                       │
 *     └──────────────── a key (again) ────────────────┘
 *
 * The page is Key hero's (its settings, card, share menu, keys, and
 * a text of your own typed by tapping the word at the top: the game
 * furniture in js/game/), the run its own. (Named to sit beside Key
 * hero; "dot dash" would read as the site's own name.)
 */
import { DECODE, format } from "../core/morse.js";
import { timing } from "../core/keyer.js";
import { STROKES, createLetter } from "../core/strokes.js";
import { siteOrigin } from "../core/where.js";
import { timeline } from "../shared/playback.js";
import { createSound } from "../shared/sound.js";
import { $ } from "../shared/dom.js";
import { keep, kept, keptJSON, keptBox } from "../game/store.js";
import { createSpeed } from "../game/speed.js";
import { createLook } from "../game/look.js";
import { createPaddles, chord } from "../game/paddles.js";
import { createStrikes } from "../game/strikes.js";
import { createTexts } from "../game/texts.js";
import { createShare } from "../game/share.js";
import { applyLinked, withSettings } from "../game/link.js";
import { createTyping } from "../game/typing.js";
import { createWin } from "../game/win.js";
import { createLetterLog } from "../game/letter-log.js";

/* each letter counted (the profile shows them): the keys pressed in a
   run since the last letter went by are this one's; cleared, it's right */
const letterLog = createLetterLog("dash");

const SONGS = ["SOS SOS SOS", "CQ CQ DE K", "PARIS PARIS", "TIME ITEM EMIT", "OMO MOM TOTO", "HELLO WORLD"];
/* what "random" draws from: short, common, and a few of the air's own */
const BAG = ["THE", "AND", "FOR", "YOU", "NOT", "ARE", "BUT", "ALL", "CAN", "ONE", "OUT", "DAY", "GET", "HOW", "NEW", "NOW", "OLD",
  "SEE", "TWO", "WAY", "TIME", "GOOD", "HERE", "NAME", "RAIN", "WIND", "SEND", "KEY", "CODE", "DOT", "DASH", "TONE", "WIRE", "SHIP",
  "MOON", "STAR", "EAST", "WEST", "RADIO", "SOS", "CQ", "TEST", "MORSE", "OK", "YES", "MOM", "TOO"];
const BEST_KEY = "dot-dash:dash-best";

/* the run, in the picture's units (a 420 × 200 view) */
const U = 40;                 // a unit of the code, along the ground
const GROUND = 170, RUNNER = 110, R = 15;
const HURDLE = { w: 14, h: 30 };
/* the beam's foot below the runner's head standing (30 up), above it
   ducked (15 up): it has to be ducked */
const BEAM = { y: GROUND - 40, h: 12 };
/* a brass crumb just after every dash, at head height: taken standing
   up, missed still ducked. It teaches when to let go of the dah: as
   the beam ends, not after */
const POINT = { y: GROUND - 24, r: 4 };
/* after a hit, a moment's grace while the run picks up again: what
   it touches then costs nothing (and scores nothing), so one miss is
   one strike */
const GRACE = 1500;
const JUMP_H = 58;
/*
 * A letter's section, as Key hero's road has it: a dotted line a
 * unit before its first mark and a unit after its last, so the run
 * between one letter's end and the next one's start shows as the
 * space it is.
 *
 *     ┊ ▮   ▔▔▔▔▔   ▮ ┊         ┊ ▮ ▮ ┊
 *     ┊      K        ┊  space  ┊  I  ┊
 */
const SEP = { margin: 1, top: GROUND - 96 };

/*
 * Room to learn in. The marks keep their lengths (a dash is three
 * dots long, a beam as long as a dash), but the gaps inside a letter
 * are two units, not one: room to land between two hurdles, and to
 * stand up between two beams, where a crumb hangs. From a dash to a
 * dot, half a unit more: the hand has to let go of the dah and wait a
 * beat before the dit, or the two run together into one long tone (a
 * bad habit on the air), and two crumbs there ask for both (below).
 * And the hits forgive a little either way, so a hand that leads or
 * lags still clears and goes on learning:
 *
 *   a beam      half a unit at each end doesn't count: ducked a
 *               little late, or up a little early, it's clear
 *               ░▓▓▓▓▓▓▓▓░
 *   a hurdle    none: it's met where it's drawn, the runner's circle
 *               against its box, edge to edge (touching from above
 *               is a landing on it, a step; from the side, a hit)
 *   a point     taken a little either side of the runner's middle
 */
const ROOM = { inner: 2, dashToDot: 2.5, beamEnds: 0.5 * 40, point: 9 };

/* the runner's circle and a hurdle's box (its left edge at sx on the
   screen), as drawn: how far across from the circle's middle to the
   box (0 over it), and whether they touch

        ◯          the circle: centre RUNNER, GROUND - air - R
     ▕▔▔▏          the box: sx … sx + w, GROUND - h … GROUND       */
const across = sx => Math.max(0, sx - RUNNER, RUNNER - (sx + HURDLE.w));
function touches(sx, air) {
  const cy = GROUND - air - R;
  const dy = Math.max(0, (GROUND - HURDLE.h) - cy, cy - GROUND);
  return across(sx) ** 2 + dy ** 2 < (R - 0.5) ** 2;    // (half a pixel: a graze isn't a touch)
}
const LETTER = 54;            // a stroke letter's size, riding over the run
const CARD_HOLD = 900;        // ms the card stays before a key sends it away
const NS = "http://www.w3.org/2000/svg";

const texts = createTexts({ list: $("#song"), texts: SONGS, bag: BAG, draw: 5, key: "dot-dash:dash-song", change: load });
const speed = createSpeed({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), wpmKey: "dot-dash:dash-wpm", fwpmKey: "dot-dash:dash-fwpm", start: 5, change: load });
const look = createLook({ ctrl: $("#opt-ctrl"), mouse: $("#opt-mouse") });
const ramp = keptBox($("#opt-ramp"), "dot-dash:dash-ramp", { change: load });
/* a link's settings (the speed, ramp) for this visit, over what's kept */
applyLinked({ wpm: $("#opt-wpm"), fwpm: $("#opt-fwpm"), ramp: $("#opt-ramp"), show: () => speed.show() });
const strikes = createStrikes({ element: $("#strikes") });

/* the station's tone, at the pitch set there */
const sound = createSound();
const pitch = Number(keptJSON("dot-dash:tx-settings")["opt-hz"]);
if (pitch) sound.setPitch(pitch);

const keys = { ".": $('.keybox [data-lane="."]'), "-": $('.keybox [data-lane="-"]') };
const svg = $("#run"), layer = svg.querySelector(".obstacles"), lettersLayer = svg.querySelector(".letters"), runner = svg.querySelector(".runner");

/*
 * The view as wide as its box. On a short, wide screen (a phone on its
 * side) the run is low, and the 420-wide picture shrank to a strip in
 * the middle; widened, the ground runs edge to edge and more of what's
 * coming shows. The runner keeps its place from the left.
 *
 *   ┌──────────────────────────────┐        ┌──────────────────────────────┐
 *   │         ● ▮ ▔▔▔              │   →    │ ● ▮ ▔▔▔ ● ▮ ▮ ▔▔▔ ●  ▮ ▔▔▔   │
 *   │       ━━━━━━━━━              │        │━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━│
 */
const VIEW = { w: 420, h: 200 };
new ResizeObserver(() => {
  const { width, height } = svg.getBoundingClientRect();
  const w = height > 0 ? Math.max(VIEW.w, Math.round(VIEW.h * width / height)) : VIEW.w;
  svg.setAttribute("viewBox", `0 0 ${w} ${VIEW.h}`);
  svg.querySelector(".ground").setAttribute("x2", String(w));
}).observe(svg);

let state = "ready", frame = 0, last = 0, endedAt = 0;
/* wpm: the speed now; cruise: the speed to run at (the fader's, and
   ramp's); a stumble pulls wpm down and it climbs back to cruise */
let wpm = 5, cruise = 5, gaps = { letter: 3, word: 7 };     // the gaps in units (farns. stretches them)
let stumbleAt = -1, stumbleFrom = 5, graceUntil = 0, step = null, dropAt = -1, dropFrom = 0, dropMs = 1;
const STUMBLE = { to: 5, ms: 250, back: 1.5 };      // down to 5 wpm in ¼ s; back 1.5 wpm a second
let x = 0, laidTo = 0, queue = [], words = [];
let obstacles = [], points = [], letters = [], laidWords = [], seps = [];
let jumpAt = -1, air = 0, ducking = false;
let marks = 0, clean = 0, cleared = 0, row = 0, bronze = false, taken = 0, longest = 0;
let result = "";

/* a run's win: a new best (it ends only on three strikes) keys V,
   ...-, on the card's border and in the tab (js/game/win.js) */
const win = createWin({ frame: $("#card") });
const setState = next => { if (next !== "done") win.rest(); state = next; document.body.dataset.state = next; };
const unit = () => 1200 / wpm;                       // ms
const pxPerMs = () => U / unit();
/* the jump lasts about two units' worth, as a dit and its gap: quick
   at speed, never too quick to see */
const jumpMs = () => Math.min(520, Math.max(170, 1.7 * unit()));

/* a word's marks in units: each as long as it sounds, ROOM.inner
   between marks in a letter, the letter's gap between letters (the
   shape timeline() gives, with the room) */
function layout(codes) {
  const marks = [];
  let at = 0;
  codes.forEach((code, k) => {
    if (k) at += gaps.letter;
    [...code].forEach((m, i) => {
      if (i) at += code[i - 1] === "-" && m === "." ? ROOM.dashToDot : ROOM.inner;
      const len = m === "." ? 1 : 3;
      marks.push({ start: at, end: at + len, mark: m, letter: k, index: i });
      at += len;
    });
  });
  return { marks, duration: at };
}

/* the next word, laid out ahead from x0: each mark an obstacle where
   it would sound; a bronze point in each gap between two dashes; a
   stroke letter for each letter */
function lay(x0) {
  /* nothing to run (a text of your own, typed empty): nothing laid */
  if (!words.length) return x0 + 1000;
  if (!queue.length) queue = words.slice();
  const codes = queue.shift();
  const text = codes.map(c => DECODE[c] ?? "?").join("");
  const word = { text, codes, hits: 0, done: false };
  laidWords.push(word);
  const { marks: timed, duration } = layout(codes);
  /* each letter's own: whether a crumb of it was missed (then it isn't
     clean), and whether that's been a strike yet (once a letter) */
  const lettersOwn = codes.map(() => ({ missed: false, struck: false }));
  timed.forEach((m, i) => {
    const dot = m.mark === ".";
    const o = { x: x0 + m.start * U, w: dot ? HURDLE.w : (m.end - m.start) * U, dot, word, letter: m.letter, index: m.index,
      last: m.index === codes[m.letter].length - 1, done: false, hit: false, own: lettersOwn[m.letter] };
    o.el = document.createElementNS(NS, "rect");
    o.el.setAttribute("class", `ob ${dot ? "dot" : "dash"}`);
    o.el.setAttribute("width", o.w);
    o.el.setAttribute("height", dot ? HURDLE.h : BEAM.h);
    o.el.setAttribute("y", dot ? GROUND - HURDLE.h : BEAM.y);
    layer.append(o.el);
    obstacles.push(o);
    /* a crumb just after every dash, where the hand lets go of the dah:
       in the middle of the gap to the next mark of the letter, or a
       unit on after a letter's last dash. Before a dot, two: one as the
       hand lets go, one as it waits, still on the ground, before the
       jump (jumped early, it's jumped over)

          ▔▔▔▔▔  ●  ●   ▮        a dash, let go, wait, the dot */
    const next = timed[i + 1];
    if (!dot) {
      const inLetter = next && next.letter === m.letter;
      const afters = !inLetter ? [1] : next.mark === "." ? [0.6, 1.3] : [(next.start - m.end) / 2];
      for (const after of afters) {
        const p = { x: x0 + (m.end + after) * U, done: false, own: lettersOwn[m.letter] };
        p.el = document.createElementNS(NS, "circle");
        p.el.setAttribute("class", "point");
        p.el.setAttribute("r", POINT.r);
        p.el.setAttribute("cy", POINT.y);
        layer.append(p.el);
        points.push(p);
      }
    }
  });
  /* each letter's stroke letter, inked as its marks are cleared */
  codes.forEach((code, k) => {
    const own = timed.filter(m => m.letter === k);
    const ch = text[k];
    const local = timeline([[code]], { unit: 1, letter: 3, word: 7 }).marks;
    const drawn = STROKES[ch] ? createLetter(STROKES[ch], local) : null;
    const el = drawn ? drawn.el : document.createElementNS(NS, "svg");
    if (!drawn) {
      el.setAttribute("viewBox", "0 0 100 100");
      el.innerHTML = `<text x="50" y="80" text-anchor="middle" font-size="90">${ch}</text>`;
    }
    for (const [name, value] of Object.entries({ y: 14, width: LETTER, height: LETTER })) el.setAttribute(name, value);
    el.classList.add("rider");
    lettersLayer.append(el);
    drawn?.at(0);
    letters.push({ word, k, el, drawn, local, from: x0 + own[0].start * U, to: x0 + own.at(-1).end * U, inked: 0 });
    for (const at of [x0 + (own[0].start - SEP.margin) * U, x0 + (own.at(-1).end + SEP.margin) * U]) {
      const line = document.createElementNS(NS, "line");
      line.setAttribute("class", "sep");
      line.setAttribute("y1", SEP.top);
      line.setAttribute("y2", GROUND);
      layer.prepend(line);        // behind the obstacles
      seps.push({ x: at, el: line });
    }
  });
  return x0 + (duration + gaps.word) * U;
}

function showWord() {
  /* the word coming at the top, what's cleared of it lit; the words
     done below the run */
  const w = $("#word");
  /* typing: the whole text as it's typed, a caret after it */
  if (typing?.on()) {
    w.word = null;
    w.replaceChildren(document.createTextNode(texts.typed()), Object.assign(document.createElement("span"), { className: "caret", textContent: "▮" }));
    return;
  }
  const next = obstacles.find(o => !o.done);
  if (!next) return;
  if (w.word !== next.word) {
    w.word = next.word;
    w.replaceChildren(...[...next.word.text].map(ch => Object.assign(document.createElement("span"), { textContent: ch })));
  }
  /* (not "now": that's Key hero's caret line, placed by the keys) */
  [...w.children].forEach((s, i) => { s.className = i < next.letter ? "cleared" : i === next.letter ? "here" : ""; });
}

function wordDone(word) {
  word.done = true;
  cleared++;
  const span = Object.assign(document.createElement("span"), { textContent: word.text, className: word.hits ? "hit" : "" });
  const done = $("#done");
  done.prepend(span);
  while (done.children.length > 6) done.lastChild.remove();
  /* ramp: a word cleared clean, and the next is a wpm faster */
  if (ramp() && !word.hits && cruise < 40) cruise++;
}

function setRow(n) {
  row = n;
  longest = Math.max(longest, row);
  [...$("#bronze").children].forEach((b, i) => b.classList.toggle("on", i < Math.min(row, 3)));
  $("#bronze").setAttribute("aria-label", `${row} brass crumbs in a row`);
  bronze = row >= 3;
  document.body.classList.toggle("bronzed", bronze);
}

/* each piece of the run where it is, for how far it's gone */
function place() {
  for (const o of obstacles) o.el.setAttribute("x", (o.x - x).toFixed(1));
  for (const p of points) p.el.setAttribute("cx", (p.x - x).toFixed(1));
  for (const l of seps) { const at = (l.x - x).toFixed(1); l.el.setAttribute("x1", at); l.el.setAttribute("x2", at); }
  /* each stroke letter: in over its first mark, held over the runner
     while its marks pass under, then dragged off by its last one */
  for (const l of letters) {
    let left = Math.max(RUNNER - LETTER / 2, l.from - x);
    if (l.to - x < left + LETTER) left = l.to - x - LETTER;
    l.el.setAttribute("x", left.toFixed(1));
  }
}

/* how far a stumble drops it: to 5 wpm; already at 5 or under, to
   three fifths of it (never under 3), so it's always felt */
const low = from => (from > STUMBLE.to ? STUMBLE.to : Math.max(3, from * 0.6));

/* the speed now: down in a stumble, then back up to cruise */
function pace(now, dt) {
  if (stumbleAt >= 0 && now - stumbleAt < STUMBLE.ms) {
    const k = (now - stumbleAt) / STUMBLE.ms;
    wpm = stumbleFrom + (low(stumbleFrom) - stumbleFrom) * (1 - (1 - k) ** 2);   // eased: a trip, not a wall
  } else {
    if (stumbleAt >= 0) { stumbleAt = -1; runner.classList.remove("stumble"); }
    wpm = Math.min(cruise, wpm + STUMBLE.back * dt / 1000);
  }
  speed.show(Math.round(wpm) / speed.wpm());
}

function tick(now) {
  const was = air;          // the runner's height a frame ago: a landing is judged from where it came down
  const dt = Math.min(50, now - last);
  last = now;
  pace(now, dt);
  x += pxPerMs() * dt;
  while (laidTo - x < 700) laidTo = lay(laidTo);

  /* the runner: up in an arc while jumping; on a step (a hurdle come
     down on too early), along its top, then dropping off the far
     side; squashed while ducking; blinking in its grace */
  const jump = jumpMs();
  const phase = jumpAt >= 0 ? (now - jumpAt) / jump : 1;
  let lift = phase < 1 ? Math.sin(phase * Math.PI) * JUMP_H : 0;
  if (phase >= 1) jumpAt = -1;
  /*
   * A hurdle touched: the jump goes on as it was (its arc, above). The
   * hurdle's top is a floor only to a runner come down onto it: its
   * middle within half its radius of the hurdle, its foot not yet
   * below the top. One that only grazed a corner further out, or
   * clipped it going up, isn't held. Past the far edge (half a radius
   * on), it falls as a jump falls at this speed.
   *
   *        ◯ ─ ─ ◯             come down on it: stands, then falls
   *         ▕▔▔▔▏ ╲            off the far edge, at the jump's pace
   *     ◯                      a corner grazed: falls on as it was,
   *                              through it (the hurdle dimmed)
   *       ╲▕▔▔▔▏
   */
  if (step) {
    const sx = step.x - x;
    const overTop = across(sx) <= R / 2;
    if (overTop && (step.standing || air >= HURDLE.h - 2)) {
      step.standing = true;
      lift = Math.max(lift, HURDLE.h);
    } else if (step.standing || sx + step.w < RUNNER - R) {
      /* off its far edge (or gone by): a fall from where it stood */
      if (step.standing && lift < air) { dropAt = now; dropFrom = air; dropMs = (jump / 2) * Math.sqrt(air / JUMP_H); }
      step = null;
    }
  }
  if (dropAt >= 0) {
    const k = (now - dropAt) / dropMs;
    if (k >= 1) dropAt = -1;
    else lift = Math.max(lift, dropFrom * (1 - k * k));
  }
  air = lift;
  runner.setAttribute("transform", `translate(${RUNNER} ${GROUND - air}) scale(1 ${ducking && !step ? 0.5 : 1})`);
  runner.classList.toggle("grace", now < graceUntil);

  place();
  for (const o of obstacles) {
    const sx = o.x - x;
    /* over the runner: a hurdle wants it up, a beam wants it down */
    /* a beam forgives its ends; a hurdle counts only as it passes the
       runner's middle (ROOM) */
    const over = o.dot
      ? touches(sx, air)
      : sx + ROOM.beamEnds < RUNNER + R - 3 && sx + o.w - ROOM.beamEnds > RUNNER - R + 3;
    if (!o.done && !o.hit && !o.excused && !o.stepped && over) {
      /* a hurdle touched with the circle's middle above its top: come
         down on it (or clipped it going up), a step, ridden and
         rolled off, and the dot was keyed: no strike, no stumble.
         Early, though: the crumbs' run ends, and its letter isn't clean */
      const onTop = o.dot && GROUND - air - R <= GROUND - HURDLE.h;
      /* come down onto it: a frame ago its foot was at or over the
         top, it's falling, and its middle is within half a radius of
         the hurdle (a frame can carry it from over the top to inside) */
      const landing = o.dot && was >= HURDLE.h - 2 && air < was && across(sx) <= R / 2;
      const clear = o.dot ? false : ducking;
      if (onTop || landing) {
        /* the jump goes on (tick, above): it's held on the top only if
           it came down onto it */
        o.stepped = true;
        step = o;
        setRow(0);
        /* only grazed (a corner, coming down or going up): it goes
           on through it, the hurdle dimmed a little, so that reads */
        if (!landing) o.el.classList.add("grazed");
        if (landing) {
          step.standing = true;
          air = HURDLE.h;
          runner.setAttribute("transform", `translate(${RUNNER} ${GROUND - air}) scale(1 1)`);
        }
      } else if (!clear && now < graceUntil) {
        /* in the grace after a hit: no strike, no score */
        o.excused = true;
        o.el.classList.add("excused");
      } else if (!clear) {
        o.hit = true;
        o.word.hits++;
        o.el.classList.add("hit");
        /* the stumble, and the grace that follows (the runner blinks:
           that's the strike, seen) */
        stumbleAt = now; stumbleFrom = wpm;
        runner.classList.add("stumble");
        graceUntil = now + GRACE;
        /* and a miskey ends the bronze, as a missed crumb does */
        setRow(0);
        if (strikes.add(3)) return end();
      }
    }
    if (!o.done && sx + o.w < RUNNER - R) {
      o.done = true;
      if (!o.hit && !o.excused) marks += bronze ? 2 : 1;
      /* ink the letter's stroke to the end of this mark */
      const l = letters.find(l => l.word === o.word && l.k === o.letter);
      if (l?.drawn && !o.hit && !o.excused) l.drawn.at(l.local[o.index].end);
      if (o.last) {
        const hit = obstacles.some(p => p.word === o.word && p.letter === o.letter && (p.hit || p.stepped));
        if (!hit && !o.own.missed) { clean++; strikes.heal(1); }
        letterLog.letter({ ch: DECODE[o.word.codes[o.letter]] ?? "", right: !hit, unit: unit() });
        if (o.letter === o.word.codes.length - 1) wordDone(o.word);
      }
    }
  }

  /* the brass crumbs: taken standing as the runner passes, missed
     still ducked, and a missed one is a strike: once a letter (a dah
     held down through O is one miskey, one strike), and none in a
     hit's grace; and the letter isn't clean, so it heals nothing */
  for (const p of points) {
    const sx = p.x - x;
    if (p.done) continue;
    if (Math.abs(sx - RUNNER) < ROOM.point && !ducking && air < 14) {
      p.done = true;
      p.el.classList.add("taken");
      taken++;
      setRow(row + 1);
    } else if (sx < RUNNER - R - 2) {
      p.done = true;
      p.el.classList.add("missed");
      setRow(0);
      p.own.missed = true;
      if (!p.own.struck && now >= graceUntil) {
        p.own.struck = true;
        graceUntil = now + GRACE;
        if (strikes.add(3)) return end();
      }
    }
  }

  /* what's gone off the left goes */
  const gone = (o, far) => { if (far < -200) { o.el.remove(); return false; } return true; };
  obstacles = obstacles.filter(o => gone(o, o.x - x));
  points = points.filter(p => gone(p, p.x - x));
  seps = seps.filter(l => gone(l, l.x - x));
  letters = letters.filter(l => gone(l, l.to - x));
  showWord();
  $("#score").textContent = marks;
  frame = requestAnimationFrame(tick);
}

function load() {
  cancelAnimationFrame(frame);
  layer.replaceChildren();
  lettersLayer.replaceChildren();
  obstacles = []; points = []; letters = []; laidWords = []; seps = [];
  /* the text, drawn once for the run (random's draw too): what a link
     shares; when it runs out it comes round again */
  words = texts.words();
  queue = words.slice();
  wpm = cruise = speed.wpm();
  stumbleAt = -1; graceUntil = 0; step = null; dropAt = -1;
  runner.classList.remove("grace");
  runner.classList.remove("stumble");
  speed.show(1);
  const t = timing(speed.wpm(), speed.fwpm());
  gaps = { letter: t.letter / t.unit, word: t.word / t.unit };
  x = 0; laidTo = 460; jumpAt = -1; air = 0; ducking = false;
  marks = 0; clean = 0; cleared = 0; taken = 0; longest = 0;
  setRow(0);
  strikes.reset();
  while (laidTo < 1300) laidTo = lay(laidTo);
  place();
  runner.setAttribute("transform", `translate(${RUNNER} ${GROUND})`);
  $("#card").hidden = true;
  $("#word").word = null;
  $("#done").replaceChildren();
  showWord();
  $("#score").textContent = "0";
  setState("ready");
  $("#restart").disabled = true;
  $("#pause").disabled = true;
  $("#pause").textContent = "pause";
}

function run() {
  letterLog.reset();
  setTray(false);
  setState("running");
  $("#restart").disabled = false;
  $("#pause").disabled = false;
  $("#pause").textContent = "pause";
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function pause() {
  if (state !== "running") return;
  cancelAnimationFrame(frame);
  ducking = false;
  sound.key(false);
  setState("paused");
  $("#pause").textContent = "go on";
}

function end() {
  cancelAnimationFrame(frame);
  setState("done");
  endedAt = performance.now();
  const best = Number(kept(BEST_KEY)) || 0;
  if (marks > best) keep(BEST_KEY, String(marks));
  $("#c-marks").textContent = `${marks} marks`;
  $("#c-best").textContent = marks > best ? "your best" : best ? `best ${best}` : "";
  if (marks > best && marks > 0) win.key();
  $("#c-letters").textContent = clean;
  $("#c-words").textContent = cleared;
  $("#c-bronze").textContent = taken;
  $("#c-streak").textContent = longest;
  $("#c-speed").textContent = `${cruise} wpm`;
  result = `Key dash: ${marks} marks, ${cleared} words, ${longest} bronze in a row, at ${cruise} wpm`;
  $("#card").hidden = false;
  $("#pause").disabled = true;
}

/* a key: sounds as the hand sends it (the dit a dit long; the dah as
   long as it's held, as a straight key's tone is); in a run, the dit
   jumps and the dah held ducks; otherwise any key starts one (or goes
   on, or runs again) */
function press(lane) {
  if (typing.on()) return;
  keys[lane].classList.add("down");
  if (lane === ".") sound.mark(0, unit() / 1000);
  else sound.key(true);
  if (state === "done") { if (performance.now() - endedAt > CARD_HOLD) { load(); run(); } return; }
  if (state !== "running") run();
  letterLog.press(lane, performance.now());
  if (lane === ".") { if (jumpAt < 0) jumpAt = performance.now(); }
  else ducking = true;
}
function release(lane) {
  keys[lane].classList.remove("down");
  if (state === "running") letterLog.release(lane, performance.now());
  if (lane === "-") { ducking = false; sound.key(false); }
}

/* share, as Key hero's: the text as a link that opens here (random's
   draw too), and the run just played */
/* the text and the settings it's played at, so a run shared is the same run */
const linkHere = () => withSettings(words.length ? `${siteOrigin()}/dash/?/${format(words)}` : "", { wpm: speed.wpm(), fwpm: speed.fwpm(), ramp: ramp() });
const share = createShare({
  toggle: $("#share-toggle"),
  menu: $("#share"),
  copy: { link: linkHere, result: () => (result ? `${result} ${linkHere()}` : "") },
  native: () => ({ title: "Key dash", text: result || "Run this, in Morse:", url: linkHere() }),
  opened() {
    pause();
    $("#share-station").href = `/?/${format(words)}`;
  },
});

/* a text of your own, as Key hero's: the word at the top tapped, the
   station's keyboard in the keys' place; what's typed is the run's
   text, from the top */
const typing = createTyping({
  field: $("#word"),
  board: $("#kbd"),
  text: texts.typed,
  change: text => { texts.type(text); load(); },
  before: pause,
  /* nothing typed: back to the text that was chosen before */
  toggle: on => { if (!on) texts.settle(); load(); },
});

const PAUSE_KEYS = new Set(["Escape", "KeyP", "Space"]);
createPaddles({
  pads: keys,
  ctrl: look.ctrl,
  mouse: look.mouse,
  press,
  release,
  keydown(event) {
    if (share.isOpen()) {
      if (event.code === "Escape") share.open(false);
      return true;
    }
    if (typing.on()) { typing.key(event); return true; }
    if (event.target.closest?.("select, input")) return true;
    if (event.code === "KeyR" && !chord(event) && state !== "ready") {
      event.preventDefault();
      if (!event.repeat) load();
      return true;
    }
    if (!PAUSE_KEYS.has(event.code) || chord(event) || (state !== "running" && state !== "paused")) return false;
    event.preventDefault();
    if (!event.repeat) state === "running" ? pause() : run();
    return true;
  },
  off: typing.on,
  clickable: ".settings, .corner-gear, .tray-slot, .result, .hero-top, .share-menu, .word, .kbd",
});

/* the gear, as Key hero's: the settings in the keys' place, shut to
   start; a tap anywhere else shuts them, and so does a run starting */
function setTray(open) {
  $("#tray").hidden = !open;
  $("#gear").setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("tray-open", open);
}
setTray(false);
$("#gear").addEventListener("click", () => {
  setTray($("#tray").hidden);
  $("#gear").blur();
});
document.addEventListener("pointerdown", event => {
  if (!$("#tray").hidden && !event.target.closest("#tray, #gear")) setTray(false);
});
$("#pause").addEventListener("click", () => { $("#pause").blur(); state === "running" ? pause() : run(); });
$("#restart").addEventListener("click", () => { $("#restart").blur(); load(); });
$("#again").addEventListener("click", () => { load(); run(); });
$("#card-close").addEventListener("click", load);
/* looking away: the run waits */
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
addEventListener("blur", pause);

load();
