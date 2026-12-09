/*
 * ============================================================
 * LAYOUT — Morse laid out on a page: lines, columns, rings, spokes,
 * a spiral, rain and stacks (docs/print.md)
 * ============================================================
 *
 * A message is a stream in time, in units, as it would sound:
 *
 *   H         E     W
 *   ● ● ● ●   ●     ● ▬▬▬ ▬▬▬
 *   └1┘         └3┘ └──7──┘          a dot 1, a dash 3; a gap 1
 *                                    inside a letter, 3 between
 *                                    letters, 7 between words
 *
 * A layout walks that stream along paths (a row each: a line, a
 * ring, a spoke, the one spiral), a unit of time a unit of length, so
 * what's drawn reads as truly as it sounds. Out come cells: each
 * stretch of the stream (a mark or a gap) with its place along its
 * row and the points it covers, its middle and which way it runs.
 * Drawing them (blocks, dots, glyphs, colours) is the page's.
 *
 * No page here: the print page draws with it now; the watch faces,
 * the worker's pictures and the native apps can later.
 */
import { codeOf, DECODE } from "./morse.js";

/**
 * The shapes (all lengths in units, a dot's length one):
 *
 * @typedef {{ ch: string, code: string }} Letter      "K", "-.-"
 * @typedef {Letter[]} LetterWord
 * @typedef {{ dash: number, mark: number, letter: number, word: number }} Spacing
 * @typedef {[number, number]} Pt                     x, y
 * @typedef {"dot" | "dash" | "mark" | "letter" | "word"} CellType   a mark, or the gap after one
 * @typedef {{ type: CellType, len: number, base?: number }} Token
 *
 * A letter placed in a row; before: the gap in front of it, if any.
 * @typedef {{ l: Letter, word: number, letter: number, before?: "letter" | "word" | null, first?: boolean }} Placed
 * @typedef {Placed[] & { wordStart?: boolean | number }} Row
 *
 * @typedef {object} Cell
 * @property {CellType} type
 * @property {number} len
 * @property {number} [base]
 * @property {number} row
 * @property {number} s0          where along its row it starts…
 * @property {number} s1          …and ends
 * @property {Pt[]} pts
 * @property {Pt} mid
 * @property {number} angle       degrees
 * @property {{ at: Pt, angle: number }[]} units
 * @property {number} word
 * @property {number} letter
 * @property {string} ch
 *
 * @typedef {{ ch: string, x: number, y: number, angle: number, anchor?: "start" | "end" }} Label
 * @typedef {{ at: Pt, angle: number }} Delim
 *
 * @typedef {object} Laid         what layout() gives (below)
 * @property {Cell[]} cells
 * @property {Label[]} labels
 * @property {Pt[][]} rows
 * @property {Record<number, "letter" | "word">} breaks
 * @property {{ x0: number, y0: number, x1: number, y1: number }} bbox
 * @property {number[]} split
 * @property {Delim[]} [delims]
 *
 * @typedef {object} LayoutOptions  (layout, below, says what each is)
 * @property {string} [kind]
 * @property {Partial<Spacing>} [spacing]
 * @property {string} [align]
 * @property {number} [width]
 * @property {string} [per]
 * @property {number} [pitch]
 * @property {number} [radius]
 * @property {boolean} [inward]
 * @property {boolean} [labels]
 * @property {number} [from]
 * @property {number} [arc]
 * @property {number} [labelSize]
 */

/* the code's own spacing: a dash three dots, gaps of 1, 3 and 7 */
/** @type {Readonly<Spacing>} */
export const TRUE_TIMING = Object.freeze({ dash: 3, mark: 1, letter: 3, word: 7 });

export const LAYOUTS = ["lines", "column", "rings", "spokes", "spiral", "rain", "stack"];

/* a prosign is written in its brackets, <SK>, one letter (as morse.js) */
const LETTERS = /<[A-Z]+>|./g;

/* the text as words of letters, each with its code; what has no code
   (an emoji, a stray mark) is left out, as the station's encode does */
