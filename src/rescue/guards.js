// Guards who think it is a quiet night: where they stand, the rounds they walk, what makes them look up, and how word gets about once one of
// them has seen something. After that they are ordinary defenders (ops/ai.js), and from the moment the hostage is on the move they come after them.
import * as THREE from 'three';
import { G, clamp, standing, wrapAngle } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { placeName } from '../ops/know.js';
import { plan, team, known } from '../ops/ai.js';
import { gatesOf, eyeAt, survey, pickPost } from '../ops/posts.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  pick = L => L[(rnd() * L.length) | 0],
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  S = () => G.job || G.rescue; // the Huntdown uses these men too
let plans = [];
const mid = r => new V((r.min[0] + r.max[0]) / 2, r.min[1], (r.min[2] + r.max[2]) / 2);
// spots round the outside of the house for the man in the garden: in front of its doors and windows, in order, well away from where we wait
function garden(start) {
  const L = [];
  for (const o of nav.openings) {
    if (!o.outside || o.panel.kind !== 'wall') continue;
    const i = o.rooms[0] && !nav.roomById(o.rooms[0])?.outdoor ? 1 : 0,
      n = a.copy(o.sides[i]).sub(o.center).setY(0).normalize(),
      c = nav.cell(b.copy(o.sides[i]).addScaledVector(n, 2.2), 1.5, true);
    if (c < 0) continue;
    const p = nav.pos(c);
    if (Math.abs(p.y) > 0.8 || hyp(p, start) < 14 || L.some(q => hyp(q, p) < 3.5)) continue;
    L.push(p);
  }
  return L.sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x));
}
// where they are when it starts: one with the hostage, one next door, the others spread over the rooms on the way, one outside
export function places(n, spot, start) {
  const site = G.match.site,
    own = nav.room(spot)?.id || site.rooms[0],
    out = [],
    far = r => hyp(mid(r), spot) + Math.abs(r.min[1] - spot.y) * 2,
    put = (rooms, kind) => {
      const r = nav.roomById(rooms[0]);
      let p = null;
      for (let k = 0; k < 8 && !p; k++) {
        const q = r && nav.random(r);
        if (q && hyp(q, spot) > 1.3 && !out.some(z => hyp(z.p, q) < 2)) p = q;
      }
      p ||= r ? mid(r) : spot.clone();
      out.push({ p, kind, rooms, pos: [p.x, p.y, p.z], yaw: rnd() * 6.28 });
    };
  put([own], 'stand');
  const next = site.rooms.find(r => r !== own);
  if (next) put([next, own], n > 3 ? 'stand' : 'walk');
  const L = nav.inside.filter(r => !site.rooms.includes(r.id) && (r.max[0] - r.min[0]) * (r.max[2] - r.min[2]) > 5).sort((x, y) => far(x) - far(y)),
    G1 = n >= 5 ? garden(start) : [];
  if (G1.length > 2) {
    const p = pick(G1);
    out.push({ p, kind: 'yard', pts: G1, pos: [p.x, p.y, p.z], yaw: rnd() * 6.28 });
  }
  // rooms near the hostage first, each man with a beat of two or three rooms of his own
  const used = new Set();
  for (let guard = 0; out.length < n && guard < 20; guard++) {
    const free = L.filter(r => !used.has(r.id)),
      r = free[Math.min(free.length - 1, (rnd() * 4) | 0)] || pick(L);
    if (!r) break;
    used.add(r.id);
    const near = L.filter(q => q !== r).sort((x, y) => hyp(mid(x), mid(r)) + Math.abs(x.min[1] - r.min[1]) * 3 - hyp(mid(y), mid(r)) - Math.abs(y.min[1] - r.min[1]) * 3);
    put([r.id, ...near.slice(0, 3).filter(() => rnd() < 0.7).map(q => q.id)], rnd() < 0.7 ? 'walk' : 'stand');
  }
  plans = out;
  return out;
}
export function ease(o) {
  const q = plans[o.index % plans.length] || plans[0];
  o.brain.calm = { ...q, i: 0, wait: R(0, 5), look: null, edge: 0 };
  o.brain.alert = 0;
}
const say = (o, text, kind = 'guard') => G.emit('bark', { op: o, kind, text });
// ---------------------------------------------------------------- nothing going on
export function think(B) {
  plan('defend');
  B.set({ k: 'calm', key: 'calm', data: B.calm });
}
// how much of what is before his eyes gets through to him
export function eyes(B, n) {
  const C = B.calm;
  if (!C) return 1;
  let k = S().tune.eyes * (C.look ? 1.9 : G.time < C.edge ? 1.3 : 1) * (n.crouch > 0.5 ? 0.6 : 1);
  if (!n.isPlayer) k *= 0.5; // his men keep out of the light; what gives him away is on him
  return k;
}
// something moved, clicked or fell. Loud and plain: he knows. Anything else: he goes and looks
export function heard(B, e) {
  const o = B.op,
    C = B.calm,
    now = G.time;
  if (e.kind === 'shot' && e.big) return wake(B, 'shot', e.p);
  const near = o.pos.distanceTo(e.p);
  B.alert = Math.min(0.7, B.alert + 0.2);
  C.edge = now + 25;
  if (!B.lockAim) {
    B.glance.copy(e.p).setY(e.p.y + 1.2);
    B.glanceT = now + R(0.9, 1.6);
  }
  if (C.look) {
    if (now - C.look.t > 1.5 || near < 3) {
      C.look.p.copy(e.p);
      C.look.t = now;
    }
    return;
  }
  // one man goes, the others turn their heads
  const other = G.ops.list.some(m => m !== o && m.team === o.team && standing(m) && m.brain?.calm?.look && m.brain.calm.look.p.distanceTo(e.p) < 5);
  C.look = { p: e.p.clone(), t: now, t0: now, go: now + R(0.8, 1.5), stay: other || (C.kind === 'stand' && rnd() < 0.35) };
  G.emit('guardLook', { op: o, pos: e.p });
  if (!other) say(o, pick(['What was that?', 'Did you hear that?', 'Somebody there?', 'Hello?']));
}
// he has seen us, or one of his own on the floor: from now on he fights, and in a moment he has it out over the radio
export function wake(B, why, at) {
  const o = B.op,
    now = G.time;
  if (!B.calm) return;
  B.calm = null;
  B.goal = null;
  B.alert = 1;
  B.rethink = 0;
  B.wokeT = now;
  B.startle = now + R(0.2, 0.5);
  B.radioAt = now + S().tune.radio * R(0.85, 1.2);
  if (at && !B.target) B.sus = { pos: at.clone(), t: now, kind: why };
  G.emit('guardWoke', { op: o, why });
  say(o, why === 'body' ? pick(['Man down here!', 'Somebody got him!']) : pick(['Contact!', 'Hey! You there!', G.map.words.inside]));
  // whoever is within earshot turns round
  for (const m of G.ops.list) {
    const q = m.brain;
    if (m === o || m.team !== o.team || !standing(m) || !q?.calm) continue;
    const D = m.pos.distanceTo(o.pos);
    if (D < 9 && D < 4 + 5 * (G.world.openness?.(o.eye, m.eye) ?? 1)) heard(q, { p: o.pos.clone(), kind: 'shout' });
  }
}
// the word is out
export function rouse(o) {
  const B = o.brain;
  if (!B?.mem) return;
  if (B.calm) {
    B.calm = null;
    B.goal = null;
    B.wokeT = G.time;
  }
  B.radioAt = 0;
  B.alert = 1;
  B.rethink = Math.min(B.rethink, R(0.1, 0.6));
}
let warnT = 0;
// which of them the player can see having second thoughts: for the marks over their heads
function signs(Z) {
  if ((warnT -= G.dt) > 0) return;
  warnT = 0.12;
  Z.warn.length = 0;
  const p = G.player.op;
  if (Z.alarm || !standing(p)) return;
  for (const o of G.ops.list) {
    const B = o.brain;
    if (o.team !== 'defend' || !standing(o) || !B?.seen) continue;
    if (B.calm && !B.calm.look && !((B.seen.get(p)?.aw || 0) > 0.12)) continue;
    if (o.pos.distanceTo(p.pos) < 26 && G.world.los(p.eye, a.copy(o.eye))) Z.warn.push(o);
  }
}
export function tick() {
  const Z = S();
  signs(Z);
  if (Z.alarm) return;
  if (Z.raiseT) {
    if (G.time > Z.raiseT) {
      Z.raiseT = 0;
      if (theirsUp()) return Z.raise(null, Z.raiseWhy || 'shot');
    }
  }
  for (const o of G.ops.list) {
    const B = o.brain;
    if (o.team !== 'defend' || !B?.radioAt || !standing(o)) continue;
    if (o.stunT > 0) B.radioAt += G.dt;
    else if (G.time > B.radioAt) {
      B.radioAt = 0;
      say(o, pick(['All of you, they are here!', `Intruders ${where(o)}!`, 'Wake up, we have company!']));
      return Z.raise(o, 'radio');
    }
  }
}
const theirsUp = () => G.ops.list.some(o => o.team === 'defend' && standing(o));
const where = o => {
  const n = placeName(o.pos);
  return (G.map.words.ON.test(n) ? 'on the ' : 'in the ') + n;
};
// ---------------------------------------------------------------- goals with a body to them
export function run(B, k, dt) {
  const o = B.op,
    g = B.goal,
    s = g.s;
  if (k === 'calm') return walk(B, dt);
  if (k === 'free') return cutLoose(B, dt);
  if (k === 'lead') return leadOut(B, dt);
  if (k === 'cut') {
    // get ahead of them: a place some way down their road, with a view of it
    const q = S().route,
      H = S().host;
    if (!q || (s.p && G.time - g.t > 25)) return void ((B.cut = false), (B.rethink = 0));
    if (!s.p) {
      let d = 0,
        i = 1;
      while (i < q.length - 1 && (d += hyp(q[i], q[i - 1])) < 13) i++;
      const p = q[i],
        r = nav.room(p),
        gt = r && !r.outdoor && gatesOf(r.id).sort((x, y) => hyp(x.center, H.pos) - hyp(y.center, H.pos))[0],
        post = gt && survey.ready && pickPost(gt, [r.id], { team: 'defend', from: o.pos }),
        cv = !post && nav.cover(p, a.copy(H.pos).setY(H.pos.y + 1.4), { team: 'defend', rad: 5, n: 24 });
      s.p = (post?.pos || cv?.pos || p).clone();
      s.w = gt ? eyeAt(gt, new V()) : q[Math.max(0, i - 2)].clone().setY(p.y + 1.3);
    }
    B.move(s.p, 5, { danger: 1.5 });
    if (B.arrived) {
      B.watch = s.w;
      B.wantC = o.index % 2;
      if ((s.t = (s.t || 0) + dt) > 14 || hyp(H.pos, S().exit.pos) < hyp(o.pos, S().exit.pos) - 2) {
        B.cut = false;
        B.rethink = 0;
      }
    }
    return;
  }
  // chase: roughly where they are, from what the others shout and the noise they make
  const H = S().host,
    D = hyp(o.pos, H.pos) + Math.abs(o.pos.y - H.pos.y) * 2;
  if (!s.p || G.time > s.t) {
    s.t = G.time + R(1.6, 2.8);
    const e = clamp(D * 0.22, 0.6, 4);
    const c = nav.cell(a.set(H.pos.x + R(-e, e), H.pos.y, H.pos.z + R(-e, e)), 4, true);
    s.p = c >= 0 ? nav.pos(c) : H.pos.clone();
  }
  B.move(s.p, D > 10 ? 5 : 3.1, { danger: 0.7, loose: 1.4 });
  B.careful = D < 10;
  if (B.arrived) B.sweep();
}
function walk(B, dt) {
  const o = B.op,
    C = B.calm;
  if (!C) return void (B.rethink = 0);
  o.high = 0;
  o.ready = C.look ? 1 : 0;
  B.careful = false;
  if (C.look) {
    const q = C.look,
      now = G.time,
      D = hyp(o.pos, q.p);
    q.w ||= new V();
    q.w.copy(q.p).setY(q.p.y + 1.2);
    B.watch = q.w;
    if (now < q.go || q.stay) {
      B.stop();
      if (now - q.t > (q.stay ? 4.5 : 9)) C.look = null;
      return;
    }
    if (!q.at) {
      const i = nav.cell(q.p, 4, true);
      q.at = i >= 0 ? nav.pos(i) : o.pos.clone();
    }
    const there = B.arrived || D < 1.2 || (D < 3 && Math.abs(o.pos.y - q.p.y) < 1 && G.world.los(o.eye, q.w));
    if (!there) B.move(q.at, 1.9, { danger: 0 });
    else {
      B.stop();
      if (!(q.sw > now)) {
        q.sw = now + R(0.7, 1.3);
        q.n = (q.n || 0) + 1;
        const y = o.aimY + pick([-1, 1]) * R(0.9, 1.9);
        q.p.set(o.pos.x - Math.sin(y) * 4, o.pos.y, o.pos.z - Math.cos(y) * 4);
        if (q.n > 4) {
          C.look = null;
          say(o, pick(['Nothing', 'Must have been the wind', 'All clear here']));
        }
      }
    }
    if (now - q.t0 > 24) C.look = null;
    return;
  }
  if (!C.pts) {
    // a beat: a clear spot in each room of it, or a few in the one he stands in
    C.pts = [];
    const n = C.kind === 'stand' ? 3 : 1;
    for (const id of C.kind === 'stand' ? [C.rooms[0]] : C.rooms) {
      const r = nav.roomById(id);
      for (let k = 0; k < n; k++) {
        const L = survey.spots.get(id)?.filter(q => !q.door) || [],
          p = pick(L)?.pos || (r && nav.random(r));
        if (p) C.pts.push(p.clone());
      }
    }
    if (!C.pts.length) C.pts.push(o.pos.clone());
  }
  if ((C.wait -= dt) > 0) {
    B.stop();
    if ((C.t = (C.t ?? 0) - dt) < 0) {
      C.t = R(1.8, 4.5);
      const r = nav.room(o.pos),
        L = r && !r.outdoor ? gatesOf(r.id).filter(q => q.kind !== 'window' || rnd() < 0.3) : [],
        w = L.length && rnd() < 0.7 ? eyeAt(pick(L), a) : null,
        y = o.yaw + R(-1.4, 1.4);
      B.watch = (C.w ||= new V()).copy(w || a.set(o.pos.x - Math.sin(y) * 5, o.pos.y + 1.4, o.pos.z - Math.cos(y) * 5));
    }
    return;
  }
  const p = C.pts[C.i % C.pts.length];
  B.watch = null;
  B.move(p, 1.25, { danger: 0, noVault: true });
  if (B.arrived || (B.noPath || 0) > 1 || (C.go = (C.go || 0) + dt) > 40) {
    C.i++;
    C.go = 0;
    C.wait = C.kind === 'walk' ? R(2, 6) : C.kind === 'yard' ? R(2, 5) : R(7, 16);
    B.noPath = 0;
  }
}
// ---------------------------------------------------------------- what a defender wants once it has started
export function goals(B, add) {
  const Z = S();
  if (Z.stage !== 'out') return false; // before that they hold the house as they always do
  if (B.cut && Z.route) add('cut', 0.6, null);
  add('chase', 0.55, null);
  return true;
}
// nobody left to lead: the squad finishes the job by itself
export function leaderless(B, add) {
  const Z = S(),
    o = B.op,
    L = Z.leader();
  if (!L || L.isPlayer) return add('idle', 0.1);
  if (L === o) add(Z.stage === 'out' ? 'lead' : 'free', 0.62, null);
  else add('escort', 0.58, L);
}
function cutLoose(B, dt) {
  const o = B.op,
    H = S().host,
    s = B.goal.s;
  if (S().stage !== 'in') return void (B.rethink = 0);
  if (hyp(o.pos, H.pos) < 1.35 && Math.abs(o.pos.y - H.pos.y) < 1) {
    B.stop();
    B.watch = (s.w ||= new V()).copy(H.pos).setY(H.pos.y + 0.8);
    B.wantC = 1;
    if ((s.t = (s.t || 0) + dt) > 3) S().free(o);
    return;
  }
  s.t = 0;
  B.move(H.pos, 3.1, { danger: 0.8, loose: 0.3 });
  B.careful = true;
  B.slice = true;
}
function leadOut(B) {
  const o = B.op,
    Z = S(),
    H = Z.host;
  if (Z.stage !== 'out') return void (B.rethink = 0);
  if (H.brain.wait) H.brain.wait = false;
  const D = hyp(o.pos, H.pos) + Math.abs(o.pos.y - H.pos.y) * 2;
  // no use standing on a lawn: out of the house when the ride is nearly there
  if (D > 7 || (Z.ride > 14 && !nav.room(o.pos)?.outdoor && nav.room(o.pos))) return void (B.stop(), B.sweep());
  B.move(Z.exit.pos, D > 4 ? 2.2 : 3.2, { danger: 1, loose: 0.3, noVault: true, drop: 9 });
  // on the spot already: make room for them inside the ring
  if (B.arrived) B.sweep();
}
void wrapAngle;
void team;
void known;
