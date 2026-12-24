// The edit of one round: clips cut out of the recording, played one after the other. Nothing here draws or plays; every change can be undone.
import { clamp } from '../../core/ctx.js';
import { shot } from './shots.js';
export const MIN = 0.1, // shortest clip, seconds of the round
  RATES = [0.25, 0.5, 1, 2, 4];
const copy = x => JSON.parse(JSON.stringify(x));
export class Edit {
  /** from..to: what the first clip holds. start..end: what the recording has */
  constructor(start, end, from, to, who) {
    this.start = start;
    this.end = end;
    this.id = 0;
    this.d = { shape: 'wide', clips: [] };
    this.d.clips.push(this.make(from, to, { cam: shot(who) }));
    this.sel = this.d.clips[0].id;
    this.undos = [];
    this.redos = [];
    this.saved = JSON.stringify(this.d);
  }
  make(a, b, o = {}) {
    return { rate: 1, mute: false, rims: false, look: { body: false, amt: 1, stamp: true }, ...copy(o), id: ++this.id, a, b };
  }
  get clips() {
    return this.d.clips;
  }
  get cur() {
    return this.clips.find(c => c.id === this.sel) || null;
  }
  len(c) {
    return (c.b - c.a) / c.rate;
  }
  get length() {
    return this.clips.reduce((n, c) => n + this.len(c), 0);
  }
  /** where clip c begins in the finished film */
  at(c) {
    let n = 0;
    for (const q of this.clips) {
      if (q === c) return n;
      n += this.len(q);
    }
    return n;
  }
  /** film time -> which clip, and which moment of the round. A time on a cut belongs to the clip that begins there */
  find(x) {
    const L = this.clips;
    x = clamp(x, 0, this.length);
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const c = L[i],
        l = this.len(c);
      if (x < n + l - 1e-3 || i === L.length - 1) return { c, i, t: clamp(c.a + (x - n) * c.rate, c.a, c.b), x0: n };
      n += l;
    }
    return null;
  }
  // ---- changes. Call done() after one, or after the last step of a drag
  done() {
    const now = JSON.stringify(this.d);
    if (now === this.saved) return false;
    this.undos.push([this.saved, this.sel]);
    if (this.undos.length > 200) this.undos.shift();
    this.redos.length = 0;
    this.saved = now;
    return true;
  }
  step(from, to) {
    const s = from.pop();
    if (!s) return false;
    to.push([this.saved, this.sel]);
    this.saved = s[0];
    this.d = JSON.parse(s[0]);
    this.sel = this.clips.some(c => c.id === s[1]) ? s[1] : (this.clips[0]?.id ?? 0);
    return true;
  }
  undo() {
    return this.step(this.undos, this.redos);
  }
  redo() {
    return this.step(this.redos, this.undos);
  }
  /** cut the clip under film time x in two. The later part is selected */
  cut(x) {
    const f = this.find(x);
    if (!f || f.t - f.c.a < MIN || f.c.b - f.t < MIN) return false;
    const n = this.make(f.t, f.c.b, f.c);
    f.c.b = f.t;
    this.clips.splice(f.i + 1, 0, n);
    this.sel = n.id;
    return this.done();
  }
  /** move one edge of a clip to moment t of the round. Never past the other edge or out of the recording */
  trim(c, side, t) {
    if (side === 'a') c.a = clamp(t, this.start, c.b - MIN);
    else c.b = clamp(t, c.a + MIN, this.end);
  }
  remove(c) {
    const i = this.clips.indexOf(c);
    if (i < 0 || this.clips.length < 2) return false;
    this.clips.splice(i, 1);
    this.sel = this.clips[Math.min(i, this.clips.length - 1)].id;
    return this.done();
  }
  double(c) {
    const n = this.make(c.a, c.b, c);
    this.clips.splice(this.clips.indexOf(c) + 1, 0, n);
    this.sel = n.id;
    return this.done();
  }
  shift(c, d) {
    const i = this.clips.indexOf(c),
      j = i + d;
    if (i < 0 || j < 0 || j >= this.clips.length) return false;
    this.clips.splice(i, 1);
    this.clips.splice(j, 0, c);
    return this.done();
  }
  /** a new clip a..b behind clip c, with the same camera and look */
  add(a, b, c, o = {}) {
    a = clamp(a, this.start, this.end - MIN);
    b = clamp(b, a + MIN, this.end);
    const n = this.make(a, b, { ...(c || {}), rate: 1, ...o });
    this.clips.splice(c ? this.clips.indexOf(c) + 1 : this.clips.length, 0, n);
    this.sel = n.id;
    this.done();
    return n;
  }
}
