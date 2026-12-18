/*
 * Each character, counted: how often it's been keyed right and wrong,
 * how fast, how true its marks and gaps, and how long before the
 * first key. From practice and the games alike (a try is the same
 * wherever it was keyed); kept by js/shared/letter-stats.js, shown in
 * the profile.
 *
 * Pure: no page, no storage. A try is measured once, as it closes,
 * from the key's own edges, then added to a record of sums (so the
 * record stays small, whatever the count):
 *
 *   presses   [lane, down, up], ms on any one clock
 *
 *        ▬▬▬▬▬▬     ▪▪       ▬▬▬▬▬▬▬▬      K, keyed
 *        └ on ┘└off┘└on┘└ off ┘└── on ──┘
 *        └──────────── span ─────────────┘
 *
 *   on      each mark held, against its length (a dit a unit, a dah
 *           three): 1 is exact, ½ held twice or half as long
 *   off     each gap inside the letter, against a unit, the same way
 *   wpm     the letter's units (marks and gaps inside) over its span
 *   delay   from the letter being asked for (shown, sounded, due on
 *           the road) to the first key down: + late; given by whoever
 *           knows when it was asked
 *
 * With two keys (practice's pads, a game's), the key says which mark,
 * not how long it's held: "on" there says how near the hand keeps to
 * the rhythm anyway, and "off" and wpm are the rhythm itself.
 *
 *   measure({ ch, right, unit, presses, delay }) → Try
 *   add(record, try, source)  → a new record ("practice", "hero", …)
 *   summary(entry)            → averages, null where nothing's counted
 */

/**
 * @typedef {"." | "-"} Lane
 * @typedef {[Lane, number, number]} Press        lane, down, up (ms)
 * @typedef {object} Try
 * @property {string} ch
 * @property {boolean} right
 * @property {number | null} wpm
 * @property {number | null} on       0 … 1
 * @property {number | null} off      0 … 1 (null: one mark, no gap)
 * @property {number | null} delay    ms
 * @typedef {[number, number]} Sum             total, how many
 * @typedef {object} Entry
 * @property {number} n
 * @property {number} right
 * @property {Sum} wpm
 * @property {Sum} on
 * @property {Sum} off
 * @property {Sum} delay
 * @property {Record<string, number>} by        tries by where they were keyed
 * @typedef {{ since: string, chars: Record<string, Entry> }} LetterRecord
 */

/* how near a to b: 1 the same, ½ twice or half, 0 nothing (or less) */
/** @param {number} a @param {number} b */
const near = (a, b) => (a <= 0 || b <= 0 ? 0 : Math.min(a, b) / Math.max(a, b));
/** @param {number[]} xs */
const mean = xs => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/**
 * @param {{ ch: string, right: boolean, unit: number, presses?: Press[], delay?: number | null }} t
 * @returns {Try}
 */
export function measure({ ch, right, unit, presses = [], delay = null }) {
  const ps = presses.filter(([, down, up]) => up >= down).sort((a, b) => a[1] - b[1]);
  const on = mean(ps.map(([lane, down, up]) => near(up - down, (lane === "-" ? 3 : 1) * unit)));
  const gaps = ps.slice(1).map((p, i) => p[1] - ps[i][2]);
  const off = mean(gaps.map(g => near(g, unit)));
  const units = ps.reduce((s, [lane]) => s + (lane === "-" ? 3 : 1), 0) + Math.max(0, ps.length - 1);
  const span = ps.length ? ps[ps.length - 1][2] - ps[0][1] : 0;
  const wpm = span > 0 ? Math.round(10 * 1200 * units / span) / 10 : null;
  return { ch, right, wpm, on, off, delay: Number.isFinite(delay) ? Math.round(/** @type {number} */ (delay)) : null };
}

/** @returns {LetterRecord} */
export const fresh = () => ({ since: new Date().toISOString(), chars: {} });

/** @returns {Entry} */
const empty = () => ({ n: 0, right: 0, wpm: [0, 0], on: [0, 0], off: [0, 0], delay: [0, 0], by: {} });
/** @param {Sum} s @param {number | null} x @returns {Sum} */
const plus = (s, x) => (x === null ? s : [s[0] + x, s[1] + 1]);

/** @param {LetterRecord} record @param {Try} t @param {string} source @returns {LetterRecord} */
export function add(record, t, source) {
  const was = record.chars[t.ch] ?? empty();
  const entry = {
    n: was.n + 1,
    right: was.right + (t.right ? 1 : 0),
    wpm: plus(was.wpm, t.wpm),
    on: plus(was.on, t.on),
    off: plus(was.off, t.off),
    delay: plus(was.delay, t.delay),
    by: { ...was.by, [source]: (was.by[source] ?? 0) + 1 },
  };
  return { ...record, chars: { ...record.chars, [t.ch]: entry } };
}

/** @param {Sum} s */
const avg = s => (s?.[1] ? s[0] / s[1] : null);

/**
 * @param {Entry} e
 * @returns {{ tries: number, right: number, wrong: number, rate: number, wpm: number | null, on: number | null, off: number | null, delay: number | null, by: Record<string, number> }}
 */
export function summary(e) {
  return {
    tries: e.n, right: e.right, wrong: e.n - e.right, rate: e.n ? e.right / e.n : 0,
    wpm: avg(e.wpm), on: avg(e.on), off: avg(e.off), delay: avg(e.delay), by: e.by,
  };
}
