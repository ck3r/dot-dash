/*
 * The site's pages, as the bar's menu lists them: one list, two ways
 * out.
 *
 *   SITE (here) ──▶ npm run nav (tools/site-menu.cjs) ──▶ every page's HTML,
 *                   as plain links in its bar (#site-pages, hidden):
 *                   what a search engine, a link preview or a reader
 *                   with no script finds
 *               └─▶ js/shared/nav.js opens the page's own list as the
 *                   menu (and this one, on a page that hasn't got it)
 *
 * So the order is kept here, and a check (tests/site-menu.cjs) says
 * when a page's list has fallen behind it: run npm run nav.
 *
 * In the owner's order: the station, its manual, print, the lamp
 * (a screen that listens) and the reference; the games (not a folder: they sit beside the station,
 * /dash/, /hero/ and the rest, by name); the other ways in
 * (the app, the extension, the bookmarklet: not shown in the app,
 * which is already one); and last
 * the notes and privacy. null is a rule between groups.
 *
 * Not every page is listed: Key cross, monKey and Nibble are kept as
 * pages (a link to them still opens them) but put aside, out of the
 * menu, the footer, the sitemap and the manual, till they're more
 * refined. Listing one again is a row here, then npm run nav.
 *
 * Pure data, no page (so core/: Node reads it too, the tool).
 */

/* a row: [href, label, flags]; flags "aside" (a part of another
   page: that page, but not where you are on it), "web" (not in the
   app) */
/** @typedef {[string | null, string | null, string?]} Row [href, label, flags] */
/** @type {(Row | null)[]} */
export const SITE = [
  ["/", "STATION"], ["/manual/", "MANUAL"], ["/practice/", "PRACTICE"], ["/print/", "PRINT"], ["/lamp/", "LAMP"], ["/ref/", "REF"], null,
  ["/dash/", "KEY DASH"], ["/hero/", "KEY HERO"], ["/stack/", "KEY STACK"], null,
  ["/app/", "APP", "web"], ["/extension/", "EXTENSION", "web"], ["/bookmarklet/", "BOOKMARKLET", "web"], [null, null, "web"],
  ["/design/", "DESIGN NOTES"], ["/privacy/", "PRIVACY"],
];

/* the rows for here: in the app, without the other ways in */
/** @param {boolean} app @returns {(Row | null)[]} */
export function siteRows(app) {
  return SITE.filter(r => !(app && r?.[2]?.split(" ").includes("web"))).map(r => (!r || r[0] === null) ? null : r);
}

/*
 * The footer (npm run nav writes it into every page to read: the
 * manual, the reference, the notes; not the station, print, the lamp
 * or a game, which fill the screen). SITE's groups as columns, each
 * under its heading here, and REF a column of its own:
 *
 *   dot-da.sh       station   reference   games      ways in       about
 *   A Morse code    station   all of it   key dash   app           design notes
 *   station: …      manual    alphabet    …          extension     privacy
 *                   print     …                      bookmarklet   write to us
 *                   lamp
 *   ─────────────────────────────────────────────────────────────────────────
 *   © 2026 ck3r · free, no account, nothing sent
 */
export const FOOT = ["station", "games", "ways in", "about"];

/* the reference: its six tables in its own order, a rule, then the pages that gather */
export const REF = /** @type {([string, string] | null)[]} */ ([["alphabet", "ALPHABET"], ["numbers", "NUMBERS"], ["symbols", "SYMBOLS"], ["prosigns", "PROSIGNS"],
  ["q-codes", "Q CODES"], ["abbreviations", "ABBREVIATIONS"], null,
  ["chart", "CHART"], ["tree", "TREE"], ["phrases", "PHRASES"], ["how-it-works", "HOW IT WORKS"]].map(r => r && [`/ref/${r[0]}/`, r[1]]));
