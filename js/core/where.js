/*
 * Where this page is running: on the web (dot-da.sh, or a local copy
 * such as localhost:8080 for the checks), or inside the app
 * (apps/mobile: Capacitor puts the site on the phone and serves it
 * from https://localhost, with window.Capacitor beside it).
 *
 *   dot-da.sh, localhost:8080   inApp() false   links: the page's own address
 *   the app                     inApp() true    links: https://dot-da.sh
 *
 * Asked when called, not at import, so it loads with no page.
 */
export const SITE = "https://dot-da.sh";

/** @returns {boolean} */
export const inApp = () => !!globalThis.Capacitor?.isNativePlatform?.();

/* where a link should point: https://localhost means nothing to
   whoever the link is sent to, so from the app, the site */
export const siteOrigin = () => (inApp() ? SITE : globalThis.location?.origin ?? SITE);

/*
 * An Android phone, even asking for the desktop site: Chrome's
 * "Desktop site" sends a desktop Linux's user agent (no "Android"),
 * so a phone that asked for it lost what only Android offers (the
 * flashlight). Its client hints may still say Android; failing that,
 * Linux with a finger for a pointer is taken for one (a Linux laptop
 * with a touchscreen reads as a mouse first, its pointer fine).
 *
 *   Android …              yes
 *   X11; Linux, coarse     yes   (Chrome on a phone, desktop site)
 *   X11; Linux, fine       no
 */
export function onAndroid() {
  const nav = globalThis.navigator;
  if (!nav) return false;
  if (/Android/i.test(nav.userAgent) || nav.userAgentData?.platform === "Android") return true;
  return /Linux/.test(nav.userAgent) && nav.maxTouchPoints > 0 && !!globalThis.matchMedia?.("(pointer: coarse)").matches;
}
