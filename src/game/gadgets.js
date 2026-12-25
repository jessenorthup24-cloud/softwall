import * as THREE from 'three';
import { G, clamp, damp, lerp, standing } from '../core/ctx.js';
import { MODELS } from './boxkit.js';
import { player as P } from './player.js';
import { glowMaterial } from '../core/materials.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  c = new V(),
  Z = new V(0, 0, 1),
  UP = new V(0, 1, 0),
  Q = new THREE.Quaternion();
export const defs = {
  breach: {
    id: 'breach',
    name: 'Breach Charge',
    side: 'attack',
    count: 3,
    use: 'place',
    desc: 'Sticks to anything. Opens walls, floors, roofs and barricades. Steel takes two.',
  },
  hard: {
    id: 'hard',
    name: 'Thermal Charge',
    side: 'attack',
    count: 2,
    use: 'place',
    hard: true,
    desc: 'Burns through reinforced steel in one go, and anything softer.',
  },
  frag: {
    id: 'frag',
    name: 'Frag Grenade',
    side: 'attack',
    count: 2,
    use: 'throw',
    fuse: 2.1,
    desc: 'Lethal in a room. Chews up walls and furniture.',
  },
  flash: { id: 'flash', name: 'Flashbang', side: 'attack', count: 3, use: 'throw', fuse: 1.4, desc: 'Blinds and deafens anyone looking at it.' },
  smoke: {
    id: 'smoke',
    name: 'Smoke Grenade',
    side: 'attack',
    count: 2,
    use: 'throw',
    fuse: 1.3,
    desc: 'Blocks sight for 11 seconds. Cover for a plant.',
  },
  c4: {
    id: 'c4',
    name: 'Remote Charge',
    side: 'defend',
    count: 2,
    use: 'throw',
    sticky: true,
    desc: 'Throw it, wait, detonate. Works through floors.',
  },
  mine: { id: 'mine', name: 'Trip Mine', side: 'defend', count: 3, use: 'place', desc: 'A laser across a doorway. Attackers trip it.' },
  impact: {
    id: 'impact',
    name: 'Impact Grenade',
    side: 'defend',
    count: 3,
    use: 'throw',
    desc: 'Explodes on contact. Makes instant rotation holes.',
  },
  wire: { id: 'wire', name: 'Barbed Wire', side: 'defend', count: 3, use: 'floor', desc: 'Slows attackers and makes them loud.' },
};
const GL = { name: '40 mm Grenade', fuse: 5 };
const list = [],
  proj = [],
  smokes = [],
  later = [];
let latch = false,
  hold = null,
  laserMat = null,
  droneMesh = null,
  stepT = 0;
const after = (t, fn) => later.push({ t: G.time + t, fn });
const teamOf = o => o?.team;
function orient(m, pos, n) {
  m.position.copy(pos);
  m.quaternion.setFromUnitVectors(Z, n);
  if (Math.abs(n.y) > 0.7) m.quaternion.setFromAxisAngle(a.set(1, 0, 0), n.y > 0 ? -Math.PI / 2 : Math.PI / 2);
}
function add(kind, pos, n, team, owner, model) {
  const m = MODELS[model || kind]();
  orient(m, pos, n);
  m.position.addScaledVector(n, 0.025);
  G.scene.add(m);
  const e = { kind, pos: m.position.clone(), normal: n.clone(), team, owner, hp: 1, mesh: m, t: G.time, alive: true };
  list.push(e);
  return e;
}
function kill(e, boom) {
  if (!e.alive) return;
  e.alive = false;
  e.mesh?.removeFromParent();
  e.laser?.removeFromParent();
  const i = list.indexOf(e);
  if (i >= 0) list.splice(i, 1);
  if (boom) return;
  G.fx.burst('electronics', e.pos, e.normal || c.set(0, 1, 0), { scale: 0.7 });
  G.audio.play('gadgetBreak', { pos: e.pos });
}

