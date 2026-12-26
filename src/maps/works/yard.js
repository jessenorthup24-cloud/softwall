// Everything outdoors at the Calloway Works that nobody can break: wet ground, the siding, walls and fences, the chimney, and the town behind them.
// What can be shot apart out there (cars, wagon, drums, lamp posts) is furniture like any other: outdoors() below puts it in place.
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { litMaterial, U } from '../../core/materials.js';
import { LAYER_CAST } from '../../core/shadow.js';
import { LAYERS } from '../../house/textures.js';
import { Geo, skyDome } from '../../house/exterior.js';
import { buildOverlays } from '../../house/overlay.js';
import { teeth } from './layout.js';
const PI = Math.PI;
const gables = []; // the triangles on top of the end walls: they come down with what they stand on
const SKY = { el0: -0.12, el1: 1.5 };
// ───────────────────────── ground: one flat skin, a square per surface, holes where the cellar steps go down
// [x0, z0, x1, z1, surface, tint]
const GROUND = [
  [-70, 11, 70, 15.2, 'setts'],
  [-70, 15.2, 70, 70, 'asphalt'],
  [-70, -14.2, 70, -11, 'setts'],
  [-70, -20.6, 70, -14.2, 'ballast'],
  [-70, -70, 70, -20.6, 'asphalt', 0.8],
  [-70, -11, -16, 11, 'setts'],
  [16, -11, 70, 11, 'asphalt'],
  [-16, -11, 16, 11, 'floor_cast', 0.6], // under the building
];
function ground(g, holes) {
  for (const [x0, z0, x1, z1, tex, k = 1] of GROUND) {
    const xs = [x0, x1],
      zs = [z0, z1];
    for (const h of holes) {
      for (const v of [h.min[0], h.max[0]]) if (v > x0 && v < x1) xs.push(v);
      for (const v of [h.min[1], h.max[1]]) if (v > z0 && v < z1) zs.push(v);
    }
    const X = [...new Set(xs)].sort((a, b) => a - b),
      Z = [...new Set(zs)].sort((a, b) => a - b);
    for (let i = 0; i + 1 < X.length; i++)
      for (let j = 0; j + 1 < Z.length; j++) {
        const x = (X[i] + X[i + 1]) / 2,
          z = (Z[j] + Z[j + 1]) / 2;
        if (holes.some(h => x > h.min[0] && x < h.max[0] && z > h.min[1] && z < h.max[1])) continue;
        const f = g.p.length / 3;
        for (const [a, b] of [
          [X[i], Z[j + 1]],
          [X[i + 1], Z[j + 1]],
          [X[i + 1], Z[j]],
          [X[i], Z[j]],
        ])
          g.vert(a, -0.012, b, 0, 1, 0, a / 2, -b / 2, LAYERS[tex], [k, k, k]);
        g.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
      }
  }
}
function near(g) {
  const r = rng(3);
  // kerbs: setts against asphalt, setts against ballast
  g.box(0, -0.02, 15.2, 54, 0.07, 0.24, 'concrete');
  g.box(0, -0.02, -14.2, 54, 0.09, 0.24, 'concrete');
  g.box(16.62, -0.02, 6.8, 0.2, 0.07, 8.3, 'concrete');
  // the siding: two tracks
  for (const z of [-16.4, -19.0]) {
    for (let x = -30; x < 30; x += 0.72) g.box(x + (r() - 0.5) * 0.06, -0.03, z, 0.25, 0.075, 2.3, 'planks', { rot: [0, (r() - 0.5) * 0.03, 0], uvw: true, tint: [0.7, 0.66, 0.62], skip: 'bottom' });
    for (const e of [-0.72, 0.72]) {
      g.box(0, 0.045, z + e, 62, 0.1, 0.05, 'rust', { tint: [0.8, 0.8, 0.8], skip: 'bottom' });
      g.box(0, 0.145, z + e, 62, 0.022, 0.07, 'metal', { skip: 'bottom', em: 0.01 });
    }
  }
  // buffer stop at the end of the near track
  g.box(24.6, 0.0, -16.4, 0.3, 1.1, 0.3, 'steel');
  for (const e of [-0.72, 0.72]) {
    g.box(24.4, 0, -16.4 + e, 0.22, 1.15, 0.22, 'steel');
    g.box(25.0, 0.4, -16.4 + e, 1.5, 0.14, 0.14, 'steel', { rot: [0, 0, -0.7] });
  }
  g.box(24.2, 0.9, -16.4, 0.26, 0.34, 2.3, 'hazard');
  // west: a wall of brick with piers, coping; south the same with the gate
  const wall = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0),
      along = Math.abs(x1 - x0) > 0.1,
      mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2;
    g.box(mx, 0, mz, along ? L : 0.34, 3.0, along ? 0.34 : L, 'brick');
    g.box(mx, 3.0, mz, along ? L + 0.02 : 0.46, 0.12, along ? 0.46 : L + 0.02, 'concrete');
    const n = Math.round(L / 4);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n,
        z = z0 + ((z1 - z0) * i) / n;
      g.box(x, 0, z, 0.5, 3.22, 0.5, 'brick');
      g.box(x, 3.22, z, 0.62, 0.13, 0.62, 'concrete');
    }
  };
  wall(-27.3, -25.3, -27.3, 25.3);
  wall(-27.3, 25.3, -3.6, 25.3);
  wall(4.6, 25.3, 27.3, 25.3);
  // the gate: bars, chained
  for (const s of [-1, 1]) {
    const x = 0.5 + s * 2.0;
    for (const y of [0.18, 1.5, 2.7]) g.box(x, y, 25.3, 3.9, 0.07, 0.06, 'metal_dark');
    for (let i = 0; i < 22; i++) g.cyl(x - 1.9 + i * 0.181, 0.1, 25.3, 0.014, 2.75, 'metal_dark', { seg: 5 });
    g.box(x - s * 1.94, 0.05, 25.3, 0.08, 2.85, 0.08, 'metal_dark');
    g.box(x + s * 1.94, 0.05, 25.3, 0.08, 2.85, 0.08, 'metal_dark');
  }
  g.box(0.5, 1.25, 25.36, 0.34, 0.22, 0.06, 'rust');
  // north: concrete planks between posts
  for (let x = -27; x < 27.1; x += 2.7) {
    g.box(x, 0, -25.3, 0.2, 2.75, 0.24, 'concrete', { tint: [0.85, 0.85, 0.85] });
    if (x < 26) for (let y = 0; y < 5; y++) g.box(x + 1.35, 0.02 + y * 0.5, -25.3, 2.5, 0.488, 0.09, 'concrete', { tint: [0.9 - (y % 2) * 0.05, 0.9, 0.88], uvw: true });
  }
  // east: wire
  for (let z = -25.3; z < 25.4; z += 2.53) {
    g.cyl(27.3, 0, z, 0.035, 2.95, 'galv', { seg: 6 });
    g.box(27.44, 2.9, z, 0.34, 0.05, 0.05, 'galv', { rot: [0, 0, 0.75] });
  }
  for (const y of [0.1, 1.45, 2.78]) g.cyl(27.3, y, -25.3, 0.018, 50.6, 'galv', { seg: 5, rot: [PI / 2, 0, 0], cap: false });
  for (const [dx, y] of [[0.05, 2.93], [0.14, 3.02], [0.25, 3.13]]) g.cyl(27.32 + dx, y, -25.3, 0.008, 50.6, 'galv', { seg: 4, rot: [PI / 2, 0, 0], cap: false });
  {
    const f = g.p.length / 3; // the mesh, seen from both sides
    for (const [z, y] of [[25.3, 0.06], [-25.3, 0.06], [-25.3, 2.8], [25.3, 2.8]]) g.vert(27.3, y, z, -1, 0, 0, z / 2, y / 2, LAYERS.mesh, [1, 1, 1]);
    g.i.push(f, f + 2, f + 1, f, f + 3, f + 2, f, f + 1, f + 2, f, f + 2, f + 3);
  }
  // bays of the car park
  for (let i = 0; i < 5; i++) g.box(21.9, -0.007, -9.2 + i * 2.7 + (i > 2 ? 0.02 : 0), 4.6, 0.003, 0.1, 'swatch', { skip: 'bottom', t: '#chalk', tint: [0.6, 0.6, 0.6] });
  // rails round the cellar steps
  for (const [x0, z0, x1, z1] of [
    [9.9, -12.62, 15.5, -12.62],
    [9.88, -12.6, 9.88, -11.2],
    [-17.62, -3.5, -17.62, 2.0],
    [-17.6, -3.62, -16.2, -3.62],
  ]) {
    const L = Math.hypot(x1 - x0, z1 - z0),
      al = Math.abs(x1 - x0) > 0.1,
      n = Math.max(1, Math.round(L / 1.3));
    for (const y of [0.55, 1.0]) g.cyl(x0, y, z0, 0.022, L, 'steel', { seg: 6, rot: al ? [0, 0, -PI / 2] : [PI / 2, 0, 0] });
    for (let i = 0; i <= n; i++) g.cyl(x0 + ((x1 - x0) * i) / n, 0, z0 + ((z1 - z0) * i) / n, 0.024, 1.02, 'steel', { seg: 6 });
  }
  // the brick triangles at the ends of the sawtooth roof, thick as the wall below them
  for (const [x, e] of [
    [teeth.x0, -1],
    [teeth.x1, 1],
  ])
    for (let k = 0; k < teeth.n; k++) {
      const z = teeth.z0 + k * teeth.run,
        a = x - 0.13,
        b = x + 0.13,
        T = [
          [z, teeth.valley],
          [z, teeth.valley + teeth.rise - 0.05],
          [z + teeth.run, teeth.valley],
        ],
        uv = p => [(p[2] * -e) / 2, p[1] / 2];
      const v0 = g.p.length / 3;
      g.poly(T.map(q => [b, q[1], q[0]]).reverse(), e > 0 ? 'brick' : 'brick_in', uv);
      g.poly(T.map(q => [a, q[1], q[0]]), e > 0 ? 'brick_in' : 'brick', uv);
      gables.push({ v0, v1: g.p.length / 3, x, z, on: true });
    }
}
// ───────────────────────── what stands behind the walls
function far(g) {
  const r = rng(12),
    B = (x, y, z, w, h, d, tex, o = {}) => g.box(x, y, z, w, h, d, tex, { uvw: true, skip: 'bottom', ...o });
  // the chimney of the works: a round stack with iron bands, a red lamp on top
  g.box(20.5, 0, -30.5, 4.2, 3.4, 4.2, 'brick');
  g.cyl(20.5, 3.4, -30.5, 1.75, 27, 'brick', { seg: 16, taper: 0.62 });
  for (const y of [9, 15, 21, 27.5]) g.cyl(20.5, y, -30.5, 1.8 - (y - 3.4) * 0.0245, 0.16, 'rust', { seg: 16 });
  g.cyl(20.5, 30.2, -30.5, 1.28, 0.7, 'brick', { seg: 16, taper: 1.08 });
  g.cyl(20.5, 30.95, -29.4, 0.12, 0.25, '#red', { seg: 6, em: 6 });
  // water tower
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(-24 + a * 1.5, 0, -31 + b * 1.5, 0.24, 11, 0.24, 'steel', { rot: [b * -0.03, 0, a * 0.03] });
  for (const y of [3, 6.4, 9.6]) for (const s of [-1, 1]) {
    g.box(-24, y, -31 + s * 1.5, 3.1, 0.14, 0.12, 'steel');
    g.box(-24 + s * 1.5, y, -31, 0.12, 0.14, 3.1, 'steel');
  }
  g.cyl(-24, 11, -31, 2.7, 3.6, 'rust', { seg: 18 });
  g.cyl(-24, 14.6, -31, 2.85, 1.1, 'steel', { seg: 18, taper: 0.08 });
  // sheds across the siding: long roofs, a few windows
  const mill = (x, z, w, d, h, tex, yaw = 0, lit = 0.3) => {
    const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z),
      raw = (a, b, c, sx, sy, sz, t, spr, o = {}) => g.raw([a, b, c], [sx, sy, sz], t, f => (spr && f === spr[1] ? spr[2] : null), { at: M, uvw: false, skip: 'bottom', ...o });
    raw(0, h / 2, 0, w, h, d, tex);
    raw(0, h + 0.1, 0, w + 0.3, 0.2, d + 0.3, 'concrete');
    const cols = Math.floor((w - 1) / 2.6),
      rowsN = Math.floor((h - 1.2) / 3.1);
    for (const e of [1, -1])
      for (let i = 0; i < cols; i++)
        for (let k = 0; k < rowsN; k++) {
          const q = r(),
            s = q < lit ? 'town_lit' : q < lit + 0.08 ? 'town_blue' : null,
            px = -w / 2 + 0.5 + ((w - 1) * (i + 0.5)) / cols,
            py = 2 + k * 3.1;
          if (s) win(M, px, py, e * (d / 2 + 0.03), e, s, 0.35 + r() * 0.75);
          else raw(px, py, e * (d / 2 + 0.02), 1.15, 1.75, 0.06, 'swatch', null, { tint: [0.02, 0.025, 0.035] });
        }
  };
  const win = (M, x, y, z, e, s, em) => {
    const m = M.clone().multiply(new THREE.Matrix4().makeRotationY(e > 0 ? 0 : PI).setPosition(x, y, z));
    const q = new Geo();
    q.box(0, -0.875, 0, 1.15, 1.75, 0.06, 'swatch', { f: s, skip: 'back left right top bottom' });
    q.i.forEach(i => g.i.push(g.p.length / 3 + i));
    for (let i = 0; i < q.p.length; i += 3) {
      const v = new THREE.Vector3(q.p[i], q.p[i + 1], q.p[i + 2]).applyMatrix4(m);
      g.p.push(v.x, v.y, v.z);
      const n = new THREE.Vector3(0, 0, 1).transformDirection(m);
      g.n.push(n.x, n.y, n.z);
    }
    g.uv.push(...q.uv);
    g.l.push(...q.l);
    g.c.push(...q.c);
    for (let i = 0; i < q.p.length / 3; i++) g.e.push(em);
  };
  mill(-4, -37, 26, 10, 9.5, 'brick', 0, 0.1);
  mill(-34, -44, 20, 14, 13, 'brick', 0.1, 0.12);
  mill(34, -42, 18, 12, 11, 'brick', -0.12, 0.16);
  mill(-42, -8, 24, 12, 12.5, 'brick', PI / 2, 0.14);
  mill(-41, 21, 20, 11, 9.5, 'brick', PI / 2, 0.22);
  mill(46, -12, 26, 12, 9.5, 'plaster', -PI / 2, 0.25);
  mill(45, 18, 20, 11, 12.6, 'brick', -PI / 2, 0.28);
  // terraces across the street, stepped roofs and chimneys, somebody is still up
  let x = -46;
  while (x < 48) {
    const w = 5.4 + r() * 1.2,
      h = 6.2 + r() * 0.9,
      z = 37 + r() * 0.4,
      t = r() < 0.7 ? 'brick' : 'plaster',
      M = new THREE.Matrix4().makeTranslation(x + w / 2, 0, z);
    B(x + w / 2, 0, z, w, h, 8, t, { tint: [0.9, 0.9, 0.9] });
    const s = 0.62,
      L = 4.4 / Math.cos(s);
    for (const m of [-1, 1]) B(x + w / 2, h + 1.32, z + m * 2.05, w + 0.06, 0.16, L, 'roof_tiles', { rot: [m * s, 0, 0], skip: '' });
    for (const e of [-1, 1]) g.poly(e < 0 ? [[x, h, z + 4], [x, h + 2.85, z], [x, h, z - 4]].reverse() : [[x + w, h, z + 4], [x + w, h + 2.85, z], [x + w, h, z - 4]].reverse().reverse(), t, p => [p[2] / 2, p[1] / 2]);
    B(x + 0.6, h + 1.6, z - 0.4, 0.7, 2.4, 1.1, 'brick');
    for (let i = 0; i < 3; i++) g.cyl(x + 0.6, h + 4, z - 0.75 + i * 0.34, 0.11, 0.42, '#clay', { seg: 7 });
    for (let i = 0; i < 2; i++)
      for (let k = 0; k < 2; k++) {
        const q = r(),
          px = -w / 2 + w * (i ? 0.72 : 0.28),
          py = 1.7 + k * 2.75;
        if (q < 0.3) win(M, px, py, -4.03, -1, 'town_lit', 0.3 + r() * 0.8);
        else if (q < 0.38) win(M, px, py, -4.03, -1, 'town_blue', 0.6);
        else B(x + w / 2 + px, py - 0.875, z - 4.03, 1.15, 1.75, 0.06, 'swatch', { tint: [0.02, 0.022, 0.03] });
        B(x + w / 2 + px, py - 0.98, z - 4.08, 1.35, 0.1, 0.16, 'concrete');
      }
    x += w + 0.02;
  }
  g.box(0, -0.01, 31.4, 110, 0.13, 1.8, 'concrete'); // pavement over there
  // more roofs and stacks against the sky
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.283,
      R = 62 + r() * 34,
      px = Math.cos(a) * R,
      pz = Math.sin(a) * R,
      h = 7 + r() * 12;
    B(px, 0, pz, 9 + r() * 14, h, 9 + r() * 10, 'brick', { tint: [0.35, 0.35, 0.4], rot: [0, r(), 0] });
    if (r() < 0.45) g.cyl(px + 3, h, pz, 0.8, 9 + r() * 14, 'brick', { seg: 9, taper: 0.7, tint: [0.35, 0.35, 0.4] });
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-px, -pz)).setPosition(px * 0.86, 0, pz * 0.86);
      if (r() < 0.6) win(m, (r() - 0.5) * 9, 3 + r() * (h - 4), 0, 1, 'town_lit', 0.25 + r() * 0.5);
    }
  }
  // street lamps beyond the wall: only their heads can be seen, and the light under them
  for (const px of [-32, -14, 6, 26]) {
    g.cyl(px, 0, 28.2, 0.07, 6.8, 'steel', { seg: 7 });
    g.box(px, 6.75, 28.9, 0.09, 0.07, 1.5, 'steel');
    g.box(px, 6.62, 29.5, 0.3, 0.12, 0.7, 'steel');
    g.box(px, 6.58, 29.5, 0.24, 0.05, 0.56, 'swatch', { a: '#orange', em: 9 });
  }
}
const HALOS = [-32, -14, 6, 26].map(x => ({ id: '', pos: [x, 6.55, 29.5], r: 2.6, c: [1, 0.5, 0.14], k: 0.3 }));
// the air over the wet ground holds the light: see WET below
export function buildYard(tex, layout) {
  const g = new Geo(),
    b = new Geo();
  ground(g, layout.groundHoles);
  gables.length = 0;
  near(b);
  far(b);
  const em = { vertexColors: true, mapArray: tex, vertHead: 'attribute float em; varying float vE;', vertBody: 'vE=em;', fragHead: 'varying float vE;' },
    /* Rain stands in the hollows: there the picture is dark and smooth and shows the sky and the lamps, between them the stone is damp.
       A puddle is a hollow of two slow waves; its rim follows the grain of the stone, because the bumps stick out of the water first */
    wet = litMaterial({
      ...em,
      gloss: 0.3,
      fragHead: `varying float vE; uniform sampler2D uSky;
        float hollow(vec2 p){ return .5+.5*sin(p.x*.71+1.9*sin(p.y*.37+.6))*sin(p.y*.63+1.7*sin(p.x*.29+2.1)) + .16*sin(p.x*2.3+p.y*1.1+sin(p.y*2.9)) + .10*sin(p.y*4.7-p.x*3.1); }`,
      uniforms: { uSky: { value: null } },
      fragAlbedo: `emis+=vE; bool inR = vW.x>-16.&&vW.x<16.&&vW.z>-11.&&vW.z<11.; float pud = 0.;
        n = normalize(mix(n, gNg, smoothstep(5., 26., distance(vW, cameraPosition))*.85)); // far stones do not glitter
        if(!inR && gNg.y>.5){ float l = dot(alb.rgb,vec3(.33)); pud = smoothstep(.74,.86, hollow(vW.xz) - l*.9); alb.rgb *= mix(.62,.30,pud); gloss = mix(gloss*1.12+.08, .97, pud); n = normalize(mix(n, vec3(0.,1.,0.) + vec3(sin(vW.x*23.+uTime*1.3),0.,sin(vW.z*21.-uTime*1.1))*.0022, pud)); }`,
      // the sky in the puddles: a mirror that gets better the flatter one looks
      fragLight: `if(gNg.y>.5 && gloss>.3){ vec3 rf = reflect(-V, n); if(rf.y>0.){ float el=asin(rf.y), uu=atan(rf.x,rf.z)/6.2831853; vec3 sk = textureLod(uSky, vec2(uu<0.?uu+1.:uu, clamp((el-(${SKY.el0}))/${SKY.el1 - SKY.el0},.004,.996)), 2.).rgb; sk*=sk; float fr = .03+.97*pow(1.-max(dot(n,V),0.),5.); c += sk*fr*(.25+2.2*pud)*.45; } }`,
    }),
    solid = litMaterial({ ...em, gloss: 0.14, fragAlbedo: `emis+=vE; if(abs(vLayer-${LAYERS.mesh}.)<.5){ if(max(alb.r,alb.g)<.012) discard; }` }),
    floor = new THREE.Mesh(g.build(), wet),
    yard = new THREE.Mesh(b.build(), solid),
    sky = skyDome(new URL('../../../assets/works/sky.jpg', import.meta.url).href, SKY, 'vec3(.86,.93,1.)*(smoothstep(.99990,.99995,s)*.8+pow(s,4600.)*.22+pow(s,220.)*.07)'),
    over = buildOverlays(layout, { halos: HALOS, crisp: true }),
    group = new THREE.Group();
  wet.uniforms.uSky.value = sky.material.uniforms.map.value;
  group.name = 'yard';
  yard.layers.enable(LAYER_CAST);
  floor.renderOrder = 5;
  yard.renderOrder = 6;
  group.add(floor, yard, sky, ...over.meshes);
  for (const m of group.children) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
  }
  const heard = [],
    on = (t, f) => heard.push([t, G.on(t, f)]);
  const at = yard.geometry.attributes.position,
    P0 = at.array.slice(),
    under = layout.panels.filter(p => /^w_gutter_[we]/.test(p.id)).map(p => p.id);
  const tops = reset => {
    let any = false;
    for (const q of gables) {
      if (q.on && !reset) {
        const zm = q.z + teeth.run * 0.4;
        // the gutter beam it is built on is gone below it
        if (under.some(id => { const p = G.world.panel(id); return !p.gone && Math.abs(p.C[0] - q.x) < 0.6 && zm > p.min[2] && zm < p.max[2]; })) continue;
        q.on = false;
        G.world.crumble?.(q.x, teeth.valley, q.z, teeth.run, teeth.rise);
      } else if (!q.on && reset) q.on = true;
      else continue;
      for (let i = q.v0 * 3; i < q.v1 * 3; i++) at.array[i] = q.on ? P0[i] : i % 3 === 1 ? -60 : P0[i];
      any = true;
    }
    if (!any) return;
    at.needsUpdate = true;
    G.shadow.dirty = true;
  };
  on('worldChanged', e => {
    tops(!!e.reset);
    e.reset ? over.reset() : over.changed(e);
  });
  return {
    group,
    yard,
    sky,
    over,
    watch: { tops: () => yard.geometry.attributes.position },
    update: dt => over.update(dt),
    restore() {},
    dispose() {
      for (const h of heard) G.off(...h);
      over.reset();
      group.removeFromParent();
      for (const o of group.children) {
        o.dispatchEvent({ type: 'dispose' });
        o.geometry.dispose();
        o.material.dispose();
      }
    },
  };
}
void U;
