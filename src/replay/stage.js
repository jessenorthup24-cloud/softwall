// Plays a recorded round in the real 3D world. open() puts the live match aside, close() puts it back exactly as it was.
import * as THREE from 'three';
import { G, clamp, wrapAngle } from '../core/ctx.js';
import { U } from '../core/materials.js';
import * as W from './world.js';
import { raw, tick, recorder, FS } from './recorder.js';
import { Cast } from './actors.js';
import { atlas } from '../destruct/mask.js';
import { blood } from '../fx/blood.js';
import { show as wayOut } from '../rescue/exit.js';
const V = THREE.Vector3,
  dir = new V(),
  p = new V(),
  q = new V(),
  o = new V(),
  m4 = new THREE.Matrix4(),
  UP = new V(0, 1, 0),
  hq = new THREE.Quaternion(),
  he = new THREE.Euler(0, 0, 0, 'YXZ');
const SWING = [
  [0, 0],
  [0, -0.4],
  [0.7, -0.15],
  [-0.7, -0.15],
  [0, -0.85],
  [1.4, -0.15],
  [-1.4, -0.15],
  [2.3, -0.2],
  [-2.3, -0.2],
];
const LONG = /^(smoke|haze|flutter|jet|puff)$/; // effects that are still around seconds later
const SOFT = new Set(['fx', 'hit', 'kill', 'down', 'boom']);
const noop = () => {},
  dummy = { slot: null, quad: -1, m: null };