/** @param {string} text @param {import("./morse.js").Reading} [reading] @returns {LetterWord[]} */
export function lettersOf(text, reading) {
  return text.toUpperCase().trim().split(/\s+/)
    .map(w => /** @type {LetterWord} */ ((w.match(LETTERS) ?? []).map(ch => ({ ch, code: codeOf(ch, reading) })).filter(l => l.code)))
    .filter(w => w.length);
}

/* a letter's stream: its marks, a mark's gap between them */
/** @param {Letter} l @param {Spacing} sp @returns {Token[]} */
function letterTokens(l, sp) {
  /** @type {Token[]} */
  const out = [];
  [...l.code].forEach((m, k) => {
    if (k) out.push({ type: "mark", len: sp.mark });
    out.push({ type: m === "." ? "dot" : "dash", len: m === "." ? 1 : sp.dash });
  });
  return out;
}
/** @type {(l: Letter, sp: Spacing) => number} */
const letterLen = (l, sp) => [...l.code].reduce((s, m, k) => s + (k ? sp.mark : 0) + (m === "." ? 1 : sp.dash), 0);
/** @type {(w: LetterWord, sp: Spacing) => number} */
const wordLen = (w, sp) => w.reduce((s, l, j) => s + (j ? sp.letter : 0) + letterLen(l, sp), 0);

/*
 * Words into rows, each row as long as it may be (cap(i), in units).
 * A row breaks between words; a word too long for an empty row breaks
 * between letters, and is marked split (the read-back says so: a
 * reader takes a row's end for a word's).
 *
 *   row: [{ l, word, letter, before: null | "letter" | "word" }, …]
 */
/**
 * @param {LetterWord[]} words @param {Spacing} sp @param {(i: number) => number} cap
 * @param {number} [maxRows] @returns {{ rows: Row[], split: number[] } | null}
 */
function fill(words, sp, cap, maxRows = Infinity) {
  /** @type {Row[]} */
  const rows = [[]];
  let len = 0, li = 0;
  /** @type {number[]} */
  const split = [];
  /* (the last row: there's always one) */
  const last = () => rows[rows.length - 1];
  const newRow = () => { rows.push([]); len = 0; };
  words.forEach((w, wi) => {
    const wl = wordLen(w, sp);
    if (last().length && len + sp.word + wl > cap(rows.length - 1)) newRow();
    const fits = len + (last().length ? sp.word : 0) + wl <= cap(rows.length - 1);
    w.forEach((l, j) => {
      const ll = letterLen(l, sp);
      /* breaking inside the word: only when it never fitted a row whole */
      if (!fits && j && len + sp.letter + ll > cap(rows.length - 1)) {
        if (!split.includes(wi)) split.push(wi);
        newRow();
      }
      const r = last();
      /** @type {Placed["before"]} */
      const before = !r.length ? null : j ? "letter" : "word";
      len += (before ? sp[before] : 0) + ll;
      r.push({ l, word: wi, letter: li++, before });
    });
  });
  if (rows.length > maxRows) return null;
  return { rows: rows.filter(r => r.length), split };
}

/* a row's length, and how many word gaps in it (what justify stretches) */
/** @type {(row: Placed[], sp: Spacing) => number} */
const rowLen = (row, sp) => row.reduce((s, x) => s + (x.before ? sp[x.before] : 0) + letterLen(x.l, sp), 0);
/** @param {Placed[]} row */
const wordGaps = row => row.filter(x => x.before === "word").length;

/* which way a path runs at s, in degrees (0 along +x, clockwise, as
   the screen's y runs down) */
/** @param {(s: number) => Pt} at @param {number} s */
function tangent(at, s) {
  const e = 0.05, a = at(s - e), b = at(s + e);
  return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
}

/*
 * One row's letters laid along its path from s, word gaps stretched
 * by extra (justify), into cells.
 */
