/*
 * ============================================================
 * RX — hearing Morse   (dot-da.sh)
 * ============================================================
 *
 * Sound in, marks and spaces out. No page, no microphone in here:
 * samples arrive as numbers and what's heard leaves as ".", "-",
 * "letter" and "word", so the station, a file and a check all use
 * the same ears.
 *
 *   samples ─► detector ─► key down / up ─► reader ─► . - ˽ /
 *              (is the tone on?)            (which mark? which space?)
 *
 *   createDetector({ sampleRate, key, tick, level })   the tone, on or off
 *   createReader({ unit, expect, mark, space })        on and off, read as Morse
 *   createHearing({ sampleRate, unit, … })             the two, joined
 *   hear(samples, sampleRate, { unit })                a whole recording → { morse, wpm, fwpm, pitch, wave }
 *
 * Times are milliseconds counted from the samples themselves, never
 * the clock: a busy page hears late, not wrong.
 */

/*
 * THE DETECTOR
 *
 * A Goertzel filter answers one question cheaply: how much of this
 * pitch is in these samples? A row of them finds the pitch that's
 * keyed (nobody tells us what the sender's is), and that one is
 * followed. Keyed, not loudest: a room hums, a fridge, a fan, mains
 * at 50 or 60 Hz spilling up the row, louder than a far-off beeper
 * but steady. So each pitch is scored by how far its loud moments
 * stand over its usual level (lately), and a keyed tone, on and off,
 * stands far over a steady one, or a hiss:
 *
 *   keyed   ▁█▁▁███▁█▁    loud over usual: 20 dB and more
 *   hiss    ▃▅▂▄▆▃▂▅▃▄    loud over usual: 8 or so
 *   hum     ▆▆▆▆▆▆▆▆▆▆    loud over usual: a few
 *
 * Where to listen: 300 Hz to 6 kHz. A speaker plays the pitch it's
 * given, but a small beeper (a watch's: a piezo disc) is loudest far
 * above it, near its own ring, 3 to 5 kHz: a watch at 1000 Hz
 * measured its 1000 a mere 7 dB over the room and its 5000 45 dB
 * over (tests/rx-recordings.cjs). The most keyed is followed, wherever.
 *
 * The tone's loudness isn't known either, and it fades. So two
 * levels are followed: the floor (how loud "nothing" usually is,
 * learned while the key's up) and the peak (how loud the tone is,
 * lately). The key is down above about half way between them, up
 * again under a third: the space between stops a wavering tone from
 * chattering.
 *
 *   peak  ─────────╮      ╭────────────
 *                  │      │
 *   on    ┄┄┄┄┄┄┄┄┄│┄┄┄┄┄┄│┄┄┄┄┄┄┄┄┄┄┄┄   half way
 *   off   ┄┄┄┄┄┄┄┄┄│┄┄┄┄┄┄│┄┄┄┄┄┄┄┄┄┄┄┄   a third
 *   floor ─────────╯      ╰────────────
 *
 * Noise is loud now and then at any pitch, just by chance: so a mark
 * has to stand well over the floor (STAND_OUT), the floor being the
 * noise's usual level, not its quietest moment (followed so, every
 * chance bump of the room stood over it, and was read as a dit).
 *
 * And a tone is narrow. A clap, a knock, a voice, a rustle are loud
 * over a spread of pitches; a tone at one. So the key only goes down
 * when the pitch followed is well over the pitches either side of it
 * (`narrow` below), heard over a longer look (24 ms) that can tell
 * them apart:
 *
 *        tone              noise, a voice
 *          █
 *          █
 *      ▁   █   ▁         ▆   ▇   ▅
 *     -150 f +150       -150 f +150
 *
 * 150 Hz to either side is never another of the tone's own parts (they
 * lie whole pitches apart, 300 Hz and more), and is often a voice's.
 *
 * The tone's shape, too (`wave`): a sine is its pitch and nothing
 * else; the others carry it again at twice and three times the
 * pitch, each in its own measure:
 *
 *              at 2x     at 3x
 *   sine         0         0
 *   triangle     0        1/9
 *   square       0        1/3
 *   sawtooth    1/2       1/3
 *
 * measured while the key's down, less what's there while it's up
 * (noise has something at every pitch). A guess: a small speaker and
 * a microphone both colour a tone on the way.
 *
 * Behind, a little. Finding a new pitch takes a while (a tenth of a
 * second when it's clear, a third in noise as loud as the tone), and
 * the first letter would be gone before it's followed. So the key is read
 * LAG_MS behind the pitch: the newest sound says which pitch, and
 * the sound from a moment ago is read at it, the first dit and all.
 *
 *   samples ──────────────────────────────────────────► now
 *                 ├─ read for the key ─┤      ├─ which pitch? ─┤
 *                 └────────── LAG_MS ─────────┘
 *
 * The times it gives are the sound's own, so a key down at 2.1 s is
 * at 2.1 s on the tape however late it was said.
 *
 * HOLDING. Far off, the tone sinks towards the room, and the search
 * is what goes first: it wanders, or never settles. So the listener
 * can hold the pitch (`hold`; Lock, in rx: the pitch it hears now).
 * Held, there's nothing to find:
 *
 *   - it listens at that pitch alone, and a mark needs less over the
 *     floor (HELD_STAND_OUT), the room's chance bumps at every other
 *     pitch no longer in the running;
 *   - its look is twice as long (16 ms): a longer look hears a
 *     narrower band, and less of the room;
 *   - and it's read at once, not LAG_MS behind.
 *
 * The watch's recording against its room, quieter and quieter, read
 * whole: found, to 3 dB down (then a PARIS lost to the search, and
 * nothing past 24); held, to 18, and most of it to 30. Six dB is
 * twice as far. Holding the speed too (a look half a dit long, a
 * change lasting a third of one) read no further: left out.
 *
 * A held pitch still drifts: a beeper warming, a battery tiring, a
 * sender walking (sound's own Doppler: 1.5 m/s moves 5 kHz by 22 Hz).
 * So it's followed within TRACK either side, to whichever there has
 * been loudest while the key's down.
 */
