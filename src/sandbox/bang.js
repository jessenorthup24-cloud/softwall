// What goes bang in the sandbox, and what else has a mind of its own there: drums that burn first, gas bottles that take off, a hole that swallows the
// furniture, launch pads, rockets and balloons.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { blast } from '../game/gadgets.js';
import { MODELS, kitMaterial } from '../game/boxkit.js';
import * as T from './things.js';
import * as people from './people.js';
const V = THREE.Vector3,
  rnd = Math.random,
  a = new V(),
  b = new V(),
  c = new V(),
  UP = new V(0, 1, 0);
const heard = (p, by, big) => {
  G.audio.play(big ? 'bigExplosion' : 'explosion', { pos: p, rate: big ? 1 : 0.94 + rnd() * 0.12 });
  const d = G.camera.position.distanceTo(p);
  G.player.shake(clamp((big ? 1.6 : 1) - d / (big ? 40 : 14), 0, 1));
  G.emit('noise', { pos: p, loud: 1.6, team: by?.team });
};
// ---------------------------------------------------------------- grenades: things like any other until somebody throws them
const NADE = {
  frag: { fuse: 2.2, hp: 12 },
  impact: { fuse: 0, hp: 10, touch: true },
  flash: { fuse: 1.4, hp: 14 },
  smoke: { fuse: 1.3, hp: 14 },
};
export function grenade(kind) {
  const N = NADE[kind];
  return {
    make: () => {
      const m = MODELS[kind](),
        g = new THREE.Group();
      g.add(m);
      return g;
    },
    draw: B => B.b(0, -0.06, 0, 0.07, 0.13, 0.07, '#olive', { round: 'y', solid: true, sf: 'metal', hp: 1e9 }),
    raw: true,
    lift: 0.07,
    mass: 0.5,
    bounce: 0.35,
    nade: kind,
    boom: {
      hp: N.hp,
      touch: N.touch,
      go(p, by) {
        if (kind === 'flash') return G.gadgets._flash(p, by);
        if (kind === 'smoke') return G.gadgets.puff(p);
        heard(p, by);
        if (kind === 'frag') blast(p, 5, 175, { shooter: by, wall: 1.15, id: 'frag' });
        else blast(p, 2.8, 80, { shooter: by, wall: 1.0, id: 'impact' });
      },
    },
    // out of the hand: the pin is gone
    thrown(t) {
      if (t.arm) return;
      t.arm = 'live';
      if (!N.touch) t.fuse = G.time + N.fuse;
    },
  };
}
export const DRUM = {
  hp: 45,
  fuse: [0.35, 1.3],
  lit(t) {
    T.sound('smoke', t.mid(), 0.7);
    t.tick = burn;
  },
  go(p, by) {
    heard(p, by);
    blast(p.setY(p.y + 0.2), 5.6, 210, { shooter: by, wall: 1.7, power: 1.15, id: 'drum' });
    G.fx.flash(p, 3, 0.25, [7, 3.4, 1]);
  },
};
function burn(t) {
  const p = t.mid(a);
  if (rnd() < 0.7) G.fx.sparks(p.setY(p.y + 0.45), UP, 2, 2.4, true);
  if (rnd() < 0.4) G.fx.puff(p.x, p.y, p.z, 1.2);
  G.lights.flash(p, [5, 2, 0.6], 4, 0.07);
}
export const GAS = {
  hp: 25,
  fuse: [1.7, 2.9],
  lit(t) {
    t.tick = fly;
    t.axis = new V(0, 1, 0);
    t.kick(a.set((rnd() - 0.5) * 2, 3, (rnd() - 0.5) * 2), 3);
    t.fire = G.audio.loop('drone', { pos: t.mid(), vol: 0.9, rate: 2.1 });
  },
  go(p, by) {
    heard(p, by);
    blast(p, 4.2, 150, { shooter: by, wall: 1.35, id: 'gas' });
  },
};
const q = new THREE.Quaternion();
function fly(t) {
  const H = t.handle;
  q.fromArray(H.quat);
  b.copy(t.axis).applyQuaternion(q);
  // it swings about: never quite straight
  b.x += Math.sin(G.time * 13 + t.id) * 0.16;
  b.z += Math.cos(G.time * 11 + t.id * 2) * 0.16;
  t.kick(c.copy(b).multiplyScalar(34 * G.dt), 0.5);
  t.mid(a).addScaledVector(b, -0.6);
  G.fx.sparks(a, c.copy(b).negate(), 2, 6, true);
  G.fx.puff(a.x, a.y, a.z, 0.9);
  G.lights.flash(a, [6, 3, 1], 5, 0.06);
  t.fire?.setPos?.(a);
}
export const BIG = {
  hp: 400,
  fuse: [5, 5],
  lit(t) {
    t.beep = 0;
    t.tick = x => {
      if (G.time < x.beep) return;
      const l = x.fuse - G.time;
      x.beep = G.time + clamp(l / 9, 0.08, 0.6);
      G.audio.play('beep', { pos: x.mid(), rate: 1 + (5 - l) * 0.1, vol: 1.2 });
      G.lights.flash(x.mid(a), [4, 0.4, 0.2], 4, 0.08);
    };
  },
  go(p, by) {
    heard(p, by, true);
    p.y += 0.3;
    blast(p, 13, 420, { shooter: by, wall: 5, power: 2.6, id: 'big' });
    for (let i = 0; i < 5; i++) {
      const e = i * 1.257;
      G.world.explode(c.set(p.x + Math.cos(e) * 3.4, p.y + 0.8, p.z + Math.sin(e) * 3.4), { radius: 2.4, power: 1.6, shape: 'sphere' });
    }
    G.fx.flash(p, 9, 0.4, [9, 6, 3]);
  },
};
// ---------------------------------------------------------------- the hole
const holes = [];
let holeGeo = null,
  holeMat = null;
