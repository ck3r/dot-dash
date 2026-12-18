/*
 * ============================================================
 * FELT — Morse through the accelerometer   (a try-out: /design/felt/)
 * ============================================================
 *
 * Can a phone on a table feel another phone buzz Morse at it? This
 * page reads the accelerometer and says how fast it reads and how
 * clearly a buzz stands out, and reads what it feels with the same
 * reader rx's ears and eyes use (js/core/rx-decoder.js createReader).
 *
 *   readings ─► how much it shakes ─► buzzing or still ─► reader ─► PARIS
 *
 * HOW MUCH IT SHAKES. A phone's motor spins at 150–230 Hz; a browser
 * reads the accelerometer about 60 times a second. Far too slow to
 * follow the buzz itself, and no need: a buzz makes each reading
 * land somewhere else, a still phone gives the same reading twice.
 * So the shake is how far one reading is from the last, averaged
 * over a moment (WINDOW):
 *
 *   still   ·  ·  ·  ·  ·  ·  ·  ·        each reading near the last
 *   buzz    ╻  ╹  ╻ ╹   ╻  ╹ ╻  ╹         each one anywhere: the buzz,
 *                                          seen too seldom to follow
 *
 * (The readings are of the buzz at odd moments: what they show is
 * its size, folded down below 30 Hz. Unless the sensor smooths it
 * away first, which is the thing this page is here to find out.)
 *
 * BUZZING OR STILL: as the lamp's (core/rx-light.js), with nobody to
 * say how strong "on" is: the floor (how much a still phone shakes)
 * and the peak (how much a buzz does, lately) are followed, on a
 * log scale, the shake is a buzz above half way between them and
 * still again under a third of the way. And there's only a signal at
 * all when the peak is well above the floor (CLEAR), and not in the
 * first second (LEARN), while it learns what still is.
 */
import { createReader } from "../core/rx-decoder.js";
import { encode, nodeAt } from "../core/morse.js";

const WINDOW = 40;          // ms: the shake is averaged over this (2–3 readings at 60/s)
const CLEAR = Math.log10(5);   // the peak 5× the floor at least, for there to be a buzz
const LEARN = 1000;         // ms: the first second only learns what still is, reads nothing
const FLOOR_DOWN = 100, FLOOR_UP = 3000;   // ms: the floor falls fast, rises slowly
const PEAK_UP = 30, PEAK_DOWN = 4000;      // the peak the other way
const SHOWN = 5000;         // ms of the trace on screen
const KEPT = 120000;        // ms of readings kept for the csv
const SPEEDS = [8, 12, 16, 20];

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const canvas = /** @type {HTMLCanvasElement} */ ($("trace"));
const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

/** @typedef {{ t: number, x: number, y: number, z: number, shake: number, on: boolean }} Reading */

let source = "motion";      // or "sensor": the Generic Sensor API, asked for 200/s
let running = false;
/** @type {(() => void) | null} */
let stopSource = null;
/** @type {Reading[]} */
let readings = [];
/** @type {{ t: number, d2: number }[]} */
let win = [];
/** @type {number[]} */
let steps = [];             // the time between readings, lately
let floor = 0, peak = 0, on = false, lastLoud = 0;
let wpm = 12;
/** @type {any} */
let wake = null;

/* what's read back: the marks of the letter going, the letters so far */
let code = "", text = "";
/** @type {string[]} */
let marks = [];             // "60" a dit's ms, "180" a dah's, " · " between letters
let reader = newReader();

function newReader() {
  return createReader({
    unit: 1200 / wpm,
    mark: (m, { on: ms }) => { code += m; marks.push(`${m}${ms}`); },
    space: kind => {
      if (kind === "letter" && code) { text += nodeAt(code) ?? "�"; code = ""; marks.push("·"); }
      if (kind === "word") { text += " "; marks.push("/"); }
    }
  });
}