/**
 * @param {Cell[]} out @param {number} rowIndex @param {Placed[]} row @param {(s: number) => Pt} at
 * @param {number} s @param {Spacing} sp @param {{ extra?: number, curved?: boolean }} [options]
 * @returns {number} where the row ends
 */
function lay(out, rowIndex, row, at, s, sp, { extra = 0, curved = false } = {}) {
  /** @param {Token} tok @param {Placed} x */
  const push = (tok, x) => {
    const len = tok.len, s1 = s + len;
    const n = curved ? Math.max(1, Math.ceil(len / 0.25)) : 1;
    const pts = Array.from({ length: n + 1 }, (_, i) => at(s + len * i / n));
    /* the units it's made of, for the marks written a unit a digit:
       a stretched gap keeps its count, spread out */
    const count = Math.max(1, Math.round(tok.base ?? len));
    const units = Array.from({ length: count }, (_, k) => {
      const u = s + (k + 0.5) * len / count;
      return { at: at(u), angle: tangent(at, u) };
    });
    out.push({ ...tok, row: rowIndex, s0: s, s1, pts, mid: at((s + s1) / 2), angle: tangent(at, (s + s1) / 2), units,
      word: x.word, letter: x.letter, ch: x.l.ch });
    s = s1;
  };
  for (const x of row) {
    if (x.before === "word") push({ type: "word", len: sp.word + extra, base: sp.word }, x);
    else if (x.before === "letter") push({ type: "letter", len: sp.letter }, x);
    for (const t of letterTokens(x.l, sp)) push(t, x);
  }
  return s;
}

/* where a row starts, set left, centre or right in a width; justify
   starts at the left and stretches the word gaps to fill it */
/** @param {Placed[]} row @param {Spacing} sp @param {number} width @param {string} align @param {boolean} last */
function aligned(row, sp, width, align, last) {
  const len = rowLen(row, sp), g = wordGaps(row);
  if (align === "justify" && g && !last) return { s: 0, extra: (width - len) / g };
  if (align === "center") return { s: (width - len) / 2, extra: 0 };
  if (align === "right") return { s: width - len, extra: 0 };
  return { s: 0, extra: 0 };
}

/* the middle of each letter's marks, for its name under it or by it */
/**
 * @typedef {{ ch: string, letter: number, row: number, s0: number, s1: number }} Span  a letter's marks along its row
 * @param {Cell[]} cells @param {(b: Span) => { x: number, y: number, angle: number }} at @returns {Label[]}
 */
function labelsOf(cells, at) {
  /** @type {Map<number, Span>} */
  const by = new Map();
  for (const c of cells) {
    if (c.type !== "dot" && c.type !== "dash") continue;
    const b = by.get(c.letter) ?? { ch: c.ch, letter: c.letter, row: c.row, s0: c.s0, s1: c.s1 };
    b.s1 = c.s1;
    by.set(c.letter, b);
  }
  return [...by.values()].map(b => ({ ...b, ...at(b) }));
}

/*
 * Lay the words out.
 *
 *   words    lettersOf(text)
 *   kind     lines · column · rings · spokes · spiral · rain · stack
 *   spacing  { dash, mark, letter, word } in units (TRUE_TIMING)
 *   align    left · center · right · justify   (lines, column, rings)
 *   width    a line's length, in units       (lines; rain and stack: a band's)
 *   per      letter · word: a row each                   (column)
 *   pitch    from a row to the next: a line, a ring, a turn
 *   radius   the middle's, inside the first ring, spoke or turn
 *   inward   rings from the outside in, spokes from the rim, the
 *            spiral from the rim to the middle
 *   labels   room for each letter's name  (lines, column, rings, spokes, rain, stack)
 *   labelSize  a name's size, in units: the room made for it grows with it
 *   from     where round starts, in degrees clockwise from the top
 *   arc      how far round it goes, 360 a whole circle; less, an arch
 *            between two radial cut-offs                  (rings, spokes)
 *
 * → { cells, labels, rows, breaks, bbox, split, delims }
 *   cells   every mark and gap, in order: { type: dot dash mark letter
 *           word, row, s0, s1, pts, mid, angle, units, ch, letter, word }
 *   labels  { ch, x, y, angle, anchor? } a letter each (when labels); a
 *           column set left or right, one a row at that side, anchored
 *   rows    each row's line, start to end, as points (the tape's)
 *   breaks  { [row]: "letter" | "word" }: what a row's start reads as
 *   split   the words broken across rows (by index)
 *   delims  { at, angle } where words part inside a row (a word gap's
 *           middle, a bare spoke): for a / there, when it's wanted
 */
