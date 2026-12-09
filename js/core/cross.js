/*
 * Key cross's puzzles and rules (/cross, js/cross/main.js): a word
 * written down the page a letter to a row, each row its letter's
 * marks. The clue is for the word; each row is as long as its
 * letter's code (a crossword's lengths), and has its own hints, from
 * least given away to most.
 *
 *   radio, "what a ham talks on"
 *
 *     □ □ □       R    3 marks · 1 dah · under A, a dit · Romeo
 *     □ □         A
 *     □ □ □       D
 *     □ □         I
 *     □ □ □       O
 *
 * Knows nothing of the page (tests/cross.cjs checks the puzzles in
 * plain Node).
 */
import { ENCODE, DECODE } from "./morse.js";
import { PHONETIC } from "./characters.js";

/** @type {[string, string][]} a word and its clue */
export const PUZZLES = [
  ["RADIO", "what a ham talks on"],
  ["KEY", "the lever Morse is sent with"],
  ["SIGNAL", "what a beacon sends"],
  ["TONE", "a note held steady"],
  ["CODE", "what Morse is, and what a program is written in"],
  ["SPARK", "the gap the first wireless jumped"],
  ["WIRE", "a telegraph line, for short"],
  ["DOT", "a short one, written"],
  ["DASH", "a long one, written; or a quick run"],
  ["ECHO", "a sound come back; the E of the alphabet that's spoken"],
  ["STORM", "static's loudest weather"],
  ["SHIP", "a sea's station, sending SOS"],
  ["MAST", "where a ship's aerial is hung"],
  ["RELAY", "to pass a message on"],
  ["HELLO", "the first thing said"],
  ["NIGHT", "when the low bands carry farthest"],
  ["LIGHT", "Morse without sound: a lamp"],
  ["MORSE", "the code's own name"],
  ["PARIS", "the word a speed is counted in"],
  ["QUIET", "what a good receiver is, between signals"],
  ["NOISE", "what a signal is copied out of"],
  ["LAMP", "a ship's light for signalling"],
  ["OCEAN", "the cable that crossed it in 1858"],
  ["COPY", "to hear and write down; or the sheet you write"],
  ["BAND", "a slice of the radio spectrum"],
  ["WAVE", "what a carrier is"],
  ["ANTENNA", "it sends and it hears"],
  ["FIST", "the way you send, as a hand's signature"],
  ["SEND", "the key's job"],
  ["HAM", "an amateur on the air"],
];

/* the hints for a letter, from least given away to most */
/** @param {string} ch a letter @returns {string[]} */
export function hintsFor(ch) {
  const code = ENCODE[ch];
  const dahs = [...code].filter(m => m === "-").length;
  const parent = code.length > 1 ? DECODE[code.slice(0, -1)] : null;
  const step = code.at(-1) === "." ? "a dit" : "a dah";
  return [
    dahs === 0 ? "no dahs" : dahs === code.length ? "all dahs" : `${dahs} dah${dahs > 1 ? "s" : ""}`,
    parent ? `under ${parent}, ${step}` : `from the top, ${step}`,
    PHONETIC[ch],
  ];
}

/* a row checked: its marks, keyed, against its letter's */
/** @param {string} marks @param {string} ch */
export const rowRight = (marks, ch) => marks === ENCODE[ch];

/* the day's puzzle: the same for everyone on a day, then on from there */
/** @param {number} day days since 1970 (dayOf) @returns {number} an index into PUZZLES */
export function puzzleOf(day) {
  const n = PUZZLES.length;
  return ((day % n) + n) % n;
}
export const dayOf = (date = new Date()) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
