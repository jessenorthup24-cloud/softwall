// The human you see. One skinned mesh, one material, one draw call per character. Geometry + atlas are built by tools/body_*.py.
// Bones are flat: every frame we write world matrices straight from the pose, plus 4 helper 'twist' bones that stop shoulders and forearms from candy-wrapping.
import * as THREE from 'three';
import { G, bytes } from '../core/ctx.js';
import { S } from '../core/pose.js';
import { skinMaterial, MAXW } from './material.js';
import { addBare } from '../../body/bare.js';
let attrs = null,
  parts = null,
  ups = [],
  tex = null,
  rawPos,
  rawJ,
  rawW,
  lod1 = null;
const geos = new Map();
const image = async (path, srgb) => {
  const b = await createImageBitmap(new Blob([await bytes(path)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' });
  const t = new THREE.Texture(b);
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = G.q.name === 'high' ? 8 : G.q.name === 'mid' ? 4 : 1;
  t.needsUpdate = true;
  return t;
};
export async function loadBody() {
  const [buf, a, b, n, orm] = await Promise.all([
    bytes('assets/soldier.bin'),
    image('assets/soldier_a.jpg', true),
    image('assets/soldier_b.jpg', true),
    G.q.normalMaps ? image('assets/soldier_n.jpg') : null,
    image('assets/soldier_orm.jpg'),
  ]);
  const hl = new DataView(buf).getUint32(4, true),
    h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))),
    at = (k, T, m) => new T(buf, 8 + hl + h.views[k][0], h.views[k][1] / T.BYTES_PER_ELEMENT),
    N = h.count;
  const q = at('position', Uint16Array);
  rawPos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) rawPos[i * 3 + k] = h.min[k] + (q[i * 4 + k] / 65535) * h.size[k];
  const nor = at('normal', Int8Array),
    mt = new Uint8Array(N);
  for (let i = 0; i < N; i++) mt[i] = nor[i * 4 + 3];
  for (const p of h.parts) p.idx = at('index', Uint16Array).subarray(p.start, p.start + p.count);
  const d = addBare({ pos: rawPos, nor, mat: mt, uv: at('uv', Uint16Array), j: at('skinIndex', Uint8Array), w: at('skinWeight', Uint8Array), parts: h.parts });
  rawPos = d.pos;
  rawJ = d.j;
  rawW = d.w;
  parts = d.parts;
  ups = d.ups;
  const B = THREE.BufferAttribute;
  attrs = {
    position: new B(rawPos, 3),
    normal: new B(d.nor, 4, true),
    aMat: new B(d.mat, 1),
    uv: new B(d.uv, 2, true),
    skinIndex: new B(rawJ, 4),
    skinWeight: new B(rawW, 4, true),
  };
  const s = new Set();
  for (const p of parts) if (p.lod === 1 && p.set !== 'bare') for (const i of p.idx) s.add(i);
  lod1 = Uint16Array.from(s);
  tex = { soldier: a, player: b, normal: n, orm, detail: G.q.normalMaps ? weave() : null };
  G.makeView = makeView;
}
/** tiny tiling thread normal map: the atlas carries folds and seams, this carries the cloth itself up close */
function weave() {
  const n = 64,
    d = new Uint8Array(n * n * 4),
    H = (x, y) => {
      const u = x / 16,
        v = y / 16,
        over = (Math.floor(u) + Math.floor(v)) & 1,
        a = Math.sin((u % 1) * Math.PI),
        b = Math.sin((v % 1) * Math.PI);
      return over ? a * (0.55 + 0.45 * b) : b * (0.55 + 0.45 * a);
    };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = H((x + 1) % n, y) - H((x + n - 1) % n, y),
        dy = H(x, (y + 1) % n) - H(x, (y + n - 1) % n),
        i = (y * n + x) * 4;
      d[i] = 128 - dx * 190;
      d[i + 1] = 128 - dy * 190;
      d[i + 2] = 255 * H(x, y);
      d[i + 3] = 255;
    }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
