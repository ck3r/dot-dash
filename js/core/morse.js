/*
 * ============================================================
 * MORSE — the core
 * ============================================================
 *
 * Knows Morse. Knows nothing about the page.
 *
 * The tree IS the code. Each level is a string in heap order:
 * a node's code is its path from the root (dot = left = 0,
 * dash = right = 1), so its position on the level is that
 * path read as a binary number.
 *
 *                   .E│T-
 *              ┌──────┴──────┐
 *            .I│A-         .N│M-
 *
 *   level 2, index 1 → binary 01 → .-  → A
 *
 * '*' marks an empty node.
 */

export const TREE = [
  "ET",
  "IANM",
  "SURWDKGO",
  "HVF*L*PJBXCYZQ**",
  "54*3***2&*+****16=/***(*7***8*90",
  "************?_****\"**.****@***'**-********;!*)*****,****:*******",
  "*********$" + "*".repeat(118)
];

const EMPTY = "*";


/*
 * The shapes the rest of the site passes around. JSDoc, read by
 * TypeScript (npm run types) and by nothing at run time.
 *
 *   Code     ".-"                  one character's dits and dahs
 *   Word     [".-", "-"]           AT
 *   Words    [[".-", "-"], ["."]]  AT E: a message
 */
/** @typedef {string} Code */
/** @typedef {Code[]} Word */
/** @typedef {Word[]} Words */
/**
 * A reading (READINGS, below): how shared nodes and cut digits read.
 * @typedef {object} Reading
 * @property {boolean} [pro]        <AR> rather than +
 * @property {boolean} [cut]        digits sent cut: 5NN is 599
 * @property {string[]} [typed]     the words as typed, if they hold cut digits
 */


/*
 * Prosigns whose codes aren't already a character in the tree.
 * (AR, BT, KN and AS share codes with + = ( and &.)
 */

/** @type {Record<Code, string>} */
export const PROSIGNS = {
  "...---...": "<SOS>",
  "...-.-":    "<SK>",    // end of contact
  "........":  "<HH>",    // error
  "-.-..-..":  "<CL>",    // closing
  "-...-.-":   "<BK>",    // break
  "-..---":    "<DO>",    // shift to Wabun
  "...-.":     "<SN>",    // understood
  "-.-.-":     "<KA>",    // attention
  ".-.-":      "<AA>"     // new line
};


/*
 * ============================================================
 * LOOKUP TABLES (built from the tree)
 * ============================================================
 */

/** @type {Record<Code, string>} */
export const DECODE = {};   // ".-"  → "A"
/** @type {Record<string, Code>} */
export const ENCODE = {};   // "A"   → ".-"

TREE.forEach((row, depth) => {
  [...row].forEach((char, index) => {
    if (char === EMPTY) return;

    const code = index
      .toString(2)
      .padStart(depth + 1, "0")
      .replaceAll("0", ".")
      .replaceAll("1", "-");

    DECODE[code] = char;
    ENCODE[char] = code;
  });
});

for (const [code, sign] of Object.entries(PROSIGNS)) {
  DECODE[code] = sign;
  ENCODE[sign] = code;
}

/* <AR> and the rest can be typed too, though the node reads + (SHARED, below) */
ENCODE["<AR>"] = ".-.-.";
ENCODE["<BT>"] = "-...-";
ENCODE["<KN>"] = "-.--.";
ENCODE["<AS>"] = ".-...";


/*
 * Character at a node, or null for an empty node.
 * Used to walk the tree one signal at a time.
 */

/** @param {Code} code @returns {string | null} */
export function nodeAt(code) {
  return DECODE[code] ?? null;
}


/*
 * ============================================================
 * MESSAGES
 * ============================================================
 *
 * A message is an array of words; a word is an array of codes.
 *
 *   [[".-", "-"], ["."]]   →   AT E
 */

/** @param {Words} words @returns {string} */
export function decode(words) {
  return words
    .map(word => word.map(code => DECODE[code] ?? "�").join(""))
    .join(" ");
}

/*
 * ============================================================
 * READINGS: one code, more than one character
 * ============================================================
 *
 * A few nodes read two ways, and the reader picks (the tray's
 * "prosigns" and "cut", station/settings.js):
 *
 *   prosigns   .-.-.  +  or <AR>     -...-  =  or <BT>
 *              -.--.  (  or <KN>     .-...  &  or <AS>
 *
 *   cut        T 0  A 1  U 2  V 3  E 5  B 7  D 8  N 9 (CUT, below),
 *              but only in a word that already has a digit in it,
 *              as a contest exchange: 5NN is 599, 1TT is 100, and
 *              TEN stays TEN
 *
 * That guess is for what's keyed. What's typed needs none, we know
 * which key it was: with cut on, a digit goes out cut and a letter
 * stays a letter, in any word. The marks can't tell 9 from N, so the
 * text comes along (typed, below):
 *
 *   typed  A 9        sent  .- -.        read  A 9
 *
 * A reading is { pro, cut, typed } (off: the tree's own characters;
 * typed: the words as typed, if they hold cut digits). READING is the
 * one being written now (the tray keeps it); a sent message keeps the
 * one it went with (station/state.js readingOf).
 */

