// The spawn gun itself: what it points at, what comes out of it, and what it holds in mid-air. It sits in the hands like any other gun (slot 'tool' of
// src/tps/gun.js); this decides what the trigger does.
import * as THREE from 'three';
import { G, clamp, damp } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { kit } from '../game/boxkit.js';
import { eyes } from '../tps/eyes.js';
import { cam3 } from '../tps/camera.js';
import { defOf } from '../tps/guns.js';
import { player as P } from '../game/player.js';
import * as T from './things.js';
import * as bang from './bang.js';
import * as people from './people.js';
import { byId, partsOf, box3 } from './catalog.js';
const V = THREE.Vector3,
  Q4 = THREE.Quaternion,
  rnd = Math.random,
  a = new V(),
  b = new V(),
  c = new V(),
  q = new Q4(),
  UP = new V(0, 1, 0),
  REACH = 16;
// ---------------------------------------------------------------- light that is not there yet
export const holo = (o = {}) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { uT: G.U.uTime, uC: { value: new THREE.Color(o.color || '#ff8a2a') }, uA: { value: o.a ?? 0.55 }, uS: { value: o.lines ?? 60 } },
    vertexShader: 'varying vec3 n,v,w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; p=viewMatrix*p; n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader:
      'uniform float uT,uA,uS; uniform vec3 uC; varying vec3 n,v,w; void main(){ float f=1.-abs(dot(normalize(n),normalize(v))); float s=.72+.28*step(.5,fract(w.y*uS*.16-uT*.9)); gl_FragColor=vec4(uC*(.55+1.5*f*f)*s, uA*(.35+.65*f)*s); }',
  });
let ghost = null,
  ghostFor = '',
  ghostMat = null,
  badMat = null,
  beam = null,
  beamMat = null,
  mini = null,
  miniFor = '';
