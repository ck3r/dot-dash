/*
 * ============================================================
 * PRINT ART — a print's choices into shapes (docs/print.md)
 * ============================================================
 *
 * What /print/ draws, as plain shapes in units (a dot's length is
 * one), so the page and the worker draw the same picture:
 *
 *   choices ─▶ lettersOf ─▶ layout ─▶ artOf ─▶ shapes
 *                                               ├─▶ svg   (the page: preview, .svg, .png)
 *                                               └─▶ pixels (the worker: the link's preview .png)
 *
 *   poly    a filled outline        { pts, fill }
 *   ring    an outline, stroked     { pts, stroke, width }
 *   circle  a filled circle         { c, r, fill }
 *   line    an open line, stroked   { pts, stroke, width, cap, dash }
 *   text    a glyph or a name       { at, angle, text, fill, size, anchor }
 *
 * And the choices themselves: what they are to start, read from an
 * address (?t=…&kind=… or the old #…), and written back to one, only
 * what differs, so a plain link stays short. No page here.
 */
import { lettersOf, layout, TRUE_TIMING } from "./layout.js";

/**
 * @typedef {import("./layout.js").Pt} Pt
 * @typedef {import("./layout.js").Spacing} Spacing
 *
 * A print's choices (PRINT_DEFAULTS, below, has them all).
 * @typedef {object} Style
 * @property {string} text
 * @property {string} kind
 * @property {string} align
 * @property {string} per
 * @property {number} width
 * @property {number} pitch
 * @property {number} radius
 * @property {boolean} inward
 * @property {boolean} labels
 * @property {number} from
 * @property {number} arc
 * @property {boolean} delims
 * @property {string} delimInk
 * @property {number} textSize
 * @property {string} textInk
 * @property {string} marks
 * @property {number} weight
 * @property {string} line
 * @property {string} lineStyle
 * @property {number} lineW
 * @property {string} lineInk
 * @property {boolean} true        the code's own spacing, or the four below
 * @property {number} dash
 * @property {number} mark
 * @property {number} letter
 * @property {number} word
 * @property {string} by
 * @property {string} ink
 * @property {string} ink2
 * @property {string} bg
 * @property {boolean} clear
 * @property {string} g_dot
 * @property {string} g_dash
 * @property {string} g_letter
 * @property {string} g_word
 *
 * The shapes (the list at the top), and k says which.
 * @typedef {{ cls?: string }} Classed
 * @typedef {Classed & { k: "poly", pts: Pt[], fill: string }} Poly
 * @typedef {Classed & { k: "ring", pts: Pt[], stroke: string, width: number }} Ring
 * @typedef {Classed & { k: "circle", c: Pt, r: number, fill: string }} Circle
 * @typedef {Classed & { k: "line", pts: Pt[], stroke: string, width: number, cap: string, dash: number[] | null }} Line
 * @typedef {Classed & { k: "text", at: Pt, angle: number, text: string, fill: string, size: number, anchor?: string }} Text
 * @typedef {Poly | Ring | Circle | Line | Text} Shape
 *
 * @typedef {object} Art
 * @property {Shape[]} shapes
 * @property {[number, number, number, number]} box    x, y, w, h
 * @property {string | null} bg
 * @property {import("./layout.js").Laid} res
 * @property {import("./layout.js").LetterWord[]} words
 * @property {Spacing} spacing
 */

/* as it is to start: the site's own colours */
/** @type {Readonly<Style>} */
export const PRINT_DEFAULTS = Object.freeze({
  text: "HELLO WORLD",
  kind: "rings", align: "left", per: "letter", width: 80, pitch: 4, radius: 12, inward: false, labels: false,
  from: 0, arc: 360, delims: false, delimInk: "",   // the /: "" is the ink's colour
  textSize: 1.8, textInk: "",   // the letters' names: "" is the ink's colour
  marks: "blocks", weight: 0.8,
  line: "off", lineStyle: "solid", lineW: 0.15, lineInk: "#8c857a",
  true: true, ...TRUE_TIMING,
  by: "one", ink: "#e9e3d5", ink2: "#d6a650", bg: "#1c1916", clear: false,
  g_dot: "•", g_dash: "—", g_letter: "", g_word: "/",
});
const NUMBERS = ["width", "pitch", "radius", "from", "arc", "textSize", "weight", "lineW", "dash", "mark", "letter", "word"];
const INKS = ["ink", "ink2", "bg", "lineInk", "textInk", "delimInk"];
const FLAGS = ["inward", "labels", "true", "clear", "delims"];