export function blast(pos, radius, dmg, { shooter, wall = radius * 0.4, power = 1, team, id = 'frag' } = {}) {
  G.world.explode(pos, { radius: wall, power, shape: 'sphere' });
  for (const o of G.ops.list) {
    if (!o.alive) continue;
    a.copy(o.pos);
    a.y += o.downed ? 0.3 : o.crouch > 0.5 ? 0.6 : 1;
    const d = a.distanceTo(pos);
    if (d > radius) continue;
    const open = G.world.los(pos, a) ? 1 : 0.22 * (G.world.openness?.(pos, a) ?? 0.5) + 0.06;
    const k = clamp(1.15 - d / radius, 0, 1) * open;
    if (k <= 0.02) continue;
    b.copy(a).sub(pos).normalize();
    b.y += 0.35;
    const same = shooter && teamOf(o) === teamOf(shooter) && o !== shooter;
    G.ops.damage(o, {
      amount: dmg * k * (same ? 0.35 : 1),
      zone: 'torso',
      dir: b.clone(),
      point: a.clone(),
      shooter,
      stats: { name: defs[id]?.name || (id === 'gl' ? GL.name : 'Explosion'), gadget: id },
      blast: true,
    });
  }
}
function flashAt(pos, shooter) {
  G.lights.flash(pos, [40, 42, 46], 14, 0.16, 3);
  G.fx.burst('spark', pos, c.set(0, 1, 0), { scale: 2 });
  G.audio.play('flashbang', { pos });
  G.emit('noise', { pos, loud: 1.4, team: shooter?.team });
  for (const o of G.ops.list) {
    if (!o.alive) continue;
    const d = o.eye.distanceTo(pos);
    if (d > 13) continue;
    // it lies on the floor, behind a table leg or the edge of a carpet: the light goes up from there and finds him over all of that
    const lit = [0.05, 0.35, 0.8].some(h => G.world.los(a.copy(pos).setY(pos.y + h), o.eye)),
      near = lit ? 1 : d < 5 && Math.abs(o.eye.y - pos.y) < 2.4 ? (G.world.openness?.(pos, o.eye) ?? 0) * 0.45 : 0; // round a corner: what the walls give back
    if (near < 0.08) continue;
    b.copy(pos).sub(o.eye).normalize();
    const y = o.aimY ?? o.yaw,
      face = Math.hypot(b.x, b.z) < 0.35 ? 0.5 : (-b.x * Math.sin(y) - b.z * Math.cos(y)) / Math.hypot(b.x, b.z), // 1: he looks at it, -1: his back is to it
      eyes = face > 0.35 ? 1 : 0.22 + 0.78 * clamp((face + 0.35) / 0.7, 0, 1),
      k = clamp(1.35 - d / 12, 0.2, 1) * near * eyes * (G.gadgets.smokeBlocks?.(pos, o.eye) ? 0.4 : 1);
    if (o.isPlayer && shooter && !shooter.isPlayer && shooter.team === o.team) {
      P.flashed = Math.max(P.flashed, 0.35 * k);
      P.flashMax = 3;
    } else if (o.isPlayer) {
      P.flashed = Math.max(P.flashed, 3.6 * k);
      P.flashMax = P.flashed;
      G.emit('flashed', { amount: k });
    } else if (!shooter || o.team !== shooter.team) G.ops.stun?.(o, 0.5 + 3.8 * k, 'flash');
  }
}
function detonate(e) {
  if (!e.alive) return;
  const own = e.owner?.isPlayer,
    pos = e.pos.clone(),
    n = e.normal.clone();
  kill(e, true);
  if (e.kind === 'breach' || e.kind === 'hard') {
    const floor = Math.abs(n.y) > 0.7;
    G.world.explode(pos, {
      shape: 'breach',
      target: e.target || null,
      panel: e.panel,
      u: e.u,
      v: e.v,
      w: floor ? 1.25 : 1.2,
      h: floor ? 1.25 : 2.15,
      radius: 2.2,
      power: 1.3,
      dir: n.clone().negate(),
      hard: e.kind === 'hard',
    });
    G.audio.play('breach', { pos, own });
    for (const o of G.ops.list) {
      if (!o.alive) continue;
      a.copy(o.pos);
      a.y += 1;
      const d = a.distanceTo(pos);
      if (d > 5) continue;
      const behind = (a.x - pos.x) * n.x + (a.y - pos.y) * n.y + (a.z - pos.z) * n.z < 0;
      const k = clamp(1 - d / (behind ? 3.2 : 1.7), 0, 1);
      if (k > 0)
        G.ops.damage(o, {
          amount: 130 * k * (e.owner && o.team === e.owner.team ? 0.4 : 1),
          zone: 'torso',
          dir: b.copy(n).negate().clone(),
          point: a.clone(),
          shooter: e.owner,
          stats: { name: defs[e.kind].name, gadget: e.kind },
          blast: true,
        });
      if (o.alive && behind && o.team !== e.team) {
        if (o.isPlayer) P.stunned = Math.max(P.stunned, 1.1);
        else G.ops.stun?.(o, 1.6, 'blast');
      }
    }
    if (own) {
      G.match.stats.breaches++;
    }
  } else if (e.kind === 'c4') {
    G.audio.play('explosion', { pos, own });
    blast(pos, 4.4, 190, { shooter: e.owner, wall: 1.7, power: 1.2, id: 'c4' });
  } else if (e.kind === 'mine') {
    G.audio.play('explosion', { pos, own });
    blast(pos, 3.4, 125, { shooter: e.owner, wall: 0.8, id: 'mine' });
  }
}
function throwIt(kind, from, vel, owner) {
  const m = MODELS[kind === 'gl' ? 'impact' : kind]();
  m.position.copy(from);
  G.scene.add(m);
  proj.push({ kind, pos: from.clone(), vel: vel.clone(), mesh: m, owner, t: 0, spin: 9 + Math.random() * 8, bounces: 0, rest: false });
  G.audio.play('throw', { pos: from, own: owner?.isPlayer });
}
function burst(p) {
  const { pos, owner } = p;
  if (p.kind === 'frag') {
    G.audio.play('explosion', { pos, own: owner?.isPlayer });
    blast(pos, 5, 175, { shooter: owner, wall: 1.15, id: 'frag' });
  } else if (p.kind === 'gl') {
    G.audio.play('explosion', { pos, own: owner?.isPlayer, rate: 1.1 });
    blast(pos, 3.6, 135, { shooter: owner, wall: 1.05, id: 'gl' });
  } else if (p.kind === 'impact') {
    G.audio.play('explosion', { pos, own: owner?.isPlayer, rate: 1.2 });
    blast(pos, 2.6, 65, { shooter: owner, wall: 1.0, id: 'impact' });
  } else if (p.kind === 'flash') flashAt(pos, owner);
  else if (p.kind === 'smoke') {
    const h = G.fx.smoke(pos, 3.1, 11.5);
    smokes.push({ pos: pos.clone(), r: 2.7, t: 0, dur: 11, h });
    G.audio.play('smoke', { pos });
  }
}
// the same flight without a grenade: where will it lie when it goes off?
const dv = new V();
function fly(p, v, time) {
  for (let t = 0, dt = 1 / 30; t < time; t += dt) {
    v.y -= 11 * dt;
    let left = dt;
    for (let k = 0; k < 2 && left > 1e-4; k++) {
      const sp = v.length();
      if (sp < 0.05) return p;
      dv.copy(v).divideScalar(sp);
      const h = G.world.raycast(p, dv, sp * left + 0.05, { ignoreGlass: true });
      if (!h || h.dist > sp * left + 0.05) {
        p.addScaledVector(v, left);
        break;
      }
      p.copy(h.point).addScaledVector(h.normal, 0.045);
      left *= clamp(1 - h.dist / (sp * left + 0.001), 0, 0.9);
      v.addScaledVector(h.normal, -1.42 * v.dot(h.normal)).multiplyScalar(0.66);
      if (h.normal.y > 0.7 && v.length() < 0.5) return p;
    }
  }
  return p;
}
const AX = new V(1, 0.3, 0).normalize();
function updateProj(dt) {
  for (let i = proj.length - 1; i >= 0; i--) {
    const p = proj[i];
    p.t += dt;
    const D = defs[p.kind] || GL;
    if (!p.rest) {
      p.vel.y -= 11 * (G.grav ?? 1) * dt;
      let left = dt;
      for (let k = 0; k < 3 && left > 1e-4; k++) {
        const sp = p.vel.length();
        if (sp < 1e-3) break;
        a.copy(p.vel).divideScalar(sp);
        const h = G.world.raycast(p.pos, a, sp * left + 0.05, { ignoreGlass: false });
        if (!h || h.dist > sp * left + 0.05) {
          p.pos.addScaledVector(p.vel, left);
          break;
        }
        if (h.kind === 'glass') {
          G.world.impact(h, { dir: a, energy: 1, damage: 60, caliber: 3 });
          continue;
        }
        p.pos.copy(h.point).addScaledVector(h.normal, 0.045);
        left *= clamp(1 - h.dist / (sp * left + 0.001), 0, 0.9);
        if (p.kind === 'impact' || p.kind === 'gl') {
          p.t = 99;
          break;
        }
        if (D.sticky) {
          const e = add('c4', p.pos, h.normal, p.owner.team, p.owner);
          orient(e.mesh, p.pos, h.normal);
          e.mesh.rotateX(Math.PI / 2);
          p.mesh.removeFromParent();
          proj.splice(i, 1);
          G.audio.play('stick', { pos: p.pos });
          p.done = true;
          break;
        }
        const vn = p.vel.dot(h.normal);
        p.vel.addScaledVector(h.normal, -1.42 * vn).multiplyScalar(0.66);
        p.bounces++;
        p.spin *= 0.6;
        if (Math.abs(vn) > 0.7) {
          G.audio.play('grenadeBounce', { pos: p.pos, vol: clamp(Math.abs(vn) / 6, 0.15, 1) });
          G.emit('noise', { pos: p.pos, loud: 0.3, team: p.owner?.team });
        }
        if (h.normal.y > 0.7 && p.vel.length() < 0.5) p.rest = true;
      }
    }
    if (p.done) continue;
    p.mesh.position.copy(p.pos);
    if (!p.rest) p.mesh.rotateOnAxis(AX, p.spin * dt);
    if (p.t > (D.fuse ?? 5)) {
      p.mesh.removeFromParent();
      proj.splice(i, 1);
      burst(p);
    } else if (p.rest && G.world.floorAt) {
      const f = G.world.floorAt(p.pos.x, p.pos.z, p.pos.y + 0.2);
      if (f < p.pos.y - 0.15) p.rest = false;
    }
  }
}
// ---- drone
const drone = { pos: new V(), vel: new V(), eye: new V(), yaw: 0, pitch: 0, out: false, left: 2, mesh: null, tilt: 0, loop: null };
function deployDrone(pos, yaw) {
  if (drone.left <= 0) return false;
  drone.left--;
  drone.out = true;
  drone.pos.copy(pos);
  drone.vel.set(0, 0, 0);
  drone.yaw = yaw;
  drone.pitch = 0;
  drone.mesh ||= MODELS.drone();
  G.scene.add(drone.mesh);
  return true;
}
function droneView(on) {
  if (on && !drone.out) {
    a.copy(P.pos).addScaledVector(b.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), 0.5);
    a.y += 0.2;
    if (!deployDrone(a, P.yaw)) {
      G.hud.toast('No drones left', 'warn');
      return;
    }
  }
  P.view = on ? 'drone' : 'player';
  gadgets.droneActive = on;
  G.gun.hide?.(on);
  drone.mesh.visible = !on;
  if (on) drone.loop ||= G.audio.loop?.('drone', { pos: drone.pos, vol: 0.25 });
  else {
    drone.loop?.stop?.();
    drone.loop = null;
  }
  G.emit('droneView', { on });
}
function killDrone() {
  if (!drone.out) return;
  G.fx.burst('electronics', drone.pos, c.set(0, 1, 0), { scale: 1 });
  G.audio.play('gadgetBreak', { pos: drone.pos });
  drone.out = false;
  drone.mesh?.removeFromParent();
  if (P.view === 'drone') {
    droneView2Off();
    G.hud.toast('Drone destroyed', 'bad');
  }
}
function droneView2Off() {
  G.gun.playAction?.('drone', 0.4);
  P.view = 'player';
  gadgets.droneActive = false;
  G.gun.hide?.(false);
  drone.loop?.stop?.();
  drone.loop = null;
  G.emit('droneView', { on: false });
}
function updateDrone(dt) {
  if (!drone.out) return;
  const I = G.input,
    drive = P.view === 'drone' && P.alive;
  let mx = 0,
    my = 0;
  if (drive) {
    const [lx, ly] = P.readLook(1.1);
    drone.yaw += lx;
    drone.pitch = clamp(drone.pitch + ly, -0.7, 0.9);
    mx = I.move.x;
    my = I.move.y;
    if (I.pressed('jump') && drone.grounded) drone.vel.y = 4.4;
  }
  const f = a.set(-Math.sin(drone.yaw), 0, -Math.cos(drone.yaw)),
    sp = 3.6;
  const wx = (f.x * my - f.z * mx) * sp,
    wz = (f.z * my + f.x * mx) * sp;
  drone.vel.x = damp(drone.vel.x, wx, 7, dt);
  drone.vel.z = damp(drone.vel.z, wz, 7, dt);
  drone.vel.y -= 12 * dt;
  const r = G.world.moveCapsule(drone.pos, 0.11, 0.24, drone.vel, dt, { step: 0.2 });
  drone.grounded = r.grounded;
  if (r.grounded && drone.vel.y < 0) drone.vel.y = -0.3;
  drone.mesh.position.copy(drone.pos);
  drone.mesh.rotation.y = drone.yaw;
  drone.loop?.setVol?.(0.1 + 0.25 * Math.min(1, Math.hypot(drone.vel.x, drone.vel.z) / 3));
  if (drive) {
    drone.eye.copy(drone.pos);
    drone.eye.y += 0.13;
    drone.eye.addScaledVector(f, 0.05);
    const sp2 = Math.hypot(drone.vel.x, drone.vel.z);
    drone.tilt = damp(drone.tilt, -mx * 0.05, 8, dt);
    P.applyCamera(dt, drone.eye, drone.yaw, drone.pitch + Math.sin(G.time * 34) * 0.0016 * sp2, drone.tilt);
    for (const o of G.ops.list)
      if (o.alive && o.team !== P.op?.team) {
        b.copy(o.pos);
        b.y += 1.1;
        b.sub(drone.eye);
        const d = b.length();
        if (d > 18) continue;
        b.divideScalar(d);
        a.set(0, 0, -1).applyQuaternion(G.camera.quaternion);
        if (b.dot(a) > 0.86 && G.world.los(drone.eye, c.copy(o.pos).setY(o.pos.y + 1.1))) {
          if (!(o.spotted > G.time)) G.emit('spotted', { op: o });
          o.spotted = G.time + 5;
        }
      }
  }
}
// ---- timed player actions (reinforce, barricade, place, plant, defuse)
function startHold(kind, dur, text, done, { tick, anim = 'place', move } = {}) {
  hold = { kind, dur, t: 0, text, done, tick, press: true };
  P.busy = move ? null : kind;
  G.gun.playAction?.(anim, dur);
  return hold;
}
function cancelHold() {
  if (!hold) return;
  const h = hold;
  hold = null;
  P.busy = null;
  G.gun.playAction?.(null, 0);
  h.cancel?.();
}
function mineSlot(id) {
  return gadgets.slots.find(s => s.id === id);
}
function playerPlace(slot) {
  const D = defs[slot.id];
  P.forward(a);
  const reach = a.y < -0.5 || a.y > 0.5 ? 3.4 : 2.4,
    T =
      D.id === 'mine' || !G.world.chargeTarget
        ? G.world.aimTarget(P.eye, a, reach)
        : G.world.raycast(P.eye, a, reach + 0.3, {})
          ? G.world.chargeTarget(P.eye, a, reach + 0.3)
          : null;
  if (D.use === 'floor') {
    P.forward(a);
    a.y = 0;
    a.normalize();
    b.copy(P.pos).addScaledVector(a, 1.1);
    const y = G.world.floorAt(b.x, b.z, P.pos.y + 0.6);
    if (!isFinite(y) || Math.abs(y - P.pos.y) > 0.5) return G.hud.toast('No floor there', 'warn');
    const pos = b.clone().setY(y),
      yaw = P.yaw;
    startHold('place', 0.9, 'Deploying ' + D.name, () => {
      slot.count--;
      const e = add('wire', pos, new V(0, 0, 1), P.op.team, P.op);
      e.mesh.position.copy(pos);
      e.pos.copy(pos);
      e.pos.y += 0.2;
      e.mesh.quaternion.setFromAxisAngle(new V(0, 1, 0), yaw);
      G.audio.play('wire', { pos });
    });
    return;
  }
  if (!T) return G.hud.toast(D.id === 'mine' ? 'Aim at a wall or door frame' : 'Get closer to a surface', 'warn');
  const n = T.normal.clone(),
    t = { ...T, point: T.point.clone(), normal: n };
  let pos = t.point.clone();
  if (D.id === 'mine') {
    startHold(
      'place',
      0.8,
      'Placing ' + D.name,
      () => {
        slot.count--;
        const e = add('mine', pos, n, P.op.team, P.op);
        G.audio.play('stick', { pos, own: true });
        arm(e);
      },
      { anim: 'place' },
    );
    return;
  }
  const flat = T.flat || (Math.abs(n.y) > 0.7 ? 'floor' : 'wall'),
    up = Math.abs(n.y) > 0.7,
    w = T.w || 0.9,
    h = T.h || 1.9;
  // the world already clamps the charge onto the surface
  startHold(
    'place',
    1.05,
    'Placing ' + D.name,
    () => {
      slot.count--;
      const e = add(D.id, pos, n, P.op.team, P.op, up ? 'hatchcharge' : D.id);
      if (up) {
        e.mesh.quaternion.setFromUnitVectors(UP, n);
        e.mesh.scale.set(clamp(w / 1.1, 0.25, 1), 1, clamp(h / 1.1, 0.25, 1));
      } else e.mesh.scale.set(clamp(w / 0.9, 0.22, 1), clamp(h / 1.9, 0.18, 1), 1);
      e.panel = t.panel;
      e.target = t;
      e.pop = 0;
      G.audio.play('stick', { pos, own: true });
      G.audio.play('chargeBeep', { pos, own: true, vol: 0.5 });
      P.shake(0.06);
    },
    { anim: 'place' },
  );
}
function arm(e) {
  laserMat ||= glowMaterial({ color: 0xff2a18, fragAlbedo: 'alb.rgb*=2.2; alb.a*=.55;' });
  const h = G.world.raycast(a.copy(e.pos).addScaledVector(e.normal, 0.08), e.normal, 3.4, {});
  e.len = h ? h.dist : 3.4;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 1).translate(0, 0, 0.5), laserMat);
  m.scale.z = e.len;
  m.position.copy(e.pos);
  m.quaternion.setFromUnitVectors(Z, e.normal);
  G.scene.add(m);
  e.laser = m;
  e.armAt = G.time + 1;
}
function interactions(dt) {
  const I = G.input,
    M = G.match,
    act = I.held.action && !latch;
  if (!I.held.action) latch = false;
  G.prompt = null; // after finishing a hold the button must be released before the next one
  if (!P.alive || P.view !== 'player' || P.safe || !(M.phase === 'prep' || M.phase === 'action')) {
    cancelHold();
    return;
  }
  if (hold) {
    const h = hold;
    h.t += dt;
    if (h.need && !I.held.action) {
      cancelHold();
      return;
    }
    if (h.tick && h.tick(dt) === false) {
      cancelHold();
      return;
    }
    G.prompt = { text: h.text, progress: clamp(h.t / h.dur, 0, 1) };
    if (h.t >= h.dur) {
      hold = null;
      P.busy = null;
      latch = !!h.need;
      h.done();
    }
    return;
  }
  const dq = G.downed?.prompt?.(); // down: only "give up". Standing beside a teammate who is: pick him up
  if (dq) {
    if (!dq.text) return;
    G.prompt = { text: dq.text, progress: null, kind: dq.kind };
    if (act) {
      startHold(dq.kind, dq.dur, dq.busy, dq.done, dq);
      hold.need = true;
    }
    return;
  }
  const side = P.op?.team,
    near = (p, d) => Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < d && Math.abs(p.y - P.pos.y) < 1.2;
  const begin = (kind, dur, text, done, o) => {
    startHold(kind, dur, text, done, o);
    hold.need = true;
  };
  if (side === 'defend' && M.plant.state === 'planted' && near(M.plant.pos, 1.7)) {
    G.prompt = { text: 'Hold to disarm', progress: null, kind: 'defuse' };
    if (act) begin('defuse', 6, 'Disarming', () => M.defuse(P.op), { anim: 'plant', tick: () => M.plant.state === 'planted' });
    return;
  }
  const rq = G.job?.prompt?.(); // the hostage: cut loose, told to wait, told to come. Or the bomb of the Huntdown
  if (rq) {
    G.prompt = { text: rq.text, progress: null, kind: rq.kind };
    if (act && !rq.block) begin(rq.kind, rq.dur, rq.busy, rq.done, rq);
    return;
  }
  if (side === 'attack' && M.phase === 'action' && M.plant.state === 'none' && M.site && !G.job) {
    for (const q of M.site.plant)
      if (near({ x: q[0], y: q[1], z: q[2] }, 1.9)) {
        G.prompt = { text: 'Hold to plant', progress: null, kind: 'plant' };
        if (act) {
          begin('plant', 5, 'Planting', () => M.setPlant(P.op, q), { anim: 'plant' });
          M.plant.by = P.op;
        }
        return;
      }
  }
  const pk = G.pickups?.near();
  G.pickups && (G.pickups.busy = null);
  if (pk) {
    P.forward(a);
    b.copy(pk.e.pos).sub(P.eye).normalize();
    if (a.dot(b) > 0.55) {
      G.prompt = { text: pk.text, progress: null, kind: pk.e.kind };
      if (act) {
        begin(
          pk.e.kind,
          pk.dur,
          pk.busy,
          () => {
            G.pickups.busy = null;
            G.pickups.take(pk.e);
          },
          {
            anim: pk.e.kind === 'medkit' ? 'heal' : pk.e.kind === 'plate' ? 'plate' : 'resupply',
            tick: () => {
              G.pickups.busy = pk.e;
              return true;
            },
          },
        );
        hold.cancel = () => {
          G.pickups.busy = null;
        };
      }
      return;
    }
  }
  const gd = G.gun.near?.();
  if (gd) {
    G.prompt = { text: 'Hold to take ' + gd.def.name, progress: null, kind: 'ammo' };
    if (act) begin('take', 0.45, 'Taking it', () => G.gun.pick(gd), { anim: 'resupply' });
    return;
  }
  P.forward(a);
  const T = G.world.aimTarget(P.eye, a, 2.1);
  if (T) {
    const oid = T.opening?.id ?? T.opening,
      pid = T.panel?.id ?? T.panel,
      hatch = T.type === 'hatch',
      at = T.point.clone();
    if (side === 'defend' && T.canReinforce && M.reinforcements > 0) {
      G.prompt = { text: `Hold to reinforce (${M.reinforcements})`, progress: null, kind: 'reinforce' };
      if (act)
        begin(
          'reinforce',
          2.4,
          'Reinforcing',
          () => {
            if (G.world.reinforce(hatch ? { hatch: oid, panel: pid } : pid, P.pos)) {
              M.reinforcements--;
              G.audio.play('reinforce', { pos: at, own: true });
            }
          },
          { anim: 'hammer', tick: hammerTick },
        );
      return;
    }
    if (T.barricaded) {
      G.prompt = { text: 'Hold to tear down', progress: null, kind: 'barricade' };
      if (act)
        begin(
          'tear',
          TEAR,
          'Tearing down',
          () => {
            G.world.removeBarricade?.(oid);
            // by hand it is heard next door, not all over the house. A blow with the gun is (src/tps/gun.js)
            G.emit('noise', { pos: P.pos, loud: P.crouch > 0.5 ? 0.25 : 0.4, team: side });
          },
          { anim: 'rip' },
        );
      return;
    }
    if (side === 'defend' && T.canBarricade) {
      G.prompt = { text: 'Hold to barricade', progress: null, kind: 'barricade' };
      if (act)
        begin(
          'barricade',
          1.5,
          'Barricading',
          () => {
            G.world.barricade(oid, P.pos);
          },
          { anim: 'hammer', tick: hammerTick },
        );
      return;
    }
  }
  if (P.canVault) {
    G.prompt = { text: 'Vault', progress: null, kind: 'vault' };
    if (I.pressed('action')) I.queueJump = true;
  }
}
const TEAR = 0.9; // seconds to pull the boards off a door or window
let hamT = 0;
function hammerTick(dt) {
  hamT += dt;
  if (hamT > 0.42) {
    hamT = 0;
    G.audio.play('hammer', { pos: P.eye, own: true });
    P.shake(0.12);
    G.emit('noise', { pos: P.pos, loud: 0.6, team: P.op?.team });
  }
  return true;
}

