/*
 * The app page's QR code: the owner's art code, whose modules draw the
 * logo (the switch in its dial). One source for the two places that
 * show it: the watch (settings › phone app, written out as Monkey C by
 * tools/garmin-qr.cjs) and the app page itself (js/app/main.js), for a
 * visitor on a computer to carry the page to their phone.
 *
 *   https://dot-da.sh/app/#3763…   the link, then digits chosen so the
 *                                  modules draw the logo, with no errors
 *                                  spent on it
 *
 * Made by the owner's own tool for version 5, L, mask 2; written here
 * as its text, so core/qr.js makes it again, module for module. After
 * the #, the digits never reach the server, and the page ignores them.
 */

const ART = "376341341340170700804131952511959936256217086682682722682834332937341331853341379540017959959783959954009861682682752682682280571597341933341341435019039959959520511532220029171004682682833434808";

/** @type {{ text: import("./qr.js").Part[], ecl: import("./qr.js").Ecl, mask: number, version: number }} */
export const APP_CODE = { text: [{ bytes: "https://dot-da.sh/app/#" }, { digits: ART }], ecl: "L", mask: 2, version: 5 };