/* the choices an address holds, over base: t is the text, an ink is
   its hex without the #, a switch 1 or 0; anything else is let be */
/** @param {Iterable<[string, string]>} params @param {Style} [base] @returns {Style} */
export function readStyle(params, base = PRINT_DEFAULTS) {
  /* (written by name from the address: any of its keys) */
  const s = /** @type {Style & Record<string, any>} */ ({ ...base });
  for (const [k, v] of params) {
    const key = k === "t" ? "text" : k;
    if (!(key in PRINT_DEFAULTS)) continue;
    if (NUMBERS.includes(key)) { const n = parseFloat(v); if (Number.isFinite(n)) s[key] = n; }
    else if (FLAGS.includes(key)) s[key] = v === "1";
    else if (INKS.includes(key)) { if (/^[0-9a-f]{6}$/i.test(v)) s[key] = "#" + v; }
    else s[key] = String(v).slice(0, key === "text" ? 400 : 24);
  }
  /* tape was a set of marks once; now it's blocks on a midline */
  if (s.marks === "tape") { s.marks = "blocks"; if (s.line === "off") s.line = "mid"; }
  return s;
}

/* only what differs from the start, the text first */
/** @param {Partial<Style>} state @returns {string} */
export function styleQuery(state) {
  const q = new URLSearchParams();
  for (const [key, v] of Object.entries(state)) {
    if (!(key in PRINT_DEFAULTS) || v === PRINT_DEFAULTS[/** @type {keyof Style} */ (key)]) continue;
    const k = key === "text" ? "t" : key;
    q.set(k, FLAGS.includes(key) ? (v ? "1" : "0") : typeof v === "string" && INKS.includes(key) ? v.slice(1) : String(v));
  }
  return q.toString();
}

/** @type {(s: Style) => Spacing} */
export const spacingOf = s => s.true ? TRUE_TIMING : { dash: s.dash, mark: s.mark, letter: s.letter, word: s.word };


/* ---------- geometry ---------- */

/* a line's points less a stretch at each end (a round-ended dash: its
   caps then reach just as far as its time) */
/** @param {Pt[]} pts @param {number} a @param {number} b @returns {Pt[] | null} */
function trim(pts, a, b) {
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1], from = a, to = total - b;
  if (to <= from) return null;
  /** @type {(d: number) => Pt} */
  const at = d => {
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const t = (d - len[i - 1]) / ((len[i] - len[i - 1]) || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  };
  return [at(from), ...pts.filter((_, i) => len[i] > from && len[i] < to), at(to)];
}

/* a line's normal at each point, the average of the segments either
   side: (−dy, dx), so to the right of the way it runs on screen, which
   is under it for a line read left to right, and inward for a ring
   read clockwise */
/** @param {Pt[]} pts @returns {Pt[]} */
export function normals(pts) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
}

/* a line moved d to its right (the baseline: under the marks) */
/** @type {(pts: Pt[], d: number) => Pt[]} */
const offset = (pts, d) => { const ns = normals(pts); return pts.map((p, i) => [p[0] + ns[i][0] * d, p[1] + ns[i][1] * d]); };

/* a line thickened to a band, w wide: each side's points

     ┌───────────────┐      ← the left side, forward
     •───•───•───•───•      ← the line
     └───────────────┘      ← the right side, back                */
/** @param {Pt[]} pts @param {number} w @returns {Pt[]} */
export function band(pts, w) {
  const h = w / 2, ns = normals(pts);
  /** @type {Pt[]} */
  const left = [];
  /** @type {Pt[]} */
  const right = [];
  pts.forEach((p, i) => {
    const [nx, ny] = ns[i];
    left.push([p[0] + nx * h, p[1] + ny * h]);
    right.push([p[0] - nx * h, p[1] - ny * h]);
  });
  return [...left, ...right.reverse()];
}