const gscale = new V();
export const tool = {
  item: null,
  mode: 'place', // or 'throw': out of the barrel, fast
  size: 1,
  turn: 0,
  held: null, // {kind: 'thing' | 'op' | 'gun', ...}
  first: null, // what is waiting to be welded to something
  done: [], // for undo: functions that take one thing back
  aim: null,
  t: 0,
  n: 0,
  kick: 0,
  pick(id) {
    const it = byId.get(id);
    if (!it) return false;
    this.item = it;
    this.first = null;
    this.turn = 0;
    G.sandbox.save();
    return true;
  },
  // ---------------------------------------------------------------- where
  /** what he points at: {point, normal, thing?, op?, joint?, gun?} */
  look(max = REACH, dead = true) {
    P.forward(a);
    const o = P.eye,
      w = G.world.raycast(o, a, max, {});
    let d = w ? w.dist : max,
      R = w ? { point: w.point.clone(), normal: w.normal.clone(), thing: w.thing, part: w.part, dist: d, solid: true, surface: w.surface } : { point: o.clone().addScaledVector(a, max), normal: UP.clone(), dist: max, solid: false };
    const h = G.humans.raycast(o, a, d, { ignore: P.op, dead });
    if (h) {
      d = h.dist;
      R = { point: h.point.clone(), normal: h.normal.clone(), op: h.op, joint: h.joint, dist: d, solid: true };
    }
    // guns on the floor are thin: near the line is enough
    let best = 0.17;
    for (const g of D.arsenal.dropped) {
      b.fromArray(g.pos).sub(o);
      const k = b.dot(a);
      if (k < 0.3 || k > d + 0.25) continue;
      const l = b.addScaledVector(a, -k).length();
      if (l < best) {
        best = l;
        R = { point: new V().fromArray(g.pos), normal: UP.clone(), gun: g, dist: k, solid: true };
      }
    }
    R.dir = a.clone();
    return R;
  },
  /** where the chosen thing would stand */
  spot() {
    const it = this.item,
      L = this.look(12, false),
      B = this.box || { lo: new V(-0.2, 0, -0.2), hi: new V(0.2, 0.4, 0.2) },
      n = L.normal,
      yaw = P.yaw + (it?.turn || 0) + this.turn;
    let p = L.point.clone();
    if (it?.stick) return { p, n, L, yaw, ok: L.solid && !L.op };
    if (!L.solid) {
      const y = G.world.floorAt(p.x, p.z, p.y);
      if (Number.isFinite(y)) p.y = Math.max(y, p.y - 3);
    } else if (n.y < 0.6) {
      // against a wall or under a ceiling: that far away from it, and down to where it can stand
      const r = Math.max(B.hi.x, B.hi.z) + 0.04;
      p.addScaledVector(n, n.y < -0.6 ? 0.02 : r);
      if (n.y < -0.6) p.y -= B.hi.y;
      const y = G.world.floorAt(p.x, p.z, p.y + 0.1);
      if (Number.isFinite(y) && p.y - y < 2.6) p.y = y;
    }
    if (it?.lift) p.y += it.lift;
    p.y += 0.012;
    return { p, n, L, yaw, ok: true };
  },
  // ---------------------------------------------------------------- out it comes
  thing(it, p, yaw, vel, o = {}) {
    const k = this.size,
      turn = new Q4().setFromAxisAngle(UP, yaw),
      grow = l => l * k,
      t = T.add({
        item: it,
        parts: T.scaled(partsOf(it), it.make ? 1 : k),
        pos: [p.x, p.y, p.z],
        quat: turn.toArray(),
        vel: vel && [vel.x, vel.y, vel.z],
        ang: o.spin && [rnd() * 6 - 3, rnd() * 6 - 3, rnd() * 6 - 3],
        make: it.make,
        boom: it.boom,
        mass: it.mass && it.mass * (it.make ? 1 : k * k * k),
        bounce: it.bounce,
        grip: it.grip,
        by: P.op,
      });
    void grow;
    t.nade = it.nade;
    t.thrown = it.thrown;
    if (it.tick) t.tick = it.tick;
    if (it.armed) T.lit(t);
    return t;
  },
  async make() {
    const it = this.item,
      S = this.spot(),
      out = this.mode === 'throw';
    if (!S.ok) return this.no();
    P.forward(a);
    const dir = a.clone(),
      face = new V(P.pos.x, 0, P.pos.z);
    this.n++;
    this.kick = 1;
    eyes.jar(out ? 0.5 : 0.28);
    cam3.kick(out ? 0.02 : 0.008, 0, 0);
    G.audio.play(out ? 'launch' : 'equip', { own: true, rate: out ? 1.25 : 1.5, vol: out ? 0.7 : 0.8 });
    if (it.stick) {
      const e = G.gadgets.stickOn(it.stick, S.p, S.n, P.op);
      this.done.push(() => G.gadgets.list.includes(e) && G.gadgets.unstick(e));
      return e;
    }
    if (it.who) {
      const c0 = S.p.clone(),
        op = await people.spawn(it.who, c0, Math.atan2(-(face.x - c0.x), -(face.z - c0.z)));
      if (!op) return this.no();
      this.pop(c0.setY(c0.y + 1));
      if (out) {
        op.pos.copy(P.eye).addScaledVector(dir, 1.2);
        people.limp(op, 1);
        op.flung = G.time + 3;
        setTimeout(() => people.push(op, dir.clone().multiplyScalar(13).setY(dir.y * 13 + 2), 0), 60);
      }
      this.done.push(() => people.remove(op));
      return op;
    }
    const from = P.eye.clone().addScaledVector(dir, 0.75).setY(P.eye.y - 0.12);
    if (it.spec) {
      const g = await this.gun(it.spec, out ? from : S.p.clone().setY(S.p.y + 0.12), P.yaw + Math.PI / 2, out ? dir.clone().multiplyScalar(15).add(P.vel) : null);
      if (g) this.done.push(() => D.arsenal.dropped.includes(g) && g.remove());
      return g;
    }
    if (out) {
      const B = this.box,
        r = Math.max(B.hi.x, B.hi.z);
      from.copy(P.eye).addScaledVector(dir, 0.75 + r * 1.2);
      from.y -= B.hi.y * 0.5 + 0.1;
      const t = this.thing(it, from, S.yaw, dir.clone().multiplyScalar(19).add(P.vel).setY(dir.y * 19 + 1.4), { spin: true });
      t.thrown?.(t);
      this.done.push(() => t.remove());
      return t;
    }
    if (it.many) {
      const L = [],
        cy = Math.cos(S.yaw),
        sy = Math.sin(S.yaw),
        k = this.size;
      for (const m of it.many()) {
        const x = m.x * k,
          z = -m.z * k; // away from him
        b.set(S.p.x + cy * x + sy * z, S.p.y + m.y * k, S.p.z - sy * x + cy * z);
        if (!m.y) {
          const y = G.world.floorAt(b.x, b.z, b.y + 0.4);
          if (Number.isFinite(y) && Math.abs(y - b.y) < 0.5) b.y = y + 0.01;
        }
        L.push(this.thing(it, b, S.yaw));
      }
      this.pop(S.p);
      this.done.push(() => L.forEach(t => t.remove()));
      return L[0];
    }
    const t = this.thing(it, S.p, S.yaw);
    this.pop(t.mid());
    this.done.push(() => t.remove());
    return t;
  },
  async gun(spec, p, yaw, vel) {
    const def = await defOf(spec),
      A = D.arsenal,
      data = A.model.ready(def.id) || (await A.ready(def.id));
    if (!data) return null;
    const m = def.m,
      z0 = m.bbox[0][2],
      z1 = m.muzzle[2],
      long = z1 - z0 > 0.4,
      model = new A.model.GunModel(data);
    q.setFromEuler(new THREE.Euler(0, yaw, Math.PI / 2, 'YXZ')); // on its side
    const h = D.world.addGunBody({
        boxes: [
          { pos: [0, 0, (z0 + z1) / 2], half: [long ? 0.02 : 0.014, long ? 0.028 : 0.02, (z1 - z0) / 2] },
          { pos: m.R.p.map((v, i) => (i ? v * 0.8 : 0)), half: [0.013, 0.045, 0.02] },
        ],
        mass: def.mass || 3,
        pos: [p.x, p.y, p.z],
        quat: q.toArray(),
      }),
      { Drop } = await import('../dw/weapons/drops.js'),
      d = new Drop(def, h, model, { ammo: def.mag || def.st?.mag || 30, reserve: 0 });
    d.def.spec ||= spec;
    d.sb = true;
    G.scene.add(model.object);
    A.dropped.push(d);
    if (vel) D.world.setVel(h, [vel.x, vel.y + 1.5, vel.z], [rnd() * 8 - 4, rnd() * 8 - 4, 0]);
    if (A.dropped.length > 24) A.dropped[0].remove();
    return d;
  },
  pop(p) {
    G.lights.flash(p, [6, 3.2, 1.1], 4, 0.14);
    G.fx.sparks(p, UP, 8, 2.6, true);
  },
  no() {
    G.audio.play('dry', { own: true, rate: 1.2 });
    return null;
  },
  undo() {
    const f = this.done.pop();
    if (!f) return void G.hud.toast('Nothing left to undo', 'info');
    f();
    G.audio.play('swing', { own: true, rate: 1.5, vol: 0.6 });
  },
  // ---------------------------------------------------------------- the trigger
  trigger(tap, fire, dt) {
    if (this.held) {
      if (tap) this.hurl();
      return;
    }
    const it = this.item;
    if (!it) return;
    this.t = fire ? this.t + dt / Math.max(0.05, G.timeScale) : 0;
    const again = fire && this.t > 0.42 && !it.who && !it.stick && !it.many && !['weld', 'freeze', 'blast'].includes(it.tool);
    if (!tap && !(again && performance.now() - this.last > (it.spec ? 320 : it.tool === 'balloon' ? 260 : 130))) return;
    this.last = performance.now();
    it.tool ? this.work(it.tool) : this.make();
  },
  last: 0,
  work(k) {
    const L = this.look(k === 'blast' ? 80 : REACH),
      t = L.thing,
      o = L.op;
    this.kick = 0.7;
    eyes.jar(0.22);
    const hit = () => G.audio.play('click', { own: true, rate: 1.3 });
    if (k === 'push') return this.push();
    if (k === 'blast') {
      if (!L.solid) return this.no();
      G.audio.play('explosion', { pos: L.point });
      G.gadgets.blast(L.point.addScaledVector(L.normal, 0.25), 5, 170, { shooter: P.op, wall: 1.7, power: 1.2, id: 'strike' });
      return;
    }
    if (k === 'remove') {
      if (t) {
        this.pop(t.mid());
        t.remove();
      } else if (o) {
        this.pop(people.mid(o));
        people.remove(o);
      } else if (L.gun) L.gun.remove();
      else {
        const e = G.gadgets.list.find(e => e.pos.distanceTo(L.point) < 0.35);
        if (!e) return this.no();
        G.gadgets.unstick(e);
      }
      return hit();
    }
    if (k === 'balloon') {
      if (t) bang.balloon({ thing: t, l: c.copy(L.point).sub(b.fromArray(t.handle.pos)).applyQuaternion(q.fromArray(t.handle.quat).invert()).clone() });
      else if (o) bang.balloon({ op: o, i: people.boneOf(o, L.joint) });
      else return this.no();
      t?.wake();
      return;
    }
    if (k === 'rocket') {
      const dir = L.normal.clone().negate();
      if (t) bang.rocket({ thing: t, l: c.copy(L.point).sub(b.fromArray(t.handle.pos)).applyQuaternion(q.fromArray(t.handle.quat).invert()).clone() }, dir);
      else if (o) bang.rocket({ op: o, i: people.boneOf(o, L.joint) }, dir);
      else return this.no();
      G.audio.play('launch', { pos: L.point });
      return;
    }
    if (!t) return this.no();
    if (k === 'freeze') {
      t.hold(!t.frozen);
      G.hud.toast(t.frozen ? t.name + ' stays where it is' : t.name + ' let go', 'info');
      return hit();
    }
    if (k === 'big' || k === 'small') {
      if (t.make) return this.no();
      const s = (t.k || 1) * (k === 'big' ? 1.5 : 0.667);
      if (s > 4 || s < 0.2) return this.no();
      const H = t.handle,
        f = s / (t.k || 1),
        p = [...H.pos],
        qt = [...H.quat],
        v = [...H.vel];
      t.k = s;
      if (t.massOf) t.massOf *= f * f * f;
      p[1] += 0.03;
      t.unbody();
      t.parts = T.scaled(t.parts, f);
      t.build(p, qt, v);
      this.pop(t.mid());
      return hit();
    }
    if (k === 'weld') {
      if (!this.first || this.first.gone || this.first === t) {
        this.first = t;
        G.hud.toast(t.name + ': now point at the other one', 'info');
        return hit();
      }
      const w = T.weld(this.first, t);
      this.done.push(() => T.loosen(w));
      this.first = null;
      G.fx.sparks(L.point, L.normal, 14, 3, true);
      G.audio.play('metal', { pos: L.point });
      G.hud.toast('Welded', 'good');
    }
  },
  push() {
    P.forward(a);
    const dir = a.clone(),
      o = P.eye;
    G.audio.play('launch', { own: true, rate: 0.7, vol: 1.2 });
    cam3.kick(0.035, 0, 0.4);
    P.shake(0.35);
    const f = (p, far) => {
      b.copy(p).sub(o);
      const l = b.length(),
        k = b.dot(dir) / (l || 1);
      return l < far && k > 0.72 ? (1 - l / far) * k : 0;
    };
    for (const t of T.things) {
      const k = f(t.mid(c), 9);
      if (!k) continue;
      t.by = P.op;
      t.kick(dir.clone().multiplyScalar(clamp((k * 190) / Math.pow(t.mass, 0.55), 1, 19)).setY(dir.y * 9 + 2.4 * k), 4);
    }
    for (const m of G.ops.list) {
      if (m.isPlayer) continue;
      const k = f(people.mid(m, c), 7);
      if (!k) continue;
      people.limp(m, 0.7);
      m.flung = G.time + 2;
      people.push(m, dir.clone().multiplyScalar(6 + 9 * k).setY(2.5 + dir.y * 6), 0.3);
    }
    for (const g of D.arsenal.dropped) {
      const k = f(b.fromArray(g.pos).clone(), 8);
      if (k && g.handle?.rec) D.world.setVel(g.handle, [dir.x * 12 * k, 3 + dir.y * 9, dir.z * 12 * k], [5, 5, 5]);
    }
    G.fx.dust?.(o.clone().addScaledVector(dir, 1.2), dir, 10, [0.9, 0.9, 0.9], 0.6, 9, 0.7);
  },
  // ---------------------------------------------------------------- in mid-air
  /** the button that takes hold and lets go */
  grab() {
    if (this.held) return this.drop();
    const L = this.look(REACH);
    let h = null;
    if (L.thing) h = { kind: 'thing', t: L.thing, r: L.thing.r };
    else if (L.op) h = { kind: 'op', o: L.op, i: people.boneOf(L.op, L.joint), r: 0.5 };
    else if (L.gun) h = { kind: 'gun', g: L.gun, r: 0.3 };
    if (!h) {
      this.no();
      return false;
    }
    if (h.t?.frozen) h.t.hold(false);
    if (h.t) {
      h.t.held = true;
      h.t.wake();
      h.q = new Q4().setFromAxisAngle(UP, -P.yaw).multiply(q.fromArray(h.t.handle.quat));
      h.t.by = P.op;
    }
    h.d = clamp(L.dist, 1.1 + h.r, 1.6 + h.r * 1.4);
    h.t0 = G.time;
    h.p = new V();
    this.held = h;
    G.audio.play('gear', { own: true });
    h.hum = G.audio.loop('drone', { pos: P.eye, vol: 0.16, rate: 1.3 });
    G.emit('sandbox', { kind: 'grab' });
    return true;
  },
  let(h) {
    if (h.t) h.t.held = false;
    h.hum?.stop?.();
    this.held = null;
  },
  drop() {
    const h = this.held;
    if (!h) return;
    this.let(h);
    if (h.o) people.limp(h.o, 0.25);
  },
  hurl() {
    const h = this.held;
    if (!h) return;
    this.let(h);
    P.forward(a);
    this.kick = 1;
    eyes.jar(0.5);
    cam3.kick(0.018, 0, 0.2);
    G.audio.play('launch', { own: true, rate: 1.1, vol: 0.7 });
    if (h.t) {
      const v = clamp(27 - Math.sqrt(h.t.mass) * 0.95, 7, 26);
      if (h.t.handle) D.world.setVel(h.t.handle, [a.x * v + P.vel.x, a.y * v + 1 + P.vel.y, a.z * v + P.vel.z], [rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 4 - 2]);
      h.t.thrown?.(h.t);
      h.t.by = P.op;
    } else if (h.o) {
      people.limp(h.o, 0.9);
      h.o.flung = G.time + 3;
      people.push(h.o, b.copy(a).multiplyScalar(14).setY(a.y * 14 + 1.6), 0);
    } else if (h.g.handle?.rec) D.world.setVel(h.g.handle, [a.x * 19, a.y * 19 + 1, a.z * 19], [rnd() * 9 - 4, rnd() * 9 - 4, 3]);
    this.block = true;
  },
  reach(n) {
    if (this.held) this.held.d = clamp(this.held.d + n * 0.35, 0.9 + this.held.r * 0.8, 13);
  },
  /** once a tick of the physics */
  before(dt) {
    const h = this.held;
    if (!h) return;
    if (h.t?.gone || (h.t && !h.t.handle) || (h.o && !h.o.human) || (h.g && !h.g.handle?.rec) || !P.alive) return this.drop();
    P.forward(a);
    h.p.copy(P.eye).addScaledVector(a, h.d);
    if (h.t) {
      const H = h.t.handle,
        m = h.t.mid(b);

      c.copy(h.p).sub(m).multiplyScalar(13);
      const lim = clamp(24 - Math.sqrt(h.t.mass) * 0.7, 6, 22);
      if (c.length() > lim) c.setLength(lim);
      const k = clamp(1.05 - h.t.mass / 1400, 0.35, 1) * 0.55,
        v = H.vel;
      // turned the way it was when he took it, as seen from him
      const Q = new Q4().setFromAxisAngle(UP, P.yaw).multiply(h.q),
        e = Q.multiply(q.fromArray(H.quat).invert());
      if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w);
      const w = H.ang;
      D.world.setVel(H, [v[0] + (c.x - v[0]) * k, v[1] + (c.y - v[1]) * k, v[2] + (c.z - v[2]) * k], [w[0] + (e.x * 16 - w[0]) * 0.4, w[1] + (e.y * 16 - w[1]) * 0.4, w[2] + (e.z * 16 - w[2]) * 0.4]);
      h.at = m.clone();
      if (m.distanceTo(P.eye) > 20) this.drop();
    } else if (h.o) {
      people.limp(h.o, 0.3);
      people.haul(h.o, h.i, h.p, dt);
      h.at = people.bone(h.o, h.i, h.at || new V());
    } else {
      const H = h.g.handle;
      c.copy(h.p).sub(b.fromArray(H.pos)).multiplyScalar(13);
      if (c.length() > 20) c.setLength(20);
      h.g.t = Math.min(h.g.t, 60);
      D.world.setVel(H, [c.x, c.y, c.z], [H.ang[0] * 0.9, H.ang[1] * 0.9, H.ang[2] * 0.9]);
      h.at = b.clone();
    }
  },
  // ---------------------------------------------------------------- what is seen of it
  draw(dt, on) {
    this.kick = damp(this.kick, 0, 6, dt);
    const it = this.item;
    // ---- the shape in the air
    const show = on && it && !it.tool && !this.held && this.mode === 'place' && !G.sandbox.open && G.gun.free !== false;
    if (show && ghostFor !== it.id + this.size) this.shape(it);
    if (ghost) ghost.visible = show;
    if (show) {
      const S = this.spot(),
        g = ghost;
      g.position.copy(S.p);
      if (it.stick) {
        g.quaternion.setFromUnitVectors(c.set(0, 0, 1), S.n);
      } else g.quaternion.setFromAxisAngle(UP, S.yaw);
      g.traverse(o => o.isMesh && (o.material = S.ok ? ghostMat : badMat));
      this.aim = S;
    }
    // ---- the beam
    const h = this.held;
    if (h?.at) {
      if (!beam) {
        beamMat = holo({ a: 0.85, lines: 200, double: true });
        beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0), beamMat);
        beam.frustumCulled = false;
        beam.renderOrder = 21;
      }
      if (!beam.parent) G.scene.add(beam);
      if (!eyes.muzzle(a)) a.copy(P.eye).setY(P.eye.y - 0.15);
      b.copy(h.at).sub(a);
      const l = b.length();
      beam.position.copy(a);
      beam.quaternion.setFromUnitVectors(UP, b.divideScalar(l || 1));
      const r = 0.009 + 0.004 * Math.sin(G.time * 31);
      beam.scale.set(r, l, r);
      beam.visible = true;
      G.lights.flash(h.at, [2.6, 1.3, 0.5], 2.6, 0.05);
      h.hum?.setPos?.(h.at);
    } else if (beam) beam.visible = false;
    this.deck(it);
  },
  shape(it) {
    ghostMat ||= holo({ a: 0.62 });
    badMat ||= holo({ a: 0.5, color: '#ff3020' });
    if (ghost) {
      ghost.removeFromParent();
      ghost.traverse(o => o.isMesh && o.userData.own && o.geometry.dispose());
    }
    ghostFor = it.id + this.size;
    ghost = new THREE.Group();
    const k = this.size,
      put = (g, x = 0, y = 0, z = 0, own = true) => {
        const m = new THREE.Mesh(g, ghostMat);
        m.position.set(x, y, z);
        m.renderOrder = 20;
        m.userData.own = own;
        ghost.add(m);
        return m;
      };
    if (it.who) {
      this.box = { lo: new V(-0.3, 0, -0.3), hi: new V(0.3, 1.8, 0.3) };
      put(new THREE.SphereGeometry(0.13, 14, 10), 0, 1.65, 0);
      put(new THREE.CapsuleGeometry(0.2, 0.42, 6, 14), 0, 1.2, 0);
      for (const x of [-1, 1]) {
        put(new THREE.CapsuleGeometry(0.075, 0.7, 5, 10), x * 0.11, 0.44, 0);
        put(new THREE.CapsuleGeometry(0.055, 0.5, 5, 10), x * 0.28, 1.12, 0);
      }
    } else if (it.spec) {
      this.box = { lo: new V(-0.4, 0, -0.1), hi: new V(0.4, 0.1, 0.1) };
      const small = G.arsenal.families?.[it.spec.family]?.slot === 'secondary';
      put(new THREE.BoxGeometry(small ? 0.2 : 0.75, 0.05, 0.12), 0, 0.05, 0);
    } else if (it.mesh || it.make) {
      const m = (it.mesh || it.make)();
      m.position.set(0, 0, 0);
      m.traverse(o => o.isMesh && (o.renderOrder = 20));
      ghost.add(m);
      this.box = { lo: new V(-0.05, 0, -0.05), hi: new V(0.05, 0.1, 0.05) };
    } else {
      const P0 = T.scaled(partsOf(it), k);
      this.box = box3(P0);
      const g = T.bake(P0).geometry;
      if (it.many)
        for (const m of it.many()) put(g, m.x * k, m.y * k, -m.z * k);
      else put(g);
    }
    gscale.copy(this.box.hi).sub(this.box.lo);
    G.scene.add(ghost);
  },
  /** the little picture that turns over the gun */
  deck(it) {
    const o = deckOn;
    if (!o || !it) return;
    if (miniFor !== it.id) {
      miniFor = it.id;
      mini?.removeFromParent();
      if (mini) mini.traverse(m => m.isMesh && m.userData.own && m.geometry.dispose());
      mini = new THREE.Group();
      const add = g => {
        const m = new THREE.Mesh(g, miniMat);
        m.userData.own = true;
        mini.add(m);
        return m;
      };
      let R = 1;
      if (it.who) {
        add(new THREE.SphereGeometry(0.16, 10, 8)).position.y = 0.72;
        add(new THREE.CapsuleGeometry(0.24, 0.5, 4, 10)).position.y = 0.2;
        for (const x of [-1, 1]) add(new THREE.CapsuleGeometry(0.09, 0.6, 4, 8)).position.set(x * 0.13, -0.5, 0);
        R = 1.05;
      } else if (it.tool || it.spec) {
        add(new THREE.OctahedronGeometry(0.6));
      } else if (it.mesh || it.make) {
        const m = (it.mesh || it.make)();
        m.traverse(x => x.isMesh && (x.material = miniMat));
        mini.add(m);
        R = 0.12;
      } else {
        const P0 = partsOf(it),
          B = box3(P0),
          m = add(T.bake(P0).geometry);
        m.position.set(-(B.lo.x + B.hi.x) / 2, -(B.lo.y + B.hi.y) / 2, -(B.lo.z + B.hi.z) / 2);
        R = B.hi.distanceTo(B.lo) / 2;
      }
      mini.userData.s = 0.02 / R;
    }
    if (mini.parent !== o) o.add(mini);
    const s = mini.userData.s * (1 + this.kick * 0.35);
    mini.scale.setScalar(s);
    mini.position.set(0, 0.06, 0.052);
    mini.rotation.y = G.time * 1.3;
  },
  /** the case round the pistol. on: whether the gun in this picture is the spawn gun */
  dress(obj, on, own, mask) {
    let k = obj.userData.shell;
    if (!on) {
      if (k) k.visible = false;
      return;
    }
    miniMat ||= holo({ a: 0.95, lines: 900, color: '#ffb45a' });
    if (!k) {
      k = obj.userData.shell = shell();
      obj.add(k);
    }
    k.visible = true;
    if (own) deckOn = k;
    else k.children[0].layers.mask = mask; // seen by whoever sees the gun
  },
  hide() {
    if (ghost) ghost.visible = false;
    if (beam) beam.visible = false;
  },
  reset() {
    if (this.held) this.let(this.held);
    this.done.length = 0;
    this.first = null;
    this.hide();
    ghostFor = '';
  },
};
let deckOn = null,
  miniMat = null;

