/*
 * The app page (/app/): which install steps are this browser's, marked;
 * and where the browser offers it (Chrome, Edge), a button that asks
 * it to install the web app here and now. Already installed (opened
 * from its icon), it says so. Without this script the page is whole:
 * every browser's steps, plain.
 *
 *   Chrome on Android  →  its steps marked, "install" if offered
 *   opened installed   →  "this is the installed app"
 *   on a computer      →  the beta's QR code, to carry the page to
 *                         the phone (a phone is already where it goes)
 */
import { onAndroid, inApp } from "../core/where.js";
import { qr } from "../core/qr.js";
import { APP_CODE } from "../core/app-code.js";

const ua = navigator.userAgent;
const browser =
  /Edg\//.test(ua) ? (onAndroid() ? "chrome-android" : "edge-desktop")
  : /Firefox\//.test(ua) ? "firefox"
  : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "safari-ios"
  : /Chrome\//.test(ua) ? (onAndroid() ? "chrome-android" : "chrome-desktop")   // (asking for the desktop site, still the phone)
  : /Safari\//.test(ua) && /Macintosh/.test(ua) ? "safari-mac"
  : null;

document.querySelectorAll(".how > [data-browser]").forEach(d => d.classList.toggle("yours", !!browser && d.dataset.browser.split(" ").includes(browser)));

const note = document.querySelector(".this-browser");
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
if (installed) {
  note.textContent = "This is the installed app: it works offline already.";
  note.hidden = false;
}

/* Chrome and Edge hand the page their install prompt, to ask for when
   the visitor wants it; others never do, and their steps stand alone */
addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  if (installed) return;
  note.textContent = "This browser can install it now:";
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: "install" });
  b.addEventListener("click", async () => {
    e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") { note.textContent = "Installed: it's on your home screen or in your apps."; }
  });
  note.append(b);
  note.hidden = false;
});

/* the QR code: the owner's art code (core/app-code.js), drawn as one
   path of dark squares on a light ground, whatever the theme, since a
   phone's camera reads dark on light best. Four modules of quiet room
   all round, as the standard asks:

     ┌───────────────┐
     │  ▓▓▓ ▓ ▓ ▓▓▓  │   size + 8 a side, in modules; the svg scales
     │  ▓▓▓ ▓▓▓ ▓▓▓  │   to its box, crisp at any size
     └───────────────┘                                              */
const phone = onAndroid() || browser === "safari-ios" || /Mobi/.test(ua);
const qrBox = /** @type {HTMLElement | null} */ (document.querySelector(".beta-qr"));
if (qrBox && !phone && !inApp()) {
  const { size, rows } = qr(APP_CODE.text, APP_CODE);
  const n = size + 8;
  let d = "";
  rows.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  qrBox.querySelector(".qr").innerHTML =
    `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true">` +
    `<rect width="${n}" height="${n}" fill="#e9e3d5"/><path d="${d}" fill="#1c1916"/></svg>`;
  qrBox.hidden = false;
}
