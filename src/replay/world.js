// The house as the replay sees it: every buffer that decides what is drawn, watched for changes while a round runs and rewritten while one is played back.
// Nothing here simulates. The recorder stores what the destruction did, so a replay can not drift from the round.
import { G } from '../core/ctx.js';
import { atlas, fill } from '../destruct/mask.js';
import { blood, level } from '../fx/blood.js';
import { cells } from '../destruct/panels.js';
import { SkinBuffer, writeQuad } from '../destruct/skins.js';
import { Log, diffWords, diffRect, applyWords, applyRect, readNum, reader } from './stream.js';
const RECT = 200,
  STEEL = 24,
  SCAR = 16,
  MAXSCAR = 300,
  NBODY = 220,
  BF = 26,
  QF = 108; // floats per wall quad
export const POS = 480; // position steps per metre, about 2 mm
const words = a => new Uint32Array(a.buffer, a.byteOffset, a.byteLength >> 2),
  pad = n => (n + 3) & ~3;
let banks = [],
  shadow = null, // last known atlas
  surfs = [],
  panelOf = [],
  tap = [],
  R = null,
  parts = null,
  P = null,
  opens = null,
  dyn = null,
  fx = null,
  quadMark = null,
  quadList = [],
  steelSlotOf = new Map(),
  busy = false; // playing back
export const isPlaying = () => busy;
const byName = {};
function bank(name, o) {
  const b = { name, id: banks.length + 1, ver: -1, hot: false, ...o };
  if (b.live) b.n = b.live().length;
  const T = b.type || Float32Array;
  b.S = new T(pad(b.n * T.BYTES_PER_ELEMENT) / T.BYTES_PER_ELEMENT);
  b.S32 = words(b.S);
  b.S8 = new Uint8Array(b.S.buffer);
  if (b.gather) {
    b.L = new T(b.S.length);
    b.L32 = words(b.L);
  }
  banks.push(b);
  return (byName[name] = b);
}
const attr = a => a.data || a; // interleaved buffer or plain attribute
const buffer = (name, get) =>
  bank(name, {
    live: () => attr(get()).array,
    gate: () => attr(get()).version,
    upload() {
      const a = attr(get());
      a.clearUpdateRanges();
      a.addUpdateRange(0, a.array.length);
      a.needsUpdate = true;
    },
  });
// body rows: where a loose piece is (moves) and what it is (fixed for its life)
const DB = new Int16Array(NBODY * 8),
  SB = new Float32Array(NBODY * BF),
  gen = new Uint8Array(NBODY),
  lastAge = new Float32Array(NBODY).fill(1e9);