/**
 * What a reader says of each mark it reads (THE READER, below).
 * @typedef {object} Heard
 * @property {number} on            ms it was held
 * @property {number | null} gap    ms of silence before it, null for the first
 * @property {number} unit          the dit, then, in ms
 * @property {boolean} sure         a clear call
 * @property {number} dah           how likely a dah, 0..1
 * @property {number} at            when it ended, ms
 *
 * A sender's timing, as a reader learned it (`known`), in ms.
 * @typedef {{ dit: number, dah?: number, inside?: number, gaps?: number[] }} Known
 * Your own fist, from the profile (`expect`), in ms.
 * @typedef {{ dit: number, dah: number, inside: number }} Expect
 *
 * @typedef {"." | "-"} Mark
 * @typedef {"letter" | "word"} Space
 * @typedef {"sine" | "triangle" | "square" | "sawtooth"} Wave
 * @typedef {{ at: number, level: number, down: boolean, ms?: number }} Level
 * What the listener holds the detector to (HOLDING, below): the
 * pitch, in Hz.
 * @typedef {{ pitch?: number }} Hold
 *
 * @typedef {object} ReaderOptions
 * @property {number} [unit]                          the dit expected, ms
 * @property {(m: Mark, heard: Heard) => void} [mark]
 * @property {(kind: Space) => void} [space]
 * @property {Known | null} [known]
 * @property {Expect | null} [expect]
 *
 * @typedef {ReturnType<typeof createReader>} Reader
 */

const WINDOW_MS = 8;        // each look: short enough for a 40 wpm dit (30 ms)
const HOP_MS = 4;           // looks overlap by half: edges land within 4 ms
const SETTLE = 4;           // looks in a row before the key changes (16 ms): a crackle isn't a mark (a 40 wpm dit is 30)
const LEARN = 75;           // looks (300 ms) the room's levels are learned quickly, at the start
/** @type {number[]} */
const PITCHES = [];         // finer where speakers play, coarser where beepers ring
for (let f = 300; f <= 1200; f += 50) PITCHES.push(f);
for (let f = 1300; f <= 6000; f += 100) PITCHES.push(f);
const NARROW_MS = 24;       // the longer look, to tell the pitch from those beside it
const BESIDE = 150;         // Hz to either side
const NARROW = 4;           // the pitch over those beside it (power), to go down
const STAND_OUT = 4;        // a mark over the floor (amplitude: 12 dB)
const QUIET = 3e-5;         // under this, it's silence whatever the ratio (a quiet room, high up: 2.5e-5)
const BELOW = 23;           // dB under the loudest pitch, where being keyed stops counting
const LAG_MS = 250;         // the key is read this far behind the pitch (below)
/* held (HOLDING, below) */
const TRACK = 60;           // Hz either side a held pitch is followed
const TRACK_STEP = 10;      // Hz between the pitches it's followed over
const HELD_STAND_OUT = 3.5; // a mark over the floor (11 dB): noise at one pitch can't pass for a tone at another
const HELD_LOOK_MS = 16;    // a look: still half a 40 wpm dit

