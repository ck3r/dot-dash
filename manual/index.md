# operator's manual · dot-da.sh

How to use the dot-da.sh Morse station: keying, typing, playing, receiving, sharing, the settings, the app, and what to do when something doesn't work.

Source: https://dot-da.sh/manual/

The station is a Morse key you can hear, see and share: key or type a message, play it back as sound, light or vibration, read Morse from a microphone or a camera, and send it to anyone as a link. This is how each part works, and what to do when something doesn't.

### at a glance

```
 ┌──────┬──────────────────────
 │ tree │ the tape: the Morse
 │ card │ over its letters
 │      │ counts            ↵
 ├──────┴──────────────────────
 │ tx rx   ♪ ☼ ≋   suggestions
 │ ⚙ ▶ 0.0/5.6s ────── ↻  .- A
 ├─────────────────────────────
 │    dit    │   dah   │ ˽ /
 │           │         │ ⌫ ↵
 └─────────────────────────────
```

- From the top: the tape, where the message is written a line at a time; the tabs and the outputs; the settings, the player and the switch between keys and text; then the keys.
- **tx** sends: you key or type. **rx** receives: the station listens or watches, and writes what it reads onto the tape.
- The column at the left follows what you key: where you are in the Morse tree, then a card for the character showing (its marks, its name, what it could be misheard as). `><` opens the whole tree.
- Everything is in place from the start and stays there: controls don't move or rearrange as you use them.

### keying

Tap the keys: **dit** (a short mark, `.`) and **dah** (a long one, `-`). At the side: `˽` ends a letter (hold it for a word space), `/` ends a word, `⌫` takes back the last mark (hold it for words), and `↵` starts a new line.

On a computer the keyboard keys too:

- **dit**: `.` `[` `A` `1`, or the left Ctrl key with *ctrl* on
- **dah**: `-` `]` `D` `3`, or the right Ctrl key with *ctrl* on
- **letter space, word space**: Space (hold for a word space), `/`
- **back, return**: Backspace, Enter

**How it times you** is the *key* setting. Long-press the `.- A` switch to choose:

- **tap**: No timing: each press is one mark, and you end letters and words with `˽` and `/`. The easiest place to start.
- **straight**: One key, as on a real straight key: how long you hold decides dit or dah, how long you wait decides a letter or a word space.
- **bug**: The dit side repeats dits by itself while held; the dah side you time yourself.
- **iambic A, iambic B**: Two paddles. Hold one and it repeats; squeeze both and they alternate `.-.-`. Letting go of a squeeze stops after the current mark (A) or sends one more (B).
- **ultimatic**: Two paddles; squeezed, the one pressed last wins and repeats.

With timing on, the bar above the keys shows each press against your speed: key down fills in colour, key up in grey, and a mark or space that lands on time takes a brass edge. Tap it for the details.

A key with a mark in its corner holds more: press and hold, slide onto one, and let go. A letter's key holds the numbers and symbols that start with its code (`V` holds `3`).

With *pro* on, a prosign keyed as one letter does its job: AR, SK, BK and CL return, HH erases the word before it, and BT and AA lay out the text.

### typing

Tap the `.- A` switch to swap the keys for a keyboard, and type text: its Morse appears above each letter as you go. The `123` keys hold numbers and symbols. Swipe down on the switch to put the keys away and give the tape the room.

Pasting text works too, and so does a link from the browser extension or the bookmarklet, which arrives on the line ready to play.

### the tape

- The tape holds what you've keyed, a line at a time: the current line at the bottom with the `>`, earlier lines above it. `↵` (Enter) moves on to a new line; nothing is sent anywhere.
- `×` clears the message being written; `⌫` brings it back. To clear the whole history, scroll to its top, pull down and hold until the brass line fills; or use *clear history* in the privacy `(i)`.
- The counts under the tape copy: tap *chars* or *words* for the text, *dits* or *dahs* for the Morse.
- The history is kept on this device only, and never uploaded.

### playing back

`▶` (or `K`) plays the line; Space pauses while it plays. `↻` repeats. The bar beside the time is the whole message: drag it to scrub.

While it plays: `←` `→` step a letter, Shift or `J` `L` a word, Home and End jump to either end, and `0`–`9` to that tenth of the message (`5`: halfway).

It plays back as you keyed it, every long dah and rushed gap included. Turn on *pretty* (or hold the time) for textbook timing instead.

### sound, light, vibration

Keying and playback come out through the three switches: tap one to turn it on or off, hold it for its choices. Off is grey; on is lit.

