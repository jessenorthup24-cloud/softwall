// Which part fits where. A spec is always resolved through place(): it walks the socket graph from the receiver outwards.
import * as THREE from 'three';
import { assets, rec, iconSheetUrl, ROOT } from './assets.js';
import { FAMILIES, SLOTS, slotOf, isRequired, partMods, prosCons, pretty, FINISHES } from './data.js';
import { clamp } from '../core/ctx.js';
import { EXTRA } from './families/index.js';
import { SLOW } from '../core/weight.js';
const STATE = /_(Folded|Down|Upright|Flipped|Flipped_Left|Open|Irons_Up|NoFrontSight)$/,
  KEEPSTATE = /Stock/,
  BIGOPT = /^Optic_/;
export const info = {}; // fam -> id -> {id,n,cat,m,t}
export const families = {};
const V3 = THREE.Vector3,
  Q = THREE.Quaternion,
  ONE = new V3(1, 1, 1);
const opt = (f, id) => info[f][id];
const lens = id => /Optic|RedDot|Red_Dot/.test(id) && !/Offset/.test(id);
export function buildFamilies() {
  for (const f in FAMILIES) {
    const D = FAMILIES[f],
      M = assets.man.families[f],
      I = (info[f] = {});
    if (!M) continue;
    for (const e of M.list) I[e.id] ||= e;
    const icon = id => {
      const r = M.icons.r[id];
      const c = assets.man.common.icons,
        k = !r && c?.r[id]; // the small sights every gun shares have a sheet of their own
      if (k) return { sheet: ROOT + c.sheet, x: k[0], y: k[1], w: k[2], h: k[3], sw: c.w, sh: c.h };
      return r ? { sheet: iconSheetUrl(f), x: r[0], y: r[1], w: r[2], h: r[3], sw: M.icons.w, sh: M.icons.h } : null;
    };
    const slots = {},
      bases = [];
    const baseMag = D.st.mag;
    for (const e of M.list) {
      if (e.cat === 'Base') {
        if (!/Open|NoIrons|Irons_Up/.test(e.id))
          bases.push({
            id: e.id,
            name:
              {
                AR_Base_FSB: 'Fixed front sight',
                AR_Base_NoFSB: 'Flat top',
                AK_Base_NoRail: 'Classic receiver',
                AK_Base_Rail: 'Railed receiver',
                AMR_Base_Bolt: 'Bolt action',
                AMR_Base_Semi: 'Semi-auto',
                BR_Base_Irons: 'Standard receiver',
                Revolver_Base_Spur: 'Spur hammer',
                Revolver_Base_Bobbed: 'Bobbed hammer',
                Sniper_Base_Bases: 'Split bases',
                BreakAction_Base_OU: 'Over-under',
                BreakAction_Base_SxS: 'Side-by-side',
                LMG_Base_Closed: 'Belt-fed receiver',
                ...EXTRA[f]?.bases,
              }[e.id] || (/NoRail/.test(e.id) ? 'Plain receiver' : /Rail/.test(e.id) ? 'Railed receiver' : 'Standard receiver'),
            icon: icon(e.id),
            provides: (rec(f, e.id).s || []).map(s => s.n),
          });
        continue;
      }
      const s = e.m.map(m => slotOf(e.cat, m, f)).find(Boolean);
      if (!s) continue;
      if (STATE.test(e.id) && !(KEEPSTATE.test(e.id) && /Folded/.test(e.id)) && !/Collapsed/.test(e.id)) continue;
      if (/Chassis_PDW_Collapsed|SlingRing/.test(e.id)) continue;
      const S = (slots[s] ||= { id: s, name: SLOTS[s] || s, options: [], default: null, required: isRequired(f, s) });
      if (S.options.some(o => o.id === e.id)) continue;
      const d = partMods(e.id, f),
        pc = prosCons(d, baseMag);
      S.options.push({
        id: e.id,
        name: f === 'pistol' && /^Optic_(Mini|Encl)/.test(e.id) ? pretty(e.id) + ' on kit' : pretty(e.id.replace(/_Dot_Low$/, '_Dot')),
        icon: icon(e.id),
        mods: d,
        pros: pc.pros,
        cons: pc.cons,
        mounts: e.m,
        provides: (rec(f, e.id).s || []).map(x => x.n),
        requires: [],
        tris: e.t,
      });
    }
    const F = (families[f] = {
      id: f,
      name: D.name,
      cls: D.cls,
      role: D.role,
      cal: D.cal,
      action: D.action,
      slot: f === 'pistol' || f === 'revolver' ? 'secondary' : 'primary',
      bases,
      slots,
      icon,
      stats: D.st,
    });
    for (const s in slots)
      for (const o of slots[s].options) {
        const free = bases.some(b => o.mounts.some(m => b.provides.includes(m)));
        if (!free) {
          const by = new Set();
          for (const t in slots)
            for (const p of slots[t].options) if (o.mounts.some(m => p.provides.includes(m))) by.add(slots[t].name.toLowerCase());
          if (by.size) o.requires.push('Fits with ' + [...by].slice(0, 2).join(' or '));
        }
      }
    F.presets = M.presets.map(p => ({ id: p.n, name: pretty(p.n.replace(/^AR_Carbine/, 'AR_Carbine')), icon: icon(p.n), spec: fromPreset(f, p) }));
    {
      const d =
        { ar: 1, ak: 1, br: 4, bullpup: 4, smg: 4, pdw: 4, lmg: 1, pump: 4, breakaction: 4, lever: 0, sniper: 4, amr: 3, pistol: 2, revolver: 2 }[
          f
        ] ||
        EXTRA[f]?.first ||
        0;
      F.presets.unshift(...F.presets.splice(d, 1));
    }
    for (const s in slots) {
      const c = F.presets.map(p => p.spec.parts[s]).filter(Boolean);
      slots[s].default = slots[s].required ? c[0] || slots[s].options[0].id : null;
    }
    for (const p of F.presets) p.spec = withLamp(validate(p.spec));
  }
}
const FIN = { black: 'factory', blued: 'factory', case: 'factory', silver: 'steel', stainless: 'steel', fde: 'tan', od: 'olive', grey: 'arctic' };
function fromPreset(f, p) {
  const parts = {};
  for (const s in p.parts) {
    const id = p.parts[s].replace(/_(Folded|Down|Irons_Up|NoFrontSight)$/, m => (/Stock/.test(p.parts[s]) ? m : '')),
      k = slotOf('', s, f);
    if (k && !/SlingRing/.test(id)) parts[k] = id;
  }
  return { family: f, base: p.base.replace(/_(Irons_Up|NoIrons)$/, m => '_Irons'), parts, finish: FIN[p.fin] || (FINISHES.some(x => x.id === p.fin) ? p.fin : 'factory') };
}
const has = (f, id) => !!opt(f, id);
// visual state of a part inside this build (flip sights fold down under an optic, bipods are carried folded ...)
function variant(f, id, spec) {
  const op = !!spec.parts.optic;
  let v = null;
  if (/Flip_Rear|Front_Flip|Flip_Irons|Flipup_BUS|Folding_Leaf|Tang_Peep/.test(id) && op) v = id + (/BUS/.test(id) ? '_Down' : '_Folded');
  if (/PDW_Sight_Flip_Irons/.test(id) && op) v = 'PDW_Sight_Irons_Folded';
  if (/Bipod|Handle_Carry|Handle_Folding/.test(id)) v = id + '_Folded';
  if (/Drum/.test(id) && f !== 'lmg') v = null;
  if (f === 'br' && (/^BR_Barrel/.test(id) || id === 'BR_Base_Irons') && !op) v = id + '_Irons_Up';
  if (f === 'lever' && /^Lever_Barrel/.test(id) && spec.parts.front) v = id + '_NoFrontSight';
  return v && has(f, v) ? v : id;
}
/* Angled grips and handstops were modelled with the deep end to the muzzle. They go on the other way round: the slope faces forward and the heel sits by
   the palm. The hand stays where it was on the rail, so its anchor is turned back */
