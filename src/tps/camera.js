// Where the picture is taken from. eyes(): the player himself, in first person. follow(): over the shoulder, for the teammate he watches and for his
// own body once he is dead. That one hangs on the real chest through a spring, so a stumble is felt and a stride is not; walls beside, behind and above
// it push it in softly, it changes shoulder when its side is blocked, and the body melts away before it could fill the picture.
import * as THREE from 'three';
import { G, clamp, damp, lerp } from '../core/ctx.js';
import { aim } from './aim.js';
import { settings } from '../ui/settings.js';
const V = THREE.Vector3,
  D = Math.PI / 180;
// d back, s to the side, h above the chest, f vertical field of view (at the default setting)
const FREE = { d: 1.95, s: 0.6, h: 0.3, f: 60 },
  RUN = { d: 2.25, s: 0.52, h: 0.32, f: 65 },
  READY = { d: 1.65, s: 0.56, h: 0.27, f: 55 },
  AIM = { d: 1.28, s: 0.5, h: 0.24, f: 42 },
  LOW = { d: 1.7, s: 0.34, h: 0.5, f: 56 },
  WORK = { d: 1.75, s: 0.62, h: 0.34, f: 56 };
const R = 0.15; // the camera keeps this much air around itself
const a = new V(0, 1.35, 0),
  vel = new V(),
  tv = new V(),
  last = new V(),
  goal = new V(),
  piv = new V(),
  f = new V(),
  r = new V(),
  u = new V(),
  o = new V(),
  t1 = new V(),
  t2 = new V(),
  UP = new V(0, 1, 0),
  eul = new THREE.Euler(0, 0, 0, 'YXZ'),
  qs = new THREE.Quaternion();
let snap = true,
  d = 2,
  s = 0.6,
  h = 0.3,
  fov = 60,
  hit = 1,
  lift = 1,
  trauma = 0,
  t = 0,
  autoT = 0,
  auto = 1,
  who = null,
  scope = 0,
  deadY = 0,
  fell = 0,
  lieX = 0,
  lieZ = 0;