/**
 * @param {object} o
 * @param {number} o.sampleRate
 * @param {Hold | null} [o.hold]
 * @param {(down: boolean, at: number) => void} [o.key]
 * @param {(at: number) => void} [o.tick]
 * @param {(level: Level) => void} [o.level]
 */
export function createDetector({ sampleRate, hold = null, key = () => { }, tick = () => { }, level = () => { } }) {
  const held = hold?.pitch ? Math.max(TRACK + 100, Math.min(hold.pitch, sampleRate * 0.45 - TRACK)) : 0;   // Hz, or 0: found
  /* held, a longer look: it hears a narrower band, and less of the room */
  const size = Math.max(16, Math.round(sampleRate * (held ? HELD_LOOK_MS : WINDOW_MS) / 1000));
  const hop = Math.max(8, Math.round(sampleRate * HOP_MS / 1000));
  const hopMs = hop * 1000 / sampleRate;
  const standOut = held ? HELD_STAND_OUT : STAND_OUT;
  const PITCHES_HERE = PITCHES.filter(f => f < sampleRate * 0.45);  // what this rate can hold
  const coeff = PITCHES_HERE.map(f => 2 * Math.cos(2 * Math.PI * f / sampleRate));
  /* a held pitch: the pitches it's followed over, around it */
  const near = held ? Array.from({ length: 2 * TRACK / TRACK_STEP + 1 }, (_, i) => held - TRACK + i * TRACK_STEP) : [];
  const nearHeard = new Float64Array(near.length);       // each one's power, lately (half a second)
  let nearAt = near.length >> 1;                         // the one followed
  const longSize = Math.max(size, Math.round(sampleRate * NARROW_MS / 1000));
  const longFade = Float32Array.from({ length: longSize }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (longSize - 1)));
  /* held, there's no pitch to find: behind only as far as the longer
     look needs to be centred on the key's */
  const lag = held ? Math.round((longSize - size) / 2) : Math.round(sampleRate * LAG_MS / 1000);
  const lagMs = lag * 1000 / sampleRate;
  /* the sound lately: enough for the newest look, and the longer one
     around the look LAG_MS back (centred on it) */
  const centre = Math.round((longSize - size) / 2);
  const histSize = lag + size + centre + 1;
  const hist = new Float32Array(histSize);
  /* samples ending `back` samples ago, `len` of them, through `fade` (or none):
     the Goertzel's power at g Hz */
  /** @param {number} g @param {number} len @param {number} back @param {Float32Array | null} fade */
  function power(g, len, back, fade) {
    const c = 2 * Math.cos(2 * Math.PI * g / sampleRate);
    const start = at - back - len + histSize * 2;
    let s1 = 0, s2 = 0;
    for (let i = 0; i < len; i++) {
      const x = hist[(start + i) % histSize];
      const s0 = (fade ? x * fade[i] : x) + c * s1 - s2;
      s2 = s1; s1 = s0;
    }
    return s1 * s1 + s2 * s2 - c * s1 * s2;
  }
  const still = (QUIET * size / 2) ** 2;                  // QUIET, as a look's power
  const score = new Float64Array(PITCHES_HERE.length);   // each pitch's peaks over its usual, lately (dB)
  const loud = new Float64Array(PITCHES_HERE.length);    // its power's peaks, lately
  const hush = new Float64Array(PITCHES_HERE.length);    // and its average
  const heard = new Float64Array(PITCHES_HERE.length);   // its power, all told (for the pitch between steps)
  let at = 0, filled = 0, sinceLook = 0, seen = 0;  // seen: samples so far
  let pitch = 0;                                    // the pitch followed: an index into PITCHES_HERE
  let floor = 0, peak = 0, looks = 0;
  let carried = false;                              // a mark at this pitch, yet
  let said = -1;                                    // the pitch the last mark was heard at
  let saidHz = 0;                                   // and in Hz
  /* the pitch followed, in Hz; and which it is (held: always the same
     one, however it drifts) */
  const followed = () => held ? near[nearAt] : PITCHES_HERE[pitch];
  const which = () => held ? 0 : pitch;
  let top = -Infinity;                              // the loudest pitch's peaks, dB
  let down = false, run = 0, runFrom = 0;

  /* the pitch and its next two, each look, through a window that
     fades in and out (a plain one lets a strong pitch spill into
     its neighbours, which is exactly what's being measured) */
  const fade = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
  const partsDown = [0, 0, 0], partsUp = [0, 0, 0];
  let downLooks = 0;
  /** @param {number[]} into */
  function parts(into) {
    for (let k = 0; k < 3; k++) {
      const f = saidHz * (k + 1);
      if (f > sampleRate * 0.45) { into[k] += (0 - into[k]) * 0.05; continue; }
      into[k] += (power(f, size, lag, fade) - into[k]) * 0.05;
    }
  }

  /* the pitch followed against those BESIDE it, over the longer look
     (around the look LAG_MS back) */
  function narrow() {
    const f = followed();
    const back = Math.max(0, lag - centre);
    const beside = (power(f - BESIDE, longSize, back, longFade) + power(f + BESIDE, longSize, back, longFade)) / 2;
    return beside > 0 ? power(f, longSize, back, longFade) / beside : Infinity;
  }

  function look() {
    const now = seen * 1000 / sampleRate - lagMs;     // the time of the sound read for the key
    if (held) follow(); else search();
    const a = 2 * Math.sqrt(Math.max(power(followed(), size, lag, null), 0)) / size;   // the tone's amplitude, LAG_MS back
    afterwards(a, now);
  }

  /* a held pitch, followed as it drifts (HOLDING): whichever of
     those near it has been loudest lately, on and off. The room is as
     loud at one of them as the next, so the tone, wherever it's gone,
     stands out of it; and it's heard between marks too, so a tone
     that's slid off the look's narrow band is found again */
  function follow() {
    let best = nearAt;
    for (let k = 0; k < near.length; k++) {
      nearHeard[k] += (power(near[k], size, lag, null) - nearHeard[k]) * 0.01;
      if (nearHeard[k] > nearHeard[best]) best = k;
    }
    nearAt = best;
  }

  function search() {
    let best = 0, bestPower = -Infinity, topNow = -Infinity;
    const start = at - size + histSize;
    for (let p = 0; p < PITCHES_HERE.length; p++) {
      let s1 = 0, s2 = 0;
      const c = coeff[p];
      for (let i = 0; i < size; i++) {
        const s0 = hist[(start + i) % histSize] + c * s1 - s2;
        s2 = s1; s1 = s0;
      }
      const pw = s1 * s1 + s2 * s2 - c * s1 * s2;
      /* in decibels (a quiet under silence's own counts as silence:
         near nothing, any flicker would be "far over" it). The peaks
         up fast and down over several seconds, so a pause between
         messages doesn't forget the tone; the average over a second
         or so (quickly while the room's being learned). Not the lows:
         noise's own power swings by 20 dB look to look, and its lows
         stood as far under its peaks as a tone's silences did */
      heard[p] = heard[p] * 0.997 + pw;
      const db = 10 * Math.log10(pw + still);
      if (!looks) loud[p] = hush[p] = db;
      loud[p] += (db - loud[p]) * (db > loud[p] ? 0.3 : 0.0004);
      hush[p] += (db - hush[p]) * (looks < LEARN ? 0.05 : 0.005);
      /* the lead, over a fraction of a second: a beeper's parts are
         all keyed, and only a steady lead keeps one followed. Counted
         from no lower than BELOW under the loudest pitch: a pitch that
         only hears the tone's spill, far down, is keyed just as much,
         and mustn't win for it */
      score[p] += (loud[p] - Math.max(hush[p], top - BELOW) - score[p]) * 0.03;
      if (score[p] > bestPower) { bestPower = score[p]; best = p; }
      if (loud[p] > topNow) topNow = loud[p];
    }
    top = topNow;
    /* another pitch takes over only when it's clearly the more keyed;
       one beside it a little more easily (the same tone, likely, its
       pitch now better heard: an 8 ms look hears a tone across several
       of the row's steps), and keeping the levels learned. Until the
       pitch followed has carried a mark it has nothing to keep, and
       gives way sooner: the first letter is caught */
    const near = Math.abs(best - pitch) <= 2;
    if (best !== pitch && score[best] > score[pitch] + (near ? 1 : carried ? 6 : 2)) {
      pitch = best;
      carried = false;
      if (!near) {
        /* its own levels, from the start: not the last pitch's */
        const amp = (/** @type {number} */ db) => 2 * Math.sqrt(10 ** (db / 10)) / size;
        floor = amp(hush[best]); peak = amp(loud[best]);
      }
    }
  }

  /** @param {number} a @param {number} now */
  function afterwards(a, now) {
    /* the floor: the noise's usual level, learned while the key's up
       (quickly at first, to have one), up slowly so a mark beginning
       doesn't lift it, down a little faster */
    looks++;
    if (!down) floor += (a - floor) * (looks < 50 ? 0.2 : a > floor ? 0.01 : 0.03);
    /* (a tone that's fading is followed down while it's on: the next
       mark is measured against this one, not one from seconds ago) */
    peak += (a - peak) * (a > peak ? 0.2 : down ? 0.08 : 0.0015);
    const span = peak - floor;
    const there = peak > QUIET && peak > floor * standOut;
    const want = there && (down
      ? a > floor + span * 0.3
      : a > floor * standOut && a > floor + span * 0.45 && narrow() > NARROW);
    if (want !== down) {
      if (!run) runFrom = now - hopMs;       // it changed somewhere in the hop just heard
      if (++run >= SETTLE) {
        down = want;
        run = 0;
        if (down) {
          carried = true;
          /* the shape, measured afresh when the marks come at another pitch */
          if (said !== which()) { partsDown.fill(0); partsUp.fill(0); downLooks = 0; }
          said = which();
          saidHz = followed();
        }
        key(down, Math.max(0, runFrom));
      }
    } else {
      run = 0;
      if (there && said === which()) { parts(down ? partsDown : partsUp); if (down) downLooks++; }
    }
    tick(now);
    level({ at: now, level: there && span > 0 ? Math.max(0, Math.min(1, (a - floor) / span)) : 0, down });
  }

  return {
    /* a Float32Array (or anything indexed) of samples, any length */
    /** @param {ArrayLike<number>} samples */
    feed(samples) {
      for (let i = 0; i < samples.length; i++) {
        hist[at] = samples[i];
        at = (at + 1) % histSize;
        seen++;
        if (filled < histSize) filled++;
        if (++sinceLook >= hop && filled === histSize) { sinceLook = 0; look(); }
      }
    },
    /* the pitch, to the nearest 10 Hz: between the row's own steps,
       by how its two neighbours compare */
    get pitch() {
      if (held) return Math.round(near[nearAt] / 10) * 10;
      /* (the last mark's: the pitch followed between messages may
         wander off into the room) */
      const at = said >= 0 ? said : pitch;
      const l = heard[at - 1], c = heard[at], r = heard[at + 1];
      if (!(l > 0 && c > 0 && r > 0)) return PITCHES_HERE[at];
      const bend = Math.log(l) - 2 * Math.log(c) + Math.log(r);
      const lean = bend < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (Math.log(l) - Math.log(r)) / bend)) : 0;
      const step = (PITCHES_HERE[at + 1] - PITCHES_HERE[at - 1]) / 2;
      return Math.round((PITCHES_HERE[at] + lean * step) / 10) * 10;
    },
    /* "sine", "triangle", "square", "sawtooth", or null: not enough heard */
    /** @returns {Wave | null} */
    get wave() {
      const tone = partsDown[0] - partsUp[0];
      if (downLooks < 25 || tone <= 0) return null;
      /** @param {number} k */
      const share = k => Math.sqrt(Math.max(0, partsDown[k] - partsUp[k]) / tone);
      const second = share(1), third = share(2);
      return second > 0.25 ? "sawtooth" : third > 0.2 ? "square" : third > 0.055 ? "triangle" : "sine";
    },
    get down() { return down; },
    /* the sound still to be read (LAG_MS of it) read out, as silence follows */
    drain() { this.feed(new Float32Array(lag + size)); },
    /* the time of the sound read for the key */
    get now() { return seen * 1000 / sampleRate - lagMs; },
    /* and of the newest sound fed in */
    get fed() { return seen * 1000 / sampleRate; }
  };
}

