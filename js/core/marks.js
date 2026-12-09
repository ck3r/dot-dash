/*
 * How a dit and a dah are drawn: the "marks" look, chosen in the
 * profile (js/shared/profile.js) and shared with the Garmin watch
 * app's own marks setting (js/design/watch-app.js on branch garmin,
 * where these began: its shapes are the print page's marks and the
 * watch faces' dots). Copied here, not imported, while that branch
 * is apart; once it's merged the watch app takes them from here.
 *
 *   dits   ▪ square    ▢ squircle    ● circle    ▫ bottom (sat low,
 *                                                  as a full stop)
 *   dahs   ▬ wedge    ▢ squircle    ⊂⊃ rounded    █ chunky
 *          ━━ long     ▆ squat      ─ skinny
 *   draw   ·– typed (the characters, as the site always drew them)
 *          · solid · outline
 *
 * and three of the pairs by name, as the print page has them:
 * blocks (square, wedge), round (circle, rounded), squircle (both);
 * any other pair is custom.
 *
 * The names are all the page needs: its marks are characters in
 * cells, drawn over by CSS (base.css, "the marks look"). The outlines
 * below are for what's drawn in SVG (a watch ring, later the site's
 * own SVG marks: docs/backlog.md), each in its own frame so the same
 * outline lies flat or bends round a ring.
 */

export const DITS = ["square", "squircle", "circle", "bottom"];
export const DAHS = ["wedge", "squircle", "rounded", "chunky", "long", "squat", "skinny"];
export const DRAWS = ["typed", "solid", "outline"];
/** @type {Record<string, [string, string]>} */
export const STYLES = { blocks: ["square", "wedge"], round: ["circle", "rounded"], squircle: ["squircle", "squircle"] };

/* the site as it always was: the characters themselves; the shapes
   wait behind them, blocks, for the day draw is set */
/**
 * @typedef {{ dits: string, dahs: string, draw: string }} Look
 * @typedef {[number, number]} Point
 */
/** @type {Look} */
export const PLAIN = { dits: "square", dahs: "wedge", draw: "typed" };

/* whatever was kept, made a look (an unknown name falls back) */
/** @param {Record<string, any>} [o] as kept: anything @returns {Look} */
export const lookOf = (o = {}) => ({
  dits: DITS.includes(o.dits) ? o.dits : PLAIN.dits,
  dahs: DAHS.includes(o.dahs) ? o.dahs : PLAIN.dahs,
  draw: DRAWS.includes(o.draw) ? o.draw : PLAIN.draw,
});

/** @param {{ dits: string, dahs: string }} look @returns {string} */
export const styleOf = ({ dits, dahs }) =>
  Object.entries(STYLES).find(([, [a, b]]) => a === dits && b === dahs)?.[0] ?? "custom";

/* outlines: a box (its long edges in steps, so they bend on a ring),
   a superellipse (p 2 a circle or ellipse, 4 a squircle), a pill */
const N = 12;
/** @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1 @returns {Point[]} */
function box(x0, x1, y0, y1) {
  /** @type {Point[]} */
  const pts = [];
  for (let i = 0; i <= N; i++) pts.push([x0 + (x1 - x0) * i / N, y1]);
  for (let i = N; i >= 0; i--) pts.push([x0 + (x1 - x0) * i / N, y0]);
  return pts;
}
/** @param {number} cx @param {number} cy @param {number} rx @param {number} ry @param {number} p @returns {Point[]} */
function superellipse(cx, cy, rx, ry, p) {
  /** @type {Point[]} */
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const t = i / 48 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t);
    pts.push([cx + rx * Math.sign(c) * Math.abs(c) ** (2 / p), cy + ry * Math.sign(s) * Math.abs(s) ** (2 / p)]);
  }
  return pts;
}
/** @param {number} x0 @param {number} x1 @param {number} r @returns {Point[]} */
function pill(x0, x1, r) {
  r = Math.min(r, (x1 - x0) / 2);
  /** @type {Point[]} */
  const pts = [];
  for (let i = 0; i <= N; i++) { const a = Math.PI / 2 - Math.PI * i / N; pts.push([x1 - r + r * Math.cos(a), r * Math.sin(a)]); }
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 - Math.PI * i / N; pts.push([x0 + r + r * Math.cos(a), r * Math.sin(a)]); }
  return pts;
}

/* one mark ("." or "-") as points [x, y]: x along its time from 0, y
   across it (up), u a unit along, T across. A dit's time is u, a
   dah's 3u. A round dit is T across, centred on its time (it reaches
   a little into the gaps either side where T is more than u) */
/** @param {"." | "-"} mk @param {number} u @param {number} T @param {{ dits: string, dahs: string }} [look] @returns {Point[]} */
export function outlineOf(mk, u, T, { dits, dahs } = PLAIN) {
  if (mk === ".") {
    if (dits === "squircle") return superellipse(u / 2, 0, T / 2, T / 2, 4);
    if (dits === "circle") return superellipse(u / 2, 0, T / 2, T / 2, 2);
    if (dits === "bottom") { const s = Math.min(u, T) * 0.6; return box(u / 2 - s / 2, u / 2 + s / 2, -T / 2, -T / 2 + s); }
    return box(0, u, -T / 2, T / 2);
  }
  const L = 3 * u;
  if (dahs === "squircle") return superellipse(L / 2, 0, L / 2, T / 2, 4);
  if (dahs === "rounded") return pill(0, L, T / 2);
  if (dahs === "chunky") return box(0, L, -T * 0.75, T * 0.75);
  if (dahs === "long") return box(-0.4 * u, L + 0.4 * u, -T / 2, T / 2);
  if (dahs === "squat") return box(0.5 * u, L - 0.5 * u, -T * 0.65, T * 0.65);
  if (dahs === "skinny") return box(0, L, -T * 0.2, T * 0.2);
  return box(0, L, -T / 2, T / 2);
}
