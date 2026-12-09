/*
 * Nibble's rules (/nibble, js/nibble/main.js): a letter as units of
 * time, a row of them read back as a letter, and a guess told.
 *
 *   K   ▮▮▮ ▮ ▮▮▮ · · · · · · · ·     a dit one unit, a dah three,
 *       1 1 1 0 1 0 1 1 1 0 0 0 0     a unit of silence between
 *
 * Thirteen, as the longest letters take (J, Q, Y). Knows nothing of
 * the page, so the game's working can be checked in plain Node
 * (tests/nibble.cjs).
 */

export const WIDTH = 13;
export const TRIES = 5;
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/* a code as units of time, then silence to WIDTH */
/** @param {string} code @param {number} [width] @returns {(0 | 1)[]} */
export function unitsOf(code, width = WIDTH) {
  /** @type {(0 | 1)[]} */
  const out = [];
  [...code].forEach((m, i) => {
    if (i) out.push(0);
    for (let k = 0; k < (m === "." ? 1 : 3); k++) out.push(1);
  });
  while (out.length < width) out.push(0);
  return out;
}

/* and back: runs of sound a unit apart, each one or three long;
   anything else (an empty row too) reads as nothing (null) */
/** @param {(0 | 1 | boolean)[]} units @returns {string | null} */
export function readUnits(units) {
  const s = units.map(u => (u ? "1" : "0")).join("").replace(/0+$/, "");
  if (!s || s[0] === "0" || /00/.test(s)) return null;
  const marks = s.split("0").map(run => (run === "1" ? "." : run === "111" ? "-" : null));
  return marks.includes(null) ? null : marks.join("");
}

/*
 * A guess told, a unit at a time: one filled is "right" if the letter
 * sounds there too, "wrong" if it's silent there; one left empty is
 * never told (""). With a guess bound to be a letter, that's no
 * give-away: the most it can fill is its own letter's sound.
 */
/** @type {(guess: (0 | 1 | boolean)[], answer: (0 | 1 | boolean)[]) => ("" | "right" | "wrong")[]} */
export const tell = (guess, answer) => guess.map((u, i) => (!u ? "" : answer[i] ? "right" : "wrong"));
