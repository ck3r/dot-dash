/*
 * ============================================================
 * TX PLAYER — play a message back, with a scrub bar
 * ============================================================
 *
 * A message becomes a timeline of marks (ms from the start):
 *
 *   H              E        /   …
 *   █ █ █ █ ░░░░░░ █ ░░░░░░░░░░░░░░░ …
 *   ↑ dit, gap 1   ↑ letter gap      ↑ word gap (Farnsworth-stretched)
 *
 * Sound is scheduled a little ahead on the audio clock (a
 * "lookahead" scheduler), so it stays exact even if the page is
 * busy; everything you SEE (logo, message, tree, scrub bar) is
 * drawn each frame from the same position.
 *
 *   createPlayer({ sound, timing, lineOf, frame, end, rounds, gap })
 *     lineOf(words, rec)  the timeline, if not timing's (the voice)
 *     load(words)     set the message (array of words of codes)
 *     play()  pause()  stop()  seek(ms)
 *     playing, position, duration, round (which time through, from 0)
 *
 *   frame(state)  every animation frame while playing / seeking:
 *     { position, duration, down, symbol, letter, mark, path }
 *       symbol: "." or "-" while a mark is sounding, else null
 *       phase: { kind: "hold" | "gap", elapsed, ideal, … } for the
 *              timing bar (null before the first / after the last)
 *       letter / mark: indexes of the letter and mark reached
 *       path: that letter's marks so far (".-" …), "" in a gap
 *     A spoken line (line.speech) has no letter under way: each lands
 *     whole as its word starts, the word and the letter one moment
 *     (path ""; mark: the letter's last; no symbol or phase). One
 *     that says the marks (line.traces: dit-DAH) is traced like the
 *     tone's, each mark down while its word is said
 *   end()         reached the end (not called while repeating)
 *
 *   rounds()  → how many times to play it (1, 3, Infinity …).
 *               Between rounds it keeps PLAYING through a pause
 *               of gap() ms (a word space), so play/pause behave
 *               the same at any moment
 */

/**
 * The timeline's shapes, all times in ms from the start. (The voice
 * makes one too: shared/voice.js voiceTimeline.)
 *
 * @typedef {"inner" | "letter" | "word" | null} GapKind   the gap before a mark
 * @typedef {object} TimedMark
 * @property {number} start
 * @property {number} end
 * @property {string} mark          "." or "-"
 * @property {number} letter        which letter, from 0
 * @property {number} index         which mark in it
 * @property {number} ideal         how long it should be
 * @property {GapKind} gapKind
 * @property {number} idealGap
 * @property {boolean} recorded     keyed by hand (rec), not ideal
 * @typedef {{ code: string, start: number, end: number, first: number, last: number }} TimedLetter
 * @typedef {{ start: number, end: number, word: string }} Said     a word of the voice's
 * @typedef {object} Line
 * @property {TimedMark[]} marks
 * @property {TimedLetter[]} letters
 * @property {number} duration
 * @property {Said[]} [speech]      a spoken line: what sounds
 * @property {boolean} [traces]     and it says the marks (dit-DAH)
 * @typedef {[number, number | null, number?] | null} Rec   how a mark was keyed: on, gap, unit
 * @typedef {import("../core/keyer.js").Timing} Timing
 *
 * @typedef {object} PlayState     what frame() is given
 * @property {number} position
 * @property {number} duration
 * @property {boolean} down
 * @property {string | null} symbol
 * @property {number} letter
 * @property {number} mark
 * @property {string} path
 * @property {{ kind: "hold" | "gap", elapsed: number, ideal: number, symbol?: string, gap?: GapKind } | null} phase
 * @property {boolean} [between]    in the pause between rounds
 */

const LOOKAHEAD = 160;   // ms of sound scheduled ahead
const TICK = 40;         // ms between scheduler runs

/*
 * rec (optional): how each mark was actually keyed, in order,
 * as [on, gap, unit] (or null): ms held, ms waited before it, and
 * the unit length (speed) it was keyed at. Recorded marks keep
 * YOUR rhythm, scaled to the current speed (keyed at 5 wpm and
 * played at 10, everything runs twice as fast, quirks and all);
 * anything missing plays at the ideal timing. A very long pause
 * (you stopped to think) is capped at two word gaps.
 */
/**
 * @param {import("../core/morse.js").Words} words @param {Pick<Timing, "unit" | "letter" | "word">} t
 * @param {Rec[]} [rec] @returns {Line}
 */
