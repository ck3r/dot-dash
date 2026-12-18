/*
 * The profile (the ring at the top right of every bar): a callsign,
 * your keying and how the site looks, kept on this device. No
 * account, nothing sent: the same promise as the tape.
 *
 *   mountProfile() → { openProfile(open) }     the bar's (js/shared/nav.js),
 *                                              on every page: the ring
 *                                              made a button, the popup
 *                                              (#profile-pop) made here
 *   useProfile({ stats, wear, openSettings })   the station's: its live
 *     → { … }                                  counts, its own layer
 *                                              (js/station/layer.js)
 *                                              shuts the popup, and its
 *                                              settings a word away
 *   openProfile(true, "preferences")           opened at a part of it,
 *                                              flashed brass to say "here"
 *                                              (the tray's "preferences…",
 *                                              a link's #preferences: PARTS)
 *
 * One popup, the same everywhere: the station's counts and wear are
 * read from this device's storage on any other page (js/shared/stats.js,
 * js/shared/wear.js, reading only), so the ring opens the same thing
 * on the reference, a game or the manual.
 *
 *   ┌ profile ─────────────────── × ┐
 *   │ callsign  [ KD9XYZ    ]       │
 *   │ since 3 Nov 2026              │
 *   │ letters  310   words   52     │
 *   │ lines     18   fixes   23     │
 *   │ keying  14 min   speed 18 wpm │
 *   │ most     E T A I N            │
 *   │ slowest  Q Y X                │
 *   │ each letter                   │   practice's and the games' tries,
 *   │ A B E K M N R S T U           │   a character at a time (its colour
 *   │ K  12 tries, 10 right (83%)   │   how often it's right); tapped,
 *   │    16 wpm, marks 72% true …   │   its counts under it
 *   │ wear                          │
 *   │ ┌──────────┐ ┌──────────────┐ │   dit and dah as on the pad,
 *   │ │   ▒▓  •  │ │      ━  ░▒   │ │   worn where the finger lands
 *   │ │   dit    │ │     dah      │ │   (js/shared/wear.js)
 *   │ └──────────┘ └──────────────┘ │
 *   │ [clear stats]                 │
 *   │ - - - - - - - - - - - - - - - │
 *   │ PREFERENCES  settings… [reset]│   how it looks, every page's
 *   │                               │   (settings…: the station's tray):
 *   │ [x] color [ ] invert [ ] wear │   back to as it came with reset
 *   │                               │   (wear: on the keys, key-wear.js)
 *   │ marks           ▬ ▪ ▬  ▪ ▬ ▪  │   how dits and dahs are drawn (below),
 *   │ style blocks ▾   draw solid ▾ │   a sample in the look chosen
 *   │ dits square ▾    dahs wedge ▾ │
 *   │ eye shown ▾                   │   the row you're not entering:
 *   │                               │   the tape's eye, the same setting
 *   │ - - - - - - - - - - - - - - - │
 *   │ on another device             │   the profile as a file (below)
 *   │ [save to a file] [load a file]│
 *   │ - - - - - - - - - - - - - - - │
 *   │ the android app (beta)        │   a mail to cq+beta@, as the app
 *   │ [join the beta]  more…        │   page's (/app/#beta); not in the
 *   │ - - - - - - - - - - - - - - - │   app, nor on an iPhone
 *   │          made by ck3r         │
 *   └───────────────────────────────┘
 *
 * With a callsign, the ring holds its first character, in bold
 * (docs/roadmap.md, Profiles: the frame of brass marks comes later).
 */
import { $, toast } from "./dom.js";
import { createStats } from "./stats.js";
import { createWear } from "./wear.js";
import { readLetters, clearLetters } from "./letter-stats.js";
import { summary } from "../core/letter-stats.js";
import { DITS, DAHS, DRAWS, STYLES, lookOf, styleOf } from "../core/marks.js";
import { inApp } from "../core/where.js";

/* the Android beta's waitlist: a mail the visitor sends from their own
   app, the same as the app page's join (/app/#beta, the privacy page) */
const BETA = "mailto:cq+beta@dot-da.sh?subject=Android%20beta&body=Add%20me%20to%20the%20Android%20beta.%0A%0AThe%20Google%20account%20I%20use%20for%20Play%20(if%20not%20this%20address)%3A%20%0A";
/* an iPhone or iPad (an iPad asks for the desktop site: a Mac with touch) */
const onIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const KEY = "dot-dash:profile";

