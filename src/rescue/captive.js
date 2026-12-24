// The hostage. Legs and path finding are those of any other bot (ops/ai.js), the head is somebody else's: no gun, no plan, only to stay close
// to whoever leads and to keep low when it gets loud.
import * as THREE from 'three';
import { G, PACE, clamp, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { Brain } from '../ops/ai.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const NEAR = 1.75, // this close is close enough while the leader walks
  LAG = 6.5; // further off than this they run, whatever flies about
export class Captive extends Brain {
  constructor(op) {
    super(op);
    this.aggr = 0;
    this.wait = false;
    this.fearT = 0;
    this.goal = { k: 'kid', key: 'kid', s: {}, t: 0 };
    this.sayT2 = 0;
  }
  loose(by) {
    this.freeT = G.time;
    this.wait = false;
    this.op.riseT = 0;
    this.say(['Thank you. Get me out of here', 'Oh, thank God', 'Please, let us go'], 1);
    void by;
  }
  say(L, p = 0.5) {
    if (G.time < this.sayT2 || rnd() > p) return;
    this.sayT2 = G.time + 6;
    G.emit('bark', { op: this.op, kind: 'hostage', text: L[(rnd() * L.length) | 0] });
  }
  // the senses of a soldier are of no use here
  listen() {}
  notice() {}
  perceive() {}
  think() {}
  shaken() {}
  reload() {}
  shoot() {}
  scareFor(s) {
    this.fearT = Math.max(this.fearT, G.time + s);
  }
  onHurt(h, amt) {
    this.hurtT = G.time;
    this.kick(clamp(amt / 130, 0.06, 0.3));
    this.scareFor(R(1.5, 2.5));
    this.say(['I am hit', 'They hit me', 'Ah, it hurts'], 0.9);
    G.emit('hostageHurt', { op: this.op, amount: amt, shooter: h.shooter });
  }
  onStun() {
    this.scareFor(4);
  }
  frame(dt) {
    const o = this.op,
      now = G.time;
    this.supp = Math.max(0, this.supp - dt * 0.5);
    this.mem.clear();
    this.wantC = 0;
    o.wantLean = 0;
    this.speed = 0;
    if (o.vault) return this.aim(dt);
    if (o.held || G.match.phase === 'end') {
      if (o.held) {
        this.wantC = 1;
        o.want.set(0, 0, 0);
        o.wantCrouch = 1;
      } else o.want.set(0, 0, 0);
      this.stop();
      if ((this.lt = (this.lt ?? 0) - dt) < 0) {
        // glances up now and then, mostly at the floor
        this.lt = R(1.5, 5);
        const y = o.yaw + R(-0.7, 0.7);
        this.watch = (this.w ||= new V()).set(o.pos.x - Math.sin(y) * 3, o.pos.y + (rnd() < 0.3 ? 1.2 : 0.1), o.pos.z - Math.cos(y) * 3);
      }
      return this.look(dt);
    }
    if (o.stunT > 0) {
      o.want.set(0, 0, 0);
      o.wantCrouch = 1;
      return this.look(dt);
    }
    if (this.supp > 0.3) this.scareFor(R(0.9, 1.6));
    const L = G.rescue.leader(),
      fear = now < this.fearT;
    if (fear) this.say(['Oh no, oh no', 'They are shooting', 'Do something'], 0.02);
    if (!L || this.wait) {
      this.stay(L);
    } else {
      const dy = Math.abs(L.pos.y - o.pos.y),
        D = hyp(L.pos, o.pos) + dy * 2.2,
        v = Math.hypot(L.vel.x, L.vel.z) / PACE,
        run = D > LAG;
      this.still = v > 0.6 ? 0 : (this.still || 0) + dt;
      if (this.still > 0.7 && D < 4.2 && dy < 1) this.settle(L, dt, fear);
      else {
        this.spot = null;
        if (D < NEAR && dy < 0.7 && nav.straight(o.pos, L.pos)) this.stop();
        else this.move(L.pos, run ? 4.6 : fear ? Math.min(3.4, Math.max(2.2, v)) : clamp(Math.max(v * 1.05, D * 0.85), 1.6, 3.5), { loose: 0.7, vault: 4, drop: 3, danger: 0.5 });
      }
      this.wantC = !run && (fear || L.crouch > 0.5) ? 1 : 0;
      if (D > 14) this.say(['Wait for me', 'Do not leave me here'], 0.03);
    }
    o.sprint = false;
    this.follow(dt);
    if (this.wantC && o.want.lengthSq() > 7) o.want.setLength(2.6);
    o.wantCrouch = this.wantC;
    this.look(dt);
  }
  // told to wait, or nobody left to follow: down, where they are
  stay() {
    if (nav.doorNear(this.op.pos, 0.8) && !this.arrived) this.follow;
    if (!this.nook) {
      this.nook = this.corner(this.op.pos, 2.6) || this.op.pos.clone();
    }
    this.move(this.nook, 2, { vault: 9, drop: 9 });
    this.wantC = 1;
  }
  // the leader has stopped: somewhere beside them, out of the doorway, out of their sights, out of view of whoever they have seen
  settle(L, dt, fear) {
    if (!this.spot || hyp(this.spot.at, L.pos) > 1.6 || (fear && !this.spot.fear) || Math.abs(this.spot.yaw - L.yaw) > 1.4) {
      const p = this.corner(L.pos, 2.4, L) || this.op.pos.clone();
      this.spot = { p, at: L.pos.clone(), yaw: L.yaw, fear };
    }
    this.move(this.spot.p, fear ? 2.6 : 1.7, { vault: 9, drop: 9, loose: 0.02 });
  }
  corner(c, rad, L) {
    const o = this.op;
    let best = null,
      bs = 1e9;
    const foes = G.ops.list.filter(q => q.team === 'defend' && standing(q) && q.pos.distanceTo(c) < 16 && (q.spotted > G.time || q.brain?.target)).slice(0, 4);
    for (let i = 0; i < 22; i++) {
      const an = i * 2.4,
        r = 1 + (i / 22) * (rad - 0.6),
        q = nav.cell(a.set(c.x + Math.cos(an) * r, c.y, c.z + Math.sin(an) * r), 0, true);
      if (q < 0) continue;
      nav.pos(q, b);
      if (Math.abs(b.y - c.y) > 0.6 || !nav.straight(c, b)) continue;
      let s = hyp(b, o.pos) * 0.35 + (nav.doorNear(b, 0.95) ? 4 : 0);
      if (L) {
        const dx = b.x - L.pos.x,
          dz = b.z - L.pos.z,
          al = dx * -Math.sin(L.yaw) + dz * -Math.cos(L.yaw);
        if (al > 0) s += 2 + al; // behind, not in front
      }
      for (const m of G.ops.list) if (m !== o && m.alive && m !== L && hyp(m.pos, b) < 0.95) s += 2.5;
      for (const f of foes) if (G.world.los(f.eye, a.set(b.x, b.y + 0.9, b.z))) s += 3.5;
      if (s < bs) {
        bs = s;
        best = b.clone();
      }
    }
    return best;
  }
  look(dt) {
    this.err = 0;
    this.aim(dt);
    this.op.aimUp = 0;
    this.op.ads = 0;
  }
}
