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

/*
 * THE DAILY REVIEW: once learned, a character comes back to be copied
 * again, further apart each time it's got (the way flash cards are
 * spaced): a day, two, four, … at most MAX_EVERY. A miss brings it back
 * the next day, and the spacing starts over.
 *
 *   K  got ─ 1 day ─ got ─ 2 days ─ got ─ 4 days ─ missed ─ 1 day ─ …
 *
 * Each day's review is REVIEW of what's learned, the most overdue
 * first (one never reviewed is the most overdue of all), topped up
 * with the soonest due, so there's always a set and a day can be done.
 * Picked once a day and kept (Daily), so it holds still while it's
 * worked through; done, it counts towards the days running.
 *
 *   review: { K: { every: 4, due: "2026-12-14" }, … }
 *   daily:  { day: "2026-12-11", set: ["K", …], done: ["K"], streak: 3, last: "2026-12-10" }
 *           (last: the last day done; streak: days running up to it)
 *
 * Days are written as the date here, YYYY-MM-DD, so they compare as
 * text and a day starts at this midnight.
 */
export const REVIEW = 8;
export const MAX_EVERY = 64;
/** @typedef {{ every: number, due: string }} Spacing */
/** @typedef {Record<string, Spacing>} Review */
/** @typedef {{ day: string, set: string[], done: string[], streak: number, last: string }} Daily */

/** @param {Date} [date] @returns {string} */
export const dayOf = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
/** @param {string} day @param {number} n @returns {string} */
export const addDays = (day, n) => {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d + n));
};

/**
 * The day's set, from the characters given (the learned ones, in the
 * order practised): the most overdue first, ties in the order's order.
 * @param {Review} review @param {string[]} letters @param {string} day
 * @returns {string[]}
 */
export function dueOn(review, letters, day) {
  return letters
    .map((ch, i) => ({ ch, i, due: review[ch]?.due ?? "" }))
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.i - b.i))
    .slice(0, REVIEW)
    .map(x => x.ch);
}

/**
 * A character copied in the review: right, further off; wrong, tomorrow.
 * @param {Review} review @param {string} ch @param {boolean} ok @param {string} day
 * @returns {Review}
 */
export function reviewed(review, ch, ok, day) {
  const every = review[ch]?.every ?? 1;
  return { ...review, [ch]: ok ? { every: Math.min(MAX_EVERY, every * 2), due: addDays(day, every) } : { every: 1, due: addDays(day, 1) } };
}

/**
 * The day's review: as kept if it's today's, or a new one picked (the
 * streak carried over).
 * @param {Partial<Daily> | null | undefined} daily @param {Review} review @param {string[]} letters @param {string} day
 * @returns {Daily}
 */
export function dailyFor(daily, review, letters, day) {
  if (daily?.day === day && Array.isArray(daily.set) && daily.set.length) {
    return { day, set: daily.set, done: daily.done ?? [], streak: daily.streak ?? 0, last: daily.last ?? "" };
  }
  return { day, set: dueOn(review, letters, day), done: [], streak: daily?.streak ?? 0, last: daily?.last ?? "" };
}

/**
 * One of the day's set got through; the last of them makes the day done.
 * @param {Daily} daily @param {string} ch @returns {Daily}
 */
export function doneWith(daily, ch) {
  const done = daily.done.includes(ch) ? daily.done : [...daily.done, ch];
  const all = daily.set.every(c => done.includes(c));
  if (!all || daily.last === daily.day) return { ...daily, done };
  const streak = daily.last === addDays(daily.day, -1) ? daily.streak + 1 : 1;
  return { ...daily, done, streak, last: daily.day };
}

/** days running, as of `day` (gone once a whole day's been missed)
 * @param {Partial<Daily> | null | undefined} daily @param {string} day @returns {number} */
export const running = (daily, day) =>
  daily && (daily.last === day || daily.last === addDays(day, -1)) ? daily.streak ?? 0 : 0;