/** @param {LetterWord[]} words @param {LayoutOptions} [options] @returns {Laid} */
export function layout(words, {
  kind = "lines", spacing = TRUE_TIMING, align = "left", width = 60, per = "letter",
  pitch = 4, radius = 12, inward = false, labels = false, from = 0, arc = 360, labelSize = 1.8,
} = {}) {
  const sp = { ...TRUE_TIMING, ...spacing };
  /** @type {Cell[]} */
  const cells = [];
  /** @type {Pt[][]} */
  const rows = [];
  /** @type {Record<number, "letter" | "word">} */
  const breaks = {};
  /** @type {((b: Span) => { x: number, y: number, angle: number }) | null} */
  let labelAt = null;
  /** @type {number[]} */
  let split = [];
  /** @type {Label[]} */
  const sideLabels = [];
  /* where a word ends and the next begins, for a mark there (a /) when
     wanted: a word gap's middle, or a spoke left bare between words */
  /** @type {Delim[]} */
  const bare = [];
  /* a name's room, at its size (made for 1.8 first: under its row 2.2
     down, the rows 2.5 further apart, 1.6 off a side or the hub) */
  const under = 0.4 + labelSize, room = 0.7 + labelSize, off = 0.7 + labelSize / 2;
  /** @param {(s: number) => Pt} at @param {number} s0 @param {number} s1 @param {boolean} curved */
  const rowLine = (at, s0, s1, curved) => {
    const n = curved ? Math.max(1, Math.ceil((s1 - s0) / 0.5)) : 1;
    rows.push(Array.from({ length: n + 1 }, (_, i) => at(s0 + (s1 - s0) * i / n)));
  };

  if (!words.length) return { cells, labels: [], rows, breaks, bbox: { x0: 0, y0: 0, x1: 0, y1: 0 }, split };

  /* round ones: from the start angle, the arc's sweep (a whole circle
     wraps, its end back at its start; an arch stops at its cut-off)

            from   arc
              ╲   ╱  ╲
       ·  ·  · ╲ ╱ ·  ╲·  ·      the marks between the two radial lines
                ●                                                       */
  const a0 = from * Math.PI / 180;
  const sweep = Math.min(360, Math.max(1, arc)) * Math.PI / 180;
  const whole = arc >= 360;

  if (kind === "lines" || kind === "column") {
    /* lines: words wrapped at the width. column: a row each letter (a
       row left bare between words) or each word, the width the widest */
    /** @type {Row[]} */
    let list;
    /* (fill with no row limit always fits) */
    if (kind === "lines") ({ rows: list, split } = /** @type {{ rows: Row[], split: number[] }} */ (fill(words, sp, () => width)));
    else {
      list = [];
      let li = 0;
      words.forEach((w, wi) => {
        if (per === "word") list.push(w.map((l, j) => ({ l, word: wi, letter: li++, before: j ? "letter" : null })));
        else w.forEach((l, j) => list.push(Object.assign([{ l, word: wi, letter: li++, before: null }], { wordStart: wi && !j })));
      });
    }
    const w = kind === "lines" ? width : Math.max(...list.map(r => rowLen(r, sp)));
    /* a column set left or right has its names on that side, level with
       their rows (a letter, or a row's whole word), the edge the eye
       starts from; otherwise under the marks, so the rows open up

         H ● ● ● ●            ● ● ● ● H            ● ● ● ●
         I ● ●                    ● ● I               H          */
    const side = labels && kind === "column" && (align === "left" || align === "right") ? align : null;
    const step = pitch + (labels && !side ? room : 0);
    let y = 0;
    list.forEach((row, i) => {
      if (i) {
        /* a column of letters leaves a bare row between words: that's
           what reads as a word's end; everything else, a row's end is one */
        const bare = kind === "column" && per === "letter" && row.wordStart;
        y += step * (bare ? 2 : 1);
        breaks[i] = kind === "column" && per === "letter" && !bare ? "letter" : "word";
      }
      const yy = y;
      /** @type {(s: number) => Pt} */
      const at = s => [s, yy];
      const { s, extra } = aligned(row, sp, w, kind === "column" && align === "justify" ? "left" : align, i === list.length - 1);
      const end = lay(cells, i, row, at, s, sp, { extra });
      rowLine(at, s, end, false);
      if (side) sideLabels.push({ ch: row.map(x => x.l.ch).join(""), x: side === "left" ? -off : w + off, y: yy, angle: 0, anchor: side === "left" ? "end" : "start" });
    });
    labelAt = b => ({ x: (b.s0 + b.s1) / 2, y: /** @type {Cell} */ (cells.find(c => c.row === b.row)).mid[1] + under, angle: 0 });
  }

  else if (kind === "rings") {
    /* round circles from the start, clockwise; a whole ring's length
       less a word's gap, so its end doesn't run into its start; an
       arch's, the arc. The letters' names on the inside of their ring,
       so the rings open up to make them room (as the lines do) */
    /** @param {number} i */
    const r = i => radius + i * (pitch + (labels ? room : 0));
    /** @param {number} R */
    const cap = R => whole ? 2 * Math.PI * R - sp.word : R * sweep;
    /** @type {{ rows: Row[], split: number[] } | null} */
    let res = null;
    let n = 0;
    if (!inward) res = /** @type {{ rows: Row[], split: number[] }} */ (fill(words, sp, i => cap(r(i))));
    else {
      /* outside in: as many rings as it takes, the first the outermost
         (counted as tried: the outermost is that many rings out, even
         if the words came to fewer) */
      for (n = 1; !res; n++) { const k = n; res = fill(words, sp, i => cap(r(k - 1 - i)), k); }
      n--;
    }
    split = res.split;
    res.rows.forEach((row, i) => {
      const R = r(inward ? n - 1 - i : i);
      if (i) breaks[i] = "word";
      /** @type {(s: number) => Pt} */
      const at = s => [R * Math.sin(a0 + s / R), -R * Math.cos(a0 + s / R)];
      const len = rowLen(row, sp), g = wordGaps(row);
      /* a whole ring set from the start: starting there, centred on it,
         ending there, or the word gaps stretched all the way round. An
         arch, between its cut-offs: from the first, centred, up to the
         second, or stretched from one to the other */
      const room = whole ? 0 : R * sweep;
      let s = 0, extra = 0;
      if (align === "center") s = whole ? -len / 2 : (room - len) / 2;
      else if (align === "right") s = whole ? -len : room - len;
      else if (align === "justify" && g) { extra = ((whole ? 2 * Math.PI * R - sp.word : room) - len) / g; s = 0; }
      const end = lay(cells, i, row, at, s, sp, { extra, curved: true });
      rowLine(at, s, end, true);
    });
    /* a letter's name inside its ring, under its second mark (a letter
       of one mark, under that), read clockwise with the ring

            ▬▬▬ ● ▬▬▬            K: under its dot
                K                                    */
    if (labels) {
      /** @type {Map<number, Cell[]>} */
      const by = new Map();
      for (const c of cells) if (c.type === "dot" || c.type === "dash") (by.get(c.letter) ?? /** @type {Cell[]} */ (by.set(c.letter, []).get(c.letter))).push(c);
      for (const marks of by.values()) {
        const c = marks[1] ?? marks[0];
        const [x, y] = c.mid, R = Math.hypot(x, y), k = (R - under) / (R || 1);
        sideLabels.push({ ch: c.ch, x: x * k, y: y * k, angle: c.angle });
      }
    }
  }

  else if (kind === "spokes") {
    /* a ray to a letter, clockwise from the top, a bare one between
       words (and after the last); the middle at least wide enough that the spokes don't
       touch at their inner ends */
    /** @type {(Placed | null)[]} */
    const list = [];
    let li = 0;
    words.forEach((w, wi) => {
      if (wi) list.push(null);
      w.forEach(l => list.push({ l, word: wi, letter: li++, before: null }));
    });
    /* and one after the last word: round a circle the end comes back
       to the start, and a word's gap keeps them two words. An arch
       doesn't come back: its first and last spokes are its cut-offs */
    if (whole) list.push(null);
    const n = list.length;
    const step = whole ? sweep / n : n > 1 ? sweep / (n - 1) : 0;
    const r0 = Math.max(radius, 1.8 / (step || 2 * Math.PI));
    const longest = Math.max(...list.flatMap(x => x ? [letterLen(x.l, sp)] : []));
    let row = 0;
    list.forEach((x, i) => {
      if (!x) {
        const a = a0 + step * i, R = r0 + longest / 2;
        bare.push({ at: [R * Math.sin(a), -R * Math.cos(a)], angle: a * 180 / Math.PI - 90 });
        return;
      }
      const a = a0 + step * i;
      /* inward: the first mark at the rim, read toward the middle */
      /** @type {(s: number) => Pt} */
      const at = s => { const R = inward ? r0 + longest - s : r0 + s; return [R * Math.sin(a), -R * Math.cos(a)]; };
      if (row) breaks[row] = list[i - 1] ? "letter" : "word";
      const end = lay(cells, row, [x], at, 0, sp);
      rowLine(at, 0, end, false);
      row++;
    });
    labelAt = b => {
      const i = list.findIndex(x => x && x.letter === b.letter), a = a0 + step * i, R = r0 - off;
      return { x: R * Math.sin(a), y: -R * Math.cos(a), angle: a * 180 / Math.PI };
    };
  }

  else if (kind === "spiral") {
    /* one line wound round, the turns pitch apart: walked in small
       steps, each point with the length so far; inward, the same
       spiral walked back from its outer end, mirrored, so it still
       turns clockwise */
    const all = words.map((w, wi) => w.map((l, j) => ({ l, word: wi, before: /** @type {Placed["before"]} */ (j ? "letter" : wi ? "word" : null) })));
    const row = all.flat().map((x, li) => ({ ...x, letter: li }));
    const L = rowLen(row, sp) + 1;
    /** @type {[number, number, number][]} x, y, and the length so far */
    const pts = [[0, -radius, 0]];
    for (let th = 0, s = 0; s < L;) {
      const R = radius + pitch * th / (2 * Math.PI);
      th += 0.05 / Math.max(R, 0.5);
      const R2 = radius + pitch * th / (2 * Math.PI);
      const p = [R2 * Math.sin(th), -R2 * Math.cos(th)];
      const q = pts[pts.length - 1];
      s += Math.hypot(p[0] - q[0], p[1] - q[1]);
      pts.push([p[0], p[1], s]);
    }
    const total = pts[pts.length - 1][2];
    /** @type {(s: number) => Pt} */
    const walk = s => {
      let lo = 0, hi = pts.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][2] < s) lo = m; else hi = m; }
      const a = pts[lo], b = pts[hi], t = b[2] > a[2] ? (s - a[2]) / (b[2] - a[2]) : 0;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    /** @type {(s: number) => Pt} */
    const at = inward
      ? s => { const p = walk(Math.max(0, total - s)); return [-p[0], p[1]]; }
      : s => walk(Math.min(total, Math.max(0, s)));
    const end = lay(cells, 0, row, at, 0, sp, { curved: true });
    rowLine(at, 0, end, true);
  }

  else if (kind === "rain" || kind === "stack") {
    /*
     * A column a letter, read down from its name, the letters side by
     * side as the text runs (a column left bare between words), in
     * bands as wide as width, the next band under the longest column:
     *
     *   rain                 stack
     *   H E L L O            H E L L O
     *   ● ● ● ● ┃            ● ● ● ● ━
     *   ●   ● ┃ ┃            ●   ● ● ━
     *   ●   ┃ ┃ ┃            ●   ━ ━ ━
     *   ●   ● ●              ●   ● ●
     *       ┃ ● ●
     *
     * Rain falls: the marks down the column in time, so a dash is a
     * streak three long (typed, a |), the gaps as they'd sound. Stack
     * piles: a mark a row, a dash laid across as a bar (typed, a -),
     * so a letter is as tall as it has marks.
     */
    const rain = kind === "rain";
    const colW = rain ? 2 : sp.dash + 1;           // a column, and the room beside it
    const step = 1 + sp.mark;                       // stack: a mark and the gap under it
    /** @param {Letter} l */
    const tall = l => rain ? letterLen(l, sp) : l.code.length * step - sp.mark;
    const per = Math.max(1, Math.floor((width + colW - 1) / colW));
    /* words into bands of columns: a band breaks between words, a word
       wider than a band between letters (and is said split) */
    /** @type {(Placed | null)[][]} */
    const bands = [[]];
    let li = 0;
    words.forEach((w, wi) => {
      let band = bands[bands.length - 1];
      if (band.length && band.length + 1 + w.length > per) bands.push(band = []);
      w.forEach((l, j) => {
        if (band.length >= per) { if (!split.includes(wi)) split.push(wi); bands.push(band = []); }
        if (!j && band.length) band.push(null);   // the bare column between words
        band.push({ l, word: wi, letter: li++, first: !j });
      });
    });
    const head = labels ? room : 0;
    let y = head, row = 0;
    bands.forEach(band => {
      const depth = Math.max(...band.flatMap(x => x ? [tall(x.l)] : []));
      band.forEach((x, k) => {
        const cx = k * colW + 0.5;
        if (!x) { bare.push({ at: [cx, y + depth / 2], angle: rain ? 90 : 0 }); return; }
        /* a band's first column reads as a word's start, as a line's does */
        if (row) breaks[row] = x.first || !k ? "word" : "letter";
        if (rain) {
          /** @type {(s: number) => Pt} */
          const at = s => [cx, y + s];
          const end = lay(cells, row, [{ ...x, before: null }], at, 0, sp);
          rowLine(at, 0, end, false);
        } else {
          /* a mark a row: a dot where it sits, a dash across it; the
             column's time runs down (s), for the read-back */
          [...x.l.code].forEach((m, k) => {
            const s0 = k * step, cy = y + s0 + 0.5;
            if (k) cells.push({ type: "mark", len: sp.mark, row, s0: s0 - sp.mark, s1: s0, pts: [[cx, cy - 0.5 - sp.mark], [cx, cy - 0.5]], mid: [cx, cy - 0.5 - sp.mark / 2], angle: 90, units: [], word: x.word, letter: x.letter, ch: x.l.ch });
            const dash = m === "-", half = dash ? sp.dash / 2 : 0.5;
            cells.push({ type: dash ? "dash" : "dot", len: dash ? sp.dash : 1, row, s0, s1: s0 + 1,
              pts: [[cx - half, cy], [cx + half, cy]], mid: [cx, cy], angle: 0,
              units: Array.from({ length: dash ? sp.dash : 1 }, (_, u) => ({ at: [cx - half + u + 0.5, cy], angle: 0 })),
              word: x.word, letter: x.letter, ch: x.l.ch });
          });
          rows.push([[cx, y], [cx, y + tall(x.l)]]);
        }
        if (labels) sideLabels.push({ ch: x.l.ch, x: cx, y: y - head / 2 - 0.2, angle: 0 });
        row++;
      });
      y += depth + pitch + head;
    });
  }

  const label = sideLabels.length ? sideLabels : labels && labelAt ? labelsOf(cells, labelAt) : [];

  /* the box round what's drawn: the marks' lines, the names */
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  /** @param {Pt} p @param {number} [r] */
  const grow = ([x, y], r = 0.5) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const c of cells) if (c.type === "dot" || c.type === "dash") c.pts.forEach(p => grow(p));
  /* a name's room: a monospace letter about 0.6 of its size wide,
     reaching away from its row on a side, about its middle otherwise */
  for (const l of label) {
    const wide = [...l.ch].length * 0.61 * labelSize, h = 0.55 * labelSize;
    if (l.anchor === "end") { grow([l.x - wide, l.y], h); grow([l.x, l.y], h); }
    else if (l.anchor === "start") { grow([l.x, l.y], h); grow([l.x + wide, l.y], h); }
    else grow([l.x, l.y], Math.max(h, wide / 2));
  }
  /* the round ones about their middle, so a ring half filled still
     sits in the middle of the page; an arch is its own shape, the box
     round it alone */
  if (kind === "spiral" || ((kind === "rings" || kind === "spokes") && whole)) {
    const r = Math.max(-x0, x1, -y0, y1);
    x0 = y0 = -r; x1 = y1 = r;
  }
  const delims = [...cells.filter(c => c.type === "word").map(c => ({ at: c.mid, angle: c.angle })), ...bare];
  return { cells, labels: label, rows, breaks, bbox: { x0, y0, x1, y1 }, split, delims };
}