const TURN = /Angled_Grip|Handstop/,
  HALF = new THREE.Matrix4().makeRotationY(Math.PI),
  turnedC = new Map();
function turned(r) {
  let t = turnedC.get(r);
  if (!t) {
    turnedC.set(
      r,
      (t = {
        ...r,
        h: r.h?.map(h => {
          const q = new Q().setFromAxisAngle(new V3(0, 1, 0), Math.PI).multiply(new Q(...h.q));
          return { ...h, p: [-h.p[0], h.p[1], -h.p[2]], q: q.toArray() };
        }),
      })
    );
  }
  return t;
}
const mat = (p, q) => new THREE.Matrix4().compose(new V3(...(p || [0, 0, 0])), q ? new Q(...q) : new Q(), ONE);
/* returns { list:[{id, slot, socket, M, par, pg}], free:[slots that found no socket], sockets:Set } in source gun space (muzzle -Z) */
export function place(spec) {
  const f = spec.family,
    out = [],
    av = [];
  const add = (id, slot, s) => {
    const v = variant(f, id, spec);
    let r = rec(f, v);
    if (!r) return false;
    const M = s ? s.M.clone() : new THREE.Matrix4(),
      i = out.length;
    if (TURN.test(id)) {
      M.multiply(HALF);
      r = turned(r);
    }
    out.push({ id: v, base: id, slot, socket: s?.n, M, par: s ? s.i : -1, pg: s ? s.g : 0, r });
    for (const k of r.s || []) av.push({ n: k.n, i, g: k.g, M: M.clone().multiply(mat(k.p, k.q)), used: false });
    return true;
  };
  add(spec.base, 'base', null);
  const todo = Object.keys(spec.parts).filter(s => spec.parts[s]);
  let go = true;
  while (go) {
    go = false;
    for (let k = 0; k < todo.length; k++) {
      const s = todo[k],
        id = spec.parts[s],
        I = opt(f, id);
      if (!I) {
        todo.splice(k--, 1);
        continue;
      }
      let c = av.filter(a => !a.used && I.m.includes(a.n));
      if (f === 'pistol' && s === 'optic') c = c.filter(a => (BIGOPT.test(id) ? /Chassis/.test(out[a.i].id) : /Slide/.test(out[a.i].id)));
      if (!c.length) continue;
      // wait for a better (part provided) optic socket when that part is still unplaced
      if (s === 'choke') {
        for (const a of c) {
          a.used = true;
          add(id, s, a);
        }
      } else {
        const a = c[c.length - 1];
        if (
          s === 'optic' &&
          todo.some(t => t !== s && (opt(f, spec.parts[t])?.m || []).length && (rec(f, spec.parts[t])?.s || []).some(x => I.m.includes(x.n)))
        ) {
          const later = todo.filter(t => t !== s).some(t => av.some(b => !b.used && opt(f, spec.parts[t]).m.includes(b.n)));
          if (later) continue;
        }
        a.used = true;
        for (const b of av) if (b.n === a.n && s !== 'choke') b.used = true;
        add(id, s, a);
      }
      todo.splice(k--, 1);
      go = true;
    }
  }
  return { list: out, free: todo, av, sockets: new Set(av.map(a => a.n)) };
}
const minZ = (P, slot) => {
  let z = 0;
  for (const p of P.list) if (p.slot === slot) z = Math.min(z, p.M.elements[14] + p.r.b[2]);
  return z;
};
function clash(spec) {
  // geometric and family rules, returns [slotA, slotB] that cannot be together
  const f = spec.family,
    p = spec.parts,
    b = spec.base;
  if (f === 'breakaction') {
    const ou = /_OU/.test(b);
    if (/_OU/.test(p.barrel) !== ou) return ['base', 'barrel'];
    if (/_OU/.test(p.handguard) !== ou) return ['base', 'handguard'];
    if (p.optic && p.irons) return ['optic', 'irons']; // both want the same end of the rib
  }
  if (f === 'sniper') {
    if (/Bases$/.test(p.optic) !== (b === 'Sniper_Base_Bases') && /Vintage/.test(p.optic)) return ['optic', 'base'];
  }
  if (f === 'ar' && /FSB$/.test(b) && !/NoFSB/.test(b) && (/Slotted_15/.test(p.handguard) || p.front))
    return p.front && !/Slotted_15/.test(p.handguard) ? ['base', 'front'] : ['handguard', 'base'];
  if (f === 'pistol' && p.chassis) {
    if (p.rail) return ['chassis', 'rail'];
    if (p.stock) return ['chassis', 'stock'];
  }
  if (f === 'lever' && p.irons && p.mount && /Peep/.test(p.mount) && /Tang/.test(p.irons)) return ['mount', 'irons'];
  const tube = f === 'pump' || FAMILIES[f].tube;
  if (p.barrel && (p.handguard || tube)) {
    const P = place(spec),
      z = minZ(P, 'barrel'),
      h = minZ(P, tube ? 'mag' : 'handguard');
    if (h < z - (tube ? 0.03 : -0.012)) return tube ? ['mag', 'barrel'] : ['handguard', 'barrel'];
  }
  return null;
}
// The pistol's kit covers the rail under its barrel and brings rails of its own. A grip, a side light or a big sight asks for the kit; a light that hung under
// the pistol moves to the side of the kit, and back again when the kit comes off
const KIT = 'Pistol_Chassis_PDW',
  TO_KIT = { Pistol_Light_Weapon: 'RailAccessory_Compact_Light', Pistol_Light_Laser: 'RailAccessory_Light_Laser_Combo', Pistol_Light_Laser_Compact: 'RailAccessory_Light_Laser_Combo' },
  OFF_KIT = { RailAccessory_Compact_Light: 'Pistol_Light_Weapon', RailAccessory_Rifle_Light: 'Pistol_Light_Weapon', RailAccessory_Light_Laser_Combo: 'Pistol_Light_Laser', RailAccessory_Laser_Box: 'Pistol_Light_Laser_Compact' };
