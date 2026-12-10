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
 *   tape       the last six messages, newest first, each { m, text }:
 *              the link's Morse (format(), ?/…) and what it reads
 *   practice   { order, letters, counts }: the order practised in,
 *              its letters, each one's count (core/practice.js)
 *   sound      { wpm, hz }: the station's, so a widget's play sounds
 *              as the station's does
 *
 *   page ──feed()──► Widgets.feed(…) ──► SharedPreferences ──► widgets redrawn
 *
 * Nothing goes anywhere else; outside the app this does nothing.
 */
import { inApp } from "../core/where.js";
import { decode, parse } from "../core/morse.js";
import { ORDERS } from "../core/practice.js";

/** @type {(key: string, fallback: any) => any} */
const read = (key, fallback) => {
  try { return JSON.parse(/** @type {string} */ (localStorage.getItem(key))) ?? fallback; } catch { return fallback; }
};

export function snapshot() {
  const tape = read("dot-dash:tx-history", []).slice(-6).reverse()
    .map((/** @type {string | { m?: string }} */ e) => (typeof e === "string" ? e : e?.m))
    .filter((/** @type {unknown} */ m) => typeof m === "string" && m)
    .map((/** @type {string} */ m) => ({ m, text: decode(parse(m)) }));
  const order = read("dot-dash:practice", {}).order;
  const key = /** @type {keyof typeof ORDERS} */ (order in ORDERS ? order : "koch");
  const settings = read("dot-dash:tx-settings", {});
  const number = (/** @type {unknown} */ v, /** @type {number} */ d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    tape,
    practice: { order: key, letters: ORDERS[key], counts: read("dot-dash:mastery", {}) },
    sound: { wpm: number(settings["opt-wpm"], 18), hz: number(settings["opt-hz"], 600) },
  };
}

export function feedWidgets() {
  const widgets = inApp() ? globalThis.Capacitor?.Plugins?.Widgets : null;
  if (!widgets) return;
  const send = () => { try { widgets.feed(snapshot())?.catch?.(() => { }); } catch { /* an older app */ } };
  send();
  document.addEventListener("visibilitychange", () => { if (document.hidden) send(); });
}
