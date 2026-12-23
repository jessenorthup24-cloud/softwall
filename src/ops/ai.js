// Operator brains. Each bot perceives (sight cone, light, smoke, sound), remembers, shares callouts, scores goals several times a second, and
// aims through a spring with human error. Team "plans" only hand out intentions (entries, tasks, roles); every bot decides for itself how to act.
import * as THREE from 'three';
import { G, clamp, damp, lerp, wrapAngle, standing } from '../core/ctx.js';
import { U } from '../core/materials.js';
import { nav } from './nav.js';
import { drones, launchDrone, updateDrones, clearDrones } from './drone.js';
const V = THREE.Vector3,
  a = new V(),
  b2 = new V(),
  c = new V(),
  d = new V(),
  e = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  pick = l => l[(rnd() * l.length) | 0],
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const SKILL = {
  recruit: {
    tell: 0.45,
    react: 0.56,
    settle: 2.6,
    e0: 0.105,
    e1: 0.026,
    lag: 0.2,
    stiff: 62,
    head: 0.05,
    hear: 0.8,
    fov: 0.92,
    burst: 0.8,
    nade: 0.4,
    sup: 1.4,
  },
  veteran: {
    tell: 0.34,
    react: 0.36,
    settle: 3.9,
    e0: 0.07,
    e1: 0.0145,
    lag: 0.13,
    stiff: 95,
    head: 0.16,
    hear: 1,
    fov: 1.05,
    burst: 1,
    nade: 0.7,
    sup: 1,
  },
  elite: {
    tell: 0.25,
    react: 0.24,
    settle: 5.6,
    e0: 0.046,
    e1: 0.008,
    lag: 0.075,
    stiff: 145,
    head: 0.32,
    hear: 1.15,
    fov: 1.15,
    burst: 1.15,
    nade: 1,
    sup: 0.7,
  },
};
const foe = t => (t === 'attack' ? 'defend' : 'attack'),
  live = () => G.ops.list,
  bark = (o, kind, p) => {
    const B = o.brain;
    if (B && G.time - (B.barkT || -9) > 1.6) {
      B.barkT = G.time;
      G.emit('bark', { op: o, kind, text: p && say[kind] ? say[kind](p) : undefined, room: p ? roomName(p) : undefined });
    }
  };
const T = { attack: null, defend: null };
const team = t =>
  (T[t] ||= {
    contacts: new Map(),
    squads: null,
    tasks: null,
    claims: new Map(),
    roles: false,
    entries: null,
    siteId: null,
    planter: null,
    retakeT: 0,
  });
export const contactsOf = t => team(t).contacts;
export const debug = { stuck: 0, snaps: 0, repath: 0, goals: {} };
G.on('phase', e => {
  if (e.phase === 'action') {
    for (const t of ['attack', 'defend']) {
      team(t).actT = G.time;
      if (t === 'defend') team(t).contacts.clear();
    }
    for (const o of live())
      if (o.brain) {
        o.brain.seen.clear();
        o.brain.target = null;
        o.brain.rethink = 0;
      }
  }
});
export function aiReset() {
  T.attack = T.defend = null;
  clearDrones();
}
const canFight = o => (G.match.canFight ? G.match.canFight(o) !== false : !(G.match.phase === 'prep' && o.team === 'attack'));
const roomName = p => (G.world.roomAt?.(p) || nav.room(p))?.name || 'Yard';
const say = {
  contact: p => pick([`Contact, ${roomName(p)}!`, `One in the ${roomName(p)}!`, `Eyes on, ${roomName(p)}`]),
  mandown: p => pick([`Man down, ${roomName(p)}!`, `We lost one, ${roomName(p)}`]),
  breaching: p => `Breaching, ${roomName(p)}!`,
  planting: p => `Planting in ${roomName(p)}, cover me`,
  defusing: () => 'On the device, cover me',
};
// ---------------------------------------------------------------- shared helpers
const eyeOf = (o, out) => out.copy(o.eye),
  chest = (o, out) => out.set(o.pos.x, o.pos.y + (o.downed ? 0.27 : lerp(1.22, 0.72, o.crouch)), o.pos.z),
  siteRooms = () => G.match.site?.rooms || [],
  inSite = p => {
    const r = nav.room(p);
    return !!r && siteRooms().includes(r.id);
  };
