/*
 * The Garmin app as a fēnix 6 would have it (docs/garmin.md, "The
 * buttons"): the app sheet's screens (watch-app.js, copied, and
 * changed here only where the watch's own ways need it), its buttons
 * used as Garmin's own apps use them, not against them. Round, the
 * letters upright (no drawRadialText on Connect IQ 3.4), no touch.
 *
 *   START      the key: a press a dit, held a dah (clean), or hand
 *              timed (straight); in a list, choose
 *   UP         at the station, ⟲ from the top; in a list, up
 *   UP held    the menu (the watch's own onMenu, a second in): at the
 *              station the app's, elsewhere the screen's settings
 *   DOWN       at the station ▷ / ❚❚; in a list, down
 *   BACK       ⌫; playing, stop; elsewhere, back. The message empty,
 *              it leaves the app, as BACK does in any Garmin app
 *   LIGHT      the watch's (its backlight): never the app's
 *
 *   DOWN held  the watch's: phone audio controls, half a second in
 *   BACK held  the watch's: to the watch face, half a second in
 *
 * Found on the wrist (apps/garmin, settings › key test); the sheet
 * shows those three as the watch would, a word and the press gone.
 *
 *   createApp({ watch, screen, options, toggle })
 *     options(): { key, keyboard, wpm, fwpm, pitch, pro, cut, dits,
 *                  dahs, draw, mode, sound, buzz, flash, menus }
 *       key: clean · straight · text
 *       menus: "app" (ours, as the app sheet draws them) or "watch"
 *         (the watch's own, Menu2: menu2 below)
 *     toggle(output): turns sound, buzz or flash on or off
 *     set(name, value): a setting changed on the watch (settings ›)
 *
 *   station        the home: key (or type) a message, send it
 *   └── UP held    history › · add › · saved › · beacon · clear ·
 *                  ref › · practice › · game · settings ›
 *
 * Every screen is as the app sheet's, { render, press, tap? }; the
 * buttons it's pressed with are the sheet's (up, down, start, back),
 * which press() below makes of the watch's (route).
 */
import { DECODE, ENCODE, codeOf, namesOf } from "/js/core/morse.js";
import { timing as timesAt, createKeyer as coreKeyer } from "/js/core/keyer.js";
import { timeline } from "/js/shared/playback.js";
import { STROKES, createLetter } from "/js/core/strokes.js";
import { STRESS, spokenOf, syllablesOf, layStair } from "/js/core/stair.js";
import { createStrikes } from "/js/game/strikes.js";
import { drawGrid } from "../shared/grid-tree.js";

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const CHARS = [...LETTERS, ..."1234567890"];
const NS = "http://www.w3.org/2000/svg";
const html = (tag, attrs = {}, text) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};
const marksOf = code => [...code].map(m => `<i class="${m === "." ? "dot" : "dash"}"></i>`).join("");

