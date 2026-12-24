// Round recorder, replay viewer and kill cam. While G.replay.active, engine.js calls frame(dt) and does not call G.step.
import { G } from '../core/ctx.js';
import { el, settings } from '../ui/settings.js';
import * as W from './world.js';
import * as rec from './recorder.js';
import { Stage } from './stage.js';
import { KillCam } from './killcam.js';
import { Viewer } from './viewer.js';
import { Editor } from './edit/editor.js';
import { Lens } from './edit/lens.js';
let root,
  lens = null, // draws the picture when it needs more than a plain camera
  show = null, // the running kill cam or viewer
  since = 0,
  mute = 0,
  wait = null, // a kill cam about to start
  after = null;
export const replay = {
  active: false,
  mode: null,
  recorder: rec.recorder,
  get stage() {
    return show?.s || null;
  },
  // the kill cam, viewer or editor itself, for the controller
  get show() {
    return show;
  },
  age: () => performance.now() - since,
  // other systems: record this Object3D (its transform) while it is in the scene
  track: rec.track,
  untrack: rec.untrack,
  // rounds of this match that can be watched, oldest first
  get rounds() {
    return rec.recorder.rounds.filter(r => r.n > 30);
  },
  get dropped() {
    return rec.recorder.dropped;
  },
  due: rec.due,
  split: rec.split,
  // an export is running: it has the canvas and the clock
  get busy() {
    return !!show?.box?.busy;
  },
  /** the engine asks before it draws. True: the picture is there already */
  render() {
    return !!(this.active && show?.drawn);
  },
  frame(dt) {
    if (!show) return void (this.active = false);
    try {
      if (!show.frame(dt)) this.close();
    } catch (e) {
      console.error('[replay]', e);
      this.close();
    }
  },
  update(dt) {
    rec.update(dt);
    if (wait && G.time >= wait.at) {
      if (G.menu?.blocking || G.paused) return;
      const w = wait;
      wait = null;
      start(w);
    }
  },
  reset() {
    wait = null;
  },
  // r = one of rounds, or a round number
  watch(r) {
    if (this.active) this.close();
    const x = typeof r === 'number' ? this.rounds.find(q => q.round === r) : r || this.rounds[this.rounds.length - 1];
    if (!x) return false;
    wait = null;
    return run(() => view(new Stage(x, { side: x.side })), 'viewer');
  },
  close() {
    if (!this.active) return;
    const s = show;
    show = null;
    try {
      s?.close();
    } catch (e) {
      console.error('[replay] close', e);
    }
    lens?.dispose();
    lens = null;
    G.resize?.(); // the lens may have bent the camera's shape
    this.active = false;
    mute = performance.now() + 400;
    const m = this.mode;
    this.mode = null;
    root.parentNode.classList.remove('replaying');
    keys(false);
    G.menu?.shift?.(performance.now() - since); // countdowns waited for us
    G.input?.releaseAll?.();
    if (m === 'killcam') {
      if (!G.player.alive) G.player.skipFall = true; // straight on to spectating
      const f = after;
      after = null;
      f?.();
    }
  },
  // k = a 'kill' entry of the round being recorded
  kill(k, final) {
    return run(() => new KillCam(root, rec.recorder.cur, k, final), 'killcam');
  },
  skip() {
    if (this.mode === 'killcam') this.close();
  },
  // the round is over: play the deciding kill first, then call done. Returns false when there is nothing to show
  finale(e, done) {
    const c = rec.recorder.cur;
    if (settings.killCam === false || !c || c.done || e?.reason !== 'eliminated') return false;
    const k = c.ev.findLast(q => q.k === 'kill' || q.k === 'down');
    if (!k || G.time - c.g0 - k.t > 0.3 || (k.by < 0 && !k.blast)) return false;
    wait = { k, final: true, at: G.time + 0.36 };
    after = done;
    return true;
  },
};
// the viewer and the editor hand the same stage back and forth, so the round does not have to be set up again
const view = (stage, at) =>
  new Viewer(
    root,
    stage,
    (lens ||= new Lens()),
    () => replay.close(),
    at,
    now => swap(() => new Editor(root, stage, lens, back => swap(() => view(stage, back)), now)),
  );