let rawTouch = null;
/** once per map: everything here speaks of the buffers of the map that is loaded */
export function init() {
  banks = [];
  for (const o of [byName, shared]) for (const k in o) delete o[k];
  quadList.length = 0;
  steelSlotOf.clear();
  R = G.world.rec;
  dyn = R.dyn;
  fx = G.fx;
  P = G.world.W.P;
  parts = G.world.parts;
  opens = [...G.world.opens.values()];
  surfs = atlas.list;
  const where = new Map(surfs.map((s, i) => [s, i]));
  panelOf = surfs.map(() => null);
  for (const p of P) if (!p.perm) panelOf[where.get(p.s)] = p;
  R.steelSlots.forEach((s, i) => steelSlotOf.set(s, i));
  shadow = new Uint8Array(atlas.data.length);
  tap = surfs.map(() => ({ on: false, x0: 0, y0: 0, x1: 0, y1: 0 }));
  const touched = [];
  surfs.forEach((s, i) => (s.ri = i));
  // every mask change goes through touch(); remember the rectangle until the next tick
  const touch = (rawTouch ||= atlas.touch);
  atlas.touch = function (s, x0, y0, x1, y1) {
    if (!busy && recording) {
      const t = tap[s.ri];
      if (!t.on) {
        t.on = true;
        t.x0 = x0;
        t.y0 = y0;
        t.x1 = x1;
        t.y1 = y1;
        touched.push(s.ri);
      } else {
        if (x0 < t.x0) t.x0 = x0;
        if (y0 < t.y0) t.y0 = y0;
        if (x1 > t.x1) t.x1 = x1;
        if (y1 > t.y1) t.y1 = y1;
      }
    }
    touch.call(this, s, x0, y0, x1, y1);
  };
  tap.list = touched;
  quadMark = new Uint8Array(dyn.cap);
  dyn.touch = function (q) {
    if (!busy && !quadMark[q]) {
      quadMark[q] = 1;
      quadList.push(q);
    }
    SkinBuffer.prototype.touch.call(this, q);
  };
  // ---- small state, gathered into flat arrays
  const segs = [];
  for (const p of P) for (const l of p.lines) for (let k = 0; k < l.n; k++) segs.push(l, k);
  bank('timber', {
    type: Uint8Array,
    n: segs.length / 2,
    gate: () => G.world.version,
    gather(o) {
      let i = 0;
      for (const p of P) for (const l of p.lines) for (let k = 0; k < l.n; k++) o[i++] = l.hp[k] > 0 ? 1 : 0;
    },
    put(o) {
      let i = 0;
      for (const p of P)
        for (const l of p.lines) {
          let n = 0;
          for (let k = 0; k < l.n; k++) n += l.hp[k] = o[i++];
          l.alive = n;
        }
      R.dirty(false, true);
    },
  });
  bank('panels', {
    type: Uint8Array,
    n: P.length,
    gather(o) {
      for (let i = 0; i < P.length; i++) o[i] = (P[i].damaged ? 1 : 0) | (P[i].gone ? 2 : 0);
    },
    put(o) {
      for (let i = 0; i < P.length; i++) {
        P[i].damaged = !!(o[i] & 1);
        P[i].gone = !!(o[i] & 2);
      }
      R.dirty(true);
      G.shadow.dirty = true;
    },
  });
  bank('parts', {
    type: Uint8Array,
    n: parts.n,
    gather(o) {
      o.set(parts.alive);
    },
    put(o) {
      parts.alive.set(o.subarray(0, parts.n));
      for (const p of parts.props) {
        let n = 0;
        for (let k = p.first; k < p.first + p.count; k++) n += o[k];
        p.alive = n;
      }
      R.dirty(false, false, true);
      G.shadow.dirty = true;
    },
  });
  bank('openings', {
    type: Uint8Array,
    n: opens.length,
    gather(o) {
      for (let i = 0; i < opens.length; i++) {
        const q = opens[i];
        o[i] = (q.barr?.on ? 1 : 0) | (q.glass?.broken ? 2 : 0) | (q.glass && !q.glass.bars ? 4 : 0);
      }
    },
    put(o) {
      for (let i = 0; i < opens.length; i++) {
        const q = opens[i];
        if (q.barr) q.barr.on = !!(o[i] & 1);
        if (q.glass) {
          q.glass.broken = !!(o[i] & 2);
          q.glass.bars = !(o[i] & 4);
        }
      }
      G.shadow.dirty = true;
    },
  });
  bank('steel', {
    n: 12 * STEEL,
    gather(o) {
      o.fill(0);
      R.steels.forEach((p, i) => {
        const s = p.steel,
          k = i * STEEL,
          b = s.bent;
        o[k] = p.i + 1;
        o[k + 1] = s.side;
        o[k + 2] = s.w;
        o[k + 3] = s.u0;
        o[k + 4] = s.v0;
        o[k + 5] = s.u1;
        o[k + 6] = s.v1;
        o[k + 7] = s.k;
        o[k + 8] = s.hatch ? 1 : 0;
        o[k + 9] = s.holed ? 1 : 0;
        o[k + 10] = steelSlotOf.get(s.slot);
        o[k + 11] = s.s.cols;
        o[k + 12] = s.s.rows;
        if (b) {
          o[k + 13] = 1;
          o[k + 14] = b.u;
          o[k + 15] = b.v;
          o[k + 16] = b.r;
          o[k + 17] = b.d;
        }
      });
    },
    put(o) {
      for (const p of R.steels) p.steel = null;
      R.steels.length = 0;
      for (let k = 0; k < o.length && o[k]; k += STEEL) {
        const p = P[o[k] - 1],
          slot = R.steelSlots[o[k + 10]];
        slot.s.cols = o[k + 11];
        slot.s.rows = o[k + 12];
        p.steel = {
          on: true,
          slot,
          s: slot.s,
          side: o[k + 1],
          w: o[k + 2],
          u0: o[k + 3],
          v0: o[k + 4],
          u1: o[k + 5],
          v1: o[k + 6],
          k: o[k + 7],
          t: 9,
          quads: [],
          hatch: !!o[k + 8],
          holed: !!o[k + 9],
          hits: 0,
          bent: o[k + 13] ? { u: o[k + 14], v: o[k + 15], r: o[k + 16], d: o[k + 17] } : undefined,
        };
        R.steels.push(p);
      }
      R.dirty(false, true);
      G.shadow.dirty = true;
    },
  });
  let ls = null,
    ln = 0;
  bank('scars', {
    n: MAXSCAR * SCAR,
    gather(o) {
      const L = R.scars,
        z = L[L.length - 1];
      if (z === ls && L.length === ln) return;
      ls = z;
      ln = L.length;
      o.fill(0);
      for (let i = 0; i < Math.min(MAXSCAR, L.length); i++) {
        o[i * SCAR] = 1;
        for (let j = 0; j < 15; j++) o[i * SCAR + 1 + j] = L[i][j];
      }
    },
    put(o) {
      R.scars.length = 0;
      for (let i = 0; i < MAXSCAR && o[i * SCAR]; i++) R.scars.push([...o.subarray(i * SCAR + 1, i * SCAR + 16), null]);
      R.dirty(false, true);
    },
  });
  // ---- buffers that go to the GPU as they are
  buffer('decals', () => fx.rec.decalBuf);
  buffer('rubble', () => G.world.rubble.buf());
  buffer('shafts', () => fx.beams.mesh.geometry.attributes.bO);
  const lt = () => G.light.tex;
  bank('light', {
    type: Uint8Array,
    live: () => lt().image.data,
    gate: () => lt().version,
    every: 5, // the light eases between states anyway
    upload: () => (lt().needsUpdate = true),
  });
  const Y = G.yard;
  if (Y) {
    for (const n in Y.watch) buffer(n, Y.watch[n]); // what else outdoors can change
    Y.over.meshes.forEach((m, i) => {
      buffer('yardP' + i, () => m.geometry.attributes.position);
      buffer('yardD' + i, () => m.geometry.attributes.dat);
    });
  }
  const inst = (insts = G.scene.children.filter(m => m.isInstancedMesh && m.material.uniforms?.uPulse));
  inst.forEach((m, i) => buffer('item' + i, () => m.instanceMatrix));
  bank('counts', {
    type: Int32Array,
    n: 5 + inst.length,
    gather(o) {
      o[0] = fx.rec.count();
      o[1] = fx.beams.mesh.geometry.instanceCount;
      o[2] = fx.beams.mesh.visible ? 1 : 0;
      o[3] = G.world.rubble.shown();
      inst.forEach((m, i) => (o[4 + i] = m.count));
    },
    put(o) {
      fx.rec.count(o[0]);
      fx.beams.mesh.geometry.instanceCount = o[1];
      fx.beams.mesh.visible = !!o[2];
      G.world.rubble.show(o[3]);
      inst.forEach((m, i) => {
        m.count = o[4 + i];
        m.visible = m.count > 0;
      });
      G.shadow.dirty = true;
    },
  });
  // boards and steel plates. Rows that belong to flying pieces are left out: those follow the pieces themselves
  bank('boards', { n: dyn.cap * QF, special: true });
  const S = byName.boards.S;
  for (let q = 0; q < dyn.cap; q++) emptyQuad(S, q);
  byName.boards.L32 = words(dyn.a);
}
let insts = [],
  recording = false;
