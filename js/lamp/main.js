/*
 * ============================================================
 * THE LAMP — a screen that listens   (dot-da.sh/lamp)
 * ============================================================
 *
 * Open it on a laptop, play Morse from a phone nearby, and the
 * screen lights with every mark. Several laptops in one room each
 * light on their own: one sender, a lamp on every screen, and
 * nothing on any network. The room's air is the wire.
 *
 *   phone (the station, playing)              laptop  dot-da.sh/lamp
 *       ♪ ─ ─ ─ ─ ─ ─ the air ─ ─ ─ ─ ─ ─►  microphone
 *                                             → the detector (key down / up)
 *                                             → ( ● ) lit while it's down
 *                                             → the reader → C Q, faint
 *
 * The ears are the station's own (js/core/rx-decoder.js): the
 * detector says when the tone is on, which is all a lamp needs, and
 * the reader turns it into letters, shown faint, as the signal
 * lamp's ghost text. The samples come over as rx's do
 * (js/shared/rx-worklet.js).
 *
 * Flashing: Morse at any speed worth sending flashes faster than 3
 * times a second (the photosensitivity guideline the station's
 * signal lamp asks about twice): 18 wpm dits come about 7 a second.
 * So the page says what it does before "listen", and the lamp starts
 * small, a circle in the middle with the rest black, until it's told
 * "whole screen" (the second ask, as the station's "start anyway").
 */

import { $ } from "../shared/dom.js";
import { createHearing } from "../core/rx-decoder.js";
import { DECODE } from "../core/morse.js";
import { inApp } from "../core/where.js";

const KEEP = 24;            // letters of what it heard, shown
const UNIT = 60;            // ms, a 20 wpm dit: where the reader starts; it learns the sender

const body = document.body;
const field = $("#field");
const heardEl = $(".heard");
const said = $(".said");
const note = $(".intro .note");

let ctx = null, stream = null, node = null, hearing = null;
let heard = "", letter = "";
let wake = null;

/* ---------- the lamp ---------- */

function lit(on) {
  field.classList.toggle("on", on);
}

/* small to start; the whole screen once asked for */
function small(on) {
  field.classList.toggle("small", on);
  $(".fast").hidden = !on;
}

$("#whole").addEventListener("click", event => {
  event.stopPropagation();          // not a tap on the lamp (full screen)
  small(false);
});

/* ---------- what it heard ---------- */

function show() {
  heardEl.textContent = heard.slice(-KEEP).trimStart();
}

function mark(m) { letter += m; }

function space(kind) {
  if (kind === "letter" && letter) {
    heard += DECODE[letter] ?? "?";
    letter = "";
  } else if (kind === "word" && !heard.endsWith(" ")) {
    heard += " ";
  }
  heard = heard.slice(-KEEP * 2);
  show();
}

function readout() {
  if (!hearing) return;
  said.textContent = hearing.settled
    ? `listening · ${Math.round(hearing.pitch)} Hz · ${Math.round(hearing.wpm)} wpm`
    : "listening…";
}

/* ---------- the microphone ---------- */

/* The browser's own tidying off, as rx's: echo cancelling and noise
   suppression are made for voices, and a steady tone is exactly what
   they take out. */
async function listen() {
  if (body.dataset.state !== "ready") return;
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    note.textContent = "this browser can't listen";
    return;
  }
  body.dataset.state = "asking";
  note.textContent = "asking for the microphone…";
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
  } catch (e) {
    body.dataset.state = "ready";
    note.textContent = e?.name === "NotAllowedError" ? "the microphone wasn't allowed" : "no microphone here";
    return;
  }
  try {
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule("/js/shared/rx-worklet.js");
    await ctx.resume();
    hearing = createHearing({
      sampleRate: ctx.sampleRate,
      unit: UNIT,
      mark,
      space,
      key: lit
    });
    const source = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, "rx-tap", { numberOfInputs: 1, numberOfOutputs: 1 });
    node.port.onmessage = event => { hearing?.feed(event.data); readout(); };
    /* on to the speakers through a gain of nothing: a node that leads
       nowhere isn't always run */
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(node).connect(mute).connect(ctx.destination);
  } catch {
    stop();
    note.textContent = "this browser can't listen";
    return;
  }
  note.textContent = "";
  said.textContent = "listening…";
  small(true);
  body.dataset.state = "listening";
  history.pushState({ lamp: "listening" }, "");     // so back stops it (see "away")
  awake();
}

