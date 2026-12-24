import * as THREE from 'three';
import { mergeGeometries } from 'three';
import { G, clamp, damp, rng } from '../core/ctx.js';
import { litMaterial } from '../core/materials.js';
import { player as P } from './player.js';
// Ammo cans, medkits and armour plates from the crate pack, scattered in new spots every round.
const V = THREE.Vector3,
  ROOT = new URL('../../assets/pickups/', import.meta.url).href,
  list = [],
  q = new THREE.Quaternion(),
  ax = new V();
let data = null,
  mat = null,
  geos = null,
  inst = null;
const M4 = new THREE.Matrix4(),
  ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export const PLATE_MAX = 50;
const KIND = {
  ammo: { text: 'Hold to resupply ammo', busy: 'Resupplying', dur: 1.3, scale: 1.15 },
  medkit: { text: 'Hold to patch up', busy: 'Patching up', dur: 2.4, scale: 1.25 },
  plate: { text: 'Hold to fit armor plate', busy: 'Fitting plate', dur: 1.5, scale: 1.2 },
};
export async function loadPickups() {
  const [j, img] = await Promise.all([
    fetch(ROOT + 'pickups.json').then(r => r.json()),
    new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = ROOT + 'pickups.png';
    }),
  ]);
  const t = new THREE.Texture(img);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  mat = litMaterial({
    map: t,
    gloss: 0.25,
    uniforms: { uPulse: { value: 0 } },
    fragHead: 'uniform float uPulse;',
    fragAlbedo: 'emis += .10 + .10*sin(uTime*2.6 + vW.x*3. + vW.z*2.);',
  });
  data = j;
  geos = {};
  for (const k in j)
    geos[k] = j[k].map(g => {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      b.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
      b.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      return b;
    });
  inst = {};
  for (const k in j) {
    const im = (inst[k] = new THREE.InstancedMesh(merged(k), mat, 6));
    im.frustumCulled = false;
    im.count = 0;
    im.visible = false;
    im.layers.enable(2);
    G.scene.add(im);
  }
}
function sync() {
  if (!inst) return;
  for (const k in inst) {
    const im = inst[k];
    let n = 0;
    for (const e of list)
      if (e.kind === k && !e.live && !(e.used && e.kind === 'plate')) {
        e.mesh.updateMatrix();
        im.setMatrixAt(n++, e.mesh.matrix);
      }
    im.count = n;
    im.visible = n > 0;
    im.instanceMatrix.needsUpdate = true;
  }
  G.shadow.dirty = true;
}
function setLive(e, on) {
  if (e.live === on) return;
  e.live = on;
  if (on) G.scene.add(e.mesh);
  else e.mesh.removeFromParent();
  sync();
}
function merged(kind) {
  const mats = [];
  return mergeGeometries(
    data[kind].map((g, i) => {
      const m = new THREE.Matrix4().fromArray(g.m);
      if (g.parent >= 0) m.premultiply(mats[g.parent]);
      mats.push(m);
      const b = geos[kind][i].clone();
      return b.applyMatrix4(m);
    }),
  );
}
function build(kind) {
  const root = new THREE.Group(),
    nodes = [];
  data[kind].forEach((g, i) => {
    const m = new THREE.Mesh(geos[kind][i], mat),
      h = new THREE.Group();
    h.matrixAutoUpdate = true;
    new THREE.Matrix4().fromArray(g.m).decompose(h.position, h.quaternion, h.scale);
    h.add(m);
    (g.parent < 0 ? root : nodes[g.parent]).add(h);
    nodes.push(h);
    h.userData = { rest: h.quaternion.clone(), axis: g.axis, open: g.open, name: g.name };
  });
  root.scale.setScalar(KIND[kind].scale);
  root.userData.nodes = nodes;
  return root;
}
function pose(e) {
  for (const h of e.mesh.userData.nodes) {
    const u = h.userData;
    if (!u.axis || u.name === 'handle') continue;
    const lid = u.name === 'hinge_lid',
      t = clamp(lid ? e.open * 2 - 0.8 : e.open * 2.4, 0, 1),
      k = t * t * (3 - 2 * t);
    h.quaternion.copy(u.rest).multiply(q.setFromAxisAngle(ax.fromArray(u.axis), (u.open * k * Math.PI) / 180));
  }
}
// a clear floor spot near a wall of this room
function spot(r, R) {
  for (let i = 0; i < 40; i++) {
    const side = (R() * 4) | 0,
      a = 0.5 + R() * (r.max[0] - r.min[0] - 1),
      b = 0.5 + R() * (r.max[2] - r.min[2] - 1),
      x = side === 0 ? r.min[0] + 0.42 : side === 1 ? r.max[0] - 0.42 : r.min[0] + a,
      z = side === 2 ? r.min[2] + 0.42 : side === 3 ? r.max[2] - 0.42 : r.min[2] + b;
    const y = r.min[1],
      f = G.world.floorAt(x, z, y + 0.4);
    if (!(Math.abs(f - y) < 0.06)) continue;
    ax.set(x, y + 0.02, z);
    if (G.world.blocked?.(ax, 0.26, 0.7)) continue;
    if (doorNear(x, y, z)) continue;
    if (G.world.layout.sites.some(t => t.plant.some(k => Math.abs(k[1] - y) < 1 && Math.hypot(k[0] - x, k[2] - z) < 2.4))) continue;
    if (list.some(e => e.pos.distanceTo(ax) < 1.5)) continue;
    const yaw = side === 0 ? Math.PI / 2 : side === 1 ? -Math.PI / 2 : side === 2 ? 0 : Math.PI;
    return { pos: new V(x, f, z), yaw };
  }
  return null;
}
function doorNear(x, y, z) {
  for (const p of G.world.layout.panels)
    if (p.kind === 'wall' && Math.abs(p.origin[1] - y) < 0.3)
      for (const o of p.openings)
        if (o.kind === 'door' || o.kind === 'arch') {
          const u = o.x + o.w / 2;
          if (Math.hypot(p.origin[0] + p.u[0] * u - x, p.origin[2] + p.u[2] * u - z) < 1.15) return true;
        }
  return false;
}
export const pickups = {
  list,
  scatter() {
    this.clear();
    if (!data || !G.world.layout) return;
    const R = rng((Math.random() * 1e9) | 0),
      rooms = G.world.layout.rooms.filter(r => !r.outdoor && !r.bare),
      order = rooms.slice().sort(() => R() - 0.5),
      site = new Set(G.match.site?.rooms || []);
    order.sort((a, b) => (site.has(b.id) ? 1 : 0) - (site.has(a.id) ? 1 : 0));
    const want = ['ammo', 'medkit', 'plate', 'ammo', 'medkit', 'plate', 'ammo', 'medkit'];
    let i = 0;
    for (const k of want) {
      let s = null;
      while (!s && i < order.length) s = spot(order[i++], R);
      if (!s) break;
      const m = build(k);
      m.position.copy(s.pos);
      m.rotation.y = s.yaw + (R() - 0.5) * 0.5;
      if (k === 'plate') {
        m.rotation.x = -0.32;
        m.position.y += 0.01;
      }
      list.push({ kind: k, pos: s.pos, mesh: m, live: false, open: 0, used: false, vy: 0 });
    }
    sync();
  },
  clear() {
    for (const e of list) e.mesh.removeFromParent();
    list.length = 0;
    sync();
  },
  // nearest useful pickup in reach for the prompt
  near() {
    let b = null,
      bd = 1.35;
    for (const e of list) {
      if (e.used || Math.abs(e.pos.y - P.pos.y) > 0.8) continue;
      const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
      if (d < bd && this.useful(e.kind)) {
        bd = d;
        b = e;
      }
    }
    return b && { e: b, ...KIND[b.kind] };
  },
  useful(k) {
    if (k === 'medkit') return P.op && P.op.hp < P.op.maxHp - 1;
    if (k === 'plate') return (P.plate || 0) < PLATE_MAX - 1;
    const a = G.gun.ammo,
      s = G.gun.stats;
    return !!(a && s && a.reserve < (s.reserve ?? 120));
  },
  take(e) {
    e.used = true;
    const own = { pos: e.pos, own: true };
    if (e.kind === 'medkit') {
      P.op.hp = Math.min(P.op.maxHp, P.op.hp + 60);
      G.audio.play('heal', own);
      G.hud.toast('Patched up', 'good');
    } else if (e.kind === 'plate') {
      P.plate = PLATE_MAX;
      G.audio.play('plate', own);
      G.hud.toast('Armor plate fitted', 'good');
    } else {
      const s = G.gun.stats || {};
      G.gun.addAmmo?.(Math.max(0, (s.reserve ?? 120) - G.gun.ammo.reserve));
      G.gun.resupply?.();
      for (const g of G.gadgets.slots)
        if (g.count < g.max) {
          g.count++;
          break;
        }
      G.audio.play('ammo', own);
      G.hud.toast('Ammo and one gadget restocked', 'good');
    }
    G.emit('pickup', { kind: e.kind, pos: e.pos });
    if (e.kind === 'plate') e.gone = 0.25;
  },
  update(dt) {
    for (const e of list) {
      const tgt = e.used || e === this.busy ? 1 : 0;
      if (e.open !== tgt) {
        setLive(e, true);
        e.open = tgt > e.open ? Math.min(1, e.open + dt * 1.6) : Math.max(0, e.open - dt * 2);
        pose(e);
        if (e.open === 0) setLive(e, false);
      }
      if (e.gone > 0 && (e.gone -= dt) <= 0) {
        e.mesh.visible = false;
        setLive(e, false);
      }
      if ((G.frame + 7 * list.indexOf(e)) % 12 === 0) {
        const f = G.world.floorAt(e.pos.x, e.pos.z, e.pos.y + 0.3);
        e.fall = f < e.pos.y - 0.08 ? f : null;
      }
      if (e.fall != null) {
        e.vy += 12 * dt;
        e.pos.y = Math.max(e.fall, e.pos.y - e.vy * dt);
        e.mesh.position.y = e.pos.y;
        if (!e.live) sync();
        if (e.pos.y <= e.fall) {
          e.vy = 0;
          e.fall = null;
        }
      }
    }
  },
};