/** geometry = shared vertex buffers + an index holding [LOD0 | LOD1] of the parts this character wears */
function geometry(sets, plain) {
  const key = sets.join();
  let g = !plain && geos.get(key);
  if (g) return g;
  g = new THREE.BufferGeometry();
  for (const k in attrs) g.setAttribute(k, attrs[k]);
  if (plain) for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, attrs[k].clone().setUsage(THREE.DynamicDrawUsage)); // the shirt moves with the arms
  const r = [],
    pick = l => parts.filter(p => p.lod === l && !sets.includes('-' + p.name) && (sets.includes(p.set) || sets.includes('+' + p.name))),
    a = pick(0),
    b = pick(1);
  let n = 0;
  const all = [...a, ...b];
  const ix = new Uint16Array(all.reduce((s, p) => s + p.count, 0));
  for (const p of all) {
    ix.set(p.idx, n);
    n += p.count;
  }
  const n0 = a.reduce((s, p) => s + p.count, 0);
  r.push([0, n0], [n0, n - n0]);
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.userData.lod = r;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3);
  if (!plain) geos.set(key, g);
  return g;
}
const Q = new THREE.Quaternion(),
  T = new THREE.Quaternion(),
  V = new THREE.Vector3(),
  A = new THREE.Vector3(),
  ONE = new THREE.Vector3(1, 1, 1);
const NARROW = 0.022,
  HANG = -0.97,
  RAISED = 0.57; // elbow over shoulder in the two shapes of the shirt