/* a square, w on a side, turned to run with the line */
/** @param {Pt} mid @param {number} deg @param {number} w @returns {Pt[]} */
function square([x, y], deg, w) {
  const r = deg * Math.PI / 180, c = Math.cos(r) * w / 2, s = Math.sin(r) * w / 2;
  return [[-c + s, -s - c], [c + s, s - c], [c - s, s + c], [-c - s, -s + c]].map(([dx, dy]) => /** @type {Pt} */ ([x + dx, y + dy]));
}

/* text upright along its line: turned with it, but never upside down */
/** @param {number} deg */
const upright = deg => { const d = ((deg % 360) + 360) % 360; return d > 90 && d < 270 ? deg + 180 : deg; };


/* ---------- the art ---------- */

/*
 * → { shapes, box: [x, y, w, h], bg (null when clear), res, words, spacing }
 */
/** @param {Style} s @returns {Art} */
export function artOf(s) {
  const words = lettersOf(s.text);
  const spacing = spacingOf(s);
  const res = layout(words, {
    kind: s.kind, spacing, align: s.align, width: s.width, per: s.per,
    pitch: s.pitch, radius: s.radius, inward: s.inward, labels: s.labels, from: s.from, arc: s.arc, labelSize: s.textSize,
  });
  const { marks, weight: w, by, ink, ink2 } = s;
  /** @param {import("./layout.js").Cell} c */
  const colour = c => by === "mark" ? (c.type === "dash" ? ink2 : ink)
    : by === "letter" ? (c.letter % 2 ? ink2 : ink)
    : by === "word" ? (c.word % 2 ? ink2 : ink) : ink;
  /** @type {Shape[]} */
  const shapes = [];
  /** @param {import("./layout.js").Cell} c */
  const isMark = c => c.type === "dot" || c.type === "dash";
  const written = ["typed", "pretty", "custom"].includes(marks);
  const fs = 2.4 * w + 0.6;   // a written glyph's size, in units
  /** @type {Partial<Record<string, string>>} */
  const glyphs = marks === "typed" ? { dot: ".", dash: "-" }
    : marks === "pretty" ? { dot: "·", dash: "–" }
    : { dot: s.g_dot, dash: s.g_dash, letter: s.g_letter, word: s.g_word };

  /* the timeline, under the marks: through their middles, or along
     their lower edge, the marks sitting on it

       mid    ━━●━━▬▬▬━━          base    ● ▬▬▬
                                          ━━━━━━
     a written glyph's lower edge is about half its size down */
  if (s.line !== "off") {
    const lw = s.lineW;
    const half = marks === "binary" ? 0.45 * 1.5 : written ? 0.45 * fs : w / 2;
    const d = s.line === "base" ? half + lw / 2 : 0;
    /** @type {Record<string, number[]>} */
    const dashes = { dashed: [lw * 4, lw * 3], dotted: [0, Math.max(lw * 2.2, 0.3)] };
    const dash = dashes[s.lineStyle] ?? null;
    for (const row of res.rows) {
      shapes.push({ k: "line", cls: "timeline", pts: d ? offset(row, d) : row, stroke: s.lineInk, width: lw,
        cap: s.lineStyle === "dotted" ? "round" : "butt", dash });
    }
  }

  const thin = Math.max(0.06, w * 0.12);
  for (const c of res.cells) {
    const fill = colour(c);
    if (marks === "binary") {
      /* every unit a digit: 1 on, 0 off */
      const d = isMark(c) ? "1" : "0";
      for (const u of c.units) shapes.push({ k: "text", at: u.at, angle: upright(u.angle), text: d, fill, size: 1.5 });
      continue;
    }
    if (written) {
      const g = glyphs[c.type];
      if (g) shapes.push({ k: "text", at: c.mid, angle: upright(c.angle), text: g, fill, size: fs });
      continue;
    }
    if (!isMark(c)) continue;
    if (c.type === "dot") {
      if (marks === "round") shapes.push({ k: "circle", c: c.mid, r: w / 2, fill });
      else if (marks === "outline") shapes.push({ k: "ring", pts: square(c.mid, c.angle, w), stroke: fill, width: thin });
      else shapes.push({ k: "poly", pts: square(c.mid, c.angle, w), fill });
    } else if (marks === "round") {
      const t = trim(c.pts, w / 2, w / 2);
      shapes.push(t ? { k: "line", pts: t, stroke: fill, width: w, cap: "round", dash: null } : { k: "circle", c: c.mid, r: w / 2, fill });
    } else if (marks === "outline") {
      shapes.push({ k: "ring", pts: band(c.pts, w), stroke: fill, width: thin });
    } else {
      shapes.push({ k: "poly", pts: band(c.pts, w), fill });
    }
  }

  /* a / where words part, in its own colour (unset, the ink's), as big
     as a written mark; the
     custom marks have their own word gap, and binary its zeros */
  if (s.delims && marks !== "custom" && marks !== "binary") {
    for (const d of res.delims ?? []) shapes.push({ k: "text", cls: "delim", at: d.at, angle: upright(d.angle), text: "/", fill: s.delimInk || ink, size: fs });
  }

  for (const l of res.labels) {
    shapes.push({ k: "text", cls: "name", at: [l.x, l.y], angle: l.angle, text: l.ch, fill: s.textInk || ink, size: s.textSize, anchor: l.anchor });
  }

  /* the box, with room round it (a written glyph overhangs its unit) */
  const m = 3 + (written ? fs / 2 : 0);
  const { x0, y0, x1, y1 } = res.cells.length ? res.bbox : { x0: 0, y0: 0, x1: 20, y1: 10 };
  /** @type {Art["box"]} */
  const box = [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m];
  return { shapes, box, bg: s.clear ? null : s.bg, res, words, spacing };
}


