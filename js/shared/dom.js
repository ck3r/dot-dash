/*
 * Small DOM helpers, shared by the station's modules.
 *
 *   $(selector)                 the first match, or null
 *   el(tag, className, text)    a new element
 *   icon(name)                  an icon from the sprite in index.html, as markup
 *   toast(msg, {ms, action})    a short note over the message, for a moment
 *                               (action: [label, fn], a button in it)
 *   flash(part, word)           a moment's word over the part tapped
 *   nearest(items, x, y)        the item a held finger is on, or nearest it
 */
/*
 * $ is the page's own: whatever it finds is taken to be what the page
 * put there (an input where an input is asked for), so it's any. The
 * rest say what they take.
 */
/** @type {(s: string) => any} */
export const $ = s => document.querySelector(s);

/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag @param {string} [className] @param {string} [text]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

/*
 * A held menu (the keyboard's fan, the quick lists): the finger
 * slides along it like the scrub bar's playhead, and the item it's
 * on, or nearest (past either end: the end one), is the one picked.
 * A row is read by its columns, so a finger drifting off it up or
 * down still picks along it; a list that wraps, by its rows too.
 *
 *    ┌────┬────┬─────┬────┐
 *    │ off│tone│sound│ …  │     ← nearest the finger: lit
 *    └────┴────┴──▲──┴────┘
 *                 ● the finger, anywhere below
 */
/** @template {Element} E @param {Iterable<E>} items @param {number} x @param {number} y @returns {E | null} */
export function nearest(items, x, y) {
  /** @type {E | null} */
  let best = null;
  let bestD = Infinity;
  for (const i of items) {
    const r = i.getBoundingClientRect();
    const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
    const d = dy * 1e4 + dx;   // the row first, then along it
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** @param {string} name */
export const icon = name => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/*
 * A moment's word over the part tapped ("copied", "soon", "hidden"):
 * one tip for the page, fixed on top of everything, so nothing near
 * the part (the tree, ↵, a scrolled edge) can cover or clip it. The
 * part keeps data-flash while it shows, saying what it said.
 *
 *     3 chars ┌──────┐
 *     3 words │copied│   centred on the part, over its neighbours
 *             └──────┘
 */
/** @param {HTMLElement} part @param {string} word @param {number} [ms] */
export function flash(part, word, ms = 1200) {
  let tip = $("#flash-tip");
  if (!tip) {
    tip = el("span", "flash-tip");
    tip.id = "flash-tip";
    tip.setAttribute("role", "status");
    document.body.append(tip);
  }
  /* on what it holds, not its padding: the Morse count keeps a column
     clear for the ↵, and the middle of that box is off to the right */
  const r = part.getBoundingClientRect(), s = getComputedStyle(part);
  const left = r.left + parseFloat(s.paddingLeft), right = r.right - parseFloat(s.paddingRight);
  tip.textContent = word;
  tip.style.top = `${r.top + r.height / 2}px`;
  tip.hidden = false;
  /* centred on it, but on screen: a key at the edge, a long word */
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.max(half + 4, Math.min(innerWidth - half - 4, (left + right) / 2))}px`;
  part.dataset.flash = word;
  clearTimeout(flashing.timer);
  if (flashing.part && flashing.part !== part) delete flashing.part.dataset.flash;
  flashing.part = part;
  flashing.timer = setTimeout(() => { tip.hidden = true; delete part.dataset.flash; }, ms);
}

/*
 * A short note, in the middle of the message (what's on screen of
 * it): clear of the top bar, and of the brass line a pull at the
 * top of the history runs along.
 *
 *   ┌ message ──────────────┐
 *   │━━━━━━━━               │   the pull's line, still in sight
 *   │      ┌──────────┐     │
 *   │      │  copied  │     │
 *   │      └──────────┘     │
 *   └───────────────────────┘
 */
/* the part flashing now, and the note showing now: each one's timer
   (kept here, not on the functions, so their types can say so) */
/** @type {{ part?: HTMLElement, timer?: ReturnType<typeof setTimeout> }} */
const flashing = {};
/** @type {{ timer?: ReturnType<typeof setTimeout> }} */
const toasting = {};

/** @param {string} msg @param {{ ms?: number, action?: [string, () => void] | null }} [options] */
export function toast(msg, { ms = 1800, action = null } = {}) {
  const t = $("#toast");
  t.textContent = msg;
  /* one thing to do about it (a link's settings: keep) */
  if (action) {
    const [label, act] = action;
    const b = el("button", "toast-act", label);
    b.type = "button";
    b.addEventListener("click", () => { t.hidden = true; act(); });
    t.append(" ", b);
  }
  t.classList.toggle("acts", !!action);
  const field = $(".field")?.getBoundingClientRect();
  if (field) {
    const top = Math.max(field.top, 0), bottom = Math.min(field.bottom, innerHeight);
    t.style.left = `${field.left + field.width / 2}px`;
    t.style.top = `${bottom > top ? (top + bottom) / 2 : innerHeight / 2}px`;
  }
  t.hidden = false;
  /* a wide one (with its button) still on screen, 8px in from either side */
  if (field) {
    const half = t.offsetWidth / 2, x = field.left + field.width / 2;
    t.style.left = `${Math.max(half + 8, Math.min(innerWidth - half - 8, x))}px`;
  }
  clearTimeout(toasting.timer);
  toasting.timer = setTimeout(() => { t.hidden = true; }, ms);
}
