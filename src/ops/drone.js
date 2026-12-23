// Scout drones flown by attacking bots in prep. They really drive through the house on nav paths, spot defenders, and can be shot.
import * as THREE from 'three';
import { G, clamp, damp, wrapAngle } from '../core/ctx.js';
import { nav } from './nav.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  headless = typeof document === 'undefined';
let make = null,
  pool = [];
export const drones = [];
if (!headless)
  import('../game/boxkit.js')
    .then(m => {
      make = m.MODELS.drone;
    })
    .catch(() => {});
export function launchDrone(op) {
  if (drones.length >= 2 || !G.match.site) return null;
  const f = [-Math.sin(op.yaw), -Math.cos(op.yaw)],
    d = {
      op,
      team: op.team,
      pos: new V(op.pos.x + f[0] * 0.7, op.pos.y + 0.1, op.pos.z + f[1] * 0.7),
      vel: new V(),
      yaw: op.yaw,
      alive: true,
      path: null,
      req: null,
      pi: 0,
      t: 0,
      hop: 0,
      wait: 0,
      stuck: 0,
      last: new V(),
      seen: 0,
      mesh: null,
      n: 0,
    };
  if (make && G.scene) {
    d.mesh = pool.pop() || make();
    G.scene.add(d.mesh);
  }
  drones.push(d);
  return d;
}
export function killDrone(d, fx = true) {
  if (!d.alive) return;
  d.alive = false;
  if (d.mesh) {
    d.mesh.removeFromParent();
    pool.push(d.mesh);
    d.mesh = null;
  }
  if (fx) {
    G.fx.burst?.('electronics', d.pos, a.set(0, 1, 0), { scale: 1 });
    G.audio.play?.('gadgetBreak', { pos: d.pos });
  }
  const i = drones.indexOf(d);
  if (i >= 0) drones.splice(i, 1);
}
export function clearDrones() {
  while (drones.length) killDrone(drones[0], false);
}
export function updateDrones(dt, report) {
  for (let i = drones.length - 1; i >= 0; i--) {
    const d = drones[i];
    d.t += dt;
    if (!d.op.alive || d.op.downed || !['prep', 'action'].includes(G.match.phase) || d.t > 55) {
      killDrone(d, false);
      continue;
    }
    if (d.req?.done) {
      d.path = d.req.path;
      d.req = null;
      d.pi = 1;
    }
    if (!d.path && !d.req && (d.wait -= dt) <= 0) {
      const S = G.match.site.rooms,
        r = nav.random(d.n++ < 1 || Math.random() < 0.7 ? S[(Math.random() * S.length) | 0] : nav.inside[(Math.random() * nav.inside.length) | 0]);
      if (r) d.req = nav.request(d.pos, r, { team: 'attack', danger: 0, noVault: true, barr: 60 });
      d.wait = 1;
    }
    let wx = 0,
      wz = 0;
    const n = d.path?.[d.pi];
    if (n) {
      const dx = n.x - d.pos.x,
        dz = n.z - d.pos.z,
        D = Math.hypot(dx, dz);
      if (D < 0.22) {
        if (++d.pi >= d.path.length) {
          d.path = null;
          d.wait = 1 + Math.random() * 2.5;
        }
      } else {
        const sp = 2.7 * Math.min(1, 0.4 + D);
        wx = (dx / D) * sp;
        wz = (dz / D) * sp;
        if (n.kind === 'break' && n.opening?.barricaded && D < 0.6) {
          d.path = null;
          d.wait = 1.5;
        }
      }
    } else d.yaw += Math.sin(d.t * 0.9) * dt * 0.9;
    d.vel.x = damp(d.vel.x, wx, 7, dt);
    d.vel.z = damp(d.vel.z, wz, 7, dt);
    d.vel.y -= 12 * dt;
    if (Math.hypot(wx, wz) > 0.2) d.yaw += clamp(wrapAngle(Math.atan2(-wx, -wz) - d.yaw), -6 * dt, 6 * dt);
    const r = G.world.moveCapsule(d.pos, 0.11, 0.24, d.vel, dt, { step: 0.2 }) || {};
    if (r.grounded && d.vel.y < 0) d.vel.y = -0.3;
    if ((d.hop -= dt) < 0) {
      d.hop = 0.5;
      if (d.path && d.last.distanceTo(d.pos) < 0.12) {
        if (r.grounded) d.vel.y = 3.4;
        if (++d.stuck > 5) {
          d.path = null;
          d.stuck = 0;
          d.wait = 0.3;
        }
      } else d.stuck = 0;
      d.last.copy(d.pos);
    }
    if (d.mesh) {
      d.mesh.position.copy(d.pos);
      d.mesh.rotation.set(0, d.yaw, clamp(-wrapAngle(Math.atan2(-wx, -wz) - d.yaw), -0.2, 0.2) * 0.4);
    }
    if ((d.seen -= dt) < 0) {
      d.seen = 0.3;
      a.copy(d.pos).setY(d.pos.y + 0.14);
      for (const o of G.ops.list)
        if (o.alive && o.team !== d.team && o.pos.distanceTo(d.pos) < 9 && Math.abs(o.pos.y - d.pos.y) < 2.5) {
          b.copy(o.pos).setY(o.pos.y + 1.1);
          const y = Math.atan2(-(b.x - a.x), -(b.z - a.z));
          if (Math.abs(wrapAngle(y - d.yaw)) < 1 && G.world.los(a, b)) {
            report(d.team, o, o.pos, d.op);
            if (G.player?.op && G.player.op.team === d.team) {
              if (!(o.spotted > G.time)) G.emit('spotted', { op: o });
              o.spotted = G.time + 3;
            }
          }
        }
    }
  }
}
G.on('bulletPath', e => {
  if (!e.to || !drones.length) return;
  b.copy(e.to).sub(e.from);
  const L = b.length() || 1;
  b.divideScalar(L);
  for (const d of [...drones]) {
    if (e.shooter?.team === d.team) continue;
    a.copy(d.pos)
      .setY(d.pos.y + 0.08)
      .sub(e.from);
    const t = clamp(a.dot(b), 0, L + 0.1);
    if (a.addScaledVector(b, -t).lengthSq() < 0.02) {
      killDrone(d);
      G.emit('droneKilled', { by: e.shooter, op: d.op });
    }
  }
});
G.on('explosion', e => {
  for (const d of [...drones]) if (d.pos.distanceTo(e.pos) < (e.radius || 2) * 1.3) killDrone(d);
});