function lightAt(p) {
  const tx = U.uLightTex.value?.image;
  if (!tx || !tx.data || tx.width < 4) return 0.8;
  const m = U.uLightMin.value,
    i = U.uLightInv.value,
    x = clamp(((p.x - m.x) * i.x * tx.width) | 0, 0, tx.width - 1),
    y = clamp(((p.y - m.y) * i.y * tx.height) | 0, 0, tx.height - 1),
    z = clamp(((p.z - m.z) * i.z * tx.depth) | 0, 0, tx.depth - 1),
    k = (z * tx.width * tx.height + y * tx.width + x) * 4,
    D = tx.data;
  return clamp((D[k] + D[k + 1] + D[k + 2]) / 330, 0, 1);
}
const sees = (p, q) => G.world.los(p, q) && !G.gadgets?.smokeBlocks?.(p, q);
function report(t, en, p, seen, by, conf = 1) {
  const M = team(t).contacts;
  let k = M.get(en);
  if (!k) M.set(en, (k = { op: en, pos: new V(), vel: new V(), t: -99, seenT: -99, shareAt: 0, by: null, conf: 0 }));
  if (!seen && G.time - k.seenT < 0.8) return k;
  if (G.time - k.t > 3) {
    k.shareAt = G.time + R(0.35, 0.8);
    k.by = by;
  }
  k.pos.copy(p);
  if (seen) {
    k.seenT = G.time;
    k.vel.copy(en.vel);
  } else k.vel.set(0, 0, 0);
  k.t = G.time;
  k.conf = conf;
  return k;
}
function known(B, maxAge = 12) {
  let best = null,
    bs = -1e9;
  for (const k of team(B.op.team).contacts.values()) {
    if (!standing(k.op)) continue;
    const age = G.time - k.t;
    if (age > maxAge || (k.by !== B.op && G.time < k.shareAt)) continue;
    const D = k.pos.distanceTo(B.op.pos),
      s = -age * 0.7 - D * 0.22 - Math.abs(k.pos.y - B.op.pos.y) * 0.6 + k.conf;
    if (s > bs) {
      bs = s;
      best = k;
    }
  }
  return best;
}
// ---------------------------------------------------------------- senses that arrive as events
function hear(pos, radius, srcTeam, src, kind) {
  if (!nav.version) return;
  for (const o of live()) {
    const B = o.brain;
    if (!B || !o.alive || o.team === srcTeam || o === src) continue;
    const D = o.eye.distanceTo(pos),
      r = radius * B.sk.hear;
    if (D > r) continue;
    const op = D < 3 ? 1 : (G.world.openness?.(pos, o.eye) ?? 1),
      eff = r * (0.42 + 0.58 * op);
    if (D > eff) continue;
    const er = (0.25 + D * 0.11) * (1.7 - op) * (kind === 'shot' ? 0.8 : 1);
    a.set(pos.x + R(-er, er), pos.y, pos.z + R(-er, er));
    B.alert = Math.min(1, B.alert + (kind === 'shot' ? 0.5 : 0.25));
    if (src && src.alive !== undefined && src.team !== o.team) report(o.team, src, a, false, o, kind === 'shot' ? 0.8 : 0.55);
    if (!B.target) {
      B.glance.copy(a).y += 1.2;
      B.glanceT = G.time + R(0.7, 1.6);
    }
  }
}
G.on('shot', x => {
  if (x.op) hear(x.pos, x.suppressed ? 13 : 40, x.op.team, x.op, 'shot');
});
G.on('footstep', x => {
  if (x.op) hear(x.pos, 12.5 * (x.loud ?? 0.5), x.op.team, x.op, 'step');
});
G.on('noise', x => hear(x.pos, 15 * (x.loud ?? 1), x.team, null, 'noise'));
G.on('explosion', x => {
  if (!nav.version) return;
  for (const o of live()) {
    const B = o.brain;
    if (!B || !o.alive) continue;
    const D = o.eye.distanceTo(x.pos),
      rad = (x.radius || 2) * 3 + 3;
    if (D > rad) continue;
    B.alert = 1;
    const k = 1 - D / rad;
    B.startle = G.time + R(0.25, 0.7) * (k + 0.4);
    B.kick(k * 0.28);
    B.glance.copy(x.pos);
    B.glanceT = G.time + R(0.8, 1.5);
    if (rnd() < k) B.duckT = G.time + R(0.4, 1);
    if (rnd() < 0.5) bark(o, 'startled');
  }
});
G.on('bulletPath', x => {
  const s = x.shooter;
  if (!s || !x.to) return;
  for (const o of live()) {
    const B = o.brain;
    if (!B || !o.alive || o.team === s.team) continue;
    a.copy(x.to).sub(x.from);
    const L = a.length() || 1;
    a.divideScalar(L);
    b2.copy(o.eye).sub(x.from);
    const t = clamp(b2.dot(a), 0, L);
    if (t < 0.5) continue;
    const m = b2.addScaledVector(a, -t).length();
    if (m > 1.5) continue;
    B.supp = Math.min(1.6, B.supp + (1.6 - m) * 0.24 * B.sk.sup);
    B.alert = 1;
    const D = o.pos.distanceTo(s.pos),
      er = 0.5 + D * 0.1;
    a.set(s.pos.x + R(-er, er), s.pos.y, s.pos.z + R(-er, er));
    report(o.team, s, a, false, o, 0.7);
  }
});
const fell = x => {
  const o = x.op,
    s = x.shooter;
  if (!nav.version || !o || x.bled) return;
  nav.addDanger(o.team, o.pos, 3, 2.2);
  if (s && s !== o)
    for (const m of live())
      if (m !== o && standing(m) && m.team === o.team && m.brain && m.pos.distanceTo(o.pos) < 9) {
        a.set(s.pos.x + R(-1.5, 1.5), s.pos.y, s.pos.z + R(-1.5, 1.5));
        report(o.team, s, a, false, m, 0.7);
        const q = m.brain;
        q.alert = 1;
        q.startle = G.time + R(0.15, 0.4);
        if (m.pos.distanceTo(o.pos) < 5) {
          m.duckT = G.time + R(0.35, 0.9);
          q.scare = G.time + R(1.6, 3) * q.nerve;
          q.supp = Math.min(1.4, q.supp + 0.35);
        }
        q.glance.copy(s.pos).y += 1.2;
        q.glanceT = G.time + R(0.7, 1.3);
        q.rethink = 0;
        bark(m, 'mandown', o.pos);
        break;
      }
  if (s?.brain) {
    s.brain.killT = G.time;
    bark(s, 'kill');
  }
};
G.on('opKilled', fell);
G.on('opDowned', fell);
// ---------------------------------------------------------------- team plans
function plan(t) {
  const P = team(t),
    M = G.match;
  if (!M.site || P.siteId === M.site.id + M.round) return P;
  P.siteId = M.site.id + M.round;
  t === 'attack' ? planAttack(P) : planDefend(P);
  return P;
}
function planAttack(P) {
  const bots = live().filter(o => o.team === 'attack' && o.brain && !o.orders),
    lead = live().find(o => o.team === 'attack' && o.isPlayer),
    s = G.match.site,
    goal = new V(...pick(s.plant));
  if (!bots.length) return;
  const cand = nav.openings
    .filter(o => o.panel.kind === 'wall' && o.outside && o.rooms.some(r => r && !nav.roomById(r)?.outdoor) && (o.kind !== 'window' || o.w >= 0.95))
    .map(o => {
      const i = o.rooms[0] && !nav.roomById(o.rooms[0])?.outdoor ? 0 : 1;
      return { o, out: o.sides[1 - i], in: o.sides[i], room: o.rooms[i] };
    })
    .filter(q => nav.cell(q.out, 2) >= 0 && nav.cell(q.in, 2) >= 0 && Math.abs(nav.pos(nav.cell(q.out, 2), a).y - q.out.y) < 0.8);
  for (const q of cand) {
    q.score =
      hyp(q.in, goal) +
      Math.abs(q.in.y - goal.y) * 3.2 +
      hyp(q.out, bots[0].pos) * 0.28 +
      (q.o.kind === 'window' ? 2.5 : 0) +
      (siteRooms().includes(q.room) ? -2 : 0) +
      rnd() * 9;
  }
  cand.sort((x, y) => x.score - y.score);
  P.entries = cand;
  P.squads = [];
  const S0 = new Set(siteRooms());
  for (const p of nav.walls) {
    if (p.type !== 'exterior' || p.w < 1.75 || (p.def.openings || []).some(o => o.w > 1)) continue;
    const i = p.rooms.findIndex(r => r && !nav.roomById(r)?.outdoor);
    if (i < 0 || (p.rooms[1 - i] && !nav.roomById(p.rooms[1 - i])?.outdoor)) continue;
    const k = i ? -1 : 1,
      mk = q => new V(p.center.x + p.n[0] * q * 0.85, p.O[1], p.center.z + p.n[2] * q * 0.85),
      q = { wall: p, in: mk(k), out: mk(-k), room: p.rooms[i], normal: new V(p.n[0], 0, p.n[2]) };
    if (nav.cell(q.out, 2) < 0 || nav.cell(q.in, 2) < 0 || Math.abs(nav.pos(nav.cell(q.out, 2), a).y - q.out.y) > 0.8) continue;
    q.score = hyp(q.in, goal) + Math.abs(q.in.y - goal.y) * 3.2 + hyp(q.out, bots[0].pos) * 0.28 + (S0.has(q.room) ? -5 : 2) + rnd() * 9;
    cand.push(q);
  }
  cand.sort((x, y) => x.score - y.score);
  const nrm = q => q.normal || q.o.normal,
    hasCh = m => m.some(o => o.gear?.breach > 0);
  if (!cand.length) return;
  const nS = bots.length >= 5 ? 3 : bots.length >= 3 ? 2 : 1,
    size = Math.ceil(bots.length / nS);
  for (let k = 0; k < nS; k++) {
    const mem = bots.slice(k * size, (k + 1) * size);
    if (!mem.length) break;
    const okE = q => !q.wall || hasCh(mem),
      far = (q, D, nd) =>
        P.squads.every(
          z =>
            q !== z.entry &&
            q.out.distanceTo(z.entry.out) > D &&
            (nd > 1 || nrm(q).dot(nrm(z.entry)) < nd || Math.abs(q.out.y - z.entry.out.y) > 1.5),
        );
    const en =
      cand.find(q => okE(q) && far(q, 6, 0.6)) ||
      cand.find(q => okE(q) && far(q, 4, 2)) ||
      cand.find(q => okE(q) && far(q, 0.5, 2)) ||
      cand.find(okE) ||
      cand[0];
    const S = {
      id: k,
      members: mem,
      entry: en,
      seen: new Map(),
      phase: 'approach',
      t: G.time,
      escort: k === 0 ? lead : null,
      stage: null,
      breachPanel: null,
    };
    P.squads.push(S);
    mem.forEach((o, i) => {
      o.brain.squad = S;
      o.brain.slot = i;
    });
  }
}
function planDefend(P) {
  const S = new Set(siteRooms()),
    bots = live().filter(o => o.team === 'defend' && o.brain),
    tasks = [];
  for (const p of nav.walls) {
    if (p.type !== 'soft') continue;
    const n = p.rooms.filter(r => S.has(r)).length;
    const hole = (p.def.openings || []).reduce((q, o) => q + o.w * o.h, 0) / (p.w * p.h);
    if (n === 1 && hole < 0.38 && p.w >= 1)
      tasks.push({ kind: 'reinforce', p, pos: wallSpot(p, S), at: p.center, pr: 5 + p.w - hole * 6 - rnd() * 3, dur: R(2.6, 3.2) });
  }
  tasks.sort((x, y) => y.pr - x.pr);
  tasks.length = Math.min(tasks.length, Math.max(3, Math.min(9, Math.round(tasks.length * 0.7))));
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall' || o.kind === 'arch') continue;
    const s = o.rooms.map(r => S.has(r)),
      n = s.filter(Boolean).length;
    if (n === 2) continue;
    const side = s[0] ? 0 : s[1] ? 1 : o.rooms[0] && !nav.roomById(o.rooms[0])?.outdoor ? 0 : 1;
    if (n === 1 && !(o.outside ? rnd() < 0.95 : rnd() < 0.55)) continue;
    if (n === 0 && !(o.outside && rnd() < 0.45)) continue;
    const i = nav.cell(o.sides[side], 1.5);
    if (i < 0 || hyp(nav.pos(i, b2), o.sides[side]) > 0.6 || Math.abs(b2.y - o.sides[side].y) > 0.5) continue; // over the stairwell: nobody can stand there
    tasks.push({ kind: 'barricade', o, pos: o.sides[side], at: o.center, pr: n ? (o.outside ? 8.4 : 4) : 2, away: !n, dur: R(1.4, 1.9) });
  }
  P.tasks = tasks;
  const n = bots.length,
    anch = Math.max(1, Math.ceil(n * 0.6)),
    order = bots.slice().sort((x, y) => x.brain.aggr - y.brain.aggr);
  order.forEach((o, i) => {
    o.brain.role = i < anch ? 'anchor' : 'roam';
  });
}
function wallSpot(p, S) {
  const k = S.has(p.rooms[0]) ? 1 : -1;
  for (const w of [0.7, 1.1])
    for (const f of [0.5, 0.3, 0.7]) {
      const v = new V(p.O[0] + p.u[0] * p.w * f + p.n[0] * k * w, p.O[1], p.O[2] + p.u[2] * p.w * f + p.n[2] * k * w),
        i = nav.cell(v, 2);
      if (i >= 0) return nav.pos(i);
    }
  return p.center.clone();
}
function squadUpdate(S, P) {
  // squad phase machine: everyone reads it, nobody waits forever
  const al = S.members.filter(standing);
  if (!al.length) return;
  const age = G.time - S.t,
    set = p => {
      S.phase = p;
      S.t = G.time;
      for (const o of al) {
        o.brain.rethink = 0;
      }
    },
    M = G.match,
    rush = M.time < 55,
    near = (q, r) => al.filter(o => hyp(o.pos, q) < r && Math.abs(o.pos.y - q.y) < 1.5).length;
  if (M.plant.state === 'planted' || M.plant.state === 'done') {
    if (S.phase !== 'post') set('post');
    return;
  }
  if (S.phase === 'approach' && (near(S.entry.out, 3.4) >= al.length || age > (rush ? 10 : 30) || near(S.entry.in, 2.5))) set('breach');
  else if (S.phase === 'breach') {
    if (!S.did) {
      S.did = true;
      S.go = G.time + R(3, 6.5);
      const q = S.entry,
        ch = (q.wall || q.o.barricaded) && al.find(o => o.gear?.breach > 0 && hyp(o.pos, q.out) < 3.6);
      if (ch) {
        const pn = q.wall || q.o.panel,
          ce = q.wall ? q.wall.center : q.o.center;
        a.set(pn.n[0], 0, pn.n[2]);
        if (b2.copy(q.out).sub(ce).dot(a) < 0) a.negate();
        b2.copy(ce).addScaledVector(a, pn.t / 2);
        b2.y = ch.pos.y + 1.1;
        if (charge(ch, b2.clone(), a.clone(), pn.def)) {
          S.go = G.time + 3.7;
          ch.brain.workT = G.time + 1.4;
          ch.brain.workAt = b2.clone();
          bark(ch, 'breaching', S.stage ? S.stage.in : S.entry.in);
        }
      }
      const fl = al.find(o => o !== ch && (o.gear?.flash > 0 || o.gear?.frag > 0));
      if (fl && rnd() < 0.75) {
        S.nade = { op: fl, at: S.go - 0.1, target: q.in.clone().add(a.copy(q.in).sub(q.out).setY(0).setLength(1.6)) };
        if (!ch) S.go += 1.1;
      }
    }
    if (S.nade && G.time > S.nade.at + (S.entry.wall || S.entry.o?.barricaded ? 0.3 : 0)) {
      const n = S.nade;
      S.nade = null;
      if (standing(n.op)) use(n.op, n.op.gear?.flash > 0 ? 'flash' : 'frag', { target: n.target });
    }
    if (G.time > S.go) {
      if (S.entry.wall && !ch0(S)) {
        S.entry = P.entries.find(q => !q.wall) || S.entry;
        S.did = false;
        set(S.entry.wall ? 'advance' : 'approach');
      } else set('advance');
    }
  } else if (S.phase === 'advance') {
    if (!S.stage) S.stage = pickStage(S, P);
    const q = S.stage;
    if (!q || al.some(o => inSite(o.pos)) || near(q.out, 2.8) >= Math.max(1, al.length - 1) || age > (rush ? 18 : 62)) set('stage');
  } else if (S.phase === 'stage') {
    const ready = P.squads.every(x => x === S || !x.members.some(standing) || ['stage', 'assault', 'post'].includes(x.phase) || standing(x.escort));
    if (!S.prepT) {
      S.prepT = G.time;
      const fl = S.stage?.floor,
        w = S.stage?.wall,
        ch = (w || fl) && al.find(o => o.gear?.breach > 0 && hyp(o.pos, S.stage.out) < 3.5 && Math.abs(o.pos.y - S.stage.out.y) < 1.2);
      if (ch && fl) {
        if (charge(ch, S.stage.at.clone(), new V(0, 1, 0), null)) {
          S.hot = G.time + 3.7;
          ch.brain.workT = G.time + 1.4;
          ch.brain.workAt = S.stage.at.clone();
          bark(ch, 'breaching', S.stage.in);
        }
      } else if (ch) {
        a.set(w.n[0], 0, w.n[2]);
        if (a.dot(b2.copy(S.stage.out).sub(w.center)) < 0) a.negate();
        b2.copy(w.center).addScaledVector(a, w.t / 2);
        b2.y = ch.pos.y + 1.1;
        if (charge(ch, b2.clone(), a.clone(), w.def)) {
          S.hot = G.time + 3.7;
          ch.brain.workT = G.time + 1.4;
          ch.brain.workAt = b2.clone();
          bark(ch, 'breaching', S.stage ? S.stage.in : S.entry.in);
        }
      }
    }
    if (S.hot ? G.time > S.hot : (ready && age > (rush ? 0.6 : 2.6)) || age > (rush ? 2 : 15)) {
      const n = al.find(o => (o.gear?.flash > 0 || o.gear?.frag > 0) && S.stage && hyp(o.pos, S.stage.out) < 5);
      if (n && rnd() < 0.6 && !S.hot && S.stage)
        use(n, n.gear.flash > 0 ? 'flash' : 'frag', { target: S.stage.in.clone().add(a.copy(S.stage.in).sub(S.stage.out).setY(0).setLength(1.8)) });
      set('assault');
    }
  }
}
const ch0 = S => nav.straight(S.entry.out, S.entry.in); // did the wall really open?
// one place for charges: ask the world what is under the charge so any surface works, fall back to the panel we planned on
function charge(o, point, normal, panel, more) {
  const n = normal.clone(),
    t = G.world.chargeTarget?.(b2.copy(point).addScaledVector(n, 0.6), c.copy(n).negate(), 1.4);
  const q = t && t.point ? { ...t, point: t.point.clone(), normal: t.normal.clone() } : null;
  return use(o, 'breach', { panel: q?.panel || panel, point: n.y > 0.7 || !q ? point : q.point, normal: n, target: q, ...more });
}
function pickStage(S, P) {
  // a doorway into the site, or a soft wall beside it if we still carry a charge
  const rooms = new Set(siteRooms()),
    from = S.entry.in,
    L = [],
    used = P.squads
      .filter(x => x !== S)
      .map(x => x.stage?.out)
      .filter(Boolean);
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall') continue;
    const s = o.rooms.map(r => rooms.has(r));
    if (s[0] === s[1]) continue;
    const i = s[0] ? 0 : 1;
    L.push({ o, in: o.sides[i], out: o.sides[1 - i], ex: o.outside ? 4 : 0 });
  }
  if (S.members.some(o => standing(o) && o.gear?.breach > 0))
    for (const p of nav.walls) {
      if (p.type !== 'soft' || p.reinforced || p.w < 1.5 || (p.def.openings || []).length) continue;
      const s = p.rooms.map(r => rooms.has(r));
      if (s[0] === s[1] || p.rooms.includes(null)) continue;
      const k = s[0] ? 1 : -1,
        mk = q => new V(p.center.x + p.n[0] * q * 0.8, p.O[1], p.center.z + p.n[2] * q * 0.8);
      L.push({ wall: p, in: mk(k), out: mk(-k), ex: -2 });
    }
  // from above: a charge on the floor over the site
  if (S.members.some(o => standing(o) && o.gear?.breach > 0))
    for (const id of rooms) {
      const r = nav.roomById(id);
      for (const q of nav.inside) {
        if (q.level !== r.level + 1) continue;
        const xa = Math.max(r.min[0], q.min[0]) + 0.8,
          xb = Math.min(r.max[0], q.max[0]) - 0.8,
          za = Math.max(r.min[2], q.min[2]) + 0.8,
          zb = Math.min(r.max[2], q.max[2]) - 0.8;
        if (xb - xa < 0.6 || zb - za < 0.6) continue;
        const p = new V(R(xa, xb), q.min[1], R(za, zb));
        L.push({ floor: true, at: p, out: p.clone().setX(p.x + (p.x > (xa + xb) / 2 ? -1.15 : 1.15)), in: new V(p.x, r.min[1], p.z), ex: -1 });
      }
    }
  let best = null,
    bs = 1e9;
  for (const q of L) {
    if (nav.cell(q.out, 2) < 0 || nav.cell(q.in, 2) < 0) continue;
    let s = hyp(q.out, from) + Math.abs(q.out.y - from.y) * 3 + q.ex + rnd() * 4 + (q.o?.barricaded ? 2 : 0) + nav.dangerAt('attack', q.out) * 1.5;
    for (const u of used) if (u.distanceTo(q.out) < 4) s += 7;
    if (s < bs) {
      bs = s;
      best = q;
    }
  }
  return best;
}
function use(o, kind, params) {
  const g = G.gadgets;
  if (g?.aiUse) {
    if (!g.aiUse(o, kind, params)) return false;
    if (kind !== 'breach' && kind !== 'mine' && kind !== 'wire') {
      o.rig.play('throw', 0.7);
      bark(o, kind);
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- the individual
export class Brain {
  constructor(op) {
    this.op = op;
    this.wantC = 0;
    this.speed = 0;
    this.sk = SKILL[op.skill] || SKILL.veteran;
    this.aggr = rnd();
    this.nerve = R(0.6, 1.2);
    this.seen = new Map();
    this.target = null;
    this.part = 'chest';
    this.alert = 0;
    this.supp = 0;
    this.startle = 0;
    this.duckT = 0;
    this.glance = new V();
    this.glanceT = 0;
    this.lookP = new V();
    this.watch = null;
    this.watchT = 0;
    this.goal = null;
    this.rethink = R(0, 0.2);
    this.tick = R(0, 0.1);
    this.path = null;
    this.pi = 0;
    this.req = null;
    this.dest = new V();
    this.hasDest = false;
    this.speed = 0;
    this.pathV = 0;
    this.repT = 0;
    this.stuck = 0;
    this.lastP = op.pos.clone();
    this.progT = 0;
    this.ay = { x: op.yaw, v: 0 };
    this.ap = { x: 0, v: 0 };
    op.aimY = op.yaw;
    op.aimP = 0;
    this.err = 0.05;
    this.ex = rnd() * 9;
    this.recP = 0;
    this.recY = 0;
    this.tp = new V();
    this.nextShot = 0;
    this.burst = 0;
    this.pause = 0;
    this.reloadT = 0;
    this.role = null;
    this.squad = null;
    this.slot = 0;
    this.idleT = 0;
    this.strafe = 0;
    this.strafeT = 0;
    this.corners = [];
    this.roomId = null;
    this.light = 0.8;
    this.task = null;
    this.breakT = 0;
    this.workT = 0;
    this.nadeT = R(4, 9);
    this.wall = null;
    this.lookWander = R(0, 9);
    this.fireLine = 0;
    this.fireAt = 0;
    this.scare = 0;
    this.pauseT = 0;
    this.droneT = null;
    this.droneS = 0;
    this.wallT2 = 0;
    this.gearT = R(2, 7);
    this.first = 0;
    this.stepT = 0;
    this.lostT = 0;
  }
  // ---- movement requests
  move(p, speed, o = {}) {
    this.speed = speed;
    this.mo = o;
    const far = !this.hasDest || p.distanceToSquared(this.dest) > (o.loose ?? 0.16);
    if (far) {
      this.dest.copy(p);
      this.hasDest = true;
      this.arrived = false;
      this.ask();
    } else if (!this.req && !this.arrived && ((this.pathV !== nav.version && G.time - this.repT > 0.9) || (!this.path && G.time - this.repT > 0.7)))
      this.ask();
  }
  ask() {
    if (this.req) nav.cancel(this.req);
    this.repT = G.time;
    this.pathV = nav.version;
    const o = this.mo || {};
    this.req = nav.request(this.op.pos, this.dest, {
      team: this.op.team,
      danger: o.danger ?? 1,
      barr: this.op.team === 'defend' ? (G.match.phase === 'prep' ? 70 : 16) : 7,
      vault: o.vault ?? (this.op.team === 'defend' ? 2.5 : 1),
      yard: this.op.team === 'defend' ? (G.match.phase === 'prep' ? 60 : 5) : 0, // nobody cuts across the garden while the house is being closed
      drop: o.drop ?? 1.2,
      noVault: o.noVault,
    });
  }
  stop() {
    this.hasDest = false;
    this.path = null;
    if (this.req) {
      nav.cancel(this.req);
      this.req = null;
    }
    this.speed = 0;
    this.arrived = true;
  }
  kick(k) {
    this.ay.v += R(-1, 1) * k * 14;
    this.ap.v += R(-0.3, 1) * k * 12;
    this.err = Math.min(0.2, this.err + k * 0.25);
  }
  onHurt(h, amt) {
    this.alert = 1;
    this.supp = Math.min(1.6, this.supp + amt / 60);
    this.kick(clamp(amt / 130, 0.06, 0.4));
    this.hurtT = G.time;
    this.rethink = Math.min(this.rethink, 0.06);
    const s = h.shooter;
    if (s && s !== this.op && s.team !== this.op.team) {
      const er = 0.3 + s.pos.distanceTo(this.op.pos) * 0.06;
      a.set(s.pos.x + R(-er, er), s.pos.y, s.pos.z + R(-er, er));
      report(this.op.team, s, a, false, this.op, 0.9);
      if (!this.target) {
        this.glance.copy(s.pos).y += 1.3;
        this.glanceT = G.time + 1.2;
      }
    }
    this.strafeT = 0;
    bark(this.op, 'hurt');
  }
  onStun() {
    this.target = null;
    this.seen.clear();
    this.kick(0.5);
    this.op.job = null;
    this.task = null;
    bark(this.op, 'stunned');
  }

  perceive(dt) {
    const o = this.op,
      E = o.eye;
    this.light = lightAt(o.pos);
    let best = null,
      bs = -1e9;
    const fwd = d.set(-Math.sin(o.aimY) * Math.cos(o.aimP), Math.sin(o.aimP), -Math.cos(o.aimY) * Math.cos(o.aimP)),
      pl = G.player?.op;
    if (!(this.outT > G.time)) {
      this.outT = G.time + 0.3 + rnd() * 0.2;
      const r = nav.room(o.pos);
      this.out = !r || !!r.outdoor;
    }
    const prep = G.match.phase === 'prep',
      t0 = G.time - (team(o.team).actT || G.time);
    for (const n of live()) {
      if (prep) break;
      if (n.team === o.team || !n.alive) {
        if (!n.alive) this.seen.delete(n);
        continue;
      }
      let s = this.seen.get(n);
      if (!s) this.seen.set(n, (s = { aw: 0, vis: false, spotted: false, part: 'chest', t: 0, k: (rnd() * 3) | 0 }));
      chest(n, a);
      b2.copy(a).sub(E);
      const D = b2.length();
      let vis = false;
      if (D < 34) {
        b2.divideScalar(D);
        const dt2 = b2.dot(fwd),
          ang = Math.acos(clamp(dt2, -1, 1)),
          F = this.sk.fov;
        let fk = ang < 0.55 * F ? 1 : ang < 1.05 * F ? 0.62 : ang < 1.65 * F ? 0.26 : 0;
        if (D < 1.6 && fk < 0.3) fk = 0.3;
        else if (D < 4 && fk < 0.16 && Math.hypot(n.vel.x, n.vel.z) > 1) fk = 0.16;
        if (fk > 0) {
          // one or two rays per look, cycling over body parts
          const pts = ['chest', 'head', 'low'];
          for (let q = 0; q < 2 && !vis; q++) {
            const k = q === 0 && s.vis ? s.part : pts[s.k++ % 3];
            if (k === 'head') {
              c.copy(n.eye);
            } else if (k === 'low') {
              c.set(n.pos.x, n.pos.y + (n.downed ? 0.18 : 0.55), n.pos.z);
            } else c.copy(a);
            if (sees(E, c)) {
              vis = true;
              s.part = k;
            }
          }
          if (vis) {
            const nm = Math.hypot(n.vel.x, n.vel.z),
              L = clamp(0.35 + lightAt(n.pos) * 0.8, 0.4, 1);
            const mate = pl && pl !== n && o.team === pl.team && pl.alive && pl.pos.distanceTo(n.pos) < 13 ? 0.68 : 1;
            s.aw +=
              (dt / this.sk.react) *
              fk *
              clamp(1.25 - D / 34, 0.4, 1.1) *
              (D > 11 ? clamp(1 - (D - 11) * 0.13, 0.12, 1) : 1) *
              (this.out !== (n.brain ? n.brain.out : !nav.room(n.pos)) && D > 4.5
                ? (t0 < 22 ? 0.14 : 0.32) * (G.time - (n.brain?.nextShot || -9) < 0.6 ? 2.4 : 1)
                : 1) *
              L *
              (nm > 1 ? 1.2 : 0.85) *
              (n.crouch > 0.5 ? 0.85 : 1) *
              (1 + this.alert * 0.6) *
              mate *
              (G.time < this.startle ? 0.35 : 1) *
              (this.arrived && (this.goal?.k === 'hold' || this.goal?.k === 'roam' || this.goal?.k === 'order') && o.vel.lengthSq() < 0.3 ? 1.4 : 1) *
              (s.part === 'chest' ? 1 : 0.75);
          }
        }
      }
      if (!vis) {
        s.aw -= dt * (s.spotted ? 0.55 : 1.4);
        if (s.aw <= 0) {
          s.aw = 0;
          s.spotted = false;
        }
      } else s.aw = Math.min(s.aw, 1.5);
      s.vis = vis;
      if (vis && s.aw >= 1) {
        if (!s.spotted) {
          s.spotted = true;
          const kn = team(o.team).contacts.get(n);
          if (!kn || G.time - kn.seenT > 5) bark(o, 'contact', n.pos);
          nav.addSight(o.team, n.pos, n.yaw);
        }
        report(o.team, n, n.pos, true, o);
        s.t = G.time;
        const dq = n.downed ? G.downed.threat(this, n, D) : 0; // people on the floor come last, if at all
        if (dq === null) continue;
        const sc =
          dq +
          20 - D + (n === this.target ? 4 : 0) + (o.lastHit?.shooter === n && G.time - o.lastHit.t < 2 ? 6 : 0) + (n.brain?.target === o ? 2 : 0);
        if (sc > bs) {
          bs = sc;
          best = n;
        }
      }
    }
    this.droneT = null;
    if (o.team === 'defend' && !best) {
      let bd = 12;
      const look = p => {
        const D = p.distanceTo(E);
        if (D > bd) return;
        c.copy(p).y += 0.09;
        b2.copy(c)
          .sub(E)
          .divideScalar(D || 1);
        if (b2.dot(fwd) < 0.35 || !sees(E, c)) return;
        bd = D;
        this.droneT = p;
      };
      for (const q of drones) look(q.pos);
      const pd = G.gadgets?.drone;
      if (pd?.out && G.player?.op?.team === 'attack') look(pd.pos);
      if (this.droneT && !this.droneS) this.droneS = G.time + R(0.5, 1.1);
    }
    if (!this.droneT) this.droneS = 0;
    if (best !== this.target) {
      if (best) {
        const y = Math.atan2(-(best.pos.x - o.pos.x), -(best.pos.z - o.pos.z)),
          sw = Math.abs(wrapAngle(y - o.aimY));
        this.err = this.sk.e0 * (1 + sw * 0.55) * (1 + this.supp * 0.4) * (this.arrived && sw < 0.3 ? 0.6 : 1);
        this.tp.copy(best.pos);
        this.part = rnd() < this.sk.head ? 'head' : 'chest';
        this.burst = 0;
        const fresh = G.time - (this.seenAny || -9) > 1.2;
        this.fireAt = G.time + (fresh ? this.sk.tell * R(0.85, 1.2) * (this.arrived && sw < 0.3 ? 0.8 : 1) : 0.08);
        if (fresh) {
          this.first = G.time + this.sk.tell + 0.5;
          this.err *= 1.35;
        }
        this.pause = this.fireAt;
        this.strafeT = 0;
        this.rethink = 0;
      } else {
        this.lostT = G.time;
        this.lastT = this.target;
      }
      this.target = best;
    }
  }

  // ---- goal selection: every option gets a score; the current one keeps a little loyalty so bots commit
  think() {
    const o = this.op,
      M = G.match,
      P = plan(o.team),
      opt = [];
    const add = (k, u, data, key) =>
      opt.push({ k, u: u + (this.goal?.k === k && this.goal.key === (key ?? k) ? 0.13 : 0) + rnd() * 0.06, data, key: key ?? k });
    const con = known(this, 9),
      age = con ? G.time - con.t : 99,
      hurt = 1 - o.hp / 100,
      low = o.ammo / (o.stats.mag || 30),
      cd = con ? con.pos.distanceTo(o.pos) : 99;
    if (M.phase === 'end' || M.phase === 'over' || M.phase === 'menu') {
      this.set({ k: 'idle', key: 'idle', data: null });
      return;
    }
    if (M.phase === 'prep' && o.team === 'attack') {
      this.set({ k: 'gather', key: 'gather', data: null });
      return;
    }
    if (this.nadeThreat()) add('flee', 1.7, this.flee);
    G.downed?.consider(this, add); // pick up someone who is down
    const far =
      this.target &&
      o.team === 'attack' &&
      this.out &&
      (this.squad?.phase === 'approach' || (o.orders && !o.orders.done)) &&
      this.target.pos.distanceTo(o.pos) > 8 &&
      !(G.time - (this.hurtT || -9) < 1.5);
    if (this.target) add('fight', (far ? 0.42 : 1.12) - (hurt > 0.6 ? 0.2 : 0) - (this.reloadT > 0 ? 0.5 : 0));
    if ((con && age < 5 && cd < 22) || this.supp > 0.6)
      add(
        'cover',
        (this.reloadT > 0 ? 0.95 : 0.12) +
          hurt * 0.55 * (1.3 - this.nerve * 0.4) +
          (G.time < this.scare ? 0.5 : 0) +
          this.supp * 0.42 * (1.4 - this.nerve * 0.5) +
          (low < 0.15 ? 0.3 : 0) -
          (this.coverT && G.time - this.coverT < 3 ? 0.5 : 0),
        con,
      );
    if (con && !this.target) {
      const u = 0.46 + this.aggr * 0.24 - age * 0.055 - cd * 0.012 - hurt * 0.3;
      if (o.team === 'defend' ? this.role === 'roam' || cd < 7 || M.plant.state === 'planted' : true) {
        const cr = nav.room(con.pos);
        if (o.team === 'attack' || (cr && !cr.outdoor)) add('hunt', u, con, con.op.id);
      }
      add('watchspot', 0.58 + (1 - this.aggr) * 0.22 - age * 0.05 - (cd > 14 ? 0.25 : 0), con, con.op.id);
    }
    if (!G.squad?.goal?.(this, add)) o.team === 'attack' ? this.attackGoals(add, P, M) : this.defendGoals(add, P, M); // orders come first
    opt.sort((x, y) => y.u - x.u);
    if (opt.length) this.set(opt[0]);
    else this.set({ k: 'idle', key: 'idle' });
  }
  set(g) {
    if (this.goal && this.goal.k === g.k && this.goal.key === g.key) {
      return;
    }
    if (this.goal?.k === 'task' && this.task) {
      this.task.by = null;
      this.task = null;
    }
    this.op.job = null;
    this.goal = g;
    g.t = G.time;
    g.s = {};
    this.arrived = false;
    this.watch = null;
    this.op.state = g.k;
    debug.goals[g.k] = (debug.goals[g.k] || 0) + 1;
  }
  attackGoals(add, P, M) {
    const S = this.squad;
    if (!S) return add('idle', 0.1);
    const pl = M.plant;
    if (standing(S.escort) && pl.state !== 'planted') {
      const e2 = S.escort,
        idle = G.time - (S.moveT || G.time);
      if (!S.eP) {
        S.eP = e2.pos.clone();
        S.moveT = G.time;
      }
      if (S.eP.distanceTo(e2.pos) > 1.5) {
        S.eP.copy(e2.pos);
        S.moveT = G.time;
      }
      if (idle < 14 && M.time > 40) {
        add('escort', 0.5, e2);
        return;
      }
    }
    if (pl.state === 'planted') return add('post', 0.6, null, 'post' + (this.goal?.k === 'post' ? '' : ''));
    const ph = S.phase;
    if (ph === 'approach' || ph === 'breach') add('stack', 0.5, S, 'stack' + S.id);
    else if (ph === 'advance' || ph === 'stage') add('stage', 0.52, S, 'stage' + S.id);
    else add('clear', 0.5, S);
    if (ph === 'assault' || M.time < 45) {
      let who = P.planter;
      if (!who || !standing(who) || !who.brain) {
        let bd = 1e9;
        who = null;
        for (const o of live())
          if (standing(o) && o.team === 'attack' && o.brain) {
            const D = Math.min(...M.site.plant.map(q => Math.hypot(q[0] - o.pos.x, q[2] - o.pos.z) + Math.abs(q[1] - o.pos.y) * 3));
            if (D < bd) {
              bd = D;
              who = o;
            }
          }
        P.planter = who;
      }
      if (who === this.op) {
        let hot = 0;
        for (const k of P.contacts.values()) if (standing(k.op) && G.time - k.t < 5 && inSite(k.pos)) hot++;
        add('plant', clamp(0.44 + (G.time - S.t) * 0.02 - hot * 0.12 + (M.time < 30 ? 0.5 : 0), 0, 1.25), null);
      }
    }
  }
  defendGoals(add, P, M) {
    const pl = M.plant;
    if (M.phase === 'prep' || G.time - (P.t0 ||= G.time) < 0) {
      const k = this.task || this.claim(P);
      if (k) return add('task', 0.9, k, k);
      return add('hold', 0.5, null);
    }
    if (pl.state === 'planted') {
      let who = P.defuser;
      const D = this.op.pos.distanceTo(pl.pos);
      if (!who || !standing(who) || who.stunT > 0) {
        let bd = 1e9;
        for (const o of live())
          if (standing(o) && o.brain && o.team === 'defend') {
            const q = o.pos.distanceTo(pl.pos);
            if (q < bd) {
              bd = q;
              who = o;
            }
          }
        P.defuser = who;
      }
      const tl = pl.timer ?? 30;
      if (who === this.op) add('defuse', 0.66 + (tl < 16 ? 0.35 : 0) + (tl < 10 ? 0.4 : 0));
      return add('retake', 0.6 + (D > 6 ? 0.1 : 0));
    }
    let hot = false;
    for (const k of P.contacts.values()) if (standing(k.op) && G.time - k.t < 6 && inSite(k.pos)) hot = true;
    if ((hot || M.busyPlanting?.() || pl.state === 'planting' || M.time < 25) && !inSite(this.op.pos)) add('retake', 0.72);
    if (this.role === 'roam' && this.op.hp < 60) this.role = 'anchor';
    if (this.role === 'roam') add('roam', 0.5);
    else add('hold', 0.5);
  }
  claim(P) {
    if (!P.tasks || G.match.time < 4.5) return null;
    let best = null,
      bs = -1e9;
    for (const t of P.tasks) {
      if (t.done || t.by) continue;
      if (t.kind === 'reinforce' && (G.match.reinforceLeft?.defend ?? 9) <= 0) continue;
      const D = hyp(t.pos, this.op.pos) + Math.abs(t.pos.y - this.op.pos.y) * 3;
      const back = t.away ? hyp(t.pos, a.set(...G.match.site.defend[0])) + Math.abs(t.pos.y - G.match.site.defend[0][1]) * 3 : 0;
      if ((D + back) / 3.3 + t.dur > G.match.time - 2) continue; // done, and back at a post, when they come
      const s = t.pr * 0.8 - D * 0.55;
      if (s > bs) {
        bs = s;
        best = t;
      }
    }
    if (best) {
      best.by = this.op;
      this.task = best;
    }
    return best;
  }
  nadeThreat() {
    for (const p of G.gadgets?.projectiles || [])
      if (
        (p.kind === 'frag' || p.kind === 'impact') &&
        p.pos.distanceTo(this.op.pos) < 5 &&
        p.t > 0.35 &&
        G.world.los(this.op.eye, a.copy(p.pos).setY(p.pos.y + 0.1))
      ) {
        this.flee = p.pos;
        return true;
      }
    return false;
  }

  // ---- goal behaviours (run every frame; they only set intentions)
  run(dt) {
    const o = this.op,
      g = this.goal,
      M = G.match;
    if (!g) return;
    const s = g.s;
    this.wantC = 0;
    o.wantLean = 0;
    let k = g.k;
    this.careful = false;
    this.slice = false;
    o.ready = 1;
    o.high = 0;
    const W = 3.1,
      RUN = 5.1,
      SN = 1.7;
    if (k === 'idle') {
      this.stop();
      if ((s.t = (s.t ?? R(0.5, 2)) - dt) < 0) {
        s.t = R(1.5, 4);
        s.c = rnd() < 0.25;
        const an = o.yaw + R(-1.1, 1.1);
        this.watch = (this.watch || new V()).set(o.pos.x - Math.sin(an) * 6, o.pos.y + 1.5, o.pos.z - Math.cos(an) * 6);
      }
      this.wantC = s.c ? 1 : 0;
      this.relax = true;
      return;
    }
    this.relax = false;
    if (k === 'revive') return G.downed.run(this, g, dt);
    if (k === 'order') return G.squad.run(this, dt);
    if (k === 'gather') {
      // outside, weapons cold: get low behind something, check kit, watch the windows, fly the drone
      if (!s.p) {
        const h = nav.roomById(siteRooms()[0]),
          th = new V((h.min[0] + h.max[0]) / 2, o.pos.y + 1.5, (h.min[2] + h.max[2]) / 2),
          cv = nav.cover(o.pos, th, {
            team: 'attack',
            rad: 4.5,
            peek: false,
            n: 18,
            avoid: live()
              .filter(q => q !== o && q.team === o.team)
              .map(q => q.brain?.goal?.s?.p || q.pos),
          });
        s.p = cv ? cv.pos : o.pos.clone();
        s.low = cv ? cv.low : rnd() < 0.4;
        s.fly = false; // no drones before the clock ends, for nobody
        s.go = G.time + R(0.4, 2.5);
        s.th = th;
      }
      if (G.time > s.go) this.move(s.p, 2.6);
      if (this.arrived || o.pos.distanceTo(s.p) < 0.4) {
        if (s.fly && !s.dr && G.time > s.go + 1.5) s.dr = launchDrone(o) || { alive: false };
        const fly = s.dr?.alive;
        this.wantC = fly || s.low ? 1 : 0;
        o.ready = fly ? 0 : 1;
        if (fly) {
          s.w ||= new V(o.pos.x - Math.sin(o.yaw) * 0.8, o.pos.y + 0.5, o.pos.z - Math.cos(o.yaw) * 0.8);
          this.watch = s.w;
        } else {
          if ((s.t = (s.t ?? 0) - dt) < 0) {
            s.t = R(1.8, 4.2);
            const w = pick(nav.openings.filter(q => q.outside && q.center.distanceTo(o.pos) < 24)),
              mate = rnd() < 0.3 && pick(live().filter(q => q !== o && q.team === o.team && q.pos.distanceTo(o.pos) < 6));
            this.watch = mate ? mate.eye.clone() : w ? w.center.clone().setY(w.center.y + 1) : s.th.clone();
          }
          if ((this.gearT -= dt) < 0) {
            this.gearT = R(7, 14);
            o.rig.play('reload', 1.9);
          }
        }
      }
      return;
    }
    if (k === 'flee') {
      if (!s.p) {
        let bd = -1;
        for (let q = 0; q < 14; q++) {
          const an = rnd() * 6.283,
            i = nav.cell(a.set(o.pos.x + Math.cos(an) * 5, o.pos.y, o.pos.z + Math.sin(an) * 5), 2);
          if (i < 0) continue;
          nav.pos(i, b2);
          const v = b2.distanceTo(g.data) + (G.world.los(g.data, c.copy(b2).setY(b2.y + 0.8)) ? 0 : 5);
          if (v > bd) {
            bd = v;
            s.p = b2.clone();
          }
        }
        bark(o, 'grenade');
      }
      if (s.p) this.move(s.p, RUN);
      if (G.time - g.t > 1.8) this.rethink = 0;
      return;
    }
    if (k === 'fight') {
      const n = this.target;
      if (!n) return;
      const D = n.pos.distanceTo(o.pos);
      if ((this.strafeT -= dt) <= 0) {
        const r = rnd();
        this.strafeT = R(0.45, 1.15);
        s.crouch = r < 0.16 && D > 4;
        if (D > 12 && rnd() < 0.3 && !(this.coverT && G.time - this.coverT < 4)) {
          this.scare = G.time + 1.6;
          this.rethink = 0;
        }
        const push = this.aggr * 0.5 + (o.hp - n.hp) / 300 - (D > 12 ? 0.1 : 0.0);
        s.mode = D < 2.2 ? 'back' : r < 0.34 ? 'still' : r < 0.82 - push * 0.4 ? 'side' : r < 0.97 ? 'push' : 'back';
        this.strafe = rnd() < 0.5 ? -1 : 1;
      }
      this.stop();
      this.wantC = s.crouch || G.time < this.duckT ? 1 : 0;
      const y = Math.atan2(-(n.pos.x - o.pos.x), -(n.pos.z - o.pos.z)),
        fx = -Math.sin(y),
        fz = -Math.cos(y);
      let mx = 0,
        mz = 0;
      if (s.mode === 'side') {
        mx = -fz * this.strafe;
        mz = fx * this.strafe;
      } else if (s.mode === 'push') {
        mx = fx;
        mz = fz;
      } else if (s.mode === 'back') {
        mx = -fx;
        mz = -fz;
      }
      const sp = s.mode === 'still' ? 0 : s.crouch ? 1.1 : 1.9;
      if (sp) {
        const i = nav.cell(a.set(o.pos.x + mx * 0.55, o.pos.y, o.pos.z + mz * 0.55), 0);
        if (i < 0) {
          this.strafe *= -1;
          if (s.mode !== 'side') s.mode = 'side';
        } else {
          this.direct = this.direct || new V();
          this.direct.set(mx * sp, 0, mz * sp);
          this.directT = 2;
        }
      }
      return;
    }
    if (k === 'cover') {
      if (!s.asked) {
        s.asked = true;
        this.coverT = G.time;
        const th = g.data?.pos || this.glance;
        s.c = nav.cover(o.pos, th, {
          team: o.team,
          rad: 6.5,
          avoid: live()
            .filter(q => q !== o && q.alive && q.team === o.team)
            .map(q => q.pos),
        });
        s.th = th.clone();
      }
      if (!s.c) {
        this.wantC = 1;
        if (G.time - g.t > 0.8) this.rethink = 0;
      } else {
        this.move(s.c.pos, RUN, { danger: 1.6 });
        if (this.arrived) {
          this.wantC = s.c.low || rnd() < 0.01 ? 1 : 0;
          this.watch = c.copy(s.th).setY(s.th.y + 1.3);
          this.watch = s.w ||= this.watch.clone();
          if (o.ammo < o.stats.mag * 0.6) this.reload();
          s.st = (s.st || 0) + dt;
          if (s.st > 0.8 && this.reloadT <= 0 && this.supp < 0.5) {
            const pp = Math.sin((s.st - 0.8) * 2.3);
            o.wantLean = pp > 0.2 ? (this.id2 ||= rnd() < 0.5 ? 1 : -1) : 0;
            if (s.c.low && pp > 0) this.wantC = 0;
          }
          if (s.st > R(2.6, 5) + (o.hp < 40 ? 2.5 : 0)) {
            this.rethink = 0;
            this.coverT = G.time;
            g.key = 'x';
          }
        }
      }
      return;
    }
    if (k === 'watchspot') {
      const n = g.data;
      this.stop();
      s.w ||= new V();
      s.w.copy(n.pos).y += 1.25;
      this.watch = s.w;
      if (s.c === undefined) {
        s.c = rnd() < 0.4;
        s.l = rnd() < 0.5 ? pick([-1, 1]) : 0;
      }
      this.wantC = s.c ? 1 : 0;
      o.wantLean = s.l * (Math.sin(G.time * 1.6 + this.ex) > -0.1 ? 1 : 0);
      this.tryWall(n);
      this.tryNade(n);
      return;
    }
    if (k === 'hunt') {
      const n = g.data;
      this.move(n.pos, G.time - n.t < 1.5 && this.aggr > 0.6 ? W + 0.5 : W * 0.8, { danger: 0.7, loose: 1.2 });
      this.careful = true;
      this.tryNade(n);
      this.tryWall(n);
      if (this.arrived || o.pos.distanceTo(n.pos) < 0.9) {
        n.t -= 6;
        this.sweep();
        this.rethink = 0.5;
      }
      return;
    }
    if (k === 'escort') {
      const L = g.data;
      if ((s.t = (s.t ?? 0) - dt) <= 0) {
        s.t = R(0.8, 1.6);
        const back = L.yaw + Math.PI + (this.slot % 2 ? 0.75 : -0.75) + R(-0.3, 0.3),
          r = 1.9 + this.slot * 0.8;
        const i = nav.cell(a.set(L.pos.x - Math.sin(back) * r, L.pos.y, L.pos.z - Math.cos(back) * r), 4);
        if (i >= 0) {
          const q = nav.pos(i);
          if (!s.p || (q.distanceTo(L.pos) > 0 && (s.p.distanceTo(L.pos) > 3.4 || o.pos.distanceTo(L.pos) > 4.5))) s.p = q;
        }
        s.sec = L.yaw + (this.slot % 2 ? 1 : -1) * R(0.4, 2.2);
      }
      if (s.p) this.move(s.p, L.vel.length() > 4 || o.pos.distanceTo(L.pos) > 7 ? RUN : L.vel.length() < 0.3 ? 2.2 : W, { loose: 0.5 });
      this.wantC = this.arrived && L.crouch > 0.5 ? 1 : 0;
      if (this.arrived) {
        s.w ||= new V();
        s.w.set(o.pos.x - Math.sin(s.sec) * 6, o.pos.y + 1.4, o.pos.z - Math.cos(s.sec) * 6);
        this.watch = s.w;
      } else this.watch = null;
      return;
    }
    if (k === 'stack') {
      const S = g.data,
        E = S.entry;
      if (!s.p) {
        const n = a.copy(E.out).sub(E.in).setY(0).normalize(),
          side = this.slot % 2 ? 1 : -1,
          off = (E.wall ? 1.5 : E.o.w / 2 + 0.55) + (this.slot >> 1) * 0.85;
        for (const q of [off, off + 0.5, 0.2]) {
          const i = nav.cell(b2.set(E.out.x - n.z * side * q + n.x * 0.25, E.out.y, E.out.z + n.x * side * q + n.z * 0.25), 2);
          if (i >= 0) {
            s.p = nav.pos(i);
            break;
          }
        }
        s.p ||= E.out.clone();
      }
      if (G.time < this.workT) {
        this.stop();
        this.watch = this.workAt;
        o.job = null;
        this.wantC = 0;
        return;
      }
      this.move(s.p, M.time < 60 ? RUN : hyp(o.pos, s.p) > 7 ? W : 2.2);
      this.careful = hyp(o.pos, s.p) < 7;
      if (this.arrived) {
        this.wantC = this.slot === 1 ? 1 : 0;
        this.watch =
          this.slot === 2
            ? (s.b ||= E.out
                .clone()
                .add(a.copy(E.out).sub(E.in).setY(0).setLength(8))
                .setY(E.out.y + 1.4))
            : (s.w ||= (E.wall ? E.wall.center : E.o.center).clone().setY(E.out.y + 1.35));
      }
      return;
    }
    if (k === 'stage') {
      const S = g.data,
        q = S.stage;
      if (!q) {
        this.move(S.entry.in, W);
        return;
      }
      if (G.time < this.workT) {
        this.stop();
        this.watch = this.workAt;
        return;
      }
      if (!s.p) {
        const n = a.copy(q.out).sub(q.in).setY(0).normalize(),
          sd = this.slot % 2 ? 1 : -1;
        for (const w of [1.1, 0.8, 1.5, 0.2]) {
          const i = nav.cell(b2.set(q.out.x - n.z * sd * w + n.x * (0.2 + (S.hot ? 0.9 : 0)), q.out.y, q.out.z + n.x * sd * w + n.z * 0.2), 2);
          if (i >= 0 && nav.room(nav.pos(i, c))?.id === nav.room(q.out)?.id) {
            s.p = nav.pos(i);
            break;
          }
        }
        s.p ||= q.out.clone();
      }
      if (S.members[0] !== o && S.phase === 'advance' && G.time - g.t < this.slot * 0.55) return;
      this.move(s.p, M.time < 60 ? W : 1.75, { danger: 1.3 });
      this.careful = true;
      this.slice = M.time > 50;
      if (this.arrived) {
        this.watch = s.w ||= q.floor ? q.at.clone().setY(q.out.y + 0.1) : (q.o ? q.o.center.clone() : q.wall.center.clone()).setY(q.out.y + 1.3);
        this.wantC = this.slot % 2;
      }
      return;
    }
    if (k === 'clear') {
      const rooms = siteRooms();
      if (!s.p || (this.arrived && (s.st = (s.st || 0) + dt) > R(1.6, 3.5))) {
        s.st = 0;
        s.n = (s.n ?? this.slot) + 1;
        const rm = rooms[s.n % rooms.length];
        s.p = nav.random(rm, 10);
        this.arrived = false;
      }
      if (s.p) this.move(s.p, 1.95, { danger: 0.8 });
      this.careful = true;
      this.slice = M.time > 45;
      if (this.arrived) this.sweep();
      return;
    }
    if (k === 'plant') {
      if (!s.p) {
        let bd = 1e9;
        for (const q of M.site.plant) {
          const D = Math.hypot(q[0] - o.pos.x, q[2] - o.pos.z) + rnd() * 3;
          if (D < bd) {
            bd = D;
            s.p = new V(...q);
          }
        }
        const i = nav.cell(s.p, 5);
        s.at = i >= 0 ? nav.pos(i) : s.p;
      }
      this.move(s.at, W, { danger: 0.6 });
      this.careful = true;
      if (hyp(o.pos, s.p) < 1.45 && Math.abs(o.pos.y - s.p.y) < 1 && (this.arrived || hyp(o.pos, s.at) < 0.45)) {
        this.stop();
        o.job = 'plant';
        this.watch = s.p;
        const r = M.aiInteract?.(o, 'plant', dt);
        if (!s.b) {
          s.b = 1;
          bark(o, 'planting', s.p);
          if (o.gear?.smoke > 0) use(o, 'smoke', { target: s.p.clone().add(a.set(R(-1, 1), 0, R(-1, 1))) });
        }
        if (r && !r.ok) {
          o.job = null;
          this.rethink = 0;
        }
      } else o.job = null;
      return;
    }
    if (k === 'post') {
      if (!s.p) {
        const rm = nav.room(M.plant.pos),
          adj = [...new Set(nav.openings.filter(q => q.rooms.includes(rm?.id)).flatMap(q => q.rooms))].filter(Boolean);
        s.p =
          nav.hold(this.slot % 2 ? pick(adj.length ? adj : siteRooms()) : pick(siteRooms()), M.plant.pos, {
            min: 2.4,
            max: 11,
            team: 'attack',
            taken: live()
              .filter(q => q !== o && q.alive && q.team === o.team)
              .map(q => q.pos),
          }) ||
          nav.random(pick(siteRooms())) ||
          o.pos.clone();
        s.o = nav.openings.filter(q => q.rooms.includes(rm?.id));
        s.life = R(8, 16);
      }
      this.move(s.p, W + 0.6);
      if (this.arrived) {
        this.cycle(s, dt, [M.plant.pos, ...s.o.map(q => q.center)]);
        this.wantC = this.slot % 2 ? 1 : 0;
        if ((s.life -= dt) < 0) s.p = null;
      } else this.careful = true;
      return;
    }
    if (k === 'task') {
      const t = g.data;
      if (t.done) {
        this.task = null;
        this.rethink = 0;
        return;
      }
      this.move(t.pos, RUN);
      if (G.time - g.t > 14) {
        t.done = true;
        t.by = null;
        this.task = null;
        this.rethink = 0;
        return;
      }
      if (this.arrived || (hyp(o.pos, t.pos) < 0.35 && Math.abs(o.pos.y - t.pos.y) < 0.6)) {
        this.stop();
        s.w ||= t.at.clone().setY(o.pos.y + 1.35);
        this.watch = s.w;
        s.t = (s.t || 0) + dt;
        o.job = s.t > 0.25 ? 'hammer' : null;
        if (s.t >= t.dur) {
          o.job = null;
          t.done = true;
          this.task = null;
          this.rethink = 0;
          if (t.kind === 'reinforce') {
            if (G.match.aiReinforce ? G.match.aiReinforce(o, t.p.id) : G.world.reinforce(t.p.id)) nav.setReinforced(t.p.id);
            G.audio.play?.('reinforce', { pos: t.at });
          } else {
            G.world.barricade(t.o.id);
            nav.touchOpening(t.o);
            if (o.gear?.wire > 0 && !t.o.outside && rnd() < 0.7) {
              use(o, 'wire', { point: t.pos.clone(), normal: new V(0, 1, 0) });
            }
          }
        }
      }
      return;
    }
    if (k === 'hold') {
      if (!s.p) {
        const L = nav.openings.filter(q => q.panel.kind === 'wall' && q.rooms.filter(r => siteRooms().includes(r)).length === 1);
        L.sort((x, y) => (x.barricaded ? 1 : 0) - (y.barricaded ? 1 : 0) + (rnd() - 0.5) * 1.6);
        L.sort((x, y) => (x.outside && !x.barricaded ? 1 : 0) - (y.outside && !y.barricaded ? 1 : 0));
        const taken = live()
          .filter(q => q !== o && q.alive && q.team === o.team)
          .map(q => q.brain?.goal?.s?.p || q.pos);
        let w = null;
        for (const q of L.slice(0, 5)) {
          const rm = q.rooms.find(r => siteRooms().includes(r));
          s.p = nav.hold(rm, q.center, { min: 2.4, max: 8.5, taken });
          if (s.p) {
            w = q;
            break;
          }
        }
        s.p ||= nav.random(pick(siteRooms())) || o.pos.clone();
        s.ws = [w || L[0], ...L.filter(q => q !== w && q.rooms.some(r => r === nav.room(s.p)?.id))]
          .filter(Boolean)
          .slice(0, 4)
          .map(q => q.center.clone());
        s.life = R(11, 26);
        s.c = rnd() < 0.45;
        if (o.gear?.mine > 0 && w && w.panel.kind === 'wall') s.mine = w;
      }
      this.move(s.p, M.phase === 'prep' ? W + 0.8 : 2.4);
      if (this.arrived) {
        this.cycle(s, dt, s.ws);
        this.wantC = s.c ? 1 : 0;
        const con = known(this, 6);
        if (con && con.pos.distanceTo(o.pos) < 12) {
          this.watch = s.cw ||= new V();
          s.cw.copy(con.pos).y += 1.2;
          o.wantLean = Math.sin(G.time * 1.3 + this.ex) > 0.45 ? 1 : Math.sin(G.time * 1.3 + this.ex) < -0.6 ? -1 : 0;
          this.tryWall(con);
          this.tryNade(con);
        }
        if (o.ammo < o.stats.mag * 0.7) this.reload();
        if (M.phase === 'action' && (s.life -= dt) < 0) {
          s.p = null;
          s.cw = null;
        }
      } else this.careful = true;
      return;
    }
    if (k === 'roam') {
      if (!s.p) {
        const S = new Set(siteRooms()),
          A = nav.inside.filter(r => !S.has(r.id)),
          mid = M.site.plant[0];
        A.sort(
          (x, y) =>
            Math.hypot((x.min[0] + x.max[0]) / 2 - mid[0], (x.min[2] + x.max[2]) / 2 - mid[2]) +
            Math.abs(x.min[1] - mid[1]) * 1.4 -
            (Math.hypot((y.min[0] + y.max[0]) / 2 - mid[0], (y.min[2] + y.max[2]) / 2 - mid[2]) + Math.abs(y.min[1] - mid[1]) * 1.4),
        );
        const con = known(this, 8);
        let rm = pick(A.slice(0, 6));
        if (con && rnd() < 0.6) {
          const cr = nav.room(con.pos),
            nb =
              cr &&
              nav.openings
                .filter(q => q.rooms.includes(cr.id))
                .flatMap(q => q.rooms)
                .filter(r => r && r !== cr.id && !nav.roomById(r).outdoor);
          if (nb?.length) rm = nav.roomById(pick(nb));
        }
        if (!rm) rm = nav.roomById(siteRooms()[0]);
        const L = nav.openings.filter(q => q.panel.kind === 'wall' && q.rooms.includes(rm.id)),
          w = L.length ? pick(L.filter(q => !q.outside)) || pick(L) : null;
        s.p = (w && nav.hold(rm, w.center, { min: 1.8, max: 8 })) || nav.random(rm) || o.pos.clone();
        s.ws = [w, ...L.filter(q => q !== w)]
          .filter(Boolean)
          .slice(0, 3)
          .map(q => q.center.clone());
        s.life = R(9, 22);
        s.c = rnd() < 0.35;
      }
      this.move(s.p, known(this, 8) ? SN + 0.5 : W * 0.85);
      this.careful = true;
      if (this.arrived) {
        this.cycle(s, dt, s.ws);
        this.wantC = s.c ? 1 : 0;
        const con = known(this, 5);
        if (con) {
          this.tryWall(con);
          this.tryNade(con);
        }
        if ((s.life -= dt) < 0) s.p = null;
      }
      return;
    }
    if (k === 'retake') {
      const tgt = M.plant.state === 'planted' ? M.plant.pos : new V(...M.site.plant[0]);
      if (!s.p || (this.arrived && (s.st = (s.st || 0) + dt) > 3.5)) {
        s.st = 0;
        s.p =
          nav.hold(nav.room(tgt) || siteRooms()[0], tgt, {
            min: 1.6,
            max: 7,
            taken: live()
              .filter(q => q !== o && q.alive && q.team === o.team)
              .map(q => q.pos),
          }) || tgt.clone();
        this.arrived = false;
      }
      this.move(s.p, o.pos.distanceTo(tgt) > 9 ? RUN * 0.92 : W, { danger: 0.5, drop: 0.8 });
      this.careful = true;
      if (this.arrived) this.sweep();
      return;
    }
    if (k === 'defuse') {
      const q = M.plant.pos;
      if (!s.at) {
        const i = nav.cell(q, 5);
        s.at = i >= 0 ? nav.pos(i) : q.clone();
      }
      this.move(s.at, W + 0.7, { danger: 0.35, drop: 0.8 });
      this.careful = true;
      if (hyp(o.pos, q) < 1.45 && Math.abs(o.pos.y - q.y) < 1.1) {
        this.stop();
        o.job = 'defuse';
        this.watch = q;
        const r = M.aiInteract?.(o, 'defuse', dt);
        if (!s.b) {
          s.b = 1;
          bark(o, 'defusing', q);
        }
        if (r && !r.ok) {
          o.job = null;
          this.rethink = 0;
        }
      } else o.job = null;
      return;
    }
  }
  cycle(s, dt, pts) {
    if (!pts?.length) return;
    if ((this.watchT -= dt) <= 0 || !this.watch) {
      this.watchT = R(2.2, 5.5);
      s.wi = rnd() < 0.6 ? 0 : (s.wi || 0) + 1;
      s.wp ||= new V();
      s.wp.copy(pts[s.wi % pts.length]);
      if (s.wp.y < this.op.pos.y + 1.0) s.wp.y = this.op.pos.y + 1.3;
      this.watch = s.wp;
    }
  }
  sweep() {
    if (G.time < (this.swT || 0)) return;
    this.swT = G.time + R(0.5, 1.1);
    this.swA = (this.swA ?? this.op.aimY) + pick([-1, 1]) * R(0.7, 1.9);
    this.watch = (this.sw ||= new V()).set(this.op.pos.x - Math.sin(this.swA) * 5, this.op.pos.y + 1.35, this.op.pos.z - Math.cos(this.swA) * 5);
  }
  tryNade(n) {
    if (
      G.time - (team(this.op.team).actT || G.time) < 16 ||
      (this.out && this.squad?.phase === 'approach') ||
      G.time < this.nadeT ||
      !this.op.gear ||
      this.op.stunT > 0
    )
      return;
    this.nadeT = G.time + R(2.5, 5) / this.sk.nade;
    const o = this.op,
      D = n.pos.distanceTo(o.pos),
      y = o.gear;
    if (D < 4.2 || D > 14 || Math.abs(n.pos.y - o.pos.y) > 1.6 || G.time - n.t > 4) return;
    const k = y.frag > 0 ? 'frag' : y.flash > 0 ? 'flash' : y.c4 > 0 ? 'c4' : y.impact > 0 && rnd() < 0.5 ? 'impact' : null;
    if (!k) return;
    for (const q of live()) if (q.alive && q.team === o.team && q.pos.distanceTo(n.pos) < 4.5) return;
    a.copy(n.pos).sub(o.eye);
    a.y += 0.8;
    const L = a.length();
    const h = G.world.raycast(o.eye, a.divideScalar(L), L, { ignoreGlass: true });
    let tgt = n.pos;
    if (h && h.dist < L * 0.75) {
      let q = null;
      for (const w of nav.openings)
        if (
          w.panel.kind === 'wall' &&
          !w.barricaded &&
          w.center.distanceTo(n.pos) < 4.5 &&
          G.world.los(o.eye, e.copy(w.center).setY(w.center.y + (w.kind === 'window' ? 0.5 : 1.3)))
        ) {
          q = w;
          break;
        }
      if (!q) return;
      tgt = q.sides.reduce((x, z) => (x.distanceTo(n.pos) < z.distanceTo(n.pos) ? x : z));
    }
    use(o, k, { target: tgt.clone() });
  }
  tryWall(n) {
    // shoot through soft walls when a fresh sound puts someone behind them
    if (
      this.out ||
      G.time - (team(this.op.team).actT || G.time) < 8 ||
      this.wall ||
      G.time - n.t > 1.6 ||
      this.target ||
      this.reloadT > 0 ||
      this.op.ammo < 9 ||
      G.time < (this.wallT || 0)
    )
      return;
    this.wallT = G.time + R(1.2, 3);
    const o = this.op;
    if (rnd() > 0.28 + this.aggr * 0.4 || n.pos.distanceTo(o.pos) > 11) return;
    a.copy(n.pos);
    a.y += 1.05;
    b2.copy(a).sub(o.eye);
    const L = b2.length();
    b2.divideScalar(L);
    const h = G.world.raycast(o.eye, b2, L, { bullet: true, ignoreGlass: true });
    if (!h || h.kind !== 'panel') return;
    const p = nav.panels[h.panel?.id ?? h.panel?.def?.id];
    if (!p || p.type !== 'soft' || p.reinforced || h.surface === 'metal') return;
    for (const q of live())
      if (q.alive && q.team === o.team && q !== o) {
        c.copy(q.pos)
          .setY(q.pos.y + 1)
          .sub(o.eye);
        const t = c.dot(b2);
        if (t > 0 && t < L + 2 && c.addScaledVector(b2, -t).length() < 0.9) return;
      }
    this.wall = { p: a.clone(), n: R(4, 9) | 0, until: G.time + 2.2 };
    bark(o, 'wallbang');
  }
  reload() {
    const o = this.op;
    if (this.reloadT > 0 || o.ammo >= (o.stats.mag || 30)) return;
    this.reloadT = o.stats.reload || 2.2;
    o.rig.play('reload', this.reloadT);
    this.wall = null;
    bark(o, 'reload');
    G.emit('reload', { own: false, op: o, stage: 'out', pos: o.pos });
  }

  frame(dt) {
    const o = this.op,
      M = G.match;
    if (o.downed || o.riseT > G.time) return G.downed.frame(this, dt);
    this.alert = Math.max(0, this.alert - dt * 0.06);
    this.supp = Math.max(0, this.supp - dt * 0.55);
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) {
      o.ammo = o.stats.mag || 30;
      G.emit('reload', { own: false, op: o, stage: 'in', pos: o.pos });
    }
    if (o.vault) {
      this.aim(dt);
      return;
    }
    if (o.stunT > 0) {
      o.want.set(Math.sin(G.time * 2.1 + this.ex) * 0.7, 0, Math.cos(G.time * 1.7 + this.ex) * 0.7);
      o.wantCrouch = o.stunKind === 'flash' && this.nerve < 0.8 ? 1 : 0;
      o.job = null;
      this.aim(dt);
      return;
    }
    if ((this.tick -= dt) <= 0) {
      const st = 0.1 + this.tick * -1;
      this.tick = 0.1;
      if (M.phase === 'action' || M.phase === 'prep') this.perceive(Math.min(0.2, st));
    }
    if ((this.rethink -= dt) <= 0) {
      this.rethink = R(0.18, 0.3);
      this.think();
    }
    this.directT = Math.max(0, (this.directT || 0) - 1);
    this.run(dt);
    if (!this.target && o.ammo < (o.stats.mag || 30) * 0.35 && G.time - (this.seenAny || 0) > 2.2) this.reload();
    if (o.ammo <= 0) this.reload();
    if (this.target) this.seenAny = G.time;
    this.follow(dt);
    if (G.time < this.duckT) this.wantC = 1;
    if (o.job === 'plant' || o.job === 'defuse') this.wantC = 1;
    o.wantCrouch = this.wantC || 0;
    this.aim(dt);
    this.shoot(dt);
  }
  follow(dt) {
    const o = this.op;
    if (this.req?.done) {
      const p = this.req.path;
      this.req = null;
      if (p) {
        this.path = p;
        this.pi = p.length > 1 ? 1 : 0;
        this.noPath = 0;
      } else {
        this.noPath = (this.noPath || 0) + 1;
        if (this.noPath > 3) {
          this.hasDest = false;
          this.rethink = 0;
          if (this.goal) {
            this.goal.s = {};
          }
          this.noPath = 0;
        }
      }
    }
    if (this.arrived && !this.target && !o.job && !['stack', 'stage', 'task', 'gather', 'idle', 'order'].includes(this.goal?.k) && (this.wallT2 -= dt) < 0) {
      // never loiter in a doorway, never study a wall
      this.wallT2 = 0.55;
      const q = nav.doorNear(o.pos, 0.75);
      if (q) {
        const e2 = q.sides.reduce((x, z) => (x.distanceTo(o.pos) < z.distanceTo(o.pos) ? x : z)),
          i = nav.cell(a.copy(e2).add(b2.copy(e2).sub(q.center).setY(0).setLength(1.1)), 3);
        if (i >= 0) {
          nav.pos(i, (this.step2 ||= new V()));
          this.stepT = 0.7;
        }
      }
      a.set(-Math.sin(o.aimY), 0, -Math.cos(o.aimY));
      const h = G.world.raycast(o.eye, a, 1.5, {});
      if (h && !o.wantLean) {
        let bd = h.dist + 0.6,
          by = null;
        for (let k = 0; k < 7; k++) {
          const y = o.aimY + (k + 1) * 0.785;
          a.set(-Math.sin(y), 0, -Math.cos(y));
          const z = G.world.raycast(o.eye, a, 9, {}),
            D = z ? z.dist : 9;
          if (D + rnd() > bd) {
            bd = D;
            by = y;
          }
        }
        if (by !== null) {
          this.watch = (this.fw ||= new V()).set(o.pos.x - Math.sin(by) * bd, o.pos.y + 1.35, o.pos.z - Math.cos(by) * bd);
          this.watchT = R(2, 4);
        }
      }
    }
    o.want.set(0, 0, 0);
    o.sprint = false;
    if (this.stepT > 0 && (this.arrived || !this.path)) {
      this.stepT -= dt;
      a.copy(this.step2).sub(o.pos).setY(0);
      if (a.length() > 0.1) o.want.copy(a).setLength(1.5);
      this.avoid();
      return;
    }
    if (this.directT > 0) {
      o.want.copy(this.direct);
      this.avoid(dt);
      return;
    }
    if (!this.hasDest || !this.path || o.job) {
      this.avoid(dt);
      return;
    }
    let n = this.path[this.pi];
    if (!n) {
      this.arrived = true;
      this.path = null;
      return;
    }
    const last = this.pi === this.path.length - 1,
      D = hyp(o.pos, n);
    if (n.kind === 'vault') {
      this.vault(n);
      return;
    }
    if (n.kind === 'break' && n.opening?.barricaded && hyp(o.pos, n.opening.center) < 1.25) {
      this.smash(n.opening, dt);
      return;
    }
    if (n.kind === 'drop') {
      a.copy(n).sub(o.pos).setY(0);
      if (o.pos.y < n.y + 0.6) {
        this.pi++;
        this.dropT = 0;
        return;
      }
      o.want.copy(a.setLength(2));
      if (o.grounded && (this.dropT = (this.dropT || 0) + dt) > 1.6) {
        this.dropT = 0;
        nav.ban(n.ban);
        this.ask();
      }
      return;
    }
    this.dropT = 0;
    if (D < (last ? 0.16 : n.kind === 'break' ? 0.3 : 0.34) && Math.abs(o.pos.y - n.y) < 1.1) {
      this.pi++;
      if (last) {
        this.arrived = true;
        this.path = null;
        return;
      }
      n = this.path[this.pi];
      if (n.kind === 'vault' || n.kind === 'drop') return;
    }
    const br = nav.barricadedAt(o.pos) || (n.kind === 'break' ? n.opening : null);
    if (br?.barricaded && hyp(o.pos, br.center) < 1.05) {
      this.smash(br, dt);
      return;
    }
    a.copy(n).sub(o.pos).setY(0);
    const L = a.length() || 1;
    let sp = this.speed * (o.stats.moveMul ?? 1);
    if (this.careful && !this.target && known(this, 4)) sp = Math.min(sp, 2.3);
    if (this.reloadT > 0) sp = Math.min(sp, 3);
    if (last && L < 0.8) sp = Math.min(sp, 1 + L * 3);
    if (this.doorway()) {
      this.avoid();
      this.progT = 0;
      this.lastP.copy(o.pos);
      return;
    }
    if (this.careful && !this.target)
      for (const m of live())
        if (m !== o && standing(m) && m.team === o.team && m.id < o.id && Math.abs(m.pos.y - o.pos.y) < 1) {
          b2.copy(m.pos).sub(o.pos).setY(0);
          const D = b2.length();
          if (D < 1.7 && b2.dot(a) > 0.6 * D * L) sp *= D < 1.15 ? 0.12 : 0.5;
        }
    const run = sp > 4.1 && !this.target;
    o.sprint = run;
    o.want.copy(a).multiplyScalar(sp / L);
    this.avoid(dt);
    // progress watchdog: sidestep → repath → snap to the grid
    if ((this.progT += dt) > 0.5) {
      const mv = this.lastP.distanceTo(o.pos),
        exp = Math.min(sp * (o.slow ?? 1), 2) * this.progT * 0.22;
      this.progT = 0;
      this.lastP.copy(o.pos);
      if (mv < exp && o.stagger <= 0) {
        this.stuck++;
        debug.stuck++;
        if (this.stuck === 2) {
          this.ask();
        }
        if (this.stuck >= 3) {
          this.side = { t: 0.5, x: R(-1, 1), z: R(-1, 1) };
          this.ask();
          debug.repath++;
        }
        if (this.stuck >= 7) {
          const i = nav.cell(o.pos, 5);
          if (i >= 0) {
            nav.pos(i, a);
            o.pos.copy(a);
            debug.snaps++;
          }
          this.stuck = 0;
          this.hasDest = false;
          this.goal && (this.goal.s = {});
        }
      } else this.stuck = Math.max(0, this.stuck - 1);
    }
    if (this.side) {
      o.want.x += this.side.x * 2;
      o.want.z += this.side.z * 2;
      if ((this.side.t -= dt) < 0) this.side = null;
    }
  }
  // pie the doorway: the first one there stops short, muzzle up, looks through, then goes. The room is then 'seen' for the whole squad.
  doorway() {
    const o = this.op,
      S = this.squad;
    if (!this.slice || this.target || !this.path) return false;
    if (G.time < this.pauseT) {
      o.high = 1;
      const q = this.pq;
      this.watch = (this.pw ||= new V()).copy(q.center).setY(o.pos.y + 1.3);
      const sd = Math.sin((this.pauseT - G.time) * 2.4);
      o.wantLean = sd > 0.35 ? 1 : sd < -0.35 ? -1 : 0;
      return true;
    }
    const M2 = S?.seen || (this.seenD ||= new Map()),
      n = this.path[this.pi];
    if (!n) return false;
    for (const q of nav.openings) {
      if (q.panel.kind !== 'wall' || q.kind === 'window' || q.w > 1.9 || Math.abs(q.center.y - o.pos.y) > 1) continue;
      const D = hyp(q.center, o.pos);
      if (D > 1.75 || D < 0.7) continue;
      a.copy(n).sub(o.pos).setY(0).normalize();
      if (b2.copy(q.center).sub(o.pos).setY(0).normalize().dot(a) < 0.5) continue;
      o.high = 1;
      if (G.time - (M2.get(q.id) ?? -99) < 30) return false;
      M2.set(q.id, G.time);
      this.pq = q;
      this.pauseT = G.time + R(1.6, 3.4) * (this.aggr > 0.7 ? 0.6 : 1);
      return true;
    }
    return false;
  }
  avoid() {
    const o = this.op,
      mv = o.want.length(),
      pl = G.player?.op;
    if (pl !== o && standing(pl) && pl.team === o.team && Math.abs(pl.pos.y - o.pos.y) < 1.6) {
      const dx = o.pos.x - pl.pos.x,
        dz = o.pos.z - pl.pos.z,
        D = Math.hypot(dx, dz) || 0.01,
        fx = -Math.sin(pl.yaw),
        fz = -Math.cos(pl.yaw),
        al = dx * fx + dz * fz,
        sd = dx * -fz + dz * fx;
      if (this.goal?.k === 'order' && mv > 0.3) {
        // on a drawn route he slips past you instead of being held back
        const c2 = (dz * o.want.x - dx * o.want.z >= 0 ? 1 : -1) * (D < 0.8 ? 1.5 : 0);
        o.want.x += (dz / D) * c2;
        o.want.z -= (dx / D) * c2;
      } else if (al > 0.2 && al < 7 && Math.abs(sd) < 0.55 && !o.job) {
        const k = (sd >= 0 ? 1 : -1) * (al < 3 ? 2.6 : 1.5);
        o.want.x += -fz * k;
        o.want.z += fx * k;
      } else if (D < 1.25 && !o.job) {
        const k = (4.4 * (1.25 - D)) / D;
        o.want.x += dx * k;
        o.want.z += dz * k;
      }
    }
    for (const n of live()) {
      if (n === o || !n.alive || n.dn?.claim === o || Math.abs(n.pos.y - o.pos.y) > 1) continue;
      const dx = o.pos.x - n.pos.x,
        dz = o.pos.z - n.pos.z,
        D = Math.hypot(dx, dz);
      if (D > 0.95) continue;
      const k = 1 - D / 0.95,
        nx = D > 0.01 ? dx / D : rnd() - 0.5,
        nz = D > 0.01 ? dz / D : rnd() - 0.5;
      if (mv > 0.3) {
        const w = o.id > n.id && n.vel.lengthSq() > 0.3 ? 1.6 : 1;
        o.want.x += (nx * 1.6 - nz * 1.1) * k * w;
        o.want.z += (nz * 1.6 + nx * 1.1) * k * w;
      } else if (D < 0.6 && !o.job) {
        o.want.x += nx * k * 2.4;
        o.want.z += nz * k * 2.4;
      }
    }
  }
  smash(w, dt) {
    const o = this.op;
    this.stuck = 0;
    this.progT = 0;
    a.copy(w.center).sub(o.pos).setY(0);
    this.watch = (this.bw ||= new V()).copy(w.center);
    this.bw.y = o.pos.y + 1.25;
    this.watchT = 0.3;
    if (hyp(o.pos, w.center) > 0.95) o.want.copy(a).setLength(1.2);
    if ((this.breakT -= dt) > 0) return;
    this.breakT = 0.72;
    o.rig.play('melee', 0.5);
    a.copy(w.center);
    a.y = o.pos.y + R(0.9, 1.5);
    a.sub(o.eye).normalize();
    G.world.melee(o.eye, a, 1.4);
    G.emit('noise', { pos: o.pos, loud: 0.8, team: o.team });
    nav.touchOpening(w);
    w.hits = (w.hits || 0) + 1;
    if (w.hits > 3) {
      w.hits = 0;
      G.world.removeBarricade?.(w.id);
      nav.touchOpening(w);
    }
  }
  vault(n) {
    const o = this.op,
      w = n.opening;
    if (w && (w.glass || w.barricaded)) {
      this.smash(w, 1 / 60);
      if (w.glass && this.breakT > 0.6) {
        a.copy(w.center);
        a.y += 0.6;
        a.sub(o.eye).normalize();
        const h = G.world.raycast(o.eye, a, 1.8, {});
        if (h?.kind === 'glass') G.world.impact(h, { dir: a, energy: 1, damage: 60, caliber: 3, shooter: o });
        if (((w.gt = (w.gt || 0) + 1), w.gt > 2)) {
          w.glass = false;
          w.gt = 0;
        }
      }
      return;
    }
    const from = this.path[this.pi - 1] || o.pos;
    if (hyp(o.pos, from) > 0.35) {
      a.copy(from).sub(o.pos).setY(0);
      o.want.copy(a).setLength(1.8);
      if ((this.vt = (this.vt || 0) + 1) < 60) return;
    }
    this.vt = 0;
    o.vault = { from: o.pos.clone(), to: n.clone(), top: n.top ?? o.pos.y + 1, t: 0, dur: 0.78 };
    G.emit('vault', { op: o, own: false, pos: o.pos });
    this.pi++;
    if (this.pi >= this.path.length) {
      this.arrived = true;
      this.path = null;
    }
  }

  // ---- where to look, how the muzzle gets there, and when to press the trigger
  aim(dt) {
    const o = this.op,
      sk = this.sk,
      n = this.target;
    let ty = o.aimY,
      tp = 0,
      stiff = sk.stiff * 0.42,
      up = 1,
      ads = 0;
    if (this.supp > 1.05 && this.nerve < 1 && !(o.duckT > G.time) && rnd() < dt * 1.6) o.duckT = G.time + R(0.35, 0.8);
    this.ex += dt;
    const face = (p, eye = o.eye) => {
      const dx = p.x - eye.x,
        dy = p.y - eye.y,
        dz = p.z - eye.z;
      ty = Math.atan2(-dx, -dz);
      tp = Math.atan2(dy, Math.hypot(dx, dz));
    };
    if (o.stunT > 0) {
      ty = o.aimY + Math.sin(this.ex * 2.3) * 1.2;
      tp = Math.sin(this.ex * 1.7) * 0.3;
      stiff = 14;
    } else if (n) {
      // delayed tracking of the visible body part plus a wandering error that settles over time
      const P = this.seen.get(n)?.part;
      this.part === 'head' || P === 'head' ? a.copy(n.eye) : P === 'low' ? a.set(n.pos.x, n.pos.y + (n.downed ? 0.2 : 0.6), n.pos.z) : chest(n, a);
      if (P === 'chest' && this.part !== 'head') a.y += 0.06;
      this.tp.lerp(a, 1 - Math.exp(-dt / sk.lag));
      face(this.tp);
      const D = o.pos.distanceTo(n.pos),
        sp = Math.hypot(n.vel.x, n.vel.z),
        own = Math.hypot(o.vel.x, o.vel.z),
        pl = G.player?.op,
        mate = pl && pl.alive && pl.team === o.team && pl.pos.distanceTo(n.pos) < 12 ? 1.5 : 1;
      const fl =
        sk.e1 *
        (n.isPlayer ? 1 : 1.75) *
        (1 + clamp(D - 10, 0, 12) * 0.14) *
        (1 + sp * 0.16 + own * 0.16 + this.supp * 1.1 + (G.time - (this.hurtT || -9) < 0.6 ? 1 : 0)) *
        mate *
        (o.crouch > 0.5 ? 0.85 : 1);
      this.err += (fl - this.err) * (1 - Math.exp(-sk.settle * dt));
      const w = this.ex * 2.6;
      ty += this.err * (Math.sin(w) * 0.75 + Math.sin(w * 2.37 + 1) * 0.5);
      tp += this.err * (Math.cos(w * 1.21) * 0.55 + Math.sin(w * 1.9 + 2) * 0.3);
      stiff = sk.stiff;
      ads = D > 3.2 ? 1 : 0.4;
    } else if (this.droneT && this.droneS && G.time > this.droneS - 0.35 && !o.job) {
      face(a.copy(this.droneT).setY(this.droneT.y + 0.08));
      const w = this.ex * 3.1;
      ty += Math.sin(w) * 0.022;
      tp += Math.cos(w * 1.4) * 0.016;
      stiff = sk.stiff * 0.8;
      ads = 0.8;
    } else if (this.wall) {
      face(this.wall.p);
      const w = this.ex * 3;
      ty += Math.sin(w) * 0.035;
      tp += Math.cos(w * 1.3) * 0.03;
      stiff = sk.stiff * 0.8;
      ads = 0.7;
    } else {
      let p = null;
      const con = known(this, 5);
      if (o.job) p = this.watch;
      else if (G.time < this.glanceT) {
        p = this.glance;
        stiff = sk.stiff * 0.55;
      } else if (con && !this.lockAim && con.pos.distanceTo(o.pos) < 15 && this.goal?.k !== 'task' && !(this.path && this.speed > 4)) {
        p = e.copy(con.pos);
        p.y += 1.25;
        ads = 0.6;
      } else if (this.watch && (this.arrived || !this.path)) p = this.watch;
      else if (this.path) {
        // look down the route; check blind corners when stepping into a room
        const r = nav.room(o.pos);
        if (r && r.id !== this.roomId) {
          this.roomId = r.id;
          if (this.careful) {
            this.corners = [
              [r.min[0], r.min[2]],
              [r.max[0], r.min[2]],
              [r.min[0], r.max[2]],
              [r.max[0], r.max[2]],
            ]
              .map(q => new V(q[0], o.pos.y + 1.2, q[1]))
              .filter(q => hyp(q, o.pos) > 1.4 && Math.abs(wrapAngle(Math.atan2(-(q.x - o.pos.x), -(q.z - o.pos.z)) - o.aimY)) > 0.35)
              .sort((x, y) => hyp(x, o.pos) - hyp(y, o.pos))
              .slice(0, 2);
            this.cT = 0;
          }
        }
        if (this.corners.length && this.speed < 4) {
          p = this.corners[0];
          this.cT = (this.cT || 0) + dt;
          if (this.cT > 0.48) {
            this.corners.shift();
            this.cT = 0;
          }
          stiff = sk.stiff * 0.6;
        } else {
          let k = this.pi;
          while (k < this.path.length - 1 && hyp(this.path[k], o.pos) < 2.6) k++;
          const q = this.path[k];
          if (q && hyp(q, o.pos) > 0.4) {
            p = e.copy(q);
            p.y += 1.4;
          }
        }
        if (this.speed > 4) up = 0;
        else if (!con && this.alert < 0.75 && !o.high) up = 0;
      }
      if (p) face(p);
      this.lookWander += dt;
      ty += Math.sin(this.lookWander * 0.8) * 0.05 + Math.sin(this.lookWander * 1.9) * 0.02;
      tp += Math.sin(this.lookWander * 0.6) * 0.02;
      if (this.goal?.k === 'idle' && this.relax) {
        up = 0;
        stiff = 16;
      } else if (this.goal?.k === 'task' || this.goal?.k === 'gather') up = 0;
      else if (this.goal?.k === 'hold' && G.match.phase === 'prep') up = 0.2;
    }
    const D0 = wrapAngle(ty - this.ay.x),
      h = Math.min(dt, 0.034),
      z = 0.8 * 2 * Math.sqrt(stiff);
    this.ay.v += (clamp(D0, -1.1, 1.1) * stiff - this.ay.v * z) * h;
    this.ap.v += ((clamp(tp, -1.35, 1.35) - this.ap.x) * stiff - this.ap.v * z) * h;
    this.ay.v = clamp(this.ay.v, -9, 9);
    this.ay.x += this.ay.v * h;
    this.ap.x += this.ap.v * h;
    this.recP = damp(this.recP, 0, 6.5, dt);
    this.recY = damp(this.recY, 0, 7, dt);
    this.fireLine = Math.abs(D0) + Math.abs(tp - this.ap.x);
    o.aimY = this.ay.x + this.recY;
    o.aimP = clamp(this.ap.x + this.recP, -1.4, 1.4);
    o.yaw = o.aimY;
    o.pitch = o.aimP;
    o.aimUp = damp(o.aimUp, up, n ? 13 : 8, dt);
    o.ads = damp(o.ads, n || this.wall ? ads : ads * 0.5, 9, dt);
    if (up < 0.5) {
      o.lookY = Math.sin(this.ex * 0.7) * 0.4;
    } else o.lookY = 0;
  }
  shoot() {
    const o = this.op,
      st = o.stats,
      n = this.target;
    if (
      this.reloadT > 0 ||
      o.ammo <= 0 ||
      o.stunT > 0.1 ||
      o.sprint ||
      o.aimUp < 0.7 ||
      G.time < this.nextShot ||
      G.time < this.pause ||
      o.job ||
      o.duckT > G.time
    )
      return;
    const dr = this.droneT && !n && this.droneS && G.time > this.droneS;
    if (!canFight(o) || (G.match.phase !== 'action' && !(dr && G.match.phase === 'prep'))) return;
    if (n && G.time < this.fireAt) return;
    let want = false,
      D = 8;
    if (dr) {
      D = o.eye.distanceTo(this.droneT);
      want = this.fireLine < 0.07;
    } else if (n && this.seen.get(n)?.vis) {
      D = o.pos.distanceTo(n.pos);
      chest(n, a);
      if (this.seen.get(n).part === 'head') a.copy(n.eye);
      const y = Math.atan2(-(a.x - o.eye.x), -(a.z - o.eye.z)),
        p = Math.atan2(a.y - o.eye.y, Math.hypot(a.x - o.eye.x, a.z - o.eye.z)),
        off = Math.hypot(wrapAngle(y - o.aimY), p - o.aimP);
      want = off < Math.atan(0.34 / D) + 0.014 + (st.pellets > 1 ? 0.03 : 0) + this.err * 0.5;
    } else if (n || (this.lastT?.alive && G.time - this.lostT < 0.32 && this.burst > 0)) want = true;
    else if (this.wall) {
      D = o.eye.distanceTo(this.wall.p);
      if (this.wall.n <= 0 || G.time > this.wall.until) {
        this.wall = null;
        return;
      }
      want = this.fireLine < 0.12;
    }
    if (!want) return;
    d.set(-Math.sin(o.aimY) * Math.cos(o.aimP), Math.sin(o.aimP), -Math.cos(o.aimY) * Math.cos(o.aimP));
    const f = G.ops.raycast(o.eye, d, D + 1, o);
    if (f && f.op.team === o.team) {
      this.pause = G.time + 0.15;
      this.strafeT = 0;
      return;
    }
    if (this.burst <= 0)
      this.burst = Math.max(1, Math.round((D < 5 ? R(6, 13) : D < 13 ? R(3, 6) : R(1.6, 3.6)) * this.sk.burst * (st.auto ? 1 : 0.5)));
    if (G.time < this.first) {
      o.aimY += R(-1, 1) * this.err * 0.7;
      o.aimP += R(-0.4, 1) * this.err * 0.5;
    }
    G.ops.shoot(o);
    o.ammo--;
    if (this.wall) this.wall.n--;
    this.burst--;
    const iv = 60 / (st.rpm || 600);
    this.nextShot = G.time + (st.auto ? iv : Math.max(iv, R(0.17, 0.3)));
    this.recP += (st.recoilV || 0.01) * R(0.5, 0.85);
    this.recY += (st.recoilH || 0.004) * R(-1, 1);
    if (this.burst <= 0) this.pause = G.time + (R(0.13, 0.42) * (D > 10 ? 1.4 : 0.8)) / this.sk.burst;
  }
}
let gt = 0;
export function aiTick(dt) {
  if (!nav.version || !G.match) return;
  if (G.match.phase === 'action' && (gt -= dt) <= 0) {
    gt = 0.15;
    const P = plan('attack');
    if (P.squads)
      for (const S of P.squads)
        if (!(standing(S.escort) && G.time - (S.moveT || G.time) < 14 && G.match.time > 40)) squadUpdate(S, P);
        else S.t = G.time;
  }
  if (G.match.phase === 'prep') plan('attack');
  updateDrones(dt, (t, en, p, by) => report(t, en, p, false, by, 0.7));
  for (const o of live()) if (o.brain && o.alive) o.brain.frame(dt);
}
// for src/squad: drop the current team plan so it is made again around the men who have orders
export function replan(t) {
  team(t).siteId = team(t).squads = null;
  for (const o of live()) if (o.team === t && o.brain) o.brain.squad = null;
}
export { charge, use, known, team, plan };