/* one reading: when (ms), and the three axes (m/s²) */
/** @param {number} t @param {number} x @param {number} y @param {number} z */
function feel(t, x, y, z) {
  const last = readings[readings.length - 1];
  if (last && !(t > last.t)) return;
  if (last) {
    steps.push(t - last.t);
    if (steps.length > 120) steps.shift();
    win.push({ t, d2: (x - last.x) ** 2 + (y - last.y) ** 2 + (z - last.z) ** 2 });
  }
  while (win.length > 2 && t - win[0].t > WINDOW) win.shift();
  const shake = win.length ? Math.sqrt(win.reduce((n, w) => n + w.d2, 0) / win.length) : 0;
  const L = Math.log10(shake + 1e-4);

  if (readings.length < 2) { floor = peak = L; }
  else {
    const dt = t - last.t;
    const ease = (/** @type {number} */ ms) => 1 - Math.exp(-dt / ms);
    floor += (L - floor) * ease(L < floor ? FLOOR_DOWN : FLOOR_UP);
    peak += (L - peak) * ease(L > peak ? PEAK_UP : PEAK_DOWN);
    peak = Math.max(peak, floor);
  }
  const span = peak - floor, part = span > CLEAR ? (L - floor) / span : 0;
  /* (still noise, a moment's worth, goes up and down: until the
     floor has had time to settle under it, a peak is nobody's buzz) */
  const want = t - readings[0]?.t < LEARN ? false : on ? part > 0.3 : part > 0.5;
  /*
   * WHEN. The average says buzzing or still, but late: it hangs on
   * for a window after the buzz stops, so every mark would come out
   * a window too long (a 100 ms dit read as 140). The readings
   * themselves say when: the last one that alone was loud is the
   * first still one (it's measured from a buzzing one), so the buzz
   * stopped between it and the one before. And it started between
   * the first loud one and the one before that.
   *
   *   buzz      ████████████████████
   *   readings  ·    ╻    ╻    ╻    ╻    ·    ·
   *                  └ on, less half a step
   *                                 └ last loud: off, less half a step
   */
  const dt = last ? t - last.t : 0;
  const alone = win.length ? Math.log10(Math.sqrt(win[win.length - 1].d2) + 1e-4) : -4;
  if (alone > floor + span * 0.5) lastLoud = t;
  if (want !== on) {
    on = want;
    if (on) reader.down(t - dt / 2);
    else reader.up(lastLoud - dt / 2);
  }
  reader.tick(t);
  readings.push({ t, x, y, z, shake, on });
  while (readings.length && t - readings[0].t > KEPT) readings.shift();
}

/* ---------- where the readings come from ---------- */

/** @returns {Promise<() => void>} */
async function fromMotion() {
  /* iOS asks first, from a tap */
  const DME = /** @type {any} */ (window).DeviceMotionEvent;
  if (DME && typeof DME.requestPermission === "function") {
    if (await DME.requestPermission() !== "granted") throw new Error("motion not allowed");
  }
  const heard = (/** @type {DeviceMotionEvent} */ e) => {
    /* with gravity: some phones give `acceleration` null, and gravity
       cancels in the step from one reading to the next anyway */
    const a = e.accelerationIncludingGravity ?? e.acceleration;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    feel(e.timeStamp, a.x, a.y, a.z);
  };
  addEventListener("devicemotion", heard);
  return () => removeEventListener("devicemotion", heard);
}

/** @returns {Promise<() => void>} */
async function fromSensor() {
  const Acc = /** @type {any} */ (window).Accelerometer;
  if (!Acc) throw new Error("no Accelerometer here (Chrome on Android has it)");
  const s = new Acc({ frequency: 200 });
  s.addEventListener("reading", () => feel(s.timestamp, s.x, s.y, s.z));
  s.addEventListener("error", (/** @type {any} */ e) => { say(`sensor: ${e.error?.name ?? "error"} ${e.error?.message ?? ""}`); });
  s.start();
  return () => s.stop();
}

/* ---------- start, stop ---------- */

async function start() {
  clear();
  try {
    stopSource = await (source === "motion" ? fromMotion() : fromSensor());
  } catch (e) {
    say(String(/** @type {Error} */ (e).message ?? e));
    return;
  }
  running = true;
  $("start").textContent = "stop";
  try { wake = await /** @type {any} */ (navigator).wakeLock?.request("screen"); } catch { }
  const began = performance.now();
  requestAnimationFrame(function frame() {
    if (!running) return;
    if (!readings.length && performance.now() - began > 2000) {
      say("no readings yet: this device has no accelerometer, or the page isn't secure (https, or localhost)");
    }
    draw();
    requestAnimationFrame(frame);
  });
}

function stop() {
  running = false;
  stopSource?.();
  stopSource = null;
  reader.flush();
  if (code) { text += nodeAt(code) ?? "�"; code = ""; }
  wake?.release?.();
  wake = null;
  $("start").textContent = "start";
  draw();
}

function clear() {
  readings = []; win = []; steps = [];
  on = false; code = ""; text = ""; marks = [];
  reader = newReader();
  draw();
}

/** @param {string} what */
function say(what) { $("nums").textContent = what; }

/* ---------- what it shows ---------- */