function swap(make) {
  try {
    show.close(true);
    show = make();
  } catch (e) {
    console.error('[replay] swap', e);
    replay.close();
  }
}
function run(make, mode) {
  replay.active = true;
  replay.mode = mode;
  since = performance.now();
  G.input?.releaseAll?.();
  root.parentNode.classList.add('replaying');
  if (mode === 'viewer' && document.pointerLockElement) document.exitPointerLock();
  keys(true);
  try {
    show = make();
    return true;
  } catch (e) {
    console.error('[replay] open', e);
    replay.close();
    return false;
  }
}
function start({ k, final }) {
  const c = rec.recorder.cur;
  if (!c || c.done || settings.killCam === false || !['action', 'end'].includes(G.match.phase)) {
    const f = after;
    after = null;
    return void f?.();
  }
  replay.kill(k, final);
}
// ---- keys and stray clicks belong to the replay while it is up
const kd = e => {
    if (e.metaKey) return;
    e.stopImmediatePropagation();
    if (replay.mode === 'killcam') {
      if (!e.repeat) replay.skip();
      e.preventDefault();
      return;
    }
    if (e.target?.tagName === 'INPUT' && /^Arrow/.test(e.code)) return; // a slider in the editor
    if (/^(Space|Tab|Arrow|Escape)/.test(e.code)) e.preventDefault();
    show?.key?.(e, true);
  },
  ku = e => {
    e.stopImmediatePropagation();
    show?.key?.(e, false);
  },
  pd = e => {
    if (replay.mode !== 'killcam') return;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (performance.now() - since > 350) replay.skip(); // not by the shot that was being fired
  };
function keys(on) {
  const f = on ? addEventListener : removeEventListener;
  f('keydown', kd, true);
  f('keyup', ku, true);
  f('pointerdown', pd, true);
}
export function init() {
  G.replay = replay;
  const href = new URL('./replay.css', import.meta.url).href,
    l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  document.head.append(l);
  root = el('div', '', document.getElementById('ui'));
  root.id = 'replay';
  // nothing that happens on the replay may reach the game's own controls underneath
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'mousemove', 'wheel', 'touchstart', 'touchmove', 'click', 'contextmenu'])
    root.addEventListener(t, e => e.stopPropagation(), { passive: true });
  // Buttons answer when the finger lifts. Waiting for the browser's click would lose taps made right after a drag on the timeline
  let tap = null,
    echo = 0, // until when a click is only the browser's echo of a tap that was answered already
    own = false;
  root.addEventListener('pointerdown', e => {
    const b = e.pointerType !== 'mouse' && e.target.closest?.('button');
    tap = b ? { b, id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  });
  root.addEventListener('pointerup', e => {
    const t = tap;
    if (!t || t.id !== e.pointerId) return;
    tap = null;
    if (Math.hypot(e.clientX - t.x, e.clientY - t.y) >= 24) return;
    echo = e.timeStamp + 900;
    own = true;
    try {
      t.b.click();
    } finally {
      own = false;
    }
  });
  // The browser sends a click after the tap, to whatever is under the finger by then. When the tap put another page there, that was a second button:
  // "Export" also pressed the "Stop" that took its place. The time is the tap's own, however long the work in between took
  for (const t of ['mousedown', 'mouseup', 'click'])
    addEventListener(
      t,
      e => {
        if (own || e.timeStamp > echo || e.target.download) return;
        e.stopImmediatePropagation();
        e.preventDefault();
      },
      true,
    );
  root.addEventListener('touchend', e => e.cancelable && e.target.tagName !== 'VIDEO' && e.preventDefault(), { passive: false }); // a video has buttons of its own
  // the tap that closed a replay must not press whatever appears underneath
  addEventListener(
    'click',
    e => {
      if (e.isTrusted && performance.now() < mute) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  W.init();
  G.on('map', () => W.init());
  rec.install();
  G.on('opKilled', e => {
    if (!e.op?.isPlayer || settings.killCam === false || replay.active) return;
    const c = rec.recorder.cur;
    let k = c?.last;
    if (!k || c.done || k.t < G.time - c.g0 - 0.05) return;
    // bled out: nothing happened just now, so show the shot that put him down
    if (e.bled) {
      const d = c.ev.findLast(q => q.k === 'down' && q.i === k.i);
      if (d) k = { ...d, bled: true };
    }
    if (k.by < 0 && !k.blast) return; // a fall: nobody to look through
    if (!wait?.final) wait = { k, final: false, at: G.time + 0.85 };
  });
  G.on('phase', e => {
    if (e.phase !== 'end') {
      wait = null;
      after = null;
    }
  });
  // leaving the match from inside a replay: the match has to be back in place first
  const M = G.match;
  for (const f of ['quit', 'start', 'startRound']) {
    const g = M[f];
    M[f] = function (...a) {
      if (replay.active) {
        after = null;
        replay.close();
      }
      wait = null;
      rec.finish(); // close the recording while the old round is still standing
      return g.apply(this, a);
    };
  }
}
