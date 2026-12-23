// Always on during a round: what everyone did, what the house did, and every effect and sound that was asked for.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { WorldLog, POS, isPlaying, setRecording } from './world.js';
import { packQ } from './stream.js';
import { Ragdoll } from '../ops/rig.js';
import { drones } from '../ops/drone.js';
import { blood } from '../fx/blood.js';
const V = THREE.Vector3;
export const FS = 128, // int16 per person per tick: pose, gun, eye, state
  MAXOPS = 12,
  CH = 256; // frames per block
const STEP = 1 / 22,
  tmp = new Int16Array(FS),
  c16 = x => (x > 32767 ? 32767 : x < -32768 ? -32768 : Math.round(x));
export const FL = { alive: 1, downed: 2, tool: 4, mag1: 8, mag2: 16, rag: 32, shell: 64, job: 128 };
const NOFX = new Set(['init', 'reset', 'update', 'count', 'decal', 'killPart', 'layerOf', 'debris', 'beam', 'pool', 'hit', 'replayEvent']); // set-up, or already stored as state
let cur = null,
  depth = 0,
  hurtDir = null,
  device = null;
const extra = new Set(); // things other systems asked to have recorded
export const track = o => extra.add(o),
  untrack = o => extra.delete(o);
export const recorder = {
  rounds: [],
  dropped: 0,
  get cur() {
    return cur;
  },
};
const cp = v => (v && v.isVector3 ? v.clone() : Array.isArray(v) ? v.slice() : v);
const opt = o => {
  if (!o || typeof o !== 'object') return o;
  const r = {};
  for (const k in o) if (typeof o[k] !== 'function' && k !== 'op' && k !== 'shooter' && k !== 'spec') r[k] = cp(o[k]);
  return r;
};
const now = () => G.time - cur.g0;
const listening = () => cur && !cur.done && depth === 0 && !isPlaying();
const put = e => {
  e.t = now();
  cur.ev.push(e);
  return e;
};
export const raw = {}; // the unwrapped functions, for playback
export function install() {
  const fx = G.fx;
  raw.fx = {};
  for (const m in fx) {
    const d = Object.getOwnPropertyDescriptor(fx, m);
    if (!d || typeof d.value !== 'function' || NOFX.has(m)) continue;
    const f = (raw.fx[m] = d.value);
    fx[m] = function (...a) {
      if (listening()) put({ k: 'fx', m, a: a.map(x => (x && typeof x === 'object' && !x.isVector3 && !Array.isArray(x) ? opt(x) : cp(x))) });
      depth++;
      try {
        return f.apply(this, a);
      } finally {
        depth--;
      }
    };
  }
  const up = fx.update; // effects started by the effect system itself come back when it runs during playback
  fx.update = function (dt) {
    depth++;
    try {
      up.call(this, dt);
    } finally {
      depth--;
    }
  };
  const fl = (raw.flash = G.lights.flash);
  G.lights.flash = function (pos, color, radius, ttl, prio) {
    if (ttl !== Infinity && listening()) put({ k: 'light', a: [{ x: pos.x, y: pos.y, z: pos.z }, color, radius, ttl, prio] });
    return fl.call(this, pos, color, radius, ttl, prio);
  };
  const A = G.audio;
  if (A.play) {
    const pl = (raw.play = A.play);
    A.play = function (n, o = {}) {
      if ((o.pos || o.own) && cur && !cur.done && !isPlaying()) {
        const c = opt(o);
        if (c.own && !c.pos) c.pos = G.player.eye.clone();
        put({ k: 'snd', n, o: c });
      }
      return pl.call(this, n, o);
    };
    const gs = (raw.gunshot = A.gunshot);
    A.gunshot = function (o = {}) {
      if (cur && !cur.done && !isPlaying() && o.op)
        put({ k: 'gun', i: who(o.op), o: { stats: o.stats, own: !!o.own, op: { id: o.op.id, spec: o.op.spec }, pos: cp(o.pos) } });
      return gs.call(this, o);
    };
  }
  const on = (n, f) =>
    G.on(n, e => {
      if (cur && !cur.done && !isPlaying()) f(e);
    });
  on('shot', e => {
    if (!e.op) return;
    put({ k: 'shot', i: who(e.op), big: (e.stats?.pellets || 1) > 1, quiet: !!e.suppressed });
    if (e.own) e.op.rig.fire(clamp(e.stats?.kick || 0.8, 0.5, 1.8));
  });
  on('reload', e => {
    if (e.own && e.stage === 'out') G.player.op?.rig.play('reload', e.dur || 1.9);
  });
  on('equip', e => {
    if (e.own && G.player.op) G.ops.fitGun(G.player.op, e.spec);
  });
  on('playerHurt', e => (hurtDir = e.dir ? e.dir.clone() : null));
  on('opHit', e =>
    put({ k: 'hit', i: who(e.op), by: who(e.shooter), e: { ...opt(e), stats: e.stats || (e.own ? G.gun.stats : e.shooter?.stats) || null } }),
  );
  blood.onWound = (op, s, x, y, z, r) => {
    if (cur && !cur.done && !isPlaying()) put({ k: 'wound', i: who(op), s, x, y, z, r });
  };
  on('opKilled', e => {
    const v = who(e.op),
      s = who(e.shooter),
      from = e.shooter?.eye;
    cur.last = put({
      k: 'kill',
      i: v,
      by: s,
      zone: e.zone,
      wall: e.wallbang,
      blast: e.blast,
      gadget: e.stats?.gadget || null,
      gun: e.stats?.name || '',
      dist: from ? from.distanceTo(e.op.eye) : 0,
      pos: e.op.pos.clone(),
      finish: !!e.finish,
      bled: !!e.bled,
    });
    if (e.op.isPlayer && !e.op.ragdoll) {
      const o = e.op;
      cur.rag = new Ragdoll(o.rig, o.vel, {
        point: o.eye.clone(),
        dir: hurtDir || new V(),
        power: e.bled ? 0 : e.blast ? 5 : 3,
        wide: !!e.blast,
        head: e.zone === 'head',
        low: e.finish,
      });
    }
  });
  on('opDowned', e =>
    put({
      k: 'down',
      i: who(e.op),
      by: who(e.shooter),
      zone: e.zone,
      wall: e.wallbang,
      blast: e.blast,
      gadget: e.stats?.gadget || null,
      gun: e.stats?.name || '',
      dist: e.shooter?.eye ? e.shooter.eye.distanceTo(e.op.eye) : 0,
      pos: e.op.pos.clone(),
    }),
  );
  on('squadOrder', e => e.ok !== false && put({ k: 'order', id: e.id, g: e.group, who: G.ops.list.find(o => o.id === e.group)?.name || '' }));
  on('opRevived', e => put({ k: 'rev', i: who(e.op), by: who(e.by) }));
  on('planted', e => {
    put({ k: 'plant', i: who(e.op) });
    device = G.scene.children[G.scene.children.length - 1];
  });
  on('defused', e => put({ k: 'defuse', i: who(e.op) }));
  on('explosion', e => put({ k: 'boom', pos: e.pos.clone(), big: (e.power || 1) > 2, breach: !!e.breach }));
  on('roundEnd', e => {
    cur.result = { ...e };
    cur.endT = now();
    put({ k: 'end' });
  });
  G.on('phase', e => {
    if (e.phase === 'prep') begin();
    else if (e.phase === 'action' && cur) {
      cur.actionT = now();
    } else if (e.phase === 'over') finish();
    else if (e.phase === 'menu') {
      finish();
      recorder.rounds.length = 0;
      recorder.dropped = 0;
      cur = null;
    }
  });
}
function who(op) {
  if (!op || !cur) return -1;
  let i = cur.map.get(op);
  if (i === undefined) {
    if (cur.ops.length >= MAXOPS || !G.ops.list.includes(op)) return -1;
    i = cur.ops.length;
    cur.map.set(op, i);
    cur.ops.push({
      name: op.isPlayer ? 'You' : op.name,
      team: op.team,
      look: op.look,
      armor: op.armor,
      me: op.isPlayer,
      guns: [],
      gunName: op.stats?.name || '',
    });
  }
  return i;
}
function begin() {
  finish();
  if (G.match.round <= 1) {
    recorder.rounds.length = 0;
    recorder.dropped = 0;
  }
  cur = {
    round: G.match.round,
    side: G.match.side,
    site: G.match.site,
    g0: G.time,
    actionT: 0,
    endT: 0,
    result: null,
    done: false,
    map: new Map(),
    ops: [],
    n: 0,
    times: new Float32Array(2048),
    idx: new Uint32Array(2048 * MAXOPS),
    blocks: [],
    frames: 0,
    lastF: new Uint32Array(MAXOPS),
    ev: [],
    items: [],
    open: new Map(),
    log: new WorldLog(),
    last: null,
    rag: null,
    acc: 0,
    ms: 0,
    steps: 0,
    worst: 0,
  };
  hurtDir = device = null;
  for (const o of G.ops.list) who(o);
  if (G.player.op) G.ops.fitGun(G.player.op, G.player.op.spec);
  recorder.rounds.push(cur);
  cur.log.start();
  tick(true);
}
const limit = () => (G.q?.tier === 'low' ? 36 : 90) * 1048576;
export function finish() {
  if (!cur || cur.done) return;
  tick(true);
  cur.done = true;
  cur.log.stop();
  setRecording(false);
  cur.times = cur.times.slice(0, cur.n);
  cur.idx = cur.idx.slice(0, cur.n * MAXOPS);
  cur.map = new Map();
  cur.open = new Map();
  cur.rag = null;
  let all = recorder.rounds.reduce((a, r) => a + bytes(r), 0);
  while (all > limit() && recorder.rounds.length > 1) {
    all -= bytes(recorder.rounds.shift());
    recorder.dropped++;
  }
}
export function bytes(r) {
  let n = r.log.bytes + r.times.byteLength + r.idx.byteLength + r.blocks.length * CH * FS * 2 + r.ev.length * 260;
  for (const i of r.items) n += i.d.length * 8 + 200;
  return n;
}
export function update(dt) {
  if (!cur || cur.done || isPlaying()) return;
  const t0 = performance.now(),
    P = G.player,
    o = P.op;
  if (o) {
    if (o.alive) {
      o.ads = P.ads || 0;
      o.job = P.busy === 'plant' || P.busy === 'defuse' || P.busy === 'revive' ? P.busy : P.busy === 'reinforce' || P.busy === 'barricade' ? 'hammer' : null;
    } else if (cur.rag) cur.rag.update(dt);
  }
  cur.acc += dt;
  if (cur.acc >= STEP - 0.002) {
    cur.acc = Math.min(STEP, Math.max(0, cur.acc - STEP));
    tick();
  }
  const ms = performance.now() - t0;
  cur.ms += ms;
  cur.steps++;
  if (ms > cur.worst) cur.worst = ms;
}
export function tick(all) {
  const c = cur,
    T = now();
  if (c.n && T <= c.times[c.n - 1] && !all) return;
  if (c.n >= c.times.length) {
    const t = new Float32Array(c.times.length * 2),
      x = new Uint32Array(c.idx.length * 2);
    t.set(c.times);
    x.set(c.idx);
    c.times = t;
    c.idx = x;
  }
  const n = c.n++;
  c.times[n] = T;
  c.idx.fill(0, n * MAXOPS, n * MAXOPS + MAXOPS);
  for (const op of G.ops.list) {
    const i = who(op);
    if (i < 0) continue;
    if (op.alive && !op.ragdoll && op.animDt > 0) {
      // people off screen only move every fourth frame in play; the replay may be looking right at them
      G.ops.animate(op, op.animDt);
      op.animDt = 0;
    }
    encode(op, c.ops[i]);
    // someone lying still costs nothing: point at the frame already stored
    const lf = c.lastF[i];
    if (lf) {
      const b = c.blocks[((lf - 1) / CH) | 0],
        o = ((lf - 1) % CH) * FS;
      let same = true;
      for (let k = 0; k < FS; k++)
        if (b[o + k] !== tmp[k]) {
          same = false;
          break;
        }
      if (same) {
        c.idx[n * MAXOPS + i] = lf;
        continue;
      }
    }
    if (c.frames % CH === 0) c.blocks.push(new Int16Array(CH * FS));
    c.blocks[(c.frames / CH) | 0].set(tmp, (c.frames % CH) * FS);
    c.idx[n * MAXOPS + i] = c.lastF[i] = ++c.frames;
  }
  items(c, T);
  c.log.tick(n, T, all);
}
const ZQ = new THREE.Quaternion();
function encode(op, meta) {
  const r = op.rig,
    P = G.player,
    me = op.isPlayer,
    A = op.ragdoll || !op.alive ? op.pos : op.animPos;
  if (op.gun && meta.guns[meta.guns.length - 1] !== op.gun) meta.guns.push(op.gun);
  if (op.stats?.name) meta.gunName = me ? G.gun.stats?.name || op.stats.name : op.stats.name;
  tmp[0] = c16(op.pos.x * POS);
  tmp[1] = c16(op.pos.y * POS);
  tmp[2] = c16(op.pos.z * POS);
  const yaw = me ? P.viewYaw : (op.aimY ?? op.yaw),
    pit = me ? P.viewPitch : (op.aimP ?? op.pitch);
  tmp[3] = c16(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 10000);
  tmp[4] = c16(pit * 10000);
  tmp[5] =
    (op.alive ? FL.alive : 0) |
    (op.downed ? FL.downed : 0) |
    (r.toolOn && op.alive ? FL.tool : 0) |
    (r.magT && op.alive ? (r.magT === 1 ? FL.mag1 : FL.mag2) : 0) |
    (op.ragdoll || (me && !op.alive) ? FL.rag : 0) |
    (r.sock.shell ? FL.shell : 0) |
    (op.job ? FL.job : 0);
  tmp[6] = Math.max(0, Math.min(op.hp, 30000));
  tmp[7] = Math.max(0, meta.guns.length - 1);
  const E = me && op.alive ? P.eye : op.eye;
  tmp[8] = c16(E.x * POS);
  tmp[9] = c16(E.y * POS);
  tmp[10] = c16(E.z * POS);
  tmp[11] = (op.ads || 0) * 1000;
  tmp[12] = op.crouch * 1000;
  const loose = op.ragdoll && op.gun && !me,
    gp = loose ? op.gun.position : r.gunPos,
    gq = loose ? op.gun.quaternion : r.gunQ;
  rel(13, gp, A);
  packQ(tmp, 16, gq);
  if (r.magT && r.magPos) {
    rel(19, r.magPos, A);
    packQ(tmp, 22, r.magQ);
  } else {
    tmp.fill(0, 19, 22);
    packQ(tmp, 22, ZQ);
  }
  for (let b = 0, k = 25; b < 17; b++, k += 6) {
    rel(k, r.P[b], A);
    packQ(tmp, k + 3, r.Q[b]);
  }
}
function rel(k, p, A) {
  tmp[k] = c16((p.x - A.x) * 1000);
  tmp[k + 1] = c16((p.y - A.y) * 1000);
  tmp[k + 2] = c16((p.z - A.z) * 1000);
}
// ---- thrown, placed and driven things
const seen = new Set();
function items(c, T) {
  seen.clear();
  const see = o => {
    if (!o || !o.parent || seen.has(o)) return;
    seen.add(o);
    let it = c.open.get(o);
    if (!it) {
      it = { src: o, from: T, to: 1e9, s: o.scale.clone(), d: [] };
      c.open.set(o, it);
      c.items.push(it);
    }
    const d = it.d,
      n = d.length,
      p = o.position,
      q = o.quaternion;
    if (n && d[n - 7] === p.x && d[n - 6] === p.y && d[n - 5] === p.z && d[n - 4] === q.x && d[n - 3] === q.y && d[n - 2] === q.z && d[n - 1] === q.w)
      return;
    if (n && T - it.t > 0.1) d.push(it.t2, ...d.slice(n - 7)); // it rested until just now
    d.push(T, p.x, p.y, p.z, q.x, q.y, q.z, q.w);
    it.t = T;
  };
  const g = G.gadgets;
  for (const e of g.list) {
    see(e.mesh);
    see(e.laser);
  }
  for (const p of g.projectiles) see(p.mesh);
  if (g.drone.out) see(g.drone.mesh);
  for (const d of drones) see(d.mesh);
  for (const e of G.pickups?.list || []) if (e.live) see(e.mesh);
  if (device) see(device);
  for (const o of extra) see(o);
  for (const [o, it] of c.open) {
    if (seen.has(o)) it.t2 = T;
    else {
      it.to = T;
      c.open.delete(o);
      if (o === device) device = null;
    }
  }
}