export const setRecording = v => (recording = v);
function emptyQuad(a, q) {
  a.fill(0, q * QF, q * QF + QF);
  for (let k = 0; k < 4; k++) a[q * QF + k * 27 + 1] = -500;
}
// texture space that the game leaves dirty between uses gets one fixed value, so every round starts from the same bytes
function wipe(D) {
  const W2 = atlas.w * 2,
    blank = (s, cols, rows) => {
      for (let y = -1; y <= rows; y++) D.fill(255, s.off + y * W2 - 2, s.off + y * W2 + (cols + 1) * 2);
    };
  for (const s of R.slots) blank(s.s, 64, 64);
  for (const s of R.steelSlots) blank(s.s, s.cw, s.ch);
  for (const o of opens) if (o.barr) blank(o.barr.s, o.barr.s.cols, o.barr.s.rows);
}
// the untouched house, written straight into the atlas
function pristine() {
  const D = atlas.data;
  D.fill(0);
  for (const p of P) {
    if (p.perm) continue;
    fill(p.s, 0, 0, p.cols - 1, p.rows - 1, 0, 0);
    for (const o of p.openings)
      fill(p.s, Math.round(o.u0 * 32), Math.round(o.v0 * 32), Math.round(o.u1 * 32) - 1, Math.round(o.v1 * 32) - 1, 255, 255);
  }
  wipe(D);
  clearDirty();
}
function clearDirty() {
  for (const s of atlas.dirty) s.d = false;
  atlas.dirty.length = 0;
}
// ------------------------------------------------------------------ recording
const shared = {}; // most buffers start every round the same way: keep one copy
export class WorldLog {
  constructor() {
    this.w = new Log(1 << 19); // the house
    this.b = new Log(1 << 19); // loose pieces
    this.base = {};
    this.born = new Map();
  }
  start() {
    wipe(atlas.data);
    shadow.set(atlas.data);
    for (const i of tap.list) tap[i].on = false;
    tap.list.length = 0;
    for (const q of quadList) quadMark[q] = 0;
    quadList.length = 0;
    for (const b of banks) {
      if (b.special) {
        for (let q = 0; q < dyn.cap; q++) emptyQuad(b.S, q);
        continue;
      }
      if (b.gather) {
        b.gather(b.L);
        b.S.set(b.L);
      } else b.S.set(b.live());
      b.ver = b.gate ? b.gate() : -1;
      const s = (shared[b.name] ||= b.S.slice()),
        A = words(s);
      let same = true;
      for (let i = 0; i < A.length; i++)
        if (A[i] !== b.S32[i]) {
          same = false;
          break;
        }
      this.base[b.name] = same ? s : b.S.slice();
    }
    lastAge.fill(1e9);
    gen.fill(0);
    DB.fill(0);
    SB.fill(0);
    bodyD.fill(0);
    bodyS.fill(0);
    setRecording(true);
  }
  tick(n, T, all) {
    const w = this.w;
    w.begin();
    const D = atlas.data,
      W2 = atlas.w * 2;
    if (all) {
      // make the shadow byte-exact, including texture space nobody looks at right now
      for (const L of [R.slots, R.steelSlots])
        for (const s of L) {
          const c = s.s.cols,
            r = s.s.rows;
          if (s.cw) [s.s.cols, s.s.rows] = [s.cw, s.ch];
          mark(s.s.ri, 0, 0, s.s.cols - 1, s.s.rows - 1);
          s.s.cols = c;
          s.s.rows = r;
        }
    }
    for (const i of tap.list) {
      const t = tap[i],
        s = surfs[i];
      t.on = false;
      diffRect(w, RECT, i, t.x0, t.y0, D, shadow, s.off + (t.y0 - 1) * W2 + (t.x0 - 1) * 2, W2, t.x1 - t.x0 + 3, t.y1 - t.y0 + 3);
    }
    tap.list.length = 0;
    for (const b of banks) {
      if (b.special) continue;
      if (b.every && n % b.every && !all) continue;
      if (b.gate) {
        const v = b.gate();
        if (v === b.ver && !all) continue;
        b.ver = v;
      }
      if (b.gather) {
        b.gather(b.L);
        diffWords(w, b.id, b.L32, b.S32);
      } else diffWords(w, b.id, words(b.live()), b.S32);
    }
    // loose pieces first: they tell which quads are theirs
    const own = this.pieces(T);
    const b = byName.boards,
      A = dyn.a;
    for (const q of quadList) {
      quadMark[q] = 0;
      if (own[q]) {
        // a board's row was handed to a flying piece: the board is gone
        if (b.S[q * QF + 1] === -500) continue;
        const keep = A.slice(q * QF, q * QF + QF);
        emptyQuad(A, q);
        diffWords(w, b.id, b.L32, b.S32, q * QF, q * QF + QF);
        A.set(keep, q * QF);
        continue;
      }
      if (A[q * QF + 1] === -500 && A[q * QF + 28] === -500) {
        if (b.S[q * QF + 1] === -500) continue;
        emptyQuad(A, q);
      }
      diffWords(w, b.id, b.L32, b.S32, q * QF, q * QF + QF);
    }
    quadList.length = 0;
    w.end();
    this.b.begin();
    diffWords(this.b, 1, DB32, bodyD32);
    diffWords(this.b, 2, SB32, bodyS32);
    this.b.end();
  }
  pieces(T) {
    ownQ.fill(0);
    const B = fx.bodies.list;
    for (let i = 0; i < NBODY; i++) {
      const b = B[i],
        k = i * 8;
      if (!b.on) {
        if (DB[k + 7]) DB.fill(0, k, k + 8);
        lastAge[i] = 1e9;
        continue;
      }
      if (b.quad >= 0) ownQ[b.quad] = 1;
      if (b.age < lastAge[i] || !DB[k + 7]) {
        const o = i * BF,
          m = b.m;
        gen[i] = (gen[i] + 1) & 127;
        SB.fill(0, o, o + BF);
        SB[o] = b.kind;
        SB[o + 1] = b.hx;
        SB[o + 2] = b.hy;
        SB[o + 3] = b.hz;
        SB[o + 4] = b.layer;
        SB[o + 5] = b.tint;
        SB[o + 6] = b.jit;
        SB[o + 7] = b.seed;
        if (b.rect) for (let j = 0; j < 4; j++) SB[o + 8 + j] = b.rect[j];
        SB[o + 12] = b.hot;
        SB[o + 13] = T - b.age;
        SB[o + 14] = T + b.life - b.age;
        if (b.kind === 2 && m) {
          SB[o + 15] = b.side;
          SB[o + 16] = b.quad;
          SB[o + 17] = m.layer;
          SB[o + 18] = m.core;
          SB[o + 19] = m.back;
          SB[o + 20] = m.thick;
          SB[o + 21] = m.uvx;
          SB[o + 22] = m.uvy;
          SB[o + 23] = m.du;
          SB[o + 24] = m.dv;
          SB[o + 25] = m.s.ri;
        }
      }
      lastAge[i] = b.age;
      DB[k] = c16(b.x * POS);
      DB[k + 1] = c16(b.y * POS);
      DB[k + 2] = c16(b.z * POS);
      DB[k + 3] = b.qx * 32000;
      DB[k + 4] = b.qy * 32000;
      DB[k + 5] = b.qz * 32000;
      DB[k + 6] = b.qw * 32000;
      DB[k + 7] = (gen[i] << 1) | 1;
    }
    return ownQ;
  }
  stop() {
    setRecording(false);
    this.w.trim();
    this.b.trim();
  }
  get bytes() {
    let n = this.w.bytes + this.b.bytes;
    for (const k in this.base) if (this.base[k] !== shared[k]) n += this.base[k].byteLength;
    return n;
  }
}
const c16 = x => (x > 32767 ? 32767 : x < -32768 ? -32768 : x);
const ownQ = new Uint8Array(1024),
  bodyD = new Int16Array(NBODY * 8),
  bodyS = new Float32Array(NBODY * BF),
  prevD = new Int16Array(NBODY * 8),
  bodyD32 = words(bodyD),
  bodyS32 = words(bodyS),
  bodyD8 = new Uint8Array(bodyD.buffer),
  bodyS8 = new Uint8Array(bodyS.buffer),
  DB32 = words(DB),
  SB32 = words(SB);