export function timeline(words, t, rec = []) {
  /** @type {TimedMark[]} */
  const marks = [];
  /** @type {TimedLetter[]} */
  const letters = [];
  let at = 0;
  let k = 0;
  words.forEach((word, w) => {
    word.forEach((code, c) => {
      const first = marks.length;
      [...code].forEach((m, i) => {
        const ideal = (m === "." ? 1 : 3) * t.unit;
        const r = rec[k++] ?? null;
        const scale = r?.[2] ? t.unit / r[2] : 1;      // keyed at another speed
        /** @type {GapKind} */
        let gapKind = null;
        let idealGap = 0, gap = 0;
        if (marks.length) {
          gapKind = i ? "inner" : c ? "letter" : "word";
          idealGap = gapKind === "inner" ? t.unit : gapKind === "letter" ? t.letter : t.word;
          gap = Math.min(r?.[1] != null ? r[1] * scale : idealGap, 2 * t.word);
        }
        at += gap;
        const length = r ? r[0] * scale : ideal;
        marks.push({ start: at, end: at + length, mark: m, letter: letters.length, index: i, ideal, gapKind, idealGap, recorded: !!r });
        at += length;
      });
      letters.push({ code, start: marks[first].start, end: at, first, last: marks.length - 1 });
    });
  });
  const duration = marks.length ? marks[marks.length - 1].end : 0;
  return { marks, letters, duration };
}


/**
 * What plays: shared/sound.js's, or anything with these.
 * @typedef {{ unlock?: () => unknown, silence: () => void, mark: (delay: number, length: number) => void, say: (word: string, delay: number, skip: number) => unknown }} Sounds
 * @param {object} o
 * @param {Sounds} o.sound
 * @param {() => Timing} o.timing
 * @param {(words: import("../core/morse.js").Words, rec: Rec[]) => Line} [o.lineOf]
 * @param {(state: PlayState) => void} o.frame
 * @param {() => void} o.end
 * @param {() => number} [o.rounds]
 * @param {() => number} [o.gap]
 */