/*
 * Read the picture back, as drawn: the marks in order, and the gaps
 * between them measured where they were laid (so a stretched gap, a
 * row's end, a split word all read as a reader would read them), then
 * decoded. Each gap is the nearest of the three it might be:
 *
 *   inside a letter │ between letters │ between words
 *          1        2        3        5        7          (true timing)
 *
 * → { text, want, ok, notes }: what it reads as, what was meant, and
 *   what's wrong with it, in words.
 */
/**
 * @param {Laid} res @param {LetterWord[]} words @param {Partial<Spacing>} [spacing]
 * @returns {{ text: string, want: string, ok: boolean, notes: string[] }}
 */
export function readBack(res, words, spacing = TRUE_TIMING) {
  const sp = { ...TRUE_TIMING, ...spacing };
  const t1 = (sp.mark + sp.letter) / 2, t2 = (sp.letter + sp.word) / 2;
  const marks = res.cells.filter(c => c.type === "dot" || c.type === "dash");
  /** @type {string[][][]} words of letters of marks */
  const read = [[[]]];
  const lastWord = () => read[read.length - 1];
  marks.forEach((m, i) => {
    if (i) {
      const p = marks[i - 1];
      let kind;
      if (m.row === p.row) { const g = m.s0 - p.s1; kind = g < t1 ? "mark" : g < t2 ? "letter" : "word"; }
      else kind = res.breaks[m.row] ?? "word";
      if (kind === "word") read.push([[]]);
      else if (kind === "letter") lastWord().push([]);
    }
    const word = lastWord();
    word[word.length - 1].push(m.type === "dot" ? "." : "-");
  });
  /** @param {string} code */
  const name = code => DECODE[code] ?? "?";
  const text = marks.length ? read.map(w => w.map(l => name(l.join(""))).join("")).join(" ") : "";
  const want = words.map(w => w.map(l => name(l.code)).join("")).join(" ");
  /** @type {string[]} */
  const notes = [];
  if (!(sp.mark < sp.letter && sp.letter < sp.word)) notes.push("the gaps have to grow: inside a letter, then between letters, then between words");
  else if (sp.letter < 2 * sp.mark || sp.word < 1.6 * sp.letter) notes.push("the gaps are close: hard to tell a letter's end by eye");
  if (sp.dash < 2) notes.push("a dash this short is hard to tell from a dot");
  if (res.split?.length) notes.push(`split across rows, read as two words: ${res.split.map(i => words[i].map(l => l.ch).join("")).join(", ")}`);
  return { text, want, ok: text === want, notes };
}