/** @type {Record<Code, string>} */
export const SHARED = {
  ".-.-.": "<AR>",
  "-...-": "<BT>",
  "-.--.": "<KN>",
  ".-...": "<AS>"
};

/** @type {Reading} */
export const PLAIN = { pro: false, cut: false };
/** @type {Reading} */
export const READING = { ...PLAIN };

/* a word's characters, as the reading reads them (null: no character) */
/** @param {Word} word @param {Reading} [reading] @returns {(string | null)[]} */
export function namesOf(word, { pro = false, cut = false } = READING) {
  const numbers = cut && word.some(code => /^\d$/.test(DECODE[code] ?? ""));
  return word.map(code =>
    (pro && SHARED[code]) || (numbers && CUT[code]) || (DECODE[code] ?? null));
}

/* a whole message's characters, word by word: as typed, where that's
   what these marks came from, and otherwise as namesOf reads them */
/** @param {Words} words @param {Reading} [reading] @returns {(string | null)[][]} */
export function namesFor(words, reading = READING) {
  return words.map((word, w) => {
    const typed = reading.typed?.[w]?.match(LETTERS) ?? [];
    if (typed.length !== word.length || typed.some((ch, i) => codeOf(ch, { cut: true }) !== word[i])) return namesOf(word, reading);
    return namesOf(word, { ...reading, cut: false }).map((name, i) => (/\d/.test(typed[i]) ? typed[i] : name));
  });
}

/* a character's code, as the reading sends it (a digit may go cut) */
/** @type {(ch: string, reading?: Reading) => Code | undefined} */
export const codeOf = (ch, { cut = false } = READING) => (cut && CUT_OF[ch]) || ENCODE[ch];

/* a prosign is written in its brackets, <SK>, one letter */
const LETTERS = /<[A-Z]+>|./g;

/** @param {string} text @param {Reading} [reading] @returns {Words} */
export function encode(text, reading = PLAIN) {
  return text
    .toUpperCase()
    .trim()
    .split(/\s+/)
    .map(word => /** @type {Word} */ ((word.match(LETTERS) ?? []).map(char => codeOf(char, reading)).filter(Boolean)))
    .filter(word => word.length);
}


/*
 * ============================================================
 * URL FORMATS
 * ============================================================
 *
 *                 letter   word
 *   slash          /        //      ?/../-.-//.        (legacy)
 *   underscore     _        _/_     ?/_.._-.-_/_._     (canonical)
 *
 * Slash format never contains "_", so any "_" (or space)
 * means underscore format. A single letter reads the same
 * in both.
 */

/** @param {string} raw @returns {Words} */
export function parse(raw) {
  let s = raw;

  try {
    s = decodeURIComponent(raw);
  } catch {
    /* malformed %-escape: use as-is */
  }

  s = s.replace(/\s+/g, "_");

  const underscore = s.includes("_");

  const words = underscore
    ? s.split("/").map(w => w.split("_"))
    : s.split("//").map(w => w.split("/"));

  return words
    .map(word => word.filter(Boolean))
    .filter(word => word.length);
}


/*
 * What a link says, after "?/": Morse in either format, or, with
 * anything in it that isn't Morse, plain text to encode. A "+" is
 * a space, as in a form (a real + is %2B).
 *
 *   ?/_...._._/_.--_        Morse
 *   ?/hello+world           HELLO WORLD
 *   ?/hello%20world         HELLO WORLD
 *   ?/hello_world           HELLO WORLD
 *
 * The "_" too, in text only: the Morse form wraps its letters in
 * "_", so someone writing text by hand may reach for it. "+" stays
 * the one we write and tell (it's what forms and programs make); a
 * real "_" in text is %5F. In Morse "_" is still the gap between
 * letters, so the Morse is read before it's touched.
 */

/** @param {string} raw @returns {Words} */
export function readLink(raw) {
  /** @param {string} s */
  const unescape = s => {
    try { return decodeURIComponent(s); }
    catch { return s; }              // malformed %-escape: use as-is
  };
  const s = unescape(raw.replace(/\+/g, " "));
  if (/^[.\-_/\s]*$/.test(s)) return parse(s);
  return encode(unescape(raw.replace(/[+_]/g, " ")));
}