/** @returns {{ callsign: string }} */
function loadProfile() {
  try {
    const saved = JSON.parse(/** @type {string} */ (localStorage.getItem(KEY)));   // (none: null)
    return { callsign: typeof saved?.callsign === "string" ? saved.callsign : "" };
  } catch { return { callsign: "" }; }
}

/* letters, digits and /, as callsigns are written: W1AW, VE3/G4ABC */
/** @param {string} text */
const tidy = text => text.toUpperCase().replace(/[^A-Z0-9/]/g, "").slice(0, 12);

/** @type {Intl.DateTimeFormatOptions} */
const DATE = { day: "numeric", month: "short", year: "numeric" };

const RING = `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="10" r="3.2"/><path d="M6.4 18.6c1.3-2.2 3.3-3.4 5.6-3.4s4.3 1.2 5.6 3.4"/></svg>`;
const X = `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>`;

/* the eye: the tape's (station/tape.js), kept as it keeps it
   ("dot-dash:tx-hide": false, true, or "collapsed") */
const EYES = ["shown", "hidden", "collapsed"];
const EYE = "dot-dash:tx-hide";
function eyeNow() {
  try {
    const saved = JSON.parse(/** @type {string} */ (localStorage.getItem(EYE)));   // (none: null)
    return saved === "collapsed" ? "collapsed" : saved === true || (saved && (saved.key || saved.type)) ? "hidden" : "shown";
  } catch { return "shown"; }
}

/** @type {(names: string[], labels?: Record<string, string>) => string} */
const options = (names, labels = {}) => names.map(n => `<option value="${n}">${labels[n] ?? n}</option>`).join("");
/** @param {string} code */
const sampleOf = code => [...code].map(m => `<span class="${m === "." ? "dot" : "dash"}">${m}</span>`).join("");

const POPUP = `
  <span class="frame-label" id="profile-title">profile</span>
  <button type="button" class="close" aria-label="close">${X}</button>
  <div class="pop-body profile-body">
  <label class="profile-call"><span>callsign</span>
    <input type="text" id="profile-call" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="none yet"></label>
  <p class="profile-note">Kept on this device, never sent: no account.</p>
  <p class="profile-since" id="profile-since"></p>
  <dl class="profile-stats">
    <dt>letters</dt><dd id="stat-letters"></dd>
    <dt>words</dt><dd id="stat-words"></dd>
    <dt>lines</dt><dd id="stat-lines"></dd>
    <dt>fixes</dt><dd id="stat-fixes"></dd>
    <dt>keying</dt><dd id="stat-time"></dd>
    <dt>speed</dt><dd id="stat-speed"></dd>
    <dt>most</dt><dd id="stat-most" class="wide"></dd>
    <dt>slowest</dt><dd id="stat-slowest" class="wide"></dd>
  </dl>
  <div class="profile-letters" id="profile-letters">
    <p class="profile-since">each letter</p>
    <p class="letter-chips" id="letter-chips" role="group" aria-label="each letter: tap one for its counts"></p>
    <dl class="profile-stats letter-detail" id="letter-detail" hidden></dl>
    <p class="profile-note" id="letters-note">Key letters in practice or a game and each one's counted here: how often it's right, how fast, how true its marks and gaps, and how long before the first key.</p>
  </div>
  <div class="profile-wear">
    <p class="profile-since">wear</p>
    <p class="profile-note" id="wear-note"></p>
    <div class="wear-keys" id="wear-keys">
      <figure class="wear-key" data-key="dit"><canvas aria-hidden="true"></canvas><figcaption><i class="mark dot"></i>dit</figcaption></figure>
      <figure class="wear-key" data-key="dah"><canvas aria-hidden="true"></canvas><figcaption><i class="mark dash"></i>dah</figcaption></figure>
    </div>
  </div>
  <p class="profile-note" id="profile-empty">Key something<span class="away"> at the station</span>: letters, words and fixes count from any key; speed and the slowest letters need a timed one (straight, bug, a paddle).</p>
  <button type="button" id="profile-clear" class="quiet popup-clear">clear stats</button>
  <div class="profile-prefs">
    <p class="profile-head"><span id="profile-prefs-title">preferences</span><span class="profile-head-end"><button type="button" id="profile-settings" class="profile-to" title="the station's settings: speed, sound, the key" hidden>settings…</button><button type="button" id="profile-reset" class="quiet">reset</button></span></p>
    <p class="profile-look">
      <label class="check" title="dits red, dahs blue; off, one colour (every page)"><input type="checkbox" id="opt-color" checked><span>color</span></label>
      <label class="check" title="the light theme: dark on paper (every page)"><input type="checkbox" id="opt-theme"><span>invert</span></label>
      <label class="check" title="the wear above, drawn on the station's dit and dah keys"><input type="checkbox" id="opt-wear-keys"><span>wear</span></label>
    </p>
    <div class="profile-marks">
      <p class="profile-since">marks <span class="marks-sample" aria-hidden="true">${sampleOf("-.-")}  ${sampleOf(".-.")}</span></p>
      <div class="marks-picks">
        <label class="pick">style<select id="marks-style">${options([...Object.keys(STYLES), "custom"])}</select></label>
        <label class="pick">draw<select id="marks-draw">${options(DRAWS, { typed: "·– typed" })}</select></label>
        <label class="pick">dits<select id="marks-dits">${options(DITS)}</select></label>
        <label class="pick">dahs<select id="marks-dahs">${options(DAHS)}</select></label>
      </div>
    </div>
    <div class="marks-picks eye-pick">
      <label class="pick" title="the row you're not entering (keying: the letters; typing: the Morse), on the tape, the pop-out and the media card: shown, hidden (bars), or collapsed. The tape's eye sets it too">eye<select id="pref-eye">${options(EYES)}</select></label>
    </div>
  </div>
  <div class="profile-file">
    <p class="profile-since">on another device</p>
    <div class="actions">
      <button type="button" id="profile-save" class="quiet">save to a file</button>
      <button type="button" id="profile-load" class="quiet">load a file</button>
      <input type="file" id="profile-file" accept=".json,application/json" hidden>
    </div>
    <p class="profile-note" id="profile-file-note">Your settings, stats and wear, and the games' bests; never your messages. Loading one replaces this device's.</p>
  </div>
  <div class="profile-beta" id="profile-beta">
    <p class="profile-since">the android app <span class="profile-tag">beta</span></p>
    <div class="actions">
      <a class="quiet" id="profile-join" href="${BETA}">join the beta</a>
      <a class="profile-more" href="/app/#beta">more…</a>
    </div>
    <p class="profile-note">Testers wanted: write from the Google account you use for Play, and we'll send the link.</p>
  </div>
  <p class="made-by">made by ck3r</p>
  </div>`;