function kitRules(s, keep, note) {
  const p = s.parts;
  if (keep && !p.chassis && p[keep] && (keep === 'underbarrel' || keep === 'rail_side' || (keep === 'optic' && BIGOPT.test(p.optic)))) {
    p.chassis = KIT;
    note('chassis', KIT);
  }
  if (p.chassis && keep === 'stock' && p.stock) {
    delete p.chassis;
    note('chassis', null);
  }
  if (p.chassis) {
    if (p.stock) {
      delete p.stock;
      note('stock', null);
    }
    if (p.rail) {
      const to = TO_KIT[p.rail];
      if (to && (!p.rail_side || keep === 'rail')) {
        p.rail_side = to;
        note('rail_side', to);
      }
      delete p.rail;
    }
  } else if (p.rail_side) {
    p.rail ||= OFF_KIT[p.rail_side];
    delete p.rail_side;
  }
}
const clone = s => ({ family: s.family, base: s.base, parts: { ...s.parts }, finish: s.finish });
// keep = slot the user just changed: everything else bends around it
export function validate(spec, keep = null, log = null) {
  const F = families[spec?.family] || families.ar,
    f = F.id;
  const s = clone({ family: f, base: spec?.base, parts: spec?.parts || {}, finish: spec?.finish });
  if (!FINISHES.some(x => x.id === s.finish)) s.finish = 'factory';
  if (!F.bases.some(b => b.id === s.base)) s.base = F.bases[0].id;
  const def = F.presets[0].spec;
  for (const k in s.parts) if (!F.slots[k] || !F.slots[k].options.some(o => o.id === s.parts[k])) delete s.parts[k];
  for (const k in F.slots)
    if (F.slots[k].required && !s.parts[k])
      s.parts[k] = (F.slots[k].options.some(o => o.id === def.parts[k]) && def.parts[k]) || F.slots[k].options[0].id;
  const note = (a, b) => log && log.push([a, b]);
  if (f === 'pistol') kitRules(s, keep, note);
  const sticky = new Set([keep]);
  for (let guard = 0; guard < 12; guard++) {
    const c = clash(s);
    if (c) {
      const [a, b] = c,
        fix = b === keep ? a : b;
      const L = fix === 'base' ? F.bases : F.slots[fix].options,
        cur = fix === 'base' ? s.base : s.parts[fix];
      let ok = false;
      if (fix !== 'base' && !F.slots[fix].required) {
        delete s.parts[fix];
        note(fix, null);
        continue;
      }
      for (const o of L) {
        if (o.id === cur) continue;
        if (fix === 'base') s.base = o.id;
        else s.parts[fix] = o.id;
        const d = clash(s);
        if (!d || !(d.includes(a) && d.includes(b))) {
          ok = true;
          note(fix, o.id);
          break;
        }
      }
      if (!ok) {
        if (fix === 'base') s.base = cur;
        else s.parts[fix] = cur;
        break;
      }
      continue;
    }
    const P = place(s);
    if (!P.free.length) break;
    let moved = false;
    const ord = x => (!sticky.has(x) ? 2 : x === 'optic' ? 0 : 1);
    P.free.sort((x, y) => ord(x) - ord(y));
    for (const k of P.free) {
      const id = s.parts[k],
        I = opt(f, id);
      if (!sticky.has(k) && !F.slots[k].required) {
        delete s.parts[k];
        note(k, null);
        moved = true;
        break;
      }
      // find something that offers the missing socket
      const want = I.m,
        order = ['base', 'mount', 'handguard', 'barrel', 'chassis', 'slide', 'stock', 'side_saddle', 'mag', 'optic'];
      let fixd = false;
      for (const t of order) {
        if (t === k) continue;
        const L = t === 'base' ? F.bases : F.slots[t]?.options;
        if (!L) continue;
        for (const o of L) {
          if (!want.some(w => o.provides.includes(w))) continue;
          if (f === 'pistol' && k === 'optic' && BIGOPT.test(id) && t !== 'chassis') continue;
          const T = clone(s);
          if (t === 'base') T.base = o.id;
          else T.parts[t] = o.id;
          const c2 = clash(T),
            P2 = place(T);
          if (P2.free.includes(k) || P2.free.includes(t) || (c2 && c2.includes(t))) {
            continue;
          }
          if (t === 'base') s.base = o.id;
          else s.parts[t] = o.id;
          note(t, o.id);
          fixd = true;
          break;
        }
        if (fixd) break;
      }
      // two step chain (magnifier needs a dot, the dot needs a railed receiver)
      if (!fixd && !sticky.has('optic')) {
        const o = F.slots.optic?.options.find(o => want.some(w => o.provides.includes(w)));
        if (o && k !== 'optic') {
          s.parts.optic = o.id;
          sticky.add('optic');
          note('optic', o.id);
          moved = true;
          break;
        }
      }
      if (!fixd) {
        if (F.slots[k].required) {
          const alt = F.slots[k].options.find(o => {
            const T = clone(s);
            T.parts[k] = o.id;
            return !place(T).free.includes(k);
          });
          if (alt && alt.id !== id) {
            s.parts[k] = alt.id;
            note(k, alt.id);
            moved = true;
            break;
          }
        }
        delete s.parts[k];
        note(k, null);
      }
      moved = true;
      break;
    }
    if (!moved) break;
  }
  // iron sights appear by themselves when there is nothing else to aim with
  if (!s.parts.optic && F.slots.irons && !s.parts.irons) {
    const o = F.slots.irons.options.find(o => {
      const T = clone(s);
      T.parts.irons = o.id;
      return !place(T).free.includes('irons') && !clash(T);
    });
    if (o && f !== 'pistol' && f !== 'breakaction') s.parts.irons = o.id;
  }
  if ((f === 'ar' ? /NoFSB/.test(s.base) : EXTRA[f] && F.slots.front) && !s.parts.front && !s.parts.optic) {
    s.parts.front = F.slots.front.options[0].id;
    if (place(s).free.includes('front')) delete s.parts.front;
  }
  return s;
}
export function apply(spec, slot, id) {
  const s = clone(spec),
    log = [];
  if (slot === 'finish') s.finish = id;
  else if (slot === 'base') s.base = id;
  else if (id) s.parts[slot] = id;
  else delete s.parts[slot];
  if (slot === 'optic' && id && /^Magn/.test(s.parts.magnifier || '') && !(rec(s.family, id)?.s || []).some(x => x.n === 'magnifier'))
    delete s.parts.magnifier;
  const v = validate(s, slot, log);
  return {
    spec: v,
    changes: log
      .filter(l => l[0] !== slot)
      .map(([k, v]) => ({
        slot: k,
        id: v,
        text: v
          ? 'Added ' + ((k === 'base' ? families[s.family].bases : families[s.family].slots[k].options).find(o => o.id === v)?.name || pretty(v))
          : 'Removed ' + (SLOTS[k] || k).toLowerCase(),
      })),
  };
}
// the same gun with a suppressor on it, or as it is when none goes on
const cans = {};
export function silenced(spec) {
  if (!spec?.family || !families[spec.family] || stats(spec).suppressed) return spec;
  const F = families[spec.family],
    k = spec.family,
    L = (cans[k] ||= ['muzzle', 'barrel'].flatMap(s => (F.slots[s]?.options || []).filter(o => /Suppress|Can(_|$|\d)|Silenc/.test(o.id)).map(o => [s, o.id])));
  for (const [s, id] of L) {
    const r = apply(spec, s, id).spec;
    if (r?.parts?.[s] === id && stats(r).suppressed) return r;
  }
  return spec;
}
// can this slot take anything on the current build (directly, or by swapping parts around it)
export function canFit(spec, slot) {
  const F = families[spec?.family];
  if (!F?.slots[slot]) return false;
  if (spec.parts[slot]) return true;
  if (spec.family === 'pistol' && spec.parts.chassis && (slot === 'rail' || slot === 'stock')) return false; // the kit covers those
  const P = place(spec),
    S = F.slots[slot];
  if (S.options.some(o => P.av.some(a => !a.used && o.mounts.includes(a.n)))) return true;
  return !['optic_top', 'magnifier', 'optic_offset', 'cheek', 'light', 'ammo', 'heatshield', 'front', 'stock'].includes(slot);
}
const mul = (a, p) => a * (1 + (p || 0) / 100);
const cacheS = new Map();
export const key = s =>
  s.family +
  '|' +
  s.base +
  '|' +
  Object.keys(s.parts)
    .sort()
    .map(k => k + ':' + s.parts[k])
    .join(',') +
  '|' +
  s.finish;
