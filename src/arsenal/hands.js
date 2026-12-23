// First-person arms: one skinned mesh for both arms, pixel-art gloves/sleeves painted here, and a grip solver that closes
// the fingers around whatever geometry is really there. Hand space (right hand): origin wrist, fingers -Z, palm faces -Y, thumb -X.
import * as THREE from 'three';
import { litMaterial } from '../core/materials.js';
import { rng } from '../core/ctx.js';
import { LENS_HEAD, LENS_CLIP, lensUniforms } from './build.js';
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion,
  M4 = THREE.Matrix4,
  X = new V3(1, 0, 0);
export const NP = 20; // pose = [index mcp,pip,dip, middle.., ring.., pinky.., spread x4, thumb opp, t1,t2,t3]
// finger: base x,y,z, lengths, radius
const FNG = [
  [-0.0315, 0.001, -0.0905, 0.043, 0.027, 0.0215, 0.0098],
  [-0.0105, 0.0035, -0.0945, 0.047, 0.031, 0.0225, 0.0101],
  [0.0105, 0.0025, -0.0915, 0.044, 0.029, 0.022, 0.0098],
  [0.0305, -0.001, -0.0835, 0.035, 0.022, 0.0195, 0.0089],
];
const THB = { b: new V3(-0.026, -0.01, -0.03), d: new V3(-0.66, -0.3, -0.69).normalize(), L: [0.04, 0.033, 0.026], r: 0.0112 };
const THX = new V3().crossVectors(THB.d, new V3(0.72, -0.62, -0.3)).normalize(),
  THO = new V3(-0.25, 0.1, -0.96).normalize();