/*
 * THE READER
 *
 * Key down for so long, up for so long: which marks, which spaces?
 * A set speed can't say: a hand isn't a metronome, and nobody told
 * us the speed anyway. But whatever the hand, its marks fall in two
 * heaps (dits and dahs) and its gaps in three (inside a letter,
 * between letters, between words):
 *
 *   marks   ▂█▂              ▂█▂
 *           dit              dah            the line between: half way
 *
 *   gaps    ▂█▂        ▂█▂            ▂█▂
 *          inside     letter          word
 *
 * So it learns from what it hears. Until it has heard both a short
 * mark and a long one it can't tell which it has (S ... at 10 wpm is
 * O --- at 30), so it holds the first marks back, a moment only:
 * the first dah after a dit settles it, or else a pause does, and it
 * goes with the speed it was given (`unit`, the dit expected, in ms).
 * Then everything held is read at once, and each mark as it ends.
 *
 * Spaces come from silence as it lasts: a letter space once the gap
 * outgrows a gap inside a letter, a word space (after it) once it
 * outgrows the letter gaps heard so far. A sender who stretches the
 * spaces (Farnsworth) is followed the same way.
 *
 * A tone heard from across a room breaks up now and then: the sound
 * off the walls cancels the sound straight from the beeper for a
 * moment, and one dit comes in as two pieces.
 *
 *   tone   ▄▄▄    ▄▄▄▄▄▄▄▄▄          a dit, with a 36 ms hole in it
 *   read   ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄          one dit, not  · ·
 *
 * So a mark's end waits a moment before it counts: silence much
 * shorter than any gap inside a letter (under 0.4 of one) is a hole,
 * and the mark goes on. Only then is a mark too short to be one (a
 * crackle) let go, so the pieces are measured together.
 *
 * A sender already known (`known`: what a reader `learned`, or just
 * { dit } in ms, from a pairing) is read from the first mark, nothing
 * held.
 *
 * A sender only expected (`expect`: { dit, dah, inside }, your own
 * fist from the profile) is a better first guess than a set speed,
 * and no more than that: the marks are still held until both kinds
 * are heard, because it may well be someone else keying. It's what a
 * lone heap is measured against, and how long a dah is to a dit.
 *
 *   mark(m, { on, gap, unit, sure, dah, at })   "." or "-": how long it
 *                                      was, the silence before it, the
 *                                      dit then, whether it was a clear
 *                                      call, how likely it was a dah
 *                                      (0..1), and when it ended
 *   space(kind)                        "letter", then maybe "word"
 */