/** the shirt has settled on the body twice, with the arms hanging and with the hands behind the head (tools/look/shirt.py): in between it is in between */
function drape(geo, L, R) {
  const P = geo.attributes.position,
    N = geo.attributes.normal,
    p = P.array,
    n = N.array,
    p0 = attrs.position.array,
    n0 = attrs.normal.array,
    U = geo.attributes.uv,
    u0 = attrs.uv.array;
  let from = 1e9,
    to = 0;
  for (const { first, pos, nor, lit } of ups) {
    const c = pos.length / 3;
    from = Math.min(from, first);
    to = Math.max(to, first + c);
    for (let i = 0; i < c; i++) {
      const a = (first + i) * 3,
        s = Math.min(1, Math.max(0, 0.5 + p0[a] * 6)),
        k = L * s + R * (1 - s);
      const t = (first + i) * 2;
      U.array[t] = u0[t] + (lit[i] * 257 - u0[t]) * k;
      for (let j = 0; j < 3; j++) {
        p[a + j] = p0[a + j] + (pos[i * 3 + j] - p0[a + j]) * k;
        const b = (first + i) * 4 + j;
        n[b] = n0[b] + (nor[i * 4 + j] - n0[b]) * k;
      }
    }
  }
  for (const A of [P, N, U]) {
    A.clearUpdateRanges();
    A.addUpdateRange(from * A.itemSize, (to - from) * A.itemSize);
    A.needsUpdate = true;
  }
}
const rng = s => {
  s = Math.imul(s ^ 0x9e3779b9, 0x85ebca6b);
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
};
export function makeView(c) {
  const N = S.N,
    names = S.names.concat(
      S.twist.map(t => t.name),
      ['kneeL', 'kneeR', 'elbowL', 'elbowR'],
      c.dress?.plain ? ['L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'L', 'R'].map(s => 'shoulder' + s) : [],
    ),
    bone = n => {
      const b = new THREE.Bone();
      b.name = n;
      b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
      return b;
    };
  // twist bones pivot on the joint that owns the limb segment (any point on the axis is equivalent)
  const tw = S.twist.map((t, i) => {
    const arm = t.name.startsWith('armT'),
      own = t.parent,
      s = S.J[t.src],
      ax = new THREE.Vector3(
        S.tail[own * 3] - S.pos[own * 3],
        S.tail[own * 3 + 1] - S.pos[own * 3 + 1],
        S.tail[own * 3 + 2] - S.pos[own * 3 + 2],
      ).normalize();
    return { i: N + i, arm, own, src: s, par: S.parent[own], ax };
  });
  // half-angle bones: a bent knee / elbow keeps its volume instead of folding flat
  const half = [
    ['thighL', 'shinL'],
    ['thighR', 'shinR'],
    ['armL', 'forearmL'],
    ['armR', 'forearmR'],
  ].map(([a, b], i) => ({ i: N + 4 + i, a: S.J[a], b: S.J[b] }));
  // the hostage's shirt (src/body/shirt.js) has three of them for each shoulder, between the collar bone and the arm without its twist, and one
  // for each upper arm, halfway through that twist
  if (c.dress?.plain) {
    const more = ['L', 'R'].map(s => ({ a: S.J['clav' + s], b: S.J['arm' + s], t: tw.find(t => t.arm && t.own === S.J['arm' + s]).i }));
    for (let i = 0; i < 6; i++) half.push({ ...more[i < 3 ? 0 : 1], i: N + 8 + i, k: ((i % 3) + 1) / 4 });
    more.forEach((h, i) => half.push({ ...h, i: N + 14 + i, a: h.b, k: 0.5 }));
  }
  const under = (j, a) => j === a || (j > 0 && under(S.parent[j], a)),
    near = c.dress?.plain && {
      wp: new Float32Array(N * 3),
      up: [-1, -1],
      arms: ['L', 'R'].map(s => ({ a: S.J['clav' + s] * 3, b: S.J['arm' + s] * 3, elbow: S.J['forearm' + s] * 3, all: [...Array(N).keys()].filter(j => under(j, S.J['arm' + s])).map(j => j * 3) })),
    };
  const bones = names.map(bone),
    inv = names.map((n, j) => {
      const k = j < N ? j : j < N + 4 ? tw[j - N].own : half[j - N - 4].b;
      return new THREE.Matrix4().makeTranslation(-S.pos[k * 3], -S.pos[k * 3 + 1], -S.pos[k * 3 + 2]);
    });
  const helpOwn = k => (k < N + 4 ? tw[k - N].own : half[k - N - 4].b);
  const R = rng(c.seed * 7919),
    enemy = c.variant !== 'player',
    sets = c.dress?.sets || ['core', enemy ? 'enemy' : 'player'];
  if (!c.dress) {
    if (!enemy || R() < 0.55) sets.push('antenna');
    if (enemy && R() < 0.5) sets.push('strobe');
  }
  const geo = geometry(sets, c.dress?.plain),
    dark = c.dress ? c.dress.dark : !enemy,
    mat = (G.skin || skinMaterial)(dark ? tex.player : tex.soldier, tex, !!c.dress?.plain);
  if (enemy || c.dress) {
    const l = 0.9 + 0.16 * R(),
      w = (R() - 0.5) * 0.07;
    mat.color.setRGB(l * (1 + w), l, l * (1 - w));
  }
  if (c.dress?.camo && mat.userData.u.uCamo) {
    mat.userData.u.uCamo.value.setRGB(...c.dress.camo);
    mat.userData.u.uTeam.value.setRGB(...c.dress.rim);
    const q = c.dress.plain;
    if (q) {
      mat.userData.u.uPlain.value = 1;
      ['top', 'leg', 'skin', 'shoe'].forEach((k, i) => mat.userData.u.uWear.value[i].setRGB(...q[k]));
    }
  }
  const m = new THREE.SkinnedMesh(geo, mat);
  m.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  m.matrixAutoUpdate = false;
  m.castShadow = m.receiveShadow = true;
  m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.25);
  m.name = 'human' + c.id;
  m.frustumCulled = false;
  (c.parent || G.scene).add(m);
  let lod = G.q.lod,
    forced = false;
  const L = geo.userData.lod,
    range = i => geo.setDrawRange(L[i][0], L[i][1]);
  m.onBeforeRender = () => range(lod);
  m.onBeforeShadow = () => range(1);
  m.onAfterShadow = () => range(lod); // shadows always use the light mesh
  const W = mat.userData.u,
    wounds = [],
    down = new THREE.Vector3();
  let slot = 0;
  c.view = {
    object: m,
    bones,
    head: bones[S.J.head],
    hands: { L: bones[S.J.handL], R: bones[S.J.handR] },
    wounds,
    update(o, dt) {
      const { wq, q } = o;
      let { wp } = o;
      if (near) {
        // a slimmer frame than a soldier's: both arms a little nearer to the neck
        near.wp.set(wp);
        for (const { a, b, all } of near.arms) {
          V.set(wp[b] - wp[a], wp[b + 1] - wp[a + 1], wp[b + 2] - wp[a + 2]).setLength(NARROW);
          for (const j of all) {
            near.wp[j] -= V.x;
            near.wp[j + 1] -= V.y;
            near.wp[j + 2] -= V.z;
          }
        }
        wp = near.wp;
        const up = near.arms.map(({ b, elbow: e }) => {
          V.set(0, 1, 0).applyQuaternion(Q.fromArray(wq, S.J.chest * 4)); // how far the elbow is above the shoulder
          const l = Math.hypot(wp[e] - wp[b], wp[e + 1] - wp[b + 1], wp[e + 2] - wp[b + 2]),
            t = ((wp[e] - wp[b]) * V.x + (wp[e + 1] - wp[b + 1]) * V.y + (wp[e + 2] - wp[b + 2]) * V.z) / l;
          return Math.min(1, Math.max(0, (t - HANG) / (RAISED - HANG)));
        });
        if (Math.abs(up[0] - near.up[0]) + Math.abs(up[1] - near.up[1]) > 0.02) drape(geo, ...(near.up = up));
      }
      for (let j = 0; j < N; j++) bones[j].matrixWorld.compose(V.fromArray(wp, j * 3), Q.fromArray(wq, j * 4), ONE);
      for (const t of tw) {
        const s = t.src * 4,
          d = q[s] * t.ax.x + q[s + 1] * t.ax.y + q[s + 2] * t.ax.z,
          w = q[s + 3],
          k = w < 0 ? -1 : 1,
          l = Math.hypot(d, w) || 1;
        let sn = (d * k) / l,
          cs = (w * k) / l; // twist about the limb axis
        if (t.arm) {
          sn = -sn;
        } else {
          const h = Math.sqrt((1 + cs) / 2);
          sn = sn / (2 * h);
          cs = h;
        } // arm: take the twist out; forearm: half of the hand's twist
        T.set(t.ax.x * sn, t.ax.y * sn, t.ax.z * sn, cs);
        Q.fromArray(wq, t.own * 4).multiply(T);
        bones[t.i].matrixWorld.compose(V.fromArray(wp, t.own * 3), Q, ONE);
      }
      for (const h of half) {
        if (h.t) bones[h.t].matrixWorld.decompose(A, T, V);
        else T.fromArray(wq, h.b * 4);
        Q.fromArray(wq, h.a * 4);
        bones[h.i].matrixWorld.compose(V.fromArray(wp, h.b * 3), Q.slerp(T, h.k || 0.5), ONE);
      }
      const b = m.boundingSphere.center,
        h = S.J.spine1 * 3;
      b.set(wp[h], wp[h + 1], wp[h + 2]);
      if (!forced && G.camera) {
        const D = b.distanceTo(G.camera.position) * (G.camera.fov / 60);
        lod = G.q.lod || (D > (lod ? 11 : 13) ? 1 : 0);
      }
      for (const w of wounds)
        if (w.age < 60 && w.blood) {
          const live = c.state !== 'dead' ? 1 : 0.35;
          w.age += dt || 0;
          w.flow += (dt || 0) * live;
          const D = W.uD.value[w.slot];
          W.uW.value[w.slot].w = w.size * (0.4 + 0.6 * (1 - Math.exp(-w.flow / 7)));
          D.w = w.run * (1 - Math.exp(-w.flow / 5));
          D.z = 0.25 + 0.75 * Math.exp(-w.age / 45);
        }
    },
    /** permanent mark. world point + flight direction; snapped onto the visible surface and stored in bind space. o: {hole (radius, 0 = spatter only), blood 0..1 (0 = hole in armour), size (how far it soaks), run (how far it trickles)}. Returns the snapped world point. */
    wound(joint, point, dir, o1 = {}) {
      const { hole = 0.011, blood = 1, size = 0.075, run = 0.2 } = o1;
      const j = S.J[joint] ?? 0,
        o = c.out;
      Q.fromArray(o.wq, j * 4).invert();
      V.set(point[0] - o.wp[j * 3], point[1] - o.wp[j * 3 + 1], point[2] - o.wp[j * 3 + 2]).applyQuaternion(Q);
      V.x += S.pos[j * 3];
      V.y += S.pos[j * 3 + 1];
      V.z += S.pos[j * 3 + 2];
      A.set(dir[0], dir[1], dir[2]).normalize().applyQuaternion(Q);
      let best = 1e9,
        bi = -1;
      for (const i of lod1) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (rawJ[i * 4 + k] === j || (rawJ[i * 4 + k] >= N && helpOwn(rawJ[i * 4 + k]) === j)) w += rawW[i * 4 + k];
        if (w < 70) continue;
        const x = rawPos[i * 3] - V.x,
          y = rawPos[i * 3 + 1] - V.y,
          z = rawPos[i * 3 + 2] - V.z,
          t = x * A.x + y * A.y + z * A.z,
          r2 = x * x + y * y + z * z - t * t,
          e = r2 * 6 + (t + 0.02) * (t + 0.02) * (t > 0.06 ? 4 : 1);
        if (e < best) {
          best = e;
          bi = i;
        }
      }
      if (bi >= 0) {
        const x = rawPos[bi * 3] - V.x,
          y = rawPos[bi * 3 + 1] - V.y,
          z = rawPos[bi * 3 + 2] - V.z,
          t = Math.max(-0.12, Math.min(0.12, x * A.x + y * A.y + z * A.z));
        V.addScaledVector(A, t);
      }
      let s = -1;
      if (slot >= MAXW) {
        let k = 0;
        for (const w of wounds) if (w.hole < wounds[k].hole || (w.hole === wounds[k].hole && w.n < wounds[k].n)) k = wounds.indexOf(w);
        s = wounds[k].slot;
        wounds.splice(k, 1);
      } else s = slot;
      slot++; // spatter makes room for holes
      wounds.push({ slot: s, n: slot, size, run, hole, blood, age: 0, flow: 0 });
      W.uW.value[s].set(V.x, V.y, V.z, size * 0.4);
      W.uD.value[s].set(hole, blood, 1, 0);
      down.set(0, -1, 0).applyQuaternion(Q);
      W.uG.value[s].set(down.x, down.y, down.z, 0);
      W.uN.value = Math.min(slot, MAXW);
      V.x -= S.pos[j * 3];
      V.y -= S.pos[j * 3 + 1];
      V.z -= S.pos[j * 3 + 2];
      V.applyQuaternion(Q.invert());
      return [V.x + o.wp[j * 3], V.y + o.wp[j * 3 + 1], V.z + o.wp[j * 3 + 2]];
    },
    setLod(n) {
      forced = n != null;
      if (forced) lod = n ? 1 : 0;
    },
    get lod() {
      return lod;
    },
    dispose() {
      m.removeFromParent();
      m.skeleton.dispose();
      mat.dispose();
      if (near) geo.dispose();
    },
  };
  return c.view;
}