export const POSES = {
  // degrees
  relax: [18, 24, 14, 24, 28, 16, 28, 30, 18, 32, 32, 20, -5, -1, 2, 6, 5, 8, 14, 12],
  flat: [4, 6, 4, 4, 6, 4, 5, 7, 4, 7, 8, 5, -7, -2, 3, 9, -6, 2, 4, 4],
  fist: [74, 92, 50, 76, 94, 52, 78, 94, 52, 80, 94, 52, 0, 0, 0, 0, 10, 20, 32, 40],
  pinch: [38, 48, 26, 46, 52, 28, 58, 62, 34, 62, 64, 36, -2, 0, 1, 3, 10, 16, 20, 18],
  point: [6, 8, 4, 66, 88, 48, 70, 90, 50, 74, 90, 50, 0, 0, 0, 0, 14, 22, 26, 26],
  over: [46, 52, 30, 48, 54, 32, 50, 54, 32, 52, 54, 32, -2, 0, 1, 3, -2, 4, 12, 14],
  hook: [34, 74, 42, 36, 76, 42, 40, 76, 42, 46, 74, 42, -2, 0, 1, 3, 2, 8, 18, 20],
};
// ------------------------------------------------------------------ texture
const RAMP = {
  attack: {
    g: ['#1c1e22', '#282b30', '#363a41', '#474c55'],
    l: ['#26241f', '#343129', '#454036', '#57503f'],
    s: ['#2c3437', '#3d484a', '#525f5e', '#6b7672'],
    c: ['#26292b', '#74705c'],
    p: ['#17181b', '#30333a', '#565b66', '#7e8592'],
  },
  defend: {
    g: ['#3a3226', '#4e4433', '#655843', '#7e6f56'],
    l: ['#2a241c', '#3a3227', '#4b4133', '#5c5040'],
    s: ['#363a28', '#4b5036', '#626848', '#7c815e'],
    c: ['#2b2a20', '#8a7b56'],
    p: ['#1b1b1a', '#33332f', '#55554d', '#7b7a6e'],
  },
};
export function gloveTexture(team) {
  const C = RAMP[team] || RAMP.attack,
    c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d'),
    R = rng(team === 'defend' ? 77 : 31),
    px = (a, b, col, w = 1, h = 1) => {
      x.fillStyle = col;
      x.fillRect(a, b, w, h);
    },
    H = (a, b, k) => {
      const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453;
      return s - Math.floor(s);
    };
  const cloth = (X0, Y0, W, Hh, ramp, f) => {
    for (let j = 0; j < Hh; j++)
      for (let i = 0; i < W; i++) {
        let v = 1 + ((i + j) % 2 ? 0.25 : 0) + H(i, j, 1) * 0.9 + (f ? f(i, j) : 0);
        px(X0 + i, Y0 + j, ramp[Math.max(0, Math.min(3, Math.floor(v)))]);
      }
  };
  // finger strip 24 x 40: u0..24 around (back at 0/24 edge = 12 centre back), v along to the tip
  cloth(0, 0, 24, 40, C.g, (i, j) => (j < 3 ? -0.6 : 0));
  for (let j = 0; j < 40; j++) for (const i of [0, 1, 2, 3, 20, 21, 22, 23]) px(i, j, C.l[Math.min(3, Math.floor(0.8 + H(i, j, 2) * 1.6))]);
  for (const j of [12, 13, 24, 25]) for (let i = 7; i < 17; i++) px(i, j, C.g[j % 2 ? 0 : 1]);
  for (let j = 2; j < 40; j += 2) {
    px(4, j, C.g[3]);
    px(19, j, C.g[3]);
  }
  for (let i = 5; i < 19; i++) px(i, 33, C.g[0]);
  // back of hand 40 x 40 at (24,0), palm 40x40 at (64,0)
  cloth(24, 0, 40, 40, C.g, (i, j) => Math.sin(j * 0.55) * 0.35);
  for (let i = 0; i < 40; i += 2) {
    px(24 + i, 6, C.g[3]);
  }
  for (const i of [10, 20, 30]) for (let j = 22; j < 40; j += 2) px(24 + i, j, C.g[0]);
  for (let j = 10; j < 20; j++) for (let i = 13; i < 28; i++) px(24 + i, j, C.c[(i + j * 2) % 7 === 0 ? 1 : 0]);
  cloth(64, 0, 40, 40, C.l, (i, j) => (Math.abs(i - 20 + (j - 20) * 0.4) < 1 ? -1.2 : 0));
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 40; i++) if (i < 6 || i > 33) px(64 + i, j, C.g[Math.min(3, Math.floor(1 + ((i + j) % 2 ? 0.25 : 0) + H(i, j, 1) * 0.9))]);
  for (let j = 1; j < 39; j += 2) {
    px(70, j, C.g[3]);
    px(97, j, C.g[3]);
  }
  for (let i = 8; i < 32; i++)
    if (i % 2) {
      px(64 + i, 8, C.l[3]);
      px(64 + i, 30, C.l[0]);
    }
  // hard plate 24x16 at (104,0), strap 64x14 at (104,18), watch 16x16 at (132,0), rubber 24x16 at (150,0)
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 24; i++) px(104 + i, j, C.p[j === 0 || i === 0 ? 3 : j === 15 || i === 23 ? 0 : i % 8 === 4 ? 1 : 2]);
  for (let i = 3; i < 24; i += 8) px(104 + i, 3, C.p[3], 2, 1);
  cloth(104, 18, 96, 14, C.g, (i, j) => (j < 2 || j > 11 ? -1 : 0));
  for (let j = 3; j < 11; j++) for (let i = 30; i < 62; i++) px(104 + i, 18 + j, C.p[(i + j) % 3 ? 1 : 0]);
  for (let j = 4; j < 10; j++) px(104 + 60, 18 + j, C.c[1], 2, 1);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) px(132 + i, j, i < 2 || j < 2 || i > 13 || j > 13 ? C.p[1] : '#0d1f1c');
  for (const [a, b] of [
    [4, 5],
    [4, 6],
    [4, 7],
    [4, 8],
    [4, 9],
    [6, 5],
    [7, 5],
    [7, 6],
    [7, 7],
    [6, 7],
    [6, 8],
    [6, 9],
    [7, 9],
    [9, 6],
    [9, 8],
    [11, 5],
    [11, 6],
    [11, 7],
    [11, 8],
    [11, 9],
  ])
    px(132 + a, b, '#58e6b0');
  // sleeve 104 x 88 at (0,40) with camouflage blobs and folds
  const bl = [];
  for (let k = 0; k < 46; k++) bl.push([R() * 104, R() * 88, 4 + R() * 8, 2 + R() * 4, R() < 0.5 ? 0 : 3]);
  for (let j = 0; j < 88; j++)
    for (let i = 0; i < 104; i++) {
      let v = 1.3 + H(i >> 0, j, 5) * 0.5 + ((i + j) & 1 ? 0.15 : 0);
      for (const b of bl) {
        let dx = Math.abs(i - b[0]);
        dx = Math.min(dx, 104 - dx);
        if ((dx / b[2]) ** 2 + ((j - b[1]) / b[3]) ** 2 < 1 + H(i >> 1, j >> 1, 9) * 0.5) v = b[4] + 0.4;
      }
      v += Math.sin(j * 0.42 + Math.sin(i * 0.12) * 1.6) * 0.55;
      px(i, 40 + j, C.s[Math.max(0, Math.min(3, Math.floor(v)))]);
    }
  for (let i = 0; i < 104; i++) {
    px(i, 40, C.s[0], 1, 2);
    px(i, 43, C.s[i % 2 ? 3 : 1]);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  return t;
}
// ------------------------------------------------------------------ mesh
function buildGeometry() {
  const P = [],
    N = [],
    U = [],
    SI = [],
    SW = [],
    I = [];
  const TW = 256,
    TH = 128;
  for (const side of [0, 1]) {
    const mx = side ? -1 : 1,
      B0 = side * 18,
      vbase = P.length / 3;
    const flip = side === 1;
    const vert = (p, n, u, v, b, w) => {
      P.push(p.x * mx, p.y, p.z);
      N.push(n.x * mx, n.y, n.z);
      U.push(u / TW, v / TH);
      SI.push(B0 + b[0], B0 + (b[1] ?? b[0]), 0, 0);
      SW.push(w, 1 - w, 0, 0);
      return P.length / 3 - 1;
    };
    const tri = (a, b, c) => (flip ? I.push(a, c, b) : I.push(a, b, c));
    // tube along -Z in a local frame; loops: {z, rx, ry, x?, y?, b:[bone,bone2], w, v}. rect = [u0,uw]
    const tube = (loops, seg, M, uv, capEnd = true, sq = 0.5) => {
      const rows = [];
      for (const L of loops) {
        const row = [];
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2 + Math.PI / 2 + Math.PI,
            c = Math.cos(a),
            s = Math.sin(a),
            e = 1 / Math.pow(Math.pow(Math.abs(c), 2 / sq) + Math.pow(Math.abs(s), 2 / sq), sq / 2);
          const p = new V3(c * e * L.rx + (L.x || 0), s * e * L.ry + (L.y || 0), -L.z),
            n = new V3(c * L.ry, s * L.rx, 0).normalize();
          if (M) {
            p.applyMatrix4(M);
            n.transformDirection(M);
          }
          row.push(vert(p, n, uv[0] + (i / seg) * uv[2], uv[1] + L.v * uv[3], L.b, L.w ?? 1));
        }
        rows.push(row);
      }
      const inc = loops[loops.length - 1].z > loops[0].z;
      for (let r = 0; r < rows.length - 1; r++)
        for (let i = 0; i < seg; i++) {
          const a = rows[r][i],
            b = rows[r][i + 1],
            c = rows[r + 1][i],
            d = rows[r + 1][i + 1];
          if (inc) {
            tri(a, c, b);
            tri(b, c, d);
          } else {
            tri(a, b, c);
            tri(b, d, c);
          }
        }
      if (capEnd) {
        const L = loops[loops.length - 1],
          p = new V3(L.x || 0, L.y || 0, -L.z - L.rx * 0.45),
          n = new V3(0, 0, -1);
        if (M) {
          p.applyMatrix4(M);
          n.transformDirection(M);
        }
        const c = vert(p, n, uv[0] + uv[2] / 2, uv[1] + uv[3] - 1, L.b, 1),
          row = rows[rows.length - 1];
        for (let i = 0; i < seg; i++) tri(row[i], c, row[i + 1]);
      }
    };
    const box = (c, s, r, uv, b, taper = 1) => {
      const E = new M4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(c);
      const f = [
        [
          [0, 1, 0],
          [1, 0, 0],
          [0, 0, -1],
        ],
        [
          [0, 0, -1],
          [1, 0, 0],
          [0, -1, 0],
        ],
        [
          [0, 0, 1],
          [-1, 0, 0],
          [0, -1, 0],
        ],
        [
          [1, 0, 0],
          [0, 0, 1],
          [0, -1, 0],
        ],
        [
          [-1, 0, 0],
          [0, 0, -1],
          [0, -1, 0],
        ],
      ];
      for (const [n, u, v] of f) {
        const ids = [];
        for (const [i, j] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          const p = new V3(
            ((n[0] + u[0] * i + v[0] * j) * s[0]) / 2,
            ((n[1] + u[1] * i + v[1] * j) * s[1]) / 2,
            ((n[2] + u[2] * i + v[2] * j) * s[2]) / 2,
          );
          if (p.y > 0) {
            p.x *= taper;
            p.z *= taper;
          }
          p.applyMatrix4(E);
          const nn = new V3(...n).transformDirection(E);
          const side_ = n[1] ? 1 : 0.18;
          ids.push(vert(p, nn, uv[0] + ((i + 1) / 2) * uv[2], uv[1] + ((j + 1) / 2) * uv[3] * side_, [b], 1));
        }
        const w = new V3().crossVectors(new V3(...u), new V3(...v)).dot(new V3(...n)) > 0;
        if (w) {
          tri(ids[0], ids[1], ids[2]);
          tri(ids[1], ids[3], ids[2]);
        } else {
          tri(ids[0], ids[2], ids[1]);
          tri(ids[1], ids[2], ids[3]);
        }
      }
    };
    // fingers
    FNG.forEach((F, f) => {
      const [bx, by, bz, l0, l1, l2, r] = F,
        M = new M4().makeTranslation(bx, by, bz),
        b = 3 + f * 3,
        T = l0 + l1 + l2,
        loops = [];
      const L = (z, k, ba, bb, w) => loops.push({ z, rx: r * k, ry: r * k * 0.95, b: [ba, bb], w, v: z < 0 ? 0 : (z / T) * 0.98 });
      L(-0.012, 0.98, 2, b, 0.9);
      L(0, 1.1, 2, b, 0.5);
      L(0.01, 1.06, b, b, 1);
      L(l0 - 0.007, 1.0, b, b + 1, 0.85);
      L(l0, 1.07, b, b + 1, 0.5);
      L(l0 + 0.007, 0.98, b + 1, b, 0.85);
      L(l0 + l1 - 0.006, 0.93, b + 1, b + 2, 0.85);
      L(l0 + l1, 0.97, b + 1, b + 2, 0.5);
      L(l0 + l1 + 0.006, 0.9, b + 2, b + 1, 0.9);
      L(T - 0.007, 0.84, b + 2, b + 2, 1);
      L(T - 0.001, 0.6, b + 2, b + 2, 1);
      tube(loops, 8, M, [0, 0, 24, 40], true, 0.8);
      box(new V3(bx, by + r * 1.02, bz - l0 * 0.52), [r * 1.5, 0.0045, l0 * 0.52], [0, 0, 0], [105, 1, 14, 10], b, 0.82);
      if (f < 3) box(new V3(bx, by + r * 0.96, bz - l0 - l1 * 0.5), [r * 1.35, 0.0035, l1 * 0.5], [0, 0, 0], [108, 3, 10, 7], b + 1, 0.82);
    });
    // thumb
    {
      const q = new Q4().setFromUnitVectors(new V3(0, 0, -1), THB.d),
        M = new M4().compose(THB.b, q, new V3(1, 1, 1)),
        r = THB.r,
        [a, b, c] = THB.L,
        T = a + b + c,
        loops = [];
      const L = (z, k, b0, b1, w) => loops.push({ z, rx: r * k, ry: r * k * 0.92, b: [b0, b1], w, v: Math.max(0, z / T) });
      L(-0.016, 1.25, 2, 2, 1);
      L(-0.002, 1.42, 2, 15, 0.6);
      L(a * 0.5, 1.32, 15, 15, 1);
      L(a - 0.007, 1.12, 15, 16, 0.85);
      L(a, 1.12, 15, 16, 0.5);
      L(a + 0.007, 1.04, 16, 16, 1);
      L(a + b - 0.006, 0.98, 16, 17, 0.85);
      L(a + b, 1.0, 16, 17, 0.5);
      L(a + b + 0.006, 0.95, 17, 17, 1);
      L(T - 0.007, 0.86, 17, 17, 1);
      L(T, 0.58, 17, 17, 1);
      tube(loops, 8, M, [0, 0, 24, 40], true, 0.8);
    }
    // palm: slab from wrist to knuckles, separate uv for back and palm side
    {
      const st = [
          [0.012, 0.0265, 0.0185, 0, 0.0],
          [-0.006, 0.03, 0.0185, 0, 0.0],
          [-0.028, 0.0375, 0.0175, -0.001, -0.001],
          [-0.055, 0.0425, 0.0165, -0.0005, 0.0],
          [-0.078, 0.0435, 0.015, 0, 0.001],
          [-0.093, 0.0415, 0.0115, 0, 0.001],
        ],
        prof = [
          [-1, 0.15],
          [-0.92, 0.62],
          [-0.55, 0.98],
          [0, 1.08],
          [0.55, 0.98],
          [0.92, 0.6],
          [1, 0.1],
          [0.92, -0.6],
          [0.5, -0.98],
          [0, -0.95],
          [-0.5, -1.02],
          [-0.92, -0.68],
          [-1, 0.15],
        ];
      const rows = st.map(([z, w, h, x, y], k) => {
        const top = [],
          bot = [];
        prof.forEach(([a, b], i) => {
          const p = new V3(x + a * w, y + b * h, z),
            n = new V3(a * 0.6, b, 0).normalize(),
            v = ((0.012 - z) / 0.105) * 39;
          const bb = z > 0 ? [2, 1] : [2],
            w8 = z > 0 ? 0.6 : 1;
          if (i <= 6) top.push(vert(p, n, 24 + (a + 1) * 19.5, v, bb, w8));
          if (i >= 6) bot.push(vert(p, n, 64 + (a + 1) * 19.5, v, bb, w8));
        });
        return [top, bot];
      });
      for (let r = 0; r < rows.length - 1; r++)
        for (const k of [0, 1]) {
          const A = rows[r][k],
            B = rows[r + 1][k];
          for (let i = 0; i < A.length - 1; i++) {
            tri(A[i], A[i + 1], B[i]);
            tri(A[i + 1], B[i + 1], B[i]);
          }
        }
      const last = rows[rows.length - 1];
      const c = vert(new V3(0, 0, -0.095), new V3(0, 0, -1), 44, 38, [2], 1);
      for (const k of [0, 1]) for (let i = 0; i < last[k].length - 1; i++) tri(last[k][i], last[k][i + 1], c);
    }
    // knuckle shell, back panel, thumb pad
    box(new V3(-0.0005, 0.0175, -0.083), [0.079, 0.0085, 0.021], [-0.1, 0, 0], [104, 0, 24, 16], 2, 0.84);
    box(new V3(0.001, 0.0185, -0.052), [0.04, 0.0045, 0.026], [0.03, 0, 0], [104, 2, 20, 12], 2, 0.85);
    // glove cuff with strap, rolled sleeve hem, tapered forearm with folds (forearm bone: origin wrist, runs +Z to the elbow)
    tube(
      [
        { z: 0.012, rx: 0.0268, ry: 0.0195, b: [2, 1], w: 0.5, v: 0 },
        { z: 0.0, rx: 0.0288, ry: 0.0215, b: [1, 2], w: 0.7, v: 0.12 },
        { z: -0.016, rx: 0.0282, ry: 0.0216, b: [1], v: 0.5 },
        { z: -0.03, rx: 0.03, ry: 0.0232, b: [1], v: 0.92 },
        { z: -0.033, rx: 0.0255, ry: 0.0195, b: [1], v: 1 },
      ],
      10,
      null,
      [104, 18, 96, 14],
      false,
      0.85,
    );
    const sl = [
      [0.027, 0.0268, 0.0218],
      [0.03, 0.0322, 0.0268],
      [0.04, 0.0326, 0.0272],
      [0.045, 0.0296, 0.0246],
      [0.06, 0.0318, 0.0268],
      [0.074, 0.03, 0.0256],
      [0.094, 0.0338, 0.0296],
      [0.112, 0.0322, 0.0286],
      [0.138, 0.0372, 0.0338],
      [0.16, 0.0356, 0.0328],
      [0.195, 0.0408, 0.0384],
      [0.235, 0.0402, 0.0386],
      [0.28, 0.044, 0.0424],
    ];
    tube(
      sl.map(([z, a, b]) => ({ z: -z, rx: a, ry: b, b: [1], v: Math.min(1, z / 0.28) })),
      12,
      null,
      [0, 40, 104, 88],
      false,
      0.92,
    );
    tube(
      [
        [-0.02, 0.04, 0.039],
        [0, 0.046, 0.045],
        [0.05, 0.045, 0.044],
        [0.12, 0.048, 0.047],
        [0.2, 0.048, 0.048],
        [0.32, 0.052, 0.05],
      ].map(([z, a, b]) => ({ z: -z, rx: a, ry: b, b: [0], v: (z + 0.02) / 0.36 })),
      10,
      null,
      [0, 40, 104, 88],
      false,
      0.92,
    );
    if (side) {
      box(new V3(0, 0.025, 0.017), [0.023, 0.0075, 0.021], [0, 0, 0], [132, 0, 16, 16], 1, 0.9);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(I);
  return g;
}
const ve = new V3(),
  D2R = Math.PI / 180,
  qa = new Q4(),
  qb = new Q4(),
  va = new V3(),
  vb = new V3(),
  vc = new V3(),
  ma = new M4();
const T1 = [new V3(0, 0, 0)];
export class Arms {
  constructor() {
    this.group = new THREE.Group();
    const g = buildGeometry();
    this.tex = {};
    this.bones = [];
    this.arm = [];
    for (const s of [0, 1]) {
      const mx = s ? -1 : 1,
        mk = p => {
          const b = new THREE.Bone();
          if (p) b.position.set(p.x * mx, p.y, p.z);
          return b;
        };
      const up = mk(),
        fo = mk(),
        ha = mk(),
        L = [up, fo, ha],
        fingers = [];
      this.group.add(up, fo, ha);
      FNG.forEach((F, f) => {
        const a = mk(new V3(F[0], F[1], F[2])),
          b = mk(new V3(0, 0, -F[3])),
          c = mk(new V3(0, 0, -F[4]));
        ha.add(a);
        a.add(b);
        b.add(c);
        L.push(a, b, c);
        fingers.push([a, b, c]);
      });
      const ta = mk(THB.b),
        tb = mk(THB.d.clone().multiplyScalar(THB.L[0])),
        tc = mk(THB.d.clone().multiplyScalar(THB.L[1]));
      ha.add(ta);
      ta.add(tb);
      tb.add(tc);
      L.push(ta, tb, tc);
      this.bones.push(...L);
      this.arm.push({ up, fo, ha, fingers, th: [ta, tb, tc], mx });
    }
    this.group.updateMatrixWorld(true);
    this.mat = litMaterial({
      map: this.texture('attack'),
      gloss: 0.12,
      uniforms: lensUniforms(),
      fragHead: LENS_HEAD,
      fragAlbedo:
        LENS_CLIP +
        ' float fr = 1.-max(dot(n,normalize(cameraPosition-vW)),0.); alb.rgb = alb.rgb*1.45 + vec3(.85,.92,1.)*(.006+.05*fr*fr+.02*max(n.y,0.));',
    });
    const m = (this.mesh = new THREE.SkinnedMesh(g, this.mat));
    m.frustumCulled = false;
    this.group.add(m);
    const inv = [];
    for (const s of [0, 1]) {
      const A = this.arm[s];
      inv.push(new M4(), new M4(), new M4());
      for (const f of A.fingers) for (const b of f) inv.push(b.matrixWorld.clone().invert());
      for (const b of A.th) inv.push(b.matrixWorld.clone().invert());
    }
    m.bind(new THREE.Skeleton(this.bones, inv), new M4());
    this.tris = g.index.count / 3;
  }
  texture(t) {
    return (this.tex[t] ||= gloveTexture(t));
  }
  setTeam(t) {
    const x = this.texture(t === 'defend' ? 'defend' : 'attack');
    this.mat.uniforms.map.value = x;
  }
  pose(side, p) {
    applyPose(this.arm[side], p);
  }
  // place the hand (wrist) in rig space. elbow = where the elbow wants to be (rig space): the forearm points there, softened by the wrist
  set(side, pos, quat, pose, elbow) {
    const A = this.arm[side];
    A.ha.position.copy(pos);
    A.ha.quaternion.copy(quat);
    this.pose(side, pose);
    const dir = va.copy(elbow).sub(pos).normalize(),
      back = ve.set(0, 0, 1).applyQuaternion(quat),
      c = back.dot(dir);
    dir.addScaledVector(back, c > 0 ? 0.22 : 0.1).normalize();
    const upv = T1[0].set(0, 1, 0).applyQuaternion(quat);
    basis(dir, upv, qa);
    A.fo.position.copy(pos);
    A.fo.quaternion.copy(qa);
    const elb = vb.copy(pos).addScaledVector(dir, 0.272);
    A.up.position.copy(elb);
    vc.set(side ? -0.27 : 0.27, -0.34, 0.16)
      .sub(elb)
      .normalize();
    basis(vc, upv, qb);
    A.up.quaternion.copy(qb);
  }
}
const bx = new V3(),
  by = new V3();
function basis(z, up, q) {
  bx.crossVectors(up, z).normalize();
  by.crossVectors(z, bx);
  ma.makeBasis(bx, by, z);
  q.setFromRotationMatrix(ma);
}
const YA = new V3(0, 1, 0),
  thx = new V3(),
  tho = new V3();
const lerp3 = (a, b, t) => a + (b - a) * t;
function applyPose(A, p) {
  for (let f = 0; f < 4; f++) {
    const F = A.fingers[f];
    qa.setFromAxisAngle(X, -p[f * 3] * D2R);
    qb.setFromAxisAngle(YA, -p[12 + f] * D2R * A.mx);
    F[0].quaternion.multiplyQuaternions(qb, qa);
    F[1].quaternion.setFromAxisAngle(X, -p[f * 3 + 1] * D2R);
    F[2].quaternion.setFromAxisAngle(X, -p[f * 3 + 2] * D2R);
  }
  applyThumb(A, p);
}
function applyThumb(A, p) {
  thx.copy(THX);
  tho.copy(THO);
  let s = 1;
  if (A.mx < 0) {
    thx.x *= -1;
    tho.x *= -1;
    s = -1;
  }
  qa.setFromAxisAngle(tho, p[16] * D2R * s);
  qb.setFromAxisAngle(thx, p[17] * D2R * s);
  A.th[0].quaternion.multiplyQuaternions(qa, qb);
  A.th[1].quaternion.setFromAxisAngle(thx, p[18] * D2R * s);
  A.th[2].quaternion.setFromAxisAngle(thx, p[19] * D2R * s);
}
// ------------------------------------------------------------------ grip solver
const GN = 76,
  CELL = 0.0032,
  grid = new Uint8Array(GN * GN * GN),
  org = new V3();
function voxelise(pos, idx, center, filt) {
  // 2 = inside 5 mm of a surface, 1 = inside 11.5 mm, 0 = free
  grid.fill(0);
  org.copy(center).addScalar((-GN * CELL) / 2);
  const R = 4,
    s1 = [],
    s2 = [];
  for (let x = -R; x <= R; x++)
    for (let y = -R; y <= R; y++)
      for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, y, z) * CELL,
          o = x + y * GN + z * GN * GN;
        if (d <= 0.005) s2.push(o);
        else if (d <= 0.0115) s1.push(o);
      }
  const seen = new Set(),
    H = GN * CELL;
  const put = (x, y, z) => {
    const i = ((x - org.x) / CELL) | 0,
      j = ((y - org.y) / CELL) | 0,
      k = ((z - org.z) / CELL) | 0;
    if (i < R || j < R || k < R || i >= GN - R || j >= GN - R || k >= GN - R) return;
    const c = i + j * GN + k * GN * GN;
    if (seen.has(c)) return;
    seen.add(c);
    for (let q = 0; q < s2.length; q++) grid[c + s2[q]] = 2;
    for (let q = 0; q < s1.length; q++) if (!grid[c + s1[q]]) grid[c + s1[q]] = 1;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3,
      b = idx[t + 1] * 3,
      c = idx[t + 2] * 3;
    if (filt && !filt(idx[t])) continue;
    const ax = pos[a],
      ay = pos[a + 1],
      az = pos[a + 2];
    const lo = Math.min(az, pos[b + 2], pos[c + 2]),
      hi = Math.max(az, pos[b + 2], pos[c + 2]);
    if (hi < org.z || lo > org.z + H) continue;
    const ux = pos[b] - ax,
      uy = pos[b + 1] - ay,
      uz = pos[b + 2] - az,
      vx = pos[c] - ax,
      vy = pos[c + 1] - ay,
      vz = pos[c + 2] - az,
      n = Math.min(
        120,
        Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (CELL * 1.2)) || 1,
      );
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) put(ax + (ux * i + vx * j) / n, ay + (uy * i + vy * j) / n, az + (uz * i + vz * j) / n);
  }
}
function stampCaps(L) {
  for (const [A, B, r] of L) {
    const n = Math.ceil(A.distanceTo(B) / CELL) + 1,
      R = Math.ceil((r + 0.0115) / CELL);
    for (let i = 0; i <= n; i++) {
      const x = A.x + ((B.x - A.x) * i) / n,
        y = A.y + ((B.y - A.y) * i) / n,
        z = A.z + ((B.z - A.z) * i) / n,
        ci = Math.round((x - org.x) / CELL),
        cj = Math.round((y - org.y) / CELL),
        ck = Math.round((z - org.z) / CELL);
      for (let a = -R; a <= R; a++)
        for (let b = -R; b <= R; b++)
          for (let c = -R; c <= R; c++) {
            const I = ci + a,
              J = cj + b,
              K = ck + c;
            if (I < 0 || J < 0 || K < 0 || I >= GN || J >= GN || K >= GN) continue;
            const d = Math.hypot(a, b, c) * CELL - r,
              q = I + J * GN + K * GN * GN;
            if (d <= 0.005) grid[q] = 2;
            else if (d <= 0.0115 && !grid[q]) grid[q] = 1;
          }
    }
  }
}
// the posed fingers of a solved grip as capsules, so the other hand can wrap over them
export function gripCapsules(side, g) {
  const S = sk(side);
  S.ha.position.copy(g.pos);
  S.ha.quaternion.copy(g.quat);
  applyPose(S, g.pose);
  S.ha.updateMatrixWorld(true);
  const P = o => new V3().setFromMatrixPosition(o.matrixWorld),
    out = [];
  S.fingers.forEach((J, f) => {
    for (let i = 0; i < 3; i++) out.push([P(J[i]), P(J[i + 1]), FNG[f][6] * 0.9]);
  });
  for (let i = 0; i < 3; i++) out.push([P(S.th[i]), P(S.th[i + 1]), THB.r * 0.9]);
  return out;
}
const lvl = p => {
  const i = ((p.x - org.x) / CELL) | 0,
    j = ((p.y - org.y) / CELL) | 0,
    k = ((p.z - org.z) / CELL) | 0;
  return i >= 0 && j >= 0 && k >= 0 && i < GN && j < GN && k < GN ? grid[i + j * GN + k * GN * GN] : 0;
};
const scratch = [null, null];
function sk(side) {
  if (scratch[side]) return scratch[side];
  const mx = side ? -1 : 1,
    mk = p => {
      const b = new THREE.Object3D();
      if (p) b.position.set(p.x * mx, p.y, p.z);
      return b;
    },
    ha = mk(),
    fingers = FNG.map(F => {
      const a = mk(new V3(F[0], F[1], F[2])),
        b = mk(new V3(0, 0, -F[3])),
        c = mk(new V3(0, 0, -F[4])),
        d = mk(new V3(0, 0, -F[5]));
      ha.add(a);
      a.add(b);
      b.add(c);
      c.add(d);
      return [a, b, c, d];
    }),
    ta = mk(THB.b),
    tb = mk(THB.d.clone().multiplyScalar(THB.L[0])),
    tc = mk(THB.d.clone().multiplyScalar(THB.L[1])),
    td = mk(THB.d.clone().multiplyScalar(THB.L[2]));
  ha.add(ta);
  ta.add(tb);
  tb.add(tc);
  tc.add(td);
  return (scratch[side] = { ha, fingers, th: [ta, tb, tc, td], mx });
}
const pa = new V3(),
  pb = new V3(),
  pc = new V3();
