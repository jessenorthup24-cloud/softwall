// Guns nobody holds: still rigid bodies, still the same model, can be picked up.
import { G, emit } from '../core/ctx.js';
import { targets } from './anim.js';
export class Drop {
  constructor(def, handle, model, ammo) {
    this.def = def;
    this.handle = handle;
    this.pos = handle?.pos || [0, 0, 0];
    this.quat = handle?.quat;
    this.model = model;
    this.ammo = ammo;
    this.t = 0;
    if (handle) {
      handle.mesh = null;
      handle.drop = this;
    }
    if (model) {
      model.object.visible = true;
      handle.mesh = model.object;
    }
  }
  tick(dt) {
    this.t += dt;
    if (this.t > 90 && G.arsenal.dropped.length > 6) this.remove();
  }
  remove() {
    const L = G.arsenal.dropped,
      i = L.indexOf(this);
    if (i >= 0) L.splice(i, 1);
    if (this.handle?.rec) G.world.removeHandle(this.handle);
    this.model?.dispose();
  }
}
export function drop(h, impulse) {
  const g = h.gun,
    def = G.arsenal.byId[g.id];
  if (!h.body) h.embody();
  const b = h.body;
  if (!b) {
    h.free();
    return null;
  }
  G.world.release(b);
  h.jR = h.jL = null;
  h.body = null;
  const m = h.model;
  if (m) for (const p of m.data.names) m.part(p);
  h.model = null;
  if (impulse) G.world.impulse(b, impulse, [...h.op]);
  const d = new Drop(def, b, m, { ammo: g.ammo, reserve: 0 });
  d.lamp = h.c.op?.lamp || 0; // it goes on shining where it lies
  G.arsenal.dropped.push(d);
  if (G.arsenal.dropped.length > 10) G.arsenal.dropped[0].remove();
  return d;
}
export function pickup(c, d) {
  const h = c.hold;
  if (!h || !d) return false;
  const had = h.gun && h.inv[h.gun.id],
    id = d.def.id;
  if (h.gun && h.gun.id !== id) h.drop();
  const a = d.ammo;
  d.remove();
  if (had && h.gun?.id === id) {
    h.gun.reserve += a.ammo;
    return true;
  }
  h.gun ||= null;
  h.inv[id] = { ammo: a.ammo, reserve: (h.inv[id]?.reserve || 0) + (c.isPlayer ? d.def.mag * 2 : a.reserve) };
  h.equip(id, false, h.inv[id]);
  emit('pickup', { char: c, gun: d.def });
  return true;
}
