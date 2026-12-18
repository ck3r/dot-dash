/*
 * ============================================================
 * TX — the transmit station   (dot-da.sh)
 * ============================================================
 *
 * Startup and wiring. Each part of the station is a module here in
 * js/tx/, made in the order the page needs them:
 *
 *   state.js     the message, the tape, the modes, the event log
 *   tape.js      the line being written, the history above it
 *   tree.js      the collapsed tree, the about column, the whole tree
 *   keys.js      the pad, a computer keyboard, the keyers, the train
 *   typing.js    type mode and its keyboard
 *   suggest.js   the chips that finish what you've started
 *   settings.js  the tray, the outputs, the light
 *   player.js    play, scrub, repeat, the trace, the player keys
 *   share.js     share, paste, saves, the wait lamp
 *   layer.js     popups, outside taps, Escape
 *   tab.js       the browser tab keying: its title and icon
 *   (shared/)    profile.js, the ring (every page's, made by the bar),
 *                with stats.js, your counts, and wear.js, the wear
 *   rx.js        hearing: the microphone or a file, read onto the line
 *                (loaded the first time rx is chosen)
 *
 * What stays here: the note on arrival, keying into the message
 * (press, send), update, the input slot, and startup. A part made
 * before another it calls reaches it late, through a small arrow
 * (stopPlayback: () => stopPlayback()), so the order above holds.
 */

import { parse, readLink, wordsFrom, format, namesOf, NAME_CODE, READING } from "../core/morse.js";
import { keepOffline } from "../shared/offline.js";
import { inApp } from "../core/where.js";
import { createKeyWear } from "./key-wear.js";
import { spokenWords } from "../shared/voice.js";
import { createSound } from "../shared/sound.js";
import { PROSIGNS_BY_CODE } from "../core/characters.js";
import { $, toast } from "../shared/dom.js";
import { createState, structure, wordsOf, tokensOf, tookFor, morseOf, recOfEntry, typedOf, sourceOf, sourceFrom, heardOf, plainText } from "./state.js";
import { createTape } from "./tape.js";
import { createUndo } from "./undo.js";
import { createTreeEdge } from "./tree.js";
import { createKeys, timingNow } from "./keys.js";
import { createTyping } from "./typing.js";
import { createSuggest } from "./suggest.js";
import { createSettings, choice } from "./settings.js";
import { createPlayback } from "./player.js";
import { createShare } from "./share.js";
import { createLayer } from "./layer.js";
import { createTab } from "./tab.js";
import { createStats } from "../shared/stats.js";
import { useProfile } from "../shared/profile.js";
import { createWear } from "../shared/wear.js";

/* the message, the tape, the modes, the event log: js/station/state.js */
const state = createState();
const undo = createUndo({ state });

/* errors, into the event log from the start (the report, in settings,
   lists the last few) */
addEventListener("error", e => state.record("error", { message: e.message, where: `${(e.filename || "").replace(location.origin, "")}:${e.lineno}` }));
addEventListener("unhandledrejection", e => state.record("error", { message: String(e.reason?.message ?? e.reason) }));

/* the browser tab keys too: js/station/tab.js */
const tab = createTab();


/*
 * ARRIVAL: the note over the keys (don't send anything private) is
 * gone at the first touch, click or key press anywhere, and that
 * first interaction does nothing else: no dit, no play, no menu.
 * Its (i) is the one exception: the note goes and the details open.
 * Registered first, so it's ahead of every other handler.
 */
{
  const REST = ["pointerup", "click", "mouseup", "touchend", "keyup", "contextmenu"];
  const eat = event => { event.preventDefault(); event.stopImmediatePropagation(); };
  const stopEating = () => { for (const t of REST) window.removeEventListener(t, eat, true); };
  /* seen in the last 30 days (see the <head>): it stays away */
  const NOTICE_KEY = "dot-dash:tx-noticed";
  if (document.documentElement.classList.contains("noticed")) $("#notice").hidden = true;
  const first = event => {
    const notice = $("#notice");
    if (!notice || notice.hidden) return finish();
    notice.hidden = true;
    try { localStorage.setItem(NOTICE_KEY, String(Date.now())); } catch { }
    try { sound.unlock(); } catch { }     // the first touch wakes the sound (browsers need one)
    eat(event);
    for (const t of REST) window.addEventListener(t, eat, { capture: true, once: true });
    setTimeout(stopEating, 700);          // a drag gives no click: stop waiting for one
    /* on touch, the swallowed release means no click comes at all:
       the next press clears whatever is still waiting */
    for (const t of ["pointerdown", "keydown"]) window.addEventListener(t, stopEating, { capture: true, once: true });
    if (event.type === "pointerdown" && event.target.closest?.("#notice .privacy-open")) {
      setTimeout(() => openPrivacy(true));  // after the handlers below are in place
    }
    finish();
  };
  const finish = () => {
    window.removeEventListener("pointerdown", first, true);
    window.removeEventListener("keydown", first, true);
  };
  window.addEventListener("pointerdown", first, true);
  window.addEventListener("keydown", first, true);
}

