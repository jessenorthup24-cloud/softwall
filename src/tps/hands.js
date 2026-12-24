// Everybody's hands: puts the right gun into them, tells the hold what the operator wants, and turns a bot's trigger pull into a real shot of that gun.
import * as THREE from 'three';
import { G, clamp, lerp } from '../core/ctx.js';
import { defOf, store, byId, setSockets } from './guns.js';
import { acts } from './acts.js';
import { playerFire } from './gun.js';
import { muzzleOf } from './aim.js';
import { G as D } from '../dw/core/ctx.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  m = new V();
/** Deadweight's arsenal, filled with the Gunsmith's builds */
export const armory = {
  install(sockets, w) {
    setSockets(sockets);
    const A = {
      list: [],
      sockets,
      byId,
      model: store,
      ready: id => store.loadModel(id),
      dropped: [],
      pickup: w.pickup,
      tick(dt) {
        for (let i = A.dropped.length - 1; i >= 0; i--) A.dropped[i].tick(dt);
      },
    };
    D.fire = fire;
    return A;
  },
};
function fire(h) {
  if (h.c.op?.isPlayer) playerFire(h); // a bot's bullets are already on their way, see ops.shoot
}
export const hands = {
  /** gun into the hands of a bot (the player's own come from G.gun). Resolves once it is there */
  async give(op, spec, now = false) {
    if (!spec || op.isPlayer) return;
    try {
      const d = await defOf(spec),
        h = op.human?.hold;
      if (!h || op.spec !== spec) return;
      h.ext = true;
      h.equip(d.id, now || !h.gun);
    } catch (e) {
      console.warn('gun', e);
    }
  },
  /** a bot pulled the trigger: the round leaves the gun, the arms take the kick, the action runs */
  shot(op) {
    if (op.isPlayer) return; // the recorder repeats his shots to everybody's rig; his gun has already gone off
    const h = op.human?.hold;
    if (!h?.gun) return;
    if (h.rl) h.stopReload();
    h.gun.ammo = Math.max(2, (op.ammo ?? 9) + 1);
    h.cyc = -1;
    h.shoot();
  },
  /** where a bot's bullet starts. From the muzzle, unless that is stuck in his own cover while his eyes are over it */
  origin(op, dir, out) {
    muzzleOf(op, m);
    a.copy(op.eye);
    // the sights meet the line of the bullet at the man he is shooting at (his chest, not his boots), so up close the round
    // goes where the eyes look instead of crossing that line somewhere behind him
    const T = op.brain?.target?.op || op.brain?.target,
      L = clamp(T?.pos ? Math.hypot(T.pos.x - a.x, T.pos.y + 1.2 - a.y, T.pos.z - a.z) : 9, 1.2, 40);
    b.copy(a).addScaledVector(dir, L).sub(m);
    const l = b.length();
    if (m.distanceToSquared(a) > 1.6 || l < 0.8) return out.copy(a);
    b.divideScalar(l);
    const w = G.world.raycast(m, b, Math.min(l, 1.3), { bullet: true });
    if (w || G.world.raycast(a, m.clone().sub(a).normalize(), m.distanceTo(a), { bullet: true })) return out.copy(a);
    dir.copy(b);
    return out.copy(m);
  },
  /** point somebody's gun at a place. ads: sights up; fire: finger on the trigger */
  aimAt(op, p, { ads = false, fire: f = false, ready = true } = {}) {
    const I = op.human?.intent;
    if (!I) return;
    I.aim[0] = p.x;
    I.aim[1] = p.y;
    I.aim[2] = p.z;
    I.ready = ready || ads || f;
    I.aiming = ads;
    I.fire = f;
  },
  /** is there room for the barrel where he points it? */
  tuck(op, h) {
    let want = 0;
    const g = h.gun;
    if (g && h.long && op.alive && !op.downed) {
      const p = op.isPlayer ? op.pitch || 0 : (op.aimP ?? 0),
        y = op.isPlayer || !op.brain ? op.yaw : (op.aimY ?? op.yaw),
        L = 0.24 + g.m.muzzle[2] - g.m.butt[2] - 0.12;
      a.copy(op.eye);
      a.y -= 0.19;
      b.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
      a.x += Math.cos(y) * 0.1;
      a.z -= Math.sin(y) * 0.1;
      const w = G.world.raycast(a, b, L, {});
      if (w) want = clamp((L - w.dist) / 0.42, 0, 1);
      // and where it points at this moment: turning beside a wall, or carried across the chest
      muzzleOf(op, m).sub(a);
      const l = m.length();
      if (l > 0.25 && l < 1.6) {
        const q = G.world.raycast(a, m.divideScalar(l), l + 0.12, {});
        if (q) want = Math.max(want, clamp((l + 0.12 - q.dist) / 0.3 + h.tk * 0.6, 0, 1));
      }
    }
    // over something low the muzzle goes up, at a wall it goes down
    if (want > 0.3 && h.tk < 0.35) h.td = G.world.raycast(op.eye, b, 1.1, {}) ? 1 : -1;
    h.tk += (want - h.tk) * (want > h.tk ? 0.28 : 0.08);
  },
  /** called by src/body for everybody, every frame, after it has filled in movement and stance */
  intent(op, c) {
    const h = c.hold,
      I = c.intent;
    h.ext = true;
    this.tuck(op, h);
    if (op.isPlayer) {
      I.look = null;
      const P = G.player;
      I.sprint = !!P.sprint;
      if (!P.alive || P.view === 'drone' || P.safe || P.busy) {
        I.ready = I.aiming = I.fire = false;
        if (P.view === 'drone' && P.alive && !h.over) acts.play(op, 'drone', 1, { job: 'drone', loop: true });
      }
      if (h.over?.job === 'drone' && P.view !== 'drone') h.over.end = true;
      if (G.tablet?.up) h.over || acts.play(op, 'scan', 1, { job: 'scan', loop: true });
      else if (h.over?.job === 'scan') h.over.end = true;
      // nothing to shoot at: the gun hangs low and he looks where the player looks
      if (!I.ready) {
        const l = (I.look ||= [0, 0, 0]),
          p = G.aim?.exact;
        if (p) {
          l[0] = p.x;
          l[1] = p.y;
          l[2] = p.z;
        }
      }
      return;
    }
    I.sprint = !!op.sprint && Math.hypot(I.mx, I.mz) > 2.6;
    const cp = Math.cos(op.aimP ?? 0),
      yaw = op.brain ? (op.aimY ?? op.yaw) : op.yaw,
      pit = op.brain ? (op.aimP ?? 0) : op.pitch || 0,
      busy = acts.busy(op);
    void cp;
    a.set(-Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit))
      .multiplyScalar(12)
      .add(op.eye);
    this.aimAt(op, a, { ready: op.aimUp > 0.5 && !I.sprint && !op.job && !busy, ads: op.aimUp > 0.5 && !I.sprint && !op.job && op.ads > 0.5 });
    const ly = op.lookY || 0;
    if (Math.abs(ly) > 0.05 || op.lookP) {
      const L = (I.look ||= [0, 0, 0]),
        w = op.yaw + ly;
      L[0] = op.eye.x - Math.sin(w) * 5;
      L[1] = op.eye.y + Math.sin(op.lookP || 0) * 5;
      L[2] = op.eye.z - Math.cos(w) * 5;
    } else I.look = null;
    // ---- jobs: plant, defuse, hammer, revive
    const j = op.alive && !op.downed ? JOB[op.job] : null,
      O = h.over;
    if (j) {
      if (!O || (O.job && O.name !== j)) acts.play(op, j, 2, { job: op.job, loop: true });
    } else if (O?.job || (O?.name === 'rip' && op.brain?.target)) O.end = true;
  },
};
const JOB = { plant: 'plant', defuse: 'plant', hammer: 'hammer', revive: 'revive', scan: 'scan' };
void lerp;