export function stats(spec) {
  const k = key(spec);
  let c = cacheS.get(k);
  if (c) return c;
  const D = FAMILIES[spec.family],
    b = D.st,
    m = {};
  let mag = b.mag,
    zoom = 1.12,
    mz = 0,
    sight = 'irons',
    sup = false,
    laser = false,
    light = 0,
    reserveAdd = 0,
    breach = 1,
    nv = false,
    flash = false,
    loud = 0;
  const ids = [spec.base, ...Object.values(spec.parts)];
  for (const id of ids) {
    const d = partMods(id, spec.family);
    for (const q of ['v', 'h', 'ads', 'hip', 'adsS', 'move', 'reload', 'range', 'rpm', 'dmg', 'choke', 'sway', 'vis', 'j'])
      if (d[q]) m[q] = (m[q] || 0) + d[q];
    if (d.mag) mag = d.mag;
    if (d.zoom) {
      zoom = d.zoom;
      sight = d.sight;
    }
    if (d.mzoom) mz = d.mzoom;
    if (d.sup) sup = true;
    if (d.laser) laser = true;
    if (d.light) light = Math.max(light, d.light);
    if (d.reserve) reserveAdd += d.reserve;
    if (d.breach) breach = 1.35;
    if (d.nv) nv = true;
    if (d.flash) flash = true;
    if (d.loud) loud++;
  }
  if (spec.base === 'AMR_Base_Bolt') {
    m.rpm = (m.rpm || 0) - 38;
    m.dmg = (m.dmg || 0) + 10;
  }
  if (mz && (sight === 'dot' || sight === 'holo')) zoom = mz;
  const pel = b.pellets || 1,
    rg = 1 + clamp(m.range || 0, -45, 60) / 100;
  const ch = 1 + clamp(m.choke || 0, -40, 40) / 100;
  const s = {
    family: spec.family,
    cls: D.cls,
    action: spec.base === 'AMR_Base_Bolt' ? 'boltgun' : D.action,
    cal: D.cal,
    name: D.name,
    damage: +mul(b.damage, m.dmg).toFixed(1),
    headMul: b.headMul,
    rpm: Math.round(mul(b.rpm, m.rpm)),
    modes: b.modes,
    auto: b.modes[0] === 'auto',
    burst: b.modes.includes('burst') ? 3 : 0,
    pellets: pel,
    spreadHip: (mul(b.hip, m.hip) * (pel > 1 ? ch : 1) * Math.PI) / 180,
    spreadAds: (mul(b.ads, pel > 1 ? 0 : clamp(m.adsS || 0, -60, 60)) * (pel > 1 ? ch : 1) * Math.PI) / 180,
    recoilV: mul(b.v, clamp(m.v || 0, -48, 60)),
    recoilH: mul(b.h, clamp(m.h || 0, -48, 60)),
    kick: mul(b.kick, clamp(m.vis || 0, -40, 40)),
    recoilJ: 1 + clamp(m.j || 0, -62, 50) / 100, // how much of the jumping about is left
    pattern: D.pattern,
    mag,
    reserve: b.mag * b.mags + reserveAdd,
    // hands with gloves on: see src/core/weight.js
    reload: +(mul(b.reload, m.reload) * SLOW.reload).toFixed(2),
    reloadEmpty: +(mul(b.empty, m.reload) * SLOW.reload).toFixed(2),
    adsTime: Math.round(clamp(mul(b.ads_t, m.ads) * SLOW.aim, 170, 760)),
    moveMul: +clamp(mul(b.move, m.move), 0.74, 1.12).toFixed(3),
    pen: b.pen,
    caliber: b.caliber * breach,
    range: [b.range[0] * rg, b.range[1] * rg, b.range[2]],
    zoom,
    sight,
    nv,
    sway: 1 + clamp(m.sway || 0, -70, 40) / 100,
    suppressed: sup,
    flashHider: flash,
    loud,
    laser,
    light,
    single: ['pump', 'lever'].includes(D.action) || !!D.tube, // loaded round by round
    tube: !!D.tube,
    self: !!D.ways?.[b.modes[0]]?.self,
  };
  if (spec.family === 'breakaction') s.mag = 2;
  const bar = (x, a, z) => clamp((x - a) / (z - a), 0.04, 1);
  s.bars = {
    damage: bar(Math.min(s.damage * pel, 175), 12, 175),
    fireRate: bar(Math.min(s.rpm, 1050), 40, 1050),
    range: bar(s.range[0] + s.range[1] * 0.5, 8, 100),
    accuracy: 1 - bar(s.spreadAds * 57 + s.spreadHip * 57 * 0.25, 0.2, 2.2),
    control: 1 - bar((s.recoilV * Math.pow(Math.min(s.rpm, 400) / 400, 0.7) + s.recoilH) * (0.55 + 0.45 * s.recoilJ), 0.25, 2.4),
    mobility: bar(s.moveMul, 0.76, 1.1),
    handling: 1 - bar(s.adsTime, 150 * SLOW.aim, 560 * SLOW.aim),
  };
  if (cacheS.size > 300) cacheS.clear();
  cacheS.set(k, s);
  return s;
}
/** The numbers of a gun that works in more than one way (family.ways: mode -> factors), in one of its modes. Every other gun: the same object */
export function inMode(st, mode) {
  const w = FAMILIES[st.family]?.ways?.[mode];
  if (!w || mode === st.modes[0]) return st;
  const c = (st.by ||= {});
  if (!c[mode]) {
    c[mode] = { ...st, by: undefined, self: !!w.self };
    for (const k in w) if (typeof w[k] === 'number') c[mode][k] = k === 'rpm' ? Math.round(st[k] * w[k]) : st[k] * w[k];
  }
  return c[mode];
}
/** the same gun with a light and a laser on it, if there is a free place for them and nothing else has to come off */
export function withLamp(spec) {
  const st = stats(spec),
    F = families[spec.family];
  if (st.light && st.laser) return spec;
  for (const [slot, id] of [
    ['rail', 'Pistol_Light_Laser'],
    ['rail_side', 'RailAccessory_Light_Laser_Combo'],
    ['rail_side', st.light ? 'RailAccessory_Laser_Box' : 'RailAccessory_Compact_Light'],
    ['grip', st.light ? '' : 'Revolver_Grip_Laser'],
  ]) {
    if (!F.slots[slot]?.options.some(o => o.id === id)) continue;
    const was = spec.parts[slot];
    if (was && slot !== 'grip' && !partMods(was, spec.family).light && !partMods(was, spec.family).laser) continue;
    const s = apply(clone(spec), slot, id).spec;
    if (s.parts[slot] !== id || s.base !== spec.base) continue;
    if (Object.keys(spec.parts).every(k => k === slot || spec.parts[k] === s.parts[k])) return s;
  }
  return spec;
}
export function defaultSpec(f, i = 0) {
  const F = families[f] || families.ar;
  return clone(F.presets[((i % F.presets.length) + F.presets.length) % F.presets.length].spec);
}
const pick = a => a[(Math.random() * a.length) | 0];
export function randomSpec(team = 'attack', role) {
  const pool =
    role && families[role]
      ? [role]
      : {
          rifle: ['ar', 'ak', 'bullpup'],
          smg: ['smg', 'pdw'],
          shotgun: ['pump', 'breakaction'],
          dmr: ['br', 'lever'],
          sniper: ['sniper', 'amr'],
          lmg: ['lmg'],
          pistol: ['pistol', 'revolver'],
        }[role] ||
        (team === 'attack'
          ? ['ar', 'ar', 'ak', 'ak', 'bullpup', 'bullpup', 'br', 'lmg', 'pump']
          : ['smg', 'smg', 'smg', 'pdw', 'pdw', 'pump', 'pump', 'ar', 'lever']);
  // the later guns draw tickets in the same hat
  const hat = [...pool];
  for (const id in EXTRA) {
    const q = EXTRA[id].pool;
    if (!families[id] || !q || role === id || families[role]) continue;
    for (let i = role ? (q.role === role ? 1 : 0) : q[team] || 0; i > 0; i--) hat.push(id);
  }
  let s = clone(pick(families[pick(hat)].presets).spec);
  const F = families[s.family];
  for (const k of ['muzzle', 'underbarrel', 'rail_side', 'grip'])
    if (F.slots[k] && Math.random() < 0.4) s = apply(s, k, pick(F.slots[k].options).id).spec;
  if (/Drum|200|GL|Tripod/.test(JSON.stringify(s.parts)) && Math.random() < 0.7) s = clone(F.presets[0].spec);
  s.finish = pick(
    team === 'attack'
      ? ['factory', 'black', 'tan', 'graphite', 'twotone', 'digital', 'splinter']
      : ['factory', 'black', 'olive', 'graphite', 'woodland', 'tiger', 'topo'],
  );
  return validate(s);
}
export function randomize(f) {
  let s = defaultSpec(f, (Math.random() * 9) | 0);
  const F = families[s.family];
  for (const k in F.slots)
    if (Math.random() < 0.55) s = apply(s, k, Math.random() < 0.15 && !F.slots[k].required ? null : pick(F.slots[k].options).id).spec;
  s.finish = pick(FINISHES).id;
  return validate(s);
}