/*
 * ============================================================
 * THE MESSAGE
 * ============================================================
 */

/* drop tokens (and their timing) from the end */
function drop(n = 1) {
  state.tokens.splice(-n, n);
  state.took.splice(-n, n);
}

/* the last word, back to the word space before it (which stays); at
   a word space already, that and the word before it */
function dropWord() {
  while (state.tokens.length && (state.tokens.at(-1) === " " || state.tokens.at(-1) === "/")) drop();
  while (state.tokens.length && state.tokens.at(-1) !== "/") drop();
}

/*
 * Prosigns that act: keyed as one letter, on the pad, they do on the
 * line what they mean on the air, and go themselves (the setting
 * "prosigns", on by default; off, they're the symbols they share a
 * code with). Pasted, typed or in a link, they stay as they are.
 *
 *   HH  ........ (or more)  error             erases the word before it
 *   AR  .-.-.               end of message    return (↵)
 *   SK  ...-.-              end of contact    return
 *   BK  -...-.-             break, over to you  return
 *   CL  -.-..-..            closing down      return
 *
 * Left alone: BT (new paragraph) and AA (new line) are the message's
 * own layout, kept on the line (the plain text breaks there,
 * station/tape.js; a page arriving brings its paragraphs as them, morse.js
 * breaks); KA and AS are ! … and & openers, K and KN are letters. Each one says what it did, quietly.
 *
 *   H E / W R O L D / . . . . . . . .  ˽     (letter space: it closes)
 *   H E /                                  WROLD and HH gone
 *
 *   H I / . - . - .  ˽                       HI goes up into the history
 */
const HH = 8;
const RETURNS = { ".-.-.": "AR","...-.-": "SK", "-...-.-": "BK", "-.-..-..": "CL" };
const prosignsAct = () => $("#opt-prosigns").checked;

/* the last letter on the line: its code, and where it starts */
function lastLetter() {
  const t = state.tokens;
  let end = t.length;
  while (end && (t[end - 1] === " " || t[end - 1] === "/")) end--;
  let start = end;
  while (start && (t[start - 1] === "." || t[start - 1] === "-")) start--;
  return { code: t.slice(start, end).join(""), start };
}

function erased() {
  const { code, start } = lastLetter();
  if (code.length < HH || /-/.test(code)) return false;
  drop(state.tokens.length - start);
  dropWord();
  return true;
}

/* AR and the rest: the prosign goes, the line goes up */
function returned() {
  const { code, start } = lastLetter();
  if (!RETURNS[code]) return null;
  drop(state.tokens.length - start);
  return code;
}

/* (heard: it came in by ear, RX; on the line it's a mark like any
   other, but the log says so, and its timing is the sender's) */
function press(act, timing = null, heard = false) {
  state.lastInput = performance.now();
  if (act === "." || act === "-" || act === "undo" || act === "word-back") state.localCleared = false;
  if (timing && !heard) timing.unit = Math.round(timingNow().unit * 10) / 10;   // the speed it was keyed at
  const last = state.tokens[state.tokens.length - 1];
  switch (act) {
    case ".":
    case "-":
      state.tokens.push(act);
      state.took.push(timing);
      break;
    case "letter":
      if (last === "." || last === "-") { state.tokens.push(" "); state.took.push(null); }
      break;
    case "word":
      if (!state.tokens.length || last === "/") break;
      if (last === " ") state.tokens[state.tokens.length - 1] = "/";
      else { state.tokens.push("/"); state.took.push(null); }
      break;
    case "undo":
      drop();
      break;
    case "word-back":
      dropWord();
      break;
  }
  state.record(act === "." || act === "-" ? "mark" : act, { ...(act === "." || act === "-" ? { mark: act, timing } : {}), ...(heard && { heard }) });
  /* the line was heard, by ear or by eye, if any mark of it was: the
     tape marks it so (tape.js ends) */
  if (heard && (act === "." || act === "-")) state.heard = document.body.dataset.rxMedium === "light" ? "light" : "sound";
  const closed = act === "letter" || act === "word";
  /* a letter just landed: with the voice on, it's said, as the line
     reads it (with prosigns on, .-.-. is <AR>, "a r", not PLUS) */
  if (closed && sound.speaks && (last === "." || last === "-")) sound.speak(spokenWords(namesOf([wordsOf(state.tokens).flat().at(-1)])[0] ?? ""));
  if (closed && prosignsAct()) {
    if (erased()) { state.record("erase"); toast("HH: error, the word erased"); }
    const code = returned();
    if (code) {
      state.record("prosign", { name: RETURNS[code] });
      update();
      send();
      toast(`${RETURNS[code]}: ${PROSIGNS_BY_CODE[code][2]} ↵`);
      return;
    }
  }
  /* typing, a letter keyed on the switch joins the text (one that
     isn't a character goes) */
  if (state.mode === "type" && closed) {
    if (plainText(wordsOf(state.tokens)) === null) drop(state.tokens.length - lastLetter().start);
    setTyped((plainText(wordsOf(state.tokens)) ?? "") + (state.tokens.at(-1) === "/" ? " " : ""));
  }
  update();
  /* the site's own marks, keyed as a letter: the name keys itself */
  if (closed && !structure(state.tokens).path && wordsOf(state.tokens).flat().at(-1) === NAME_CODE && last !== " " && last !== "/") tab.greet();
}