const TWO_HEAPS = 2.2;      // longest over shortest: both a dit and a dah are in there
const HEAP_GAP = 1.7;       // and the step between the heaps is at least this
const BLIP_MS = 20;         // shorter than a 60 wpm dit: not a mark
const HOLE = 0.4;           // of the gap inside a letter: shorter silence is a hole in a mark
const LATE_MS = 50;         // a key down can come this long after its time (below)
const RECENT = 16;          // marks the dit and the dah are worked out from
const GAPS = 20;            // letter and word gaps remembered

/** @param {number[]} list */
const mean = list => list.reduce((n, x) => n + x, 0) / list.length;

/* a sorted list cut at its biggest step: [step, lower part, upper part] */
/** @param {number[]} sorted @returns {[number, number[], number[]]} */
function cut(sorted) {
  let at = 0, step = 0;
  for (let i = 0; i + 1 < sorted.length; i++) {
    const r = sorted[i + 1] / sorted[i];
    if (r > step) { step = r; at = i; }
  }
  return [step, sorted.slice(0, at + 1), sorted.slice(at + 1)];
}

/** @param {ReaderOptions} [options] */
export function createReader({ unit = 60, mark = () => { }, space = () => { }, known = null, expect = null } = {}) {
  const prior = known?.dit ?? expect?.dit ?? unit;
  const ratio = expect ? Math.max(2, Math.min(4.5, expect.dah / expect.dit)) : 3;   // a dah to a dit, when only one kind is heard
  let dit = prior, dah = known?.dah ?? prior * 3;
  let inside = known?.inside ?? prior;   // the gap inside a letter, lately
  let settled = !!known;      // a sender whose timing we hold needs no holding back
  /** @type {{ on: number, gap: number | null, at: number }[]} */
  let held = [];              // before it's settled: { on, gap }
  /** @type {number[]} */
  let recent = [];            // the last marks' lengths
  let gaps = [...(known?.gaps ?? [])];   // the last letter and word gaps
  /** @type {number | null} */
  let downAt = null;
  /** @type {number | null} */
  let lastUp = null;
  let given = 0;              // spaces since the last mark: 0, 1 letter, 2 word
  /** @type {{ from: number, at: number } | null} */
  let ending = null;          // a mark that's ended, unless the tone comes back (a hole)

  const edge = () => (dit + dah) / 2;               // between a dit and a dah
  /* the longest silence that's a hole in a mark, not a gap: before
     the sender's settled, only the briefest (a 60 wpm dit) */
  const hole = () => settled ? Math.max(BLIP_MS, Math.min(dit, inside) * HOLE) : BLIP_MS;
  const letterAt = () => inside + dit;              // textbook: 1 + 1, half way to 3
  function wordAt() {
    if (gaps.length >= 6) {
      const sorted = [...gaps].sort((a, b) => a - b);
      const [step, low, high] = cut(sorted);
      if (step >= 1.4) return Math.sqrt(low[low.length - 1] * high[0]);
      /* one heap: letter gaps (a run of one-letter words is rarer
         than a long word) */
      return Math.max(letterAt() * 2, Math.exp(mean(sorted.map(Math.log))) * 1.7);
    }
    /* few gaps heard yet. Textbook: between 3 and 7. But a sender
       who stretches the spaces has letter gaps longer than that, so
       a word space is also well beyond the shortest gap heard so
       far: only the very first can be called too soon */
    return Math.max(dit * 5, gaps.length ? Math.min(...gaps) * 1.7 : 0);
  }

  /* the dit and the dah, from the marks heard lately */
  /** @param {number} on @param {Mark} was */
  function learn(on, was) {
    recent.push(on);
    if (recent.length > RECENT) recent.shift();
    const sorted = [...recent].sort((a, b) => a - b);
    const [step, low, high] = sorted.length > 1 ? cut(sorted) : [0, [], []];
    if (step >= HEAP_GAP && sorted[sorted.length - 1] / sorted[0] >= TWO_HEAPS) {
      dit += (mean(low) - dit) * 0.5;
      dah += (mean(high) - dah) * 0.5;
    } else if (was === ".") dit += (on - dit) * 0.2;
    else dah += (on - dah) * 0.2;
    /* a dah is never close to a dit, nor far beyond it: one stray
       mark can't drag the line between them away */
    dah = Math.max(dit * 2, Math.min(dit * 4.5, dah));
  }

  /** @param {number} on @param {number | null} gap @param {number} at */
  function read(on, gap, at) {
    if (gap !== null) {
      if (given < 1 && gap >= letterAt()) { given = 1; space("letter"); }
      if (given < 2 && gap >= wordAt()) { given = 2; space("word"); }
      if (given === 0) inside += (gap - inside) * 0.2;
      /* a long pause is nobody's word space: left out of the count */
      else if (gap < wordAt() * 6) { gaps.push(gap); if (gaps.length > GAPS) gaps.shift(); }
    }
    const m = on < edge() ? "." : "-";
    const sure = Math.abs(on - edge()) > edge() * 0.25;
    /* how likely a dah: even at the line between the two, surer the
       further from it, against how far apart this hand's dit and dah
       are (a call that's clear, by the line above, is 80% or more) */
    const dahOdds = 1 / (1 + Math.exp(-(on - edge()) / ((dah - dit) * 0.18)));
    mark(m, { on: Math.round(on), gap: gap === null ? null : Math.round(gap), unit: Math.round(dit * 10) / 10, sure, dah: Math.round(dahOdds * 1000) / 1000, at });
    learn(on, m);
    given = 0;
  }

  /* both heaps heard (or `force`: a pause, go with what there is) */
  /** @param {boolean} force */
  function settle(force) {
    if (!held.length) return;
    const sorted = held.map(h => h.on).sort((a, b) => a - b);
    const [step, low, high] = sorted.length > 1 ? cut(sorted) : [0, [], []];
    if (step >= HEAP_GAP && sorted[sorted.length - 1] / sorted[0] >= TWO_HEAPS) {
      dit = mean(low);
      dah = mean(high);
    } else if (!force) return;
    else {
      /* one heap: all dits, or all dahs? Marks much longer than the
         gaps between them are dahs; otherwise, whichever is nearer
         the speed we were told */
      const m = sorted[Math.floor(sorted.length / 2)];
      /* (after the first, every held mark has a gap before it) */
      const between = held.slice(1).map(h => /** @type {number} */ (h.gap));
      const dahs = between.length && m / Math.min(...between) > 2
        ? true
        : Math.abs(Math.log(m / 3 / prior)) < Math.abs(Math.log(m / prior));
      dit = dahs ? m / ratio : m;
      dah = dit * ratio;
    }
    dah = Math.max(dit * 2, Math.min(dit * 4.5, dah));
    inside = expect ? dit * expect.inside / expect.dit : dit;
    settled = true;
    recent = sorted.slice(-RECENT);
    const waiting = held;
    held = [];
    const keep = recent;
    for (const h of waiting) { read(h.on, h.gap, h.at); recent = keep.slice(); }
  }

  /* the mark that ended counts now: the silence after it is no hole */
  function ended() {
    if (!ending) return;
    const { from, at } = ending;
    ending = null;
    const on = at - from, gap = lastUp === null ? null : from - lastUp;
    /* a crackle: as if it never happened (the silence runs on) */
    if (on < (settled ? Math.max(BLIP_MS, dit * 0.3) : BLIP_MS)) return;
    lastUp = at;
    if (!settled) {
      held.push({ on, gap, at });
      settle(held.length >= 8);
      return;
    }
    read(on, gap, at);
  }

  return {
    /** @param {number} at */
    down(at) {
      /* back within a hole: the mark that ended goes on */
      if (ending && at - ending.at < hole()) { downAt = ending.from; ending = null; return; }
      ended();
      downAt = at;
    },
    /** @param {number} at */
    up(at) {
      if (downAt === null) return;
      ending = { from: downAt, at };
      downAt = null;
    },
    /* time passing: silence turns into spaces */
    /** @param {number} at */
    tick(at) {
      /* (a detector says the key is down only once the tone has lasted,
         and stamps it with when it began: the clock may be this far
         past a hole before the down that ends it comes in) */
      if (ending && at - ending.at >= hole() + LATE_MS) ended();
      /* (a mark still ending isn't silence yet) */
      if (ending || downAt !== null || lastUp === null) return;
      const quiet = at - lastUp;
      if (!settled) {
        const longest = Math.max(...held.map(h => h.on));
        if (quiet > Math.max(600, longest * 8)) settle(true);
        if (!settled) return;
      }
      if (given < 1 && quiet >= letterAt()) { given = 1; space("letter"); }
      if (given < 2 && quiet >= wordAt()) { given = 2; space("word"); }
    },
    /* the end of a recording: what's held is read, the last letter closed */
    flush() {
      ended();
      if (!settled) settle(true);
      if (lastUp !== null && given < 1) { given = 1; space("letter"); }
    },
    get settled() { return settled; },
    get unit() { return dit; },
    get wpm() { return 1200 / dit; },
    /* the speed the spaces are sent at, when they're stretched
       (Farnsworth: letters at one speed, the room between them at a
       slower one); the same as wpm when they aren't. A word of 50
       units: 31 of them marks and the gaps inside letters, 19 spaces */
    get fwpm() {
      if (gaps.length < 4) return 1200 / dit;
      const sorted = [...gaps].sort((a, b) => a - b);
      const [step, low] = cut(sorted);
      const space = mean(step >= 1.4 ? low : sorted) / 3;    // a letter space is three
      return space > dit * 1.4 ? 60000 / (31 * dit + 19 * space) : 1200 / dit;
    },
    /* this sender's timing, to start another reader from (`known`) */
    get learned() { return { dit, dah, inside, gaps: [...gaps] }; }
  };
}