const OR = '#e8742a',
  DK = '#23262b',
  LT = '#aab1b6',
  CY = '#ffb45a';
function shell() {
  const g = new THREE.Group();
  // round the slide of the pistol: x to the left, y up, z out of the muzzle, from the grip
  g.add(
    kit('spawner', [
      [0.04, 0.034, 0.15, 0, 0.017, 0.085, OR],
      [0.036, 0.03, 0.03, 0, 0.018, -0.004, DK],
      [0.027, 0.019, 0.004, 0, 0.0195, -0.02, '#3a2411'],
      [0.021, 0.004, 0.003, 0, 0.024, -0.0225, CY, { emis: 2.4 }],
      [0.013, 0.004, 0.003, 0.004, 0.0165, -0.0225, CY, { emis: 1.4 }],
      [0.044, 0.009, 0.13, 0, 0.003, 0.085, DK],
      [0.044, 0.038, 0.014, 0, 0.017, 0.035, DK],
      [0.044, 0.038, 0.014, 0, 0.017, 0.125, DK],
      [0.042, 0.005, 0.066, 0, 0.018, 0.08, CY, { emis: 2.2 }],
      [0.046, 0.046, 0.022, 0, 0.017, 0.168, DK],
      [0.034, 0.034, 0.01, 0, 0.017, 0.182, LT],
      [0.018, 0.018, 0.008, 0, 0.017, 0.188, CY, { emis: 3.2 }],
      [0.007, 0.007, 0.05, 0.02, 0.036, 0.194, LT, { rot: [0.14, -0.1, 0] }],
      [0.007, 0.007, 0.05, -0.02, 0.036, 0.194, LT, { rot: [0.14, 0.1, 0] }],
      [0.007, 0.007, 0.05, 0, -0.006, 0.194, LT, { rot: [-0.14, 0, 0] }],
      [0.03, 0.008, 0.05, 0, 0.038, 0.07, DK],
      [0.022, 0.003, 0.034, 0, 0.0425, 0.07, CY, { emis: 2.6 }],
    ]),
  );
  // drawn round the slide of an earlier pistol, this one sits lower, further back and is a little shorter
  g.children[0].position.set(0, -0.0081, -0.0133);
  g.children[0].scale.z = 0.926;
  return g;
}