/*
 * Return (↵): the line goes up into the history and a fresh one
 * starts, a typewriter's carriage return. Nothing leaves the
 * device; "send" is its name in the code and the event log.
 *
 * Scrolled up into the history, it also brings you back down to
 * the line (and returns it, if there's anything on it): the corner
 * button wakes up for that even with the line empty.
 *
 *   │ ... --- ...        │   scrolled up
 *   │ .... ..            │
 *   ├ ─ ─ ─ ─ ─ ─ ─ (↵) ─┤   ↵: back to  > ▌
 */
function awayFromLine() {
  const tape = $("#tape"), caret = tape.querySelector(".current .caret");
  if (!caret) return false;
  const t = tape.getBoundingClientRect(), c = caret.getBoundingClientRect();
  return c.top > t.bottom - 4 || c.bottom < t.top + 4;
}

function syncReturn() {
  const b = $("#send");
  const away = awayFromLine();
  b.disabled = !wordsOf(state.tokens).length && !away;
  b.title = away && !wordsOf(state.tokens).length ? "back to the line (Enter)" : "return: a new line (Enter)";
}
$("#tape").addEventListener("scroll", syncReturn, { passive: true });
function send() {
  /* it cuts everything short: the player, and taps or typed
     letters still catching up (their lamp and their sound) */
  if (player.playing || state.playKey !== null) stopPlayback();
  cancelTaps();
  sound.silence();
  setSignal(false);
  const words = wordsOf(state.tokens);
  if (!words.length) {          // nothing to return: just back down to the line
    settleTape();
    syncReturn();
    return;
  }
  keyer.reset();
  state.addToHistory(state.entry());
  state.record("send", { morse: format(words) });
  state.source = null;
  state.heard = null;
  state.tokens = [];
  state.took = [];
  setTyped("");
  undo.forget();     // a new line: what's sent stays sent
  trace.rest();
  update();
}

/* Ctrl/⌘+Z: the line, back a step; Ctrl/⌘+Shift+Z or Ctrl/⌘+Y, forward
   again (js/station/undo.js). With the ctrl keys as paddles, Ctrl is a key
   on the pad, so ⌘ only */
document.addEventListener("keydown", event => {
  const key = event.key.toLowerCase();
  const back = key === "z" && !event.shiftKey, forward = (key === "z" && event.shiftKey) || (key === "y" && !event.shiftKey);
  if ((!back && !forward) || event.altKey) return;
  if (!event.metaKey && !(event.ctrlKey && !$("#opt-ctrl").checked)) return;
  if (event.target.closest?.("input, select, textarea")) return;
  event.preventDefault();
  keyer.reset();
  cancelTaps();
  if (!(back ? undo.step() : undo.redo())) return;
  state.record(back ? "undo-step" : "redo-step");
  update();
});


/* the tape: js/station/tape.js */
const { drawTape, drawStats, settleTape, fadeTape, hiding, redact, clearCurrent, fromWidget } = createTape({
  state, update, setTyped: text => setTyped(text), resetKeyer: () => keyer.reset(), forgetUndo: () => undo.forget(),
  pausePlayback: () => { if (player.playing) togglePlay(); }
});


/* the collapsed tree, the about column, the whole tree: js/station/tree.js */
const { tree, about, drawLocal, drawTree, followNode, openTree, isTreeOpen, inTree, REAL } = createTreeEdge({
  state, press, retype: text => retype(text), update, settleTape, hiding, redact, cancelKeyer: () => keyer.cancel(),
  openHeard: open => openHeard(open), openCut: code => openCut(code), openWord: word => openWord(word), greet: () => tab.greet(), playing: () => player.playing, stopPlayback: () => stopPlayback()
});


/*
 * ============================================================
 * UPDATE
 * ============================================================
 */

function update() {
  /* typed with cut on: the text is what tells a 9 from an N (morse.js) */
  READING.typed = READING.cut && /\d/.test(state.typed) ? state.typed.trim().split(/\s+/) : null;
  undo.watch();
  const { word, path } = structure(state.tokens);
  /* the message changed under the player: stop it */
  if (state.playKey !== null && state.playKey !== messageKey()) stopPlayback();
  drawTape();
  drawStats();
  drawLocal();
  drawTree();
  syncReturn();
  state.saveLine();   // kept on this device, like the tape
  tapeRedrawn();   /* re-apply any playback highlight */
  playerControls();
  suggest?.draw();
  tab.follow(format(wordsOf(state.tokens)));   // a new message: the tab's title goes back to the name
}


