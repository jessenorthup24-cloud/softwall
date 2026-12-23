// Over-the-right-shoulder camera hung on the PHYSICAL chest through a spring, so a stumble is felt but a stride is not.
import * as THREE from 'three';
import { G, on } from '../core/ctx.js';
import { clamp, damp, wrap, smooth } from '../core/pose.js';
import { I } from './input.js';
import { assist } from './assist.js';
import { SC } from './scenario.js';
import { KICK, kind } from './guns.js';
const D = Math.PI / 180,
  OPT = { ignore: null, guns: false },
  LYING = { falling: 1, down: 1, crawl: 1, dead: 1 };
/** framing presets: d back, s right, h above the chest joint, f vertical fov */
const FREE = { d: 2.3, s: 0.9, h: 0.27, f: 50 },
  RUN = { d: 2.6, s: 0.78, h: 0.3, f: 57 },
  READY = { d: 1.95, s: 0.8, h: 0.26, f: 47 },
  AIM = { d: 1.42, s: 0.66, h: 0.23, f: 33 },
  LOW = { d: 1.75, s: 0.25, h: 0.5, f: 50 };
export function makeCamera() {
  const cam = G.camera,
    a = [0, 1.35, 0],
    v = [0, 0, 0],
    tv = [0, 0, 0],
    last = [0, 0, 0];
  let inv = 0.05,
    snapInv = true,
    snap = true,
    d = 2.5,
    s = 0.5,
    h = 0.25,
    f = 50,
    hit = 1,
    trauma = 0,
    t = 0,
    los = 0;
  let kp = 0,
    ky = 0,
    kpv = 0,
    kyv = 0,
    drift = 0,
    ins = 0;
  const o = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    tmp = new THREE.Vector3(),
    q = new THREE.Quaternion();
  const rig = {
    yaw: 0,
    pitch: -0.04,
    aimPoint: [0, 1.3, 12],
    aimExact: [0, 1.3, 12],
    aimHit: null,
    dist: 12,
    fov: 50,
    inspect: false,
    sway: 0,
    snap() {
      snap = true;
    },
    trauma(x) {
      trauma = Math.min(1, trauma + x);
    },
    /** view kick in radians. Part of it stays: the shooter has to pull back down */
    kick(p, y) {
      kpv += p * 26;
      kyv += y * 26;
      rig.pitch += p * 0.3;
      rig.yaw += y * 0.3;
    },
    /** exact ray from the screen centre, starting level with the player so nothing behind them counts */
    cast() {
      const p = G.player,
        c = Math.cos(rig.pitch + kp),
        y = rig.yaw + ky;
      dir.set(Math.sin(y) * c, Math.sin(rig.pitch + kp), Math.cos(y) * c);
      const skip = Math.max(0, (a[0] - cam.position.x) * dir.x + (a[1] - cam.position.y) * dir.y + (a[2] - cam.position.z) * dir.z) + 0.35;
      OPT.ignore = p;
      const r = G.world.raycast(
          [cam.position.x + dir.x * skip, cam.position.y + dir.y * skip, cam.position.z + dir.z * skip],
          [dir.x, dir.y, dir.z],
          80,
          OPT,
        ),
        L = r ? Math.max(r.dist, 0.9) + skip : 60;
      rig.aimHit = r;
      rig.dist = L - skip;
      const e = rig.aimExact;
      e[0] = cam.position.x + dir.x * L;
      e[1] = cam.position.y + dir.y * L;
      e[2] = cam.position.z + dir.z * L;
      // the barrel converges on a distance that eases in and out: somebody crossing the dot must not yank the gun sideways. Bullets use aimExact.
      const V = 1 / Math.max(L - skip, 5);
      inv = snapInv ? V : damp(inv, V, 4, clamp(G.realDt || 1 / 60, 1 / 240, 0.05));
      snapInv = false;
      const D2 = 1 / inv + skip;
      rig.aimPoint[0] = cam.position.x + dir.x * D2;
      rig.aimPoint[1] = cam.position.y + dir.y * D2;
      rig.aimPoint[2] = cam.position.z + dir.z * D2;
    },
    update(alpha, dt) {
      if (SC.place()) {
        return;
      }
      const p = G.player,
        rt = clamp(G.realDt || dt || 1 / 60, 1 / 240, 0.05);
      t += rt;
      if (!p) return;
      const w = p.out.wp,
        C = G.J.chest * 3,
        H = G.J.hips * 3,
        lying = LYING[p.state],
        aiming = p.intent.aiming && !lying;
      // look
      const zoom = Math.tan((f * D) / 2) / Math.tan(25 * D),
        as = assist(rig, rt),
        k = (0.35 + 0.65 * zoom) * as.friction;
      if (!rig.inspect) {
        rig.yaw = wrap(rig.yaw - I.lx * k + as.yaw);
        rig.pitch = clamp(rig.pitch - I.ly * k + as.pitch, -1.15, lying ? 0.8 : 0.95);
      }
      I.lx = I.ly = 0;
      // recoil spring
      {
        const n = Math.ceil(rt / 0.008),
          e = rt / n;
        for (let i = 0; i < n; i++) {
          kpv += (-240 * kp - 24 * kpv) * e;
          kyv += (-240 * ky - 24 * kyv) * e;
          kp += kpv * e;
          ky += kyv * e;
        }
      }
      // anchor: spring with velocity feed-forward → no lag at a steady walk, but a shove still swings it
      const mix = lying ? 0.5 : 0.8;
      if (snap || Math.hypot(w[C] - a[0], w[C + 2] - a[2]) > 3) {
        for (let i = 0; i < 3; i++) {
          a[i] = last[i] = w[C + i];
          v[i] = tv[i] = 0;
        }
        snap = false;
      }
      for (let i = 0; i < 3; i++) {
        const g = w[C + i] * mix + (w[H + i] + (i === 1 ? 0.36 * (lying ? 0 : 1) : 0)) * (1 - mix);
        tv[i] = damp(tv[i], (g - last[i]) / rt, i === 1 ? 3 : 6, rt);
        last[i] = g;
        const om = i === 1 ? 6.5 : 11;
        const n = 2,
          e = rt / n;
        for (let j = 0; j < n; j++) {
          v[i] += (om * om * (g - a[i]) + 2 * om * (tv[i] * (i === 1 ? 0.4 : 1) - v[i])) * e;
          a[i] += v[i] * e;
        }
      }
      const sp = Math.hypot(p.root.vx, p.root.vz),
        P = lying ? LOW : aiming ? AIM : p.intent.ready ? READY : I.sprint && sp > 2.4 ? RUN : FREE,
        e = aiming ? 13 : 7,
        tall = cam.aspect < 1,
        zm = aiming ? p.hold?.gun?.zoom || 1.35 : 1.35,
        far = zm > 1.8 ? 0.72 : 1;
      d = damp(d, P.d * far * (tall ? 1.12 : 1), e, rt);
      s = damp(s, P.s * (tall ? 0.5 : 1), e, rt);
      h = damp(h, P.h - (p.intent.crouch && !lying ? 0.05 : 0), e, rt);
      f = damp(f, aiming ? (2 * Math.atan(0.4 / zm)) / D : P.f, e, rt);
      rig.fov = f;
      const vf = tall ? (2 * Math.atan(Math.tan((f * D) / 2) * Math.min(1.75, 0.92 / cam.aspect))) / D : f;
      ins = damp(ins, rig.inspect ? 1 : 0, 7, rt);
      // place: pivot beside the head, then back along the view until something is in the way
      const y = rig.yaw,
        pi = rig.pitch,
        cp = Math.cos(pi),
        fx = Math.sin(y) * cp,
        fy = Math.sin(pi),
        fz = Math.cos(y) * cp,
        rx = -Math.cos(y),
        rz = Math.sin(y);
      let px = a[0],
        py = Math.max(a[1] + h, 0.42),
        pz = a[2];
      let side = s;
      OPT.ignore = p;
      const wall = G.world.raycast([px, py, pz], [rx, 0, rz], s + 0.22, OPT);
      if (wall && !wall.char) side = Math.max(0.05, wall.dist - 0.22);
      px += rx * side;
      pz += rz * side;
      const back = G.world.raycast([px, py, pz], [-fx, -fy, -fz], d + 0.2, OPT),
        want = back && !back.char ? Math.max(0.25, back.dist - 0.2) / d : 1;
      hit = want < hit ? want : damp(hit, want, 5, rt);
      o.set(px - fx * d * hit, Math.max(0.16, py - fy * d * hit), pz - fz * d * hit);
      // shake: smooth rotational noise, squared trauma
      trauma = Math.max(0, trauma - rt * 1.5);
      const T = trauma * trauma,
        n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 1.73 + b * 2.1) * 0.4;
      const br = aiming ? 0.0016 : 0.0008,
        sx = n(1.3, 0) * br + n(31, 1) * T * 0.05,
        sy = n(0.9, 4) * br + n(27, 2) * T * 0.05,
        roll = n(23, 3) * T * 0.06 - ky * 0.5 + clamp((v[0] * rx + v[2] * rz) * -0.004, -0.02, 0.02);
      const yy = y + ky + sy,
        pp = clamp(pi + kp + sx, -1.5, 1.5);
      tmp.set(o.x + Math.sin(yy) * Math.cos(pp), o.y + Math.sin(pp), o.z + Math.cos(yy) * Math.cos(pp));
      cam.position.copy(o);
      cam.up.set(0, 1, 0);
      cam.lookAt(tmp);
      cam.rotateZ(roll);
      if (ins > 0.002) {
        // weapon rack: swing round to the front so the gun is seen in their hands
        const pyaw = p.root.yaw,
          b = pyaw + 1.02 - ins * 0.12,
          r = tall ? 3 : 2.3,
          k2 = smooth(0, 1, ins),
          sh = tall ? 0 : 0.98,
          fw = 0.3,
          gx = a[0] + Math.sin(pyaw) * fw,
          gz = a[2] + Math.cos(pyaw) * fw,
          rrx = Math.cos(b),
          rrz = -Math.sin(b);
        const c2 = tmp.set(gx + Math.sin(b) * r + rrx * sh, a[1] + 0.16, gz + Math.cos(b) * r + rrz * sh);
        q.copy(cam.quaternion);
        o.copy(cam.position).lerp(c2, k2);
        cam.position.copy(c2);
        dir.set(gx + rrx * sh, a[1] - (tall ? 0.98 : 0.06), gz + rrz * sh);
        cam.lookAt(dir);
        cam.position.copy(o);
        q.slerp(cam.quaternion, k2);
        cam.quaternion.copy(q);
      }
      const vv = vf + ((tall ? 62 : 46) - vf) * ins;
      if (Math.abs(cam.fov - vv) > 0.02) {
        cam.fov = vv;
        cam.updateProjectionMatrix();
      }
      cam.updateMatrixWorld();
      if (p.view?.object) p.view.object.visible = hit * d > 0.42 || ins > 0.3;
      if (!rig.inspect) rig.cast();
    },
  };
  on('shot', e => {
    const p = G.player;
    if (!p) return;
    if (e.char === p) {
      const g = p.hold?.gun,
        b = g?.kick ?? KICK[kind(g)],
        am = p.intent.aiming ? 0.75 : 1;
      drift = clamp(drift * 0.7 + (Math.random() - 0.5) * 1.5, -1, 1);
      rig.kick(b * am * (0.75 + Math.random() * 0.5), b * am * (drift * 0.75 + (Math.random() - 0.5) * 0.35));
      trauma = Math.min(1, trauma + b * 4.5);
    } else if (e.char) {
      const q = Math.hypot(e.char.root.x - p.root.x, e.char.root.z - p.root.z);
      if (q < 6) trauma = Math.min(1, trauma + 0.05);
    }
  });
  on('hit', e => {
    if (e.char && e.char === G.player) {
      rig.trauma(0.42);
      const dx = e.dir?.[0] || 0,
        dz = e.dir?.[2] || 0;
      rig.kick(0.02, (dx * -Math.cos(rig.yaw) + dz * Math.sin(rig.yaw)) * -0.05);
    }
  });
  on('dead', e => {
    if (e.char === G.player) rig.trauma(0.5);
  });
  on('thud', e => {
    if (e.char === G.player && e.speed > 1.5) rig.trauma(Math.min(0.4, e.speed * 0.07));
  });
  return rig;
}
