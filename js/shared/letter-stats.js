/*
 * Each character's tries, kept on this device (core/letter-stats.js
 * measures and adds; this keeps). Practice and the games write here
 * as each letter closes; the profile reads it, on any page.
 *
 *   noteLetter(source, try)   add one ("practice", "hero", "dash", "stack")
 *   readLetters()             the record ({ since, chars })
 *   clearLetters()            start again
 *
 * One small record in localStorage ("dot-dash:letters"): sums, not
 * every try, so it stays the same size. Never sent anywhere.
 */
import { add, fresh } from "../core/letter-stats.js";

const KEY = "dot-dash:letters";

/** @returns {import("../core/letter-stats.js").LetterRecord} */
export function readLetters() {
  try {
    const saved = JSON.parse(/** @type {string} */ (localStorage.getItem(KEY)));   // (none: null)
    if (saved && typeof saved.since === "string" && saved.chars && typeof saved.chars === "object") return saved;
  } catch { /* storage blocked, or not ours */ }
  return fresh();
}

/** @param {string} source @param {import("../core/letter-stats.js").Try} t */
export function noteLetter(source, t) {
  try { localStorage.setItem(KEY, JSON.stringify(add(readLetters(), t, source))); } catch { /* storage blocked: not counted */ }
  document.dispatchEvent(new CustomEvent("dot-dash:letters"));
}

export function clearLetters() {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  document.dispatchEvent(new CustomEvent("dot-dash:letters"));
}