export function createApp({ watch, screen, options: sheet, toggle = () => { }, set = () => { } }) {
  /* what this watch decides, whatever the sheet says: no touch, round,
     the letters upright, and one key (START), so every key but text's
     is the straight key's one pad */
  const options = () => { const o = sheet(); return { ...o, touch: false, square: false, upright: true, straight: o.key !== "text" }; };
  const unit = () => 1200 / options().wpm;
  /* the gaps: a letter's and a word's, Farnsworth-stretched when the
     overall speed is set under the letters' (core/keyer.js) */
  const times = () => { const o = options(); return timesAt(o.wpm, Math.min(o.fwpm ?? o.wpm, o.wpm)); };
  /* how the marks read: prosigns, cut numbers (core/morse.js READINGS) */
  const reading = () => ({ pro: !!options().pro, cut: !!options().cut });

  /* ---------- the outputs: sound, the buzz, the screen lit ---------- */
  let ctx = null, osc = null, gain = null, onOut = null;
  function out(down) {
    const o = options();
    onOut?.(down);
    if (o.sound || gain) {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        osc = ctx.createOscillator();
        gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain).connect(ctx.destination);
        osc.start();
      }
      ctx.resume?.();
      /* the pitch, as set: the tone's only choice on a watch */
      osc.frequency.value = o.pitch ?? 600;
      gain.gain.setTargetAtTime(down && o.sound ? 0.18 : 0, ctx.currentTime, 0.004);
    }
    watch.classList.toggle("buzz", down && o.buzz);
    screen.classList.toggle("lit", down && o.flash);
  }

  /* The rings are full: two short buzzes, whatever the outputs say
     (it's the watch speaking, not the message), and a word on the
     screen for a moment. The key stays open till ⌫ makes room

        ≋ ≋     full · ⌫ makes room                                  */
  let fullAt = -Infinity;
  const FULL_MS = 1600;
  function full() {
    fullAt = performance.now();
    const buzz = on => watch.classList.toggle("buzz", on);
    [[0, true], [80, false], [160, true], [240, false]].forEach(([t, on]) => setTimeout(() => buzz(on), t));
    draw();
    setTimeout(draw, FULL_MS);
  }
  const isFull = () => performance.now() - fullAt < FULL_MS;

  /* a message sent: each mark keyed at its time; onMark as each starts */
  let sending = [];
  function stop() { sending.forEach(clearTimeout); sending = []; out(false); }
  /* from: ms in, to go on from a pause (the marks before it left out) */
  function send(words, { onMark, onMarkEnd, onEnd, from = 0 } = {}) {
    stop();
    const t = times();
    const { marks, letters, duration } = timeline(words, { unit: t.unit, letter: t.letter, word: t.word });
    marks.forEach((m, i) => m.start >= from && sending.push(
      setTimeout(() => { out(true); onMark?.(m, i); }, m.start - from),
      setTimeout(() => { out(false); onMarkEnd?.(m, i, letters[m.letter].last === i); }, m.end - from)));
    sending.push(setTimeout(() => onEnd?.(), duration - from + 10));
    return { marks, letters, duration };
  }

  /*
   * ---------- the key: START, as the settings say ----------
   *
   *   clean      the default: a press is a dit, held past two units a
   *              dah, each sent whole at its length, however long the
   *              press (an electronic key's kind, for a watch button
   *              that's no straight key):
   *
   *                 press ─┐  let go before 2u → ▪ (1u), at once
   *                        └─ still held at 2u → ▬ (3u), at once
   *
   *   straight   hand timed: the mark as long as START is held, how
   *              long deciding . or - (core/keyer.js)
   *   text       no key: UP and DOWN move round a keyboard
   *              (keyboardOf), START puts the letter on; practice keys
   *              clean
   *
   * The paddles, tap and the bug (the app sheet's) need two keys, and
   * this watch has one it can hold (docs/garmin.md, "The buttons").
   * Each is pressed here as the sheet's "down": press() makes START
   * that on a screen that keys
   */
  const KEYS_ = ["clean", "straight", "text"];
  const keyName = k => k;
  const keyOf = () => KEYS_.includes(options().key) ? options().key : "clean";
  function createKeyer({ onMark, onLetter, onWord, onTrain }) {
    let code = "";
    const letter = () => { if (code) { const c = code; code = ""; onLetter(c); } };
    const k = coreKeyer({
      mark: m => { code += m; onMark(code); },
      gap: kind => kind === "letter" ? letter() : onWord(),
      signal: out,
      train: e => onTrain?.(e),
      timing: times,
    });
    /* clean: the press's start, the dah waiting for it, the mark
       sounding's end, and the gaps after it (a press cancels those) */
    let pressAt = 0, dahTimer = 0, offTimer = 0, gaps = [];
    function whole(m) {
      const t = times(), len = (m === "." ? 1 : 3) * t.unit;
      clearTimeout(offTimer);
      out(true);
      code += m; onMark(code);
      offTimer = setTimeout(() => out(false), len);
      gaps = [setTimeout(letter, len + t.letterAt), setTimeout(onWord, len + t.wordAt)];
    }
    function cleanKey(down) {
      if (down) {
        gaps.forEach(clearTimeout); gaps = [];
        pressAt = performance.now();
        dahTimer = setTimeout(() => { pressAt = 0; whole("-"); }, times().dahAt);
        return;
      }
      if (!pressAt) return;
      clearTimeout(dahTimer); pressAt = 0;
      whole(".");
    }
    return {
      /* a button: true if it was the key's, which is "down" alone */
      press(button, down) {
        if (button !== "down") return false;
        const mode = keyOf() === "straight" ? "straight" : "clean";
        if (mode === "clean") { cleanKey(down); return true; }
        if (k.mode !== mode) k.setMode(mode);
        k[down ? "down" : "up"]("-");
        return true;
      },
      tap() { },
      reset() {
        k.reset(); code = "";
        clearTimeout(dahTimer); clearTimeout(offTimer); gaps.forEach(clearTimeout); gaps = []; pressAt = 0;
        out(false);
      },
    };
  }

  /* The keys beside their buttons, on a screen that keys: the dit by
     UP, the dah by DOWN, at the screen's edge where the buttons are;
     or, a straight key, the key by DOWN. Lit while held

        LIGHT ┐          ┌ START
           ▪  UP
           ▬  DOWN  (○ the straight key)                    */
  const EDGE = { light: -60, up: -90, down: -120, start: 60 };
  const atEdge = (g, button, r = 106) => {
    const a = EDGE[button] * Math.PI / 180;
    /* on a square, out along the same line to the square's side, so a
       mark stays by its button (which the sheet puts there too) */
    const k = options().square ? r / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) : r;
    g.style.left = `${120 + k * Math.sin(a)}px`;
    g.style.top = `${120 - k * Math.cos(a)}px`;
    return g;
  };
  /* The key, the station's own, at the foot of any screen that keys:
     the same place, the same size, the same marks, so a key is where
     it always is (the station's PAD_TOP, its dit and dah). Inside a
     border, not over it: within the practice ring (r), and a screen's
     own line for its top edge if it has one (the game's ground). The
     text key has no keyboard here, so it's paddles (createKeyer)

        ─────────┬─────────        the strip's foot, or the ground
             ●   │   ▬
          ╲______│______╱          to the edge, or the ring        */
  function keyPads(el, { straight = options().straight, r = 120, rule = true } = {}) {
    const look = lookOf(options()), top = PAD_TOP, x0 = edgeX(top, r);
    let body = rule ? `<path class="rule" d="M${f(x0)} ${top - 2}H${f(240 - x0)}"/>` : "";
    if (straight) body += `<path class="pad whole" data-b="down" d="${padWhole(top, r)}"/>`;
    else body += `<path class="rule" d="M120 166V221"/>`;
    const dit = marksSvg(".", 9, 9, flat(73.5, 190), look, { base: "km" });
    const dah = marksSvg("-", 6, 6, flat(152, 190), look, { base: "km" });
    body += `<g class="zone dot"${straight ? "" : ' data-b="up"'}>${straight ? "" : `<path class="pad" d="${padPath(-1, top, r)}"/>`}${dit}</g>`;
    body += `<g class="zone dash"${straight ? "" : ' data-b="down"'}>${straight ? "" : `<path class="pad" d="${padPath(1, top, r)}"/>`}${dah}</g>`;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("class", `keys ${lookClass(look)}`);
    svg.innerHTML = body;
    el.append(svg);
  }

  /* What a screen's other buttons do, said beside them, not in a line
     of hints: ⌫ by LIGHT, ⚙ by START (its menu), + by START where it
     puts a letter on. On a touch watch each is also where to tap for
     it, so a button and its place on the screen are one thing

        ⌫ LIGHT ┐          ┌ START ⚙
                ( screen )                                      */
  function edgeLabels(el, labels) {
    for (const [button, glyph] of Object.entries(labels)) {
      if (glyph) el.append(atEdge(html("b", { class: "edge label", "data-b": button, "aria-label": button }, glyph), button, 100));
    }
  }
  /* a tap on one of them is its button, pressed and let go */
  function tapLabel(event, down) {
    const b = event.target.closest?.(".edge.label[data-b], .spot[data-b]");
    if (!b) return false;
    press(b.dataset.button ?? b.dataset.b, down);
    return true;
  }

  /* The outputs, as the station's tray has them: sound, the lamp, the
     buzz, each lit while on. At the station's foot; a tap there (on a
     touch watch) turns one on or off, as the station's menu does

            ♪   ☼   ≋                                          */
  const OUTPUTS = [["sound", "♪"], ["flash", "☼"], ["buzz", "≋"]];
  function tray(el, where = "") {
    const t = html("div", { class: `tray ${where}` });
    for (const [name, glyph] of OUTPUTS) t.append(icon(html("span", { class: options()[name] ? "on" : "", "data-o": name }), glyph));
    el.append(t);
  }

  /* The strip's icons, drawn rather than set in type: a font's ☼ is
     half the size of its ♪, and its ■ sits on the baseline, so in type
     they'd never line up. Each here fills the same 12 square, centred
     on 0 0, so the row shares one midline

        ⚙  ▷  │  ♪  ☼  ≋          all 12 high, all on one line   */
  const ICONS = {
    "⚙": '<circle r="4.6" fill="none" stroke-width="2.2" stroke-linecap="butt" stroke-dasharray="1.8 1.81"/><circle r="3" fill="none" stroke-width="1.4"/>',
    "▷": '<path d="M-3.6-5.2 5 0-3.6 5.2Z" fill="none" stroke-linejoin="round"/>',
    "■": '<rect x="-4.4" y="-4.4" width="8.8" height="8.8" rx=".6" stroke="none"/>',
    "❚❚": '<rect x="-4.2" y="-4.6" width="3" height="9.2" rx=".5" stroke="none"/><rect x="1.2" y="-4.6" width="3" height="9.2" rx=".5" stroke="none"/>',
    "♪": '<ellipse cx="-1.8" cy="3.6" rx="2.4" ry="1.9" stroke="none" transform="rotate(-20 -1.8 3.6)"/><path d="M.4 3.2V-5.6l4 2.4" fill="none"/>',
    "☼": '<circle r="2.4" stroke="none"/><path d="M0-4V-6M0 4V6M-4 0H-6M4 0H6M-2.8-2.8-4.2-4.2M2.8 2.8 4.2 4.2M2.8-2.8 4.2-4.2M-2.8 2.8-4.2 4.2" fill="none"/>',
    "≋": '<path d="M-6-3.6q1.5-1.8 3 0t3 0 3 0 3 0M-6 0q1.5-1.8 3 0t3 0 3 0 3 0M-6 3.6q1.5-1.8 3 0t3 0 3 0 3 0" fill="none"/>',
    /* a list's arrows: a chevron each, up and down */
    "⌃": '<path d="M-3.6 1.8 0-1.8 3.6 1.8" fill="none" stroke-width="1.6" stroke-linejoin="round"/>',
    "⌄": '<path d="M-3.6-1.8 0 1.8 3.6-1.8" fill="none" stroke-width="1.6" stroke-linejoin="round"/>',
  };
  function icon(host, glyph) {
    host.dataset.i = glyph;
    host.innerHTML = `<svg viewBox="-6 -6 12 12" width="12" height="12" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linecap="round">${ICONS[glyph]}</svg>`;
    return host;
  }

  /* What's been learned, round the edge as the border face lays its
     cells: a cell to a letter in the learning order, from twelve,
     clockwise; faint until first got right, graphite on the way, paper
     once got right three times, the one being practised brass. Both
     practices count into it

          ━━ ━━ ━━ ── ── ··          E T I learned, A on its way */
  const known = {};
  const learned = ch => known[ch] = (known[ch] ?? 0) + 1;
  function progressRing(now) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("class", "ring");
    const n = ORDER.length, r = 114, step = 2 * Math.PI / n, gap = 0.035;
    const at = a => `${(120 + r * Math.sin(a)).toFixed(2)} ${(120 - r * Math.cos(a)).toFixed(2)}`;
    svg.innerHTML = ORDER.map((ch, i) => {
      const k = known[ch] ?? 0, state = ch === now ? "now" : k >= 3 ? "known" : k ? "seen" : "";
      return `<path class="${state}" data-ch="${ch}" d="M${at(i * step + gap)} A${r} ${r} 0 0 1 ${at((i + 1) * step - gap)}"/>`;
    }).join("");
    return svg;
  }

  /* ---------- the screens ---------- */
  const stack = [], held = new Set();
  const top = () => stack.at(-1);
  /* a screen another's opened over is told (the game pauses), and
     told again when it's back on top */
  const open = s => { stop(); top()?.cover?.(); stack.push(s); s.enter?.(); draw(); };
  const leave = () => { stop(); top().leave?.(); if (stack.length > 1) { stack.pop(); top().uncover?.(); } draw(); };
  function draw() {
    screen.replaceChildren();
    screen.dataset.screen = top().name;
    top().render(screen);
    if (performance.now() < tipUntil) screen.append(html("div", { class: "tip" }, tipText));
    /* a button held lights what it is on the screen, redrawn or not */
    for (const b of held) screen.querySelectorAll(`[data-b="${b}"]`).forEach(e => e.classList.add("down"));
    for (const b of watch.querySelectorAll("[data-button].down")) screen.querySelectorAll(`[data-hw="${b.dataset.button}"]`).forEach(e => e.classList.add("down"));
  }

  /* A word in the middle of the screen for a moment, over whatever's
     there: what START did (▷ play, ❚❚ paused), saved, the time */
  let tipText = "", tipUntil = 0, tipTimer = 0;
  function tip(text, ms = 1000) {
    tipText = text; tipUntil = performance.now() + ms;
    clearTimeout(tipTimer); tipTimer = setTimeout(draw, ms + 20);
    draw();
  }

  /* The chosen one, rung round the edge in its marks: over the top
     and down both sides, centred at twelve, clear of the chin. The
     marks the station's, in the shapes chosen (style ›), so the ring
     is style's sample too; a long one's marks shrink to fit, and one
     too long for even the smallest isn't rung

              ▬ ▪ ▪ ▪  ▬               S T A …, from twelve out
          ▪                 ▬
        ▬                     ▪
                ( the list )
        ▪                     ▬
            ╲___ chin ___╱                                         */
  const RING = { r: 112, span: 280, most: 8, least: 2.2 };
  function morseRing(text) {
    const words = codesOf(String(text ?? "").toUpperCase());
    if (!words.length) return null;
    /* its length in units: marks and their gaps, 3 between letters, 7
       between words */
    const units = words.reduce((s, w, i) => s + (i ? 7 : 0) + w.reduce((t, c, j) => t + (j ? 3 : 0) + widthOf(c, 1), 0), 0);
    const room = RING.r * RING.span * Math.PI / 180;
    const u = Math.min(RING.most, room / units);
    if (u < RING.least) return null;
    const T = Math.min(5, Math.max(3, u)), look = lookOf(options());
    /* along the ring from s px past twelve (clockwise), y outward */
    const round = s0 => (x, y) => {
      const a = (s0 + x) / RING.r;
      return { x: 120 + (RING.r + y) * Math.sin(a), y: 120 - (RING.r + y) * Math.cos(a), deg: a * 180 / Math.PI };
    };
    let s = -units * u / 2, body = "";
    words.forEach((w, i) => {
      if (i) s += 7 * u;
      w.forEach((code, j) => {
        if (j) s += 3 * u;
        body += marksSvg(code, u, T, round(s), look);
        s += widthOf(code, u);
      });
    });
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("class", `morse-ring ${lookClass(look)}`);
    svg.innerHTML = body;
    return svg;
  }

  /* The chin: the station's tab, at the foot of a list. The switch
     (the logo) on its top line, shutting while START is down; the
     outputs under it, each lit while on. On a touch watch a tap on an
     output turns it on or off, and on the switch peeks at the time

              ───o╱   ───            the switch: START shuts it
             ╱   ♪  ☼  ≋  ╲          the outputs                    */
  const CHIN = { top: 200, slope: 8 / 25, tab: [79, 159] };
  function chin(el) {
    const { top, slope, tab: [b, c] } = CHIN, drop = 240 - top;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 240 240");
    svg.setAttribute("class", "chin");
    svg.style.setProperty("--pivot", `${SW.x}px ${top}px`);
    svg.innerHTML = `<path class="rule" d="M${f(b - drop * slope)} 240L${b} ${top}H${SW.x - SW.r}M${SW.x + SW.r + SW.len} ${top}H${c}L${f(c + drop * slope)} 240"/>`
      + `<g class="switch" data-b="start"><circle class="hit" cx="${SW.x + 6}" cy="${top - 3}" r="13"/><circle cx="${SW.x}" cy="${top}" r="${SW.r}"/><rect class="lever" x="${SW.x + SW.r - 0.2}" y="${top - 1.6}" width="${SW.len + 0.4}" height="3.2" rx="1.6"/></g>`;
    el.append(svg);
    tray(el, "chin");
  }

  /* The arrows by the chosen one: ⌃ UP, ⌄ DOWN, as the buttons sit
     (UP over DOWN on the left), brass while held and for a moment
     after a step, so the list says which way it went. On a touch watch
     each is its button: a tap steps the list */
  const WENT = 600;
  function arrows(el, word, went) {
    const x = Math.max(22, word.offsetLeft - 12), y = word.offsetTop + word.offsetHeight / 2;
    for (const [btn, glyph, dy] of [["up", "⌃", -6], ["down", "⌄", 6]]) {
      const a = icon(html("b", { class: `spot arrow${went === btn ? " went" : ""}`, "data-b": btn, "aria-label": btn }), glyph);
      a.style.left = `${f(x)}px`; a.style.top = `${f(y + dy)}px`;
      el.append(a);
    }
  }

  /* a list, as Garmin's are: the chosen one large in the middle, its
     neighbours smaller above and below, wrapping round (the last above
     the first), up to two each side; the list's own name rung round
     the edge in Morse (DOT-DA.SH, SETTINGS), still while the list
     steps, so only the list moves; the arrows by the chosen one, the
     chin under. Where the chosen one is a word to put on (add's), it's
     rung instead, as it'd go out (ring).
     A list that remembers (the settings) opens where it was last left,
     for as long as the app's open; the menus don't, so LIGHT, UP,
     START is always clear.

     START chooses as it comes up, not down, so the switch is seen to
     shut first; and only a START that went down here, so the one that
     opened this list doesn't choose in it too */
  /*
   * A list as the watch's own menus draw it (Menu2), the sheet's menus
   * · the watch's: what the real app's settings look like, for it uses
   * Menu2 (apps/garmin, SettingsMenu.mc), and what any list could be
   * if drawing our own isn't worth it. The watch's font, a title over a
   * rule, three rows, the chosen one between rules in the middle, each
   * a label over its sublabel (what it's set to); on and off a switch;
   * a bar at the right edge for where in the list. No ring, no arrows,
   * no sample under it: Menu2 has none of those
   *
   *              settings
   *          ───────────────
   *            farns              ← grey
   *          ═══════════════
   *            pitch
   *            600 Hz             ← the chosen, large
   *          ═══════════════
   *            sound    (●○)      ← grey
   */
  function menu2(el, title, items, at) {
    const m = html("div", { class: "menu2" });
    m.append(html("div", { class: "m2-title" }, title));
    const n = items.length;
    for (const d of [-1, 0, 1]) {
      if (n < 2 && d) continue;
      const item = items[(at + d + n) % n];
      /* "pitch · 600 ›": the label and its sublabel; › is ours */
      const [label, sub = ""] = item.label.replace(/ ›$/, "").split(" · ");
      const row = html("div", { class: `m2-row ${d < 0 ? "prev" : d > 0 ? "next" : "chosen"}${item.off ? " off" : ""}` });
      row.append(html("span", { class: "m2-label" }, label));
      if (sub === "on" || sub === "off") row.append(html("span", { class: `m2-toggle ${sub}`, "aria-label": sub }));
      else if (sub) row.append(html("span", { class: "m2-sub" }, sub));
      m.append(row);
    }
    if (n > 1) {
      const bar = html("div", { class: "m2-bar" });
      bar.style.setProperty("--at", at / (n - 1));
      bar.style.setProperty("--of", 1 / n);
      m.append(bar);
    }
    el.append(m);
  }
  const places = new Map();
  function listScreen({ name, title, items, choose, detail, tape = false, start = 0, remember = false, place = `${name}/${title}`, ring = () => title }) {
    let at = remember ? Math.min(places.get(place) ?? start, items.length - 1) : start;
    let armed = false, went = null, wentAt = 0, tapped = null;
    const moved = dir => { if (remember) places.set(place, at); went = dir; wentAt = performance.now(); };
    /* START on a grey one does nothing but say why it's grey */
    const pick = () => { const item = items[at]; if (!item.off) choose(item); else if (item.why) tip(item.why); };
    return {
      name,
      render(el) {
        if (options().menus === "watch") return menu2(el, title, items, at);
        el.append(html("div", { class: "title" }, title));
        const list = html("ol", { class: `list${tape ? " tape" : ""}` });
        const n = items.length, shown = Math.min(n, 5), first = -Math.floor((shown - 1) / 2);
        let chosen;
        for (let d = first; d < first + shown; d++) {
          const k = (at + d + n) % n, item = items[k];
          const li = html("li", { class: `${k === at ? "chosen" : ""}${item.off ? " off" : ""}${item.quiet ? " quiet" : ""}`, "data-i": k });
          if (item.group) li.append(html("span", { class: "group" }, item.group));
          li.append(html("span", {}, item.label));
          list.append(li);
          /* the chosen one large, but inside the ring with its arrows
             beside it: a long one (key · iambic b ›) set smaller, a
             mono letter being 0.6 of its size, 160 across at most */
          if (k === at) { chosen = li; if (!tape) li.style.fontSize = `${f(Math.min(20, 160 / 0.6 / item.label.length))}px`; }
        }
        el.append(list);
        const more = detail?.(items[at]);
        if (more) el.append(more);
        const rung = ring && morseRing(ring(items[at]));
        if (rung) el.append(rung);
        if (n > 1) arrows(el, chosen.lastChild, performance.now() - wentAt < WENT ? went : null);
        chin(el);
      },
      press(button, down) {
        if (button === "start") {
          if (down) armed = true;
          else if (armed) { armed = false; pick(); draw(); }
          return true;
        }
        if (!down) return button === "up" || button === "down";
        if (button === "up") at = (at + items.length - 1) % items.length;
        else if (button === "down") at = (at + 1) % items.length;
        else return false;
        moved(button);
        draw();
        return true;
      },
      /* a tap: an arrow is its button, an output turns, the switch
         peeks at the time; on a row, the chosen one is START, another
         is chosen */
      tap(event, down) {
        /* an arrow: the screen holds the pointer, so its letting go
           lands on the screen, not the arrow; it's let go by name */
        const a = event.target.closest?.(".spot[data-b]");
        if (down && a) { tapped = a.dataset.b; press(tapped, true); return; }
        if (!down && tapped) { press(tapped, false); tapped = null; return; }
        if (!down) return;
        const o = event.target.closest?.("[data-o]");
        if (o) { toggle(o.dataset.o); draw(); return; }
        if (event.target.closest?.(".chin .switch")) { tip(clock(":"), 1000); return; }
        const li = event.target.closest?.("li[data-i]");
        if (!li) return;
        const k = +li.dataset.i, n = items.length;
        if (k === at) pick();
        else { const dir = k === (at + n - 1) % n ? "up" : "down"; at = k; moved(dir); draw(); }
      },
    };
  }

  /* Tree: the grid tree of the letters. UP steps a dot, DOWN a dash,
     START sounds where you are, BACK steps back up (at the root, it
     leaves); a tap on a letter goes there and sounds it */
  function treeScreen() {
    let path = "";
    const codes = LETTERS.map(ch => ENCODE[ch]);
    const labels = Object.fromEntries(LETTERS.map(ch => [ENCODE[ch], ch]));
    const sound = () => { if (path) send([[path]]); };
    return {
      name: "tree",
      render(el) {
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 240 240");
        svg.setAttribute("class", "grid");
        el.append(svg);
        /* all of it over the key, and centred: the root up over the
           top row, the halves closed in under it (E and T either
           side), so H, out at the end, stays on the round */
        drawGrid(svg, { codes, labels, path, top: 46, sx: 23, sy: 17, rootUp: 26, rootR: 6, pull: 0.5 });
        const big = html("div", { class: "walked" }, path ? DECODE[path] ?? "" : "");
        const m = html("div", { class: "marks walked-marks" });
        m.innerHTML = marksOf(path);
        el.append(big, m);
        keyPads(el, { straight: false });
      },
      press(button, down) {
        if (!down) return ["up", "down", "start", "back"].includes(button);
        if (button === "up" || button === "down") {
          const next = path + (button === "up" ? "." : "-");
          if (codes.some(c => c.startsWith(next))) { path = next; sound(); draw(); }
          return true;
        }
        if (button === "start") { sound(); return true; }
        if (button === "back" && path) { path = path.slice(0, -1); draw(); return true; }
        return false;
      },
      tap(event, down) {
        const place = event.target.closest("[data-code]");
        if (!down || !place) return;
        path = place.dataset.code;
        sound();
        draw();
      },
    };
  }

  /* Reference: a character to a screen, one column down the middle,
     as the round has room for: the character drawn by its strokes as
     they sound, its marks under it, its name as a stair under them.
     UP and DOWN through them, START plays it again

              reference
                ╱╲
               ╱──╲          drawn as it sounds
              ▪ ▬            its marks
               A
                L            its name, a stair
                 F
                  A                                           */
  function referenceScreen(start = 0) {
    let at = start, letter = null, frame = 0, keying = "";
    /* key a character, and it's the one shown (and played); the marks
       keyed so far in the title's place while keying */
    const keyer = createKeyer({
      onMark: code => { keying = code; draw(); },
      onLetter: code => {
        keying = "";
        const i = CHARS.indexOf(DECODE[code]);
        if (i >= 0) { at = i; draw(); play(); }
        else { tip(`${code} · not one`); draw(); }
      },
      onWord: () => { },
    });
    function play() {
      cancelAnimationFrame(frame);
      const ch = CHARS[at], code = ENCODE[ch];
      const { duration } = send([[code]], {
        onMark: (m, i) => screen.querySelectorAll(".marks i").forEach((e, j) => e.classList.toggle("now", j === i)),
        onEnd: () => screen.querySelectorAll(".marks i").forEach(e => e.classList.remove("now")),
      });
      const t0 = performance.now();
      const step = () => {
        const t = performance.now() - t0;
        letter?.at(Math.min(t, duration));
        if (t < duration) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }
    return {
      name: "reference",
      enter: () => setTimeout(play, 300),
      leave: () => { cancelAnimationFrame(frame); keyer.reset(); },
      cover: () => keyer.reset(),
      render(el) {
        const ch = CHARS[at], code = ENCODE[ch], u = unit();
        if (keying) { const t = html("div", { class: "title marks" }); t.innerHTML = marksOf(keying); el.append(t); }
        else el.append(html("div", { class: "title" }, "reference"));
        const { marks: timed, duration } = timeline([[code]], { unit: u, letter: 3 * u, word: 7 * u });
        letter = STROKES[ch] ? createLetter(STROKES[ch], timed) : null;
        const pic = html("div", { class: "pic" });
        if (letter) { pic.append(letter.el); letter.at(duration); }
        else pic.append(html("span", { class: "char" }, ch));
        const marks = html("div", { class: "marks big" });
        marks.innerHTML = marksOf(code);
        const spoken = spokenOf(ch);
        const stair = html("div", { class: "stair small", "aria-label": spoken ?? ch });
        if (spoken) layStair(stair, syllablesOf(ch, spoken), STRESS[ch]);
        const column = html("div", { class: "column" });
        column.append(pic, marks, stair);
        el.append(column);
        keyPads(el);
      },
      press(button, down) {
        if (button === "start") { if (down) play(); return true; }
        if (down && (button === "up" || button === "down")) { stop(); cancelAnimationFrame(frame); }
        return keyer.press(button, down);
      },
      tap(event, down) { keyer.tap(event, down); },
    };
  }

  /* Learn: a character shown, keyed back, judged at the letter's gap:
     right, the next; wrong, its marks shown and sounded, and again */
  /* The order the letters are learned in, practice's choice (and the
     ring's order round the edge):
       Koch     the Koch method's, as LCWO teaches it (the reference's
                KOCH in js/ref/main.js, its letters)
       A to Z   the alphabet's
       tree     the tree's, a level at a time: shortest first          */
  const ORDERS = [
    ["Koch", "KMURESNAPTLWIJZFOYVGQHBCDX"],
    ["A to Z", LETTERS.join("")],
    ["tree", "ETIANMSURWDKGOHVFLPJBXCYZQ"],
  ].map(([name, order]) => ({ name, order: [...order] }));
  let orderAt = 0, ORDER = ORDERS[0].order;
  const setOrder = k => { orderAt = k; ORDER = ORDERS[k].order; };
  function learnScreen() {
    let at = 0, marks = "", verdict = "", streak = 0;
    const keyer = createKeyer({
      onMark: code => { marks = code; verdict = ""; draw(); },
      onLetter: code => {
        const want = ENCODE[ORDER[at]];
        if (code === want) { learned(ORDER[at]); verdict = "right"; streak++; at = (at + 1) % ORDER.length; setTimeout(() => { verdict = ""; marks = ""; draw(); }, 700); }
        else { verdict = "wrong"; streak = 0; setTimeout(() => send([[want]]), 300); }
        draw();
      },
      onWord: () => { },
    });
    return {
      name: "learn",
      leave: () => keyer.reset(),
      cover: () => keyer.reset(),
      render(el) {
        const ch = ORDER[at];
        el.append(html("div", { class: "title" }, `send · ${streak} in a row`));
        el.append(html("div", { class: "target" }, ch));
        const stair = html("div", { class: "stair small" });
        layStair(stair, syllablesOf(ch, spokenOf(ch)), STRESS[ch]);
        el.append(stair);
        const m = html("div", { class: `marks big ${verdict}` });
        m.innerHTML = verdict === "wrong" ? marksOf(ENCODE[ch]) : marksOf(marks);
        el.append(m);
        el.append(html("div", { class: "hint" }, verdict === "right" ? "right" : verdict === "wrong" ? `it's ${ch}: again` : "key it · START hears it"));
        keyPads(el, { r: 110 });
        el.append(progressRing(ch));
      },
      press(button, down) {
        if (button === "start") { if (down) send([[ENCODE[ORDER[at]]]]); return true; }
        return keyer.press(button, down);
      },
      tap(event, down) { keyer.tap(event, down); },
    };
  }

  /* ================= station: write, then send ================= */

  /*
   * One screen that keys, after the owner's sketch: the message in four
   * half rings over the top, read from the outside in, each line
   * centred on its ring, each letter under its marks (or the marks
   * alone, or the letters alone: the menu's show). Across the middle a
   * strip: ⚙ and ▷ on the left (LIGHT, START), the outputs in a tab
   * under the switch (the logo, keying as the key does), and on the
   * right the letter being keyed, or being sent, large. Under it, the
   * key: the dit on the left, the dah on the right; a straight key, the
   * whole of it, with a timing bar round the foot.
   *
   *          ╭── ▬▪▬ ▪▬▬▬▬ ▪▬ ▬▪▪▪ ▬▪▬▪ ──╮
   *        ╭─     K    1    A   B    C    ─╮      outside in
   *       ╭─   ...                          ─╮
   *     ─ ─ ─ ─ ─ ┌────(o/────┐ ─ ─ ─ ─ ─ ─
   *       ⚙   ▷   │ ♪  ☼  ≋  │     ▬▪   N         the strip
   *     ─────────┘            └─────────────
   *             ●        │        ▬               the key
   *          ╰──────┼──────┼──────────╯           a straight key's timing bar
   *
   * The rings grow as the message does: a short one is one ring, its
   * marks and letters large; as it grows the marks shrink and rings
   * are added inward, at most four (a word, SOS, reads from arm's
   * length; a long over still fits). The whole message is always on
   * them: full at the smallest size, nothing more goes on (roomFor,
   * full), and show only leaves the marks or the letters out.
   *
   * The buttons: LIGHT ⚙ (the menu), START ▷ (play; again, pause;
   * again, on; held, a beacon), BACK ⌫ (a press takes the last letter
   * off, or, playing, plays from the top; held, it leaves, after
   * saying so). Paddles: UP the dit, DOWN the dah. A straight key:
   * DOWN, and UP is ⌫ too. Key · text: UP and DOWN move round a
   * keyboard, START puts its letter on (held, plays). Every one lights what it is on the screen
   * while held, and on a touch watch a tap there is that button.
   */
  let draft = "", show = "both";
  const SHOWS = ["both", "morse", "text"];
  /* the most a message holds: a long over, about four rings' worth */
  const CAP = 80;
  const draftLine = () => html("div", { class: "draft" }, draft.slice(-14) || "nothing yet");
  /* put text on, a space before it, if the rings have room for it all;
     if not, nothing goes on and the watch says so (full) */
  const add = text => {
    const next = (draft && !draft.endsWith(" ") ? draft + " " : draft) + text;
    if (roomFor(next)) { draft = next; return true; }
    full();
    return false;
  };

  /* the rings: out to in from the outer one, round a centre just over
     the strip, their ends lifted a little off it. At size k the Morse
     unit along them is U·k, the letters 7·k, the rings STEP·k apart,
     as many as reach no closer than INNER to the switch:

        k 1     four rings, 104 86 68 50      (the most a message holds)
        k 1.6   two, 104 75                   k 2.4  one, 104          */
  const OUTER = 104, STEP = 18, INNER = 46, RC = { x: 120, y: 124 }, PAD = 0.1, U = 1.15;
  const K_MAX = 2.4, K_MIN = 1;
  const ringsAt = k => { const r = []; for (let x = OUTER; x >= INNER; x -= STEP * k) r.push(x); return r; };
  const STRIP = { top: 132, foot: 157, tab: [71, 79, 159, 168] };
  /* the strip's midline: every icon on it centred here */
  const MID = (STRIP.top + STRIP.foot) / 2;
  /* the switch on the tab's top: its pivot, and the lever as long as
     the gap it closes */
  const SW = { x: 110, r: 3.2, len: 18 };
  /* the key's halves under the strip, out to the screen's edge, a
     hair apart in the middle; lit as the web station's key is, paper
     with its mark dark, while held

        ─────────┬─────────
         ·  dit  │  dah ━          the dit left, the dah right
          ╲______│______╱                                        */
  /* On a square screen the edge is straight: the halves run to its
     sides and its foot, its corners cut off by the screen's own round
     ones (the sheet clips to them). A smaller r (practice's ring) is a
     round border, square screen or not */
  const squareAt = r => r >= 120 && options().square;
  const edgeX = (y, r = 120) => squareAt(r) ? 0 : 120 - Math.sqrt(r ** 2 - (y - 120) ** 2);
  const PAD_TOP = 159, PAD_GAP = 1.5;
  const padPath = (side, top = PAD_TOP, r = 120) => {
    if (squareAt(r)) return side < 0 ? `M${f(120 - PAD_GAP)} ${top}H0V240H${f(120 - PAD_GAP)}Z` : `M${f(120 + PAD_GAP)} ${top}H240V240H${f(120 + PAD_GAP)}Z`;
    const x0 = edgeX(top, r), mid = 120 + side * PAD_GAP, rim = side < 0 ? 120 - PAD_GAP : 120 + PAD_GAP;
    const yRim = 120 + Math.sqrt(r ** 2 - PAD_GAP ** 2);
    return side < 0
      ? `M${f(mid)} ${top}H${f(x0)}A${r} ${r} 0 0 0 ${f(rim)} ${f(yRim)}Z`
      : `M${f(mid)} ${top}H${f(240 - x0)}A${r} ${r} 0 0 1 ${f(rim)} ${f(yRim)}Z`;
  };
  const padWhole = (top = PAD_TOP, r = 120) => squareAt(r) ? `M0 ${top}H240V240H0Z` : `M${f(edgeX(top, r))} ${top}H${f(240 - edgeX(top, r))}A${r} ${r} 0 0 1 ${f(edgeX(top, r))} ${top}Z`;
  const f = n => n.toFixed(2);
  const esc = ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch;
  /* a whole string, character by character: <AR> is a word too */
  const escs = s => [...s].map(esc).join("");

  /* the message as words of cells, as the settings read it: each
     cell its character's name (a prosign <AR>, a cut 9 in 5NN), the
     marks it goes out as (a digit cut, with cut numbers on), its
     letter's place l and its first mark's m0 (as send counts them).
     A letter being keyed comes last, pending: its marks so far, the
     tree's reading of them */
  const TOKEN = /<[A-Z]+>|\S/g;
  const wordsIn = text => text.split(" ").filter(Boolean).map(w => w.match(TOKEN));
  function messageOf(text, pending = "") {
    const r = reading(), words = wordsIn(text);
    if (pending) { if (!words.length || text.endsWith(" ")) words.push([]); words.at(-1).push(null); }
    let l = 0, mk = 0;
    return words.map(word => {
      const names = namesOf(word.map(ch => ch === null ? pending : ENCODE[ch]), r);
      return word.map((ch, i) => {
        const code = ch === null ? pending : codeOf(ch, r) ?? "";
        const cell = { ch: names[i] ?? ch ?? "?", code, l: l++, m0: mk, pending: ch === null };
        mk += code.length;
        return cell;
      });
    });
  }
  /* what a message sends: its words of codes, the same as it's drawn */
  const codesOf = text => messageOf(text).map(w => w.map(c => c.code).filter(Boolean)).filter(w => w.length);
  /* a prosign is written as the web station writes it, <AR>: a bar
     over its letters would read like the marks drawn over letters */

  /*
   * The marks' shapes, the owner's choice (settings › marks), from the
   * print page's marks and the faces' dots. Each is an outline in its
   * own frame, x along its time from 0, y across it (up, or outward on
   * a ring), so the same outline lies flat on the strip or bends round
   * a ring:
   *
   *   dits   ▪ square    ▢ squircle    ● circle    ▫ bottom (sat low,
   *                                                  as a full stop)
   *   dahs   ▬ wedge (a ring's own block)   ▢ squircle   ⊂⊃ rounded
   *          █ chunky   ━━ long   ▆ squat   ─ skinny
   *   draw   solid · outline (as low power draws them) · ·– (typed)
   *
   * and three of the pairs by name, as the print page has them:
   * blocks (square, wedge), round (circle, rounded), squircle.
   */
  const DITS = ["square", "squircle", "circle", "bottom"];
  const DAHS = ["wedge", "squircle", "rounded", "chunky", "long", "squat", "skinny"];
  const DRAWS = ["solid", "outline", "·–"];
  const STYLES = { blocks: ["square", "wedge"], round: ["circle", "rounded"], squircle: ["squircle", "squircle"] };
  const styleOf = ({ dits, dahs }) => Object.entries(STYLES).find(([, [a, b]]) => a === dits && b === dahs)?.[0] ?? "custom";
  const lookOf = o => ({ dits: o.dits ?? "square", dahs: o.dahs ?? "wedge", draw: o.draw ?? "solid" });

  /* outlines: a box (its long edges in steps, so they bend on a ring),
     a superellipse (p 2 a circle or ellipse, 4 a squircle), a pill */
  const N = 12;
  function box(x0, x1, y0, y1) {
    const pts = [];
    for (let i = 0; i <= N; i++) pts.push([x0 + (x1 - x0) * i / N, y1]);
    for (let i = N; i >= 0; i--) pts.push([x0 + (x1 - x0) * i / N, y0]);
    return pts;
  }
  function superellipse(cx, cy, rx, ry, p) {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const t = i / 48 * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t);
      pts.push([cx + rx * Math.sign(c) * Math.abs(c) ** (2 / p), cy + ry * Math.sign(s) * Math.abs(s) ** (2 / p)]);
    }
    return pts;
  }
  function pill(x0, x1, r) {
    r = Math.min(r, (x1 - x0) / 2);
    const pts = [];
    for (let i = 0; i <= N; i++) { const a = Math.PI / 2 - Math.PI * i / N; pts.push([x1 - r + r * Math.cos(a), r * Math.sin(a)]); }
    for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 - Math.PI * i / N; pts.push([x0 + r + r * Math.cos(a), r * Math.sin(a)]); }
    return pts;
  }
  /* one mark, u a unit along, T across: a dit's time is u, a dah's 3u.
     A round dit is T across, centred on its time (it reaches a little
     into the gaps either side where T is more than u) */
  function outlineOf(mk, u, T, { dits, dahs }) {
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
  /* a code's marks, laid by at(x, y) → { x, y, deg } (flat, or round a
     ring), each a unit apart; cls(j) adds to mark j's classes */
  function marksSvg(code, u, T, at, look, { cls = () => "", base = "m" } = {}) {
    let x = 0, out = "";
    const ow = f(Math.max(0.5, T * 0.14));
    [...code].forEach((mk, j) => {
      const L = mk === "." ? u : 3 * u, kind = mk === "." ? "dot" : "dash";
      if (look.draw === "·–") {
        const p = at(x + L / 2, 0);
        out += `<text class="${base} ${kind} glyph${cls(j)}" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(options().upright ? 0 : p.deg)})" font-size="${f(Math.max(4 * u, 1.6 * T))}">${mk === "." ? "·" : "–"}</text>`;
      } else {
        const d = outlineOf(mk, u, T, look).map(([px, py]) => { const p = at(x + px, py); return `${f(p.x)} ${f(p.y)}`; });
        out += `<path class="${base} ${kind}${cls(j)}" stroke-width="${ow}" d="M${d.join("L")}Z"/>`;
      }
      x += L + u;
    });
    return out;
  }
  const widthOf = (code, u) => [...code].reduce((s, m) => s + (m === "." ? 1 : 3) * u + u, -u);
  /* flat, from x0 along a line at y0 (y up) */
  const flat = (x0, y0) => (x, y) => ({ x: x0 + x, y: y0 - y, deg: 0 });
  /* the look's classes, on whatever holds its marks */
  const lookClass = look => `look${look.draw === "outline" ? " outline" : look.draw === "·–" ? " typed" : ""}`;

  /* what a ring holds at size k: the marks along it, the letters just
     inside, each letter a cell as wide as its marks (or its letter, if
     wider). One layout whatever show says: morse alone leaves the
     letters out, text alone the marks, and nothing else moves, so
     turning show never reflows the message

        ▬ ▪ ▬    a unit 1.15k, the marks 2.2k thick
         K       the letters 7k, 6.5k inside                         */
  const geomAt = k => {
    const u = U * k;
    return { u, T: 2.2 * k, font: 7 * k, letterW: 4.6 * k, gap: 3 * u, space: 7 * u, textAt: -6.5 * k };
  };

  /* the message's words, as cells, at size k */
  function wordsAt(message, g) {
    const wordOf = cells => ({ cells, w: cells.reduce((s, c) => s + c.w, 0) + g.gap * (cells.length - 1) });
    return message.map(word => wordOf(word.map(c => {
      const mw = c.code ? widthOf(c.code, g.u) : 0;
      return { ...c, mw, w: Math.max(mw, g.letterW * c.ch.length) };
    })));
  }
  const roomOf = r => r * (Math.PI - 2 * PAD);

  /* the message in lines, from the outer ring in, each as long as its
     ring has room for */
  function ringLines(message, k) {
    const g = geomAt(k), rings = ringsAt(k), words = wordsAt(message, g);
    const room = i => roomOf(rings[Math.min(i, rings.length - 1)]);
    const lines = [];
    for (const word of words) {
      const line = lines.at(-1);
      if (line && line.w + g.space + word.w <= room(lines.length - 1)) { line.words.push(word); line.w += g.space + word.w; }
      else lines.push({ words: [word], w: word.w });
    }
    /* a word too long for its ring doesn't fit either */
    const fits = lines.length <= rings.length && lines.every((line, i) => line.w <= room(i));
    return { lines, rings, g, k, fits };
  }
  /* the largest size the message fits at. It always fits at the
     smallest: a letter that wouldn't isn't taken (roomFor) */
  function fitRings(message) {
    for (let k = K_MAX; k > K_MIN; k = Math.round((k - 0.05) * 100) / 100) {
      const laid = ringLines(message, k);
      if (laid.fits) return laid;
    }
    return ringLines(message, K_MIN);
  }
  /* Room for this as the message? The whole message is always on the
     screen: four rings at the smallest size hold what they hold (about
     60 characters with their marks, a long over), and past that a
     letter isn't taken, as a full page stops a typewriter */
  const roomFor = text => text.length <= CAP && ringLines(messageOf(text), K_MIN).fits;

  /* along a ring from its left end, s units: the angle, from the right */
  const angleAt = (r, s) => Math.PI - PAD - s / r;
  const pointAt = (r, a) => ({ x: RC.x + r * Math.cos(a), y: RC.y - r * Math.sin(a) });
  /* The rings drawn. Sending, as the web station's tape plays back:
     the whole message waits dimmed, each mark lighting as it sounds, a
     letter once its last is done (the strip's letter shows which) */
  function ringsSvg(message, { keyed = -1, landed = -1 } = {}) {
    const { lines, rings, g, k } = fitRings(message);
    const look = lookOf(options());
    let out = "";
    lines.forEach((line, i) => {
      const r = rings[i];
      let s = (r * (Math.PI - 2 * PAD) - line.w) / 2;
      line.words.forEach((word, wi) => {
        if (wi) s += g.space;
        word.cells.forEach((c, ci) => {
          if (ci) s += g.gap;
          if (c.code && show !== "text") {
            const m0 = s + (c.w - c.mw) / 2;
            /* round the ring: along it from m0, across it outward */
            const at = (x, y) => { const a = angleAt(r, m0 + x); return { ...pointAt(r + y, a), deg: 90 - a * 180 / Math.PI }; };
            out += marksSvg(c.code, g.u, g.T, at, look, { cls: j => (c.m0 + j <= keyed ? " keyed" : "") });
          }
          if (show !== "morse") {
            /* upright to the ring: tilted as it goes round. Or, where
               the watch can't turn text (no drawRadialText: the older
               ones, docs/watch.md), each letter standing upright at its
               place on the ring */
            const a = angleAt(r, s + c.w / 2), p = pointAt(r + g.textAt, a);
            const name = c.ch, cls = `ch${c.pending ? " pending" : ""}${c.l <= landed ? " landed" : ""}`;
            const tilt = options().upright ? 0 : 90 - a * 180 / Math.PI;
            out += `<text class="${cls}" data-l="${c.l}" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(tilt)})">${[...name].map(esc).join("")}</text>`;
          }
          s += c.w;
        });
      });
    });
    return { body: out, k, font: g.font };
  }

  /* the bar round the foot: a straight key's time held, or a message's
     time sent. Seven units long; held, it fills from the left, a dit
     till the first tick (two units), a dah past it; let go, it drains,
     the letter done as it passes the second (three units gone), the
     word as it empties (seven)

         ╰──────┼──────┼─────────╯
              dit|dah  letter                                     */
  const BAR = { r: 112, from: 155, to: 25 };
  const barAt = (deg, r = BAR.r) => { const a = deg * Math.PI / 180; return { x: 120 + r * Math.cos(a), y: 120 + r * Math.sin(a) }; };
  const barPath = (() => { const p = barAt(BAR.from), q = barAt(BAR.to); return `M${f(p.x)} ${f(p.y)}A${BAR.r} ${BAR.r} 0 0 0 ${f(q.x)} ${f(q.y)}`; })();
  const barTick = frac => { const deg = BAR.from - (BAR.from - BAR.to) * frac, p = barAt(deg, BAR.r - 4), q = barAt(deg, BAR.r + 4); return `M${f(p.x)} ${f(p.y)}L${f(q.x)} ${f(q.y)}`; };

  /*
   * The station's other view (⚙ › view · tree), after the owner's
   * sketch: the tree to four marks across the top, the way there lit
   * as a letter's keyed (or sent), so it's the reference while keying;
   * the message on a tape across the middle, its marks over its
   * letters, running off to the left as it grows. Same limit as the
   * rings, so a message is the same in either view
   *
   * The tree compact, after the owner's second sketch: a node is a
   * junction, a dit on its left and a dah on its right, its two
   * letters under it (E T); its bar runs out either way and drops to
   * its children's junctions, so a pair sits between its children's
   * drops, a row down each time
   *
   *                       •
   *             ┌────────.┴-────────┐
   *         ┌──.┴-──┐    E T    ┌──.┴-──┐
   *       ┌.┴-┐ I A ┌.┴-┐     ┌.┴-┐ N M ┌.┴-┐
   *       │ S U │    │ R W │ ...
   *      .┴-   .┴-
   *      H V   F _
   *   - - - - - - - - - - - - - - - - - - - - - - - - - -
   *   >  ....  .  .-..  .-..  ---  /  .--  ---
   *       H    E   L     L     O       W    O ▌
   */
  let view = "rings";
  const VIEWS = ["rings", "tree"];
  /* junctions a row apart, each pair of letters just under its
     junction's bar, by the marks that name them; the last junctions
     lower, under S U and the rest, which they'd crowd beside. The
     letters the tape's size (TAPE.font), the pair `pair` either side
     of the node. All of it grey but the marks and the way taken */
  const TREE = { top: 15, joins: [24, 37, 50, 71], rows: [31.5, 44.5, 57.5, 78], half: 52.6, pair: 5, rule: 91 };
  const nodeX = p => [...p].reduce((x, m, i) => x + (m === "." ? -1 : 1) * TREE.half / 2 ** i, 120);
  function treeSvg(path) {
    let lines = "", lit = "", joins = "", labels = "";
    const nodes = [""];
    for (let d = 0; d < 3; d++) for (const p of nodes.filter(n => n.length === d)) nodes.push(p + ".", p + "-");
    /* from the root to the first junction */
    const stem = `M120 ${TREE.top}V${TREE.joins[0]}`;
    if (path) lit += stem; else lines += stem;
    for (const p of nodes) {
      const x = nodeX(p), d = p.length, y = TREE.joins[d], on = path.length > d && path.startsWith(p);
      /* its bar out to its children, dropping to their junctions; the
         half the path takes lit, each piece its own line */
      if (d < 3) {
        const y1 = TREE.joins[d + 1];
        for (const m of ".-") {
          const cx = nodeX(p + m), seg = `M${f(x)} ${y}H${f(cx)}`, drop = `M${f(cx)} ${y}V${y1}`;
          if (on && path[d] === m && path.length > d + 1) lit += seg + drop; else lines += seg + drop;
        }
      }
      /* the junction: the dit left of where it's met, the dah right */
      joins += `<circle class="tm dot" cx="${f(x - 3)}" cy="${y - 2.6}" r="0.9"/><rect class="tm dash" x="${f(x + 1.4)}" y="${y - 3.15}" width="3.2" height="1.1"/>`;
      /* its letters, a row down: the dit's, the dah's; the one reached
         lit, those on the way to it brass */
      for (const m of ".-") {
        const code = p + m, ch = DECODE[code], now = path === code ? " now" : path.startsWith(code) ? " on" : "";
        const name = ch && ch.length === 1 ? esc(ch) : "_";
        labels += `<text class="tl${now}${ch ? "" : " none"}" x="${f(x + (m === "." ? -1 : 1) * TREE.pair)}" y="${TREE.rows[d]}">${name}</text>`;
      }
    }
    return `<circle class="troot${path ? " on" : ""}" cx="120" cy="${TREE.top}" r="1.6"/>`
      + `<path class="tline" d="${lines}"/><path class="tline on" d="${lit}"/>${joins}${labels}`
      + `<path class="rule faint" d="M0 ${TREE.rule}H240"/>`;
  }

  /* the tape: each letter a cell as wide as its marks or its letter,
     the marks over it; a / between words. Laid from the prompt, and
     once it's longer than the room, run off to the left so the newest
     (or, sending, the letter going out) stays in view at the right */
  const TAPE = { u: 2.4, marks: 100.5, letters: 111.5, font: 10, from: 26, to: 208, room: [92, 32] };
  function tapeSvg(message, { keyed = -1, landed = -1, focus = -1, caret = true } = {}) {
    const { u, font } = TAPE, letterW = 0.6 * font, look = lookOf(options());
    /* text alone: no marks to make room for, so the letters sit as
       they'd be written, a space (not a /) between words */
    const plain = show === "text";
    const cells = [];
    let x = 0;
    message.forEach((word, wi) => {
      if (wi && plain) x += letterW;
      else if (wi) { cells.push({ slash: true, x: x + 3.5 * u }); x += 7 * u; }
      word.forEach((c, ci) => {
        if (ci && !plain) x += 3 * u;
        const mw = c.code && !plain ? widthOf(c.code, u) : 0, w = Math.max(mw, letterW * c.ch.length);
        cells.push({ ...c, x, w, mw });
        x += w;
      });
    });
    const letters = cells.filter(c => !c.slash);
    const focusEnd = (() => { const c = letters.find(c => c.l === focus) ?? letters.at(-1); return c ? c.x + c.w : 0; })();
    const at = Math.min(TAPE.from, TAPE.to - focusEnd);
    let out = "";
    for (const c of cells) {
      if (c.slash) { out += `<text class="slash" x="${f(at + c.x)}" y="${TAPE.marks}">/</text>`; continue; }
      if (c.code && show !== "text")
        out += marksSvg(c.code, u, u, flat(at + c.x + (c.w - c.mw) / 2, TAPE.marks), look, { cls: j => (c.m0 + j <= keyed ? " keyed" : "") });
      if (show !== "morse") {
        const name = c.ch;
        out += `<text class="ch tape${c.pending ? " pending" : ""}${c.l <= landed ? " landed" : ""}" x="${f(at + c.x + c.w / 2)}" y="${TAPE.letters}">${[...name].map(esc).join("")}</text>`;
      }
    }
    const last = letters.at(-1);
    const caretX = at + (last ? last.x + last.w + 3 : 0);
    return `<defs><clipPath id="tape-room"><rect x="${TAPE.from - 2}" y="${TAPE.room[0]}" width="${TAPE.to - TAPE.from + 12}" height="${TAPE.room[1]}"/></clipPath>`
      + `<linearGradient id="tape-fade"><stop offset="0" style="stop-color: var(--bakelite)"/><stop offset="1" style="stop-color: var(--bakelite); stop-opacity: 0"/></linearGradient></defs>`
      + `<text class="prompt" x="14" y="${TAPE.letters}">&gt;</text>`
      + `<g clip-path="url(#tape-room)">${out}${caret ? `<rect class="caret" x="${f(caretX)}" y="${TAPE.letters - 5.5}" width="2" height="11"/>` : ""}</g>`
      + (at < TAPE.from ? `<rect x="${TAPE.from - 2}" y="${TAPE.room[0]}" width="12" height="${TAPE.room[1]}" fill="url(#tape-fade)"/>` : "");
  }

  /*
   * The keyboards, for key · text: UP and DOWN move round one, START
   * puts the letter on. Two kinds:
   *
   *   dial   one line, turned: a dit steps right, held it runs left;
   *          a dah jumps to the next group (letters, figures, signs),
   *          held it runs back through them
   *
   *               R   S  [T]  U   V              a–z, or etaoin
   *                      ▬
   *            a–z · 0–9 · ?!
   *
   *   grid   the letters laid out: a dit steps right, held it runs
   *          left; a dah steps down, held it runs up. a–z (the
   *          plainest), qwerty (known), etaoin (the commonest nearest)
   *
   *            A B C D E F G H I J
   *            K L M N O P Q R S T
   *            U V W X Y Z . , ? /
   *            1 2 3 4 5 6 7 8 9 0
   *                   [ ␣ ]
   *
   * Each letter sounds as it's come to, so the keyboard teaches as it
   * types; the letter on the strip's right is the one under the cursor
   */
  const KEYBOARDS = ["dial a-z", "dial etaoin", "grid a-z", "grid qwerty", "grid etaoin"];
  const ETAOIN = "ETAOINSHRDLCUMWFGYPBVKJXQZ";
  const SIGNS = Object.keys(ENCODE).filter(k => k.length === 1 && !/[A-Z0-9 ]/.test(k));
  const GRIDS = {
    "grid a-z": ["ABCDEFGHIJ", "KLMNOPQRST", "UVWXYZ.,?/", "1234567890", " "],
    "grid qwerty": ["1234567890", "QWERTYUIOP", "ASDFGHJKL/", "ZXCVBNM.,?", " "],
    "grid etaoin": ["ETAOINSHRD", "LCUMWFGYPB", "VKJXQZ.,?/", "1234567890", " "],
  };
  const boardKind = () => KEYBOARDS.includes(options().keyboard) ? options().keyboard : KEYBOARDS[0];
  const shown = ch => ch === " " ? "␣" : clip(ch, 9);
  /* one letter (a prosign is one), or a word that goes on as a word */
  const isLetter = e => [...e].length === 1 || /^<[A-Z]+>$/.test(e);
  function createBoard() {
    let at = 0, row = 0, col = 0, kind = "";
    /* the dial's groups, in its order: the letters, figures and signs,
       then add's (prosigns, ham, q-codes, and the rest as other) */
    const dial = () => [
      ["a–z", [" ", ...(boardKind() === "dial etaoin" ? [...ETAOIN] : LETTERS)]],
      ["0–9", [..."1234567890"]],
      ["?!", SIGNS],
      ["AR", PROS],
      ["ham", GROUPS.ham],
      ["Q", GROUPS["q-codes"]],
      ["other", [...GROUPS.distress, ...GROUPS.survival, ...saved]],
    ];
    const groups = () => dial().map(([, g]) => g);
    const line = () => groups().flat();
    const starts = () => groups().reduce((s, g, i) => [...s, i ? s[i - 1] + groups()[i - 1].length : 0], []);
    const groupAt = () => starts().findLastIndex(s => s <= at % line().length);
    const rows = () => GRIDS[boardKind()].map(r => [...r]);
    const fresh = () => { if (kind !== boardKind()) { kind = boardKind(); at = 1; row = col = 0; } };
    const current = () => { fresh(); return kind.startsWith("dial") ? line()[at % line().length] : rows()[row][Math.min(col, rows()[row].length - 1)]; };
    /* a step: along (UP, the dit) or across (DOWN, the dah), forward
       for a press, back while held */
    function step(button, dir) {
      fresh();
      if (kind.startsWith("dial")) {
        const l = line(), n = l.length;
        if (button === "up") at = (at + dir + n) % n;
        else {
          /* the start of the next group (or, back, of this one's or the last) */
          const st = starts(), g = groupAt();
          at = dir > 0 ? st[(g + 1) % st.length] : at > st[g] ? st[g] : st[(g - 1 + st.length) % st.length];
        }
      } else {
        const r = rows();
        if (button === "up") col = (Math.min(col, r[row].length - 1) + dir + r[row].length) % r[row].length;
        else row = (row + dir + r.length) % r.length;
      }
      const ch = current();
      if (ch !== " ") send(codesOf(ch));
      draw();
    }
    /* a press steps on; held a moment, it runs back, a step at a time */
    const HOLD = 350, RUN = 160;
    let holdTimer = 0, runTimer = 0, ran = false, pressed = "";
    return {
      current,
      press(button, down) {
        if (button !== "up" && button !== "down") return false;
        if (down) {
          pressed = button; ran = false;
          holdTimer = setTimeout(() => { ran = true; step(button, -1); runTimer = setInterval(() => step(button, -1), RUN); }, HOLD);
          return true;
        }
        if (button !== pressed) return true;
        clearTimeout(holdTimer); clearInterval(runTimer); pressed = "";
        if (!ran) step(button, 1);
        return true;
      },
      stop() { clearTimeout(holdTimer); clearInterval(runTimer); pressed = ""; },
      /* drawn under the strip, where the key is otherwise */
      svg() {
        const now = current();
        if (kind.startsWith("dial")) {
          /* each as wide as it reads, so a word has room: out from the
             middle, a little gap between, along a gentle curve */
          const l = line(), n = l.length, at_ = d => l[(at + d + n) % n];
          const size = d => d ? 13 - Math.abs(d) * 2 : 20, wide = d => [...shown(at_(d))].length * size(d) * 0.6;
          const xs = { 0: 120 };
          for (const s of [1, -1]) for (let d = s; Math.abs(d) <= 3; d += s) xs[d] = xs[d - s] + s * ((wide(d - s) + wide(d)) / 2 + 10);
          let out = "";
          for (let d = -3; d <= 3; d++) {
            /* the curve levels off over the marks, and what wouldn't
               fit on the round isn't drawn */
            const x = xs[d], y = Math.min(184 + ((x - 120) / 23) ** 2 * 2.4, 192), e = at_(d);
            if (Math.abs(x - 120) + wide(d) / 2 > 100) continue;
            out += `<text class="key-ch${d ? "" : " now"}" x="${f(x)}" y="${f(y)}" style="font-size: ${size(d)}px; opacity: ${d ? 1 - Math.abs(d) * 0.22 : 1}">${escs(shown(e))}</text>`;
          }
          /* its marks under it, a word's shrunk to fit */
          if (now !== " ") {
            const codes = codesOf(now).flat(), units = codes.reduce((s, c) => s + widthOf(c, 1), 0) + 3 * (codes.length - 1);
            const u = Math.min(2.2, 120 / units);
            let x = 120 - units * u / 2;
            for (const c of codes) { out += marksSvg(c, u, Math.min(u, 2.2), flat(x, 203), lookOf(options())); x += widthOf(c, u) + 3 * u; }
          }
          /* the group it's in, between the ones either side */
          const names = dial().map(([name]) => name), g = groupAt(), k = names.length;
          out += `<text class="key-groups" x="120" y="218">${[-1, 0, 1].map(d => (g + d + k) % k).map(i => `<tspan class="${i === g ? "on" : ""}">${escs(names[i])}</tspan>`).join(" · ")}</text>`;
          return out;
        }
        const r = rows(), W = 12, H = 12, y0 = 168;
        let out = "";
        r.forEach((cells, i) => {
          const wide = cells.length === 1, w = wide ? 44 : W, x0 = 120 - (cells.length * w) / 2;
          cells.forEach((ch, j) => {
            const on = i === row && j === Math.min(col, cells.length - 1), x = x0 + j * w + w / 2, y = y0 + i * H;
            if (on) out += `<rect class="key-on" x="${f(x - w / 2 + 0.5)}" y="${y - H / 2 + 0.5}" width="${w - 1}" height="${H - 1}" rx="2"/>`;
            out += `<text class="key-ch${on ? " now" : ""}" x="${f(x)}" y="${y}">${ch === " " ? "space" : escs(shown(ch))}</text>`;
          });
        });
        return out;
      },
    };
  }

  function stationScreen() {
    /* sending: the mark sounding (its place in the message, and in
       its letter), the last letter done, the key it's on (ghost) */
    let marks = "", now = -1, sent = 0, down = false, leaving = 0, keyed = -1, nowMark = -1, landed = -1, ghost = "";
    const keyer = createKeyer({
      onMark: code => { marks = code; draw(); },
      onLetter: code => { const next = draft + (DECODE[code] ?? "?"); if (roomFor(next)) draft = next; else full(); marks = ""; draw(); },
      onWord: () => { if (draft && !draft.endsWith(" ")) { draft += " "; draw(); } },
    });
    const board = createBoard();
    const texting = () => keyOf() === "text";

    /*
     * START, as a music player's: a press plays, a press again pauses
     * and again goes on from there; BACK while it's playing or paused
     * plays it from the top. Held, it's a beacon: over and over, the
     * gap the playback's (playback ›), till any button stops it (SOS
     * left going, both hands busy). With key · text, START's press
     * puts the keyboard's letter on, so holding it plays. Each says so
     * in the middle of the screen for a moment (tip)
     *
     *   ▷  play     ❚❚ paused     ▷ on     ⟲ from the top     beacon
     */
    let beacon = false, playing = false, paused = false, again = 0, from = 0, t0 = 0, line = null;
    function play({ repeat = false, at = 0, rerun = false } = {}) {
      const text = draft.trim();
      if (!text) { tip("nothing to send"); return; }
      /* sent from the top (not a beacon's next time round): it goes in
         the history, newest last */
      if (!at && !rerun && history.at(-1) !== text) { history.push(text); keep(); }
      beacon = repeat || beaconOn; playing = true; paused = false; from = at;
      if (!at) keyed = landed = -1;
      t0 = performance.now() - at;
      line = send(codesOf(text), {
        from: at,
        onMark: (m, i) => { now = m.letter; nowMark = m.index; keyed = i; ghost = m.mark; sent = m.start / line.duration; draw(); },
        onMarkEnd: (m, i, last) => { ghost = ""; if (last) landed = m.letter; draw(); },
        onEnd: () => {
          now = -1; sent = 0; playing = false; keyed = landed = -1; draw();
          if (beacon) again = setTimeout(() => play({ repeat: true, rerun: true }), beaconGap * 1000);
        },
      });
      draw();
    }
    /* paused: from the start of the mark sounding (or the next), so
       going on never clips one */
    function pause() {
      const t = performance.now() - t0, i = line.marks.findIndex(m => m.end > t);
      from = i < 0 ? line.duration : line.marks[i].start;
      keyed = i - 1;
      stop(); playing = false; paused = true; ghost = ""; draw();
    }
    const quiet = () => { beacon = false; playing = false; paused = false; clearTimeout(again); stop(); now = -1; sent = 0; keyed = landed = -1; ghost = ""; draw(); };
    /* a word's gap isn't seen, so ⌫ takes it with the letter before it
       (a prosign, <SK>, is one letter) */
    const erase = () => { draft = draft.trimEnd().replace(/(<[A-Z]+>|.)$/, ""); draw(); };
    /* the keyboard's letter put on: a space only after a word */
    const type = () => {
      const ch = board.current();
      if (ch === " ") { if (draft && !draft.endsWith(" ")) draft += " "; }
      else if (!isLetter(ch)) add(ch);
      else if (roomFor(draft + ch)) draft += ch; else full();
      draw();
    };

    /* START: a press as it's let go (so a hold can be told from it) */
    const START_HOLD = 600;
    let startTimer = 0, startOn = false;
    function startKey(isDown) {
      if (isDown) {
        startOn = true;
        startTimer = setTimeout(() => {
          startTimer = 0; startOn = false;
          if (texting() && !playing) { play(); tip("▷ play"); }
          else { play({ repeat: true }); if (playing) tip("beacon"); }
        }, START_HOLD);
        return true;
      }
      if (!startOn) return true;
      startOn = false; clearTimeout(startTimer); startTimer = 0;
      if (playing) { pause(); tip("❚❚ paused"); }
      else if (paused) { play({ at: from, rerun: true }); tip("▷ on"); }
      else if (texting()) type();
      else { play(); if (playing) tip("▷ play"); }
      return true;
    }

    /* BACK: a press takes one off (or, playing or paused, plays it from
       the top); held past a moment it says it's leaving and fills a
       bar, and leaves if still held when it's full. Let go before then
       and nothing's lost */
    const HOLD = 300, LEAVE = 1500;
    let backAt = 0, backTimers = [];
    function backKey(isDown) {
      if (isDown) {
        backAt = performance.now();
        backTimers = [setTimeout(() => { leaving = backAt; draw(); }, HOLD),
          setTimeout(() => { backTimers = []; leaving = 0; leave(); }, LEAVE)];
        return true;
      }
      if (!backTimers.length) return true;
      backTimers.forEach(clearTimeout); backTimers = [];
      const short = performance.now() - backAt < HOLD;
      leaving = 0;
      if (!short) draw();
      else if (playing || paused) { beacon = false; play({ rerun: true }); tip("⟲ from the top"); }
      else erase();
      return true;
    }

    /* a straight key's bar, and its dit or dah lit, drawn each frame */
    let keyAt = 0, freeAt = 0, raf = 0;
    function timing() {
      cancelAnimationFrame(raf);
      const u = unit(), t = performance.now();
      let len = 0, kind = "";
      if (keyAt) { len = Math.min(7, (t - keyAt) / u); kind = len < 2 ? "dot" : "dash"; }
      else if (freeAt) { len = Math.max(0, 7 - (t - freeAt) / u); kind = "gap"; if (!len) freeAt = 0; }
      const fill = screen.querySelector(".station .bar.key");
      if (fill) { fill.setAttribute("stroke-dasharray", `${f(len)} 7`); fill.setAttribute("class", `bar key ${kind}`); }
      screen.querySelector(".station .zone.dot")?.classList.toggle("down", kind === "dot");
      screen.querySelector(".station .zone.dash")?.classList.toggle("down", kind === "dash");
      if (keyAt || freeAt) raf = requestAnimationFrame(timing);
    }
    const straightKey = isDown => {
      if (isDown) { keyAt = performance.now(); freeAt = 0; } else { freeAt = performance.now(); keyAt = 0; }
      timing();
    };

    const letters = () => messageOf(draft, marks).flat();
    const refused = new Set(), swallowed = new Set();
    const self = {
      name: "station",
      /* the switch shuts and the frame round the message glows while
         the key's down, keyed or sent, as the web station's lamp */
      enter: () => { onOut = d => { down = d; self.lever?.(d); }; },
      render(el) {
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 240 240");
        const look = lookOf(options()), text = texting();
        svg.setAttribute("class", `station view-${view} ${lookClass(look)} show-${show}${playing ? " live" : ""}${paused ? " live paused" : ""}${down ? " lit" : ""}`);
        const straight = options().straight, { top, foot, tab: [a, b, c, d] } = STRIP;
        const live = playing || paused;
        const message = messageOf(draft, live ? "" : marks), sending = live ? { keyed, landed } : {};
        let body;
        if (view === "tree") {
          /* the way lit: the letter being keyed, or the marks of the one
             going out so far */
          const going = playing && now >= 0 ? message.flat()[now] : null;
          const path = marks || (going ? going.code.slice(0, nowMark + 1) : "");
          svg.style.setProperty("--fs", `${TAPE.font}px`);
          body = treeSvg(path) + tapeSvg(message, { ...sending, focus: live ? now : -1, caret: !live });
          if (!draft.trim() && !marks) body += `<text class="ch empty" x="${TAPE.from + 6}" y="${TAPE.letters}" style="text-anchor: start">key a message</text>`;
        } else {
          const rings = ringsSvg(message, sending);
          svg.style.setProperty("--k", rings.k);
          svg.style.setProperty("--fs", `${f(rings.font)}px`);
          body = rings.body;
          if (!draft.trim()) body += `<text class="ch empty" x="120" y="96">${text ? "type a message" : "key a message"}</text>`;
        }
        /* the strip: a dashed rule over it, the tab rising in the middle */
        body += `<path class="rule faint" d="M0 ${top}H${b}M${c} ${top}H240"/>`;
        /* broken at the switch: open, a gap where its lever lifts;
           keyed, the lever lies in it and the line runs through

             ───o╱   ───        ───o━━━━───                        */
        body += `<path class="rule frame" d="M0 ${foot}H${a}L${b} ${top}H${SW.x - SW.r}M${SW.x + SW.r + SW.len} ${top}H${c}L${d} ${foot}H240"/>`;
        /* and over the top, the screen's own edge: unseen till it glows */
        body += options().square
          ? `<path class="rule frame rim" d="M0.8 ${foot}V18A17.2 17.2 0 0 1 18 0.8H222A17.2 17.2 0 0 1 239.2 18V${foot}"/>`
          : `<path class="rule frame rim" d="M${f(edgeX(foot) + 0.8)} ${foot}A119 119 0 1 1 ${f(240 - edgeX(foot) - 0.8)} ${foot}"/>`;
        /* the letter on the right: being keyed, being sent, under the
           keyboard's cursor, or the last */
        const ls = letters(), under = text && !playing ? board.current() : null;
        const [cell, state] = marks ? [ls.at(-1), "keying"] : now >= 0 && playing ? [ls[now], "now"]
          : under && under !== " " && isLetter(under) ? [{ ch: under, code: codesOf(under).flat()[0] }, "keying"] : [ls.at(-1), "last"];
        if (cell) {
          /* the tree view: its marks and letter the tape's size, as the
             tree's letters are (the css sizes the letter) */
          const tree = view === "tree", { ch, code } = cell, BU = tree ? TAPE.u : 2.6, BT = BU;
          /* a little room over and under: the marks 4 under the
             strip's top (7 for the tape's), the letter's foot 4 over
             its floor. Sending, its marks light as they sound */
          body += marksSvg(code, BU, BT, flat(200 - widthOf(code, BU) / 2, top + (tree ? 7 : 4) + BT / 2), look,
            { cls: j => ` big-m${state !== "now" || j <= nowMark ? " keyed" : ""}` });
          const name = ch;
          body += `<text class="big ${state}${state === "now" && now <= landed ? " landed" : ""}" x="200" y="${foot - 4}">${[...name].map(esc).join("")}</text>`;
        }
        if (text) body += board.svg();
        else {
          /* the key: the dit left, the dah right (a line between, for
             paddles), each half lit while held; a straight key one pad,
             lit while down, its bar round the foot. Sending, the bar is
             the message's time; the key a mark is on half-lit, as the
             web's ghost */
          const ghostOf = kind => ghost && ghost === (kind === "dot" ? "." : "-") ? " ghost" : "";
          if (straight) body += `<path class="pad whole${ghost ? " ghost" : ""}" data-b="down" d="${padWhole()}"/>`;
          else body += `<path class="rule" d="M120 166V221"/>`;
          /* the key's own marks, in the chosen shapes: a dit 9 across, a
             dah 18 long and 6 thick */
          const keyDit = marksSvg(".", 9, 9, flat(73.5, 190), look, { base: "km" });
          const keyDah = marksSvg("-", 6, 6, flat(152, 190), look, { base: "km" });
          body += `<g class="zone dot${straight ? "" : ghostOf("dot")}"${straight ? "" : ' data-b="up"'}>${straight ? "" : `<path class="pad" d="${padPath(-1)}"/>`}${keyDit}</g>`;
          body += `<g class="zone dash${straight ? "" : ghostOf("dash")}"${straight ? "" : ' data-b="down"'}>${straight ? "" : `<path class="pad" d="${padPath(1)}"/>`}${keyDah}</g>`;
        }
        if ((straight && !text) || live) {
          body += `<path class="bar track" d="${barPath}"/>`;
          if (straight && !live) body += `<path class="tick" d="${barTick(2 / 7)}${barTick(4 / 7)}"/>`;
          body += live ? `<path class="bar sent" d="${barPath}" pathLength="7" stroke-dasharray="${f(sent * 7)} 7"/>`
            : `<path class="bar key" d="${barPath}" pathLength="7" stroke-dasharray="0 7"/>`;
        }
        /* the switch on the tab: the logo, shut flat as it keys; a tap
           on it peeks at the time */
        body += `<g class="switch${down ? " down" : ""}"><circle class="hit" cx="${SW.x + 6}" cy="${top - 3}" r="13"/><circle cx="${SW.x}" cy="${top}" r="${SW.r}"/><rect class="lever" x="${SW.x + SW.r - 0.2}" y="${top - 1.6}" width="${SW.len + 0.4}" height="3.2" rx="1.6" transform="rotate(${down ? 0 : -30} ${SW.x} ${top})"/></g>`;
        svg.innerHTML = body;
        el.append(svg);
        self.lever = isDown => {
          const g = svg.querySelector(".switch");
          svg.classList.toggle("lit", isDown);
          g.classList.toggle("down", isDown);
          g.querySelector(".lever").setAttribute("transform", `rotate(${isDown ? 0 : -30} ${SW.x} ${top})`);
        };
        /* ⚙ and ▷ (❚❚ while playing) on the strip's left, by the
           buttons that are them: UP (held, the menu) and DOWN. Lit as
           those are pressed (data-hw, the watch's own buttons) */
        for (const [btn, glyph, x] of [["up", "⚙", 29], ["down", playing ? "❚❚" : "▷", 55]]) {
          const s = icon(html("b", { class: "spot", "data-hw": btn, "aria-label": btn }), glyph);
          s.style.left = `${x}px`; s.style.top = `${MID}px`;
          el.append(s);
        }
        tray(el, "tab");
        if (beacon && (playing || again)) el.append(html("div", { class: "hint foot" }, "beacon · any button stops it"));
        else if (isFull()) el.append(html("div", { class: "hint foot full" }, "full · ⌫ makes room"));
        if (leaving) {
          const l = html("div", { class: "leaving" }, "keep holding to leave");
          l.style.setProperty("--d", `${-(performance.now() - leaving - HOLD)}ms`);
          el.append(l);
        }
        if (straight && !text) requestAnimationFrame(timing);
      },
      leave: () => { keyer.reset(); board.stop(); onOut = null; quiet(); backTimers.forEach(clearTimeout); backTimers = []; clearTimeout(startTimer); startOn = false; cancelAnimationFrame(raf); keyAt = freeAt = 0; },
      press(button, isDown) {
        /* a beacon going: any button stops it, and that's all it does
           (its letting go too) */
        if (beacon && (playing || again)) { if (isDown) { quiet(); swallowed.add(button); } return true; }
        if (!isDown && swallowed.delete(button)) return true;
        if (button === "back") return backKey(isDown);
        if (button === "start") return startKey(isDown);
        if (texting()) return board.press(button, isDown);
        /* the key is "down" alone (START, as press() routes it) */
        if (button !== "down") return false;
        /* keying stops the playing, back to the start, and keys */
        if (isDown && (playing || paused)) quiet();
        /* full: not even an E would go on (after a space, if one's
           waiting), so the key doesn't key; let go, nothing's added */
        if (isDown && !marks && !roomFor(draft + "E")) { refused.add(button); full(); return true; }
        if (!isDown && refused.delete(button)) return true;
        straightKey(isDown);
        return keyer.press(button, isDown);
      },
      play,
      /* what UP and BACK do here that the app sheet's buttons don't
         (press(), route): playing or paused, or a beacon waiting */
      live: () => playing || paused || !!(beacon && again),
      /* UP: from the top, playing or not */
      fromTop() {
        if (!draft.trim()) { tip("nothing to send"); return; }
        const was = playing || paused;
        quiet(); play({ rerun: was }); tip("⟲ from the top");
      },
      /* BACK, playing: it stops, the message left as it is */
      stop() { quiet(); tip("■ stopped"); },
      empty: () => !draft.trim(),
    };
    return self;
  }

  /*
   * The menu: UP held at the station, as a Garmin app's onMenu. The
   * station is the app's home, so what the app sheet had on its main
   * menu (ref, practice, game) is here, after what's the message's;
   * BACK comes back. The message under it:
   *
   *   history ›   what's been sent, newest last: load one, save it
   *   add ›       the time · distress › prosigns › ham › survival ›
   *   saved ›     what's been kept, to load
   *   beacon      on: every send goes round again (held DOWN was the
   *               sheet's way in; on the watch DOWN held isn't the app's)
   *   clear
   *   ref ›       the tree, the chart, the characters
   *   practice ›  send, copy, the order
   *   game
   *   settings ›  the key, the speed, the pitch, the readings; style ›,
   *               playback ›
   */
  const backTo = name => { while (stack.length > 1 && top().name !== name) leave(); };
  function stationMenu() {
    return listScreen({
      name: "menu", title: "dot-da.sh",
      items: [
        { label: "history ›", go: () => open(historyScreen()) },
        { label: "add ›", go: () => open(addScreen()) },
        { label: "saved ›", go: () => open(savedScreen()) },
        { get label() { return `beacon · ${beaconOn ? "on" : "off"}`; }, go: () => { beaconOn = !beaconOn; keep(); draw(); } },
        { label: "clear", go: () => { draft = ""; backTo("station"); } },
        { label: "ref ›", go: () => open(refScreen()) },
        { label: "practice ›", go: () => open(practiceScreen()) },
        { label: "game", go: () => open(gameScreen()) },
        { label: "settings ›", go: () => open(allSettingsScreen()) },
      ],
      choose: item => item.go(),
      detail: draftLine,
    });
  }

  /* what's been sent, and what's been kept to send again; the time */
  const history = [], saved = [];
  const clock = (sep = " ") => { const d = new Date(); return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, "0")).join(sep); };
  const clip = (text, n = 14) => text.length > n ? text.slice(0, n - 1) + "…" : text;

  /* Add: what can go on besides keying it. The presets in groups,
     each its own list; saved, what's been kept */
  /* in the order the text dial has them: prosigns, ham, q-codes, then
     the rest (distress, survival, saved) as its "other" */
  const GROUPS = {
    prosigns: ["<AR>", "<BT>", "<KN>", "<SK>", "<AS>", "<HH>"],
    ham: ["CQ", "DE", "CUL", "TU", "73", "OK", "YES", "NO"],
    "q-codes": ["QTH", "QRZ", "QSL", "QSO", "QRS", "QRQ", "QRM", "QRN", "QSB", "QRV", "QSY", "QRT"],
    distress: ["SOS", "MAYDAY"],
    survival: ["HELP", "INJURED", "WATER", "HERE", "FOLLOW"],
  };
  const PROS = GROUPS.prosigns;

  /* The owner's callsign, kept with the app (on a watch, a property
     set from Garmin Connect too): one press from add to put it on,
     and what the scripts sign with. Saved from saved ›, the message on
     as it stands (one word: K1ABC, K1ABC/P) */
  let callsign = "";
  const CALL = /^[A-Z0-9/]+$/;

  /* Scripts: the exchanges said the same way every time, ready made,
     signed with the callsign (ME). Short, so they fit the rings with
     room for what's added round them:

       cq       calling anyone: CQ three times, the call twice, K over
       qrl?     is this frequency in use? asked before calling
       answer   back to a station that called: DE the call, K
       report   the signal report, 5NN (599 cut), and over
       73       the sign-off: thanks, best wishes, end of contact */
  const SCRIPTS = [
    ["cq", "CQ CQ CQ DE ME ME K"],
    ["qrl?", "QRL? DE ME"],
    ["answer", "DE ME ME K"],
    ["report", "UR 5NN 5NN <BT> K"],
    ["73", "TU 73 DE ME <SK>"],
  ];
  const signed = text => text.replace(/\bME\b/g, callsign);
  function scriptsScreen() {
    return listScreen({
      name: "scripts", title: "scripts",
      items: SCRIPTS.map(([label, text]) => ({
        label, get text() { return signed(text); },
        get off() { return /\bME\b/.test(text) && !callsign; }, why: "save a callsign first: saved ›",
      })),
      choose: item => { add(item.text); backTo("station"); },
      /* what goes out, signed; unsigned, the list's name */
      ring: item => item.off ? "scripts" : item.text,
    });
  }

  function addScreen() {
    return listScreen({
      name: "add", title: "add",
      items: [
        { get label() { return `time · ${clock(":")}`; }, go: () => { add(clock()); backTo("station"); } },
        { get label() { return `callsign · ${callsign || "none"}`; }, get off() { return !callsign; }, why: "save one: saved › as callsign", go: () => { add(callsign); backTo("station"); } },
        ...Object.keys(GROUPS).map(g => ({ label: `${g} ›`, go: () => open(groupScreen(g)) })),
        { label: "scripts ›", go: () => open(scriptsScreen()) },
        { label: "saved ›", go: () => open(savedScreen()) },
      ],
      choose: item => item.go(),
      /* the callsign, chosen, rung as it'd go out; otherwise add */
      ring: item => item.label.startsWith("callsign") && callsign ? callsign : "add",
      detail: draftLine,
    });
  }
  /* a group: START puts the chosen one on, and it's back to the station.
     The chosen one rung, not the group's name: it's what goes on */
  function groupScreen(group) {
    return listScreen({
      name: "presets", title: group,
      items: GROUPS[group].map(text => ({ text, label: text })),
      choose: item => { add(item.text); backTo("station"); },
      ring: item => item.text,
    });
  }
  /* saved: the message on now kept first (or kept as the callsign),
     then what's been kept */
  function savedScreen() {
    const now = draft.trim();
    return listScreen({
      name: "saved", title: "saved",
      items: [
        { label: "save this message", off: !now || saved.includes(now), why: now ? "already saved" : "nothing to save", go: () => { saved.push(now); keep(); tip("saved"); leave(); open(savedScreen()); } },
        { label: "save as callsign", off: !CALL.test(now) || now === callsign,
          why: !now ? "nothing to save" : now === callsign ? "already your callsign" : "one word: letters, figures, /",
          go: () => { callsign = now; keep(); tip(`callsign ${now}`); leave(); open(savedScreen()); } },
        ...saved.map(text => ({ text, label: clip(text), go: () => { add(text); backTo("station"); } })),
      ],
      choose: item => item.go(),
      /* a saved one is rung, as it'd go out; save this message, the
         list's name, and the message on under it */
      ring: item => item.text ?? "saved",
      detail: item => item.text ? null : draftLine(),
    });
  }

  /*
   * History: each message sent, a plain row of text on a tape, a
   * dashed rule between, as the web station's tape lists them (no
   * marks: a list of many reads best as words); the newest last and
   * first chosen, so the first DOWN is clear all. START on one: load
   * it (in place of what's there), add it to saved, or clear it
   *
   *     CQ CQ
   *   - - - - - - - -
   *     SOS                  ← the newest, chosen
   *   - - - - - - - -
   *     clear all history
   */
  function historyScreen() {
    if (!history.length) return listScreen({ name: "history", title: "history", items: [{ label: "nothing sent yet", off: true }], choose: () => { } });
    let sure = false;
    return listScreen({
      name: "history", title: "history", tape: true, start: history.length - 1,
      items: [
        ...history.map((text, i) => ({ text, label: clip(text), go: () => open(historyItem(i)) })),
        { get label() { return sure ? "sure? START again" : "clear all history"; }, quiet: true, go: () => {
          if (!sure) { sure = true; draw(); return; }
          history.length = 0; keep(); leave(); open(historyScreen());
        } },
      ],
      choose: item => item.go(),
    });
  }
  function historyItem(i) {
    const text = history[i];
    return listScreen({
      name: "history-item", title: clip(text),
      items: [
        { label: "load", go: () => { draft = text; backTo("station"); } },
        { label: "add to saved", off: saved.includes(text), why: "already saved", go: () => { saved.push(text); keep(); tip("saved"); leave(); } },
        { label: "clear", go: () => { history.splice(i, 1); keep(); leave(); leave(); open(historyScreen()); } },
      ],
      choose: item => item.go(),
      /* its name the message: rung whole (the title's clipped) */
      ring: () => text,
    });
  }

  /* ================= ref: the tree, the chart, the characters ================= */

  function refScreen() {
    return listScreen({
      name: "ref", title: "ref",
      items: [{ label: "tree", go: () => open(treeScreen()) }, { label: "chart", go: () => open(chartScreen()) }, { label: "characters", go: () => open(referenceScreen()) }],
      choose: item => item.go(),
    });
  }

  /* Chart: the letters as a coin has them, in rows, each with its marks
     over it (read the marks, then what they make). UP and DOWN go
     through them, each sounding; START opens the one lit, its page in
     characters (BACK, the chart again); a tap lights one, a tap on the
     one lit opens it */
  const CHART = ["ABCDE", "FGHIJ", "KLMNO", "PQRST", "UVWX", "YZ"];
  function chartScreen() {
    let at = 0;
    const sound = () => send([[ENCODE[LETTERS[at]]]]);
    const page = () => open(referenceScreen(CHARS.indexOf(LETTERS[at])));
    return {
      name: "chart",
      render(el) {
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 240 240");
        svg.setAttribute("class", "chart");
        let body = "";
        CHART.forEach((row, r) => {
          const y = 52 + r * 29;
          [...row].forEach((ch, c) => {
            const x = 120 + (c - (row.length - 1) / 2) * 36, code = ENCODE[ch];
            const on = LETTERS[at] === ch;
            body += `<g class="cell${on ? " on" : ""}" data-ch="${ch}"><rect class="hit" x="${x - 17}" y="${y - 13}" width="34" height="27"/><text x="${x}" y="${y + 7}">${ch}</text>`;
            const w = [...code].reduce((s, m) => s + (m === "." ? 3 : 8) + 1.5, -1.5);
            let mx = x - w / 2;
            for (const m of code) {
              const mw = m === "." ? 3 : 8;
              body += `<rect class="m ${m === "." ? "dot" : "dash"}" x="${mx}" y="${y - 9}" width="${mw}" height="3"/>`;   // over the letter
              mx += mw + 1.5;
            }
            body += "</g>";
          });
        });
        svg.innerHTML = body;
        el.append(svg);
      },
      press(button, down) {
        if (!down) return ["up", "down", "start"].includes(button);
        if (button === "up" || button === "down") { at = (at + (button === "up" ? 25 : 1)) % 26; sound(); draw(); return true; }
        if (button === "start") { page(); return true; }
        return false;
      },
      tap(event, down) {
        const cell = event.target.closest("[data-ch]");
        if (!down || !cell) return;
        if (LETTERS[at] === cell.dataset.ch) { page(); return; }
        at = LETTERS.indexOf(cell.dataset.ch); sound(); draw();
      },
    };
  }

  /* ================= practice: send, and copy by ear ================= */

  /* Copy: a character sounded (or buzzed), keyed back by ear; right,
     the next; wrong, the right one shown, and it again. START plays it
     again. From the first letters of the order, more as you go on */
  function copyScreen() {
    let pool = 6, ch = null, verdict = "", streak = 0, keyed = "";
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const keyer = createKeyer({
      onMark: code => { if (verdict !== "right") { keyed = code; verdict = ""; draw(); } },
      onLetter: code => answer(code),
      onWord: () => { },
    });
    function next() {
      ch = pick(ORDER.slice(0, pool));
      verdict = ""; keyed = "";
      draw();
      setTimeout(() => send([[ENCODE[ch]]]), 400);
    }
    function answer(code) {
      if (verdict === "right") return;
      if (code === ENCODE[ch]) {
        learned(ch); verdict = "right"; streak++;
        if (streak % 5 === 0) pool = Math.min(ORDER.length, pool + 1);
        draw();
        setTimeout(next, 700);
      } else {
        verdict = "wrong"; streak = 0; keyed = "";
        draw();
        setTimeout(() => send([[ENCODE[ch]]]), 300);
      }
    }
    return {
      name: "copy",
      enter: next,
      leave: () => keyer.reset(),
      cover: () => keyer.reset(),
      render(el) {
        el.append(html("div", { class: "title" }, `copy · ${streak} in a row`));
        el.append(html("div", { class: `target${verdict ? "" : " unknown"}` }, verdict ? ch : "?"));
        const m = html("div", { class: `marks big ${verdict === "wrong" ? "wrong" : ""}` });
        m.innerHTML = marksOf(verdict === "wrong" ? ENCODE[ch] : keyed);
        el.append(m);
        el.append(html("div", { class: "hint" }, verdict === "wrong" ? `it was ${ch}: again` : verdict === "right" ? "right" : "key what you hear · START again"));
        keyPads(el, { r: 110 });
        el.append(progressRing(verdict ? null : ch));
      },
      press(button, down) {
        if (button === "start") { if (down) send([[ENCODE[ch]]]); return true; }
        if (down && (button === "up" || button === "down")) stop();
        return keyer.press(button, down);
      },
      tap(event, down) { keyer.tap(event, down); },
    };
  }

  /* START turns it to the next order, in place; the ring follows */
  const orderItem = { get label() { return `order · ${ORDERS[orderAt].name}`; }, go: () => { setOrder((orderAt + 1) % ORDERS.length); draw(); } };
  function practiceScreen() {
    return listScreen({
      name: "practice", title: "practice",
      items: [
        { label: "send", go: () => open(learnScreen()) },
        { label: "copy", go: () => open(copyScreen()) },
        orderItem,
      ],
      detail: () => progressRing(null),
      /* the edge is what's learned here, not the chosen one's marks */
      ring: null,
      choose: item => item.go(),
    });
  }

  /* ================= game: dot dash ================= */

  /*
   * Key dash (/dash/, js/dash/main.js), as a 1.3-inch round has room
   * for: the same run and the same rules, less the page round it (no
   * texts to choose, no stroke letters riding over the runner, no
   * share). A dot is a hurdle, jumped (UP, the dit paddle); a dash a
   * beam at head height as long as a dash, ducked under (DOWN held,
   * the dah paddle). Each press sounds its mark, as the web's does.
   *
   *               R A I N              the word, what's cleared lit
   *              ▭▭▭                   the strikes
   *     ●   ▮   ▔▔▔▔▔ ●  ●  ▮          hurdle, beam, crumbs, hurdle
   *   ━━━━━━━━━━━━━━━━━━━━━━━
   *             12 · 7 wpm             marks, and the speed
   *               ● ● ○                crumbs in a row
   *
   * As the web's: the marks laid out as keyed, with room inside a
   * letter to learn in (ROOM); a brass crumb after every dash, taken
   * standing, three in a row and it goes bronze (a mark worth two); a
   * hit is a strike and a stumble (down to 5 wpm, back up 1.5 a
   * second), then a moment's grace; a jump come down early steps on the
   * hurdle (no strike, but not clean); a letter cleared clean heals a
   * third. And ramp, on from the start: every word cleared clean is a
   * wpm faster, from 5.
   */
  const DASH_WORDS = ["THE", "AND", "FOR", "YOU", "NOT", "ARE", "BUT", "ALL", "CAN", "ONE", "OUT", "DAY", "GET", "HOW", "NEW", "NOW",
    "OLD", "SEE", "TWO", "WAY", "TIME", "GOOD", "HERE", "NAME", "RAIN", "WIND", "SEND", "KEY", "CODE", "DOT", "DASH", "TONE", "WIRE",
    "SHIP", "MOON", "STAR", "EAST", "WEST", "RADIO", "SOS", "CQ", "TEST", "MORSE", "OK", "YES", "MOM", "TOO"];
  const DASH_BEST = "dot-dash:watch-dash-best";
  function gameScreen() {
    /* the run, in the screen's units (240 across), the web's scaled */
    const U = 22, GROUND = 157, RUNNER = 64, R = 9;
    const HURDLE = { w: 8, h: 18 };
    const BEAM = { y: GROUND - 25, h: 6 };       // its foot below the head standing, above it ducked
    const POINT = { y: GROUND - 14, r: 2.5 };
    const JUMP_H = 34, GRACE = 1500, DROP = 160, START = 5;
    const ROOM = { inner: 2, dashToDot: 2.5, beamEnds: 0.5 * U, point: 6 };
    const STUMBLE = { to: 5, ms: 250, back: 1.5 };
    const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

    let svg = null, layer = null, runner = null, wordEl = null, scoreEl = null, crumbsEl = null, strikes = null, thirds = 0;
    let state = "ready", frame = 0, last = 0, endedAt = 0, best = 0;
    let wpm = START, cruise = START, stumbleAt = -1, stumbleFrom = START, graceUntil = 0;
    let x = 0, laidTo = 0, obstacles = [], points = [];
    let jumpAt = -1, air = 0, ducking = false, step = null, dropAt = -1, dropFrom = 0;
    let marks = 0, cleared = 0, row = 0, shown = null;
    try { best = Number(localStorage.getItem(DASH_BEST)) || 0; } catch { }

    const unitMs = () => 1200 / wpm;
    const pxPerMs = () => U / unitMs();
    const jumpMs = () => Math.min(520, Math.max(170, 1.7 * unitMs()));
    /* the runner's circle against a hurdle's box, as the web's */
    const across = sx => Math.max(0, sx - RUNNER, RUNNER - (sx + HURDLE.w));
    const touches = (sx, a) => {
      const cy = GROUND - a - R, dy = Math.max(0, GROUND - HURDLE.h - cy, cy - GROUND);
      return across(sx) ** 2 + dy ** 2 < (R - 0.5) ** 2;
    };
    const restOn = sx => HURDLE.h - R + Math.sqrt(Math.max(0, R * R - across(sx) ** 2));
    const low = from => (from > STUMBLE.to ? STUMBLE.to : Math.max(3, from * 0.6));

    /* a word's marks in units, ROOM between marks in a letter */
    function layout(codes) {
      const out = [];
      let at = 0;
      codes.forEach((code, k) => {
        if (k) at += 3;
        [...code].forEach((m, i) => {
          if (i) at += code[i - 1] === "-" && m === "." ? ROOM.dashToDot : ROOM.inner;
          const len = m === "." ? 1 : 3;
          out.push({ start: at, end: at + len, mark: m, letter: k, index: i });
          at += len;
        });
      });
      return { marks: out, duration: at };
    }

    /* the next word, laid out ahead from x0, its crumbs after its dashes */
    function lay(x0) {
      const text = DASH_WORDS[Math.floor(Math.random() * DASH_WORDS.length)];
      const codes = [...text].map(ch => ENCODE[ch]);
      const word = { text, codes, hits: 0, bad: new Set() };
      const { marks: timed, duration } = layout(codes);
      timed.forEach((m, i) => {
        const dot = m.mark === ".";
        const o = { x: x0 + m.start * U, w: dot ? HURDLE.w : (m.end - m.start) * U, dot, word, letter: m.letter,
          last: m.index === codes[m.letter].length - 1 };
        o.el = svgEl("rect", { class: `ob ${dot ? "dot" : "dash"}`, width: o.w, height: dot ? HURDLE.h : BEAM.h, y: dot ? GROUND - HURDLE.h : BEAM.y });
        layer?.append(o.el);
        obstacles.push(o);
        const next = timed[i + 1];
        if (!dot) {
          const inLetter = next && next.letter === m.letter;
          const afters = !inLetter ? [1] : next.mark === "." ? [0.6, 1.3] : [(next.start - m.end) / 2];
          for (const after of afters) {
            const p = { x: x0 + (m.end + after) * U, el: svgEl("circle", { class: "point", r: POINT.r, cy: POINT.y }) };
            layer?.append(p.el);
            points.push(p);
          }
        }
      });
      return x0 + (duration + 7) * U;
    }

    function reset() {
      cancelAnimationFrame(frame);
      for (const o of [...obstacles, ...points]) o.el.remove();
      obstacles = []; points = [];
      state = "ready"; wpm = cruise = START; stumbleAt = -1; graceUntil = 0;
      x = 0; jumpAt = -1; air = 0; ducking = false; step = null; dropAt = -1;
      marks = 0; cleared = 0; row = 0; thirds = 0; shown = null;
      strikes?.reset();
      laidTo = 150;
      while (laidTo < 500) laidTo = lay(laidTo);
    }

    /* each piece where it is; the word coming, the score, the crumbs */
    function place(now = 0) {
      if (!svg) return;
      for (const o of obstacles) o.el.setAttribute("x", (o.x - x).toFixed(1));
      for (const p of points) p.el.setAttribute("cx", (p.x - x).toFixed(1));
      runner.setAttribute("transform", `translate(${RUNNER} ${GROUND - air}) scale(1 ${ducking && !step ? 0.5 : 1})`);
      runner.classList.toggle("grace", now < graceUntil);
      svg.classList.toggle("bronzed", row >= 3);
      const next = obstacles.find(o => !o.done);
      if (next && shown !== next.word) {
        shown = next.word;
        wordEl.innerHTML = [...next.word.text].map(ch => `<tspan>${ch}</tspan>`).join(" ");
      }
      if (next) [...wordEl.children].forEach((s, i) => s.setAttribute("class", i < next.letter ? "cleared" : i === next.letter ? "here" : ""));
      scoreEl.textContent = state === "ready" ? "UP or DOWN to run" : `${marks} · ${Math.round(wpm)} wpm`;
      [...crumbsEl.children].forEach((c, i) => c.classList.toggle("on", i < Math.min(row, 3)));
    }

    function strike(n) { thirds = Math.min(9, thirds + n); return strikes.add(n); }
    function tick(now) {
      const dt = Math.min(50, now - last);
      last = now;
      /* the speed: down in a stumble, then back up to cruise */
      if (stumbleAt >= 0 && now - stumbleAt < STUMBLE.ms) {
        const k = (now - stumbleAt) / STUMBLE.ms;
        wpm = stumbleFrom + (low(stumbleFrom) - stumbleFrom) * (1 - (1 - k) ** 2);
      } else { stumbleAt = -1; wpm = Math.min(cruise, wpm + STUMBLE.back * dt / 1000); }
      x += pxPerMs() * dt;
      while (laidTo - x < 400) laidTo = lay(laidTo);

      /* the runner: an arc while jumping; along a hurdle's top on a step,
         then dropping off its far side */
      const phase = jumpAt >= 0 ? (now - jumpAt) / jumpMs() : 1;
      let lift = phase < 1 ? Math.sin(phase * Math.PI) * JUMP_H : 0;
      if (phase >= 1) jumpAt = -1;
      if (step) {
        const sx = step.x - x;
        if (sx + step.w > RUNNER - R) lift = Math.max(lift, restOn(sx));
        else { step = null; dropAt = now; dropFrom = lift; }
      }
      if (dropAt >= 0) {
        const k = (now - dropAt) / DROP;
        if (k >= 1) dropAt = -1;
        else lift = Math.max(lift, dropFrom * (1 - k * k));
      }
      air = lift;

      for (const o of obstacles) {
        const sx = o.x - x;
        const over = o.dot ? touches(sx, air)
          : sx + ROOM.beamEnds < RUNNER + R - 2 && sx + o.w - ROOM.beamEnds > RUNNER - R + 2;
        if (!o.done && !o.hit && !o.excused && !o.stepped && over) {
          if (o.dot && GROUND - air - R <= GROUND - HURDLE.h) {
            /* come down on it early: a step, ridden off; keyed, not clean */
            o.stepped = true; o.word.bad.add(o.letter);
            step = o; jumpAt = -1; row = 0;
            air = Math.max(air, restOn(sx));
          } else if (o.dot || !ducking) {
            if (now < graceUntil) { o.excused = true; o.el.classList.add("excused"); }
            else {
              o.hit = true; o.word.hits++; o.word.bad.add(o.letter);
              o.el.classList.add("hit");
              stumbleAt = now; stumbleFrom = wpm; graceUntil = now + GRACE; row = 0;
              if (strike(3)) return end();
            }
          }
        }
        if (!o.done && sx + o.w < RUNNER - R) {
          o.done = true;
          if (!o.hit && !o.excused) marks += row >= 3 ? 2 : 1;
          if (o.last) {
            if (!o.word.bad.has(o.letter)) { thirds = Math.max(0, thirds - 1); strikes.heal(1); }
            /* ramp: a word cleared clean, and the next is a wpm faster */
            if (o.letter === o.word.codes.length - 1) { cleared++; if (!o.word.hits && cruise < 40) cruise++; }
          }
        }
      }
      /* the crumbs: taken standing as the runner passes, missed ducked */
      for (const p of points) {
        if (p.done) continue;
        const sx = p.x - x;
        if (Math.abs(sx - RUNNER) < ROOM.point && !ducking && air < 8) { p.done = true; p.el.classList.add("taken"); row++; }
        else if (sx < RUNNER - R - 2) { p.done = true; p.el.classList.add("missed"); row = 0; }
      }
      const keep = o => { if (o.x - x + (o.w ?? 0) < -40) { o.el.remove(); return false; } return true; };
      obstacles = obstacles.filter(keep);
      points = points.filter(keep);
      place(now);
      frame = requestAnimationFrame(tick);
    }

    function run() { state = "running"; last = performance.now(); frame = requestAnimationFrame(tick); }
    function end() {
      cancelAnimationFrame(frame);
      out(false);
      state = "done"; endedAt = performance.now();
      if (marks > best) { try { localStorage.setItem(DASH_BEST, String(marks)); } catch { } }
      draw();
    }

    /* a key: sounds as sent (the dit a dit long, the dah as long as it's
       held); in a run the dit jumps, the dah held ducks; ready, either
       starts one; done, either runs again once the card has been seen */
    let duckTimer = 0, ducked = false;
    function key(lane, down) {
      if (!down) { if (lane === "-") { ducking = false; out(false); } return; }
      if (lane === ".") { out(true); setTimeout(() => out(false), unitMs()); }
      else out(true);
      if (state === "done") { if (performance.now() - endedAt > 900) { reset(); draw(); run(); } return; }
      if (state === "ready") run();
      if (lane === ".") { if (jumpAt < 0) jumpAt = performance.now(); }
      else ducking = true;
    }

    return {
      name: "game",
      enter: reset,
      leave: () => { cancelAnimationFrame(frame); out(false); },
      /* settings over a run: it waits, and goes on as they close */
      cover: () => { if (state === "running") { cancelAnimationFrame(frame); out(false); ducking = false; state = "paused"; } },
      uncover: () => { if (state === "paused") run(); },
      render(el) {
        if (state === "done") {
          const newBest = marks > best;
          if (newBest) best = marks;
          el.append(html("div", { class: "title" }, "dot dash"));
          el.append(html("div", { class: "target" }, String(marks)));
          el.append(html("div", { class: "hint" }, newBest && marks ? "marks · your best" : `marks · best ${best}`));
          el.append(html("div", { class: "hint" }, `${cleared} words · ${cruise} wpm`));
          el.append(html("div", { class: "hint" }, "a key runs again"));
          keyPads(el, { straight: false });
          svg = null;
          return;
        }
        svg = svgEl("svg", { viewBox: "0 0 240 240", class: "game" });
        svg.innerHTML = `<text class="word" x="120" y="66" text-anchor="middle"></text>
          <line class="ground" x1="0" y1="${GROUND}" x2="240" y2="${GROUND}"/>
          <g class="obs"></g>
          <g class="runner"><circle cx="0" cy="${-R}" r="${R}"/></g>
          <text class="score" x="120" y="84" text-anchor="middle"></text>
          <g class="crumbs">${[-8, 0, 8].map(dx => `<circle cx="${120 + dx}" cy="22" r="2.5"/>`).join("")}</g>`;
        el.append(svg);
        layer = svg.querySelector(".obs");
        runner = svg.querySelector(".runner");
        wordEl = svg.querySelector(".word");
        scoreEl = svg.querySelector(".score");
        crumbsEl = svg.querySelector(".crumbs");
        shown = null;
        /* a redraw mid-run (an option changed) keeps the run going */
        for (const o of [...obstacles, ...points]) layer.append(o.el);
        /* the strikes, as /hero's: three boxes filling by thirds */
        const boxes = html("div", { class: "strikes" });
        boxes.innerHTML = "<i></i><i></i><i></i>";
        el.append(boxes);
        strikes = createStrikes({ element: boxes });
        if (thirds) strikes.add(thirds);
        keyPads(el, { straight: false, rule: false });
        place();
      },
      /* START, the one key: a tap jumps (a dit), held past a moment it
         ducks (a dah) for as long as it's held. The moment is the
         clean key's two units, kept between 150 and 200 ms: a jump
         late by no more than a press takes anyway, a duck in time for
         a beam at the game's slow speeds; each pad lights as its mark
         goes */
      press(button, down) {
        if (button !== "start") return false;
        /* the pads are the sheet's up and down: held, a redraw lights them */
        const lit = (zone, on) => {
          const b = zone === "dot" ? "up" : "down";
          held[on ? "add" : "delete"](b);
          screen.querySelectorAll(`[data-b="${b}"]`).forEach(e => e.classList.toggle("down", on));
        };
        if (down) {
          clearTimeout(duckTimer);
          duckTimer = setTimeout(() => { duckTimer = 0; ducked = true; lit("dash", true); key("-", true); }, Math.max(150, Math.min(200, 2 * unitMs())));
          return true;
        }
        if (ducked) { ducked = false; lit("dash", false); key("-", false); return true; }
        if (duckTimer) {
          clearTimeout(duckTimer); duckTimer = 0;
          lit("dot", true); setTimeout(() => lit("dot", false), 120);
          key(".", true); key(".", false);
        }
        return true;
      },
    };
  }

  /*
   * Settings, style and playback, the station menu's three (the main
   * menu's settings has all three in one). START turns a choice to
   * the next, in place; one with › opens its list at the one set,
   * START picks and comes back. The defaults first:
   *
   *   settings
   *     key · iambic b ›  iambic b · tap · straight · bug · iambic a ·
   *                       ultimatic · text
   *     keyboard ›        key · text's: dial a-z · dial etaoin · grid
   *                       a-z · grid qwerty · grid etaoin (grey till
   *                       the key is text)
   *     wpm · 12 ›        the letters' speed, 5 to 40
   *     farns · 12 ›      the overall speed, the gaps stretched; never
   *                       over wpm, and it follows wpm while they're one
   *     pitch · 600 ›     400 to 1000 Hz
   *     prosigns · off    .-.-. reads <AR>, not +; the keyboards have them
   *     cut · off         5NN reads 599; a digit put on goes out cut
   *   style
   *     view · rings      rings · tree
   *     show · both       both · morse · text
   *     marks · blocks    blocks · round · squircle  } grey with show
   *     draw · solid      solid · outline · ·–       } text (·– draws
   *                       outline is low power's       no shapes, so
   *                                                    marks too)
   *     mode · dark       dark · light
   *   playback
   *     sound · on        the outputs: the tone, the screen lit, the buzz
   *     light · off
   *     vibrate · on
   *     beacon · off      on, every send goes round again till a button
   *     every · 3 s ›     the beacon's gap, held START's too
   */
  const WPMS = [5, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40];
  const PITCHES = [400, 500, 550, 600, 650, 700, 800, 900, 1000];
  const GAPS = [1, 2, 3, 5, 10, 30, 60];
  let beaconOn = false, beaconGap = 3;
  const onOff = on => on ? "on" : "off";
  const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  /* a list of choices, at the one set; START picks and comes back */
  const choices = (title, list, now, say, pick, detail) => listScreen({
    name: "setting", title, start: Math.max(0, list.indexOf(now)),
    items: list.map(v => ({ v, label: say(v) })),
    choose: item => { pick(item.v); keep(); leave(); },
    detail,
  });
  /* a sample of the sound as it's changed: a dah */
  const sample = () => setTimeout(() => send([["-"]]), 150);

  function keyItems() {
    const o = options;
    return [
      { get label() { return `key · ${keyName(keyOf())} ›`; }, go: () => open(choices("key", KEYS_, keyOf(), keyName, v => set("key", v))) },
      { get label() { return `keyboard · ${boardKind()} ›`; }, get off() { return keyOf() !== "text"; }, why: "for key · text", go: () => open(choices("keyboard", KEYBOARDS, boardKind(), v => v, v => set("keyboard", v))) },
      { get label() { return `wpm · ${o().wpm} ›`; }, go: () => open(choices("wpm", WPMS, o().wpm, v => `${v} wpm`, v => {
        const { wpm, fwpm } = o();
        set("wpm", v);
        if (fwpm >= wpm || fwpm > v) set("fwpm", v);
      })) },
      { get label() { return `farns · ${Math.min(o().fwpm, o().wpm)} ›`; }, go: () => open(choices("farns", WPMS.filter(v => v <= o().wpm), Math.min(o().fwpm, o().wpm), v => `${v} wpm`, v => set("fwpm", v))) },
      { get label() { return `pitch · ${o().pitch} ›`; }, go: () => open(choices("pitch", PITCHES, o().pitch, v => `${v} Hz`, v => { set("pitch", v); sample(); })) },
      { get label() { return `prosigns · ${onOff(o().pro)}`; }, go: () => set("pro", !o().pro) },
      { get label() { return `cut · ${onOff(o().cut)}`; }, go: () => set("cut", !o().cut) },
    ];
  }
  function styleItems() {
    const o = options, look = () => lookOf(o());
    const noShapes = () => show === "text" || look().draw === "·–";
    return [
      { get label() { return `view · ${view}`; }, go: () => { view = next(VIEWS, view); } },
      { get label() { return `show · ${show}`; }, go: () => { show = next(SHOWS, show); } },
      { get label() { return `marks · ${styleOf(look())}`; }, get off() { return noShapes(); }, get why() { return show === "text" ? "marks are hidden" : "·– draws no shapes"; }, go: () => {
        const names = Object.keys(STYLES), [dits, dahs] = STYLES[next(names, styleOf(look()))] ?? STYLES.blocks;
        set("dits", dits); set("dahs", dahs);
      } },
      { get label() { return `draw · ${look().draw}`; }, get off() { return show === "text"; }, why: "marks are hidden", go: () => set("draw", next(DRAWS, look().draw)) },
      { get label() { return `mode · ${o().mode ?? "dark"}`; }, go: () => set("mode", o().mode === "light" ? "dark" : "light") },
    ];
  }
  function playbackItems() {
    const o = options;
    return [
      { get label() { return `sound · ${onOff(o().sound)}`; }, go: () => { toggle("sound"); if (o().sound) sample(); } },
      { get label() { return `light · ${onOff(o().flash)}`; }, go: () => toggle("flash") },
      { get label() { return `vibrate · ${onOff(o().buzz)}`; }, go: () => toggle("buzz") },
      { get label() { return `beacon · ${onOff(beaconOn)}`; }, go: () => { beaconOn = !beaconOn; } },
      { get label() { return `every · ${beaconGap} s ›`; }, go: () => open(choices("beacon every", GAPS, beaconGap, v => `${v} s`, v => { beaconGap = v; })) },
    ];
  }
  /* style's sample is its ring: the chosen one in the shapes chosen,
     changing as START turns them */
  const settingsList = (name, title, items, detail, place) => Object.assign(
    listScreen({ name, title, items, remember: true, place, choose: item => { item.go(); keep(); draw(); }, detail }), { settings: true });
  /* the station menu's three, and the main menu's all in one */
  const settingsScreen = () => settingsList("settings", "settings", keyItems());
  const styleScreen = () => settingsList("style", "style", styleItems());
  const playbackScreen = () => settingsList("playback", "playback", playbackItems());
  const allSettingsScreen = () => settingsList("settings", "settings", [
    ...keyItems(),
    { label: "style ›", go: () => open(styleScreen()) },
    { label: "playback ›", go: () => open(playbackScreen()) },
  ]);
  /* LIGHT, anywhere but the station (whose menu has them): the
     settings that apply there. Practice's order and how it keys; the
     reference's speed and pitch (and the key, to look one up); the
     game's outputs; everywhere else, all of them */
  const subs = [{ label: "style ›", go: () => open(styleScreen()) }, { label: "playback ›", go: () => open(playbackScreen()) }];
  function settingsFor(name) {
    const keys = keyItems(), [key, keyboard, wpm, farns, pitch] = keys;
    if (["practice", "learn", "copy"].includes(name))
      return settingsList("settings", "settings", [orderItem, key, wpm, farns, pitch, ...subs], null, "settings/practice");
    if (["ref", "tree", "chart", "reference"].includes(name))
      return settingsList("settings", "settings", [key, wpm, farns, pitch, ...subs], null, "settings/ref");
    if (name === "game")
      return settingsList("settings", "settings", [...playbackItems().slice(0, 3), subs[0]], null, "settings/game");
    return allSettingsScreen();
  }

  /* kept on the device, as a watch's Application.Storage keeps them:
     the settings that are the app's own (the sheet keeps its
     controls'), what's been sent and what's been saved, the callsign */
  const KEEP = "dot-dash:watch-app";
  function keep() {
    try { localStorage.setItem(KEEP, JSON.stringify({ view, show, beaconOn, beaconGap, history: history.slice(-50), saved, callsign })); } catch { }
  }
  try {
    const k = JSON.parse(localStorage.getItem(KEEP) ?? "null");
    if (k) {
      if (VIEWS.includes(k.view)) view = k.view;
      if (SHOWS.includes(k.show)) show = k.show;
      beaconOn = !!k.beaconOn;
      if (GAPS.includes(k.beaconGap)) beaconGap = k.beaconGap;
      history.push(...(k.history ?? [])); saved.push(...(k.saved ?? []));
      if (typeof k.callsign === "string" && CALL.test(k.callsign)) callsign = k.callsign;
    }
  } catch { }

  const SCREENS = { station: stationScreen, ref: refScreen, practice: practiceScreen, game: gameScreen,
    add: addScreen, saved: savedScreen, history: historyScreen, style: styleScreen, playback: playbackScreen,
    tree: treeScreen, chart: chartScreen, characters: referenceScreen, learn: learnScreen, copy: copyScreen,
    settings: allSettingsScreen, menu: stationMenu };

  /* ---------- the sheet's buttons, pressed (what each screen takes) ---------- */
  function hit(button, down) {
    held[down ? "add" : "delete"](button);
    screen.querySelectorAll(`[data-b="${button}"]`).forEach(e => e.classList.toggle("down", down));
    if (top().press?.(button, down)) return;
    if (button === "back" && down && stack.length > 1) leave();
  }
  const tap = button => { hit(button, true); hit(button, false); };

  /*
   * ---------- the watch's buttons, as a fēnix 6 hands them over ----------
   *
   * What each of the five does depends on where it is (the top of
   * this file); route makes it the sheet's button the screen takes.
   * What the watch keeps for itself it keeps here too: LIGHT never
   * comes, DOWN and BACK held half a second are gone (a word says
   * where; their letting go never comes), and UP held a second is the
   * menu (its letting go comes, and does nothing).
   *
   *   on a screen that keys      START  the key ("down")
   *   (station, characters,      DOWN   ▷ ("start", on letting go)
   *    send, copy)               UP     the station's ⟲ from the top
   *                              BACK   ⌫ / stop / back (letting go)
   *   tree                       START  a tap . , held -
   *                              DOWN   sound it
   *   game                       START  its own (a tap jumps, held ducks)
   *   a list, the chart; text    UP DOWN START as they are
   */
  const WATCH = { taken: 500, menu: 1000 };
  const KEYING = ["station", "reference", "learn", "copy"];
  const btn = {};   // a watch button: down since, its timer, and whether the watch took it
  function route(button, down) {
    const b = btn[button] ??= { at: 0, timer: 0, taken: false, sent: false };
    const name = top().name, texting = keyOf() === "text";
    const keying = KEYING.includes(name) && !(name === "station" && texting);
    if (down) {
      if (b.at) return;
      Object.assign(b, { at: performance.now(), taken: false, sent: false });
    } else {
      if (!b.at) return;
      clearTimeout(b.timer); b.timer = 0;
      const ms = performance.now() - b.at;
      b.at = 0;
      if (b.taken) return;
      return release(button, b, ms, name, keying);
    }

    if (button === "light") { b.taken = true; tip("LIGHT · the watch's backlight", 1400); return; }
    /* held half a second, the watch has it */
    if (button === "down" || button === "back") {
      b.timer = setTimeout(() => {
        b.taken = true;
        if (b.sent) hit(button, false);
        tip(button === "down" ? "DOWN held · the watch's: phone audio" : "BACK held · the watch's: to the watch face", 1600);
      }, WATCH.taken);
    }
    if (button === "up") {
      b.timer = setTimeout(() => {
        b.taken = true;
        if (b.sent) hit("up", false);
        /* UP and START squeezed: no menu (found on the wrist) */
        if (btn.start?.at) return;
        if (top().name === "station") open(stationMenu());
        else if (!top().settings && top().name !== "menu") open(settingsFor(top().name));
      }, WATCH.menu);
    }
    if (button === "start") {
      if (keying) { b.sent = true; hit("down", true); }
      else if (name === "tree") { }
      else { b.sent = true; hit("start", true); }
      return;
    }
    /* UP, DOWN: a list moves as they go down (the watch's own next
       and previous come on the press) */
    if ((button === "up" || button === "down") && !keying && name !== "tree") { b.sent = true; hit(button, true); }
  }
  function release(button, b, ms, name, keying) {
    if (b.sent) return hit(button === "start" && keying ? "down" : button, false);
    const station = name === "station" ? top() : null;
    if (button === "start" && name === "tree") return tap(ms < times().dahAt ? "up" : "down");
    if (button === "down") return tap("start");
    if (button === "up") { if (station) station.fromTop(); return; }
    if (button === "back") {
      if (station?.live()) return station.stop();
      if (station?.empty()) return tip("BACK · on the watch, the app closes", 1400);
      return tap("back");
    }
  }

  function press(button, down) {
    watch.querySelector(`[data-button="${button}"]`)?.classList.toggle("down", down);
    screen.querySelectorAll(`[data-hw="${button}"]`).forEach(e => e.classList.toggle("down", down));
    route(button, down);
  }
  for (const b of watch.querySelectorAll("[data-button]")) {
    b.addEventListener("pointerdown", e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); press(b.dataset.button, true); });
    for (const type of ["pointerup", "pointercancel"]) b.addEventListener(type, () => press(b.dataset.button, false));
  }
  /* the keyboard: Space is START too, a key under the thumb */
  const KEYS = { ArrowUp: "up", ArrowDown: "down", Digit1: "up", Digit3: "down", Numpad1: "up", Numpad3: "down", Enter: "start", Space: "start", Escape: "back", Backspace: "back", KeyL: "light" };
  addEventListener("keydown", e => {
    const b = KEYS[e.code];
    if (!b || e.repeat || e.target.closest?.("select, input")) return;
    e.preventDefault();
    press(b, true);
  });
  addEventListener("keyup", e => { const b = KEYS[e.code]; if (b) press(b, false); });

  /* the station is the app's home: open, it's there */
  open(stationScreen());
  return {
    home() { while (stack.length > 1) leave(); },
    open: name => open(SCREENS[name]()),
    redraw: draw,
    press,
  };
}