/* ---------- drawing: the shapes into svg ---------- */

/* a string, so it runs anywhere: the page's preview and its saved .svg
   and .png (js/print/main.js), and the default design written into the
   page itself, for whoever reads it without its script (tools/print-page.cjs) */
const FONT = `Menlo, Consolas, 'DejaVu Sans Mono', 'Liberation Mono', monospace`;

/** @type {Record<string, string>} */
const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
/** @param {unknown} s */
const esc = s => String(s).replace(/[&<>"]/g, c => ENTITIES[c]);
/** @param {number} x */
const n = x => +x.toFixed(3);
/** @param {Pt} p */
const pt = p => `${n(p[0])} ${n(p[1])}`;
/** @param {Pt[]} ps */
const pts = ps => ps.map(pt).join(" ");

/** @param {Shape} sh @returns {string} */
export function shapeSvg(sh) {
  const cls = sh.cls ? ` class="${sh.cls}"` : "";
  switch (sh.k) {
    case "poly": return `<polygon${cls} points="${pts(sh.pts)}" fill="${sh.fill}"/>`;
    case "ring": return `<polygon${cls} points="${pts(sh.pts)}" fill="none" stroke="${sh.stroke}" stroke-width="${n(sh.width)}" stroke-linejoin="round"/>`;
    case "circle": return `<circle${cls} cx="${n(sh.c[0])}" cy="${n(sh.c[1])}" r="${n(sh.r)}" fill="${sh.fill}"/>`;
    case "line": return `<polyline${cls} points="${pts(sh.pts)}" fill="none" stroke="${sh.stroke}" stroke-width="${n(sh.width)}" stroke-linecap="${sh.cap}" stroke-linejoin="round"${sh.dash ? ` stroke-dasharray="${sh.dash.map(n).join(" ")}"` : ""}/>`;
    case "text": return `<text${cls} x="${n(sh.at[0])}" y="${n(sh.at[1])}" transform="rotate(${n(sh.angle)} ${pt(sh.at)})" fill="${sh.fill}" font-size="${n(sh.size)}"${sh.anchor ? ` text-anchor="${sh.anchor}"` : ""}>${esc(sh.text)}</text>`;
  }
  return "";
}

/** @param {Art} art @param {{ size?: number, label?: string, over?: string }} [options] @returns {string} */
export function svgOf(art, { size, label = "", over = "" } = {}) {
  const vb = art.box;
  const dims = size ? ` width="${size}" height="${Math.round(size * vb[3] / vb[2])}"` : "";
  const bg = art.bg ? `<rect x="${n(vb[0])}" y="${n(vb[1])}" width="${n(vb[2])}" height="${n(vb[3])}" fill="${art.bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(n).join(" ")}"${dims} role="img" aria-label="${esc(label)} in Morse code">`
    + bg
    + `<g font-family="${FONT}" text-anchor="middle" dominant-baseline="central">${art.shapes.map(shapeSvg).join("")}</g>${over}</svg>`;
}