/* the detector and the reader, joined: samples in, Morse out */
/**
 * @param {ReaderOptions & {
 *   sampleRate: number,
 *   hold?: Hold | null,
 *   key?: (down: boolean, at: number) => void,
 *   level?: (level: Level) => void }} options
 */
export function createHearing({ sampleRate, hold = null, unit, known, expect, mark, space, key = () => { }, level = () => { } }) {
  const reader = createReader({ unit, known, expect, mark, space });
  const detector = createDetector({
    sampleRate,
    hold,
    key(down, at) { if (down) reader.down(at); else reader.up(at); key(down, at); },
    tick: at => reader.tick(at),
    level
  });
  return {
    feed: (/** @type {ArrayLike<number>} */ samples) => detector.feed(samples),
    flush() {
      detector.drain();
      if (detector.down) { reader.up(detector.now); key(false, detector.now); }
      reader.flush();
    },
    get pitch() { return detector.pitch; },
    get fed() { return detector.fed; },
    get wave() { return detector.wave; },
    get settled() { return reader.settled; },
    get wpm() { return reader.wpm; },
    get fwpm() { return reader.fwpm; },
    get unit() { return reader.unit; },
    get learned() { return reader.learned; }
  };
}

/*
 * A whole recording at once: { morse: ".... .. / -", wpm, fwpm, pitch, wave }.
 *
 * Heard twice. Live, the first spaces are called before the sender's
 * spacing is known (stretched spaces start out as word spaces); a
 * recording can be listened through once to learn the hand, then
 * read from the start knowing it. The second time costs nothing:
 * only the key's ups and downs are gone over again, not the sound.
 */
/**
 * @param {ArrayLike<number>} samples @param {number} sampleRate
 * @param {Omit<ReaderOptions, "known"> & { hold?: Hold | null, level?: (level: Level) => void }} [options]
 * @returns {{ morse: string, wpm: number, fwpm: number, pitch: number, wave: Wave | null }}
 */
export function hear(samples, sampleRate, { unit = 60, hold = null, expect = null, mark = () => { }, space = () => { }, level = () => { } } = {}) {
  /** @type {[boolean, number][]} */
  const keyed = [];
  const first = createHearing({ sampleRate, hold, unit, expect, level, key: (down, at) => keyed.push([down, at]) });
  first.feed(samples);
  first.flush();
  let morse = "";
  const reader = createReader({
    known: first.learned,
    mark(m, how) { morse += m; mark(m, how); },
    space(kind) { morse = kind === "word" ? morse.replace(/ $/, "") + " / " : morse + " "; space(kind); }
  });
  for (const [down, at] of keyed) { if (down) reader.down(at); else reader.up(at); }
  reader.flush();
  return { morse: morse.trim().replace(/ \/$/, ""), wpm: first.wpm, fwpm: reader.fwpm, pitch: first.pitch, wave: first.wave };
}
