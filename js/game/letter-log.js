/*
 * A game's letters, counted (core/letter-stats.js, kept by
 * shared/letter-stats.js, seen in the profile): the game hands in its
 * key edges as they happen, and says when a letter's decided; what was
 * pressed since the last one is that letter's.
 *
 *   const log = createLetterLog("dash");
 *   log.press(lane, at)  log.release(lane, at)     ms, one clock
 *   log.letter({ ch, right, unit, delay? })        decided: counted
 *   log.letter({ ch, right, unit, presses })       or with its own presses
 *                                                  (a game that knows
 *                                                  which were which)
 *   log.reset()                                    a new run: drop what's held
 *
 * A letter decided with a key still down waits for it to come up.
 *
 *       ▬▬▬  ▪  ▬▬▬ │ ▪ ▪ ▪ …
 *       └── K ────┘ │ └ S, from here
 *              letter({ ch: "K" })
 */
import { measure } from "../core/letter-stats.js";
import { noteLetter } from "../shared/letter-stats.js";

/** @param {string} source */
export function createLetterLog(source) {
  /** @type {import("../core/letter-stats.js").Press[]} */
  let presses = [];
  /** @type {Record<string, number | null>} */
  const down = { ".": null, "-": null };
  /* a letter decided with its last key still down (Key stack drops a
     dit on the press): counted as that key comes up, so the press is
     this letter's and not the next one's */
  /** @type {LetterTry | null} */
  let waiting = null;
  /** @param {LetterTry} t */
  function count({ ch, right, unit, delay = null, presses: own }) {
    noteLetter(source, measure({ ch, right, unit, delay, presses: own ?? presses }));
    if (!own) presses = [];
  }
  return {
    /** @param {"." | "-"} lane @param {number} at */
    press(lane, at) { down[lane] = at; },
    /** @param {"." | "-"} lane @param {number} at */
    release(lane, at) {
      const from = down[lane];
      if (from === null) return;
      down[lane] = null;
      presses.push([lane, from, at]);
      if (waiting && down["."] === null && down["-"] === null) { const t = waiting; waiting = null; count(t); }
    },
    /** @param {LetterTry} t */
    letter(t) {
      if (!t.ch || t.ch === " ") return;
      if (waiting) { const w = waiting; waiting = null; count(w); }
      if (!t.presses && (down["."] !== null || down["-"] !== null)) waiting = t;
      else count(t);
    },
    reset() { presses = []; down["."] = down["-"] = null; waiting = null; },
  };
}
/** @typedef {{ ch: string, right: boolean, unit: number, delay?: number | null, presses?: import("../core/letter-stats.js").Press[] }} LetterTry */