/*
 * Canonical form, wrapped in "_" so a trailing . or - isn't
 * dropped by chat apps that trim punctuation from links.
 */

/** @param {Words} words @returns {string} */
export function format(words) {
  if (!words.length) return "";
  return "_" + words.map(w => w.join("_")).join("_/_") + "_";
}


/*
 * Human-readable: ".. -.- / ."
 */

/** @param {Words} words @returns {string} */
export function pretty(words) {
  return words.map(w => w.join(" ")).join(" / ");
}


/** @param {string} str @returns {boolean} */
export function looksLikeMorse(str) {
  return /^[.\-_/\s]+$/.test(str.trim());
}


/*
 * Morse as people write it on a page (a puzzle, a post, a tattoo),
 * read as words; null if it's anything else (then it's text to
 * encode). Dits and dahs come in many shapes; words are kept apart
 * by a slash, a bar, or a wider space.
 *
 *   ·  •  ∙  ⋅        a dit           ...  .-.
 *   −  –  —  ‒  _     a dah           −·−  →  -.-
 *   /  |  2+ spaces   between words   ".... ..  -.-"  →  HI K
 */

/** @param {string} text @returns {Words | null} */
export function morseFrom(text) {
  let s = text.trim()
    .replace(/[·•∙⋅]/g, ".")
    .replace(/[−–—‒_]/g, "-");
  if (!/^[.\-/|\s]+$/.test(s) || !/[.\-]/.test(s)) return null;
  if (!/[/|]/.test(s)) s = s.replace(/[ \t]{2,}|\n+/g, "/");
  return s.split(/\s*[/|]+\s*/).map(w => w.split(/\s+/).filter(Boolean)).filter(w => w.length);
}


/*
 * Text from elsewhere (a page, the share sheet) as words to send:
 * Morse already reads as Morse (above), not its dots as full stops.
 * Otherwise a link's address is dropped (noise, letter by letter),
 * curly quotes and long dashes go straight, accents come off
 * (é → E); anything else Morse doesn't have is dropped quietly by
 * encode, never sent as a stray "?". Its layout goes as the air
 * sends it (breaks, below). The station's arrival door and the
 * browser extension both read text this way.
 */

/** @param {string} text @returns {Words} */
export function wordsFrom(text) {
  return morseFrom(text) ?? encode(breaks(text
    .replace(/\bhttps?:\/\/\S+/gi, " ")
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
    .normalize("NFD").replace(/\p{Mn}/gu, "")));        // the accents NFD split off
}

/*
 * A page's layout, as prosigns: a blank line between paragraphs is
 * <BT>, a line break within one <AA>. None at the very start or end.
 *
 *   The polls say⏎⏎Democrats win⏎big   →   The polls say <BT> Democrats win <AA> big
 */
/** @param {string} text @returns {string} */
export function breaks(text) {
  return text.replace(/\r\n?/g, "\n").trim()
    .replace(/\s*\n\s*\n\s*/g, " <BT> ")
    .replace(/\s*\n\s*/g, " <AA> ");
}


/*
 * ============================================================
 * COST
 * ============================================================
 *
 * Time units to send one character inside a message:
 * marks + gaps within the letter + the trailing letter gap.
 *
 *   dit 1 · dah 3 · gap 1 · letter gap 3
 *
 *   cost = 2·dits + 4·dahs + 2
 *
 *   PARIS = 14 + 8 + 10 + 6 + 8 = 46, + 4 (word gap) = 50 ✓
 */

/** @param {Code} code @returns {number} */
export function cost(code) {
  let units = 2;
  for (const s of code) units += s === "." ? 2 : 4;
  return units;
}


/*
 * Cut numbers: digits sent as shorter letters (contest style).
 * Same nodes, different reading. 4 and 6 keep their codes.
 */

/** @type {Record<Code, string>} */
export const CUT = {
  ".": "5", "-": "0",
  ".-": "1", "-.": "9",
  "..-": "2", "-..": "8",
  "...-": "3", "-...": "7",
  "....-": "4", "-....": "6"
};
/** @type {Record<string, Code>} */
const CUT_OF = Object.fromEntries(Object.entries(CUT).map(([code, digit]) => [digit, code]));


/*
 * The site's own: · − − · −, a dot and a dash and so on, is dot-da.sh
 * keying its name (the tab does it on a visit with no message). The
 * node is empty here; in some alphabets it's À / Å, which can still
 * have it later. Keyed, it greets; its about names it.
 */
export const NAME_CODE = ".--.-";