- **♪ sound**: A tone (sine, triangle, square, sawtooth), the clack of a telegraph *sounder*, or the marks spoken: *Di-Dah* or *Dot Dash*. In the settings, *voice* adds the letters read out as playback goes (*ALFA* for the phonetic alphabet, *ABC* for letter names).
- **☼ light**: The *signal lamp* fills the screen for playback (it asks first, and asks twice when it would flash more than three times a second); tap it to stop. On Android the *flashlight* can be the light instead.
- **≋ vibration**: In the Android app: the phone buzzes with each mark, *soft*, *medium* or *strong* (hold ≋ to choose). Past 20 wpm a phone's motor blurs one buzz into the next, so with ≋ on, playback goes no faster, the sound and the light in step with it. A web page can't set how hard a phone buzzes, so on the website it's the app's only.

The station's own lamp, the switch in the bar, and a brass glow round the tape always follow the signal.

### settings

`⚙` opens the tray. A setting whose output is off is greyed; touching it turns that output back on. Tap a checkbox's word to see what it does.

- **wpm, farns.**: The speed, in words per minute. *Farnsworth* sends each letter at full speed but stretches the gaps between letters and words, so you learn a letter's sound whole rather than counting marks.
- **vol, pitch**: The tone's loudness and note.
- **key, sound, voice, light**: The same choices as holding `.- A`, ♪ and ☼.
- **ctrl**: The Ctrl keys as paddles (left dit, right dah), for a USB paddle adapter.
- **mouse**: Click the tape and the mouse becomes the key: left button dit, right dah. Esc gives the pointer back.
- **finish, next**: Suggestions beside the tabs: letters and words that finish what you've started, or what might come next. A tap keys one. They help, but leave them off to practise.
- **about**: Shows or hides the card in the left column.
- **pro**: Prosigns read as themselves (`<AR>`, not `+`) and do their job when keyed.
- **cut**: Cut numbers: in a word with a digit, T A U V E B D N read as 0 1 2 3 5 7 8 9, so 5NN is 599.
- **pretty**: Playback in textbook timing.

How it looks is in the profile (the ring at the top right): *color*, dits red and dahs blue or one colour, and *invert*, the light theme. Both carry over to the reference.

At the foot of the tray, *report* shows what's needed to help with a problem, to send by email or copy: the version, this device, the settings and the last errors. Never your messages.

### receiving

Switch to **rx** and the station reads Morse onto the tape. In rx, ♪ and ☼ choose what it reads:

