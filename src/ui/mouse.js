// What comes in from the mouse, made into an even motion of the eyes. A mouse reports at its own pace and the screen draws at another: raw, one frame
// gets two reports and the next one none, and the picture shivers although the hand moves evenly. What came in is kept in a small store and paid out
// over the next few hundredths of a second. Nothing is lost or added: the view ends where the hand put it, however strong the smoothing is.
import { settings } from './settings.js';
const PAUSE = 60, // ms without a report: what comes next is a new movement
  FAR = 180, // counts: anything smaller is never taken for an error
  LONG = 0.045; // s, the time constant with the slider all the way up. At the usual 0.5 it is 22 ms
let x = 0,
  y = 0, // radians still to be paid out
  pace = 0, // counts per ms, how fast the hand has been going
  last = 0,
  odd = null; // a report far out of line, held until the next one tells whether it was real
export const mouse = {
  /** one report. dx, dy: counts, k: radians per count, t: ms */
  move(dx, dy, k, ky, t) {
    const d = Math.hypot(dx, dy);
    if (!d) return;
    const gap = Math.max(1, Math.min(t - last, PAUSE)),
      v = d / gap;
    if (odd) {
      // Some browsers now and then report a leap that no hand made. A real flick goes on the way it began; a leap stands alone, or is taken back
      const o = odd;
      odd = null;
      if (t - o.t < PAUSE && o.dx * dx + o.dy * dy > 0 && d > o.d * 0.06) {
        x += o.dx * o.k;
        y += o.dy * o.ky;
        pace = o.d / 16;
      } else if (d > FAR) {
        last = t;
        return; // and back again
      }
    } else if (d > FAR && v > pace * 7 + 4 && t - last < PAUSE) {
      odd = { dx, dy, d, k, ky, t };
      last = t;
      return;
    }
    pace += (v - pace) * 0.4;
    last = t;
    x += dx * k;
    y += dy * ky;
  },
  /** what the view turns in this frame, dt: real seconds */
  take(dt, out) {
    if (!x && !y) return;
    const s = settings.mouseSmooth,
      k = s > 0 ? 1 - Math.exp(-dt / (LONG * s)) : 1,
      whole = Math.abs(x) + Math.abs(y) < 2e-5 ? 1 : k;
    out.x -= x * whole;
    out.y -= y * whole;
    x -= x * whole;
    y -= y * whole;
  },
  clear() {
    x = y = pace = 0;
    odd = null;
  },
};
