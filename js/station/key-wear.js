/*
 * Wear on the keys themselves (a preference: the profile's "wear"):
 * the polish your finger has worn into dit and dah, drawn faintly on
 * each key under its mark, as the profile draws it beside them.
 *
 *   ┌──────────┐ ┌──────────────┐
 *   │    ░▒    │ │      ▒░      │     the same 12 × 12 grid the
 *   │   ▒▓█▒ • │ │     ▓█▓  ━   │     wear is kept in (shared/wear.js),
 *   │    dit   │ │     dah      │     laid over the whole key, so it
 *   └──────────┘ └──────────────┘     stretches to the key's size now
 *
 * The record says where on the key, not where on the screen, so the
 * keys can be any size (a phone, a tablet, the straight key across
 * both): a thumb's spot low and right stays low and right.
 *
 *   createKeyWear({ wear }) → { draw() }    draw: again, after keying
 *
 * Kept as "dot-dash:wear-keys" ("1": on); the profile says when it
 * changes ("dot-dash:wear-keys", on the document).
 */
import { $ } from "../shared/dom.js";

const KEY = "dot-dash:wear-keys";
const KEYS = { dit: "#pad .key.dit", dah: "#pad .key.dah" };

export const wearOnKeys = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

export function createKeyWear({ wear }) {
  let on = wearOnKeys();
  const canvases = {};
  for (const [name, sel] of Object.entries(KEYS)) {
    const key = $(sel);
    if (!key) continue;
    const canvas = document.createElement("canvas");
    canvas.className = "key-wear";
    canvas.setAttribute("aria-hidden", "true");
    key.prepend(canvas);
    canvases[name] = canvas;
  }

  /* a moment after the last change: keying draws once, not each press */
  let pending = 0;
  function draw() {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      document.body.classList.toggle("wear-keys", on);
      if (!on) return;
      const brass = getComputedStyle(document.documentElement).getPropertyValue("--brass").trim();
      for (const [name, canvas] of Object.entries(canvases)) {
        const key = canvas.parentElement;
        const w = key.clientWidth, h = key.clientHeight;
        if (!w || !h) continue;
        wear.draw(canvas, name, { brass }, { width: w, height: h, outline: false });
      }
    });
  }

  new ResizeObserver(draw).observe($("#pad"));
  document.addEventListener("dot-dash:wear-keys", event => { on = !!event.detail; draw(); });
  /* the press is recorded on its way down; drawn when the finger lifts */
  $("#pad").addEventListener("pointerup", () => { if (on) setTimeout(draw, 50); });
  draw();
  return { draw };
}
