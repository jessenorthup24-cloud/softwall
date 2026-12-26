// The men of the Huntdown: where they are when it starts, how each keeps to his corner of the building, and how they press in on the bomb.
// Also what our own men do when the player is dead: they finish the job.
import * as THREE from 'three';
import { G, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { plan } from '../ops/ai.js';
import { gatesOf, eyeAt, survey, pickPost } from '../ops/posts.js';
const V = THREE.Vector3,
  a = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  Z = () => G.purge, // the Huntdown, or the raid (src/raid), where there is no bomb and the stage is always the first one
  mid = r => new V((r.min[0] + r.max[0]) / 2, r.min[1], (r.min[2] + r.max[2]) / 2),
  size = r => (r.max[0] - r.min[0]) * (r.max[2] - r.min[2]);
let plans = [];
// Every part of the building gets its share: rooms are dealt out floor by floor, big ones take two, two men always wait by the bomb
export function places(n, spot) {
  const out = [],
    put = (r, kind) => {
      let p = null;
      for (let k = 0; k < 10 && !p; k++) {
        const q = nav.random(r);
        if (q && hyp(q, spot) > 1.3 && !out.some(z => hyp(z.p, q) < 1.8 && Math.abs(z.p.y - q.y) < 1.5)) p = q;
      }
      if (!p) return false;
      const near = nav.inside.filter(q => q !== r && Math.abs(q.min[1] - r.min[1]) < 1 && size(q) > 5).sort((x, y) => hyp(mid(x), mid(r)) - hyp(mid(y), mid(r)));
      out.push({ p, kind, rooms: kind === 'walk' ? [r.id, near[0]?.id].filter(Boolean) : [r.id], pos: [p.x, p.y, p.z], yaw: rnd() * 6.28 });
      return true;
    },
    own = nav.room(spot) || nav.roomById(G.match.site.rooms[0]);
  put(own, 'stand');
  const second = G.match.site.rooms.map(id => nav.roomById(id)).find(r => r && r !== own);
  if (second) put(second, 'stand');
  const floors = new Map();
  for (const r of nav.inside) {
    if (size(r) < 5) continue;
    const k = Math.round(r.min[1] / 3);
    if (!floors.has(k)) floors.set(k, []);
    const L = floors.get(k);
    L.push(r);
    if (size(r) > 45) L.push(r);
  }
  const L = [...floors.values()].map(q => q.sort(() => rnd() - 0.5));
  for (let i = 0, guard = 0; out.length < n && guard < 200; i++, guard++) {
    const q = L[i % L.length],
      r = q.length ? q.shift() : nav.inside[(rnd() * nav.inside.length) | 0];
    if (size(r) >= 5) put(r, rnd() < 0.4 ? 'walk' : 'stand');
  }
  plans = out;
  return out;
}
/** up: on his guard. Otherwise he does not know yet that anybody is here */
export function settle(o, up) {
  const q = plans[o.index % plans.length] || plans[0],
    B = o.brain;
  if (o.gear) o.gear.mine = o.gear.c4 = o.gear.wire = 0;
  B.home = q?.rooms[0];
  B.press = false;
  if (up) return;
  B.calm = { ...q, i: 0, wait: R(0, 5), look: null, edge: 0 };
  B.alert = 0;
}
const nearest = o => {
  let best = null,
    bd = 1e9;
  for (const m of G.ops.list) {
    if (m.team === o.team || !standing(m)) continue;
    const D = hyp(m.pos, o.pos) + Math.abs(m.pos.y - o.pos.y) * 2;
    if (D < bd) {
      bd = D;
      best = m;
    }
  }
  return best;
};
// ---------------------------------------------------------------- what they want
export function goals(B, add) {
  const H = Z(),
    o = B.op;
  plan('defend');
  if (H.stage === 'hold') {
    // one goes for the defuser, the others for the people round it
    if (!H.off) {
      const w = H.job;
      if (!standing(w) || (w.brain.noPath || 0) > 2) {
        let bd = 1e9;
        H.job = null;
        for (const m of G.ops.list) {
          if (m.team !== 'defend' || !standing(m)) continue;
          const D = m.pos.distanceTo(H.spot);
          if (D < bd) {
            bd = D;
            H.job = m;
          }
        }
      }
      if (H.job === o) return add('pull', o.pos.distanceTo(H.spot) < 5 ? 1.22 : 0.66, null);
    }
    return add('press', 0.6, null);
  }
  add(B.press ? 'press' : 'guard', 0.5, null);
}
// nobody left to lead: our men finish it
export function leaderless(B, add) {
  const p = G.player.op,
    H = Z();
  if (standing(p)) return add('idle', 0.1);
  if (H.stage === 'arm' || (H.stage === 'hold' && H.off)) {
    const first = G.ops.list.filter(o => o.team === 'attack' && standing(o)).sort((x, y) => x.pos.distanceTo(H.spot) - y.pos.distanceTo(H.spot))[0];
    if (first === B.op) return add('set', 0.66, null);
  }
  add('sweep', 0.55, null);
}
// ---------------------------------------------------------------- goals with a body to them
export function run(B, k, dt) {
  if (k === 'calm') return G.rescue.run(B, k, dt);
  if (k === 'guard') return guard(B, dt);
  if (k === 'pull') return hands(B, dt, o => Z().tamper(o, dt));
  if (k === 'set')
    return hands(B, dt, o => {
      const s = B.goal.s,
        H = Z();
      if (H.stage === 'hold' && !H.off) return false;
      if ((s.j = (s.j || 0) + dt) > 4) H.off ? H.restart(o) : H.arm(o);
      return true;
    });
  return press(B, k);
}
// his own room: a place with a view of one of its ways in, another one now and then
function guard(B) {
  const o = B.op,
    s = B.goal.s,
    now = G.time;
  if (!s.p || now > s.t) {
    const G1 = gatesOf(B.home).filter(g => g.kind !== 'window' || rnd() < 0.25),
      g = G1[(rnd() * G1.length) | 0],
      q = g && survey.ready && pickPost(g, [B.home], { team: 'defend', from: o.pos }),
      r = nav.roomById(B.home);
    s.p = (q?.pos || (r && nav.random(r)) || o.pos).clone();
    s.w = g ? eyeAt(g, new V()) : null;
    s.c = rnd() < 0.4 ? 1 : 0;
    s.t = now + R(14, 32);
  }
  B.move(s.p, hyp(o.pos, s.p) > 7 ? 3.4 : 2, { danger: 1.2 });
  if (B.arrived) {
    B.wantC = s.c;
    s.w ? (B.watch = s.w) : B.sweep();
  } else B.careful = true;
}
// where the shooting is, roughly. During the last minute that is the bomb
function press(B, k) {
  const o = B.op,
    s = B.goal.s,
    H = Z(),
    n = nearest(o),
    at = k === 'sweep' && H.stage !== 'clear' ? H.spot : H.stage === 'hold' && (!n || n.pos.distanceTo(H.spot) < 12) ? H.spot : n?.pos;
  if (!at) return void (B.stop(), B.sweep());
  const D = hyp(o.pos, at) + Math.abs(o.pos.y - at.y) * 2;
  if (!s.p || G.time > s.t) {
    s.t = G.time + R(2, 3.4);
    const e = Math.min(4.5, Math.max(1.4, D * 0.25)),
      c = nav.cell(a.set(at.x + R(-e, e), at.y, at.z + R(-e, e)), 4, true);
    s.p = c >= 0 ? nav.pos(c) : at.clone();
  }
  // the last ones come looking for us on their toes. Only for the bomb do they run
  B.move(s.p, H.stage === 'clear' && k === 'press' ? 2.2 : D > 10 ? 5 : 3, { danger: 0.7, loose: 1.4 });
  B.careful = D < 10;
  if (B.arrived) B.sweep();
}
// on his knees at the bomb
function hands(B, dt, work) {
  const o = B.op,
    s = B.goal.s,
    q = Z().spot;
  if (!s.at) {
    const c = nav.cell(q, 5);
    s.at = c >= 0 ? nav.pos(c) : q.clone();
  }
  if (hyp(o.pos, q) < 1.45 && Math.abs(o.pos.y - q.y) < 1.1) {
    B.stop();
    B.watch = (s.w ||= new V()).copy(q).setY(q.y + 0.35);
    B.wantC = 1;
    if (!work(o)) B.rethink = 0;
    return;
  }
  B.move(s.at, 4.2, { danger: 0.4, loose: 0.3 });
  B.careful = true;
}