export class Stage {
  constructor(rec, { side } = {}) {
    const live = rec === recorder.cur && !rec.done;
    if (live) tick(true);
    this.r = rec;
    this.live = live;
    this.end = rec.times[rec.n - 1];
    this.start = rec.times[0];
    this.t = this.start;
    this.n = 0;
    this.speed = 1;
    this.first = -1;
    this.rate = 0.02; // ms per tick stepped over
    this.air = 15;
    this.keep();
    this.saved = W.save(live);
    this.view = new W.WorldView(rec.log, live);
    this.cast = new Cast(rec, side || G.match.side);
    this.saved.people.push(...this.cast.a);
    G.fx.rec.people = this.cast.a;
    this.ei = 0;
    this.sound = true;
    this.fxT = -1e9;
  }
  // everything in the scene that belongs to the live match goes dark
  keep() {
    const fx = G.fx,
      stay = new Set([...Object.values(G.world.meshes), ...Object.values(fx.meshes), G.yard?.group, G.camera]),
      c = G.camera,
      x = G.ops.extra;
    if (x) for (const k in x) stay.add(x[k]);
    this.was = {
      vis: [],
      cam: { p: c.position.clone(), q: c.quaternion.clone(), r: c.rotation.clone(), fov: c.fov },
      vm: G.vmVisible,
      time: G.time,
      frame: G.frame,
      dt: G.dt,
      lights: G.lights.pool.slice(),
      ages: G.lights.pool.map(l => l.age),
      shock: fx.meshes && G.world.meshes.parts.material.uniforms.uShock.value.clone(),
      flash: U.uFlash.value,
      bodies: fx.bodies.update,
      beams: fx.beams.update,
      get: fx.bodies.get,
      chunk: fx.bodies.chunk,
      debris: fx.debris,
      extra: x && Object.keys(x).map(k => [x[k], x[k].visible, x[k].count, x[k].instanceMatrix.array.slice()]),
    };
    for (const o of G.scene.children) {
      const shadowOnly = o.isMesh && o.layers.mask === 4; // the house's own shadow casters
      const item = o.isInstancedMesh && o.material.uniforms?.uPulse;
      if (stay.has(o) || shadowOnly || item) continue;
      this.was.vis.push(o, o.visible);
      o.visible = false;
    }
    G.vmVisible = false;
    U.uFlash.value = 0;
    // loose pieces and shafts come from the recording, not from the simulation
    fx.bodies.update = noop;
    fx.beams.update = noop;
    fx.bodies.get = () => ({ ...dummy });
    fx.bodies.chunk = () => null;
    fx.debris = noop;
    for (let i = G.lights.pool.length - 1; i >= 0; i--) if (G.lights.pool[i].prio >= 0.1) G.lights.pool.splice(i, 1); // the hearth and the TV stay lit
  }
  close() {
    const w = this.was,
      fx = G.fx,
      c = G.camera;
    fx.rec.people = null;
    this.cast.close();
    W.restore(this.saved);
    this.saved = null;
    for (let i = 0; i < w.vis.length; i += 2) w.vis[i].visible = w.vis[i + 1];
    c.position.copy(w.cam.p);
    c.rotation.copy(w.cam.r);
    c.quaternion.copy(w.cam.q);
    c.fov = w.cam.fov;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    G.vmVisible = w.vm;
    G.time = w.time;
    G.frame = w.frame;
    G.dt = w.dt;
    U.uTime.value = G.time;
    U.uFlash.value = w.flash;
    const L = G.lights.pool;
    L.length = 0;
    w.lights.forEach((l, i) => {
      l.age = w.ages[i];
      L.push(l);
    });
    G.world.meshes.parts.material.uniforms.uShock.value.copy(w.shock);
    fx.bodies.update = w.bodies;
    fx.beams.update = w.beams;
    fx.bodies.get = w.get;
    fx.bodies.chunk = w.chunk;
    fx.debris = w.debris;
    for (const [o, v, n, a] of w.extra || []) {
      o.visible = v;
      o.count = n;
      o.instanceMatrix.array.set(a);
      o.instanceMatrix.needsUpdate = true;
    }
    fx.rec.paint(); // particles as they were, not the ones from the replay
    G.world.rec.draw(c.position); // index lists for the camera we came from, so the very next frame is right
    G.lamps?.off();
    G.shadow.last = -9;
    G.shadow.dirty = true;
  }
  find(t) {
    const T = this.r.times;
    let a = 0,
      b = this.r.n - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (T[m] <= t) a = m;
      else b = m - 1;
    }
    return a;
  }
  // jump anywhere. settle = also rebuild the smoke and dust that would be hanging in the air
  seek(t, settle = true) {
    const t0 = performance.now();
    this.t = t = clamp(t, this.start, this.end);
    this.n = this.find(t);
    const far = Math.abs(this.n - this.view.wi);
    this.view.seek(this.n);
    if (far > 40) this.rate += ((performance.now() - t0) / far - this.rate) * 0.5;
    this.clearFx();
    const E = this.r.ev;
    let a = 0,
      b = E.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (E[m].t <= t) a = m + 1;
      else b = m;
    }
    this.ei = a;
    if (settle) {
      const t1 = performance.now();
      this.settle(t);
      this.air += (performance.now() - t1 - this.air) * 0.5;
    }
    this.ms = performance.now() - t0;
  }
  // how long a jump to t will take on this device, from the ones before it
  guess(t, settle) {
    return Math.abs(this.find(t) - this.view.wi) * this.rate + (settle ? this.air : 0);
  }
  clearFx() {
    const f = G.fx.rec;
    f.jets.length = f.smokes.length = 0;
    blood.still();
    f.set({ n: 0, veil: 0, shockT: 9 });
    const L = G.lights.pool;
    for (let i = L.length - 1; i >= 0; i--) if (L[i].prio >= 0.1) L.splice(i, 1);
  }
  settle(t) {
    const E = this.r.ev;
    let i = this.ei;
    while (i > 0 && E[i - 1].t > t - 11.5) i--;
    let c = Math.max(this.start, t - 11.5);
    while (c < t) {
      const near = t - c < 2,
        d = Math.min(near ? 0.06 : 0.25, t - c);
      for (; i < this.ei && E[i].t <= c + d; i++)
        if (near ? SOFT.has(E[i].k) : E[i].k === 'boom' || (E[i].k === 'fx' && LONG.test(E[i].m))) this.emit(E[i], true);
      G.fx.update(d);
      c += d;
    }
    const L = G.lights.pool;
    for (let j = L.length - 1; j >= 0; j--) if (L[j].prio >= 0.1) L.splice(j, 1);
  }
  emit(e, silent) {
    switch (e.k) {
      case 'fx': {
        const f = raw.fx[e.m];
        if (!f) return;
        try {
          f.apply(
            G.fx,
            e.a.map(v => (v?.isVector3 ? v.clone() : v)),
          );
        } catch (x) {
          console.warn('[replay] ' + e.m, x);
        }
        if (e.m === 'tracer') G.fx.replayEvent('path', { from: e.a[0], to: e.a[1] }); // bullets part the smoke
        break;
      }
      case 'light':
        if (!silent) raw.flash.call(G.lights, ...e.a);
        break;
      case 'shot':
        if (!silent && !e.quiet) this.cast.shot(e.i, e.t, e.big);
        break;
      case 'snd': {
        if (silent || !this.loud()) return;
        const own = e.o.own && this.r.ops[this.first]?.me;
        raw.play?.call(G.audio, e.n, { ...e.o, own, rate: (e.o.rate || 1) * this.pitch() });
        break;
      }
      case 'gun':
        if (silent || !this.loud()) return;
        raw.gunshot?.call(G.audio, { ...e.o, own: e.i === this.first, rate: this.pitch() });
        break;
      case 'hit':
      case 'kill':
      case 'down':
        if (this.place(e.i)) G.fx.replayEvent(e.k, { ...(e.e || e), op: this.cast.a[e.i], shooter: null, stats: e.e?.stats });
        break;
      case 'boom':
        G.fx.replayEvent('boom', e);
    }
  }
  loud() {
    return this.sound && this.speed <= 2;
  }
  pitch() {
    return this.speed < 1 ? 0.55 + 0.45 * this.speed : 1;
  }
  // real seconds in, playback seconds out
  advance(real) {
    this.real = real;
    const d = real * this.speed,
      E = this.r.ev,
      t = Math.min(this.end, this.t + d);
    G.dt = t - this.t;
    G.time += G.dt;
    G.frame++;
    U.uTime.value = G.time;
    this.t = t;
    this.n = this.find(t);
    this.view.seek(this.n);
    for (; this.ei < E.length && E[this.ei].t <= t; this.ei++) this.emit(E[this.ei]);
    this.fxD = G.dt;
    this.moved = G.dt > 0;
  }
  // after the camera has been placed
  draw(real) {
    const T = this.r.times,
      n = this.n,
      n2 = Math.min(this.r.n - 1, n + 1),
      gap = T[n2] - T[n],
      k = gap > 0 ? clamp((this.t - T[n]) / gap, 0, 1) : 0,
      cam = G.camera;
    this.k = k;
    cam.updateMatrixWorld();
    this.cast.update(this.t, n, k, this.first, cam);
    for (const a of this.cast.a) {
      if (this.fxD > 1e-4) a.vel.copy(a.pos).sub(a.was).divideScalar(this.fxD).clampLength(0, 7);
      a.was.copy(a.pos);
    }
    this.view.draw(this.t, k);
    G.lamps?.replay(this.fxD || 0, this.cast.a, this.first, this.cast.items);
    const when = e => this.r.ev.find(q => q.k === e)?.t ?? 1e9;
    if (this.r.mode === 'rescue') wayOut(this.t, when('freed'), when('ride'));
    G.fx.update(this.fxD || 0);
    G.lights.update(this.fxD || 0);
    this.fxD = 0;
    G.world.rec.draw(cam.position);
    atlas.flush();
    G.audio.update?.(real);
  }
  // people are posed in draw(); cameras need to know where they are first
  place(i) {
    const c = this.cast,
      a = c.a[i],
      f = c.frame(this.n, i);
    if (!a || f < 0) return null;
    let g = c.frame(Math.min(this.r.n - 1, this.n + 1), i);
    if (g < 0) g = f;
    const T = this.r.times,
      gap = T[Math.min(this.r.n - 1, this.n + 1)] - T[this.n],
      CH = 256;
    a.pose(
      this.r.blocks[(f / CH) | 0],
      (f % CH) * FS,
      this.r.blocks[(g / CH) | 0],
      (g % CH) * FS,
      gap > 0 ? clamp((this.t - T[this.n]) / gap, 0, 1) : 0,
    );
    return a;
  }
  // ---- cameras
  eyes(i, fov) {
    const a = this.place(i),
      c = G.camera;
    if (!a) return false;
    this.first = i;
    if (!a.alive) {
      // his eyes close: watch him from above instead
      this.first = -1;
      return this.orbit(i, a.yaw, -0.5, 2.6);
    }
    c.position.copy(a.eye);
    // stay with the head so the arms and the gun sit where he sees them
    p.set(0, 0.1, -0.02).applyQuaternion(a.Q[4]).add(a.P[4]);
    const d = p.distanceTo(a.eye);
    if (d < 0.5) c.position.lerp(p, a.downed ? 1 : 0.35);
    c.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    this.fov((fov || 74) - 14 * clamp(a.ads, 0, 1));
    return true;
  }
  /** the camera on his helmet: goes where the head goes, also when it is knocked about, and stays with him when he falls */
  helmet(i, fov) {
    const a = this.place(i),
      c = G.camera;
    if (!a) return false;
    this.first = i;
    const up = a.alive && !a.downed;
    // on his feet mostly the line of sight, with the head's own nod and sway. Down, the lens lies as the head lies
    he.set(up ? a.pitch : clamp(a.pitch + 0.12, -0.5, 0.6), a.yaw, up ? 0 : 0.5, 'YXZ');
    hq.setFromEuler(he).slerp(a.Q[4], up ? 0.55 : a.alive ? 0.7 : 1);
    p.set(0, 0.17, -0.1).applyQuaternion(hq).add(a.P[4]);
    if (!up) {
      const y = G.world.floorAt(p.x, p.z, a.P[4].y + 0.3);
      if (isFinite(y) && y > -50) p.y = Math.max(p.y, y + 0.09);
    }
    // his nose against a wall: the lens stays on this side of it
    o.copy(p).sub(a.P[4]);
    const l = o.length() || 1,
      w = G.world.raycast(a.P[4], o.divideScalar(l), l + 0.07, {});
    if (w) p.copy(a.P[4]).addScaledVector(o, Math.max(0, w.dist - 0.07));
    c.quaternion.copy(hq);
    c.position.copy(p);
    this.fov(fov || 78);
    return true;
  }
  /** the way the game is played: over his right shoulder, along his aim. In a tight corner, through his eyes */
  shoulder(i, fov) {
    const a = this.place(i),
      c = G.camera;
    if (!a || !a.alive) return this.eyes(i, fov);
    const k = clamp(a.ads, 0, 1),
      cp = Math.cos(a.pitch);
    p.copy(a.eye);
    if (a.downed) p.y += 0.25;
    q.set(Math.cos(a.yaw), 0, -Math.sin(a.yaw));
    const side = 0.5 - 0.06 * k,
      h = G.world.raycast(p, q, side + 0.2, {});
    o.copy(p).addScaledVector(q, h ? Math.max(0, h.dist - 0.2) : side);
    dir.set(Math.sin(a.yaw) * cp, -Math.sin(a.pitch), Math.cos(a.yaw) * cp);
    const far = 1.75 - 0.75 * k,
      b = G.world.raycast(o, dir, far + 0.2, {}),
      d = b ? b.dist - 0.2 : far;
    this.back = this.back === undefined || d < this.back ? d : Math.min(d, this.back + 0.05);
    if (this.back < 0.45) return this.eyes(i, fov);
    this.first = -1;
    c.position.copy(o).addScaledVector(dir, this.back);
    c.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
    this.fov((fov || 70) - 12 * k);
    return true;
  }
  orbit(i, yaw, pitch, dist = 2.6, snap = false) {
    const a = this.place(i);
    if (!a) return false;
    this.first = -1;
    if (a.alive && !a.downed) p.copy(a.pos).setY(a.pos.y + 1.62 - 0.55 * a.crouch);
    else p.copy(a.P[0]).setY(a.P[0].y + 0.45);
    // over the right shoulder; with a wall in the way, swing round to where there is room to see him
    const s = a.alive && !a.downed ? 0.42 : 0,
      room = n => {
        const y = yaw + SWING[n][0],
          x = clamp(pitch + SWING[n][1], -1.4, 1);
        o.copy(p);
        q.set(Math.cos(y), 0, -Math.sin(y));
        const side = s && G.world.raycast(o, q, s + 0.2, {});
        o.addScaledVector(q, side ? Math.max(0, side.dist - 0.2) : s);
        dir.set(Math.sin(y) * Math.cos(x), -Math.sin(x), Math.cos(y) * Math.cos(x));
        const h = G.world.raycast(o, dir, dist + 0.25, {}),
          d = h ? Math.max(0.2, h.dist - 0.22) : dist;
        q.copy(o).addScaledVector(dir, d);
        return G.world.los(q, a.P[2]) ? d : Math.min(d, 0.8); // no use standing back when a door frame hides him
      };
    let n = this.swing || 0,
      d = room(n);
    // room() leaves its spot in o and dir: the last call has to be the one that counts
    if (n) d = room(0) > 1.5 ? room((n = 0)) : room(n);
    if (d < 1) {
      let best = d;
      for (let k = 0; k < SWING.length; k++) {
        const e = room(k);
        if (e > best + 0.25) {
          best = e;
          n = k;
          if (e > 1.7) break;
        }
      }
      d = room(n);
    }
    if (n !== this.swing) this.ease = this.swing === undefined || snap ? 0 : 1;
    this.swing = n;
    yaw += SWING[n][0];
    pitch = clamp(pitch + SWING[n][1], -1.4, 1);
    o.addScaledVector(dir, d);
    // glide between those spots instead of jumping
    if (this.ease > 0.01 && !snap && this.last && this.last.distanceTo(o) < 6) {
      this.ease *= Math.exp(-9 * (this.real || 0.016));
      o.lerp(this.last, this.ease);
      yaw += wrapAngle(this.lyaw - yaw) * this.ease;
      pitch += (this.lpitch - pitch) * this.ease;
    }
    (this.last ||= new V()).copy(o);
    this.lyaw = yaw;
    this.lpitch = pitch;
    G.camera.position.copy(o);
    G.camera.rotation.set(pitch, yaw, 0, 'YXZ');
    this.fov(68);
    return true;
  }
  look(from, at, fov = 64) {
    this.first = -1;
    m4.lookAt(from, at, UP);
    G.camera.position.copy(from);
    G.camera.quaternion.setFromRotationMatrix(m4);
    this.fov(fov);
  }
  fov(v) {
    const c = G.camera;
    if (c.fov !== v) {
      c.fov = v;
      c.updateProjectionMatrix();
    }
  }
  who(i) {
    const f = this.cast.frame(this.n, i);
    return f < 0 ? null : this.cast.a[i];
  }
}