const kick = { p: 0, y: 0, pv: 0, yv: 0, f: 0, fv: 0 };
const calm = () => (settings.reduceMotion ? 0.3 : 1) * (settings.gunShake ?? 1);
const ray = (p, dir, l) => G.world.raycast(p, dir, l, {});
/** where somebody's chest really is; the bodies come from src/body, before they exist (or for people without one) it is worked out from the feet */
export function chestOf(op, out) {
  const w = op.human?.out?.wp,
    J = op.human && cam3.J;
  if (w && J && w[J.chest * 3 + 1])
    return out
      .set(w[J.chest * 3], w[J.chest * 3 + 1], w[J.chest * 3 + 2])
      .lerp(t2.set(w[J.hips * 3], w[J.hips * 3 + 1] + (op.downed ? 0 : 0.36), w[J.hips * 3 + 2]), op.downed ? 0.5 : 0.2);
  out.copy(op.pos);
  out.y += op.downed ? 0.32 : lerp(1.3, 0.78, op.crouch || 0);
  return out;
}
export const cam3 = {
  J: null, // joint numbers, set by whoever loads the skeleton
  yaw: 0,
  pitch: 0,
  side: 1, // the right shoulder, unless there is no room
  shown: 1, // the shoulder in use
  dist: 2,
  scope: 0,
  snap() {
    snap = true;
  },
  shake(x) {
    trauma = Math.min(1, trauma + x);
  },
  /** a short push of the picture that swings back by itself; what stays of the recoil is the player's business (player.recoil) */
  kick(p, y, z = 0) {
    kick.pv += p * 26;
    kick.yv += y * 26;
    kick.fv += z;
  },
  /** the jolt of a shot. p, y: radians at its peak, f: how hard it shoves him forward into the picture */
  jolt(p, y, f = 0) {
    const m = calm();
    kick.pv += p * 36 * m;
    kick.yv += y * 36 * m;
    kick.fv += f * 0.4 * m;
  },
  /** a gun that keeps firing shakes him this much and no more */
  rattle(x) {
    trauma = Math.max(trauma, x * calm());
  },
  /** the springs of a shot and what shakes him, the same for both cameras */
  shove(dt) {
    t += dt;
    if (!(dt > 0)) return;
    const m = Math.max(1, Math.ceil(dt / 0.008)),
      q = dt / m;
    for (let i = 0; i < m; i++) {
      kick.pv += (-240 * kick.p - 24 * kick.pv) * q;
      kick.yv += (-240 * kick.y - 24 * kick.yv) * q;
      kick.fv += (-300 * kick.f - 26 * kick.fv) * q;
      kick.p += kick.pv * q;
      kick.y += kick.yv * q;
      kick.f += kick.fv * q;
    }
    trauma = Math.max(0, trauma - dt * 1.5);
  },
  /** through the player's eyes. P.eye is the point he moves with the stick: it leans, crouches, steps and bobs, and never leaves the space his body
      has in the house, so nothing has to be pushed out of a wall */
  eyes(dt, P) {
    const C = G.camera,
      op = P.op,
      ads = P.downed ? 0 : P.ads || 0,
      T = trauma * trauma,
      n = (x, y) => Math.sin(t * x + y) * 0.6 + Math.sin(t * x * 1.93 + y * 2.7) * 0.4;
    this.shove(dt);
    o.copy(P.eye);
    // thrown off his feet: the eyes go where the head goes, until he stands again
    const st = op.human?.state,
      J = this.J,
      w = op.human?.out?.wp;
    fell = damp(fell, w && J && !P.downed && (st === 'falling' || st === 'down' || st === 'getup') ? 1 : 0, 9, dt);
    if (fell > 0.01 && w) o.lerp(t1.set(w[J.head * 3], w[J.head * 3 + 1] + 0.09, w[J.head * 3 + 2]), fell);
    // on the floor, where walls keep his body from lying where it would like to: he still looks out of his own head
    {
      let hx = 0,
        hz = 0;
      if (P.downed && w && J && op.human.anim?.act?.hand) {
        hx = w[J.head * 3] - o.x;
        hz = w[J.head * 3 + 2] - o.z;
        const l = Math.hypot(hx, hz),
          k = clamp((l - 0.12) / 0.2, 0, 1) * (l > 1.6 ? 0 : 1);
        hx *= k;
        hz *= k;
      }
      lieX = damp(lieX, hx, 9, dt);
      lieZ = damp(lieZ, hz, 9, dt);
      o.x += lieX;
      o.z += lieZ;
    }
    if (T > 0) {
      o.x += n(34, 1) * 0.012 * T;
      o.y += n(40, 4) * 0.012 * T;
    }
    const pp = P.viewPitch + kick.p + n(31, 0) * T * 0.04,
      yy = P.viewYaw + kick.y + n(36, 2) * T * 0.04,
      rl = n(28, 5) * T * 0.05 - (op.lean || 0) * lerp(0.14, 0.09, ads) - kick.y * 0.4 + (P.roll || 0);
    this.yaw = yy;
    this.pitch = pp;
    C.position.copy(o);
    C.quaternion.setFromEuler(eul.set(clamp(pp, -1.52, 1.52), yy, rl, 'YXZ'));
    // field of view: always the setting. Only the glass of a sight magnifies (glass.js); over open sights he leans in a little
    fov = damp(fov, (P.baseFov || 74) * lerp(1, G.gun.stats?.sight && G.gun.stats.sight !== 'irons' ? 1 : 0.92, ads) * (P.sprint ? 1.05 : 1), 24, dt);
    this.scope = scope = 0;
    let vf = C.aspect < 1 ? (2 * Math.atan(Math.tan((fov * D) / 2) * Math.min(1.75, 0.92 / C.aspect))) / D : fov;
    vf *= 1 - kick.f * 0.6;
    if (Math.abs(C.fov - vf) > 0.01) {
      C.fov = vf;
      C.updateProjectionMatrix();
    }
    C.updateMatrixWorld();
    op.camFade = 0;
    this.dist = 0;
    snap = true; // the other camera starts afresh
    this.clear(op);
  },
  /** picks the preset and puts the camera behind `op`. yaw, pitch: where the player looks */
  follow(dt, op, yaw, pitch, o3 = {}) {
    const C = G.camera,
      P = G.player,
      me = !!op.isPlayer,
      down = !!op.downed,
      gun = G.gun,
      ads = me && !down ? P.ads || 0 : 0,
      zoom = me ? gun.zoom || 1.2 : 1.2,
      run = me ? P.sprint : op.sprint,
      ready = me ? gun.ready : op.aimUp > 0.5,
      low = down || o3.low;
    this.shove(dt);
    // ---- anchor
    chestOf(op, goal);
    if (who !== op || snap || goal.distanceToSquared(a) > 9) {
      a.copy(goal);
      last.copy(goal);
      vel.set(0, 0, 0);
      tv.set(0, 0, 0);
      if (snap || who !== op) hit = 1;
      who = op;
      snap = false;
    }
    if (dt > 0) {
      const n = Math.max(1, Math.ceil(dt / 0.012)),
        e = dt / n;
      for (const k of ['x', 'y', 'z']) {
        const vert = k === 'y',
          om = vert ? 7.5 : 14;
        tv[k] = damp(tv[k], (goal[k] - last[k]) / dt, vert ? 4 : 8, dt);
        last[k] = goal[k];
        for (let i = 0; i < n; i++) {
          vel[k] += (om * om * (goal[k] - a[k]) + 2 * om * (tv[k] * (vert ? 0.6 : 1) - vel[k])) * e;
          a[k] += vel[k] * e;
        }
      }
    }
    // ---- framing
    const busy = me && P.busy,
      A = low ? LOW : busy ? WORK : run ? RUN : ready ? READY : FREE,
      k = low ? 0 : ads,
      e = 8,
      tall = C.aspect < 1 ? 0.55 : 1;
    const cr = clamp(op.crouch || 0, 0, 1);
    d = damp(d, lerp(A.d, AIM.d * (zoom > 1.6 ? 0.85 : 1), k), e, dt);
    h = damp(h, lerp(A.h, AIM.h, k) + (low ? 0 : cr * 0.06), e, dt);
    // field of view: the setting shifts everything, zoom narrows it
    const base = A.f + ((P.baseFov || 74) - 74) * 0.62,
      zf = (2 * Math.atan(Math.tan((AIM.f + ((P.baseFov || 74) - 74) * 0.35) * 0.5 * D) * (1.35 / Math.max(1.1, zoom)))) / D;
    fov = damp(fov, lerp(base, zoom >= 2.2 ? Math.max(zf, 22) : zf, k), ads > 0 ? 16 : e, dt);
    // ---- shoulder: the one he likes, the other one while this side has no room. Leaning always looks past the side he leans to
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    r.set(cy, 0, -sy);
    piv.set(a.x, a.y, a.z);
    const lean = op.lean || 0;
    const top = ray(piv, UP, h + R + 0.1);
    lift = damp(lift, top ? clamp((top.dist - R) / h, 0.05, 1) : 1, top && (top.dist - R) / h < lift ? 30 : 6, dt);
    piv.y = Math.max(a.y + h * lift, op.pos.y + 0.36);
    let want = A.s * tall * lerp(1, AIM.s / A.s, k),
      pref = Math.abs(lean) > 0.3 ? Math.sign(lean) : this.side * auto;
    const room = q => {
      const w = ray(piv, t1.copy(r).multiplyScalar(q), want + R + 0.3);
      return w ? w.dist - R : 9;
    };
    let here = room(pref);
    if (!low && Math.abs(lean) <= 0.3) {
      if (auto > 0) {
        autoT = here < want * 0.62 && room(-pref) > want * 0.95 ? autoT + dt : Math.min(0, autoT + dt);
        if (autoT > 0.22) {
          auto = -1;
          autoT = 0;
          pref = -pref;
          here = room(pref);
        }
      } else {
        autoT = room(this.side) > want + 0.24 ? autoT + dt : 0; // back only once there is plenty of room
        if (autoT > 0.7) {
          auto = 1;
          autoT = 0;
          pref = -pref;
          here = room(pref);
        }
      }
    }
    this.shown = pref;
    // a door frame he is about to pass, or a wall that is about to swing in beside him, is felt a moment before
    let soon = here;
    for (const [q, m] of [
      [0, 0.22],
      [0.38, 0.08],
      [-0.38, 0.08],
    ]) {
      o.copy(piv).addScaledVector(t2.set(vel.x, 0, vel.z), m);
      const w = ray(o, t1.copy(r).multiplyScalar(pref).applyAxisAngle(UP, q), want + R);
      if (w) soon = Math.min(soon, Math.max(0.12, w.dist - R));
    }
    want = Math.min(want + Math.abs(lean) * 0.2, Math.max(0.04, here), soon + 0.06) * pref;
    s = damp(s, want, Math.abs(want) < Math.abs(s) && want * s > 0 ? 17 : 6.5, dt);
    // never let the easing stand inside a wall while it crosses over
    {
      const w = ray(piv, t1.copy(r).multiplyScalar(Math.sign(s) || 1), Math.abs(s) + R);
      if (w) s = Math.sign(s) * Math.max(0, Math.min(Math.abs(s), w.dist - R));
    }
    piv.addScaledVector(r, s);
    // ---- back along the view. The middle ray decides at once, rays round it ease it in, so a stud or a door frame is no jolt
    const cp = Math.cos(pitch);
    f.set(-sy * cp, Math.sin(pitch), -cy * cp);
    u.crossVectors(r, f);
    t1.copy(f).negate();
    const mid = ray(piv, t1, d + R);
    let hard = mid ? Math.max(0.12, mid.dist - R) / d : 1,
      soft = 1,
      nh = 0;
    for (let i = 0; i < 4; i++) {
      o.copy(piv)
        .addScaledVector(r, (i < 2 ? 1 : -1) * R * 0.85)
        .addScaledVector(u, (i % 2 ? 1 : -1) * R * 0.7);
      const w = ray(o, t1, d + 0.05);
      if (w) {
        soft = Math.min(soft, Math.max(0.12, w.dist - 0.05) / d);
        nh++;
      }
    }
    // a stud, a shelf post, a lamp cord: nothing but the middle ray meets it, so the camera may stay behind it
    if (nh < 2) hard = soft = nh ? Math.max(soft, 0.75) : 1;
    else soft = Math.min(soft, hard);
    // feelers to both sides: what is about to swing in behind him pulls the camera in early instead of all at once
    let early = 1;
    for (const q of [-0.42, 0.42]) {
      const w = ray(piv, t2.copy(t1).applyAxisAngle(UP, q), d + R);
      if (w) early = Math.min(early, lerp(1, Math.max(0.2, w.dist - R) / d, 0.5));
    }
    if (hard < hit) hit = damp(hit, hard, 30, dt);
    if (soft < hit) hit = damp(hit, soft, 16, dt);
    else hit = damp(hit, Math.min(soft, Math.max(early, hit > early ? early : 0)), early < hit ? 6 : 4, dt);
    if (hit * d > hard * d + 0.1) hit = hard + 0.1 / d; // most of the margin is the most the easing may borrow
    const back = (this.dist = d * hit);
    o.copy(piv).addScaledVector(t1, back);
    const fl = ray(t2.copy(o).setY(o.y + 0.25), t2.clone().set(0, -1, 0), 0.25 + 0.14);
    if (fl) o.y += 0.39 - fl.dist;
    // elbow room: whatever is still right beside the lens pushes it off
    for (const [x, k] of [
      [r, 1],
      [r, -1],
      [u, 1],
      [u, -1],
    ]) {
      const w = ray(o, t2.copy(x).multiplyScalar(k), 0.11);
      if (w) o.addScaledVector(x, -k * (0.11 - w.dist));
    }
    // ---- life: breath, shake, recoil
    const T = trauma * trauma,
      n = (x, y) => Math.sin(t * x + y) * 0.6 + Math.sin(t * x * 1.73 + y * 2.1) * 0.4,
      br = ads > 0.5 ? 0.0012 : 0.0007,
      pp = pitch + kick.p + n(1.3, 0) * br + n(31, 1) * T * 0.045,
      yy = yaw + kick.y + n(0.9, 4) * br + n(27, 2) * T * 0.045,
      roll = n(23, 3) * T * 0.055 - lean * 0.045 - kick.y * 0.4 + (low ? 0.03 : 0) + (o3.roll || 0);
    this.yaw = yy;
    this.pitch = pp;
    C.position.copy(o);
    C.quaternion.setFromEuler(eul.set(clamp(pp, -1.52, 1.52), yy, roll, 'YXZ'));
    // ---- a real scope is looked through, not over
    const sc = me && ads > 0.55 && zoom >= 2.2 && !low ? clamp((ads - 0.55) / 0.3, 0, 1) : 0;
    this.scope = scope = damp(scope, sc, 26, dt) < 0.004 && !sc ? 0 : damp(scope, sc, 26, dt);
    let vf = tall < 1 ? (2 * Math.atan(Math.tan((fov * D) / 2) * Math.min(1.75, 0.92 / C.aspect))) / D : fov;
    if (scope > 0) {
      C.position.lerp(P.eye, scope);
      vf = lerp(vf, (2 * Math.atan(Math.tan(37 * D) / zoom)) / D, scope);
    }
    vf *= 1 - kick.f;
    if (Math.abs(C.fov - vf) > 0.01) {
      C.fov = vf;
      C.updateProjectionMatrix();
    }
    C.updateMatrixWorld();
    // ---- the body gets out of the way
    const nearest = o.distanceTo(t2.copy(a).setY(clamp(o.y, op.pos.y + 0.2, a.y + 0.45)));
    op.camFade = clamp(Math.max(scope, (0.78 - nearest) / 0.34), 0, 1); // 1 = gone. src/body dissolves the body with it, the gun does it here
    this.clear(op);
  },
  /** other people standing in the lens melt away too, and everybody's gun with them */
  clear(own) {
    const C = G.camera.position;
    G.camera.getWorldDirection(f);
    const near = own?.downed ? 0.72 : 0.42; // whoever helps him up kneels right over his eyes
    for (const q of G.ops.list) {
      if (q !== own) {
        q.camFade = 0;
        if (q.visible && q.alive) {
          t1.set(q.pos.x, clamp(C.y, q.pos.y + 0.2, q.pos.y + (q.downed ? 0.4 : 1.75)), q.pos.z).sub(C);
          const l = t1.length();
          if (G.eyes?.on || (own?.isPlayer && own.alive)) q.camFade = clamp((near - l) / 0.14, 0, 0.94);
          // right at the lens, or between the lens and him while he is close
          else if (l < 1.5)
            q.camFade = clamp(
              Math.max(
                (0.72 - l) / 0.3,
                own && t1.dot(f) > 0 && l < this.dist * 0.95 ? (0.55 - t1.addScaledVector(f, -t1.dot(f)).length()) / 0.25 : 0,
              ),
              0,
              0.94,
            );
        }
      }
      const u = q.body?.material?.userData?.u,
        g = q.human?.hold?.model,
        k = q.camFade || 0;
      if (u?.uGone) u.uGone.value = k;
      if (g?.fade) g.fade(q === own ? Math.max(k, 0) : k);
    }
  },
  /** plain camera without a body to follow (drone, falling down dead) */
  free(dt, pos, yaw, pitch, roll, fv) {
    const C = G.camera,
      T = trauma * trauma,
      n = (x, y) => Math.sin(G.time * 31 * x + y) * 0.6 + Math.sin(G.time * 31 * x * 1.93 + y * 2.7) * 0.4;
    trauma = Math.max(0, trauma - dt * 1.5);
    C.position.copy(pos);
    if (T > 0) {
      C.position.x += n(1.1, 1) * 0.03 * T;
      C.position.y += n(1.3, 4) * 0.03 * T;
    }
    C.rotation.set(pitch + n(1, 0) * 0.045 * T, yaw + n(1.17, 2) * 0.045 * T, roll + n(0.9, 5) * 0.06 * T, 'YXZ');
    C.fov = Math.abs(C.fov - fv) < 0.01 ? fv : damp(C.fov, fv, 22, dt);
    C.updateProjectionMatrix();
    C.updateMatrixWorld();
    snap = true;
    scope = this.scope = 0;
    this.clear(null);
  },

  update(dt) {
    const P = G.player,
      op = P.op;
    if (G.match.phase === 'menu' || !op || G.replay?.active || P.view === 'drone') return; // the drone and the replay place the camera themselves
    if (P.alive) {
      deadY = 0;
      this.eyes(dt, P);
    } else {
      const w = P.spectating;
      if (w && w.alive) this.follow(dt, w, P.viewYaw, P.viewPitch);
      else {
        // his own body, from a little above, slowly turning away from where the shot came from
        deadY = Math.min(1, deadY + dt / 1.6);
        this.follow(dt, op, P.viewYaw, lerp(P.viewPitch, -0.32, deadY * deadY * (3 - 2 * deadY)), { low: true });
      }
    }
    aim.update(dt);
  },
};
void qs;
