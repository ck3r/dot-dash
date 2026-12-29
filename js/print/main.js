/*
 * ============================================================
 * PRINT (/print/) — a message laid out and styled, to keep
 * ============================================================
 *
 * For a poster, a tattoo, a card, a shirt (docs/print.md). Three
 * choices, kept apart, each a frame down the left:
 *
 *   layout   where the marks go     core/layout.js walks the message
 *                                   along lines, rings, spokes, a spiral
 *   marks    what a mark is         core/print-art.js: blocks, dots, glyphs
 *   colour   what colour            one ink, by mark, letter or word
 *
 * and the picture at the right, read back as drawn (readBack: the
 * gaps where they were laid, not the text typed), so what goes on
 * skin says what it was meant to.
 *
 *   text ─▶ lettersOf ─▶ layout ─▶ artOf ─▶ shapes ─▶ svg (this file) ─▶ preview
 *                          └──▶ readBack ─▶ reads  ✓
 *
 * The shapes are in units (a dot's length is one); the svg string made
 * from them is the preview, the .svg saved, and the .png drawn here.
 * The worker draws the same shapes into the link's preview image.
 *
 * Every choice rides in the address, after the ? (only what differs
 * from the start), so the address is the link: opened, it's as it was
 * made, and a chat's preview shows the picture (the worker reads it).
 * An old link's # is read too. The last one is kept in the browser for
 * next time.
 */
import { readBack } from "../core/layout.js";
import { PRINT_DEFAULTS as DEFAULTS, readStyle, styleQuery, artOf, svgOf as svgOfArt } from "../core/print-art.js";
import { siteOrigin } from "../core/where.js";
import { $, toast } from "../shared/dom.js";

const KEEP = "dot-dash:print";

let state = load();
/* each frame's reset, told when the state changes (made under "the
   controls") */
const resetSyncs = [];


/* ---------- what's kept: the address first, then the browser ---------- */

/* an old link's choices after the # are pairs (kind=rings); a bare
   word is the bar's, a popup to open (nav.js: #preferences), not ours */
function oldLink() { return location.hash.includes("=") ? location.hash.slice(1) : ""; }

function load({ hashOnly = false } = {}) {
  /* the query, and an old link's # over it (pasted in the bar while
     the page is open: that alone, not mixed with what's here) */
  const q = [...(hashOnly ? [] : new URLSearchParams(location.search)), ...new URLSearchParams(oldLink())];
  /* a link is the whole of it: what isn't in it is as it starts, not
     as this browser last had it, so it opens as it was made */
  let kept = {};
  if (!q.length) try { kept = JSON.parse(localStorage.getItem(KEEP) || "{}"); } catch { }
  return readStyle(q, { ...DEFAULTS, ...kept });
}

const link = () => { const q = styleQuery(state); return `${siteOrigin()}/print/${q ? `?${q}` : ""}`; };

