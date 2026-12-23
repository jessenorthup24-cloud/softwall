// Human locomotion from CMU motion capture. loadMotion() → library, attachAnim(c) → c.anim (writes c.target and advances c.root). See CONTRACT.md.
//   c.anim.contact{L,R} 0..1 planted · foot{L,R} world spot (sole) of each foot right now · land{L,R} where a swinging foot will come down · phase 0..1 (0 = left strike, .5 = right) · speed
//   getup('up'|'down') / getupT · crawl(on) · flinch(dir, amount) · warp() call after teleporting c.root
import { qrot } from '../core/pose.js';
import { S } from '../core/pose.js';
import { loadClips } from './clips.js';
import { Loco, prepare } from './loco.js';
import { GetUp, Crawl } from './ground.js';
export async function loadMotion() {
  const l = await loadClips();
  prepare();
  return l;
}
const LIMP = { falling: 1, down: 1, dead: 1 },
  V = [0, 0, 0],
  ank = [
    [0, 0, 0],
    [0, 0, 0],
  ];
class Anim {
  constructor(c) {
    this.c = c;
    this.loco = new Loco(c);
    this.mode = 'loco';
    this.act = null;
    this.prev = 'up';
    this.contact = this.loco.contact;
    this.foot = this.loco.foot;
    this.land = this.loco.land;
    this.getupT = 1;
  }
  get phase() {
    return this.loco.phase;
  }
  get speed() {
    return this.loco.v;
  }
  update(dt) {
    const c = this.c,
      l = this.loco,
      st = c.state;
    if (LIMP[st]) {
      // the ragdoll owns the body. keep the target under it, spend nothing
      this.mode = 'limp';
      this.act = null;
      const r = c.root,
        p = c.target;
      r.vx = r.vz = 0;
      l.v = 0;
      l.contact.L = l.contact.R = 0;
      if (st === 'dead' && p.p[0] === this.dx && p.p[2] === this.dz) return;
      const x = r.x - (this.lx ?? r.x),
        z = r.z - (this.lz ?? r.z);
      this.lx = r.x;
      this.lz = r.z;
      if (x || z) {
        p.p[0] = r.x;
        p.p[2] = r.z;
        p.fk();
      }
      this.dx = p.p[0];
      this.dz = p.p[2];
      return;
    }
    this.lx = this.lz = undefined;
    if (this.act) {
      const more = this.act.update(dt);
      if (this.mode === 'getup') this.getupT = this.act.T;
      if (more) return;
      this.stand(0.8);
      this.mode = 'loco';
      this.act = null;
      return;
    }
    if (this.mode === 'limp') {
      this.mode = 'loco';
      l.from(c.pose, 0.5);
      this.feetFrom(c.pose);
    }
    if (st === 'stumble' || st === 'kneel') {
      l.first = true;
      l.moving = false;
      l.g = 0;
    } else if (this.prev === 'stumble' || this.prev === 'kneel') {
      l.first = false;
      this.feetFrom(c.pose);
      l.moving = false;
      l.g = 0;
    }
    this.prev = st;
    l.update(dt);
  }
  /** plant the feet where a pose has them */
  feetFrom(p) {
    const y = [];
    ['footL', 'footR'].forEach((n, k) => {
      const j = S.J[n];
      qrot(V, 0, p.wq, j * 4, 1, 0, 0);
      y.push(Math.atan2(-V[2], V[0]));
      for (let a = 0; a < 3; a++) ank[k][a] = p.wp[j * 3 + a];
    });
    this.loco.replant(ank[0], y[0], ank[1], y[1]);
  }
  stand(dur) {
    const l = this.loco;
    this.feetFrom(this.c.target);
    l.v = 0;
    l.yawV = 0;
    l.twist = 0;
    l.hyaw = 0;
    l.crouch = 0;
    l.ax = l.az = 0;
    l.leanX = l.leanZ = 0;
    l.drop = 0;
    l.stopK = 1;
    l.still = -0.45;
    l.carryOver(dur);
  }
  getup(face = 'down') {
    this.mode = 'getup';
    this.act = new GetUp(this.c, this.loco, face);
    this.getupT = 0;
  }
  crawl(on = true) {
    if (on) {
      this.mode = 'crawl';
      this.act = new Crawl(this.c, this.loco);
    } else if (this.mode === 'crawl') {
      this.act = null;
      this.mode = 'loco';
      this.stand(0.6);
    }
  }
  flinch(dir, a = 0.2) {
    this.loco.flinch(dir, a);
  }
  warp() {
    this.loco.first = true;
    this.loco.moving = false;
    this.loco.g = 0;
    this.loco.inT = this.loco.inDur;
  }
}
export function attachAnim(c) {
  return (c.anim = new Anim(c));
}