const sound = createSound();

/* the pad, the computer keyboard, the keyers, the timing train: js/station/keys.js */
const { keyer, trainView, logo, ctrlPaddle, isChord, setKeyMode, syncKeySelect, cancelTaps, soundLetter } = createKeys({
  state, sound, press, send, putKeysAway, setMode, showInput,
  setSignal: down => setSignal(down), playing: () => player.playing, traceLive: down => trace.live(down),
  stopPlayback: () => stopPlayback(), quietOutputs: () => outputs?.quiet({ keepScript: true })
});


/*
 * ============================================================
 * INPUT MODE: key Morse [.-]  or  type text [A]
 * ============================================================
 */

/*
 * Read mode: a swipe down on the input modes (.- ⇄ A) puts the pad /
 * keyboard away, so the message gets the room (to read a long
 * history, or show someone). The switch goes with them (and settings:
 * the player has the row, station.css body.reading), so a tap in the
 * message, the open tab, or Esc brings them back. A computer
 * keyboard still keys meanwhile.
 */
function markModeButtons() {
  syncKeySelect();
  /* (receiving, neither is on: the keys aren't there; a press brings them back) */
  for (const side of document.querySelectorAll(".input-mode .side")) side.classList.toggle("on", !state.rx && side.dataset.mode === state.mode);
  $(".input-mode").setAttribute("aria-label", state.mode === "key" ? "keying Morse: switch to typing" : "typing: switch to keying Morse");
  $(".input-mode").classList.toggle("away", state.inputAway);
}

function putKeysAway(away) {
  state.inputAway = away;
  if (state.inputAway) openTray(false);
  markModeButtons();
  showInput();
  update();     // the message area changed size
}

function setMode(next, focus = true) {
  state.mode = next;
  state.inputAway = false;
  if (state.rx) setRx(false);     // the keys are wanted: receiving gives the slot back
  document.body.dataset.mode = state.mode;
  markModeButtons();
  showInput();
  if (state.mode === "type") setTyped(plainText(wordsOf(state.tokens)) ?? "");
  try { localStorage.setItem("dot-dash:tx-mode", state.mode); } catch { }
  update();
}

/* the profile: a callsign and your keying, on this device
   (js/shared/profile.js, every page's); the counts listen to the event log from here
   on (js/shared/stats.js) */
const stats = createStats({ state });
const wear = createWear();
createKeyWear({ wear });   // the wear on dit and dah, if chosen (js/station/key-wear.js)
const { openProfile } = useProfile({ stats, wear, openSettings: () => openTray(true) });

/* one switch: a press anywhere flips it; the side that comes on
   flashes brass (with the keys away, they come back, flipped) */
$(".input-mode").addEventListener("click", () => {
  const next = state.mode === "key" ? "type" : "key";
  setMode(next);
  const on = $(`.input-mode .side[data-mode="${next}"]`);
  on.classList.remove("flash");
  void on.offsetWidth;         // restart the animation
  on.classList.add("flash");
});
$(".input-mode").addEventListener("animationend", event => event.target.classList.remove("flash"));

