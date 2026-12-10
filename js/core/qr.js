/*
 * A QR code, made here: no library, nothing loaded from anyone else
 * (the privacy page). Text in, versions 1 to 10, any of the four
 * corrections; out, the modules, a row of booleans each, dark true.
 *
 *   qr(text, { ecl: "M", mask, version }) → { version, size, mask, ecl, rows }
 *
 * text is a string (its bytes), or a list of parts, each bytes or
 * digits, as the owner's art codes are made: a link, then digits
 * chosen so the modules draw the logo (QArt, after Russ Cox). Those
 * ask for their own mask and version, which the art was drawn for:
 *
 *   qr([{ bytes: "https://dot-da.sh/app/#" }, { digits: "3763…" }], { ecl: "L", mask: 2 })
 *
 * For a profile carried by its link (docs/profile-sync.md) and, written
 * out as Monkey C by tools/garmin-qr.cjs, for the watch. After Nayuki's
 * "QR Code generator" (MIT), cut down to what a link needs:
 *
 *   the text as bytes ─▶ mode, count, data, padded to the version's room
 *        ─▶ split into blocks, each given its Reed–Solomon correction
 *        ─▶ interleaved ─▶ laid in the grid in two-wide columns,
 *           up and down from the right, round what's fixed:
 *
 *     ███████ ·  ·  · ███████    the three finders, the timing lines
 *     █     █ ·  ·  · █     █    between them, the alignment marks
 *     █ ███ █         █ ███ █    (version 2 up), the format (which
 *     ███████ ▪ ▪ ▪ ▪ ███████    correction and mask, twice) and the
 *       ▪                        version (7 up, twice)
 *     ███████   the data  ▄▄▄
 *
 * then masked with whichever of the eight scores best (fewest runs,
 * blocks and finder look-alikes, nearest half dark), unless one is asked.
 */

/* per version 1..10: the correction codewords a block, and the blocks */
/** @typedef {"L" | "M" | "Q" | "H"} Ecl  the four corrections, least to most */
/** @typedef {{ bytes: string, digits?: undefined } | { digits: string, bytes?: undefined }} Part */
/** @typedef {{ version: number, size: number, mask: number, ecl: Ecl, rows: boolean[][] }} Code */
/** @typedef {(x: number, y: number) => boolean} Mask */

const ECC = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};
const BLOCKS = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
};
/* the two bits the format gives each correction */
const FORMAT = { L: 1, M: 0, Q: 3, H: 2 };
export const MAX_VERSION = 10;

/* the modules left for data and correction, once the fixed are drawn */
/** @param {number} v */
function rawModules(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const align = Math.floor(v / 7) + 2;
    n -= (25 * align - 10) * align - 55;
    if (v >= 7) n -= 36;
  }
  return n;
}
const dataCodewords = (/** @type {number} */ v, /** @type {Ecl} */ ecl) => Math.floor(rawModules(v) / 8) - ECC[ecl][v - 1] * BLOCKS[ecl][v - 1];

/* the bytes a version holds in byte mode: 4 bits of mode, and the
   count's 8 (16 from version 10) */
export const room = (/** @type {number} */ v, /** @type {Ecl} */ ecl = "M") => Math.floor((dataCodewords(v, ecl) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);

/* GF(2^8), modulo x^8 + x^4 + x^3 + x^2 + 1 */
/** @param {number} x @param {number} y */
function mul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
/** @param {number} degree @returns {number[]} */
function divisor(degree) {
  const d = new Array(degree).fill(0);
  d[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      d[j] = mul(d[j], root);
      if (j + 1 < degree) d[j] ^= d[j + 1];
    }
    root = mul(root, 2);
  }
  return d;
}
/* a block's correction: the remainder of its data by the divisor */
/** @param {number[]} data @param {number} degree @returns {number[]} */
export function correction(data, degree) {
  const d = divisor(degree), out = new Array(degree).fill(0);
  for (const b of data) {
    const factor = b ^ out.shift();
    out.push(0);
    d.forEach((c, i) => { out[i] ^= mul(c, factor); });
  }
  return out;
}