function mark(i, x0, y0, x1, y1) {
  const t = tap[i];
  if (!t.on) {
    t.on = true;
    t.x0 = x0;
    t.y0 = y0;
    t.x1 = x1;
    t.y1 = y1;
    tap.list.push(i);
  } else {
    t.x0 = Math.min(t.x0, x0);
    t.y0 = Math.min(t.y0, y0);
    t.x1 = Math.max(t.x1, x1);
    t.y1 = Math.max(t.y1, y1);
  }
}
// ------------------------------------------------------------------ the live match, put aside while a replay uses the house
// exact = called right after a full tick: the known state and the drawn one are the same bytes
export function save(exact) {
  const s = { atlas: atlas.data.slice(), banks: {}, dyn: dyn.a.slice() };
  for (const b of banks) if (!b.special && b.live) s.banks[b.name] = b.live().slice();
  s.known = exact ? null : shadow.slice();
  s.shadow = banks.map(b => b.S.slice());
  s.clean = banks.map(b => !!b.gate && b.gate() === b.ver);
  s.body = [bodyD.slice(), bodyS.slice()];
  const n = P.reduce((q, p) => q + p.lines.reduce((a, l) => a + l.n, 0), 0),
    hp = (s.hp = new Float32Array(n)),
    la = (s.la = []);
  let i = 0;
  s.panels = P.map(p => {
    for (const l of p.lines) {
      hp.set(l.hp, i);
      i += l.n;
      la.push(l.alive);
    }
    return { damaged: p.damaged, steel: p.steel, block: p.block.slice(), version: p.version };
  });
  s.steels = R.steels.slice();
  s.scars = R.scars.slice();
  s.slots = R.steelSlots.map(q => [q.s.cols, q.s.rows]);
  s.alive = parts.alive.slice();
  s.props = parts.props.map(p => p.alive);
  s.opens = opens.map(o => [o.barr?.on, o.glass?.broken, o.glass?.bars]);
  s.shaft = [fx.beams.mesh.geometry.instanceCount, fx.beams.mesh.visible];
  s.inst = insts.map(m => [m.count, m.visible]);
  const bm = fx.bodies.mesh;
  s.batch = [bm.geometry.attributes.iPos.data.array.slice(), bm.geometry.instanceCount, bm.visible];
  const f = fx.rec;
  s.fx = {
    P: f.P.slice(),
    v: f.get(),
    lists: ['jets', 'smokes'].map(k => [k, f[k].slice(), f[k].map(o => ({ ...o }))]),
  };
  s.version = G.world.version;
  s.marks = f.state();
  s.blood = blood.state();
  s.people = [];
  s.held = blood.hold(s.people);
  f.freeze(true);
  busy = true;
  return s;
}
export function restore(s) {
  atlas.data.set(s.atlas);
  shadow.set(s.known || s.atlas);
  clearDirty();
  atlas.tex.needsUpdate = true;
  banks.forEach((b, i) => {
    b.S.set(s.shadow[i]);
    if (s.banks[b.name]) {
      b.live().set(s.banks[b.name]);
      b.upload();
    }
  });
  dyn.a.set(s.dyn);
  allQuads();
  bodyD.set(s.body[0]);
  bodyS.set(s.body[1]);
  let i = 0,
    j = 0;
  P.forEach((p, n) => {
    const q = s.panels[n];
    for (const l of p.lines) {
      l.hp.set(s.hp.subarray(i, i + l.n));
      i += l.n;
      l.alive = s.la[j++];
    }
    p.damaged = q.damaged;
    p.steel = q.steel;
    p.block.set(q.block);
    p.version = q.version;
  });
  R.steels.length = R.scars.length = 0;
  R.steels.push(...s.steels);
  R.scars.push(...s.scars);
  R.steelSlots.forEach((q, n) => ([q.s.cols, q.s.rows] = s.slots[n]));
  parts.alive.set(s.alive);
  parts.props.forEach((p, n) => (p.alive = s.props[n]));
  opens.forEach((o, n) => {
    if (o.barr) o.barr.on = s.opens[n][0];
    if (o.glass) [, o.glass.broken, o.glass.bars] = s.opens[n];
  });
  const bg = fx.beams.mesh;
  [bg.geometry.instanceCount, bg.visible] = s.shaft;
  insts.forEach((m, n) => ([m.count, m.visible] = s.inst[n]));
  const bm = fx.bodies.mesh,
    ib = bm.geometry.attributes.iPos.data;
  ib.array.set(s.batch[0]);
  bm.geometry.instanceCount = s.batch[1];
  bm.visible = s.batch[2];
  ib.clearUpdateRanges();
  ib.needsUpdate = true;
  const f = fx.rec;
  f.P.set(s.fx.P);
  f.set(s.fx.v);
  f.freeze(false);
  blood.release(s.held);
  for (const [k, refs, copies] of s.fx.lists) {
    f[k].length = 0;
    refs.forEach((o, n) => f[k].push(Object.assign(o, copies[n])));
  }
  R.dirty(true, true, true);
  G.shadow.dirty = true;
  G.world.version = s.version;
  banks.forEach((b, n) => (b.ver = s.clean[n] ? b.gate() : -1)); // our own uploads are not changes
  busy = false;
}
function allQuads() {
  dyn.ib.clearUpdateRanges();
  dyn.ib.addUpdateRange(0, dyn.a.length);
  dyn.ib.needsUpdate = true;
}
// ------------------------------------------------------------------ playback
const rects = new Map();
let full = false;
// from the untouched house, or from the live one when the round is still the current one
export class WorldView {
  constructor(log, live) {
    this.l = log;
    this.wi = this.bi = log.w.ticks - 1; // last tick applied
    if (!live) {
      pristine();
      shadow.set(atlas.data);
      for (const b of banks) {
        if (b.special) for (let q = 0; q < dyn.cap; q++) emptyQuad(b.S, q);
        else b.S.set(log.base[b.name]);
        b.hot = true;
      }
      for (const p of P) if (!p.perm) cells(p, 0, 0, p.cols - 1, p.rows - 1);
      bodyD.fill(0);
      bodyS.fill(0);
      this.wi = this.bi = -1;
      full = true;
    }
    prevD.set(bodyD);
    this.drawn = [];
    for (const b of banks) b.hot = true;
    this.sync();
  }
  // i = tick whose state should be on screen; loose pieces are blended between i and i + 1
  seek(i) {
    const L = this.l,
      N = L.w.ticks;
    i = Math.min(N - 1, Math.max(-1, i));
    let any = false;
    while (this.wi < i) {
      this.apply(L.w.d, L.w.at[++this.wi]);
      any = true;
    }
    while (this.wi > i) {
      this.apply(L.w.d, L.w.at[this.wi--]);
      any = true;
    }
    if (any) this.sync();
    if (this.bi !== Math.min(N - 1, i + 1)) {
      this.pieces(i);
      prevD.set(bodyD);
      this.pieces(Math.min(N - 1, i + 1));
    }
    return any;
  }
  pieces(i) {
    const b = this.l.b,
      one = o => {
        reader.o = o;
        for (let c = b.d[reader.o++]; c; c = b.d[reader.o++]) applyWords(b.d, c === 1 ? bodyD8 : bodyS8);
      };
    while (this.bi < i) one(b.at[++this.bi]);
    while (this.bi > i) one(b.at[this.bi--]);
  }
  apply(D, o) {
    reader.o = o;
    const W2 = atlas.w * 2;
    for (let c = D[reader.o++]; c; c = D[reader.o++]) {
      if (c === RECT) {
        const i = readNum(D),
          x = readNum(D),
          y = readNum(D),
          w = readNum(D),
          h = readNum(D);
        applyRect(D, shadow, surfs[i].off + (y - 1) * W2 + (x - 1) * 2, W2, w, h);
        const r = rects.get(i);
        if (!r) rects.set(i, [x, y, x + w - 3, y + h - 3]);
        else {
          r[0] = Math.min(r[0], x);
          r[1] = Math.min(r[1], y);
          r[2] = Math.max(r[2], x + w - 3);
          r[3] = Math.max(r[3], y + h - 3);
        }
      } else {
        const b = banks[c - 1];
        applyWords(D, b.S8);
        b.hot = true;
      }
    }
  }
  // copy the new state into what is drawn
  sync() {
    const D = atlas.data,
      W2 = atlas.w * 2;
    if (rects.size > 90) full = true;
    for (const [i, r] of rects) {
      const s = surfs[i],
        n = (r[2] - r[0] + 3) * 2;
      for (let y = r[1] - 1; y <= r[3] + 1; y++) {
        const o = s.off + y * W2 + (r[0] - 1) * 2;
        for (let k = o; k < o + n; k++) D[k] = shadow[k];
      }
      if (panelOf[i]) cells(panelOf[i], r[0], r[1], r[2], r[3]);
      if (!full) {
        if (!s.d) {
          s.d = true;
          atlas.dirty.push(s);
          s.x0 = r[0];
          s.y0 = r[1];
          s.x1 = r[2];
          s.y1 = r[3];
        } else {
          s.x0 = Math.min(s.x0, r[0]);
          s.y0 = Math.min(s.y0, r[1]);
          s.x1 = Math.max(s.x1, r[2]);
          s.y1 = Math.max(s.y1, r[3]);
        }
      }
    }
    if (rects.size) G.shadow.dirty = true;
    rects.clear();
    if (full) {
      full = false;
      clearDirty();
      atlas.tex.needsUpdate = true;
    }
    for (const b of banks) {
      if (!b.hot) continue;
      b.hot = false;
      if (b.special) {
        dyn.a.set(b.S);
        allQuads();
        this.drawn.length = 0;
      } else if (b.put) b.put(b.S);
      else {
        b.live().set(b.S);
        if (b.name === 'decals' && !level()) fx.rec.noBlood();
        b.upload();
      }
    }
  }
  // loose pieces at blend k between the two ticks, time t
  draw(t, k) {
    const mesh = fx.bodies.mesh,
      ib = mesh.geometry.attributes.iPos.data,
      a = ib.array;
    let n = 0;
    const old = this.drawn,
      now = (this.drawn = this.spare || []);
    this.spare = old;
    now.length = 0;
    for (let i = 0; i < NBODY; i++) {
      const c = i * 8,
        s = i * BF;
      let f = k;
      if (!bodyD[c + 7]) continue;
      if (prevD[c + 7] !== bodyD[c + 7]) f = 1;
      const v = j => prevD[c + j] + (bodyD[c + j] - prevD[c + j]) * f,
        die = bodyS[s + 14] - t,
        sc = die < 0.45 ? Math.max(0.02, die / 0.45) : 1,
        sg =
          prevD[c + 3] * bodyD[c + 3] + prevD[c + 4] * bodyD[c + 4] + prevD[c + 5] * bodyD[c + 5] + prevD[c + 6] * bodyD[c + 6] < 0 && f < 1 ? -1 : 1,
        w = j => prevD[c + j] * sg * (1 - f) + bodyD[c + j] * f;
      const x = v(0) / POS,
        y = v(1) / POS,
        z = v(2) / POS;
      let qx = w(3),
        qy = w(4),
        qz = w(5),
        qw = w(6);
      const l = 1 / (Math.hypot(qx, qy, qz, qw) || 1);
      qx *= l;
      qy *= l;
      qz *= l;
      qw *= l;
      if (bodyS[s] === 2) {
        chunk(s, x, y, z, qx, qy, qz, qw, sc);
        now.push(bodyS[s + 16]);
        continue;
      }
      let o = n++ * 19;
      a[o++] = x;
      a[o++] = y;
      a[o++] = z;
      a[o++] = bodyS[s + 1] * 2 * sc;
      a[o++] = bodyS[s + 2] * 2 * sc;
      a[o++] = bodyS[s + 3] * 2 * sc;
      a[o++] = qx;
      a[o++] = qy;
      a[o++] = qz;
      a[o++] = qw;
      a[o++] = bodyS[s + 4];
      a[o++] = bodyS[s + 5];
      a[o++] = bodyS[s + 6];
      a[o++] = bodyS[s + 7];
      a[o++] = bodyS[s + 12] > 0 ? bodyS[s + 12] * Math.max(0, 1 - (t - bodyS[s + 13]) * 0.5) * 3 : 0;
      for (let j = 0; j < 4; j++) a[o++] = bodyS[s + 8 + j];
    }
    for (const q of old) if (!now.includes(q)) hideQuad(q);
    mesh.geometry.instanceCount = n;
    mesh.visible = n > 0;
    ib.clearUpdateRanges();
    ib.addUpdateRange(0, Math.max(1, n) * 19);
    ib.needsUpdate = true;
  }
}
function hideQuad(q) {
  for (let k = 0; k < 4; k++) dyn.a[q * QF + k * 27 + 1] = -500;
  dyn.touch(q);
}
const O = [0, 0, 0],
  UX = [0, 0, 0],
  VX = [0, 0, 0],
  NX = [0, 0, 0],
  mat = { s: null, ch: 0, layer: 0, core: 0, back: 0, thick: 0, uvx: 0, uvy: 0, eao: null, du: 0, dv: 0 };
