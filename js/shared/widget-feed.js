/*
 * The home screen widgets' copy of what's kept (the app only; the
 * widgets are apps/mobile's, WidgetsPlugin.java and the *Widget.java
 * beside it).
 *
 * A widget is drawn by Android, not by a page: it can't read the
 * page's storage. So the page hands Android a copy of the little the
 * widgets show, as it loads and each time it's left (the moment
 * someone goes to the home screen to look):
 *
 *   tape       the tape's messages (as many as it keeps, 25), newest
 *              first, each { m, text }: the link's Morse (format(),
 *              ?/…) and what it reads
 *   practice   { order, letters, counts, daily }: the order practised
 *              in, its letters, each one's count (core/practice.js);
 *              daily, the day's review: { day, set, done, streak, next }
 *              (next: tomorrow's set as it stands, so the widget has
 *              one to show at midnight before the page is opened)
 *   sound      { wpm, hz }: the station's, so a widget's play sounds
 *              as the station's does
 *
 *   page ──feed()──► Widgets.feed(…) ──► SharedPreferences ──► widgets redrawn
 *
 * And one way back: the tape widget can take a message off (its ×) or
 * clear them all. The tape is the station's, so the widget only notes
 * what went (and shows it gone at once); the station takes the notes
 * as it opens, or comes back into view, and does it to its own tape
 * (takeWidgetEdits, station/main.js). Till then a feed from any page
 * has the notes laid over it by Android, so nothing comes back.
 *
 *   widget × ──► "gone" noted ──► station opens ──► taken(): off its tape
 *
 * Nothing goes anywhere else; outside the app this does nothing.
 */
import { inApp } from "../core/where.js";
import { decode, parse } from "../core/morse.js";
import { ORDERS, learned, dayOf, addDays, dailyFor, running } from "../core/practice.js";

const TAPE_MAX = 25;          // all the station keeps (station/state.js HISTORY_MAX)

/** @type {(key: string, fallback: any) => any} */
const read = (key, fallback) => {
  try { return JSON.parse(/** @type {string} */ (localStorage.getItem(key))) ?? fallback; } catch { return fallback; }
};

export function snapshot() {
  const tape = read("dot-dash:tx-history", []).slice(-TAPE_MAX).reverse()
    .map((/** @type {string | { m?: string }} */ e) => (typeof e === "string" ? e : e?.m))
    .filter((/** @type {unknown} */ m) => typeof m === "string" && m)
    .map((/** @type {string} */ m) => ({ m, text: decode(parse(m)) }));
  const order = read("dot-dash:practice", {}).order;
  const key = /** @type {keyof typeof ORDERS} */ (order in ORDERS ? order : "koch");
  const counts = read("dot-dash:mastery", {}), review = read("dot-dash:review", {});
  const got = [...ORDERS[key]].filter(c => learned(counts, c));
  const day = dayOf(), today = dailyFor(read("dot-dash:daily", null), review, got, day);
  const daily = { day, set: today.set, done: today.done, streak: running(today, day),
    next: { day: addDays(day, 1), set: dailyFor(null, review, got, addDays(day, 1)).set } };
  const settings = read("dot-dash:tx-settings", {});
  const number = (/** @type {unknown} */ v, /** @type {number} */ d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    tape,
    practice: { order: key, letters: ORDERS[key], counts, daily },
    sound: { wpm: number(settings["opt-wpm"], 18), hz: number(settings["opt-hz"], 600) },
  };
}

const plugin = () => (inApp() ? globalThis.Capacitor?.Plugins?.Widgets : null);

/* what's kept, handed over now */
export function refreshWidgets() {
  const widgets = plugin();
  if (!widgets) return;
  try { widgets.feed(snapshot())?.catch?.(() => { }); } catch { /* an older app */ }
}

export function feedWidgets() {
  if (!plugin()) return;
  refreshWidgets();
  document.addEventListener("visibilitychange", () => { if (document.hidden) refreshWidgets(); });
}

/**
 * What the tape widget took off since last asked, and forgotten there
 * once given: `gone`, each message's Morse (one entry each, the
 * newest that matches); `cleared`, the lot. Null outside the app.
 * @returns {Promise<{ gone: string[], cleared: boolean } | null>}
 */
export async function takeWidgetEdits() {
  const widgets = plugin();
  if (!widgets?.taken) return null;
  try {
    const { gone = [], cleared = false } = (await widgets.taken()) ?? {};
    return { gone: gone.filter((/** @type {unknown} */ m) => typeof m === "string"), cleared: !!cleared };
  } catch { return null; }
}