function stop() {
  hearing?.flush();
  hearing = null;
  node?.port && (node.port.onmessage = null);
  node?.disconnect();
  node = null;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  ctx?.close().catch(() => { });
  ctx = null;
  field.classList.remove("on");
  small(false);
  heard = ""; letter = ""; show();
  wake?.release().catch(() => { });
  wake = null;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  body.dataset.state = "ready";
  /* stopped some other way than back: the listening's own step in the
     history goes too, so the next back leaves the page as it should */
  if (history.state?.lamp === "listening") history.back();
}

$("#listen").addEventListener("click", listen);
$("#stop").addEventListener("click", event => { event.stopPropagation(); stop(); });

/* ---------- listening at once: the app's lamp widget ---------- */

/*
 *   dot-da.sh/lamp/        ready: the intro, listen to press
 *   dot-da.sh/lamp/#rec    … and listening at once: the app's lamp
 *                          widget (the 1×1, quick actions), a tap
 *                          that means nothing else. In the app only,
 *                          as the station's #rx.sound.rec: a link
 *                          from anyone, once the mic was allowed,
 *                          mustn't turn it on (on the web it opens
 *                          ready, listen still to press)
 *
 * It starts small all the same, the flashing's ask still on it. The
 * address is tidied either way. A tap with the lamp already showing
 * loads it again (MainActivity's open), so it's only read as it loads.
 */
if (/^#rec$/i.test(location.hash)) {
  history.replaceState(history.state, "", location.pathname + location.search);
  if (inApp()) listen();
}

/* ---------- away: the usual ways out ---------- */

/*
 * Whatever a hand reaches for to get out, stops the listening (and
 * once stopped, they do what they always do):
 *
 *   back           the browser's, Alt+←, a mouse's back button, a
 *                  phone's back (and the app's: MainActivity goes
 *                  back in the page's history)   a step in the
 *                  history, made when it starts listening: going
 *                  back from it stops, and stays on the page
 *   Esc            stops. In full screen the browser takes the first
 *                  press to leave full screen; the next one stops
 *   Ctrl+C         stops, as it stops a program in a terminal, unless
 *                  there's something chosen to copy (⌘C on a Mac is
 *                  only ever copy)
 */
window.addEventListener("popstate", () => {
  if (body.dataset.state === "listening") stop();
});

/* a reload while listening keeps the step: there's nothing behind it now */
if (history.state?.lamp === "listening") history.replaceState(null, "");

window.addEventListener("keydown", event => {
  if (body.dataset.state !== "listening" || event.repeat) return;
  const esc = event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.metaKey;
  const interrupt = event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === "c"
    && !String(getSelection() ?? "");
  if (!esc && !interrupt) return;
  event.preventDefault();
  stop();
});

/* ---------- full screen, and staying awake ---------- */

/* A tap on the lamp: full screen (and again: back). Esc leaves it
   too, the browser's own way. */
field.addEventListener("click", event => {
  if (body.dataset.state !== "listening" || event.target.closest("button")) return;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  else field.requestFullscreen?.().catch(() => { });
});

/* A screen left to itself goes dark in a few minutes, lamp and all.
   The lock goes when the page is hidden, so it's asked again on the
   way back. */
async function awake() {
  if (!("wakeLock" in navigator) || body.dataset.state !== "listening") return;
  try { wake = await navigator.wakeLock.request("screen"); } catch { }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && (!wake || wake.released)) awake();
});