/* the swipe: down puts the keys away, up brings them back; the
   release isn't also a tap (the flip). A press that stays put is
   the switch's own (a tap flips, a hold opens the keys' list) */
{
  const SWIPE = 24;   // px, mostly up or down
  let from = null, swiped = false;
  const sw = $(".input-mode");
  sw.addEventListener("pointerdown", event => { from = { x: event.clientX, y: event.clientY }; swiped = false; });
  sw.addEventListener("pointermove", event => {
    if (!from || swiped) return;
    const dx = event.clientX - from.x, dy = event.clientY - from.y;
    if (Math.abs(dy) < SWIPE || Math.abs(dy) < Math.abs(dx) * 1.5) return;
    swiped = true;
    if (dy > 0 !== state.inputAway) putKeysAway(dy > 0);
  });
  for (const t of ["pointerup", "pointercancel"]) sw.addEventListener(t, () => { from = null; });
  sw.addEventListener("click", event => {
    if (!swiped) return;
    swiped = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

/* one input slot: the pad, the keyboard, or (receiving) the hearing
   view; the tray takes their place while it's open */
function showInput() {
  const off = !$("#tray").hidden || state.inputAway;   // the tray in their place, or put away
  /* rx put away keeps its deck (station.css body.rx.reading): only the tray takes its place */
  $("#rx").hidden = !$("#tray").hidden || !state.rx;
  $("#pad").hidden = off || state.rx || state.mode !== "key";
  $("#type").hidden = off || state.rx || state.mode !== "type";
  $("#train").hidden = off || state.rx || state.mode !== "key" || state.keyMode === "tap";
  document.body.classList.toggle("reading", state.inputAway && $("#tray").hidden);
}

/*
 * TX and RX: tabs under the message, their content under them.
 * Receiving, the hearing view (js/station/rx.js, fetched the first time)
 * has the panel to itself, the row of settings, the player and the
 * input modes and the slot under it, so nothing above moves (station.css
 * body.rx). Nothing listens until its own button is pressed. Either
 * input mode brings the keys, and transmitting, back.
 *
 * The toggles in the tab row stay, and in rx they say what's read:
 * ♪ sound (hold: the microphone, a file, isolate), ☼ light (hold: a
 * lamp, blinks, a file); ≋ is greyed. They work rx's own switches,
 * kept out of sight (#rx-medium, #rx-look, #rx-isolate), and show
 * what those say (body[data-rx-medium], station.css).
 *
 *   /tx\/rx\     /♪ ☼ ≋\     [R.] [W-] ⌝
 */
let rx = null, rxLoading = null;
function markTabs() {
  for (const tab of document.querySelectorAll('.tabs [role="tab"]')) {
    const on = (tab.id === "tab-rx") === state.rx;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
  }
  $("#panel").setAttribute("aria-labelledby", state.rx ? "tab-rx" : "tab-tx");
}
async function setRx(on) {
  if (on === state.rx) return;
  if (on && !$("#tray").hidden) openTray(false);
  state.rx = on;
  document.body.classList.toggle("rx", on);
  markTabs();
  if (on) {
    state.inputAway = false;
    if (player.playing) togglePlay();
    cancelTaps();
    keyer.reset();
  }
  markModeButtons();
  showInput();
  update();
  if (on && !rx) {
    rxLoading ??= import("./rx.js");
    const { createRx } = await rxLoading;
    rx ??= createRx({ state, press, unitNow: () => timingNow().unit, fist: () => stats.read().fist, logo, playing: () => player.playing });
  }
  rx?.show(state.rx);
}
/* what rx reads, from its switches, onto the page for ♪ ☼ to show */
const rxSide = (sel, key) => $(`${sel} .side.on`)?.dataset[key];
const markRx = () => {
  document.body.dataset.rxMedium = rxSide("#rx-medium", "medium") ?? "sound";
  document.body.dataset.rxLook = rxSide("#rx-look", "look") ?? "lamp";
};
markRx();
new MutationObserver(markRx).observe($(".rx-switches"), { subtree: true, attributes: true, attributeFilter: ["class"] });
const rxUse = medium => { if (rxSide("#rx-medium", "medium") !== medium) $("#rx-medium").click(); };
/* ♪ or ☼ tapped while receiving (js/station/settings.js sends it here) */
document.addEventListener("dot-dash:rx-out", event => { if (event.detail === "sound" || event.detail === "light") rxUse(event.detail); });
/* … or a choice from its held list (js/station/layer.js) */
document.addEventListener("dot-dash:rx-choose", event => {
  const { out, value } = event.detail;
  if (value === "microphone") rxUse("sound");
  else if (value === "lamp" || value === "blink") {
    rxUse("light");
    if (rxSide("#rx-look", "look") !== value) $("#rx-look").click();
  } else if (value === "file") { rxUse(out); $("#rx-file").click(); }
  else if (value === "isolate") $("#rx-isolate").click();
});

/* on the press, not the release: a tab is chosen as the finger lands
   (the click still comes, for a keyboard; setRx doesn't do it twice).
   The tab that's open puts its keys (or rx's view) away, and brings
   them back: once, on the press, or on a keyboard's click (detail 0) */
for (const [id, on] of [["#tab-tx", false], ["#tab-rx", true]]) {
  const choose = () => {
    if (on === state.rx) putKeysAway(!state.inputAway);
    else setRx(on);
  };
  $(id).addEventListener("pointerdown", event => { if (event.button === 0) { tabPressed = true; choose(); } });
  $(id).addEventListener("click", event => { if (event.detail === 0) choose(); else setRx(on); });
}
/* the click that ends a tab's press is the tab's, wherever it lands.
   A finger's click is aimed where it lifts, after the press has moved
   things: rx put away, the message grows under it, and the click
   brought the keys straight back (tx: it keyed a dit, or the card).

     press  /rx\  → put away, the box grows down
     lift   [msg]  ← the click, here: swallowed */
let tabPressed = false;
document.addEventListener("click", event => {
  if (!tabPressed) return;
  tabPressed = false;
  if (event.target.closest?.(".tabs")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
/* a press that ended in no click (a scroll, dragged off) owns nothing:
   each press starts clear (this runs before the tab's own) */
for (const t of ["pointerdown", "pointercancel"]) document.addEventListener(t, () => { tabPressed = false; }, true);
/* rx's code, fetched while nothing's happening, so the first rx
   doesn't wait on the network (only fetched: nothing listens) */
const idle = window.requestIdleCallback ?? (fn => setTimeout(fn, 1500));
addEventListener("load", () => idle(() => {
  rxLoading ??= import("./rx.js").catch(err => { rxLoading = null; throw err; });   // failed: rx tries again itself
  rxLoading.catch(() => { });
}, { timeout: 4000 }), { once: true });
/* a tab list's own keys: ← → move between them, and choose */
$(".tabs").addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  event.stopPropagation();
  setRx(!state.rx);
  $(state.rx ? "#tab-rx" : "#tab-tx").focus();
});

/* type mode: js/station/typing.js */
const { setTyped, retype, openHold, redrawKeys } = createTyping({
  state, sound, update, send, soundLetter, playing: () => player.playing, stopPlayback: () => stopPlayback()
});


/* the chips that finish a word: js/station/suggest.js (var: update
   may run before it's made, and finds it undefined, not a crash) */
var suggest = createSuggest({ state, retype, update, press });


/* the settings tray, the outputs, the light: js/station/settings.js */
const {
  outputs, setSignal, openTray, start: startSettings, linkedSettings, trayJustClosed,
  wantsLamp, lampOk, askLamp, openLamp, closeLamp, cancelLamp, torchOn, buzzOn
} = createSettings({
  state, sound, logo, ctrlPaddle, timingNow, showInput, drawStats,
  stopPlayback: () => stopPlayback(), redrawTrace: () => trace.redraw(),
  torchTimed: () => retimed(),
  /* the tray's reading changed: the line reads again (typing: the box
     too). Cut changes what typed digits send, so they go out afresh */
  reread: part => {
    redrawKeys();
    if (state.mode !== "type") return update();
    if (part === "cut") return retype(state.typed);
    setTyped(plainText(wordsOf(state.tokens)) ?? state.typed);
    update();
  }
});
redrawKeys();     // the tray's cut, remembered: the 123 keys show it

/* the eye, chosen in the profile's preferences (js/shared/profile.js):
   the tape's own setting, so the tape takes it as its eye would */
document.addEventListener("dot-dash:eye", event => {
  state.hidden = event.detail !== "shown";
  state.collapsed = event.detail === "collapsed";
  update();
});

/* the tray's "preferences…": how it looks is the profile's (every
   page's), so the tray closes and the profile opens there; its
   "settings…" comes back (useProfile, above) */
$("#to-prefs").addEventListener("click", () => { openTray(false); openProfile(true, "preferences"); });

/*
 * A tap in the message box puts the keys away, like tapping out of
 * a text field; another brings them back (the chevron follows).
 * Taps on things in the box that do something (a sent message to
 * key again, ×, the eye, clear history) do just that, and the strip
 * along the bottom (the counts, which copy, and ↵, even greyed) is
 * never a tap in the message: one tap, one thing.
 */
$(".field").addEventListener("click", event => {
  if (event.target.closest("button, a, input, select, .entry.past .line, .tape-head, .paste-bubble, .field-foot, .switch")) return;
  if (trayJustClosed()) return;     // that tap closed the settings
  putKeysAway(!state.inputAway);
});

/* the whole tree, the same: a tap anywhere but a letter (which keys
   it, station/tree.js) puts the keys away, and the tree grows into their
   room; another brings them back */
$(".tree-edge").addEventListener("click", event => {
  if (!isTreeOpen()) return;
  const lbl = event.target.closest?.('[data-kind="lbl"]');   // (keyed, the tree's drawn afresh: it's gone from #tree by now)
  if (lbl && !lbl.classList.contains("blank")) return;
  if (event.target.closest("button, a")) return;
  if (trayJustClosed()) return;
  putKeysAway(!state.inputAway);
});

/*
 * A held finger never starts the phone's own selection (or its
 * copy / share menu): on a phone the station is all controls, and a
 * stray highlight, with its handles, took the next taps until a
 * reload. The CSS says so too (station.css, "on touch screens"); this
 * catches what it can't, outside a real text box.
 */
if (matchMedia("(pointer: coarse)").matches) {
  const inText = event => {
    const t = event.target.nodeType === Node.TEXT_NODE ? event.target.parentElement : event.target;
    return !!t?.closest?.('input[type="text"], textarea');
  };
  document.addEventListener("selectstart", event => { if (!inText(event)) event.preventDefault(); });
  document.addEventListener("contextmenu", event => { if (!inText(event)) event.preventDefault(); });
}


/*
 * A phone's flashlight takes its time to switch: tens of
 * milliseconds on some, a couple of hundred on others, and a mark
 * shorter than that comes out as long as the switch (a dit as long
 * as a dah: js/shared/outputs.js). While it's the light, playback goes
 * no faster than 20 wpm (a 60 ms dit), and slower still where the
 * switch was measured slower: a dit lasts the switch and a quarter
 * more. It says so when it starts. Never under 5 wpm: slower than
 * that isn't worth the wait, and the light does what it can.
 * Keying live can't be slowed: the light follows your hand.
 */
const TORCH_WPM = 20;
const TORCH_SLOWEST = 5;
const TORCH_ROOM = 1.25;       // a dit, in switches
const torchWpm = () => {
  const lag = outputs.torchLag;
  if (!lag) return TORCH_WPM;
  return Math.max(TORCH_SLOWEST, Math.min(TORCH_WPM, Math.floor(1200 / (lag * TORCH_ROOM))));
};
/*
 * ≋ the same way, in the app: a phone's motor spins up and down, and
 * past 20 wpm its buzzes blur (a dit no longer a dit). So with ≋ on,
 * playback goes no faster either, and the sound, the light and the
 * buzz stay in step: the slowest of what's on sets the pace.
 */
const BUZZ_WPM = 20;
const paceWpm = () => Math.min(torchOn() ? torchWpm() : Infinity, buzzOn() ? BUZZ_WPM : Infinity);
const playTiming = () => timingNow(paceWpm());
let paceNoted = false;
const speedNote = () => {
  /* speech can't change speed without changing pitch; said once a visit */
  if (sound.speaks && !paceNoted) { paceNoted = true; return "voice: at its own pace, whatever the speed"; }
  const pace = paceWpm();
  if (!(Number($("#opt-wpm").value) > pace)) return null;
  return torchOn() && torchWpm() === pace
    ? `flashlight: played at ${pace} wpm, as fast as it switches`
    : `≋: played at ${pace} wpm, as fast as the motor keeps up`;
};

/* the player row: js/station/player.js */
const {
  player, trace, playerControls, togglePlay, stopPlayback, messageKey, shareable, tapeRedrawn, isPlayerActive, setPlayerActive, retimed
} = createPlayback({
  state, sound, keyer, tree, trainView, tab, timingNow: playTiming, speedNote, choice, cancelTaps, setSignal,
  buzzScript: (steps, loop) => outputs.script(steps, loop),
  wantsLamp, lampOk, askLamp, openLamp, closeLamp,
  drawLocal, drawTree, settleTape, fadeTape, followNode, inTree, REAL, isTreeOpen
});

/* paste and share: js/station/share.js */
const { menu, openShare, hideBubble } = createShare({
  state, keyer, shareable, choice, timingNow, setMode, putKeysAway, setTyped, linkedSettings
});


/* popups, outside taps, Escape: js/station/layer.js */
const { openPrivacy, openHeard, openCut, openWord } = createLayer({
  state, about, update, clearCurrent, putKeysAway, isChord, openHold, menu, openShare, hideBubble,
  cancelLamp, closeLamp, stopPlayback, isPlayerActive, setPlayerActive, openProfile,
  /* something to cancel: playing, or paused part-way (not at the start or the end) */
  playerBusy: () => player.playing || (state.playKey !== null && player.position > 0 && player.position < player.duration)
});


/*
 * ============================================================
 * START
 * ============================================================
 */

/* text from elsewhere, to put into Morse (an arrival door only:
   nobody shares these, the station tidies them away):

     /?text=…&title=…    the share sheet (manifest's share_target);
                         its text, or the title if there's none (a
                         bare url= alone brings nothing: an address
                         isn't a message)
     /#text=…&src=…      the browser extension; in the hash, so a
                         page's words never reach a server, and a
                         long selection isn't cut by a URL limit.
                         src: the page it came from (from a selection,
                         with a text fragment for it), kept with the
                         message (state.source; the tape's ↗)

   null when nothing arrived this way. */
let arrivingFrom = null;
const arriving = (() => {
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has("text")) {
    window.history.replaceState(null, "", location.pathname + location.search);
    arrivingFrom = sourceFrom(hash.get("src"));
    return hash.get("text");
  }
  if (location.search.startsWith("?/")) return null;
  const q = new URLSearchParams(location.search);
  return ["text", "title", "url"].some(k => q.has(k)) ? q.get("text") || q.get("title") || "" : null;
})();

/* a whole article is more than one line can hold in good time (each
   letter is a few elements on the tape): about a thousand words
   arrive, cut at a word, and a toast says so */
const ARRIVE_MAX = 6000;
const cutToFit = words => {
  let n = 0, i = 0;
  while (i < words.length && (n += words[i].length + 1) <= ARRIVE_MAX) i++;
  return i < words.length ? words.slice(0, i) : words;
};

/* settings after "#" in a link: for this visit (js/station/settings.js);
   read, they leave the address. tx or rx among them says which side
   the station opens on (it opens on tx otherwise):

     dot-da.sh/#rx            receiving, ready to listen
     dot-da.sh/#rx.light      … reading a light, not a sound (the
                              app's "watch" widget); #rx.sound, hearing
     dot-da.sh/#rx.sound.rec  … and listening at once: the app's
                              Listen and Watch widgets, a tap that
                              means nothing else. In the app only: a
                              link from anyone, once the mic was
                              allowed, mustn't turn it on (on the web
                              it opens ready, rec still to press)
     dot-da.sh/#rx.wpm18      … and the settings, as any link's
     dot-da.sh/?/-.-.#tx      the message, on tx (as without it)

   Not a message's own "#text=…" (the extension's) */
let linkedSide = null, linkedMedium = null, linkedRec = false;
{
  const hash = location.hash.replace(/^#/, "");
  const parts = hash.includes("=") ? [] : hash.split(".");
  const side = parts.find(p => /^(tx|rx)$/i.test(p));
  if (side) linkedSide = side.toLowerCase();
  const medium = side && parts.find(p => /^(sound|light)$/i.test(p));
  if (medium) linkedMedium = medium.toLowerCase();
  const rec = side && parts.find(p => /^rec$/i.test(p));
  linkedRec = linkedSide === "rx" && !!rec;
  const rest = side ? parts.filter(p => p !== side && p !== medium && p !== rec).join(".") : location.hash;
  if (startSettings(rest) || side) window.history.replaceState(null, "", location.pathname + location.search);
}
trainView.build();
setKeyMode($("#opt-key").value);

/* a shared link, dot-da.sh/?/…: the message on the line, ready to
   play (not played: browsers need a tap first); the address is
   tidied back to / so a later edit doesn't leave a stale link.
   Whatever was on the line unsent (kept from last time) goes onto
   the tape first, unless it's the same message; with no link, it
   comes back to the line. Text arriving (above) is the same, once
   it's Morse. */
{
  const q = location.search;
  const kept = state.savedLine();
  if (q.startsWith("?/") || arriving !== null) {
    let words = [];
    try { words = arriving !== null ? wordsFrom(arriving) : readLink(q.slice(2)); } catch { }
    if (arriving !== null) {
      const all = words.length;
      words = cutToFit(words);
      if (words.length < all) toast(`the first ${words.length.toLocaleString("en")} of ${all.toLocaleString("en")} words`, { ms: 5000 });
    }
    if (words.length && kept && morseOf(kept) !== format(words)) state.addToHistory(kept);
    if (words.length) {
      state.tokens = tokensOf(words);
      state.took = state.tokens.map(() => null);
      setTyped(plainText(words) ?? "");
      state.localCleared = false;
      state.source = arrivingFrom;
      state.heard = null;
    }
    window.history.replaceState(null, "", "/" + location.hash);   // (history, alone, is the tape)
    tab.arrive(words, words.length ? format(words) : null);
  } else {
    if (kept) {
      state.tokens = tokensOf(parse(morseOf(kept)));
      state.took = tookFor(state.tokens, recOfEntry(kept));
      READING.typed = typedOf(kept);
      state.source = sourceOf(kept);
      state.heard = heardOf(kept);
      setTyped(plainText(wordsOf(state.tokens)) ?? "");
    }
    tab.arrive(null);     // the name keys itself
  }
  undo.forget();          // what's on the line now is where undo stops
}

let savedMode = "key";
try { savedMode = localStorage.getItem("dot-dash:tx-mode") ?? "key"; } catch { }
setMode(savedMode === "type" ? "type" : "key", false);

let savedTree = "0";
try { savedTree = localStorage.getItem("dot-dash:tx-tree") ?? "0"; } catch { }
if (savedTree === "1") openTree(true);


/* the medium once rx is there to switch (rx.js, loaded by setRx) */
const rxFrom = (medium, rec) => setRx(true).then(() => {
  if (medium) rxUse(medium);
  if (rec && inApp()) $("#rx-rec").click();
});
if (linkedSide === "rx") rxFrom(linkedMedium, linkedRec);
/* … and followed with the station already open (the manual's link,
   in the app, a widget): the side, the medium, rec, and the address tidied */
addEventListener("hashchange", () => {
  const [side, medium, rec] = location.hash.replace(/^#/, "").toLowerCase().split(".");
  if (side !== "tx" && side !== "rx") return;
  if (side === "tx") setRx(false);
  else rxFrom(medium === "sound" || medium === "light" ? medium : null, rec === "rec");
  window.history.replaceState(null, "", location.pathname + location.search);
});

/* the app's tape widget: what it took off the tape, done here too, as
   the station opens and each time it's looked at again (shared/widget-feed.js) */
if (inApp()) import("../shared/widget-feed.js").then(({ takeWidgetEdits, refreshWidgets }) => {
  const takeEdits = () => takeWidgetEdits().then(edits => { if (edits && fromWidget(edits)) refreshWidgets(); });
  takeEdits();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) takeEdits(); });
}).catch(() => { });

/* the station is ready: the waiting screen (index.html) goes */
$("#waiting")?.remove();

/* installable, and usable offline (shared/offline.js) */
keepOffline();