export const HOLE = {
  hp: 30,
  fuse: [0.9, 0.9],
  go(p, by) {
    holeGeo ||= new THREE.SphereGeometry(1, 28, 18);
    holeMat ||= new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader:
        'uniform float t; varying vec3 n,v; void main(){ float f=1.-abs(dot(n,v)); float r=pow(f,3.); float w=.5+.5*sin(t*9.+f*20.); vec3 c=mix(vec3(0.),vec3(.45,.2,1.)*2.2,r)+vec3(.9,.7,1.)*pow(f,9.)*w*2.; gl_FragColor=vec4(c, mix(.97,.0,smoothstep(.82,1.,f))); }',
    });
    const m = new THREE.Mesh(holeGeo, holeMat);
    m.position.copy(p).y += 0.9;
    m.renderOrder = 30;
    m.frustumCulled = false;
    G.scene.add(m);
    holes.push({ p: m.position, m, t: 0, by, s: G.audio.loop('drone', { pos: p, vol: 1, rate: 0.45 }) });
  },
};
const PULL = 9,
  LIVE = 3.6;
/** once a tick of the physics */
export function pull(H) {
  for (const h of holes) {
    for (const t of T.things) {
      if (!t.handle || t.frozen) continue;
      t.mid(a).sub(h.p);
      const l = a.length();
      if (l > PULL || l < 0.05) continue;
      const k = (1 - l / PULL) * 62 * H;
      a.divideScalar(-l);
      b.set(-a.z, 0.1, a.x).multiplyScalar(k * 0.55).addScaledVector(a, k); // in, and round and round
      t.kick(b.addScaledVector(UP, T.GRAV * H * 0.8), 0.05);
      const v = t.handle.vel,
        s = l < 1.4 ? 0.9 : 1;
      if (s < 1) D.world.setVel(t.handle, [v[0] * s, v[1] * s, v[2] * s]);
    }
    for (const o of G.ops.list) {
      if (o.isPlayer || !o.human) continue;
      const m = people.mid(o, a).sub(h.p),
        l = m.length();
      if (l > PULL) continue;
      people.limp(o, 0.5);
      m.divideScalar(-Math.max(l, 0.1));
      b.set(-m.z, 0.1, m.x).multiplyScalar(0.5).add(m).multiplyScalar((1 - l / PULL) * 46 * H).addScaledVector(UP, T.GRAV * H * 0.85);
      people.push(o, b, l < 1.3 ? 0.93 : 1);
    }
  }
}
// ---------------------------------------------------------------- balloons and rockets, tied to things or people
const COL = ['#c4392f', '#d9a63c', '#3f7f7c', '#7f6aa3', '#e2aaa0', '#93b04c'];
const ties = [];
let bg = null,
  sg = null,
  sm = null,
  n = 0;
