// Runs an edit on the stage: one clip after the other, cuts included, with each clip's camera and look. The preview and the export both use it, so
// what is saved is what was seen.
import { place } from './shots.js';
export class Film {
  constructor(stage, edit, lens) {
    this.s = stage;
    this.e = edit;
    this.lens = lens;
    this.x = 0; // seconds into the film
    this.st = {};
    this.snap = true;
    this.id = -1;
    this.onCut = null; // the sound of the clip before has to stop
  }
  get clip() {
    return this.e.clips.find(c => c.id === this.id) || null;
  }
  take(c) {
    const s = this.s;
    s.speed = c.rate;
    s.cast.rims = !!c.rims;
    s.sound = !c.mute;
    if (this.id !== c.id) {
      const o = this.clip;
      // two clips that run on with the same camera are one shot
      if (!o || JSON.stringify([o.cam, o.look.body]) !== JSON.stringify([c.cam, c.look.body])) this.jump();
      this.id = c.id;
    }
  }
  jump() {
    this.snap = true;
    this.lens.cut();
  }
  /** settle: also rebuild the smoke and dust that hang in the air there */
  seek(x, settle = true) {
    const f = this.e.find(x);
    if (!f) return;
    this.x = Math.min(Math.max(0, x), this.e.length);
    this.take(f.c);
    this.s.seek(f.t, settle);
    this.jump();
  }
  /** dt seconds of film. Returns false at the end */
  advance(dt) {
    const s = this.s,
      L = this.e.clips;
    for (let guard = 0; guard < 50; guard++) {
      const c = this.clip || L[0],
        i = L.indexOf(c),
        left = (c.b - s.t) / c.rate;
      this.take(c);
      if (dt < left - 1e-6) {
        s.advance(dt);
        this.x += dt;
        return true;
      }
      const n = L[i + 1];
      if (left > 0) {
        s.advance(left);
        this.x += left;
        dt -= left;
      }
      if (!n) {
        this.x = this.e.length;
        return false;
      }
      this.take(n);
      this.x = this.e.at(n);
      if (Math.abs(n.a - c.b) > 0.002) {
        this.onCut?.();
        s.seek(n.a, true);
        this.jump();
      }
    }
    return true;
  }
  /** pose everyone and draw. rect: see Lens.fit. fly: a camera the user is moving by hand right now */
  draw(dt, rect, fly) {
    const s = this.s,
      c = this.clip || this.e.clips[0];
    s.real = dt;
    place(s, fly ? { ...c.cam, mode: 'free', keys: [], at: fly } : c.cam, this.st, dt, this.snap);
    this.lens.fit(c.look, rect);
    s.draw(dt);
    this.lens.draw(dt, this.info(c));
    this.snap = false;
  }
  info(c) {
    const r = this.s.r,
      o = r.ops[c.cam.who],
      worn = c.cam.mode === 'helmet' || c.cam.mode === 'eyes',
      n = String(c.cam.who + 1).padStart(2, '0');
    return {
      t: this.s.t,
      at: (r.at || 0) + this.s.t * 1000,
      who: worn && o ? `UNIT ${n}  ${o.me ? 'TEAM LEAD' : o.name.toUpperCase()}` : 'SCENE CAMERA',
    };
  }
}
