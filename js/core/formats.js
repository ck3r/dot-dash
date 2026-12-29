/*
 * ============================================================
 * TX SHARE — paste in, copy / save / share out
 * ============================================================
 *
 * Paste: if it starts with . or - it's Morse, in any common
 * spelling; otherwise it's text to encode.
 *
 *   ".... . .-.. .-.. --- / .-- --- .-. .-.. -.."   spaces and slashes
 *   "_...._._/_.--_"                               the site's URL form
 *   "•••• • •–•• / •––"                            pretty marks
 *   "... _ _ _ ..."                                "_" typed for a dash
 *   "https://dot-da.sh/?/_..._"                    a dot-da.sh link
 *   "hello world"                                  plain text
 *
 * Out: the message as Morse text, plain text, or a link. The files
 * (.txt, .sh, .wav, the .gif) are made in shared/files.js, loaded the
 * first time one is saved.
 */

import { DECODE, encode, breaks, parse, readLink, format, pretty, namesFor, READING } from "./morse.js";
import { siteOrigin } from "./where.js";

/** @typedef {import("./morse.js").Words} Words */
/** @typedef {import("./morse.js").Reading} Reading */


/* ---------- in ---------- */

const DOTS = /[•·∙●⋅]/g;
const DASHES = /[–—−‒―]/g;

/*
 * "_" is the gap between letters in our links, but many people type
 * it for a dash. Theirs has spaces and no "-"; a link has no spaces:
 *
 *   "_.._-.-_/_._"     a link's form: "_" is the gap
 *   "_.. ._"           spaces, no "-": "_" is the dash   → DA
 *   "_._"              can't be told: the link's form, as it was
 *
 * Underscores that touch look like one line, so people space them out,
 * and sometimes every mark. What can only be one thing is put together:
 *
 *   "_ . _"            every mark spaced: a word that is one character   → K
 *   "... _ _ _ ..."    three lone dashes or more: no word has TTT        → SOS
 *   "._.. . _ _ . ._." two are left alone: LETTER has TT
 */
/** @param {string} s @returns {string} */
function underscoreDashes(s) {
  if (!/^[._\s/]+$/.test(s) || !s.includes("_") || !/\s/.test(s)) return s;
  const words = s.replace(/_/g, "-").split("/").map(w => w.trim().split(/\s+/).filter(Boolean));
  const spaced = words.every(w => w.every(c => c.length === 1));
  return words.map(w => {
    const run = w.join("");
    if (run === "...---..." && w.length > 1) return "... --- ...";      // however it's spaced
    if (spaced && DECODE[run]) return run;
    return w.join(" ").replace(/(?<!\S)-(?: -){2,}(?!\S)/g, lone => {
      const one = lone.replace(/ /g, "");
      return DECODE[one] ? one : lone;                                   // O or 0; four are no character
    });
  }).join(" / ");
}

/** @param {string} raw @returns {{ words: Words, morse: boolean }} */
export function readPaste(raw) {
  const s = raw.trim();

  /* a dot-da.sh link: the message is after "?/" (Morse or text), up
     to any settings after "#" */
  const link = s.match(/\?\/([^\s#]+)/);
  if (link) return { words: clean(readLink(link[1])), morse: true };

  const n = s.replace(DOTS, ".").replace(DASHES, "-")
    .replace(/\s*\|\s*/g, " / ")      // "|" between words
    .replace(/[ \t]{3,}/g, " / ");     // a wide gap (3+ spaces) between words
  if (!/^[._-]/.test(n)) return { words: encode(breaks(s)), morse: false };   // its paragraphs as <BT>, lines as <AA>

  /* parse() reads every spacing: "a b / c", "_a_b_/_c_", "a/b//c" */
  return { words: clean(parse(underscoreDashes(n))), morse: true };
}

/* keep only real marks; drop anything else that came along */
/** @param {Words} words @returns {Words} */
function clean(words) {
  return words
    .map(w => w.map(c => c.replace(/[^.-]/g, "")).filter(Boolean))
    .filter(w => w.length);
}


/* ---------- out ---------- */

/** @param {Words} words */
export const morseText = words => pretty(words);

/* as the reading reads it (morse.js READING: the tray's prosigns, cut) */
/** @param {Words} words @param {Reading} [reading] @returns {string} */
export function plainText(words, reading = READING) {
  return namesFor(words, reading).map(w => w.map(n => n ?? "�").join("")).join(" ");
}

/** @param {Words} words @param {string} [origin] @returns {string} */
export function linkTo(words, origin = siteOrigin()) {
  return `${origin}/?/${format(words)}`;
}