/** where on whom: {thing, l (own frame)} or {op, bone} */
const spot = (e, out) => {
  if (e.thing) return out.copy(e.l).applyQuaternion(q.fromArray(e.thing.handle.quat)).add(c.fromArray(e.thing.handle.pos));
  return people.bone(e.op, e.i, out);
};
function skinOf(col) {
  const g = bg.clone(),
    m = g.attributes.position.count,
    k = new THREE.Color(col),
    A = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) k.toArray(A, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(A, 3));
  g.setAttribute('emis', new THREE.BufferAttribute(new Float32Array(m).fill(0.12), 1));
  return g;
}
export function balloon(e) {
  bg ||= new THREE.SphereGeometry(0.24, 16, 12).scale(1, 1.2, 1);
  sg ||= new THREE.CylinderGeometry(0.004, 0.004, 1, 4).translate(0, 0.5, 0);
  sm ||= new THREE.MeshBasicMaterial({ color: '#cfcabd' });
  const m = new THREE.Mesh(skinOf(COL[n++ % COL.length]), kitMaterial()),
    s = new THREE.Mesh(sg, sm),
    p = spot(e, new V());
  G.scene.add(m, s);
  const t = { kind: 'balloon', ...e, m, s, p: p.clone().add(a.set((rnd() - 0.5) * 0.3, 0.7, (rnd() - 0.5) * 0.3)), v: new V(), len: 0.95 + rnd() * 0.35 };
  ties.push(t);
  G.audio.play('cloth', { pos: p, rate: 1.5 });
  return t;
}
export function rocket(e, dir) {
  const g = new THREE.Group(),
    m = MODELS.impact();
  m.scale.set(1.7, 2.6, 1.7);
  g.add(m);
  G.scene.add(g);
  const t = { kind: 'rocket', ...e, m: g, t: 6, d: dir.clone(), s: null };
  if (e.thing) t.d.applyQuaternion(q.fromArray(e.thing.handle.quat).invert());
  t.snd = G.audio.loop('drone', { pos: spot(e, new V()), vol: 0.9, rate: 1.7 });
  ties.push(t);
  return t;
}
function untie(t, pop) {
  const i = ties.indexOf(t);
  if (i < 0) return;
  ties.splice(i, 1);
  t.m.removeFromParent();
  t.s?.removeFromParent();
  t.snd?.stop?.(0.2);
  if (t.kind === 'balloon') t.m.geometry.dispose();
  if (pop) {
    G.audio.play('stick', { pos: t.p, rate: 1.7, vol: 1.3 });
    G.fx.burst('plastic', t.p, UP, { scale: 0.8 });
  }
}
const lost = t => (t.thing ? t.thing.gone || !t.thing.handle : !t.op.human);
export function tug(H) {
  for (const t of ties.slice()) {
    if (lost(t)) continue;
    if (t.kind === 'balloon') {
      // one carries about 22 kilos: a chair floats off, a man needs four
      const F = 22 * T.GRAV * Math.max(0.35, people.gravity()) * clamp(1.6 - t.p.y / 11, 0, 1); // up there the air is too thin: they stop above the roof
      if (t.thing) t.thing.push(b.set(0, F * H, 0), spot(t, a));
      else {
        const k = ties.filter(o => o.op === t.op && o.kind === 'balloon').length;
        if (k >= 3 || !t.op.alive) {
          people.limp(t.op, 0.4);
          people.at(t.op, t.i, b.set(0, F * H, 0));
        }
      }
    } else {
      b.copy(t.d);
      if (t.thing) {
        b.applyQuaternion(q.fromArray(t.thing.handle.quat));
        t.thing.push(b.multiplyScalar(clamp(t.thing.mass * 26, 60, 9000) * H), spot(t, a));
      } else {
        people.limp(t.op, 0.4);
        people.at(t.op, t.i, b.multiplyScalar(1500 * H));
      }
    }
  }
}
export function pad(t) {
  const H = t.handle,
    p = H.pos;
  if (G.time < (t.rest || 0)) return;
  let hit = false;
  const over = (x, y, z) => Math.abs(x - p[0]) < 0.62 && Math.abs(z - p[2]) < 0.62 && y > p[1] - 0.05 && y < p[1] + 0.75;
  for (const o of T.things) {
    if (o === t || !o.handle || o.held) continue;
    o.mid(a);
    if (!over(a.x, a.y - Math.min(o.r, 0.6) * 0.7, a.z)) continue;
    o.kick(b.set(0, 9.5 - Math.min(0, o.handle.vel[1]), 0), 2.5);
    hit = true;
  }
  for (const o of G.ops.list) {
    if (!over(o.pos.x, o.pos.y, o.pos.z)) continue;
    if (o.isPlayer) {
      if (!G.player.alive || G.player.fly) continue;
      G.player.vel.y = 9.2;
      G.player.grounded = false;
    } else {
      people.limp(o, 1.2);
      people.push(o, b.set(0, 9, 0), 1);
    }
    hit = true;
  }
  if (hit) {
    t.rest = G.time + 0.25;
    G.audio.play('launch', { pos: t.mid(), rate: 1.3, vol: 0.8 });
    G.fx.sparks(t.mid(a), UP, 6, 4, true);
  }
}
/** once a frame */
export function update(dt) {
  for (const h of holes.slice()) {
    h.t += dt;
    const k = h.t < 0.35 ? h.t / 0.35 : h.t > LIVE - 0.25 ? Math.max(0.02, (LIVE - h.t) / 0.25) : 1;
    h.m.scale.setScalar(0.75 * k * (1 + Math.sin(h.t * 17) * 0.03));
    holeMat.uniforms.t.value = h.t;
    if (rnd() < 0.5) G.fx.haze?.(a.copy(h.p).add(b.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5)), 0.4, 1, 0.8, [0.35, 0.2, 0.6]);
    if (h.t > LIVE) {
      holes.splice(holes.indexOf(h), 1);
      h.m.removeFromParent();
      h.s?.stop?.();
      heard(h.p, h.by);
      blast(h.p.clone(), 6, 160, { shooter: h.by, wall: 1.4, power: 1.2, id: 'hole' });
      for (const o of G.ops.list)
        if (!o.isPlayer && o.human) {
          people.mid(o, a).sub(h.p);
          if (a.length() < 4) people.push(o, a.normalize().multiplyScalar(9).setY(4), 1);
        }
    }
  }
  for (const t of ties.slice()) {
    if (lost(t)) {
      untie(t, t.kind === 'balloon');
      continue;
    }
    const p = spot(t, a);
    if (t.kind === 'balloon') {
      // it wants up, the string holds it
      t.v.y += 6 * dt;
      t.v.multiplyScalar(Math.exp(-2.2 * dt));
      t.p.addScaledVector(t.v, dt);
      b.copy(t.p).sub(p);
      const l = b.length();
      if (l > t.len) {
        t.p.copy(p).addScaledVector(b, t.len / l);
        t.v.addScaledVector(b, -Math.max(0, t.v.dot(b) / (l * l)));
      }
      for (const o of ties)
        if (o !== t && o.kind === 'balloon') {
          c.copy(t.p).sub(o.p);
          const d = c.length();
          if (d < 0.46 && d > 0.01) t.p.addScaledVector(c, ((0.46 - d) / d) * 0.5);
        }
      t.m.position.copy(t.p);
      b.copy(t.p).sub(p);
      const L = b.length();
      t.s.position.copy(p);
      t.s.scale.set(1, Math.max(0.05, L - 0.27), 1);
      t.s.quaternion.setFromUnitVectors(UP, b.normalize());
      t.m.quaternion.copy(t.s.quaternion);
    } else {
      b.copy(t.d);
      if (t.thing) b.applyQuaternion(q.fromArray(t.thing.handle.quat));
      t.m.position.copy(p).addScaledVector(b, -0.1);
      t.m.quaternion.setFromUnitVectors(UP, b);
      c.copy(b).negate();
      p.addScaledVector(b, -0.24);
      G.fx.sparks(p, c, 2, 7, true);
      G.fx.puff(p.x, p.y, p.z, 0.7);
      G.lights.flash(p, [6, 3, 1], 5, 0.06);
      t.snd?.setPos?.(p);
      if ((t.t -= dt) <= 0) untie(t);
    }
  }
}
/** a bullet passes: whose balloon does it meet */
export function shoot(from, to) {
  b.copy(to).sub(from);
  const L = b.length();
  if (L < 0.01) return;
  b.divideScalar(L);
  for (const t of ties.slice()) {
    if (t.kind !== 'balloon') continue;
    a.copy(t.p).sub(from);
    const k = clamp(a.dot(b), 0, L);
    if (a.addScaledVector(b, -k).lengthSq() < 0.075) untie(t, true);
  }
}
export const free = e => {
  for (const t of ties.slice()) if ((e.thing && t.thing === e.thing) || (e.op && t.op === e.op)) untie(t);
};
export const busy = () => holes.length > 0 || ties.length > 0;
export function clear() {
  for (const t of ties.slice()) untie(t);
  for (const h of holes) {
    h.m.removeFromParent();
    h.s?.stop?.();
  }
  holes.length = 0;
}