/* its parts, by the words a link names them with (nav.js: dot-da.sh/ref/#wear
   opens the profile at the wear) */
/** @type {Record<string, string>} */
export const PARTS = { stats: ".profile-stats", wear: ".profile-wear", preferences: ".profile-prefs", "another-device": ".profile-file" };

/* "look here": a part just opened at, its edge brass a moment (still:
   held, then gone, with less motion) */
/** @param {Element | null} el */
export function lookHere(el) {
  const node = /** @type {(HTMLElement & { lookHere?: ReturnType<typeof setTimeout> }) | null} */ (el);
  if (!node) return;
  node.classList.remove("look-here");
  void node.offsetWidth;               // again from the start, if it was already flashing
  node.classList.add("look-here");
  clearTimeout(node.lookHere);
  node.lookHere = setTimeout(() => node.classList.remove("look-here"), 2400);
}

/* the station's live counts, once it says so (useProfile); anywhere
   else, the kept ones, read when the popup opens */
/**
 * @typedef {{ stats: ReturnType<typeof createStats>, wear: ReturnType<typeof createWear> }} Sources
 * @typedef {{ openProfile: (open: boolean, at?: string) => void }} ProfileApi
 */
/** @type {Sources | null} */
let sources = null;
let layered = false;
/** @type {ProfileApi | null} */
let api = null;
/** @type {(() => void) | null} */
let toSettings = null;

/** @param {Sources & { openSettings?: (() => void) | null }} sources @returns {ProfileApi} */
export function useProfile({ stats, wear, openSettings = null }) {
  sources = { stats, wear };
  layered = true;
  toSettings = openSettings;
  return mountProfile();
}

/* a page with no toast of its own (the reference, the manual): one, made the first time it's needed */
/** @param {string} msg @param {{ ms?: number }} [options] */
function say(msg, options) {
  if (!$("#toast")) document.body.append(Object.assign(document.createElement("div"), { id: "toast", className: "toast", hidden: true, role: "status" }));
  toast(msg, options);
}

/*
 * (Past the ring, every part is found in POPUP, just written into the
 * page, so $ finds it: $ answers any, the page's own.)
 */
