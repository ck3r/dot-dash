/*
 * Practice, the way it's taught (js/practice/main.js, /practice/; the
 * watch's practice, apps/garmin Practice.mc and Mastery.mc, is the same):
 * the orders the characters come in, Koch's groups, and each
 * character's progress. Pure: no page, nothing kept here (the page
 * keeps it, as the watch keeps its own).
 *
 * THE ORDERS, the watch's three (Morse.mc ORDERS):
 *
 *   koch    K M U R E S N A P T L W I J Z F O Y V G Q H B C D X
 *           (LCWO's letters: sounds far apart first, so each new one
 *           is told from the rest by ear, never by counting)
 *   az      A to Z
 *   tree    E T I A N M S U R W D K G O H V F L P J B X C Y Z Q
 *           (a level of the tree at a time: one mark, two, three, four)
 */
import { ENCODE } from "./morse.js";

export const ORDERS = {
  koch: "KMURESNAPTLWIJZFOYVGQHBCDX",
  az: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  tree: "ETIANMSURWDKGOHVFLPJBXCYZQ",
};
export const ORDER_NAMES = { koch: "Koch", az: "A to Z", tree: "tree" };

/*
 * KOCH'S GROUPS: copy at full speed from the start, with two
 * characters, and one more each time you copy 90% of them. Never slow
 * sounds to count dots by, only more of them to tell apart.
 *
 *   K M  →  K M U  →  K M U R  →  …
 *
 * Groups of five, random, from the characters you have so far; the
 * newest comes up twice as often, being the one to learn.
 *
 *   groups(3)  →  ["KMMKU", "UKMUK", …]
 */
export const KOCH_MIN = 2;
export const PASS = 0.9;

/**
 * @param {number} known   how many of the order are learned
 * @param {{ order?: string, count?: number, size?: number, random?: () => number }} [options]
 * @returns {string[]}
 */
export function groups(known, { order = ORDERS.koch, count = 5, size = 5, random = Math.random } = {}) {
  const set = [...order.slice(0, Math.max(KOCH_MIN, Math.min(order.length, known)))];
  const pool = [...set, set[set.length - 1]];            // the newest, twice
  return Array.from({ length: count }, () =>
    Array.from({ length: size }, () => pool[Math.floor(random() * pool.length)]).join(""));
}

/* the groups as Morse to sound: a letter's gap inside a group, a
   word's between groups (play-marks.js reads it so) */
/** @param {string[]} gs */
export const groupsMorse = gs => gs.map(g => [...g].map(ch => ENCODE[ch]).join(" ")).join(" / ");

/*
 * How much of it was copied: each group's characters, place by place
 * (a group typed short or long is wrong where it differs), out of all
 * of them. Spaces between the groups as typed don't matter, nor case.
 *
 *   sent  KMMKU UKMUK      typed  kmmku ukmu      →  9 of 10 (the last missing)
 */
/** @param {string[]} sent @param {string} typed */
export function score(sent, typed) {
  const want = sent.join("");
  const got = String(typed).toUpperCase().replace(/[^A-Z0-9]/g, "");
  let right = 0;
  for (let i = 0; i < want.length; i++) if (got[i] === want[i]) right++;
  return { right, of: want.length, rate: want.length ? right / want.length : 0 };
}

/*
 * Each character's progress (the watch's Mastery.mc): learned once
 * it's been got right NEED times running, in send or copy, the same
 * count for both. A miss before then starts it over; once learned, it
 * stays (a slip isn't forgetting).
 *
 *   K  right ─ right ─ wrong ─ right ─ right ─ right   learned
 *        1       2       0       1       2       3
 *
 *   counts: { K: 3, M: 1, … }; right / wrong return a new one
 */
export const NEED = 3;
/** @typedef {Record<string, number>} Counts */
/** @type {(counts: Counts, ch: string) => boolean} */
export const learned = (counts, ch) => (counts[ch] ?? 0) >= NEED;
/** @type {(counts: Counts, ch: string) => Counts} */
export const right = (counts, ch) => ((counts[ch] ?? 0) >= NEED ? counts : { ...counts, [ch]: (counts[ch] ?? 0) + 1 });
/** @type {(counts: Counts, ch: string) => Counts} */
export const wrong = (counts, ch) => { const n = counts[ch] ?? 0; return n === 0 || n >= NEED ? counts : { ...counts, [ch]: 0 }; };
