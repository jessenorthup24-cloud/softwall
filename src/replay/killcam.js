// The last seconds over the shoulder of whoever fired. The match waits underneath and carries on where it stopped.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { el } from '../ui/settings.js';
import { icon } from '../ui/icons.js';
import { Stage } from './stage.js';
const V = THREE.Vector3,
  BEFORE = 5,
  AFTER = 0.8;
export class KillCam {
  constructor(root, rec, k, final) {
    this.k = k;
    this.rec = rec;
    this.s = new Stage(rec);
    this.from = Math.max(this.s.start, k.t - BEFORE);
    this.to = Math.min(this.s.end, k.t + AFTER);
    this.s.sound = true;
    const foe = rec.ops[k.by],
      vic = rec.ops[k.i];
    this.boom = k.blast || k.gadget ? rec.ev.findLast(e => e.k === 'boom' && Math.abs(e.t - k.t) < 0.25) : null;
    this.s.cast.rims = k.i;
    this.s.cast.plain = true; // he only saw a shape at most: no outline, just where you were behind cover
    if (this.boom || k.by < 0 || k.by === k.i) this.spot(this.boom?.pos || k.pos);
    // thrown things: first the throw, then the blast
    const thrown = /frag|impact|gl|c4/.test(k.gadget || '');
    this.cut = this.cam ? (thrown && k.by >= 0 && k.by !== k.i ? k.t - 1.5 : -1) : 1e9;
    this.s.seek(this.from);
    this.t0 = performance.now();
    // ---- overlay
    root.className = 'kc';
    root.innerHTML = '';
    el('i', 'bar t', root);
    el('i', 'bar b', root);
    const b = el('div', 'kb', root),
      own = k.by === k.i,
      mate = foe && !own && foe.team === vic.team;
    el('em', '', b).textContent = final ? 'Final kill' : foe && !own ? 'Killed by' : 'You died';
    el('h1', '', b).textContent = final && !vic.me ? `${foe && !own ? foe.name : 'Explosion'}` : foe && !own ? foe.name : k.gun || 'Explosion';
    const l = el('div', 'kl', b);
    const tag = (t, ic) => {
      const s = el('span', '', l);
      if (ic) s.append(icon(ic, 14));
      s.append(t);
    };
    if (final && !vic.me) tag((foe?.me ? 'You took out ' : 'Took out ') + vic.name, 'skull');
    if (foe && !own && k.gun) tag(k.gun);
    if (foe && !own && k.dist >= 1) tag(Math.round(k.dist) + ' m');
    if (k.zone === 'head' && !k.blast) tag('Headshot', 'skull');
    if (k.wall) tag('Through the wall', 'wall');
    if (k.bled) tag(vic.me ? 'You bled out' : 'Bled out');
    if (own) tag('Your own explosive');
    if (mate) tag('On your team');
    el('p', 'skip', root).textContent = G.input?.touch ? 'Tap to skip' : G.input?.device === 'pad' ? `Press ${G.pad.label('A')} to skip` : 'Click to skip';
    this.dot = el('i', 'dot', root);
    this.prog = el('i', 'pg', root);
    this.root = root;
    this.frame(0);
  }
  // a free spot near the blast that can see both it and the victim
  spot(at) {
    const s = this.s,
      k = this.k;
    s.seek(k.t - 0.05, false);
    const v = new V(),
      w = new V(),
      sh = new V(),
      c = new V(),
      o = new V(at.x, at.y + 0.35, at.z),
      vic = new V(k.pos.x, k.pos.y + 1, k.pos.z);
    let best = -1e9;
    this.at = vic.clone().lerp(o, vic.distanceTo(o) > 3 ? 0.3 : 0.45);
    for (const from of [vic, this.at])
      for (const y of [0.3, 0.6, 0.02])
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          v.set(Math.cos(a), y, Math.sin(a)).normalize();
          const h = G.world.raycast(from, v, 5, {}),
            d = Math.min(4.4, h ? h.dist - 0.25 : 4.4);
          if (d < 0.8) continue;
          c.copy(from).addScaledVector(v, d);
          // in the picture, not hidden, and far enough back to make sense of it
          const seen = p => {
            const l = v.copy(p).sub(c).length() || 1,
              x = v.divideScalar(l).dot(w.copy(this.at).sub(c).normalize());
            return (x > 0.9 ? 1 : x > 0.8 ? 0.4 : 0) * (G.world.los(c, p) ? 1 : 0.15);
          };
          // all of him, not half of him behind a door post
          const wide = c => {
            v.copy(vic).sub(c).setY(0).normalize();
            sh.set(vic.x - v.z * 0.32, vic.y - 0.3, vic.z + v.x * 0.32);
            const l = seen(sh);
            v.copy(vic).sub(c).setY(0).normalize();
            sh.set(vic.x + v.z * 0.32, vic.y - 0.3, vic.z - v.x * 0.32);
            return Math.min(l, seen(sh));
          };
          const sc = Math.min(c.distanceTo(vic), 3.6) * 0.5 + seen(vic) * 1.5 + wide(c) * 1.5 + seen(o) * 1.4;
          if (sc > best) {
            best = sc;
            this.cam = c.clone();
          }
        }
    this.cam ||= this.at.clone().add(v.set(1, 1.5, 1));
  }
  frame(real) {
    const s = this.s,
      k = this.k,
      d = s.t - k.t;
    s.speed = d > -0.35 && d < 0.22 ? 0.3 : d > -0.7 && d <= -0.35 ? 0.3 + 0.7 * ((-0.35 - d) / 0.35) : 1;
    s.advance(real);
    if (s.t < this.cut) {
      if (!s.shoulder(k.by, G.player.baseFov)) s.orbit(k.i, 0, -0.4, 3);
    } else s.look(this.cam, this.at, 70);
    this.dot.style.display = s.t < this.cut ? '' : 'none';
    s.draw(real);
    this.prog.style.transform = `scaleX(${clamp((s.t - this.from) / (this.to - this.from), 0, 1).toFixed(3)})`;
    return s.t < this.to - 0.001;
  }
  close() {
    this.s.close();
    this.root.innerHTML = '';
    this.root.className = '';
  }
}