/** @returns {ProfileApi} */
export function mountProfile() {
  if (api) return api;
  /* the ring: whatever the page wrote (a placeholder, a greyed
     button), made a button that opens the profile; every ring on the
     page (the station's waiting screen has a second), the same popup */
  const olds = [...document.querySelectorAll("header .profile")];
  if (!olds.length) return (api = { openProfile() { } });
  const rings = olds.map((old, i) => {
    const ring = Object.assign(document.createElement("button"), { type: "button", className: "profile" });
    if (!i) ring.id = "profile";
    ring.setAttribute("aria-expanded", "false");
    ring.setAttribute("aria-controls", "profile-pop");
    ring.innerHTML = `${RING}<span class="initial" aria-hidden="true"></span>`;
    old.replaceWith(ring);
    return ring;
  });
  let opener = rings[0];

  const pop = Object.assign(document.createElement("section"), { id: "profile-pop", className: "popup profile-pop", hidden: true });
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-labelledby", "profile-title");
  pop.innerHTML = POPUP;
  /** @type {HTMLElement} */ (pop.querySelector("#profile-beta")).hidden = inApp() || onIos();
  document.body.append(pop);

  let profile = loadProfile();
  const call = $("#profile-call");
  /** @returns {Sources} */
  const src = () => (sources ??= { stats: createStats(), wear: createWear({ record: false }) });

  const saveProfile = () => {
    try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* storage blocked */ }
  };

  /* the ring: the callsign's first character, or the outline */
  function drawButton() {
    const initial = profile.callsign[0] ?? "";
    const name = profile.callsign ? `profile: ${profile.callsign}` : "profile";
    for (const ring of rings) {
      /** @type {HTMLElement} */ (ring.querySelector(".initial")).textContent = initial;
      ring.classList.toggle("signed", !!initial);
      ring.title = name;
      ring.setAttribute("aria-label", name);
    }
  }

  function draw() {
    const s = src().stats.read();
    /** @param {number} x */
    const n = x => x.toLocaleString("en");
    /** @param {string} id @param {string} text */
    const set = (id, text) => { $(id).textContent = text; };
    set("#profile-since", `since ${new Date(s.since).toLocaleDateString("en-GB", DATE)}`);
    set("#stat-letters", n(s.letters));
    set("#stat-words", n(s.words));
    set("#stat-lines", n(s.lines));
    set("#stat-fixes", n(s.fixes));
    const min = Math.round(s.ms / 60000);
    set("#stat-time", s.ms < 60000 ? (s.ms ? "< 1 min" : "–") : `${n(min)} min`);
    set("#stat-speed", s.speed ? `${s.speed} wpm` : "–");
    set("#stat-most", s.most.slice(0, 6).join(" ") || "–");
    set("#stat-slowest", s.slowest.slice(0, 3).join(" ") || "–");
    $("#profile-empty").hidden = s.letters > 0;
    $("#profile-empty .away").hidden = layered;   // (at the station: "key something", here)
    drawWear();
    drawLetters();
  }

  /*
   * each letter: a chip for every character tried (A to Z, then the
   * rest), paper when it's mostly right (90% and over), brass when
   * it's often wrong (under 70%), graphite between; tapped, its counts
   *
   *   A B E K M N R S T U
   *   ─────────────────────────────────────
   *   K   tries   12 · 10 right, 2 wrong (83%)
   *       speed   16 wpm
   *       marks   72% true     gaps   64% true
   *       first key  0.8 s after it's asked
   *       where   practice 8 · hero 4
   *
   * marks: each mark held against its length; gaps: each gap inside
   * the letter against a unit (core/letter-stats.js)
   */
  /** @type {string | null} */
  let letterShown = null;
  /** @param {string} a @param {string} b */
  const byOrder = (a, b) => {
    const rank = (/** @type {string} */ c) => /[A-Z]/.test(c) ? 0 : /[0-9]/.test(c) ? 1 : 2;
    return rank(a) - rank(b) || a.localeCompare(b);
  };
  function drawLetters() {
    const { chars } = readLetters();
    const tried = Object.keys(chars).sort(byOrder);
    $("#letters-note").hidden = tried.length > 0;
    if (letterShown && !chars[letterShown]) letterShown = null;
    $("#letter-chips").replaceChildren(...tried.map(c => {
      const s = summary(chars[c]);
      const b = document.createElement("button");
      b.type = "button";
      b.className = `letter-chip ${s.rate >= 0.9 ? "good" : s.rate < 0.7 ? "weak" : ""}`.trim();
      b.textContent = c;
      b.title = `${c}: ${s.right} of ${s.tries} right`;
      b.setAttribute("aria-pressed", String(c === letterShown));
      b.addEventListener("click", () => { letterShown = letterShown === c ? null : c; b.blur(); drawLetters(); });
      return b;
    }));
    const detail = $("#letter-detail");
    detail.hidden = !letterShown;
    if (!letterShown) return detail.replaceChildren();
    const s = summary(chars[letterShown]);
    /** @param {number | null} x */
    const pct = x => (x === null ? "–" : `${Math.round(x * 100)}% true`);
    /** @type {[string, string, boolean?][]} */
    const rows = [
      ["tries", `${letterShown} · ${s.tries}: ${s.right} right, ${s.wrong} wrong (${Math.round(s.rate * 100)}%)`, true],
      ["speed", s.wpm === null ? "–" : `${Math.round(s.wpm)} wpm`, true],
      ["marks", pct(s.on)], ["gaps", pct(s.off)],
      ["first key", s.delay === null ? "–" : `${(s.delay / 1000).toFixed(2)} s after it's asked`, true],
      ["where", Object.entries(s.by).map(([k, n]) => `${k} ${n}`).join(" · "), true],
    ];
    detail.replaceChildren(...rows.flatMap(([k, v, wide]) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = k; dd.textContent = v;
      if (wide) dd.className = "wide";
      return [dt, dd];
    }));
  }
  document.addEventListener("dot-dash:letters", () => { if (!pop.hidden) drawLetters(); });

  /*
   * wear: dit and dah side by side, one height, the row's width
   * between them, each the shape of its key on the pad (as it is now,
   * or as it was when worn: the keys put away, or another page):
   *
   *   ┌────────┐ ┌────────────┐
   *   │   ▒▓   │ │     ░▒     │   widths by the keys' shapes
   *   └────────┘ └────────────┘
   */
  const WEAR = ["dit", "dah"], TALLEST = 220;
  function drawWear() {
    const { wear } = src();
    const { keys } = wear.read();
    const row = $("#wear-keys"), note = $("#wear-note");
    const worn = WEAR.filter(k => keys[k]?.n);
    note.textContent = worn.length
      ? worn.map(k => `${k}: ${keys[k].n.toLocaleString("en")} press${keys[k].n === 1 ? "" : "es"}`).join(", ")
      : `Touch ${layered ? "the" : "the station's"} keys (on a touch screen) and where your finger lands wears in here, key by key.`;
    /** @param {string} k */
    const aspect = k => {
      const r = $(`#pad .key.${k}`)?.getBoundingClientRect();
      const a = r?.width && r.height ? r.width / r.height : keys[k]?.aspect || (k === "dit" ? 0.6 : 0.85);
      return Math.max(0.3, Math.min(2.5, a));
    };
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const room = row.clientWidth - gap * (WEAR.length - 1);
    if (room <= 0) return;
    const shapes = WEAR.map(aspect), sum = shapes.reduce((a, b) => a + b, 0);
    const height = Math.min(TALLEST, room / sum);
    const css = getComputedStyle(document.documentElement);
    const colours = { brass: css.getPropertyValue("--brass").trim(), wire: css.getPropertyValue("--wire").trim() };
    WEAR.forEach((k, i) => {
      const figure = /** @type {HTMLElement} */ (row.querySelector(`[data-key="${k}"]`));
      figure.classList.toggle("worn", !!keys[k]?.n);
      wear.draw(/** @type {HTMLCanvasElement} */ (figure.querySelector("canvas")), k, colours, { width: Math.floor(height * shapes[i]), height });
    });
  }

  /* hung from the ring that opened it, as share hangs from its word:
     just under it, the right edges together (kept on the screen) */
  function place() {
    const r = opener.getBoundingClientRect();
    pop.style.setProperty("--profile-top", `${Math.round(r.bottom + 8)}px`);
    pop.style.setProperty("--profile-right", `${Math.round(Math.max(6, innerWidth - r.right))}px`);
  }

  /** @param {boolean} open @param {string} [at] a part of it to open at (PARTS) */
  function openProfile(open, at) {
    pop.hidden = !open;
    for (const ring of rings) ring.setAttribute("aria-expanded", String(open && ring === opener));
    if (!open) return;
    place();
    call.value = profile.callsign;
    color.checked = document.body.classList.contains("signal");   // (the reference's own box may have moved it)
    theme.checked = document.documentElement.classList.contains("light");
    eye.value = eyeNow();                     // (the tape's eye may have moved it)
    draw();
    drawReset();
    resetClear();
    resetLoad();
    $("#profile-settings").hidden = !toSettings;
    const body = /** @type {HTMLElement} */ (pop.querySelector(".pop-body"));
    const part = at && PARTS[at] ? pop.querySelector(PARTS[at]) : null;
    if (part) {
      /* the part at the top of what scrolls (as far as it goes: the
         last ones can't reach the top), flashed; the preferences'
         first box focused, the rest the ×, as always */
      body.scrollTop += part.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
      lookHere(part);
      (at === "preferences" ? color : $("#profile-pop .close")).focus({ preventScroll: true });
    } else {
      body.scrollTop = 0;
      $("#profile-pop .close").focus({ preventScroll: true });
    }
  }

  /*
   * How it looks: color (dits red, dahs blue) and invert (the light
   * theme, the same instrument printed on paper), the same two for
   * every page and kept as they always were ("dot-dash:signal",
   * "dot-dash:theme"; each page's head sets the theme before it
   * draws). The reference keeps its own colour box too, on the same
   * key: ticking one ticks the other.
   */
  const color = $("#opt-color"), theme = $("#opt-theme");
  const themeColour = () => document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.checked ? "#ebe5d7" : "#1c1916");
  try {
    const saved = localStorage.getItem("dot-dash:signal");
    if (saved !== null) color.checked = saved === "1";
  } catch { }
  document.body.classList.toggle("signal", color.checked);
  theme.checked = document.documentElement.classList.contains("light");
  themeColour();
  color.addEventListener("change", () => {
    document.body.classList.toggle("signal", color.checked);
    try { localStorage.setItem("dot-dash:signal", color.checked ? "1" : "0"); } catch { }
    const own = $("#opt-signal");
    if (own) own.checked = color.checked;
    color.blur();   // (a game's space is its key, not this box's)
  });
  theme.addEventListener("change", () => {
    document.documentElement.classList.toggle("light", theme.checked);
    try { localStorage.setItem("dot-dash:theme", theme.checked ? "light" : "dark"); } catch { }
    themeColour();
    if (!pop.hidden) drawWear();   // the wear's brass and wire are the theme's
    theme.blur();
  });

  /*
   * Marks: how dits and dahs are drawn (js/core/marks.js), kept as
   * "dot-dash:marks" and set on the page's root, where the CSS draws
   * them (base.css, "the marks look"):
   *
   *   <html data-marks="solid" data-dits="circle" data-dahs="rounded">
   *
   * Typed, the first and the site as it always was, draws nothing over
   * the characters. Choosing a shape while typed means you'd like to
   * see shapes: draw goes to solid. A style sets both; picking dits or
   * dahs apart from one makes the style custom (custom itself picks
   * nothing: it's only what a pair of your own is called).
   */
  /** @param {string} name @returns {HTMLSelectElement} */
  const pickOf = name => $(`#marks-${name}`);
  const MARKS = "dot-dash:marks";
  let look = lookOf();
  try { look = lookOf(JSON.parse(/** @type {string} */ (localStorage.getItem(MARKS))) ?? {}); } catch { }
  function applyMarks() {
    const root = document.documentElement.dataset;
    root.marks = look.draw;
    root.dits = look.dits;
    root.dahs = look.dahs;
    pickOf("style").value = styleOf(look);
    for (const k of /** @type {const} */ (["draw", "dits", "dahs"])) pickOf(k).value = look[k];
  }
  /** @param {Partial<import("../core/marks.js").Look>} change */
  function setMarks(change) {
    const shaped = "dits" in change || "dahs" in change;
    look = lookOf({ ...look, ...(shaped && look.draw === "typed" ? { draw: "solid" } : {}), ...change });
    try { localStorage.setItem(MARKS, JSON.stringify(look)); } catch { }
    applyMarks();
  }
  pickOf("style").addEventListener("change", event => {
    const pair = STYLES[/** @type {HTMLSelectElement} */ (event.target).value];
    if (pair) setMarks({ dits: pair[0], dahs: pair[1] });
    else applyMarks();   // custom: back to what the pair is
  });
  for (const k of ["draw", "dits", "dahs"]) pickOf(k).addEventListener("change", event => setMarks({ [k]: /** @type {HTMLSelectElement} */ (event.target).value }));
  /* (a game's keys aren't these menus' arrows) */
  /** @type {HTMLElement} */ (pop.querySelector(".marks-picks")).addEventListener("keydown", event => event.stopPropagation());
  applyMarks();

  /* wear on the keys: the station draws it (station/key-wear.js) */
  const wearKeys = $("#opt-wear-keys");
  const WEAR_KEYS = "dot-dash:wear-keys";
  const wearKeysNow = () => { try { return localStorage.getItem(WEAR_KEYS) === "1"; } catch { return false; } };
  wearKeys.checked = wearKeysNow();
  /** @param {boolean} on */
  function setWearKeys(on) {
    try { on ? localStorage.setItem(WEAR_KEYS, "1") : localStorage.removeItem(WEAR_KEYS); } catch { }
    document.dispatchEvent(new CustomEvent("dot-dash:wear-keys", { detail: on }));
  }
  wearKeys.addEventListener("change", () => setWearKeys(wearKeys.checked));

  /*
   * The eye, here as well as on the tape: one setting, the tape's
   * key. Chosen here, the station (if this is it) hears and redraws
   * ("dot-dash:eye"); chosen there, this reads it as it opens.
   */
  const eye = $("#pref-eye");
  eye.value = eyeNow();
  /** @param {string} value */
  function setEye(value) {
    try {
      if (value === "shown") localStorage.removeItem(EYE);
      else localStorage.setItem(EYE, JSON.stringify(value === "collapsed" ? "collapsed" : true));
    } catch { }
    document.dispatchEvent(new CustomEvent("dot-dash:eye", { detail: value }));
  }
  eye.addEventListener("change", () => setEye(eye.value));
  eye.addEventListener("keydown", (/** @type {KeyboardEvent} */ event) => event.stopPropagation());

  /*
   * Reset: the preferences as the site came (color on, dark, the marks
   * typed, the eye open, no wear on the keys), on every page, as if never chosen: the keys taken out of
   * storage, not written as the defaults, so a later default is
   * theirs. One tap (it's three switches to set again, not anything
   * lost); grey with nothing to reset.
   */
  const reset = $("#profile-reset");
  const chosen = () => !color.checked || theme.checked || JSON.stringify(look) !== JSON.stringify(lookOf()) || eye.value !== "shown" || wearKeys.checked;
  const drawReset = () => { reset.disabled = !chosen(); };
  reset.addEventListener("click", () => {
    try { for (const k of ["dot-dash:signal", "dot-dash:theme", MARKS]) localStorage.removeItem(k); } catch { }
    if (!color.checked) { color.checked = true; color.dispatchEvent(new Event("change")); try { localStorage.removeItem("dot-dash:signal"); } catch { } }
    if (theme.checked) { theme.checked = false; theme.dispatchEvent(new Event("change")); try { localStorage.removeItem("dot-dash:theme"); } catch { } }
    look = lookOf();
    applyMarks();
    if (eye.value !== "shown") { eye.value = "shown"; setEye("shown"); }
    if (wearKeys.checked) { wearKeys.checked = false; setWearKeys(false); }
    drawReset();
    say("preferences reset");
  });
  /** @type {HTMLElement} */ (pop.querySelector(".profile-prefs")).addEventListener("change", drawReset);

  for (const ring of rings) ring.addEventListener("click", () => { opener = ring; openProfile(pop.hidden); });
  $("#profile-pop .close").addEventListener("click", () => openProfile(false));
  $("#profile-settings").addEventListener("click", () => { openProfile(false); toSettings?.(); });

  /* away, where no page shuts it itself (the station's layer does):
     a tap outside, or Escape */
  document.addEventListener("pointerdown", event => {
    const target = /** @type {Node} */ (event.target);
    if (layered || pop.hidden || pop.contains(target) || rings.some(r => r.contains(target))) return;
    openProfile(false);
  }, true);
  document.addEventListener("keydown", event => {
    if (layered || pop.hidden || event.key !== "Escape") return;
    event.stopPropagation();
    openProfile(false);
    opener.focus();
  }, true);
  /* typing a callsign is typing: not a game's keys, nor the station's */
  pop.addEventListener("keydown", event => { if (event.target === call) event.stopPropagation(); });

  call.addEventListener("input", () => {
    const at = call.selectionStart, clean = tidy(call.value);
    if (clean !== call.value) { call.value = clean; call.setSelectionRange(at, at); }
    profile.callsign = clean;
    saveProfile();
    drawButton();
  });
  call.addEventListener("keydown", (/** @type {KeyboardEvent} */ event) => { if (event.key === "Enter") call.blur(); });

  /* clear: tap twice, as for the history (the privacy popup) */
  const clearButton = $("#profile-clear");
  /** @type {ReturnType<typeof setTimeout> | null} */
  let armed = null;
  function resetClear() {
    clearTimeout(armed ?? undefined);
    armed = null;
    clearButton.classList.remove("armed");
    const { stats, wear } = src();
    clearButton.disabled = !stats.read().marks && !wear.read().favourite && !Object.keys(readLetters().chars).length;
    clearButton.textContent = clearButton.disabled ? "nothing to clear" : "clear stats";
  }
  clearButton.addEventListener("click", () => {
    if (armed) {
      resetClear();
      const { stats, wear } = src();
      stats.clear();
      wear.clear();
      clearLetters();
      draw();
      clearButton.disabled = true;
      clearButton.textContent = "stats cleared";
      return;
    }
    clearButton.classList.add("armed");
    clearButton.textContent = "tap again to clear your stats";
    armed = setTimeout(resetClear, 3000);
  });

  /*
   * The profile as a file: everything the site keeps on this device
   * (localStorage, "dot-dash:…") but the messages, as JSON, to keep or
   * to carry to another device and load there. Loading asks twice,
   * replaces this device's, and reloads, so each part reads its own
   * again. Nothing leaves the device but by the person's own hand.
   *
   *   { "dot-da.sh": "profile", "version": 1, "saved": "2026-11-24T…",
   *     "keep": { "tx-settings": "{…}", "stats": "{…}", … } }
   */
  const PREFIX = "dot-dash:", MESSAGES = /^(tx-history|tx-line)$/;
  /** @returns {Record<string, string>} */
  function kept() {
    /** @type {Record<string, string>} */
    const keep = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX) && !MESSAGES.test(k.slice(PREFIX.length))) keep[k.slice(PREFIX.length)] = /** @type {string} */ (localStorage.getItem(k));
    }
    return keep;
  }
  $("#profile-save").addEventListener("click", async () => {
    let keep;
    try { keep = kept(); } catch { say("this browser keeps nothing here: nothing to save"); return; }
    const now = new Date().toISOString();
    const body = JSON.stringify({ "dot-da.sh": "profile", version: 1, saved: now, keep }, null, 1);
    const name = (profile.callsign || now.slice(0, 10)).toLowerCase().replace(/\//g, "-");
    const { save } = await import("./files.js");
    save(new Blob([body + "\n"], { type: "application/json" }), `dot-da.sh-profile_${name}.json`);
    say("profile saved to a file");
  });

  /* load: pick a file, then a second tap to replace (as clear asks) */
  const loadButton = $("#profile-load"), picker = $("#profile-file");
  /** @type {{ keep: Record<string, string>, from: string, timer: ReturnType<typeof setTimeout> } | null} */
  let waiting = null;
  function resetLoad() {
    clearTimeout(waiting?.timer);
    waiting = null;
    loadButton.classList.remove("armed");
    loadButton.textContent = "load a file";
  }
  loadButton.addEventListener("click", () => {
    if (!waiting) { picker.value = ""; picker.click(); return; }
    const { keep, from } = waiting;
    resetLoad();
    try {
      for (const k of Object.keys(kept())) localStorage.removeItem(PREFIX + k);
      for (const [k, v] of Object.entries(keep)) localStorage.setItem(PREFIX + k, v);
      sessionStorage.setItem(PREFIX + "loaded", from);
    } catch { say("couldn't write to this browser's storage"); return; }
    location.reload();
  });
  picker.addEventListener("change", async () => {
    const file = picker.files?.[0];
    if (!file) return;
    /** @type {Record<string, string>} */
    let keep;
    let saved;
    try {
      const data = JSON.parse(await file.text());
      if (data?.["dot-da.sh"] !== "profile" || !data.keep || typeof data.keep !== "object") throw new Error();
      keep = Object.fromEntries(Object.entries(data.keep)
        .filter(([k, v]) => typeof v === "string" && /^[a-z0-9-]+$/.test(k) && !MESSAGES.test(k)));
      saved = Date.parse(data.saved);
    } catch { say("that isn't a dot-da.sh profile"); return; }
    let who = "";
    try { who = JSON.parse(keep.profile).callsign ?? ""; } catch { }
    const from = [who, isNaN(/** @type {number} */ (saved)) ? "" : new Date(saved).toLocaleDateString("en-GB", DATE)].filter(Boolean).join(", ") || file.name;
    waiting = { keep, from, timer: setTimeout(resetLoad, 6000) };
    loadButton.classList.add("armed");
    loadButton.textContent = `tap again: replace with ${from}`;
  });
  /* after the reload: say it worked */
  try {
    const from = sessionStorage.getItem(PREFIX + "loaded");
    if (from) {
      sessionStorage.removeItem(PREFIX + "loaded");
      setTimeout(() => say(`profile loaded: ${from}`, { ms: 3000 }), 300);
    }
  } catch { }

  drawButton();
  return (api = { openProfile });
}