- **♪ sound**: Tap to listen with the microphone, or open a recording (a sound, or a video's sound), or drop one onto the tape. *isolate* plays back only the tone that was read, without the noise around it. To read a sender from further off, hold it close until its pitch shows in the corner of the tape, tap *lock*, then step back: the station listens at that pitch alone. Tap it again to let it find the pitch itself.
- **☼ light**: Point the camera at a lamp and tap it: the ring is what's watched (drag it, pinch or zoom). *lamp* reads how bright the ring is; *blink* reads how much it changes, for a light that doesn't go fully dark (keep the camera still). A video works too.

The first time, the phone or browser asks for the microphone or the camera. What's heard or seen stays on this device.

To see what's heard rather than read it, [the lamp](https://dot-da.sh/lamp/) lights a whole screen with each mark.

### sharing

Every message is a link, and the link is the message: `dot-da.sh/?/…` carries the Morse in the address, so it opens the station with it on the line, ready to play. In a chat, its preview shows the Morse, the text and a moving card.

*share* above the station offers:

- **copy** the Morse, the text, or the link (*with my settings* adds your speed, pitch and sound to it, used for that visit only).
- **save** the message as `.txt`, a `.sh` script that plays it in a terminal, a `.wav` sound or a moving `.gif`.
- **share…**: the phone's own share sheet.

A link's message reaches the server when it's opened, so share only what you'd put in any link. Morse is an encoding, not encryption.

### practice, the games, print, the lamp, the reference

- [Practice](https://dot-da.sh/practice/) is how the code is taught, before the games: *send* shows a character and you key it; *copy* sounds one and you key it back by ear; *groups* are Koch's, five groups of five at full speed from two characters, typed back, and one more each time you copy 90%. A character is learned once you've got it right three times running; the row along the top shows how far you are.
- [Key hero](https://dot-da.sh/hero/) is a game for the sending hand: Morse comes down a road, and you key each mark as it reaches the line.
- [Key dash](https://dot-da.sh/dash/) is a runner: each letter comes at it a mark at a time. Jump a dot with the dit key, duck a dash with the dah key held, and let go as each dash ends for the brass crumbs.
- [Nibble](https://dot-da.sh/nibble/) is Wordle in Morse time: a letter hidden in thirteen units of time. Key a guess (it has to read as a letter); each unit you filled lights green where the letter sounds too, yellow where it's silent. Five guesses.
- [monKey](https://dot-da.sh/monkey/) is a game for the ear: a letter sounds at full speed, nothing drawn, and you type or tap it before the next one comes. A miss is a strike; the card lists the letters you heard as others.
- [Key stack](https://dot-da.sh/stack/) builds a text as a tower of tiles, a mark to each. Press a dit as its tile lines up with the brass square; press a dah as it comes in, hold, and let go as it lines up.
- [Key cross](https://dot-da.sh/cross/) is a crossword in Morse: a clue for a word, a row for each of its letters, each row keyed with its letter's marks from memory. Hints on asking; a puzzle a day.
- [Print](https://dot-da.sh/print/) makes Morse code art from a message, for a tattoo, a print or a poster: lines, rings, spokes or a spiral, in your colours, read back to check and saved as SVG or PNG.
- [The lamp](https://dot-da.sh/lamp/) is a screen that listens: open it on a laptop, play Morse from a phone nearby, and the whole screen lights with every mark, the letters it heard shown faint. Several screens in one room each light on their own, with nothing sent between them. It asks before it flashes, as the signal lamp does.
- [The reference](https://dot-da.sh/ref/) has every character, prosign, Q code and abbreviation, each with its own page, sound and pictures, and [how Morse works](https://dot-da.sh/ref/how-it-works/) in short answers.
- The [browser extension](https://dot-da.sh/extension/) and the [bookmarklet](https://dot-da.sh/bookmarklet/) bring text from any page to the station.

### the app

The Android app is the same station, kept on the phone, so it works with no connection at all. What it adds:

- **Vibration** at a strength you choose (≋, above).
- **Links open in the app**: a `dot-da.sh` link tapped in a chat or a QR code opens there instead of the browser, even offline.
- **Shortcuts**: hold the app's icon for the station, the chart, the reference or Key hero. The phone's search finds them too.

It asks for the microphone and the camera only when you first use rx, or the flashlight; nothing is asked at install.

Every way to have the station (the web app installed from a browser, the iPhone and watch apps to come): [the app page](https://dot-da.sh/app/).

### troubleshooting

- **The app doesn't vibrate**: Check, in order:  ≋ is on: lit, not grey. Hold it to see the strength. The phone's **media vibration** is on. The app buzzes as media, so that setting silences it. On a Pixel: Settings › Sound & vibration › Vibration & haptics › Media vibration. Other phones put it under Sounds and vibration › Vibration intensity › Media. The app can't see that setting, so it can't tell you it's off; *not felt?* at the end of ≋'s list brings you here. Battery saver and Do Not Disturb are off. Some phones stop vibration in either, and the app can't tell.
- **≋ says "app only" on the website**: A web page can only buzz at full strength, on or off, and an iPhone's browser not at all. Vibration is the app's for now.
- **There's no sound**: Check that ♪ is lit and *vol* is up in the settings, and that the phone's media volume is up (not the ringer). On an iPhone, the ring/silent switch can silence a web page. In some browsers the first tap on the page is what lets it make sound at all.
- **The microphone or camera was refused**: Once refused, the station can't ask again; it has to be allowed by hand:  In the app: Settings › Apps › dot-da.sh › Permissions. In a browser: the icon at the left of the address bar, then the site's permissions.  Then reload the page.
- **The flashlight lags, or there's no flashlight choice**: A page reaches the flashlight through the camera, and each switch takes time: tens of milliseconds on some phones, a couple of hundred on others. The station measures it when the flashlight is chosen, and playback goes no faster than it can follow. The choice appears only where the browser offers the torch: Chrome on Android, and the app.
- **The signal lamp asks before it flashes**: A flashing screen can harm people with photosensitive epilepsy, so the lamp asks first, and asks again when a message would flash more than three times a second. Slowing the speed (wpm) brings it under that.
- **Links open in the browser, not the app**: Android opens `dot-da.sh` links in the app once it has checked that the site vouches for it, which needs a connection once after installing. If they still open in the browser: Settings › Apps › dot-da.sh › Open by default, and turn on *Open supported links*. A link typed into a browser's address bar stays in the browser.
- **It reads my keying as the wrong letters**: The station decides dit or dah, and letter or word space, from your speed setting. If your hand is slower than *wpm*, dits turn into dahs and letters split; set *wpm* to match your hand, or use *tap*, which doesn't time you. The `~` in the card shows what the same marks could also be, cut differently, and the timing bar shows where each press fell.
- **The computer's keys don't key**: Click the tape first, so the page has the keyboard. Ctrl keys key only with *ctrl* on in the settings, and with it off they stay free for shortcuts like Ctrl+Z.
- **My history is gone**: The history, settings and stats live in this browser or app only. Clearing the site's data, a private window, or another browser or device each starts empty, and nothing can bring them back.
- **Something else**: Open the settings and tap *report* at the foot of the tray. It shows everything it holds: the version, the device, the settings and the last errors; never your messages. *send* opens your email app with it, to [cq+bugs@dot-da.sh](mailto:cq+bugs@dot-da.sh): add a few words on what happened. The reply goes to the address it's sent from. Or *copy* it, and send it however you like to [cq@dot-da.sh](mailto:cq@dot-da.sh).
