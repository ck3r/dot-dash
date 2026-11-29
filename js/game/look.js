/*
 * The station's own boxes, in a game: ticked here as they were left
 * there, and the other way round (the same keys in storage).
 *
 *   ctrl     the Ctrl keys as paddles (a VBand adapter)
 *   mouse    its buttons as the keys, left dit and right dah
 *
 *   createLook({ ctrl, mouse }) → { ctrl(), mouse() }
 *
 * The two are the tick boxes; what comes back says whether each is
 * ticked (paddles.js asks). How the page looks (color, invert) is the
 * profile's, every page's (js/shared/profile.js, made by the bar).
 */
import { keptBox } from "./store.js";

export function createLook({ ctrl, mouse }) {
  return {
    ctrl: keptBox(ctrl, "dot-dash:tx-ctrl-keys"),
    mouse: keptBox(mouse, "dot-dash:tx-mouse-key"),
  };
}