let pvT = 0;
// one line under the crosshair telling what the charge in hand would do here
function previewLine() {
  if (G.frame % 6) return;
  const s = gadgets.slots[gadgets.active];
  gadgets.preview = null;
  if (
    !s ||
    !s.count ||
    s.armed ||
    !(s.id === 'breach' || s.id === 'hard') ||
    !standing(P) ||
    P.safe ||
    P.busy ||
    P.view !== 'player' ||
    P.ads > 0.3 ||
    P.sprint ||
    G.match.phase !== 'action' ||
    !G.world.chargeTarget
  )
    return;
  P.forward(a);
  const far = a.y < -0.5 || a.y > 0.5 ? 3.2 : 1.9;
  if (!G.world.raycast(P.eye, a, far, {})) return;
  const t = G.world.chargeTarget(P.eye, a, far + 0.2);
  if (!t) return;
  gadgets.preview = t.reinforced
    ? s.id === 'hard'
      ? { text: 'Cuts through the steel', tone: 'good' }
      : t.dented
        ? { text: 'Buckled steel, one more opens it', tone: 'good' }
        : { text: 'Steel: takes two of these', tone: 'warn' }
    : t.breaks === 'scorch'
      ? { text: 'Too thick to open, still blasts', tone: 'warn' }
      : t.flat === 'prop'
        ? { text: 'Blows this to pieces', tone: 'good' }
        : t.flat === 'floor'
          ? { text: 'Opens a drop to the room below', tone: 'good' }
          : t.flat === 'ceiling'
            ? { text: 'Opens the ceiling', tone: 'good' }
            : { text: 'Opens a doorway', tone: 'good' };
}
const THROWS = { frag: 1, flash: 1, smoke: 1, impact: 1, c4: 1 };
let aimT = 0;
export const gadgets = {
  defs,
  _flash: flashAt, // for tests and the sandbox
  /** a smoke grenade that goes off here */
  puff(p) {
    burst({ kind: 'smoke', pos: p.clone() });
  },
  /** set off everything of his that is waiting for it */
  setOff(op) {
    const L = list.filter(e => e.owner === op && (e.kind === 'c4' || e.kind === 'breach' || e.kind === 'hard'));
    L.forEach((e, i) => after(0.05 + i * 0.12, () => detonate(e)));
    return L.length;
  },
  blast,
  unstick: e => kill(e, true),
  /** one of these on a wall or the floor, his from the start (src/sandbox) */
  stickOn(kind, pos, n, op) {
    const e = add(kind, pos, n, op.team, op);
    if (kind === 'c4') e.mesh.rotateX(Math.PI / 2);
    if (kind === 'mine') arm(e);
    G.audio.play('stick', { pos });
    return e;
  },
  /** the gadget in use is one to throw, and he could throw it now */
  throwable() {
    const s = this.slots[this.active];
    return !!s && !!THROWS[s.id] && s.count > 0 && !s.armed && standing(P) && !P.busy && !P.safe && !hold && P.view === 'player' ? s.id : null;
  },
  preview: null,
  slots: [],
  active: 0,
  droneActive: false,
  list,
  drone,
  smokes,
  projectiles: proj,
  setSlots(ids, side) {
    this.slots = ids
      .filter(i => defs[i] && defs[i].side === side)
      .map(i => ({ id: i, name: defs[i].name, count: defs[i].count, max: defs[i].count, armed: false, label: '' }));
    this.active = 0;
  },
  // what of this kind has left the hand this round: thrown, or stuck somewhere
  used(id) {
    const s = this.slots.find(q => q.id === id);
    return !!s && (s.count < s.max || list.some(e => e.owner === P.op && e.kind === id));
  },
  // another kit in the first 20 seconds. A kind that was already used keeps its slot and its count, so nothing is refunded or doubled
  swapSlots(ids, side) {
    const keep = this.slots.filter(s => this.used(s.id)),
      want = ids.filter(i => defs[i]?.side === side && !keep.some(s => s.id === i)).slice(0, Math.max(0, 2 - keep.length)),
      old = this.slots;
    this.slots = [...keep, ...want.map(i => old.find(s => s.id === i) || { id: i, name: defs[i].name, count: defs[i].count, max: defs[i].count, armed: false, label: '' })];
    this.slots.sort((x, y) => (ids.indexOf(x.id) + 9) % 9 - (ids.indexOf(y.id) + 9) % 9);
    this.active = 0;
    return this.slots.map(s => s.id);
  },
  giveBot(op) {
    const at = op.team === 'attack',
      r = Math.random;
    // the player's own attackers share out a proper kit: a charge for everyone, and some of every grenade
    if (at && G.match.side === 'attack')
      op.gear = {
        ...[
          { breach: 2, frag: 0, flash: 1, smoke: 1 },
          { breach: 1, frag: 2, flash: 1, smoke: 0 },
          { breach: 2, frag: 1, flash: 1, smoke: 0 },
          { breach: 1, frag: 0, flash: 1, smoke: 2 },
        ][(Math.max(1, op.index) - 1) % 4],
      };
    else if (!at && G.match.side === 'defend')
      op.gear = {
        ...[
          { impact: 1, mine: 1, wire: 0, c4: 0 },
          { impact: 0, mine: 0, wire: 1, c4: 1 },
          { impact: 2, mine: 0, wire: 1, c4: 0 },
          { impact: 0, mine: 1, wire: 1, c4: 0 },
        ][(Math.max(1, op.index) - 1) % 4],
      };
    else op.gear = at
      ? { breach: r() < 0.7 ? 2 : 1, frag: r() < 0.5 ? 1 : 0, flash: r() < 0.6 ? 2 : 0, smoke: r() < 0.3 ? 1 : 0 }
      : { impact: r() < 0.4 ? 2 : 0, mine: r() < 0.45 ? 1 : 0, wire: r() < 0.5 ? 1 : 0, c4: r() < 0.25 ? 1 : 0 };
    op.slow = 1;
  },
  use() {
    const s = this.slots[this.active];
    if (!s || !standing(P) || P.busy || hold) return;
    const D = defs[s.id];
    if (s.armed) {
      G.audio.play('click', { own: true });
      G.gun.playAction?.('detonate', 0.35);
      const mine = list.filter(e => e.owner === P.op && e.kind === s.id);
      mine.forEach((e, i) => after(0.12 + i * 0.12, () => detonate(e)));
      return;
    }
    if (s.count <= 0) {
      G.hud.toast('Out of ' + D.name + 's', 'warn');
      return;
    }
    if (P.safe) return;
    if (D.use === 'place' || D.use === 'floor') return playerPlace(s);
    s.count--;
    G.gun.playAction?.('throw', 0.55);
    after(0.2, () => {
      if (!standing(P)) return;
      P.forward(a);
      c.copy(P.eye).addScaledVector(a, 0.35);
      c.y -= 0.05;
      const pw = s.id === 'c4' ? 8.5 : s.id === 'impact' ? 15 : 12.5;
      b.copy(a).multiplyScalar(pw);
      b.y += 1.7;
      b.addScaledVector(P.vel, 0.6);
      throwIt(s.id, c, b, P.op);
    });
  },
  smokeBlocks(p, q) {
    for (const s of smokes) {
      if (s.t < 0.6) continue;
      a.copy(q).sub(p);
      const L = a.length();
      if (L < 0.01) continue;
      a.divideScalar(L);
      b.copy(s.pos);
      b.y += 1.1;
      b.sub(p);
      const t = clamp(b.dot(a), 0, L);
      if (b.addScaledVector(a, -t).lengthSq() < s.r * s.r * 0.72) return true;
    }
    return false;
  },
  // the same button: the thermal tablet while the house is still shut, the drone after that
  toggleDrone() {
    if (G.match.phase === 'prep') return void G.tablet?.toggle();
    if (!standing(P) || !P.op || P.op.team !== 'attack' || G.match.phase !== 'action') return;
    if (hold) cancelHold();
    if (P.view === 'drone') droneView2Off();
    else droneView(true);
    if (drone.mesh) drone.mesh.visible = P.view !== 'drone';
  },
  /** a throw from him that ends near `target` and hurts nobody of his: velocity, or null. Tries it straight, flatter, higher and off the frame of a door */
  plan(kind, op, target) {
    const F = defs[kind].fuse ?? 2.4,
      from = op.eye,
      hot = kind === 'flash' ? 2.6 : 5.6,
      d = b.copy(target).sub(from).clone(),
      h = Math.hypot(d.x, d.z) || 0.1,
      sx = -d.z / h,
      sz = d.x / h,
      e = new V();
    let best = null,
      bs = 2.2;
    for (const [k, side] of [
      [1, 0],
      [0.75, 0],
      [1.3, 0],
      [1, 0.9],
      [1, -0.9],
      [0.8, 1.7],
      [0.8, -1.7],
    ]) {
      const T = clamp((h / 9) * k, 0.3, 1.4),
        v = new V((d.x + sx * side) / T, d.y / T + 0.5 * 11 * T, (d.z + sz * side) / T);
      fly(e.copy(from), v.clone(), F);
      const self = e.distanceTo(from),
        miss = Math.hypot(e.x - target.x, e.z - target.z) + Math.abs(e.y - target.y) * 1.2;
      if (self < hot) continue;
      if (kind === 'flash' && !G.world.los(a.copy(e).setY(e.y + 0.4), c.copy(target).setY(target.y + 1.3))) continue;
      if (G.ops.list.some(m => m !== op && m.team === op.team && m.alive && m.pos.distanceTo(e) < (kind === 'flash' ? (m.isPlayer ? 4 : 1.5) : hot) && G.world.los(a.copy(e).setY(e.y + 0.4), m.eye))) continue;
      const s = 4.5 - miss - Math.abs(side) * 0.2;
      if (s > bs) {
        bs = s;
        best = v;
      }
      if (side === 0 && miss < 1.2) break; // good enough
    }
    return best;
  },
  aiUse(op, kind, p = {}) {
    if (!standing(op) || !op.gear || !(op.gear[kind] > 0)) return false;
    if (kind === 'breach') {
      const n = p.normal?.clone(),
        pt = p.point?.clone();
      if (!n || !pt) return false;
      op.gear.breach--;
      op.charge = { pos: pt.clone(), at: G.time + 3.6 };
      after(1.4, () => {
        if (!standing(op)) return;
        const floor = Math.abs(n.y) > 0.7;
        if (!floor && !p.target) {
          const y = G.world.floorAt(op.pos.x, op.pos.z, op.pos.y + 0.5);
          pt.y = (isFinite(y) ? y : op.pos.y) + 1.08;
        }
        const e = add('breach', pt, n, op.team, op, floor ? 'hatchcharge' : 'breach');
        e.panel = p.panel;
        e.target = p.target || null;
        G.audio.play('stick', { pos: pt });
        G.audio.play('chargeBeep', { pos: pt, vol: 0.7 });
        G.emit('noise', { pos: pt, loud: 0.45, team: op.team });
        const boom = () => {
          if (p.hold?.()) return after(0.12, boom); // held for the call
          detonate(e);
          op.charge = null;
        };
        after(2.2, boom);
      });
      return true;
    }
    if (kind === 'mine' || kind === 'wire') {
      op.gear[kind]--;
      after(0.9, () => {
        if (!standing(op)) return;
        if (kind === 'mine') {
          const e = add('mine', p.point, p.normal, op.team, op);
          arm(e);
        } else {
          const y = G.world.floorAt(p.point.x, p.point.z, p.point.y + 0.6),
            pos = p.point.clone().setY(isFinite(y) ? y : p.point.y),
            e = add('wire', pos, Z, op.team, op);
          e.mesh.position.copy(pos);
          e.pos.copy(pos).y += 0.2;
          e.mesh.quaternion.setFromAxisAngle(new V(0, 1, 0), op.yaw);
        }
      });
      return true;
    }
    const t = p.target;
    if (!t) return false;
    op.gear[kind]--;
    after(0.35, () => {
      if (!standing(op)) return;
      const o = op.eye.clone(),
        d = t.clone().sub(o),
        h = Math.hypot(d.x, d.z),
        T = clamp(h / 9, 0.35, 1.3);
      const v = p.vel || new V(d.x / T, d.y / T + 0.5 * 11 * T, d.z / T);
      throwIt(kind, o, v, op);
      if (kind === 'c4')
        after(T + 6 + Math.random() * 6, () => {
          const e = list.find(e => e.owner === op && e.kind === 'c4');
          if (e) detonate(e);
        });
    });
    return true;
  },
  launch(origin, vel, op) {
    throwIt('gl', origin, vel, op);
    G.audio.play('launch', { pos: origin, own: op?.isPlayer });
    G.emit('noise', { pos: origin, loud: 1.2, team: op?.team });
  },
  rigMine(op, pos, n) {
    op.gear.mine--;
    const e = add('mine', pos, n, op.team, op);
    arm(e);
  },
  cancel: cancelHold,
  update(dt) {
    for (let i = later.length - 1; i >= 0; i--)
      if (later[i].t <= G.time) {
        const f = later.splice(i, 1)[0].fn;
        f();
      }
    const I = G.input;
    if (G.match.phase === 'prep' || G.match.phase === 'action') {
      if (I.pressed('gadgetNext') && this.slots.length) {
        this.active = (this.active + 1) % this.slots.length;
        G.audio.play('click', { own: true, vol: 0.5 });
      }
      if (I.pressed('gadget') && P.view === 'player') this.use();
      if (I.pressed('drone')) this.toggleDrone();
    }
    for (const s of this.slots) {
      s.armed = (s.id === 'breach' || s.id === 'hard' || s.id === 'c4') && list.some(e => e.owner === P.op && e.kind === s.id);
      s.label = s.armed ? 'DETONATE' : '';
    }
    aimT = I.held.gadget && this.throwable() ? aimT + dt : 0;
    if (G.arc) G.arc.held = aimT > 0.1 ? this.throwable() : null;
    interactions(dt);
    previewLine();
    updateProj(dt);
    updateDrone(dt);
    for (let i = smokes.length - 1; i >= 0; i--) if ((smokes[i].t += dt) > smokes[i].dur) smokes.splice(i, 1);
    // traps
    P.slowMul = 1;
    for (const o of G.ops.list) o.slow = 1;
    const tick = (stepT += dt) > 0.05;
    if (tick) stepT = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (!e) continue;
      if (e.kind === 'wire') {
        for (const o of G.ops.list)
          if (o.alive && o.team !== e.team && Math.abs(o.pos.y - e.pos.y) < 0.7 && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 0.95) {
            if (o.isPlayer) P.slowMul = 0.42;
            else o.slow = 0.42;
            if (tick && Math.random() < 0.08) {
              G.audio.play('wire', { pos: e.pos, vol: 0.6 });
              G.emit('noise', { pos: e.pos, loud: 0.7, team: o.team });
            }
          }
      } else if (e.kind === 'mine' && tick && G.time > e.armAt) {
        const h = G.ops.raycast(a.copy(e.pos), e.normal, e.len, null);
        if (h && h.op.team !== e.team) detonate(e);
      } else if ((e.kind === 'breach' || e.kind === 'c4') && tick) {
        const y = e.normal.y > 0.7 ? G.world.floorAt(e.pos.x, e.pos.z, e.pos.y + 0.2) : null;
        if (y !== null && y < e.pos.y - 0.4) {
          e.pos.y = y + 0.03;
          e.mesh.position.y = e.pos.y;
        }
      }
    }
  },
  reset() {
    for (const e of [...list]) kill(e, true);
    list.length = 0;
    for (const p of proj) p.mesh.removeFromParent();
    proj.length = 0;
    smokes.length = 0;
    later.length = 0;
    hold = null;
    drone.out = false;
    drone.left = 2;
    drone.mesh?.removeFromParent();
    drone.loop?.stop?.();
    drone.loop = null;
    P.view = 'player';
    this.droneActive = false;
    G.prompt = null;
  },
};
// going down or getting up ends whatever the action button was doing, and it must be let go before it does anything new
for (const n of ['opDowned', 'opRevived'])
  G.on(n, e => {
    if (!e.op?.isPlayer && !e.by?.isPlayer) return;
    if (e.op.isPlayer) cancelHold();
    latch = true;
  });
// bullets break gadgets and drones; mines and charges go off
G.on('bulletPath', e => {
  if (!e.to) return;
  b.copy(e.to).sub(e.from);
  const L = b.length();
  b.divideScalar(L || 1);
  const near = p => {
    a.copy(p).sub(e.from);
    const t = clamp(a.dot(b), 0, L + 0.1);
    return a.addScaledVector(b, -t).lengthSq() < 0.017;
  };
  for (const g of [...list])
    if (g.team !== e.shooter?.team && g.kind !== 'wire' && near(g.pos)) {
      if (g.kind === 'mine' || g.kind === 'c4') {
        g.owner = e.shooter;
        detonate(g);
      } else kill(g);
    }
  if (
    drone.out &&
    e.shooter?.team === 'defend' &&
    near(
      a
        .copy(drone.pos)
        .setY(drone.pos.y + 0.07)
        .clone(),
    )
  )
    killDrone();
});