/* the 15 format bits: correction and mask, BCH-coded, masked */
/** @param {Ecl} ecl @param {number} mask */
export function formatBits(ecl, mask) {
  const data = (FORMAT[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** @param {number} v @returns {number[]} */
function alignments(v) {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, size = v * 4 + 17;
  const step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
  const at = [6];
  for (let pos = size - 7; at.length < n; pos -= step) at.splice(1, 0, pos);
  return at;
}

/** @type {Mask[]} */
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
  (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

/* the bits a part takes at a version: mode, count, data. Bytes 8 a
   byte; digits 10 a three, 7 a two, 4 a one */
/** @param {Part} part @param {number} v */
function partBits(part, v) {
  if (part.digits !== undefined) {
    const d = part.digits, r = d.length % 3;
    return 4 + (v < 10 ? 10 : 12) + Math.floor(d.length / 3) * 10 + (r === 2 ? 7 : r === 1 ? 4 : 0);
  }
  return 4 + (v < 10 ? 8 : 16) + new TextEncoder().encode(part.bytes).length * 8;
}

/**
 * @param {string | Part[]} text
 * @param {{ ecl?: Ecl, mask?: number | null, version?: number | null }} [options]
 * @returns {Code}
 */
export function qr(text, { ecl = "M", mask = null, version = null } = {}) {
  const parts = typeof text === "string" ? [{ bytes: text }] : text;
  for (const part of parts)
    if (part.digits !== undefined && !/^[0-9]*$/.test(part.digits)) throw new TypeError("qr: digits only in a digits part");
  const need = (/** @type {number} */ v) => parts.reduce((n, part) => n + partBits(part, v), 0);
  let v = version ?? 1;
  while (v <= MAX_VERSION && need(v) > dataCodewords(v, ecl) * 8) {
    if (version) throw new RangeError(`qr: ${need(v)} bits, more than version ${v} holds`);
    v++;
  }
  if (v > MAX_VERSION) throw new RangeError(`qr: ${need(MAX_VERSION)} bits, more than version ${MAX_VERSION} holds`);
  const size = v * 4 + 17;

  /* the data: each part's mode, count and data, ended and padded */
  /** @type {number[]} */
  const bits = [];
  const put = (/** @type {number} */ value, /** @type {number} */ n) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  for (const part of parts) {
    if (part.digits !== undefined) {
      const d = part.digits;
      put(0b0001, 4);
      put(d.length, v < 10 ? 10 : 12);
      for (let i = 0; i < d.length; i += 3) {
        const group = d.slice(i, i + 3);
        put(Number(group), group.length * 3 + 1);
      }
    } else {
      const bytes = new TextEncoder().encode(/** @type {string} */ (part.bytes));
      put(0b0100, 4);
      put(bytes.length, v < 10 ? 8 : 16);
      bytes.forEach(b => put(b, 8));
    }
  }
  const capacity = dataCodewords(v, ecl) * 8;
  put(0, Math.min(4, capacity - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  /* blocks, short ones first (a byte less), each with its correction,
     then read across: the first byte of each, the second of each, … */
  const nBlocks = BLOCKS[ecl][v - 1], eccLen = ECC[ecl][v - 1];
  const raw = Math.floor(rawModules(v) / 8);
  const nShort = nBlocks - raw % nBlocks, shortLen = Math.floor(raw / nBlocks);
  const blocks = [];
  for (let i = 0, k = 0; i < nBlocks; i++) {
    const len = shortLen - eccLen + (i < nShort ? 0 : 1);
    const dat = data.slice(k, k + len);
    k += len;
    const ecc = correction(dat, eccLen);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  /** @type {number[]} */
  const words = [];
  for (let i = 0; i < blocks[0].length; i++)
    blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) words.push(b[i]); });

  /* the fixed parts */
  const rows = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ dark) => { rows[y][x] = dark; fixed[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  const at = alignments(v), last = at.length - 1;
  at.forEach((ax, i) => at.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
      set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const drawFormat = (/** @type {number} */ m) => {
    const f = formatBits(ecl, m), bit = (/** @type {number} */ i) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0);   // for now: it marks its modules as fixed
  if (v >= 7) {
    let rem = v;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vb = (v << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((vb >>> i) & 1) === 1, a = size - 11 + i % 3, b = Math.floor(i / 3);
      set(a, b, dark); set(b, a, dark);
    }
  }

  /* the codewords, in two-wide columns from the right, up then down,
     stepping over the timing column */
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!fixed[y][x] && i < words.length * 8) {
        rows[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }

  const apply = (/** @type {number} */ m) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
      if (!fixed[y][x] && MASKS[m](x, y)) rows[y][x] = !rows[y][x];
  };
  if (mask === null) {
    let best = Infinity;
    for (let m = 0; m < 8; m++) {
      apply(m); drawFormat(m);
      const p = penalty(rows);
      if (p < best) { best = p; mask = m; }
      apply(m);   // a mask undone by itself
    }
  }
  // chosen by now: asked for, or the best of the eight
  const m = /** @type {number} */ (mask);
  apply(m);
  drawFormat(m);
  return { version: v, size, mask: m, ecl, rows };
}

/* what makes a code hard to read: runs of five or more alike, 2×2
   blocks, the finder's 1:1:3:1:1 away from the finders, and far from
   half dark (the standard's four rules, plainly counted) */
/** @param {boolean[][]} rows */
function penalty(rows) {
  const size = rows.length;
  let p = 0, dark = 0;
  const line = (/** @type {(i: number) => boolean} */ get) => {
    let run = 1;
    for (let i = 1; i <= size; i++) {
      if (i < size && get(i) === get(i - 1)) { run++; continue; }
      if (run >= 5) p += run - 2;
      run = 1;
    }
    const s = Array.from({ length: size }, (_, i) => (get(i) ? "1" : "0")).join("");
    for (const pat of ["10111010000", "00001011101"]) for (let k = s.indexOf(pat); k >= 0; k = s.indexOf(pat, k + 1)) p += 40;
  };
  for (let y = 0; y < size; y++) line(x => rows[y][x]);
  for (let x = 0; x < size; x++) line(y => rows[y][x]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (rows[y][x]) dark++;
    if (x + 1 < size && y + 1 < size) {
      const c = rows[y][x];
      if (rows[y][x + 1] === c && rows[y + 1][x] === c && rows[y + 1][x + 1] === c) p += 3;
    }
  }
  const total = size * size;
  p += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return p;
}