function draw() {
  const css = getComputedStyle(document.documentElement);
  const colour = (/** @type {string} */ name, /** @type {string} */ or) => css.getPropertyValue(name).trim() || or;
  const dpr = devicePixelRatio || 1;
  const w = canvas.clientWidth * dpr, h = canvas.clientHeight * dpr;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  g.clearRect(0, 0, w, h);
  if (!readings.length) return;

  /* the shake, on a log scale from 0.001 to 30 m/s²; the strip
     under it: buzzing (brass) or still */
  const end = readings[readings.length - 1].t, strip = 14 * dpr, top = h - strip - 4 * dpr;
  const X = (/** @type {number} */ t) => w - (end - t) / SHOWN * w;
  const Y = (/** @type {number} */ L) => top - (L + 3) / 4.5 * top;
  g.fillStyle = colour("--paper", "#eee");
  for (const r of readings) {
    if (end - r.t > SHOWN) continue;
    const x = X(r.t), y = Y(Math.log10(r.shake + 1e-4));
    g.fillRect(x - dpr, y, 2 * dpr, top - y);
  }
  g.fillStyle = colour("--brass", "#b8860b");
  for (let i = 1; i < readings.length; i++) {
    const r = readings[i];
    if (end - r.t > SHOWN || !readings[i - 1].on) continue;
    g.fillRect(X(readings[i - 1].t), h - strip, X(r.t) - X(readings[i - 1].t) + 0.5, strip);
  }
  /* the floor, and the line a buzz must cross */
  g.strokeStyle = colour("--graphite", "#777");
  g.setLineDash([4 * dpr, 4 * dpr]);
  for (const L of [floor, floor + (peak - floor) * 0.5]) {
    g.beginPath(); g.moveTo(0, Y(L)); g.lineTo(w, Y(L)); g.stroke();
  }
  g.setLineDash([]);

  const sorted = [...steps].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const lo = sorted[Math.floor(sorted.length * 0.1)] ?? 0, hi = sorted[Math.floor(sorted.length * 0.9)] ?? 0;
  const span = peak - floor;
  say([
    `${source} · ${mid ? (1000 / mid).toFixed(0) : "–"} readings/s · every ${mid.toFixed(1)} ms (10–90%: ${lo.toFixed(1)}–${hi.toFixed(1)})`,
    `still ${(10 ** floor).toFixed(3)} m/s² · buzz ${(10 ** peak).toFixed(3)} m/s² · ${span > CLEAR ? `buzz ${(10 ** span).toFixed(0)}× still` : "no buzz yet (it needs 5× still)"}`,
    `${on ? "BUZZING" : "still"} · read at ${reader.settled ? reader.wpm.toFixed(0) : "–"} wpm · ${readings.length} readings kept`
  ].join("\n"));
  $("read").textContent = text + (code ? ` ${code}` : "");
  $("marks").textContent = marks.slice(-40).join(" ");
}

/* ---------- buzz me: PARIS on this phone's own motor ---------- */

function buzz() {
  if (!navigator.vibrate) { $("sent").textContent = "this browser can't vibrate (iOS can't)"; return; }
  const u = 1200 / wpm;
  /** @type {number[]} */
  const pattern = [];
  encode("PARIS").forEach((word, wi) => word.forEach((c, ci) => [...c].forEach((m, mi) => {
    if (pattern.length) pattern.push(mi ? u : ci ? 3 * u : wi ? 7 * u : u);
    pattern.push(m === "." ? u : 3 * u);
  })));
  navigator.vibrate(pattern.map(Math.round));
  $("sent").textContent = `sent PARIS at ${wpm} wpm: dit ${Math.round(u)} ms, dah ${Math.round(3 * u)} ms`;
}

/* ---------- the csv, to look at the readings elsewhere ---------- */

function save() {
  const t0 = readings[0]?.t ?? 0;
  const rows = ["ms,x,y,z,shake,on", ...readings.map(r =>
    [(r.t - t0).toFixed(2), r.x.toFixed(4), r.y.toFixed(4), r.z.toFixed(4), r.shake.toFixed(5), r.on ? 1 : 0].join(","))];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
  a.download = `felt-${source}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- wiring ---------- */

$("start").addEventListener("click", () => running ? stop() : start());
for (const which of ["motion", "sensor"]) {
  $(`src-${which}`).addEventListener("click", () => {
    if (running) stop();
    source = which;
    $("src-motion").setAttribute("aria-pressed", String(which === "motion"));
    $("src-sensor").setAttribute("aria-pressed", String(which === "sensor"));
  });
}
$("buzz").addEventListener("click", buzz);
$("wpm").addEventListener("click", () => {
  wpm = SPEEDS[(SPEEDS.indexOf(wpm) + 1) % SPEEDS.length];
  $("wpm").textContent = `${wpm} wpm`;
  if (!readings.length) reader = newReader();
});
$("clear").addEventListener("click", clear);
$("save").addEventListener("click", save);
addEventListener("resize", draw);
