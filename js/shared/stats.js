/*
 * Your keying, counted: totals kept on this device, built only from
 * the event log (state.js), so nothing that keys knows it's here.
 *
 *   createStats({ state }) → {        (no state: read and clear only,
 *                                      as the profile does off the station)
 *     read()        the totals, and what's worked out from them
 *     clear()       start counting again from now
 *   }
 *
 * What it hears, and what it keeps:
 *
 *   mark ·  mark −      marks, and the letter being keyed
 *   letter / word       a letter closed: counted, by character;
 *                       timed, its speed too
 *   undo, word-back,    fixes
 *   erase (HH)
 *   send                a line returned, with something keyed on it
 *
 * Speed comes from timed keys only (straight, bug, a paddle): a
 * letter's marks and the gaps inside it, against the units it should
 * take. A tap has no timing, so tapping counts letters, not speed.
 *
 *        ─── ·   ───          K: 3 + 1 + 1 + 1 + 3 = 9 units
 *        └──── 540 ms ───┘    9 units in 540 ms: 60 ms a unit, 20 wpm
 *
 * Your fist, too: how long your dits, your dahs and the gaps inside
 * your letters really are, lately (timed keys only). Hearing starts
 * from it (js/station/rx.js): copying yourself, the reader's first guess
 * is your hand, not the textbook's.
 *
 * Kept as one small record in localStorage; never sent anywhere.
 */
import { DECODE } from "../core/morse.js";

/**
 * The station's event log (station/state.js record): what happened,
 * when, and whatever else that kind of event carries.
 * @typedef {object} LogEvent
 * @property {string} type          "mark", "letter", "word", "undo", "send", …
 * @property {number} at            performance.now()
 * @property {"." | "-"} [mark]
 * @property {(import("../core/keyer.js").Took & { unit?: number }) | null} [timing]
 * @property {boolean} [heard]      RX: someone else's keying
 * @typedef {{ on: (fn: (event: LogEvent) => void) => () => unknown }} EventLog
 *
 * @typedef {{ dit: number, dah: number, inside: number, n: number }} Fist   ms, and marks heard
 * @typedef {object} Totals
 * @property {string} since
 * @property {number} marks
 * @property {number} letters
 * @property {number} words
 * @property {number} lines
 * @property {number} fixes
 * @property {number} ms
 * @property {Record<string, number>} chars
 * @property {Record<string, [number, number, number]>} timed    units, ms, times
 * @property {number[]} recent
 * @property {Fist} [fist]
 */

const KEY = "dot-dash:stats";

/* the last this many timed letters make "your speed" */
const RECENT = 50;

/* a gap longer than a word space (7 units) is a pause, not keying */
const PAUSE_UNITS = 7;

/* the fist follows the last few dozen marks: each new one counts a tenth */
const FIST = 0.1;

/** @returns {Totals} */
const fresh = () => ({ since: new Date().toISOString(), marks: 0, letters: 0, words: 0, lines: 0, fixes: 0, ms: 0, chars: {}, timed: {}, recent: [] });

/** @returns {Totals} */
function load() {
  try {
    const saved = JSON.parse(/** @type {string} */ (localStorage.getItem(KEY)));   // (none: null)
    return saved && typeof saved.marks === "number" ? { ...fresh(), ...saved } : fresh();
  } catch { return fresh(); }
}

/* the units a code takes, its own gaps included: K -.- is 9 */
/** @param {string} code */
const unitsOf = code => [...code].reduce((n, m) => n + (m === "-" ? 3 : 1), 0) + code.length - 1;

/** @param {{ state?: EventLog }} [options] */
export function createStats({ state } = {}) {
  let s = load();
  let path = "", inWord = 0, onLine = 0;
  /** @type {(LogEvent["timing"])[]} */
  let times = [];

  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
  };

  /* a letter closed: counted, and timed if every mark was */
  function closeLetter() {
    if (!path) return;
    const ch = DECODE[path];
    s.letters++;
    inWord++;
    if (ch) s.chars[ch] = (s.chars[ch] ?? 0) + 1;
    if (times.length === path.length && times.every(Boolean)) {
      /* the first mark's gap is the space before the letter: not its own */
      /* (every one there, checked just above) */
      const ms = /** @type {import("../core/keyer.js").Took[]} */ (times).reduce((n, t, i) => n + t.on + (i ? /** @type {number} */ (t.gap) : 0), 0);
      const units = unitsOf(path);
      if (ms > 0) {
        s.recent.push(Math.round(1200 * units / ms));
        if (s.recent.length > RECENT) s.recent.shift();
        if (ch) {
          const [u, m, n] = s.timed[ch] ?? [0, 0, 0];
          s.timed[ch] = [u + units, m + ms, n + 1];
        }
      }
    }
    path = "";
    times = [];
    save();
  }

  state?.on(event => {
    if (event.heard) return;      // RX: someone else's keying, not yours
    switch (event.type) {
      case "mark": {
        s.marks++;
        onLine++;
        path += event.mark;
        times.push(event.timing);
        const t = event.timing;
        if (t) {
          s.ms += t.on + Math.min(t.gap ?? 0, PAUSE_UNITS * (t.unit || 60));
          const f = s.fist ??= { dit: 0, dah: 0, inside: 0, n: 0 };
          /** @param {"dit" | "dah" | "inside"} k @param {number} ms */
          const follow = (k, ms) => { f[k] = f[k] ? f[k] + (ms - f[k]) * FIST : ms; };
          follow(event.mark === "." ? "dit" : "dah", t.on);
          /* (the gap before a letter's first mark is a space, not the hand) */
          if (path.length > 1 && t.gap != null && t.gap > 0 && t.gap < 3 * (t.unit || 60)) follow("inside", t.gap);
          f.n++;
        }
        break;
      }
      case "letter":
        closeLetter();
        break;
      case "word":
        closeLetter();
        if (inWord) s.words++;
        inWord = 0;
        save();
        break;
      case "undo": case "word-back": case "erase":
        s.fixes++;
        path = "";
        times = [];
        save();
        break;
      case "send":
        closeLetter();
        if (inWord) s.words++;
        if (onLine) s.lines++;
        inWord = onLine = 0;
        save();
        break;
    }
  });

  function read() {
    const sorted = [...s.recent].sort((a, b) => a - b);
    const speed = sorted.length >= 5 ? sorted[Math.floor(sorted.length / 2)] : null;
    const most = Object.entries(s.chars).sort((a, b) => b[1] - a[1]).map(([ch]) => ch);
    /* the slowest, by time per unit, among letters keyed timed at
       least three times (fewer is luck, not a habit) */
    const slowest = Object.entries(s.timed)
      .filter(([, [, , n]]) => n >= 3)
      .map(([ch, [u, m]]) => /** @type {[string, number]} */ ([ch, m / u]))
      .sort((a, b) => b[1] - a[1])
      .map(([ch]) => ch);
    /* a fist is a habit: both marks, and a few dozen of them */
    const fist = s.fist && s.fist.n >= 30 && s.fist.dit && s.fist.dah && s.fist.inside ? s.fist : null;
    return { ...s, speed, most, slowest, fist };
  }

  function clear() {
    s = fresh();
    path = "";
    times = [];
    inWord = onLine = 0;
    save();
  }

  return { read, clear };
}