function chunk(s, px, py, pz, x, y, z, w, k) {
  const B = bodyS,
    hx = B[s + 1],
    hy = B[s + 2],
    side = B[s + 15];
  UX[0] = (1 - 2 * (y * y + z * z)) * k;
  UX[1] = 2 * (x * y + w * z) * k;
  UX[2] = 2 * (x * z - w * y) * k;
  VX[0] = 2 * (x * y - w * z) * k;
  VX[1] = (1 - 2 * (x * x + z * z)) * k;
  VX[2] = 2 * (y * z + w * x) * k;
  NX[0] = 2 * (x * z + w * y);
  NX[1] = 2 * (y * z - w * x);
  NX[2] = 1 - 2 * (x * x + y * y);
  O[0] = px - UX[0] * hx - VX[0] * hy;
  O[1] = py + (k < 1 ? -(1 - k) * 0.02 : 0) - UX[1] * hx - VX[1] * hy;
  O[2] = pz - UX[2] * hx - VX[2] * hy;
  mat.layer = B[s + 17];
  mat.core = B[s + 18];
  mat.back = B[s + 19];
  mat.thick = B[s + 20];
  mat.uvx = B[s + 21];
  mat.uvy = B[s + 22];
  mat.du = B[s + 23];
  mat.dv = B[s + 24];
  mat.s = surfs[B[s + 25]];
  writeQuad(dyn, B[s + 16], O, UX, VX, NX, B[s + 3] * side, side, 0, 0, hx * 2, hy * 2, mat, 0, 0);
}
// for tests: differences between what is drawn now and a saved state
export function compare(s) {
  const out = {},
    cnt = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
      return n;
    };
  out.atlas = cnt(atlas.data, s.atlas);
  out.atlasSize = atlas.data.length;
  out.parts = cnt(parts.alive, s.alive);
  out.dyn = 0;
  for (let q = 0; q < dyn.cap; q++) {
    const a = dyn.a.subarray(q * QF, q * QF + QF),
      b = s.dyn.subarray(q * QF, q * QF + QF);
    if (a[1] !== -500 || b[1] !== -500) out.dyn += cnt(a, b); // rows not in use may hold leftovers
  }
  out.particles = cnt(fx.rec.P, s.fx.P);
  let hp = 0,
    exact = 0,
    dmg = 0,
    blk = 0,
    i = 0,
    steel = 0;
  P.forEach((p, n) => {
    for (const l of p.lines)
      for (let k = 0; k < l.n; k++, i++) {
        if (l.hp[k] > 0 !== s.hp[i] > 0) hp++;
        if (l.hp[k] !== s.hp[i]) exact++;
      }
    if (p.damaged !== s.panels[n].damaged) dmg++;
    blk += cnt(p.block, s.panels[n].block);
    if (!!p.steel !== !!s.panels[n].steel) steel++;
  });
  Object.assign(out, { timber: hp, timberExact: exact, panels: dmg, cells: blk, steel, decals: 0 });
  for (const b of banks) if (s.banks[b.name]) out[b.name] = cnt(b.live(), s.banks[b.name]);
  out.marks = fx.rec.state() === s.marks ? 0 : 1;
  out.blood = blood.state() === s.blood ? 0 : 1;
  out.shadow = cnt(shadow, s.known || s.atlas);
  out.scars = Math.abs(R.scars.length - s.scars.length);
  out.glass = opens.reduce((n, o, k) => n + (o.barr?.on !== s.opens[k][0] ? 1 : 0) + (o.glass?.broken !== s.opens[k][1] ? 1 : 0), 0);
  return out;
}
