// Builds every operator: ~1200-1800 triangles, one skinned mesh, one 256² atlas layer each, all sharing ONE material.
import * as THREE from 'three';
import { litMaterial } from '../core/materials.js';
import { Build, SIZE } from './build.js';
import { ramp, noise, CLOTH, SATIN, GLOSS, GLOW } from './paint.js';
import { B } from './skeleton.js';
import { LOOKS, LAYERS_N } from './looks.js';
export { LOOKS };
const R = Math.round;
function buildLook(L, team, seed) {
  const b = new Build(86),
    C = ramp(L.cloth),
    PT = ramp(L.pants),
    VS = ramp(L.vest),
    ST = ramp(L.strap),
    GL = ramp(L.glove),
    BT = ramp(L.boot),
    SK = ramp(L.skin),
    HD = ramp(L.hard),
    LN = ramp(L.lens),
    MK = ramp(L.mark),
    HR = ramp(L.hair ?? 0x2a2220),
    DK = ramp(0x23242c),
    MT = ramp(0x5a5f6b);
  const wd = (L.wide || 1) * (L.slim || 1),
    camo = L.camo?.map(ramp),
    heavy = L.torso === 'heavy',
    { hips, spine, chest, neck, head } = B;
  const cloth = (P, RR, o) =>
    camo && (RR === C || RR === PT)
      ? P.camo(RR === C ? camo : [camo[1], camo[0], camo[2]])
      : L.plaid && RR === C
        ? P.plaid(ramp(L.plaid[0]), ramp(L.plaid[1]), ramp(L.plaid[2]))
        : P.cloth(RR, o);
  const pouch =
    (RR, o = {}) =>
    (P, f) => {
      P.cloth(RR, { fold: 0.5, base: f === 't' ? 4 : f === 'd' ? 2 : 3 });
      if (f === 'f') {
        P.edge(RR);
        if (o.flap) {
          const y = R(P.h * o.flap);
          P.rect(0, 0, P.w, y, RR[4]);
          P.rect(0, y, P.w, 1, RR[1]);
          P.rect(R(P.w / 2) - 1, y - 2, 3, 3, DK[3], SATIN);
        }
        if (o.mag) {
          P.rect(1, 0, P.w - 2, R(P.h * 0.3), DK[3], SATIN);
          P.rect(1, 0, P.w - 2, 1, DK[5], SATIN);
          P.rect(R(P.w / 2), R(P.h * 0.3), 1, R(P.h * 0.5), RR[5]);
        }
        if (o.molle) P.molle(2, 3, P.w - 4, P.h - 5, RR);
        if (o.text) P.text(R((P.w - o.text.length * 4 + 1) / 2), R(P.h / 2) - 2, o.text, o.tc || MK[4]);
        if (o.cross) {
          P.rect(P.w / 2 - 1, P.h / 2 - 3, 2, 6, o.cross);
          P.rect(P.w / 2 - 3, P.h / 2 - 1, 6, 2, o.cross);
        }
      }
    };
  const armor =
    (RR, o = {}) =>
    (P, f) => {
      P.hard(RR, f === 't' ? 4 : f === 'd' ? 2 : 3, SATIN);
      if (f === 'f' || f === 's') {
        P.edge(RR);
        if (o.rivets && P.w > 7 && P.h > 7)
          for (const [x, y] of [
            [2, 2],
            [P.w - 3, 2],
            [2, P.h - 3],
            [P.w - 3, P.h - 3],
          ]) {
            P.put(x, y, RR[6]);
            P.put(x, y + 1, RR[1]);
          }
      }
      if (o.weld && f === 'f') {
        for (let i = 2; i < P.w - 2; i++) P.put(i, R(P.h * 0.55 + Math.sin(i * 0.7)), i % 3 ? RR[1] : ramp(0x8a4a2a)[3]);
        P.scuff(6, ramp(0x7a3c22)[3]);
      } else P.scuff(3, RR[5]);
      if (o.stripe && f === 'f') P.rect(0, R(P.h * 0.7), P.w, 2, MK[3]);
    };
  // ---- torso
  const t = (y, rx, rz, w, z = 0, q = 0.72) => ({ y, rx: rx * wd, rz: rz * (heavy ? 1.08 : 1), w, z, q });
  b.loft(
    [
      t(1.525, 0.085, 0.078, chest, 0.008),
      t(1.495, 0.15, 0.1, chest, 0.006),
      t(1.465, 0.185, 0.115, chest, 0.004),
      t(1.42, 0.198, 0.125, chest),
      t(1.29, 0.188, 0.128, [
        [chest, 0.7],
        [spine, 0.3],
      ]),
      t(1.17, 0.165, 0.12, [
        [spine, 0.8],
        [hips, 0.2],
      ]),
      t(1.06, 0.165, 0.122, [
        [hips, 0.6],
        [spine, 0.4],
      ]),
      t(0.97, 0.17, 0.125, hips),
    ],
    {
      capTop: true,
      paint: P => {
        cloth(P, C);
        const F = P.f;
        P.ao(4, 5);
        const cx = R(F.front);
        if (L.torso === 'hoodie') {
          P.rect(cx - 9, P.h * 0.62, 18, P.h * 0.24, C[2]);
          P.frame(cx - 9, R(P.h * 0.62), 18, R(P.h * 0.24), C[1]);
          P.stitch(cx - 5, 3, 9, true, C[6], 5, 0);
          P.stitch(cx + 4, 3, 7, true, C[6], 5, 0);
        } else if (L.torso === 'coat') {
          P.rect(cx, 0, 1, P.h, C[1]);
          for (let y = 6; y < P.h; y += 7) P.put(cx + 2, y, C[6]);
          P.mul(cx - 8, 0, 16, 6, 0.8);
        } else {
          P.rect(cx, 0, 1, P.h, C[1]);
          P.rect(cx + 1, 0, 1, P.h, C[5]);
        }
        P.rect(0, P.h - 7, P.w, 4, L.belt ? ramp(0x6a4326)[3] : VS[2]);
        P.rect(0, P.h - 7, P.w, 1, L.belt ? ramp(0x6a4326)[5] : VS[4]);
        P.rect(cx - 3, P.h - 8, 6, 5, MT[4], GLOSS);
        P.rect(cx - 1, P.h - 6, 2, 2, DK[1]);
      },
    },
  );
  b.loft(
    [
      { y: 1.6, rx: 0.056, rz: 0.062, z: 0.012, w: neck },
      {
        y: 1.5,
        rx: 0.07,
        rz: 0.07,
        z: 0.012,
        w: [
          [neck, 0.5],
          [chest, 0.5],
        ],
      },
    ],
    {
      n: 6,
      paint: P => {
        const nk = L.scarf ? ramp(L.scarf) : ['balaclava', 'gas', 'visor', 'goggles'].includes(L.face) ? ST : SK;
        P.cloth(nk, { fold: 0.7, fy: 4 });
        P.ao(3, 0, 0.6);
      },
    },
  );
  if (!heavy && !L.scarf && L.head !== 'hood')
    b.loft(
      [
        {
          y: 1.565,
          rx: 0.083,
          rz: 0.088,
          z: 0.01,
          w: [
            [neck, 0.75],
            [chest, 0.25],
          ],
          dy: (x, z) => 0.018 * z,
        },
        {
          y: 1.53,
          rx: 0.1,
          rz: 0.1,
          z: 0.008,
          w: [
            [neck, 0.3],
            [chest, 0.7],
          ],
        },
        { y: 1.485, rx: 0.118, rz: 0.1, z: 0.006, w: chest },
      ],
      {
        paint: P => {
          const K = L.torso === 'hoodie' || L.plaid ? C : ST;
          P.cloth(K, { fold: 0.9, fx: 8, fy: 4, base: 3 });
          P.rect(0, 0, P.w, 1, K[5]);
          P.rect(0, 1, P.w, 1, K[2]);
          P.ao(0, 4, 0.65);
          P.rect(R(P.f.front), 0, 1, P.h, K[1]);
        },
      },
    );
  // pelvis
  b.loft(
    [
      { y: 1.0, rx: 0.168 * wd, rz: 0.124, w: hips, q: 0.72 },
      { y: 0.92, rx: 0.176 * wd, rz: 0.13, w: hips, q: 0.72 },
      { y: 0.84, rx: 0.14 * wd, rz: 0.108, w: hips, q: 0.8 },
    ],
    {
      capBot: 0.03,
      paint: P => {
        cloth(P, PT);
        const F = P.f;
        P.rect(F.front, 0, 1, P.h, PT[1]);
        P.ao(3, 5, 0.65);
        for (const x of [F.right, F.left]) P.stitch(x, 0, P.h, true, PT[1], 3, 1);
      },
    },
  );
  // ---- limbs
  const arm = s => {
    const [ua, la, ha] = s > 0 ? [B.uaR, B.laR, B.haR] : [B.uaL, B.laL, B.haL],
      x = 0.205 * (wd > 1 ? 1 + (wd - 1) * 0.7 : 1),
      k = heavy ? 1.1 : L.slim ? 0.92 : 1,
      a = (y, r, w, z = 0) => ({ y, x, z, rx: r * k, rz: r * k * 1.04, w, q: 0.85 }),
      mix = (u, v, c) => [
        [u, 1 - c],
        [v, c],
      ];
    b.loft(
      [
        { y: 1.488, x: x - 0.03, rx: 0.05 * k, rz: 0.062 * k, w: mix(ua, chest, 0.45) },
        a(1.455, 0.074, mix(ua, chest, 0.2)),
        a(1.38, 0.076, ua),
        a(1.27, 0.064, ua),
        a(1.185, 0.057, mix(ua, la, 0.25)),
        a(1.155, 0.06, mix(ua, la, 0.5), 0.003),
        a(1.12, 0.057, mix(ua, la, 0.75)),
        a(1.05, 0.055, la),
        a(0.975, 0.046, la),
        a(0.935, 0.043, la),
      ],
      {
        n: 7,
        capTop: 0.008,
        mirror: s,
        key: 'arm',
        paint: P => {
          cloth(P, C, { fold: 1 });
          const v = P.f.v,
            e = R(v[5]);
          for (const y of [e - 5, e - 1, e + 3])
            for (let i = 0; i < P.w; i++) if (noise(i / 4, y, seed) > 0.42) P.put(i, y + R(noise(i / 5, 1, y) * 2), C[1]);
          const px = R(P.f.right);
          if (L.patch !== undefined) {
            P.rect(px - 5, v[1] + 3, 10, 7, L.patch ? DK[2] : ST[2]);
            P.frame(px - 5, R(v[1] + 3), 10, 7, ST[3]);
            L.patch
              ? [
                  [0, 3],
                  [1, 2],
                  [2, 1],
                  [3, 1],
                  [4, 2],
                  [5, 3],
                ].forEach(([x, y]) => {
                  P.put(px - 3 + x, v[1] + 3 + y, MK[4]);
                  P.put(px - 3 + x, v[1] + 5 + y, MK[3]);
                })
              : P.rect(px - 3, v[1] + 5, 6, 3, ramp(L.kerchief || L.knit || L.mark)[3]);
            P.rect(0, R(v[2]) + 4, P.w, 2, MK[team === 'attack' ? 3 : 4]);
            P.rect(0, R(v[2]) + 6, P.w, 1, MK[1]);
          }
          if (L.rolled) {
            const y = R(v[6]) + 1;
            P.rect(0, y - 4, P.w, 4, C[4]);
            P.rect(0, y, P.w, 1, C[1]);
            for (let j = y + 1; j < P.h; j++) for (let i = 0; i < P.w; i++) P.put(i, j, SK[noise(i / 4, j / 7, seed) > 0.55 ? 4 : 3]);
            if (L.id === 'copper') for (let i = 0; i < 26; i++) P.put(P.f.right - 6 + ((i * 7) % 12), y + 3 + ((i * 5) % 13), ramp(0x3a4a5a)[2]);
          } else P.ao(0, 4, 0.7);
        },
      },
    );
    if (L.shoulders)
      b.box([x + 0.025, 1.43, 0], [0.17, 0.14 * Math.min(1.1, L.shoulders), 0.06], {
        w: [
          [ua, 0.75],
          [chest, 0.25],
        ],
        rot: [0, -Math.PI / 2, 0.16],
        inset: [0.25, 0.2],
        mirror: s,
        key: 'shp',
        skip: 'b',
        paint: armor(HD, { rivets: 1, weld: L.weld, stripe: !L.weld }),
      });
    // hand: padded palm, four fingers curled round a grip that runs along Z, opposed two-segment thumb. The right index lies along the trigger guard.
    const g = (P, f) => {
        P.cloth(GL, { fold: 0.35, base: f === 't' || f === 'f' ? 4 : 3 });
        if (f === 'f') {
          P.rect(0, R(P.h * 0.45), P.w, 1, GL[2]);
          P.edge(GL, 1, 4);
        }
      },
      hx = x,
      H3 = (c, sz, o = {}) => b.box(c, sz, { w: ha, inset: [0.12, 0.12], mirror: s, dens: 96, paint: g, ...o });
    H3([hx + 0.02, 0.868, 0.002], [0.092, 0.092, 0.034], {
      rot: [0, -Math.PI / 2, 0],
      inset: [0.2, 0.14],
      key: 'palm',
      paint: (P, f) => {
        P.cloth(GL, { fold: 0.4 });
        if (f === 'f') {
          P.edge(GL, 1, 4);
          P.rect(1, R(P.h * 0.62), P.w - 2, 3, GL[5], SATIN);
          P.rect(1, R(P.h * 0.62) + 3, P.w - 2, 1, GL[1]);
          P.rect(R(P.w / 2) - 2, 2, 5, 2, ST[3]);
        }
      },
    });
    [-0.036, -0.012, 0.012, 0.036].forEach((z, n) => {
      const l = [0.94, 1, 0.97, 0.84][n];
      if (s > 0 && n === 0) {
        H3([hx + 0.012, 0.792, z], [0.023, 0.078, 0.023], { key: 'ix', skip: 't', rot: [0.05, 0, -0.1] });
        return;
      }
      H3([hx + 0.004, 0.824 - 0.004 * l, z], [0.05, 0.026, 0.022], { key: 'f1' + (n % 3 ? 'm' : ''), skip: n % 3 ? 'bs' : 'b', rot: [0, 0, 0.16] });
      H3([hx - 0.03 * l, 0.84, z], [0.022, 0.044 * l, 0.021], { key: 'f2' + (n % 3 ? 'm' : ''), skip: n % 3 ? 'ts' : 't', rot: [0, 0, -0.14] });
    });
    H3([hx + 0.004, 0.884, -0.05], [0.036, 0.036, 0.028], { key: 't1', rot: [0.35, 0, 0.3], skip: 'b' });
    H3([hx - 0.02, 0.868, -0.055], [0.038, 0.024, 0.023], { key: 't2', rot: [0.2, 0.2, 0.45], skip: 'b' });
    b.loft(
      [
        { y: 0.955, x, rx: 0.05 * k, rz: 0.053 * k, w: la },
        {
          y: 0.925,
          x,
          rx: 0.052,
          rz: 0.055,
          w: [
            [la, 0.6],
            [ha, 0.4],
          ],
        },
        { y: 0.9, x: x + 0.006, rx: 0.036, rz: 0.043, w: ha },
      ],
      {
        n: 7,
        mirror: s,
        key: 'cuff',
        paint: P => {
          P.cloth(GL, { fold: 0.3, base: 2 });
          P.rect(0, 0, P.w, 1, GL[4]);
          P.rect(R(P.f.right) - 3, 1, 6, 2, ST[3]);
        },
      },
    );
  };
  arm(1);
  arm(-1);
  const leg = s => {
    const [ul, ll, ft] = s > 0 ? [B.ulR, B.llR, B.ftR] : [B.ulL, B.llL, B.ftL],
      x = 0.1 * (wd > 1 ? wd : 1),
      k = heavy ? 1.09 : L.slim ? 0.93 : 1,
      l = (y, rx, rz, w, z = 0) => ({ y, x, z, rx: rx * k, rz: rz * k, w, q: 0.84 }),
      mix = (u, v, c) => [
        [u, 1 - c],
        [v, c],
      ];
    b.loft(
      [
        l(0.945, 0.088, 0.12, mix(ul, hips, 0.55)),
        l(0.86, 0.1, 0.122, mix(ul, hips, 0.12)),
        l(0.74, 0.096, 0.114, ul),
        l(0.6, 0.08, 0.094, ul),
        l(0.535, 0.072, 0.084, mix(ul, ll, 0.25)),
        l(0.5, 0.073, 0.087, mix(ul, ll, 0.5), -0.006),
        l(0.455, 0.069, 0.08, mix(ul, ll, 0.8)),
        l(0.36, 0.073, 0.09, ll, 0.016),
        l(0.27, 0.07, 0.08, ll, 0.01),
        l(0.215, 0.054, 0.06, ll, 0.004),
      ],
      {
        mirror: s,
        key: 'leg',
        paint: P => {
          cloth(P, PT);
          const F = P.f,
            v = F.v;
          for (const y of [v[4], v[5], v[6]])
            for (let i = 0; i < P.w; i++) if (noise(i / 3, y, seed + 2) > 0.5) P.put(i, R(y + noise(i / 4, y, 3) * 3), PT[1]);
          const px = R(F.right),
            py = R(v[2]) + 1;
          P.rect(px - 7, py, 14, 15, PT[3]);
          P.frame(px - 7, py, 14, 15, PT[1]);
          P.rect(px - 7, py, 14, 4, PT[4]);
          P.rect(px - 7, py + 4, 14, 1, PT[1]);
          P.put(px, py + 3, DK[4]);
          P.stitch(px, 0, py, true, PT[1]);
          P.ao(5, 5, 0.65);
          if (L.knee) {
            P.rect(0, v[4] - 1, P.w, 2, VS[2]);
            P.rect(0, v[6] + 2, P.w, 2, VS[2]);
          }
        },
      },
    );
    if (L.knee)
      b.box([x, 0.5, -0.078 * k], [0.112, 0.135, 0.04], {
        w: mix(ul, ll, 0.55),
        inset: [0.3, 0.28],
        skip: 'b',
        mirror: s,
        key: 'knee',
        paint: armor(L.weld ? HD : VS, { rivets: 0, stripe: 0 }),
      });
    b.loft(
      [
        l(0.262, 0.056, 0.062, ll, 0.006),
        l(0.245, 0.063, 0.07, ll, 0.006),
        l(0.222, 0.062, 0.068, ll, 0.006),
        l(0.212, 0.055, 0.06, ll, 0.005),
        l(0.15, 0.051, 0.06, mix(ll, ft, 0.35), 0.006),
        l(0.1, 0.05, 0.066, ft, 0.004),
      ],
      {
        mirror: s,
        key: 'shaft',
        capTop: true,
        paint: P => {
          P.cloth(BT, { fold: 0.4, a: SATIN });
          const cx = R(P.f.front),
            c1 = R(P.f.v[3]);
          P.rect(0, 0, P.w, c1, BT[2]);
          P.rect(0, 0, P.w, 1, BT[5]);
          P.rect(0, c1, P.w, 1, BT[1]);
          P.rect(cx - 3, 2, 6, P.h, BT[1]);
          for (let y = 3; y < P.h; y += 2) P.rect(cx - 2, y, 4, 1, y & 4 ? ST[5] : ST[3]);
          for (const c of [P.f.right, P.f.left]) P.rect(R(c) - 3, c1 + 2, 6, 4, BT[4]);
        },
      },
    );
    const F2 = (f, cy, hx2, hy) => ({ y: f, x, z: cy, rx: hx2 * k, rz: hy, w: ft, q: 0.78 }),
      toeRise = f => Math.max(0, f - 0.1) ** 2 * 2.2;
    b.loft(
      [
        F2(-0.088, 0.068, 0.034, 0.03),
        F2(-0.078, 0.076, 0.044, 0.046),
        F2(-0.02, 0.092, 0.051, 0.066),
        F2(0.05, 0.08, 0.053, 0.052),
        F2(0.135, 0.058, 0.054, 0.031),
        F2(0.172, 0.052, 0.047, 0.022),
        F2(0.19, 0.047, 0.034, 0.012),
      ],
      {
        mirror: s,
        key: 'upper',
        lay: true,
        capTop: true,
        capBot: true,
        paint: P => {
          P.cloth(BT, { fold: 0.35, a: SATIN, fx: 7, fy: 7 });
          const F = P.f,
            v = F.v;
          P.rect(0, 0, P.w, v[1] + 1, BT[2]);
          for (const c of [F.right, F.left]) {
            P.rect(R(c) - 5, v[1] + 2, 10, 5, BT[4]);
            P.rect(R(c) - 5, v[1] + 7, 10, 1, BT[1]);
          }
          P.rect(0, v[4] - 1, P.w, 1, BT[1]);
          P.rect(0, v[4], P.w, P.h, BT[4]);
          P.mul(0, v[5], P.w, P.h, 0.82);
          P.rect(F.back - 4, v[2], 8, v[3] - v[2] + 5, BT[2]);
          for (let y = R(v[2]) + 1; y < v[3] + 5; y += 2) P.rect(F.back - 3, y, 6, 1, ST[4]);
        },
      },
    );
    const RB = ramp(0x1d1c20),
      rub = P => {
        P.flat(RB, 3);
        for (let i = 1; i < P.w; i += 3) P.rect(i, R(P.h * 0.45), 1, P.h, RB[1]);
        P.rect(0, 0, P.w, 1, RB[5]);
      };
    b.box([x, 0.017, 0.054], [0.1 * k, 0.034, 0.072], { w: ft, inset: [0.04, 0], mirror: s, key: 'heel', skip: 't', paint: rub });
    b.loft(
      [-0.02, 0.07, 0.15, 0.196].map((f, i) => ({
        y: f,
        x,
        z: 0.017 + toeRise(f) + (i === 0 ? 0.006 : 0),
        rx: [0.045, 0.057, 0.055, 0.037][i] * k,
        rz: [0.01, 0.015, 0.014, 0.009][i],
        w: ft,
        q: 0.5,
      })),
      { mirror: s, key: 'sole', lay: true, capTop: true, capBot: true, n: 6, paint: rub },
    );
  };
  leg(1);
  leg(-1);
  // ---- armour and kit
  const sh = heavy ? 1.12 : 1,
    V3 = (y, rx, rz, w, z = 0) => ({ y, rx: rx * wd * sh, rz: rz * sh, w, z, q: 0.62 });
  const vestPaint = P => {
    P.cloth(VS, { fold: 0.5 });
    const F = P.f;
    for (const c of [F.front, F.back]) P.molle(R(c) - 11, 8, 22, P.h - 14, VS);
    for (const c of [F.right, F.left]) {
      P.rect(c - 5, P.h * 0.45, 10, P.h * 0.5, VS[2]);
      for (let y = R(P.h * 0.5); y < P.h - 2; y += 5) P.rect(c - 5, y, 10, 2, VS[4]);
    }
    P.edge(VS);
    P.ao(2, 3, 0.75);
  };
  if (L.torso === 'carrier' || heavy) {
    b.loft(
      [
        V3(1.455, 0.15, 0.118, chest),
        V3(1.42, 0.185, 0.15, chest),
        V3(1.28, 0.194, 0.158, [
          [chest, 0.7],
          [spine, 0.3],
        ]),
        V3(1.13, 0.182, 0.15, [
          [spine, 0.75],
          [hips, 0.25],
        ]),
        V3(1.075, 0.176, 0.144, [
          [spine, 0.5],
          [hips, 0.5],
        ]),
      ],
      { capTop: 0.02, capBot: true, paint: vestPaint },
    );
    b.box([0, 1.31, -0.158 * sh], [0.265, 0.285, 0.05], {
      w: [
        [chest, 0.8],
        [spine, 0.2],
      ],
      inset: [0.16, 0.14],
      skip: 'b',
      paint: (P, f) => {
        P.cloth(VS, { fold: 0.4 });
        if (f === 'f') {
          P.edge(VS);
          P.molle(2, 9, P.w - 4, P.h - 11, VS);
          P.rect(4, 2, P.w - 8, 6, DK[2]);
          const nm = L.tag || 'UNIT';
          P.text(R((P.w - nm.length * 4 + 1) / 2), 3, nm, MK[4]);
        }
      },
    });
    b.box([0, 1.3, 0.152 * sh], [0.27, 0.3, 0.05], {
      w: [
        [chest, 0.8],
        [spine, 0.2],
      ],
      inset: [0.16, 0.14],
      skip: 'b',
      back: 1,
      paint: (P, f) => {
        P.cloth(VS, { fold: 0.4 });
        if (f === 'f') {
          P.edge(VS);
          P.molle(2, 10, P.w - 4, P.h - 12, VS);
          P.rect(3, 2, P.w - 6, 7, MK[team === 'attack' ? 2 : 3]);
          P.rect(3, 9, P.w - 6, 1, VS[1]);
        }
      },
    });
    for (const s of [1, -1])
      b.box([0.1, 1.475, 0], [0.062, 0.04, 0.22], {
        w: chest,
        rot: [0, 0, -0.32],
        inset: [0.1, 0.1],
        skip: 'd',
        mirror: s,
        key: 'strp',
        paint: pouch(ST),
      });
    for (const i of [-1, 0, 1])
      b.box([i * 0.083, 1.17, -0.183 * sh], [0.074, 0.125, 0.052], {
        w: spine,
        inset: [0.12, 0.1],
        skip: 'b',
        key: 'mag',
        paint: pouch(ST, { mag: 1 }),
      });
    b.box([-0.205 * wd * sh, 1.14, -0.02], [0.12, 0.14, 0.05], {
      w: [
        [spine, 0.7],
        [hips, 0.3],
      ],
      rot: [0, Math.PI / 2, 0],
      inset: [0.15, 0.12],
      skip: 'b',
      paint: pouch(VS, { flap: 0.4 }),
    });
    b.box([0.205 * wd * sh, 1.13, 0.03], [0.13, 0.12, 0.05], {
      w: [
        [spine, 0.7],
        [hips, 0.3],
      ],
      rot: [0, -Math.PI / 2, 0],
      inset: [0.15, 0.12],
      skip: 'b',
      paint: pouch(ST, { flap: 0.35, cross: ramp(0xc84a3a)[3] }),
    });
  } else {
    // chest rig: harness straps painted + a bandolier of pouches
    b.loft(
      [
        V3(1.27, 0.186, 0.134, [
          [chest, 0.7],
          [spine, 0.3],
        ]),
        V3(1.12, 0.178, 0.13, [
          [spine, 0.8],
          [hips, 0.2],
        ]),
      ],
      {
        paint: P => {
          P.cloth(VS, { fold: 0.4 });
          P.edge(VS);
          P.molle(R(P.f.back) - 14, 3, 28, P.h - 5, VS);
        },
      },
    );
    const n = L.torso === 'hoodie' ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const u = i - (n - 1) / 2;
      b.box([u * 0.086, 1.195 - Math.abs(u) * 0.004, -0.158 + Math.abs(u) * 0.008], [0.078, 0.14, 0.058], {
        w: [
          [spine, 0.6],
          [chest, 0.4],
        ],
        rot: [0, u * -0.12, 0],
        inset: [0.1, 0.1],
        skip: 'b',
        key: 'rigp' + (i % 2),
        paint: pouch(i % 2 ? ST : VS, i % 2 ? { flap: 0.4 } : { mag: 1 }),
      });
    }
    for (const s of [1, -1]) {
      b.box([0.095, 1.38, -0.128], [0.045, 0.24, 0.02], {
        w: chest,
        rot: [0.1, 0, 0.06],
        inset: [0.05, 0],
        skip: 'btd',
        mirror: s,
        key: 'har',
        paint: pouch(ST),
      });
      b.box([0.1, 1.485, 0.0], [0.05, 0.03, 0.2], {
        w: chest,
        rot: [0, 0, -0.38],
        skip: 'db',
        inset: [0.1, 0.1],
        mirror: s,
        key: 'har2',
        paint: pouch(ST),
      });
      b.box([0.07, 1.38, 0.132], [0.045, 0.25, 0.02], {
        w: chest,
        rot: [-0.05, 0, 0.2],
        skip: 'btd',
        back: 1,
        mirror: s,
        key: 'har3',
        paint: pouch(ST),
      });
    }
  }
  if (heavy) {
    b.loft(
      [
        {
          y: 1.6,
          rx: 0.15 * wd,
          rz: 0.145,
          z: 0.01,
          w: [
            [chest, 0.85],
            [neck, 0.15],
          ],
          q: 0.75,
          dy: (x, z) => -0.06 * Math.max(0, -z),
        },
        { y: 1.47, rx: 0.17 * wd, rz: 0.15, z: 0.005, w: chest, q: 0.75 },
      ],
      {
        paint: P => {
          P.cloth(VS, { fold: 0.4 });
          P.edge(VS);
          P.stitch(0, 3, P.w, false, VS[1], 3, 2);
        },
      },
    );
  }
  const kd = L.torso === 'rig' || L.torso === 'hoodie' || L.torso === 'coat';
  b.box([-0.152 * wd, kd ? 1.36 : 1.33, kd ? -0.142 : -0.172 * sh], [0.03, 0.15, 0.026], {
    w: chest,
    rot: [0, 0, 0.12],
    inset: [0.1, 0.04],
    skip: 'b',
    paint: (P, f) => {
      P.hard(DK, 3);
      if (f === 'f') {
        const y = R(P.h * 0.4);
        P.rect(0, 0, P.w, y, ramp(L.weld ? 0x8a5a30 : 0x2a2c33)[4]);
        P.rect(0, y, P.w, 1, MT[5], GLOSS);
      }
    },
  });
  if (!L.dump)
    b.loft(
      [
        { y: 0.775, x: -0.1, rx: 0.099 * wd, rz: 0.121, w: B.ulL },
        { y: 0.735, x: -0.1, rx: 0.097 * wd, rz: 0.118, w: B.ulL },
      ],
      {
        paint: P => {
          P.cloth(ramp(team === 'attack' ? 0x7a3434 : 0x8a4a28), { fold: 0.3 });
          P.rect(0, 0, P.w, 1, DK[4]);
          P.rect(P.f.left - 4, 0, 5, P.h, DK[3], SATIN);
          P.rect(P.f.left - 3, 1, 3, 1, DK[6]);
        },
      },
    );
  if (L.radio || L.torso === 'carrier') {
    b.box([0.075, 1.43, -0.152 * sh], [0.034, 0.034, 0.024], {
      w: chest,
      inset: [0.15, 0.15],
      skip: 'b',
      paint: (P, f) => {
        P.hard(DK, 3);
        if (f === 'f') P.rect(P.w / 2 - 1, P.h / 2 - 1, 2, 2, ramp(0xd84a3a)[4]);
      },
    });
    b.box([0.112, 1.48, -0.1], [0.01, 0.12, 0.01], {
      w: [
        [chest, 0.7],
        [neck, 0.3],
      ],
      rot: [0.5, 0, 0.1],
      skip: 'td',
      paint: P => P.flat(DK, 2),
    });
  }
  if (L.id === 'halyard' || L.id === 'lintel' || L.id === 'fathom')
    b.box([0.13 * wd, 1.3, -0.176 * sh], [0.018, 0.1, 0.018], {
      w: chest,
      rot: [0, 0, -0.15],
      inset: [0.1, 0],
      skip: 'b',
      paint: P => {
        P.flat(MK, 4, GLOW);
        P.rect(0, 0, P.w, 2, DK[3], SATIN);
      },
    });
  if (L.groin)
    b.box([0, 0.89, -0.142], [0.2, 0.2, 0.035], {
      w: [
        [hips, 0.8],
        [B.ulR, 0.1],
        [B.ulL, 0.1],
      ],
      rot: [0.06, 0, 0],
      inset: [0.18, 0.1],
      skip: 'b',
      paint: (P, f) => {
        P.cloth(VS, { fold: 0.4 });
        if (f === 'f') {
          P.edge(VS);
          P.stitch(2, R(P.h * 0.5), P.w - 4, false, VS[1]);
        }
      },
    });
  if (L.torso === 'coat')
    b.loft(
      [0.99, 0.86, 0.72, 0.6].map((y, i) => ({
        y,
        rx: (0.186 + i * 0.03) * wd,
        rz: 0.142 + i * 0.03,
        q: 0.75,
        w: (x, z) =>
          i
            ? [
                [hips, 1 - i * 0.25],
                [x > 0 ? B.ulR : B.ulL, i * 0.25],
              ]
            : hips,
        dy: (x, z) => (i > 1 && z < -0.8 ? 0.1 : 0),
      })),
      {
        paint: P => {
          cloth(P, C);
          const cx = R(P.f.front);
          P.rect(cx - 1, 0, 3, P.h, C[1]);
          P.rect(0, P.h - 2, P.w, 1, C[5]);
          P.rect(0, P.h - 1, P.w, 1, C[1]);
          for (const c of [P.f.right, P.f.left]) {
            P.rect(c - 7, 4, 14, 4, C[4]);
            P.frame(R(c) - 7, 4, 14, 14, C[1]);
          }
        },
      },
    );
  if (L.torso === 'hoodie')
    b.loft(
      [
        {
          y: 1.02,
          rx: 0.186,
          rz: 0.14,
          w: [
            [hips, 0.7],
            [spine, 0.3],
          ],
          q: 0.74,
        },
        { y: 0.92, rx: 0.188, rz: 0.142, w: hips, q: 0.74 },
      ],
      {
        paint: P => {
          P.cloth(C, { fold: 0.7 });
          for (let i = 0; i < P.w; i += 2) P.rect(i, P.h - 4, 1, 4, C[2]);
          P.rect(0, P.h - 5, P.w, 1, C[1]);
        },
      },
    );
  if (L.holster) {
    b.box([0.19 * wd, 0.78, -0.005], [0.1, 0.17, 0.05], {
      w: B.ulR,
      rot: [0, -Math.PI / 2, 0],
      inset: [0.12, 0.05],
      skip: 'b',
      paint: (P, f) => {
        P.hard(DK, 3);
        if (f === 'f') {
          P.edge(DK);
          P.rect(1, P.h * 0.5, P.w - 2, 2, ST[2]);
        }
      },
    });
    b.box([0.198 * wd, 0.885, 0.012], [0.045, 0.07, 0.034], {
      w: B.ulR,
      rot: [0.25, -Math.PI / 2, 0],
      inset: [0.1, 0.1],
      skip: 'b',
      paint: P => {
        P.hard(MT, 2);
        for (let y = 1; y < P.h; y += 2) P.rect(0, y, P.w, 1, MT[1]);
      },
    });
  }
  if (L.dump)
    b.box([-0.19 * wd, 0.92, 0.05], [0.14, 0.16, 0.06], {
      w: hips,
      rot: [0, Math.PI / 2, 0.08],
      inset: [0.18, 0.15],
      skip: 'b',
      paint: pouch(VS, { flap: 0.3 }),
    });
  if (L.radio) {
    b.box([-0.13 * wd, 1.4, -0.172], [0.05, 0.11, 0.036], {
      w: chest,
      inset: [0.12, 0.08],
      skip: 'b',
      paint: (P, f) => {
        P.hard(DK, 3);
        if (f === 'f') {
          P.edge(DK);
          P.rect(1, 3, P.w - 2, 3, MK[4], GLOW);
        }
      },
    });
    b.box([-0.145 * wd, 1.54, -0.165], [0.009, 0.19, 0.009], { w: chest, skip: 'dt', key: 'ant', paint: P => P.flat(DK, 2) });
  }
  if (L.pack === 'ruck') {
    b.box([0, 1.3, 0.245], [0.3, 0.4, 0.17], {
      w: [
        [chest, 0.8],
        [spine, 0.2],
      ],
      inset: [0.12, 0.1],
      back: 1,
      skip: 'b',
      paint: (P, f) => {
        P.cloth(ramp(0x8a7048), { fold: 0.8 });
        const K = ramp(0x8a7048);
        P.edge(K);
        if (f === 'f') {
          P.rect(0, 0, P.w, R(P.h * 0.35), K[4]);
          P.rect(0, R(P.h * 0.35), P.w, 1, K[1]);
          for (const x of [0.25, 0.7]) {
            P.rect(P.w * x, 0, 2, P.h, VS[2]);
            P.rect(P.w * x - 1, P.h * 0.42, 4, 3, MT[4], GLOSS);
          }
        }
      },
    });
    b.box([0, 1.53, 0.23], [0.34, 0.1, 0.11], {
      w: chest,
      inset: [0.05, 0.2],
      back: 1,
      paint: P => {
        const K = ramp(L.scarf);
        P.cloth(K, { fold: 0.6 });
        for (let i = 4; i < P.w; i += 9) P.rect(i, 0, 2, P.h, VS[2]);
      },
    });
  }
  if (L.pack === 'charges') {
    b.box([0, 1.3, 0.225], [0.29, 0.36, 0.11], {
      w: [
        [chest, 0.8],
        [spine, 0.2],
      ],
      inset: [0.1, 0.08],
      back: 1,
      skip: 'b',
      paint: (P, f) => {
        P.cloth(VS, { fold: 0.5 });
        P.edge(VS);
      },
    });
    for (const i of [-1, 0, 1])
      b.box([i * 0.087, 1.31, 0.295], [0.07, 0.3, 0.05], {
        w: [
          [chest, 0.8],
          [spine, 0.2],
        ],
        inset: [0.15, 0.05],
        back: 1,
        skip: 'b',
        key: 'chg',
        paint: (P, f) => {
          const K = ramp(0xb8a070);
          P.hard(K, 3, CLOTH);
          P.edge(K);
          P.rect(0, P.h * 0.2, P.w, 2, DK[2]);
          P.rect(0, P.h * 0.75, P.w, 2, DK[2]);
          if (f === 'f') P.rect(P.w / 2 - 1, P.h * 0.4, 2, 3, ramp(0xff5a3a)[4], GLOW);
        },
      });
  }
  if (L.pack === 'tanks')
    for (const s of [1, -1])
      b.loft(
        [
          { y: 1.5, x: 0.072, z: 0.215, rx: 0.03, rz: 0.03, w: chest },
          { y: 1.46, x: 0.072, z: 0.215, rx: 0.062, rz: 0.062, w: chest },
          {
            y: 1.12,
            x: 0.072,
            z: 0.215,
            rx: 0.062,
            rz: 0.062,
            w: [
              [chest, 0.5],
              [spine, 0.5],
            ],
          },
          { y: 1.09, x: 0.072, z: 0.215, rx: 0.04, rz: 0.04, w: spine },
        ],
        {
          n: 7,
          capTop: true,
          capBot: true,
          mirror: s,
          key: 'tank',
          paint: P => {
            P.hard(HD, 3, GLOSS);
            P.rect(0, P.h * 0.25, P.w, 3, MK[3]);
            P.rect(0, P.h * 0.7, P.w, 2, DK[2]);
          },
        },
      );
  // ---- head
  const masked = ['goggles', 'balaclava', 'gas', 'visor'].includes(L.face),
    h = (y, rx, rz, z = 0, q = 0.84) => ({ y, rx, rz, z, w: head, q });
  b.loft(
    [
      h(1.808, 0.05, 0.06),
      h(1.786, 0.078, 0.094),
      h(1.73, 0.087, 0.108),
      h(1.68, 0.086, 0.11, -0.002),
      h(1.63, 0.08, 0.106, -0.004),
      h(1.585, 0.064, 0.09, -0.01),
      h(1.558, 0.042, 0.058, -0.018),
    ],
    {
      n: 10,
      dens: 150,
      capTop: 0.012,
      capBot: true,
      paint: P => {
        const F = P.f,
          cx = R(F.front),
          v = F.v.map(R),
          ey = v[3] - 2,
          S = SK;
        P.cloth(masked ? DK : S, { fold: masked ? 0.8 : 0.35, grain: 0.25, fx: 9, fy: 9 });
        const eyes = () => {
          for (const s of [-1, 1]) {
            const x = cx + s * 7;
            P.rect(x - 3, ey - 1, 6, 4, S[2]);
            P.rect(x - 3, ey, 6, 2, [226, 222, 214]);
            P.rect(x - 1, ey, 2, 2, [38, 28, 26]);
            P.rect(x - 3, ey - 1, 6, 1, S[0]);
            P.rect(x - 4, ey - 4, 8, 2, masked ? S[1] : HR[2]);
          }
        };
        if (masked) {
          P.rect(cx - 13, ey - 5, 26, 10, S[3]);
          P.rect(cx - 13, ey - 5, 26, 1, DK[0]);
          P.rect(cx - 13, ey + 4, 26, 1, DK[4]);
          eyes();
          P.rect(cx - 1, ey - 1, 2, 5, S[4]);
        } else {
          // bare face
          for (const s of [-1, 1]) {
            P.mul(cx + s * 12 - 3, ey + 4, 6, 8, 0.86);
            P.rect(cx + s * 8 - 2, ey + 5, 4, 3, S[4]);
          }
          eyes();
          P.rect(cx - 1, ey - 1, 2, 8, S[4]);
          P.rect(cx - 3, ey + 7, 6, 1, S[1]);
          P.rect(cx - 5, ey + 12, 10, 1, S[0]);
          P.rect(cx - 4, ey + 13, 8, 1, ramp(0xb06a58)[3]);
          for (let j = 0; j < P.h; j++)
            for (let i = 0; i < P.w; i++) {
              const d = Math.abs(i - cx),
                sideHair = (d > 17 && j < ey + 3 + noise(i / 3, 1, seed) * 5) || j < v[1] + 2;
              if (sideHair) P.put(i, j, HR[noise(i / 2, j / 6, seed) > 0.5 ? 3 : 2]);
            }
          for (const x of [F.right, F.left]) {
            P.rect(x - 2, ey - 2, 5, 8, S[3]);
            P.rect(x - 1, ey, 3, 5, S[1]);
          }
          if (L.face === 'beard') {
            for (let j = ey + 8; j < P.h; j++)
              for (let i = 0; i < P.w; i++) {
                const d = Math.abs(i - cx);
                if (d < 24 && (d > 9 || j > ey + 13 || j < ey + 11)) P.put(i, j, HR[noise(i / 1.6, j / 4, seed) > 0.5 ? 4 : 2]);
              }
          }
          if (L.face === 'half' || L.face === 'bandana') {
            const K = L.face === 'half' ? DK : ramp(L.kerchief);
            for (let j = ey + 5; j < P.h; j++)
              for (let i = 0; i < P.w; i++)
                if (Math.abs(i - cx) < 30) {
                  const n = noise(i / 5, j / 4, seed);
                  P.put(i, j, K[n > 0.6 ? 4 : n > 0.35 ? 3 : 2]);
                  if (L.face === 'bandana' && (i + (j >> 2) * 3) % 7 === 0 && j % 4 === 1) P.put(i, j, [235, 215, 190]);
                }
            P.rect(cx - 30, ey + 5, 60, 1, K[5]);
            if (L.face === 'half') {
              P.rect(cx - 6, ey + 12, 12, 1, K[1]);
              P.rect(cx - 6, ey + 15, 12, 1, K[1]);
            }
          }
        }
        P.ao(0, 5, 0.6);
      },
    },
  );
  if (L.face !== 'gas' && L.face !== 'visor')
    b.box([0, 1.655, -0.113], [0.026, 0.05, 0.03], {
      w: head,
      rot: [-0.32, 0, 0],
      inset: [0.3, 0.1],
      skip: 'b',
      dens: 110,
      paint: (P, f) => {
        const K = masked ? DK : L.face === 'half' || L.face === 'bandana' ? SK : SK;
        P.cloth(K, { fold: 0.2, base: f === 'd' ? 2 : f === 's' ? 3 : 4 });
      },
    });
  if (L.face === 'beard')
    b.box([0, 1.572, -0.082], [0.09, 0.07, 0.06], {
      w: head,
      rot: [0.2, 0, 0],
      inset: [0.3, 0.1],
      skip: 'b',
      paint: P => P.cloth(HR, { fold: 1.4, fx: 2, fy: 7 }),
    });
  const lensP =
    (frame, tint = LN) =>
    (P, f) => {
      P.hard(frame, 3);
      if (f !== 'f') return;
      P.edge(frame);
      const w = P.w,
        h2 = P.h;
      for (let j = 2; j < h2 - 2; j++)
        for (let i = 2; i < w - 2; i++) {
          const g = (i - j * 1.2) / w;
          P.put(i, j, tint[g > 0.62 && g < 0.72 ? 6 : j < h2 * 0.4 ? 4 : j < h2 * 0.7 ? 3 : 2], GLOSS);
        }
    };
  if (L.face === 'goggles') {
    b.box([0, 1.688, -0.112], [0.158, 0.066, 0.05], { w: head, inset: [0.14, 0.16], skip: 'b', dens: 120, paint: lensP(DK) });
  }
  if (L.face === 'glasses') {
    for (const s of [1, -1])
      b.box([0.034, 1.683, -0.12], [0.05, 0.036, 0.014], {
        w: head,
        rot: [0, -0.12, 0],
        inset: [0.1, 0.15],
        skip: 'b',
        dens: 140,
        mirror: s,
        key: 'gls',
        paint: lensP(DK),
      });
  }
  if (L.face === 'gas') {
    for (const s of [1, -1]) {
      b.box([0.041, 1.69, -0.116], [0.068, 0.066, 0.03], {
        w: head,
        rot: [0, -0.24, 0],
        inset: [0.2, 0.2],
        skip: 'b',
        dens: 130,
        mirror: s,
        key: 'gl',
        paint: lensP(DK),
      });
      b.loft(
        [
          { y: 0, rx: 0.001, rz: 0.001, w: head },
          { y: -0.001, rx: 0.001, rz: 0.001, w: head },
        ],
        { n: 3, paint: P => P.flat(DK) },
      );
      b.box([0.066, 1.602, -0.106], [0.066, 0.066, 0.062], {
        w: head,
        rot: [0.25, -0.75, 0],
        inset: [0.2, 0.2],
        skip: 'b',
        dens: 110,
        mirror: s,
        key: 'can',
        paint: (P, f) => {
          P.hard(HD, f === 'f' ? 3 : 2);
          if (f === 'f') {
            P.edge(HD);
            P.rect(2, 2, P.w - 4, P.h - 4, DK[2]);
            for (let y = 2; y < P.h - 2; y += 2) P.rect(2, y, P.w - 4, 1, HD[4]);
          }
        },
      });
    }
    b.box([0, 1.615, -0.128], [0.066, 0.085, 0.07], {
      w: head,
      inset: [0.25, 0.2],
      skip: 'b',
      dens: 110,
      paint: (P, f) => {
        P.hard(DK, 3);
        if (f === 'f') {
          P.edge(DK);
          P.rect(P.w / 2 - 2, P.h / 2 - 2, 4, 4, HD[4]);
        }
      },
    });
  }
  if (L.hose)
    b.box([0.05, 1.49, -0.135], [0.03, 0.2, 0.03], {
      w: [
        [head, 0.35],
        [chest, 0.65],
      ],
      rot: [-0.25, 0, 0.35],
      skip: 'td',
      paint: P => {
        P.flat(DK, 3, SATIN);
        for (let y = 0; y < P.h; y += 2) P.rect(0, y, P.w, 1, DK[1]);
      },
    });
  // headgear
  const H = L.head,
    helmPaint = P => {
      camo ? P.camo(camo.map((c, i) => (i ? c : HD))) : P.hard(HD, 3);
      const F = P.f;
      if (H === 'highcut') {
        P.rect(F.right - 9, P.h * 0.62, 18, 3, DK[3]);
        P.rect(F.left - 9, P.h * 0.62, 18, 3, DK[3]);
        P.rect(F.front - 1, 0, 2, P.h, HD[2]);
        P.rect(F.back - 6, P.h * 0.4, 12, 6, MK[2]);
      }
      P.rect(0, P.h - 2, P.w, 1, HD[5]);
      P.rect(0, P.h - 1, P.w, 1, HD[1]);
      P.scuff(10, HD[5]);
    };
  if (H === 'highcut') {
    b.loft(
      [
        h(1.868, 0.045, 0.055, 0.006),
        h(1.85, 0.085, 0.105, 0.006),
        h(1.8, 0.11, 0.134, 0.004),
        { ...h(1.725, 0.114, 0.138, 0.004), dy: (x, z) => (z < -0.6 ? 0.012 : z > 0.5 ? -0.05 : 0.02) },
      ],
      { n: 10, capTop: 0.006, dens: 100, paint: helmPaint },
    );
    b.box([0, 1.8, -0.142], [0.05, 0.05, 0.03], {
      w: head,
      inset: [0.2, 0.15],
      skip: 'b',
      paint: L.hatlamp
        ? (P, f) => {
            P.hard(MT, 3);
            if (f === 'f') P.rect(1, 1, P.w - 2, P.h - 2, [255, 236, 190], GLOW);
          }
        : armor(DK),
    });
    for (const s of [1, -1]) {
      b.box([0.114, 1.672, 0.012], [0.074, 0.088, 0.046], {
        w: head,
        rot: [0, -Math.PI / 2, 0],
        inset: [0.2, 0.18],
        skip: 'b',
        mirror: s,
        key: 'ear',
        paint: (P, f) => {
          P.hard(L.hatlamp ? MT : VS, 3);
          if (f === 'f') {
            P.edge(VS);
            P.rect(P.w / 2 - 1, P.h / 2 - 2, 3, 4, ST[3]);
          }
        },
      });
    }
    b.box([-0.09, 1.6, -0.098], [0.09, 0.01, 0.012], { w: head, rot: [0, 0.7, -0.2], skip: 'b', paint: P => P.flat(DK, 3) });
    b.box([0, 1.77, 0.148], [0.09, 0.07, 0.035], { w: head, back: 1, inset: [0.12, 0.12], skip: 'b', paint: pouch(VS) });
  }
  if (H === 'heavy' || H === 'faceshield') {
    b.loft(
      [
        h(1.888, 0.055, 0.065, 0.004),
        h(1.868, 0.1, 0.12, 0.004),
        h(1.8, 0.13, 0.15, 0.002),
        h(1.7, 0.134, 0.154, 0.002),
        { ...h(1.62, 0.128, 0.146, 0.006), dy: (x, z) => 0.075 * Math.min(1, Math.max(0, 0.35 - z * 0.9)) },
      ],
      { n: 10, capTop: 0.006, dens: 96, paint: helmPaint },
    );
    if (H === 'heavy')
      b.box([0, 1.672, -0.142], [0.23, 0.185, 0.06], {
        w: head,
        inset: [0.24, 0.12],
        skip: 'b',
        dens: 100,
        paint: (P, f) => {
          P.hard(HD, f === 't' ? 4 : 3);
          if (f === 'f' || f === 's') P.edge(HD);
          if (f === 'f') {
            const y = R(P.h * 0.3);
            P.rect(3, y, P.w - 6, 5, DK[1]);
            for (let i = 4; i < P.w - 4; i++) P.rect(i, y + 1, 1, 3, LN[i > P.w * 0.6 && i < P.w * 0.7 ? 6 : 4], GLOSS);
            for (let i = 0; i < 4; i++) P.rect(P.w / 2 - 6 + i * 3, P.h * 0.7, 1, 5, DK[2]);
            if (L.weld) {
              for (let j = 2; j < P.h - 2; j++) P.put(R(P.w * 0.2 + Math.sin(j) * 0.8), j, j % 3 ? HD[1] : ramp(0x7a3c22)[3]);
              P.rect(P.w * 0.72, P.h * 0.55, 3, 7, ramp(0x7a3c22)[3]);
            }
          }
        },
      });
    else
      b.box([0, 1.665, -0.166], [0.225, 0.2, 0.035], {
        w: head,
        rot: [0.1, 0, 0],
        inset: [0.12, 0.06],
        dens: 100,
        paint: (P, f) => {
          if (f === 's' || f === 't' || f === 'd') return P.hard(DK, 3);
          lensP(DK, LN)(P, 'f');
          if (f === 'f') {
            P.rect(0, 0, P.w, 4, DK[3], SATIN);
            P.rect(0, 0, P.w, 1, DK[5]);
            P.rect(P.w * 0.15, P.h * 0.8, 6, 2, MK[4]);
          }
        },
      });
    for (const s of [1, -1])
      b.box([0.138, 1.74, -0.01], [0.06, 0.06, 0.03], {
        w: head,
        rot: [0, -Math.PI / 2, 0],
        inset: [0.25, 0.25],
        skip: 'b',
        mirror: s,
        key: 'bolt',
        paint: armor(MT),
      });
  }
  if (H === 'gasmask') {
    b.loft(
      [
        h(1.838, 0.05, 0.06),
        h(1.822, 0.08, 0.1),
        h(1.75, 0.1, 0.122, 0.004),
        { ...h(1.63, 0.096, 0.116, 0.008), clipZ: [-0.07, 1] },
        {
          ...h(1.53, 0.09, 0.096, 0.012),
          clipZ: [-0.06, 1],
          w: [
            [head, 0.5],
            [chest, 0.5],
          ],
        },
      ],
      {
        n: 10,
        capTop: 0.006,
        dens: 96,
        paint: P => {
          P.hard(HD, 3, GLOSS);
          for (const x of [P.f.right, P.f.left, P.f.back]) P.rect(x - 1, 0, 3, P.h, DK[2]);
          P.rect(0, P.h * 0.35, P.w, 2, DK[2]);
          P.rect(P.f.back - 7, P.h * 0.5, 14, 4, MK[3]);
        },
      },
    );
  }
  if (H === 'hood') {
    const o = (y, rx, rz, z, c) => ({ ...h(y, rx, rz, z, 0.85), clipZ: [c, 1] }),
      HC = L.torso === 'hoodie' ? C : C;
    b.loft(
      [
        h(1.862, 0.05, 0.07, 0.02),
        o(1.845, 0.092, 0.12, 0.02, -0.112),
        o(1.79, 0.122, 0.15, 0.015, -0.126),
        o(1.7, 0.13, 0.152, 0.015, -0.088),
        o(1.61, 0.126, 0.146, 0.018, -0.064),
        {
          ...o(1.53, 0.15, 0.13, 0.02, -0.09),
          w: [
            [head, 0.35],
            [chest, 0.65],
          ],
        },
        { ...h(1.475, 0.155, 0.115, 0.02), w: chest },
      ],
      {
        n: 10,
        capTop: 0.008,
        dens: 92,
        paint: P => {
          P.cloth(HC, { fold: 1.2, fx: 8, fy: 9 });
          const F = P.f,
            v = F.v;
          P.rect(F.back, 0, 1, P.h, HC[1]);
          P.rect(F.front - 12, v[2], 24, 3, HC[5]);
          P.rect(F.front - 12, v[2] + 3, 24, v[5] - v[2], HC[0]);
          P.stitch(0, R(v[2]) + 5, P.w, false, HC[2], 3, 2);
          P.ao(0, 5, 0.7);
        },
      },
    );
  }
  if (H === 'cap') {
    const K = L.brim ? ramp(0xb87a38) : HD,
      front = L.brim ? -1 : 1;
    b.loft([h(1.852, 0.04, 0.05), h(1.84, 0.078, 0.098), h(1.79, 0.1, 0.124), h(1.735, 0.1, 0.124)], {
      n: 10,
      capTop: 0.006,
      dens: 100,
      paint: P => {
        P.cloth(K, { fold: 0.5 });
        const c = front < 0 ? P.f.front : P.f.back;
        for (const x of [P.f.right, P.f.left, P.f.front, P.f.back]) P.rect(x, 0, 1, P.h, K[2]);
        if (front < 0) {
          P.rect(c - 9, P.h * 0.3, 18, P.h * 0.7, [226, 208, 170]);
          P.rect(c - 5, P.h * 0.45, 10, 6, ramp(0x8a3a24)[3]);
          P.rect(c - 3, P.h * 0.45 + 1, 6, 2, ramp(0xe0a840)[4]);
        } else {
          P.rect(c - 5, P.h - 6, 10, 4, MK[3]);
        }
        P.rect(0, P.h - 2, P.w, 1, K[5]);
        P.rect(0, P.h - 1, P.w, 1, K[1]);
      },
    });
    b.box([0, 1.742, front * 0.168], [0.15, 0.016, 0.105], {
      w: head,
      rot: [front < 0 ? 0.16 : -0.2, 0, 0],
      inset: [0.25, 0.2],
      back: front > 0,
      paint: (P, f) => {
        P.cloth(K, { fold: 0.3, base: f === 'd' ? 2 : 4 });
        if (f === 't') P.stitch(2, R(P.h / 2), P.w - 4, false, K[2]);
      },
    });
    if (!L.brim) {
      for (const s of [1, -1])
        b.box([0.104, 1.69, 0.008], [0.07, 0.084, 0.042], {
          w: head,
          rot: [0, -Math.PI / 2, 0],
          inset: [0.2, 0.18],
          skip: 'b',
          mirror: s,
          key: 'ear',
          paint: armor(VS),
        });
      b.box([0, 1.85, 0.005], [0.2, 0.018, 0.034], { w: head, inset: [0.1, 0.1], paint: P => P.hard(DK, 3) });
      b.box([-0.075, 1.605, -0.1], [0.09, 0.01, 0.012], { w: head, rot: [0, 0.75, -0.2], skip: 'b', paint: P => P.flat(DK, 3) });
    }
  }
  if (L.bun)
    b.box([0, 1.665, 0.135], [0.085, 0.085, 0.07], {
      w: head,
      inset: [0.3, 0.3],
      back: 1,
      skip: 'b',
      paint: P => {
        P.cloth(HR, { fold: 1.4, fx: 6, fy: 3 });
      },
    });
  if (H === 'beanie') {
    const K = ramp(L.knit);
    b.loft(
      [
        h(1.872, 0.04, 0.05, 0.012),
        h(1.852, 0.078, 0.096, 0.01),
        h(1.79, 0.1, 0.122, 0.004),
        h(1.745, 0.104, 0.126, 0.002),
        h(1.742, 0.11, 0.132, 0.002),
        h(1.7, 0.108, 0.13, 0.002),
      ],
      {
        n: 10,
        capTop: 0.01,
        dens: 100,
        paint: P => {
          P.cloth(K, { fold: 0.5 });
          const y = R(P.f.v[3]);
          for (let i = 0; i < P.w; i += 2) P.rect(i, y, 1, P.h - y, K[2]);
          for (let i = 0; i < P.w; i += 3) for (let j = 0; j < y; j += 2) P.put(i + (j & 2 ? 1 : 0), j, K[2]);
          P.rect(0, y, P.w, 1, K[1]);
        },
      },
    );
    b.box([0, 1.775, -0.12], [0.15, 0.055, 0.045], { w: head, rot: [-0.18, 0, 0], inset: [0.14, 0.16], skip: 'b', dens: 110, paint: lensP(DK) });
  }
  if (H === 'boonie') {
    const K = camo;
    b.loft(
      [
        h(1.86, 0.07, 0.084),
        h(1.85, 0.094, 0.112),
        h(1.75, 0.102, 0.126),
        { ...h(1.728, 0.17, 0.2), dy: (x, z) => (Math.abs(x) > 0.7 ? 0.03 : -0.012) },
        { ...h(1.72, 0.172, 0.202), dy: (x, z) => (Math.abs(x) > 0.7 ? 0.03 : -0.012) },
        { ...h(1.735, 0.1, 0.12) },
      ],
      {
        n: 10,
        capTop: 0.004,
        dens: 84,
        paint: P => {
          P.camo(K);
          const v = P.f.v;
          P.rect(0, v[2] - 5, P.w, 3, ST[2]);
          for (let i = 0; i < P.w; i += 4) P.put(i, v[2] - 4, ST[5]);
          P.rect(0, v[3] - 1, P.w, 1, K[0][5]);
          P.mul(0, v[4], P.w, P.h, 0.6);
        },
      },
    );
  }
  if (L.scarf)
    b.loft(
      [
        {
          y: 1.575,
          rx: 0.095,
          rz: 0.1,
          z: -0.002,
          w: [
            [neck, 0.7],
            [chest, 0.3],
          ],
        },
        {
          y: 1.53,
          rx: 0.13,
          rz: 0.125,
          z: -0.005,
          w: [
            [neck, 0.3],
            [chest, 0.7],
          ],
        },
        { y: 1.48, rx: 0.12, rz: 0.12, z: -0.01, w: chest },
      ],
      {
        paint: P => {
          const K = ramp(L.scarf);
          P.cloth(K, { fold: 1.6, fx: 12, fy: 4 });
          for (let i = 0; i < P.w; i += 6) P.rect(i, 0, 1, P.h, K[2]);
        },
      },
    );
  // stylise: bigger head seated into the collar, longer torso, shorter and sturdier legs (matches REST in skeleton.js)
  const N = b.pos.length / 3,
    my = y =>
      y < 0.09
        ? y
        : y < 0.5
          ? 0.09 + ((y - 0.09) * 0.385) / 0.41
          : y < 0.92
            ? 0.475 + ((y - 0.5) * 0.385) / 0.42
            : y < 1.26
              ? 0.86 + ((y - 0.92) * 0.38) / 0.34
              : y < 1.44
                ? 1.24 + ((y - 1.26) * 0.2) / 0.18
                : y;
  for (let i = 0; i < N; i++) {
    let wh = 0,
      wl = 0,
      wa = 0;
    for (let k = 0; k < 4; k++) {
      const bn = b.si[i * 4 + k],
        w = b.sw[i * 4 + k];
      if (bn === head) wh += w;
      if (bn >= B.ulR) wl += w;
      if (bn >= B.uaR && bn <= B.haL) wa += w;
    }
    const p = b.pos,
      x = i * 3;
    if (wh > 0) {
      const k = 1 + 0.13 * wh;
      p[x] *= k;
      p[x + 1] = 1.56 + (p[x + 1] - 1.56) * k - 0.04 * wh;
      p[x + 2] *= k;
    }
    if (wl > 0) {
      const c = p[x] > 0 ? 0.1 : -0.1;
      p[x] = c * 1.06 + (p[x] - c) * (1 + 0.06 * wl);
    }
    if (wa < 0.5) p[x + 1] = my(p[x + 1]);
  }
  return b.finish(seed);
}
let cache = null;
// → {material, looks:[{geometry, layer, tris, look, team}]}. Safe to call without a DOM or GL context.
export function buildModels() {
  if (cache) return cache;
  const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS_N),
    looks = { attack: [], defend: [] };
  let layer = 0;
  for (const team of ['attack', 'defend'])
    for (const L of LOOKS[team]) {
      const r = buildLook(L, team, 11 + layer * 7);
      data.set(r.pixels, layer * SIZE * SIZE * 4);
      const n = r.geometry.attributes.position.count;
      r.geometry.setAttribute('layer', new THREE.BufferAttribute(new Float32Array(n).fill(layer), 1));
      looks[team].push({ geometry: r.geometry, layer, tris: r.tris, look: L, team, scale: r.scale });
      layer++;
    }
  const tex = new THREE.DataArrayTexture(data, SIZE, SIZE, LAYERS_N);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const material = litMaterial({
    mapArray: tex,
    gloss: 0.06,
    uniforms: { uRimA: { value: new THREE.Color(0.42, 0.56, 0.74) }, uRimD: { value: new THREE.Color(0.86, 0.56, 0.32) } },
    fragHead: 'uniform vec3 uRimA, uRimD;',
    fragAlbedo: `{ float mk=alb.a; if(mk<.5) emis+=1.6; else if(mk<.74) gloss=.75; else if(mk<.9) gloss=.3; alb.a=1.;
      vec3 vv=normalize(cameraPosition-vW); float rim=1.-max(dot(n,vv),0.); rim*=rim*rim; rim*=mix(.16,1.,smoothstep(7.,20.,length(cameraPosition-vW))); vec3 rc=vLayer<${LOOKS.attack.length - 0.5}?uRimA:uRimD; alb.rgb=mix(alb.rgb,rc,rim*.3); emis+=.045+rim*.2; }`,
  });
  return (cache = { material, looks, tex });
}