const SEGW = [0.6, 0.9, 1.5];
function touch(J) {
  let s = 0;
  pa.setFromMatrixPosition(J[0].matrixWorld);
  for (let j = 0; j < 3; j++) {
    pb.setFromMatrixPosition(J[j + 1].matrixWorld);
    for (let i = 1; i <= 5; i++) {
      const l = lvl(pc.lerpVectors(pa, pb, i / 5));
      s += l === 2 ? -5 : l === 1 ? SEGW[j] : 0;
    }
    pa.copy(pb);
  }
  return s;
}
/* o: {side, at:V3 point on the held thing, thumb:V3 (thumb side direction), palm:V3 (direction the palm faces), along: how far from the wrist the object sits in the palm, stand: extra gap, noTouch}
   returns {pos, quat, pose} in the same space as the vertex data */
export function solveGrip(pos, idx, o, filt) {
  const S = sk(o.side);
  let T,
    N = o.palm.clone(),
    F;
  if (o.fingers) {
    F = o.fingers.clone().normalize();
    N.addScaledVector(F, -N.dot(F)).normalize();
    T = o.side ? new V3().crossVectors(N, F) : new V3().crossVectors(F, N);
  } else {
    T = o.thumb.clone().normalize();
    N.addScaledVector(T, -N.dot(T)).normalize();
    F = o.side ? new V3().crossVectors(T, N) : new V3().crossVectors(N, T);
  } // hand axes: X = thumb side reversed (right) , Y = -palm, Z = -fingers
  const Xh = T.clone().multiplyScalar(o.side ? 1 : -1),
    Yh = N.clone().negate(),
    Zh = F.clone().negate();
  ma.makeBasis(Xh, Yh, Zh);
  S.ha.quaternion.setFromRotationMatrix(ma);
  if (o.twist) S.ha.quaternion.multiply(new Q4().setFromAxisAngle(YA, o.twist));
  if (o.tilt) S.ha.quaternion.multiply(new Q4().setFromAxisAngle(X, o.tilt));
  if (o.rollz) S.ha.quaternion.multiply(new Q4().setFromAxisAngle(new V3(0, 0, 1), o.rollz));
  Zh.set(0, 0, 1).applyQuaternion(S.ha.quaternion);
  Yh.set(0, 1, 0).applyQuaternion(S.ha.quaternion);
  Xh.set(1, 0, 0).applyQuaternion(S.ha.quaternion);
  const N2 = Yh.clone().negate();
  voxelise(pos, idx, o.at, filt);
  if (o.extra) stampCaps(o.extra);
  const p = Float32Array.from(POSES[o.start || 'flat']),
    al = o.along ?? 0.072,
    start = 0.085,
    base = o.at
      .clone()
      .addScaledVector(Zh, al)
      .addScaledVector(Xh, o.shift || 0);
  const probes = [];
  for (const z of [-0.03, -0.05, -0.07, -0.085]) for (const x of [-0.026, 0, 0.026]) probes.push(new V3(x, -0.0145, z));
  let d = start;
  if (!o.noTouch)
    for (; d > -0.02; d -= 0.002) {
      S.ha.position.copy(base).addScaledVector(N2, -d);
      S.ha.updateMatrixWorld();
      let h = false;
      for (const q of probes)
        if (lvl(pc.copy(q).applyMatrix4(S.ha.matrixWorld)) === 2) {
          h = true;
          break;
        }
      if (h) {
        d -= 0.0015;
        break;
      }
    }
  else d = o.gap ?? 0.02;
  d += o.stand || 0;
  S.ha.position.copy(base).addScaledVector(N2, -d);
  const upd = () => {
    applyPose(S, p);
    S.ha.updateMatrixWorld(true);
  };
  upd();
  if (!o.fixed) {
    for (let f = 0; f < 4; f++) {
      const J = S.fingers[f];
      let best = -1e9,
        A = 20,
        B = 30,
        C = 16;
      for (let m = -6; m <= 84; m += 6) {
        J[0].quaternion.setFromAxisAngle(X, -m * D2R);
        for (let q = 6; q <= 104; q += 7) {
          J[1].quaternion.setFromAxisAngle(X, -q * D2R);
          for (const w of [0.3, 0.62]) {
            J[2].quaternion.setFromAxisAngle(X, -q * w * D2R);
            J[0].updateMatrixWorld(true);
            const e = touch(J) + (m + q) * 0.0045 - Math.max(0, m + q * 1.3 - 175) * 0.06;
            if (e > best) {
              best = e;
              A = m;
              B = q;
              C = q * w;
            }
          }
        }
      }
      p[f * 3] = A;
      p[f * 3 + 1] = B;
      p[f * 3 + 2] = C;
    }
    for (let f = 1; f < 4; f++) for (let j = 0; j < 2; j++) p[f * 3 + j] = lerp3(p[f * 3 + j], p[3 + j], 0.25); // keep the row of fingers coherent
    const t = S.th;
    let best = -1e9,
      A = 0,
      B = 8,
      C = 0;
    for (let op = -14; op <= 18; op += 8)
      for (let m = -12; m <= 40; m += 6)
        for (let q = 0; q <= 46; q += 7) {
          p[16] = op + (o.opp || 0);
          p[17] = m;
          p[18] = q;
          p[19] = q * 0.8;
          applyThumb(S, p);
          t[0].updateMatrixWorld(true);
          const e = touch(t) - Math.abs(op) * 0.02 - q * 0.006;
          if (e > best) {
            best = e;
            A = m;
            B = q;
            C = p[16];
          }
        }
    p[16] = C;
    p[17] = Math.min(A, o.thumbMax ?? 60);
    p[18] = B;
    p[19] = B * 0.8;
    upd();
  } else p.set(POSES[o.fixed]);
  if (o.thumbAt) aimThumb(S, p, o.thumbAt, o.thumbVia);
  if (o.trigger) aimIndex(S, p, o.trigger);
  return { pos: S.ha.position.clone(), quat: S.ha.quaternion.clone(), pose: p };
}
// lay the thumb along the gun: tip on `t`, middle joint near `via`
function aimThumb(S, p, t, via) {
  let b = 1e9,
    B = null;
  const J = S.th;
  for (let op = -54; op <= 54; op += 6)
    for (let m = -44; m <= 44; m += 6)
      for (let q = -6; q <= 48; q += 6) {
        p[16] = op;
        p[17] = m;
        p[18] = q;
        p[19] = q * 0.7;
        applyThumb(S, p);
        J[0].updateMatrixWorld(true);
        pa.setFromMatrixPosition(J[3].matrixWorld);
        let e = pa.distanceToSquared(t) * 1e6 + Math.abs(op) * 0.05 + Math.abs(q - 8) * 0.25 + Math.abs(m) * 0.04;
        if (via) {
          pb.setFromMatrixPosition(J[2].matrixWorld);
          e += pb.distanceToSquared(via) * 6e5;
        }
        if (e < b) {
          b = e;
          B = [op, m, q, q * 0.7];
        }
      }
  for (let i = 0; i < 4; i++) p[16 + i] = B[i];
  applyPose(S, p);
  S.ha.updateMatrixWorld(true);
}
function aimIndex(S, p, t) {
  // put the pad of the index finger on the trigger
  let b = 1e9,
    B = null;
  const J = S.fingers[0];
  for (let s = -16; s <= 22; s += 4)
    for (let a = -10; a <= 66; a += 5)
      for (let q = 6; q <= 92; q += 6) {
        p[0] = a;
        p[1] = q;
        p[2] = q * 0.5;
        p[12] = s;
        applyPose(S, p);
        J[0].updateMatrixWorld(true);
        pa.setFromMatrixPosition(J[3].matrixWorld);
        pb.setFromMatrixPosition(J[2].matrixWorld);
        pc.lerpVectors(pb, pa, 0.62);
        const e = pc.distanceToSquared(t) * 1e6 + Math.abs(s) * 0.12 + Math.abs(a - 20) * 0.05;
        if (e < b) {
          b = e;
          B = [a, q, q * 0.5, s];
        }
      }
  p[0] = B[0];
  p[1] = B[1];
  p[2] = B[2];
  p[12] = B[3];
  applyPose(S, p);
  S.ha.updateMatrixWorld(true);
}