function keep() {
  const q = styleQuery(state);
  const word = oldLink() ? "" : location.hash;       // the bar's (#preferences), left for it
  history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${word}`);
  try { localStorage.setItem(KEEP, JSON.stringify(state)); } catch { }
}


/* the svg (core/print-art.js), named for what it says */
const svgOf = (art, { size, over } = {}) => svgOfArt(art, { size, over, label: state.text.trim() });


/* ---------- the page: draw, read back, show what applies ---------- */

let last = null;

function render() {
  const art = artOf(state);
  const { res, words, spacing } = art;
  last = art;
  /* the preview's frame: room for the handles too (a saved file is
     the art's own frame), or, while one's dragged, the frame held
     (grown, never shrunk: below) */
  const h = handles(art);
  const fits = h.box ?? art.box;
  if (held) held = grown(held, fits);
  const box = held ?? fits;
  $("#paper").innerHTML = svgOf({ ...art, box }, { over: h.svg });
  $("#paper").classList.toggle("clear", state.clear);
  drawMini();

  /* reads: what the picture says, decoded as drawn */
  const rb = readBack(res, words, spacing);
  $("#reads").textContent = rb.text || "—";
  const v = $("#verdict");
  v.textContent = !words.length ? "" : rb.ok ? "✓ as typed" : `✗ meant ${rb.want}`;
  v.className = rb.ok ? "ok" : "bad";
  $("#notes").replaceChildren(...rb.notes.map(t => Object.assign(document.createElement("li"), { textContent: t })));
  sync();
  keep();
}

/* every control showing the state, and struck through where it
   doesn't apply to the layout (or marks, or colour) chosen: it stays
   where it is, out of reach */
function sync() {
  document.querySelectorAll(".seg[data-key]").forEach(seg => {
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-checked", String(b.dataset.v === String(state[seg.dataset.key]))));
  });
  document.querySelectorAll("[data-for]").forEach(e => { e.disabled = !e.dataset.for.split(" ").includes(state.kind); });
  document.querySelectorAll("[data-for-marks]").forEach(e => { e.disabled = !e.dataset.forMarks.split(" ").includes(state.marks); });
  document.querySelectorAll("[data-for-by]").forEach(e => { e.disabled = !e.dataset.forBy.split(" ").includes(state.by); });
  document.querySelectorAll("[data-untrue]").forEach(e => { e.disabled = state.true; });
  document.querySelectorAll("[data-opaque]").forEach(e => { e.disabled = state.clear; });
  document.querySelectorAll("[data-line]").forEach(e => { e.disabled = state.line === "off"; });
  document.querySelectorAll("[data-delims]").forEach(e => { e.disabled = !state.delims || ["custom", "binary"].includes(state.marks); });
  document.querySelectorAll("[data-labels]").forEach(e => { e.disabled = !state.labels || !e.dataset.labels.split(" ").includes(state.kind); });
  document.querySelectorAll("input[data-key]").forEach(i => {
    const v = state[i.dataset.key];
    if (i.type === "checkbox") i.checked = !!v;
    /* the letters' colour and the /'s, unset, are the ink's */
    else if (document.activeElement !== i) i.value = ["textInk", "delimInk"].includes(i.dataset.key) && !v ? state.ink : v;
    const o = i.parentElement.querySelector("output");
    if (o) o.textContent = ["weight", "lineW"].includes(i.dataset.key) ? v.toFixed(2) : i.dataset.key === "textSize" ? v.toFixed(1) : ["from", "arc"].includes(i.dataset.key) ? `${v}°` : v;
  });
  document.querySelectorAll(".glyph").forEach(b => {
    const g = state[`g_${b.dataset.glyph}`];
    b.querySelector(".g").textContent = g || "none";
    b.classList.toggle("none", !g);
    b.classList.toggle("armed", armed === b.dataset.glyph);
    b.setAttribute("aria-pressed", String(armed === b.dataset.glyph));
  });
  if ($("#text").value !== state.text) $("#text").value = state.text;
  resetSyncs.forEach(f => f());
}

function set(key, value) { state = { ...state, [key]: value }; render(); }


/* ---------- the arch: a handle at each end ----------
 *
 * Rings and spokes go from a start (from, in degrees clockwise from
 * the top) round an arc (360: the whole circle). On the preview, a
 * radial line from the middle out past the marks at each end, a knob
 * on it: drag one round and that end moves, the other stays put. The
 * faders under layout say the same, for the keyboard. Only the
 * preview has them: the .svg, .png and print don't.
 *
 *         to ○           ○ from
 *             ╲  ▬ ● ▬  ╱
 *          ▬ ● ╲       ╱ ● ▬
 *                 ·                                                   */
const ROUND = ["rings", "spokes"];
let held = null;
let dragging = null;

/*
 * While a knob is dragged the frame holds still, so the picture
 * doesn't rescale under the finger; but the arch it's changing must
 * stay in sight. So the held frame only grows: when the art or a knob
 * goes past it, it takes them in, with a tenth to spare so it isn't
 * growing at every step. Smaller again only on letting go, when it
 * fits itself. (The knob follows the pointer by its angle round the
 * middle, so it still tracks as the frame grows.)
 *
 *   ┌ held ─────────┐        ┌ grown ──────────────┐
 *   │   ▬ ● ▬       │  ──▶   │   ▬ ● ▬   ● ▬ ●     │
 *   │ ●      ○ ─ ─ ─│─ ○     │ ●             ○     │
 *   └───────────────┘        └─────────────────────┘
 */
function grown(was, box) {
  const [x0, y0, w0, h0] = was, [x, y, w, h] = box;
  if (x >= x0 && y >= y0 && x + w <= x0 + w0 && y + h <= y0 + h0) return was;
  const spare = 0.1 * Math.max(w0, h0, w, h);
  const nx0 = Math.min(x0, x - spare), ny0 = Math.min(y0, y - spare);
  const nx1 = Math.max(x0 + w0, x + w + spare), ny1 = Math.max(y0 + h0, y + h + spare);
  return [nx0, ny0, nx1 - nx0, ny1 - ny0];
}

function handles(art) {
  if (!ROUND.includes(state.kind) || !art.res.cells.length) return { svg: "", box: null };
  const reach = Math.max(...art.res.cells.map(c => Math.hypot(...c.mid))) + 2.5;
  const knob = Math.max(art.box[2], art.box[3]) / 45;
  const end = deg => { const a = deg * Math.PI / 180; return [reach * Math.sin(a), -reach * Math.cos(a)].map(x => +x.toFixed(3)); };
  const one = (which, deg) => {
    const [x, y] = end(deg);
    return `<g class="end${dragging === which ? " on" : ""}" data-end="${which}"><line x1="0" y1="0" x2="${x}" y2="${y}"/><circle cx="${x}" cy="${y}" r="${+knob.toFixed(3)}"/></g>`;
  };
  /* the art's frame, grown to take both knobs */
  let [x0, y0, w, h] = art.box, x1 = x0 + w, y1 = y0 + h;
  for (const d of [state.from, state.from + state.arc]) {
    const [x, y] = end(d), m = knob * 2;
    x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m);
  }
  return {
    svg: `<g class="arch" aria-hidden="true">${one("from", state.from)}${one("to", state.from + state.arc)}</g>`,
    box: [x0, y0, x1 - x0, y1 - y0],
  };
}

/* where the pointer is, as an angle round the middle (clockwise from the top) */
function angleAt(e) {
  const svg = $("#paper svg"), m = svg?.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return Math.round(Math.atan2(p.x, -p.y) * 180 / Math.PI);
}

const mod360 = d => ((d % 360) + 360) % 360;
/* an arc from the angle the end's at, followed from what it was by
   the shortest way round: a whole circle nudged on past its start
   stays whole (not 5°), nudged back it's 355° */
const arcNear = (raw, was) => {
  const step = ((raw - was) % 360 + 540) % 360 - 180;
  return Math.min(360, Math.max(10, was + step));
};
/* a start between -180 and 180, so the fader can show it */
const fromNear = d => { const m = mod360(d); return m > 180 ? m - 360 : m; };

$("#paper").addEventListener("pointerdown", e => {
  const g = e.target.closest("[data-end]");
  if (!g || !ROUND.includes(state.kind)) return;
  e.preventDefault();
  dragging = g.dataset.end;
  const vb = $("#paper svg").viewBox.baseVal;
  held = [vb.x, vb.y, vb.width, vb.height];
  $("#paper").setPointerCapture(e.pointerId);
  render();
});
$("#paper").addEventListener("pointermove", e => {
  if (!dragging) return;
  const a = angleAt(e);
  if (a == null) return;
  if (dragging === "to") state = { ...state, arc: arcNear(mod360(a - state.from), state.arc) };
  else {
    const stays = state.from + state.arc;
    const arc = arcNear(mod360(stays - a), state.arc);
    state = { ...state, from: fromNear(stays - arc), arc };
  }
  render();
});
const letGo = () => { if (!dragging) return; dragging = null; held = null; render(); };
$("#paper").addEventListener("pointerup", letGo);
$("#paper").addEventListener("pointercancel", letGo);


/* ---------- custom: press one, then a key ----------
 *
 * The four parts in turn: dot, dash, letter gap, word gap. Pressed,
 * one waits (brass) for a key; the key typed stands for it, and the
 * next waits. A phone has no keys to press, so a hidden field takes
 * the focus and its keyboard comes up; what's typed into it is the
 * glyph (an emoji too, whole). Backspace: none, for a gap. Escape:
 * stop.
 */
const ORDER = ["dot", "dash", "letter", "word"];
let armed = null;
const catcher = Object.assign(document.createElement("input"), { className: "visually-hidden", id: "glyph-in", autocomplete: "off" });
catcher.setAttribute("aria-label", "the key for the part chosen");
document.body.append(catcher);

function arm(part) {
  armed = part;
  sync();
  if (part) { catcher.value = ""; catcher.focus({ preventScroll: true }); }
}

function take(glyph) {
  if (!armed) return;
  const part = armed;
  if (!glyph && (part === "dot" || part === "dash")) return;   // a mark has to be something
  armed = ORDER[ORDER.indexOf(part) + 1] ?? null;
  set(`g_${part}`, glyph);
  if (armed) { catcher.value = ""; catcher.focus({ preventScroll: true }); }
  else { catcher.blur(); document.querySelector(`.glyph[data-glyph="${part}"]`)?.focus(); }
}

/* the last thing typed, whole: an emoji with its joiners is one */
function lastGlyph(s) {
  if (typeof Intl !== "undefined" && Intl.Segmenter) return [...new Intl.Segmenter().segment(s)].at(-1)?.segment ?? "";
  return [...s].at(-1) ?? "";
}

catcher.addEventListener("input", () => { const g = lastGlyph(catcher.value); if (g.trim()) take(g); catcher.value = ""; });
catcher.addEventListener("keydown", e => {
  if (e.key === "Escape") { e.preventDefault(); const was = armed; arm(null); catcher.blur(); document.querySelector(`.glyph[data-glyph="${was}"]`)?.focus(); }
  else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); take(""); }
  else if (e.key === " ") { e.preventDefault(); take(" "); }
});
catcher.addEventListener("blur", () => { setTimeout(() => { if (document.activeElement !== catcher && armed) { armed = null; sync(); } }, 0); });

document.querySelectorAll(".glyph").forEach(b => b.addEventListener("click", () => arm(armed === b.dataset.glyph ? null : b.dataset.glyph)));


/* ---------- the controls ---------- */

document.querySelectorAll(".seg[data-key]").forEach(seg => {
  seg.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.disabled || b.closest("fieldset:disabled")) return;
    set(seg.dataset.key, b.dataset.v);
  });
  /* a radio group: the arrow keys move along it */
  seg.addEventListener("keydown", e => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const bs = [...seg.querySelectorAll("button:not(:disabled)")];
    const i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const next = bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length];
    next.focus();
    set(seg.dataset.key, next.dataset.v);
  });
});
document.querySelectorAll(".seg button").forEach(b => b.setAttribute("role", "radio"));

document.querySelectorAll("input[data-key]").forEach(i => {
  i.addEventListener("input", () => {
    const k = i.dataset.key;
    set(k, i.type === "checkbox" ? i.checked : i.type === "range" ? parseFloat(i.value) : i.value);
  });
});

$("#text").addEventListener("input", e => set("text", e.target.value));

$("#reset").addEventListener("click", () => { state = { ...DEFAULTS, text: state.text }; render(); });

/* each frame's own reset, on its top edge at the right:

     ┌ marks ───────────────── reset ┐
     │ blocks round …                │

   its choices (whatever in it has a data-key; the text's frame, the
   text; the marks', the custom keys too) back as they were to start.
   Wire when they already are; it stays where it is */
document.querySelectorAll(".choices > .frame").forEach(frame => {
  const keys = [...new Set([...frame.querySelectorAll("[data-key]")].map(e => e.dataset.key))];
  if (frame.querySelector("#text")) keys.push("text");
  frame.querySelectorAll(".glyph").forEach(g => keys.push(`g_${g.dataset.glyph}`));
  const name = frame.querySelector(".frame-label").textContent;
  const b = Object.assign(document.createElement("button"), { type: "button", className: "frame-corner undo", textContent: "reset", title: `${name} as it was to start` });
  b.setAttribute("aria-label", `reset ${name}`);
  b.addEventListener("click", () => { state = { ...state, ...Object.fromEntries(keys.map(k => [k, DEFAULTS[k]])) }; render(); });
  frame.append(b);
  resetSyncs.push(() => { b.disabled = keys.every(k => state[k] === DEFAULTS[k]); });
});
resetSyncs.forEach(f => f());


/* ---------- out: svg, png, print, link ---------- */

/* the station's save (js/shared/files.js): a download on the web, the
   share sheet in the app, where a link of our own would go nowhere.
   Loaded when first used, as the station loads it */
async function save(blob, name) {
  const files = await import("../shared/files.js");
  files.save(blob, name);
}

/* a short, file-safe name from the text, as the station's files */
const fileName = ext => {
  const slug = state.text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
  return `dot-dash${slug ? "_" + slug : ""}.${ext}`;
};

$("#save-svg").addEventListener("click", () => {
  save(new Blob([svgOf(last, { size: 1000 })], { type: "image/svg+xml" }), fileName("svg"));
});

$("#save-png").addEventListener("click", async () => {
  const width = +$("#png-w").value;
  const svg = svgOf(last, { size: width });
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  try { await img.decode(); } catch { toast("couldn't draw the png"); return; }
  const c = Object.assign(document.createElement("canvas"), { width, height: img.naturalHeight || Math.round(width * img.height / img.width) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  c.toBlob(b => b && save(b, fileName("png")), "image/png");
});

$("#print").addEventListener("click", () => print());

$("#copy-link").addEventListener("click", async () => {
  keep();
  try { await navigator.clipboard.writeText(link()); toast("link copied"); }
  catch { toast("couldn't copy: the address bar has it"); }
});

/* an old link's # pasted in the bar while the page is open */
addEventListener("hashchange", () => { if (!oldLink()) return; state = load({ hashOnly: true }); render(); });


/*
 * The mini (a phone): the preview is above the choices, so changing
 * one scrolls the picture away just when you'd look at it. While
 * most of it is out of sight, a small copy rides in the corner under
 * the bar (the handles left off: it's to look at); a tap goes back up.
 *
 *   ┌ dot-da.sh / PRINT ──────┐
 *   │ ┌ layout ──────┐ ┌────┐ │
 *   │ │ ( ) lines    │ │ ◎  │ │  ← the mini
 *   │ │ (•) rings    │ └────┘ │
 *   │ │ apart ━━┃━━━         │
 *
 * A side-by-side bench (wider) keeps the preview stuck in sight
 * already, so there's no mini there.
 */
const phone = matchMedia("(max-width: 759.98px)");
let paperAway = false;

function drawMini() {
  const mini = $("#mini");
  mini.hidden = !(phone.matches && paperAway);
  if (mini.hidden) return;
  const svg = $("#paper svg")?.cloneNode(true);
  if (!svg) return mini.replaceChildren();
  svg.querySelector(".arch")?.remove();
  svg.removeAttribute("role");
  svg.setAttribute("aria-hidden", "true");
  mini.replaceChildren(svg);
  mini.classList.toggle("clear", state.clear);
}

/* away: less than a third of it showing below the bar */
new IntersectionObserver(([e]) => { paperAway = e.intersectionRatio < 0.34; drawMini(); },
  { threshold: [0, 0.34, 1], rootMargin: `-${$("header.top")?.offsetHeight ?? 0}px 0px 0px 0px` }).observe($("#paper"));
phone.addEventListener("change", drawMini);
$("#mini").addEventListener("click", () => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("#paper").scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
});

render();

/* for the checks: what's drawn, and what it reads as */
window.__print = { get state() { return state; }, get last() { return last; }, svgOf: () => svgOf(last) };