export function createPlayer({ sound, timing, lineOf = (words, rec) => timeline(words, timing(), rec), frame, end, rounds = () => 1, gap = () => 0 }) {
  /** @type {import("../core/morse.js").Words} */
  let words = [];
  /** @type {Rec[]} */
  let rec = [];
  /** @type {Line} */
  let line = { marks: [], letters: [], duration: 0 };

  let playing = false;
  let position = 0;          // ms into the message (when paused)
  let startedAt = 0;         // performance.now() when position 0 would have been
  let nextMark = 0;          // first mark not yet sent to the sound
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let ticker;
  let raf = 0;

  /* while repeating, time keeps running past the end; each round
     starts `round` ms after the previous one */
  let soundBase = 0;         // start of the round the scheduler is in
  let viewBase = 0;          // start of the round on screen
  let soundRound = 0;        // which round each of them is on (0 = first)
  let viewRound = 0;

  const now = () => performance.now();
  const elapsed = () => now() - startedAt;
  const round = () => line.duration + gap();
  const current = () => (playing ? Math.min(elapsed() - viewBase, line.duration) : position);

  /* what sounds: the marks, or a spoken line's words (all marks if
     there's nothing in it to say, so it's never just silence) */
  const cues = () => (line.speech?.length ? line.speech : line.marks);
  /** @param {TimedMark | Said} c @param {number} delay @param {number} [skip] */
  const cue = (c, delay, skip = 0) => {
    if ("word" in c && c.word) sound.say(c.word, delay, skip / 1000);
    else sound.mark(delay, (c.end - c.start - skip) / 1000);
  };

  /** @param {import("../core/morse.js").Words} next @param {Rec[]} [recording] */
  function load(next, recording = []) {
    stop();
    words = next;
    rec = recording;
    line = lineOf(words, rec);
  }

  /*
   * The speed changed mid-play: rebuild the timeline and carry on
   * from the same place in the message (the same mark, the same
   * fraction of the way through it or the gap after it).
   */
  function retime() {
    if (!line.marks.length) return;
    const was = playing;
    const pos = current();
    const old = line;
    line = lineOf(words, rec);

    let next = 0;
    const ms = old.marks;
    let i = -1;
    while (i + 1 < ms.length && ms[i + 1].start <= pos) i++;
    if (i < 0) {
      next = 0;
    } else {
      const a = ms[i], b = line.marks[i];
      if (pos < a.end) {
        next = b.start + (pos - a.start) / (a.end - a.start) * (b.end - b.start);
      } else if (i + 1 < ms.length) {
        const gapOld = ms[i + 1].start - a.end, gapNew = line.marks[i + 1].start - b.end;
        next = b.end + (gapOld ? (pos - a.end) / gapOld : 0) * gapNew;
      } else {
        next = line.duration;
      }
    }
    if (was) pause();
    position = Math.max(0, Math.min(next, line.duration));
    if (was) play();
    else frame(stateAt(position));
  }

  /* where in the message a position falls */
  /** @param {number} pos @returns {PlayState} */
  function stateAt(pos) {
    const { marks, letters, duration } = line;
    const whole = line.speech && !line.traces;      // letters land whole
    let letter = -1, mark = -1, down = false, path = "";
    for (let i = 0; i < marks.length && marks[i].start <= pos; i++) {
      mark = i;
      letter = marks[i].letter;
    }
    if (mark >= 0) {
      const m = marks[mark];
      down = pos < m.end;
      const l = letters[letter];
      /* inside the letter (or its inner gaps): the path so far;
         at the very end the last letter is over too, so it lands
         (between rounds and when the message ends, not just mid-way) */
      if (!whole && pos < l.end + 1 && pos < duration) path = l.code.slice(0, m.index + 1);
    }
    const symbol = down && !whole ? marks[mark].mark : null;

    /* for the timing bar: what's happening now, and how long it
       should ideally last */
    /** @type {PlayState["phase"]} */
    let phase = null;
    if (whole) phase = null;
    else if (mark >= 0 && down) {
      const m = marks[mark];
      phase = { kind: "hold", elapsed: pos - m.start, ideal: m.ideal, symbol: m.mark };
    } else if (mark >= 0 && mark + 1 < marks.length) {
      const next = marks[mark + 1];
      phase = { kind: "gap", elapsed: pos - marks[mark].end, ideal: next.idealGap, gap: next.gapKind };
    }
    if (whole && letter >= 0) mark = letters[letter].last;
    return { position: Math.min(pos, duration), duration, down, symbol, letter, mark, path, phase };
  }

  function schedule() {
    const t = elapsed();
    /* Out of sight (the tab behind another, the app put away, the
       screen off) there are no frames, so loop() never sees the end:
       the sound stops, yet the player, and the system's card with it,
       would say playing until it's looked at again. The scheduler still
       runs, so it ends the message here instead. */
    const last = rounds();
    if (globalThis.document?.hidden && Number.isFinite(last) && t >= (last - 1) * round() + line.duration) {
      cancelAnimationFrame(raf);
      frame(stateAt(line.duration));
      pause();
      position = line.duration;
      end();
      return;
    }
    const marks = cues();
    for (;;) {
      if (nextMark >= marks.length) {
        if (soundRound + 1 >= rounds()) break;
        soundRound++;
        soundBase += round();                          // on to the next round
        nextMark = 0;
      }
      const m = marks[nextMark];
      const at = soundBase + m.start;
      if (at >= t + LOOKAHEAD) break;
      nextMark++;
      const length = m.end - m.start;
      if (at < t - 5) {
        /* started already (a seek, a speed change): sound what's left of it */
        if (at + length > t + 5) cue(m, 0, t - at);
        continue;
      }
      cue(m, (at - t) / 1000);
    }
  }

  function loop() {
    const t = elapsed() - viewBase;
    if (t >= line.duration) {
      if (viewRound + 1 >= rounds()) {
        frame(stateAt(line.duration));
        pause();
        position = line.duration;
        end();
        return;
      }
      if (t >= round()) {
        viewBase += round();                           // next round begins
        viewRound++;
      } else {
        frame({ ...stateAt(line.duration), between: true });   // the pause between rounds
        raf = requestAnimationFrame(loop);
        return;
      }
    }
    frame(stateAt(elapsed() - viewBase));
    raf = requestAnimationFrame(loop);
  }

  function play() {
    if (!line.marks.length) return;
    if (position >= line.duration) position = 0;
    sound.unlock?.();
    playing = true;
    startedAt = now() - position;
    soundBase = viewBase = 0;
    soundRound = viewRound = 0;
    nextMark = cues().findIndex(m => m.end > position + 5);   // including one under way
    if (nextMark < 0) nextMark = cues().length;
    schedule();
    ticker = setInterval(schedule, TICK);
    loop();
  }

  function pause() {
    if (!playing) return;
    position = current();
    playing = false;
    clearInterval(ticker);
    cancelAnimationFrame(raf);
    sound.silence();
  }

  function stop() {
    pause();
    position = 0;
  }

  /** @param {number} pos */
  function seek(pos) {
    const wasPlaying = playing;
    pause();
    position = Math.max(0, Math.min(pos, line.duration));
    frame(stateAt(position));
    if (wasPlaying) play();
  }

  return {
    load, retime, play, pause, stop, seek, stateAt,
    get playing() { return playing; },
    get position() { return current(); },
    get duration() { return line.duration; },
    get round() { return playing ? viewRound : 0; },   // which time through (repeat), from 0
    get line() { return line; },             // the timeline: its letters, for the pop-out
    get loaded() { return line.marks.length > 0; }
  };
}
