// Everything that flies, glows, drips or stains. Listens to events only. Draw calls: 1 particles (alpha + additive in one premultiplied pass), 1 decals, 1 casings, ≤ a few dropped magazines; one shared muzzle light.
import * as THREE from 'three';
import { G, on, emit } from '../core/ctx.js';
import { S } from '../core/pose.js';
const R = (a, b) => a + (b - a) * Math.random(),
  TAU = 6.2832,
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
function noiseBlob(x, cx, cy, r, n, rgb, a) {
  for (let i = 0; i < n; i++) {
    const an = Math.random() * TAU,
      d = Math.pow(Math.random(), 0.7) * r * 0.62,
      s = r * R(0.16, 0.46) * (1 - (d / r) * 0.5);
    const g = x.createRadialGradient(cx + Math.cos(an) * d, cy + Math.sin(an) * d, 0, cx + Math.cos(an) * d, cy + Math.sin(an) * d, s);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}
function particleAtlas() {
  const T = 128,
    [c, x] = canvas(T * 4, T * 2);
  const at = i => {
    x.setTransform(1, 0, 0, 1, (i % 4) * T, ((i / 4) | 0) * T);
    x.save();
    x.beginPath();
    x.rect(1, 1, T - 2, T - 2);
    x.clip();
    return T / 2;
  };
  let m;
  m = at(0);
  noiseBlob(x, m, m, 60, 46, '255,255,255', 0.11);
  x.restore();
  m = at(1);
  noiseBlob(x, m, m, 58, 30, '255,255,255', 0.16);
  for (let i = 0; i < 70; i++) {
    x.fillStyle = `rgba(255,255,255,${R(0.25, 0.8)})`;
    const a = Math.random() * TAU,
      d = Math.sqrt(Math.random()) * 52;
    x.beginPath();
    x.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, R(0.6, 2.6), 0, TAU);
    x.fill();
  }
  x.restore();
  m = at(2);
  {
    const g = x.createRadialGradient(m, m, 0, m, m, 56);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.7, '#fff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, T, T);
  }
  x.restore();
  m = at(3);
  {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + R(-0.2, 0.2),
        l = R(26, 60),
        w = R(5, 11);
      x.save();
      x.translate(m, m);
      x.rotate(a);
      const g = x.createLinearGradient(0, 0, l, 0);
      g.addColorStop(0, 'rgba(255,255,255,.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(0, -w);
      x.quadraticCurveTo(l * 0.5, -w * 0.5, l, 0);
      x.quadraticCurveTo(l * 0.5, w * 0.5, 0, w);
      x.fill();
      x.restore();
    }
    const g = x.createRadialGradient(m, m, 0, m, m, 30);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, T, T);
  }
  x.restore();
  m = at(4);
  {
    for (let i = 0; i < 26; i++) {
      const t = Math.pow(Math.random(), 1.3),
        y = T - 12 - t * 98,
        r = (1 - t) * 17 + 4;
      const g = x.createRadialGradient(m + R(-7, 7) * (1 - t), y, 0, m, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.5 * (1 - t * 0.8)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, T, T);
    }
  }
  x.restore();
  m = at(5);
  {
    const im = x.createImageData(T, T);
    for (let j = 0; j < T; j++)
      for (let i = 0; i < T; i++) {
        const u = Math.abs(i - m) / m,
          v = j / T,
          a = Math.pow(Math.max(0, 1 - u), 2.2) * Math.min(1, v * 8) * Math.pow(1 - v, 0.9),
          k = (j * T + i) * 4;
        im.data[k] = im.data[k + 1] = im.data[k + 2] = 255;
        im.data[k + 3] = a * 255;
      }
    x.putImageData(im, T, T);
  }
  x.restore();
  m = at(6);
  {
    x.fillStyle = '#fff';
    x.beginPath();
    [
      [0.2, 0.35],
      [0.5, 0.12],
      [0.85, 0.3],
      [0.75, 0.75],
      [0.4, 0.88],
      [0.15, 0.6],
    ].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * T, b * T));
    x.fill();
  }
  x.restore();
  m = at(7);
  {
    const g = x.createRadialGradient(m, m, 0, m, m, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, T, T);
  }
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  return t;
}
function decalAtlas() {
  const T = 128,
    [c, x] = canvas(T * 4, T * 4);
  const at = i => {
    x.setTransform(1, 0, 0, 1, (i % 4) * T, ((i / 4) | 0) * T);
    x.save();
    x.beginPath();
    x.rect(2, 2, T - 4, T - 4);
    x.clip();
    return T / 2;
  };
  const bl = a => `rgba(${(84 + R(-12, 14)) | 0},${(8 + R(0, 5)) | 0},${(8 + R(0, 5)) | 0},${a})`;
  const blob = (cx, cy, r, n = 14, j = 0.25) => {
    x.beginPath();
    const L = [];
    for (let i = 0; i < n; i++) L.push(r * R(1 - j, 1 + j));
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU,
        a2 = ((i + 0.5) / n) * TAU,
        r1 = L[i % n],
        r2 = (L[i % n] + L[(i + 1) % n]) / 2;
      const X = cx + Math.cos(a) * r1,
        Y = cy + Math.sin(a) * r1;
      i
        ? x.quadraticCurveTo(
            cx + Math.cos(a - (0.5 / n) * TAU) * L[(i - 1) % n] * 1.02,
            cy + Math.sin(a - (0.5 / n) * TAU) * L[(i - 1) % n] * 1.02,
            X,
            Y,
          )
        : x.moveTo(X, Y);
    }
    x.fill();
  };
  for (let k = 0; k < 4; k++) {
    const m = at(k);
    x.fillStyle = bl(0.93);
    blob(m + R(-6, 6), m + R(-6, 6), R(15, 26), 13, 0.3);
    for (let i = 0; i < 26 + k * 9; i++) {
      const a = Math.random() * TAU,
        d = R(20, 58),
        s = R(0.8, 5) * (1.25 - d / 64);
      x.fillStyle = bl(R(0.75, 0.95));
      x.save();
      x.translate(m + Math.cos(a) * d, m + Math.sin(a) * d);
      x.rotate(a);
      x.beginPath();
      x.ellipse(0, 0, s * R(1, 2.6), s, 0, 0, TAU);
      x.fill();
      x.restore();
    }
    x.restore();
  }
  for (let k = 4; k < 6; k++) {
    const m = at(k);
    for (let i = 0; i < 120; i++) {
      const t = Math.pow(Math.random(), 0.8),
        w = 6 + t * 40,
        X = m + R(-w, w) * R(0.3, 1),
        Y = 8 + t * 108,
        s = R(0.8, 5.5) * (1 - t * 0.72);
      x.fillStyle = bl(R(0.7, 0.95));
      x.beginPath();
      x.ellipse(X, Y, s * 0.8, s * R(1.2, 3.8), ((X - m) / 90) * -1, 0, TAU);
      x.fill();
    }
    x.fillStyle = bl(0.9);
    blob(m, 18, 12, 11, 0.35);
    x.restore();
  }
  {
    const m = at(6);
    x.fillStyle = 'rgba(72,4,5,.97)';
    blob(m, m, 48, 17, 0.1);
    x.fillStyle = 'rgba(58,3,4,.85)';
    blob(m, m, 41, 15, 0.12);
    x.restore();
  }
  {
    const m = at(7);
    x.fillStyle = bl(0.95);
    blob(m, m, 26, 12, 0.1);
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU,
        d = R(31, 52);
      x.beginPath();
      x.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, R(1.5, 5), 0, TAU);
      x.fill();
    }
    x.restore();
  }
  for (let k = 8; k < 10; k++) {
    const m = at(k);
    noiseBlob(x, m, m, 46, 26, '168,166,160', 0.11);
    x.fillStyle = 'rgba(166,163,156,.85)';
    blob(m, m, 23, 11, 0.32);
    x.fillStyle = 'rgba(120,117,110,.9)';
    blob(m, m, 15, 10, 0.28);
    x.fillStyle = 'rgba(28,27,25,.96)';
    blob(m, m, 8.5, 9, 0.22);
    x.strokeStyle = 'rgba(70,68,64,.7)';
    x.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) {
      const a = R(0, TAU),
        l = R(26, 52);
      x.beginPath();
      x.moveTo(m + Math.cos(a) * 14, m + Math.sin(a) * 14);
      x.lineTo(m + Math.cos(a + R(-0.25, 0.25)) * l * 0.7, m + Math.sin(a + R(-0.25, 0.25)) * l * 0.7);
      x.lineTo(m + Math.cos(a) * l, m + Math.sin(a) * l);
      x.stroke();
    }
    x.restore();
  }
  {
    const m = at(10);
    x.fillStyle = 'rgba(208,170,112,.95)';
    for (let i = 0; i < 9; i++) {
      x.beginPath();
      const X = m + R(-9, 9);
      x.moveTo(X - 3, m);
      x.lineTo(X + R(-3, 3), m + R(-36, 36));
      x.lineTo(X + 3, m);
      x.fill();
    }
    x.fillStyle = 'rgba(24,14,7,.97)';
    blob(m, m, 9, 9, 0.2);
    x.restore();
  }
  {
    const m = at(11);
    noiseBlob(x, m, m, 28, 14, '30,30,30', 0.2);
    x.fillStyle = 'rgba(190,190,188,.95)';
    blob(m, m, 12, 9, 0.25);
    x.fillStyle = 'rgba(16,16,17,.98)';
    blob(m, m, 7.5, 9, 0.15);
    x.restore();
  }
  {
    const m = at(12);
    /* thrown blood: long tears and strings, thick near the body, thin far out */ for (let i = 0; i < 34; i++) {
      const t = Math.pow(Math.random(), 1.1),
        X = m + R(-1, 1) * (5 + t * 44),
        Y = 9 + t * 96,
        L = R(5, 24) * (1.1 - t * 0.5),
        w = R(0.8, 3.6) * (1.15 - t * 0.8),
        an = -(X - m) / 95;
      x.fillStyle = bl(R(0.8, 0.96));
      x.save();
      x.translate(X, Y);
      x.rotate(an);
      x.beginPath();
      x.moveTo(-w * 0.35, -L / 2);
      x.quadraticCurveTo(-w * 1.1, L * 0.35, 0, L / 2 + w);
      x.quadraticCurveTo(w * 1.1, L * 0.35, w * 0.35, -L / 2);
      x.fill();
      if (Math.random() < 0.5) {
        x.beginPath();
        x.arc(R(-2, 2), L / 2 + w + R(3, 8), w * 0.45, 0, TAU);
        x.fill();
      }
      x.restore();
    }
    for (let i = 0; i < 60; i++) {
      const t = Math.random();
      x.fillStyle = bl(R(0.7, 0.95));
      x.beginPath();
      x.arc(m + R(-1, 1) * (8 + t * 50), 8 + t * 110, R(0.5, 1.9), 0, TAU);
      x.fill();
    }
    x.fillStyle = bl(0.93);
    blob(m, 17, 11, 11, 0.4);
    x.restore();
  }
  {
    const m = at(13);
    /* dragged through it: tileable along y */ for (let i = 0; i < 46; i++) {
      const X = m + (Math.random() + Math.random() - 1) * 46,
        w = R(1, 6) * (1 - Math.abs(X - m) / 60);
      const y0 = Math.random() < 0.55 ? 0 : R(0, 60),
        y1 = Math.random() < 0.55 ? T : R(70, T);
      const g = x.createLinearGradient(0, y0, 0, y1),
        k = R(0.25, 0.75);
      g.addColorStop(0, bl(y0 ? 0 : k));
      g.addColorStop(0.5, bl(k));
      g.addColorStop(1, bl(y1 < T ? 0 : k));
      x.fillStyle = g;
      x.fillRect(X - w / 2, y0, w, y1 - y0);
    }
    x.restore();
  }
  {
    const m = at(14);
    x.fillStyle = 'rgba(72,4,5,.97)';
    blob(m - 4, m + 3, 36, 13, 0.16);
    blob(m + 17, m - 15, 22, 11, 0.16);
    blob(m - 20, m + 20, 19, 11, 0.18);
    x.fillStyle = 'rgba(58,3,4,.85)';
    blob(m - 2, m + 2, 29, 13, 0.15);
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 4;
  return t;
}

class Particles {
  // structure of arrays, packed every frame
  constructor(n) {
    this.n = n;
    const f = k => new Float32Array(n * k);
    this.p = f(3);
    this.v = f(3);
    this.c = f(4);
    this.s = f(4);
    /* s0 s1 rot vr */ this.k = f(4);
    /* drag grav len add */ this.t = f(2);
    this.tile = new Uint8Array(n);
    this.flag = new Uint8Array(n);
    this.live = new Uint8Array(n);
    this.head = 0;
    this.count = 0;
    const g = (this.g = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (nm, k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(nm, a);
      return a;
    };
    this.aP = at('aP', 4);
    this.aD = at('aD', 4);
    this.aC = at('aC', 4);
    this.aT = at('aT', 2);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      side: THREE.DoubleSide,
      uniforms: { map: { value: particleAtlas() } },
      vertexShader: `attribute vec4 aP, aD, aC; attribute vec2 aT; varying vec2 vU; varying vec4 vC; varying float vA;
        void main() { vec2 q = position.xy; vec2 tl = vec2(mod(aT.x, 4.), floor(aT.x / 4.)); vU = (tl + (q * .49 + .5)) * vec2(.25, .5); vC = aC; vA = aT.y; vec4 mv;
          if (aD.w > 0.) { vec3 a = (modelViewMatrix * vec4(aP.xyz, 1.)).xyz, d = (modelViewMatrix * vec4(aD.xyz, 0.)).xyz; vec3 s = normalize(cross(d, a) + vec3(1e-6)); mv = vec4(a + d * (aD.w * (-q.y * .5 - .5)) + s * q.x * aP.w, 1.); }
          else { float c = cos(aD.x), n = sin(aD.x); mv = modelViewMatrix * vec4(aP.xyz, 1.); mv.xy += mat2(c, n, -n, c) * q * aP.w; } gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vU; varying vec4 vC; varying float vA; void main() { float a = texture2D(map, vU).a * vC.a; if (a < .004) discard; gl_FragColor = vec4(vC.rgb, 1.); 
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - vA)); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    G.scene.add(this.mesh);
  }
  add(tile, x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, o = E) {
    let i = this.head;
    for (let k = 0; k < 24 && this.live[i]; k++) i = (i + 1) % this.n;
    this.head = (i + 1) % this.n;
    const A = i * 3,
      B = i * 4;
    this.p[A] = x;
    this.p[A + 1] = y;
    this.p[A + 2] = z;
    this.v[A] = vx;
    this.v[A + 1] = vy;
    this.v[A + 2] = vz;
    this.c[B] = r;
    this.c[B + 1] = g;
    this.c[B + 2] = b;
    this.c[B + 3] = a;
    this.s[B] = s0;
    this.s[B + 1] = s1;
    this.s[B + 2] = o.rot ?? Math.random() * TAU;
    this.s[B + 3] = o.vr ?? R(-1, 1);
    this.k[B] = o.drag ?? 0;
    this.k[B + 1] = o.grav ?? 0;
    this.k[B + 2] = o.len ?? 0;
    this.k[B + 3] = o.add ?? 0;
    this.t[i * 2] = 0;
    this.t[i * 2 + 1] = life;
    this.tile[i] = tile;
    this.flag[i] = o.flag ?? 0;
    this.live[i] = 1;
    return i;
  }
  update(dt, land) {
    const { p, v, c, s, k, t, live } = this,
      P = this.aP.array,
      D = this.aD.array,
      C = this.aC.array,
      T = this.aT.array;
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      if (!live[i]) continue;
      const A = i * 3,
        B = i * 4;
      const u = (t[i * 2] += dt) / t[i * 2 + 1];
      if (u >= 1) {
        live[i] = 0;
        continue;
      }
      const dr = Math.exp(-k[B] * dt);
      v[A] *= dr;
      v[A + 1] = v[A + 1] * dr - k[B + 1] * dt;
      v[A + 2] *= dr;
      p[A] += v[A] * dt;
      p[A + 1] += v[A + 1] * dt;
      p[A + 2] += v[A + 2] * dt;
      s[B + 2] += s[B + 3] * dt;
      if (this.flag[i] && p[A + 1] < 0.008) {
        live[i] = 0;
        land(this.flag[i], p[A], p[A + 2], v[A], v[A + 2]);
        continue;
      }
      const a = n * 4;
      P[a] = p[A];
      P[a + 1] = p[A + 1];
      P[a + 2] = p[A + 2];
      P[a + 3] = s[B] + (s[B + 1] - s[B]) * Math.sqrt(u);
      const sp = Math.hypot(v[A], v[A + 1], v[A + 2]);
      if (k[B + 2] > 0 && sp > 0.05) {
        D[a] = v[A] / sp;
        D[a + 1] = v[A + 1] / sp;
        D[a + 2] = v[A + 2] / sp;
        D[a + 3] = k[B + 2] < 0 ? 0 : k[B + 2] > 1e3 ? k[B + 2] - 1e3 : Math.max(P[a + 3] * 2, k[B + 2] * sp);
      } else {
        D[a] = s[B + 2];
        D[a + 3] = 0;
      }
      C[a] = c[B];
      C[a + 1] = c[B + 1];
      C[a + 2] = c[B + 2];
      const f = this.tile[i] === 2 || this.tile[i] === 6 ? (u > 0.8 ? (1 - u) * 5 : 1) : this.tile[i] === 1 ? 1 - u * u : (1 - u) * (1 - u * 0.35);
      C[a + 3] = c[B + 3] * f;
      T[n * 2] = this.tile[i];
      T[n * 2 + 1] = k[B + 3];
      n++;
    }
    this.count = n;
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n)
      for (const a of [this.aP, this.aD, this.aC, this.aT]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
  }
}
const E = {};
/** three rings in one draw call, so a burst of droplets can never wipe out a pool or a bullet hole: 0 droplets, 1 splats, smears and holes, 2 pools */
class Decals {
  constructor(n) {
    this.n = n;
    const a = (n * 0.5) | 0,
      b = (n * 0.88) | 0;
    this.ring = [
      [0, a, 0],
      [a, b, a],
      [b, n, b],
    ];
    const g = new THREE.PlaneGeometry(1, 1);
    this.tile = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute('tile', this.tile);
    const m = new THREE.MeshStandardMaterial({
      map: decalAtlas(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      roughness: 1,
      envMapIntensity: 0.35,
    });
    m.onBeforeCompile = s => {
      s.vertexShader =
        'attribute vec4 tile; varying vec2 vRF;\n' +
        s.vertexShader.replace('#include <uv_vertex>', 'vRF = tile.zw; vMapUv = (tile.xy + vec2(uv.x, 1. - uv.y)) * .25;');
      s.fragmentShader =
        'varying vec2 vRF;\n' +
        s.fragmentShader
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRF.x;')
          .replace(
            '#include <lights_fragment_end>',
            '#include <lights_fragment_end>\nif (vRF.x < .8) { reflectedLight.directSpecular = min(reflectedLight.directSpecular * .25, vec3(.02)); reflectedLight.indirectSpecular *= .06; }',
          )
          .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vRF.y;');
    };
    const M = (this.mesh = new THREE.InstancedMesh(g, m, n));
    M.frustumCulled = false;
    M.receiveShadow = true;
    M.instanceMatrix.array.fill(0);
    M.count = n;
    M.renderOrder = 1;
    M.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    G.scene.add(M);
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.grow = [];
    this.stuck = [];
    this.X = new THREE.Vector3();
    this.Y = new THREE.Vector3();
    this.Z = new THREE.Vector3();
  }
  put(t, x, y, z, nx, ny, nz, size, rough, alpha = 1, along = null, asp = 1, handle = null, lane = 1) {
    const G3 = this.ring[lane],
      i = G3[2];
    G3[2] = i + 1 >= G3[1] ? G3[0] : i + 1;
    for (const L of [this.grow, this.stuck]) {
      const k = L.findIndex(g => g.i === i);
      if (k >= 0) {
        L[k].on = false;
        L.splice(k, 1);
      }
    }
    const Z = this.Z.set(nx, ny, nz).normalize(),
      Y = this.Y;
    if (along) Y.set(-along[0], -along[1], -along[2]);
    else Y.set(R(-1, 1), R(-1, 1), R(-1, 1));
    Y.addScaledVector(Z, -Y.dot(Z));
    if (Y.lengthSq() < 1e-4) Y.set(Z.y, Z.z, Z.x).addScaledVector(Z, -(Z.y * Z.x + Z.z * Z.y + Z.x * Z.z));
    Y.normalize();
    this.X.crossVectors(Y, Z);
    this.m4.makeBasis(this.X, Y, Z);
    this.q.setFromRotationMatrix(this.m4);
    const e = 0.004 + (i % 13) * 0.0003;
    this.p.set(x + Z.x * e, y + Z.y * e, z + Z.z * e);
    this.s.set(size, size * asp, 1);
    this.m4.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(i, this.m4);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tile.setXYZW(i, t % 4, (t / 4) | 0, rough, alpha);
    this.tile.needsUpdate = true;
    if (handle?.mass > 0) {
      const inv = new THREE.Matrix4()
        .compose(new THREE.Vector3().fromArray(handle.pos), new THREE.Quaternion().fromArray(handle.quat), new THREE.Vector3(1, 1, 1))
        .invert();
      this.stuck.push({ i, h: handle, l: inv.multiply(this.m4) });
    }
    return i;
  }
  /** a pool that keeps creeping toward .size; raise .size to feed it */
  pool(x, y, z, size, rate = 0.16) {
    const i = this.put(Math.random() < 0.5 ? 6 : 14, x, y, z, 0, 1, 0, 0.001, 0.3, 1, null, 1, null, 2),
      g = { i, x, z, y: y + 0.0065 + (i % 7) * 0.0004, size, s: 0.02, rate, a: R(0, TAU), asp: R(0.75, 1.05), on: true };
    this.grow.push(g);
    return g;
  }
  update(dt) {
    for (let k = this.grow.length - 1; k >= 0; k--) {
      const g = this.grow[k];
      if (g.size - g.s < 0.004) continue;
      g.s += (g.size - g.s) * (1 - Math.exp(-g.rate * dt));
      this.q.setFromAxisAngle(this.X.set(1, 0, 0), -Math.PI / 2);
      this.m4.makeRotationY(g.a);
      this.m4
        .multiply((this.m5 ||= new THREE.Matrix4()).makeRotationFromQuaternion(this.q))
        .scale(this.s.set(g.s, g.s * g.asp, 1))
        .setPosition(g.x, g.y, g.z);
      this.mesh.setMatrixAt(g.i, this.m4);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const s of this.stuck) {
      const h = s.h;
      if (!h.rec) continue;
      this.m4.compose(this.p.fromArray(h.pos), this.q.fromArray(h.quat), this.s.set(1, 1, 1)).multiply(s.l);
      this.mesh.setMatrixAt(s.i, this.m4);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
class Casings {
  constructor(n) {
    this.n = n;
    this.i = 0;
    const g = new THREE.LatheGeometry(
      [
        [0, -0.5],
        [1.05, -0.5],
        [1.05, -0.46],
        [0.9, -0.44],
        [1, -0.4],
        [1, 0.28],
        [0.72, 0.4],
        [0.72, 0.5],
        [0.6, 0.5],
        [0.6, 0.3],
      ].map(p => new THREE.Vector2(...p)),
      8,
    );
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.32 }), n);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    G.scene.add(this.mesh);
    this.a = Array.from({ length: n }, () => ({
      on: false,
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      w: new THREE.Vector3(),
      s: new THREE.Vector3(),
      floor: 0,
      n: 0,
    }));
    this.m4 = new THREE.Matrix4();
    this.dq = new THREE.Quaternion();
    this.col = new THREE.Color();
  }
  put(p, v, q, r, l, color) {
    const c = this.a[this.i];
    c.on = true;
    c.p.copy(p);
    c.v.copy(v);
    c.q.copy(q);
    c.w.set(R(-30, 30), R(-22, 22), R(-14, 14));
    c.s.set(r, l, r);
    c.n = 0;
    c.r = r;
    c.floor = 0;
    const h = G.world.raycast([p.x, p.y, p.z], [v.x * 0.3, -1, v.z * 0.3], 4, { humans: false });
    if (h && h.normal[1] > 0.6) c.floor = h.point[1];
    this.mesh.setColorAt(this.i, this.col.set(color));
    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, this.i + 1);
    this.i = (this.i + 1) % this.n;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.mesh.count; i++) {
      const c = this.a[i];
      if (!c.on) continue;
      any = true;
      c.v.y -= 9.81 * dt;
      c.p.addScaledVector(c.v, dt);
      const w = c.w,
        l = w.length();
      if (l > 0.01) {
        this.dq.setFromAxisAngle((this.ax ||= new THREE.Vector3()), 0);
        this.ax.copy(w).divideScalar(l);
        this.dq.setFromAxisAngle(this.ax, l * dt);
        c.q.premultiply(this.dq);
      }
      if (c.p.y < c.floor + c.r && c.v.y < 0) {
        c.p.y = c.floor + c.r;
        c.n++;
        if (c.n < 4) emit('tink', { p: c.p, big: c.r > 0.008, k: c.n });
        if (Math.abs(c.v.y) < 0.5 || c.n > 6) {
          c.on = false;
          const e = (this.e ||= new THREE.Euler());
          this.ax.set(0, 1, 0).applyQuaternion(c.q);
          const a = Math.atan2(this.ax.x, this.ax.z);
          c.q.setFromEuler(e.set(Math.PI / 2, a, 0, 'YXZ'));
        } else {
          c.v.y *= -R(0.25, 0.5);
          c.v.x = c.v.x * 0.6 + R(-0.4, 0.4);
          c.v.z = c.v.z * 0.6 + R(-0.4, 0.4);
          c.w.set(R(-24, 24), R(-24, 24), R(-24, 24));
        }
      }
      this.m4.compose(c.p, c.q, c.s);
      this.mesh.setMatrixAt(i, this.m4);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export function initFx() {
  const Q = G.q.particles,
    ps = new Particles(Math.round(280 + 620 * Q)),
    dc = new Decals(Math.round(200 + 200 * Q)),
    cs = new Casings(Math.round(18 + 46 * Q));
  const N = n => Math.max(1, Math.round(n * (0.35 + 0.65 * Q)));
  const V = () => new THREE.Vector3(),
    a = V(),
    b = V(),
    q = new THREE.Quaternion(),
    X = V(),
    Y = V();
  const light = new THREE.PointLight(0xffb566, 0, 7, 2);
  light.castShadow = false;
  G.scene.add(light);
  let lit = 0;
  const wet = new Map(); // character → bleeding state
  const near = (x, y, z, d) => !G.camera || (G.camera.position.x - x) ** 2 + (G.camera.position.y - y) ** 2 + (G.camera.position.z - z) ** 2 < d * d;
  const land = (f, x, z, vx, vz) => {
    const s = Math.hypot(vx, vz),
      big = f === 1 ? (Math.random() < 0.22 ? R(0.07, 0.13) : R(0.025, 0.06)) : R(0.028, 0.065);
    dc.put(
      f === 1 && Math.random() < 0.4 ? (Math.random() * 4) | 0 : 7,
      x,
      0,
      z,
      0,
      1,
      0,
      big,
      0.4,
      0.95,
      s > 1 ? [vx, 0, vz] : null,
      s > 1 ? 1 + Math.min(1.8, s * 0.32) : 1,
      null,
      0,
    );
  };
  /** cone of vectors about d */
  const cone = (o, d, spread) => o.set(d[0] + R(-spread, spread), d[1] + R(-spread, spread), d[2] + R(-spread, spread)).normalize();
  // ── shots ──
  on('shot', e => {
    const m = e.muzzle,
      d = e.dir,
      g = e.gun,
      big = clamp(g.rec / 5, 0.35, 2.4) * (g.supp ? 0.28 : 1),
      h = e.hold;
    if (h) h.heat = Math.min(3, (h.heat || 0) + (g.pellets > 1 ? 0.7 : 0.22));
    const f = near(...m, 45);
    if (f) {
      ps.add(
        3,
        m[0] + d[0] * 0.05,
        m[1] + d[1] * 0.05,
        m[2] + d[2] * 0.05,
        d[0] * 0.6,
        d[1] * 0.6,
        d[2] * 0.6,
        0.032,
        0.07 * big + 0.02,
        0.1 * big + 0.03,
        2.1,
        1.05,
        0.34,
        1,
        { add: 1, vr: 0 },
      );
      ps.add(7, m[0] + d[0] * 0.05, m[1] + d[1] * 0.05, m[2] + d[2] * 0.05, 0, 0, 0, 0.035, 0.045 * big + 0.012, 0.05 * big, 3.5, 2.9, 2, 0.9, {
        add: 1,
      });
      ps.add(
        7,
        m[0] + d[0] * 0.03,
        m[1] + d[1] * 0.03,
        m[2] + d[2] * 0.03,
        0,
        0,
        0,
        0.034,
        0.16 * big + 0.03,
        0.2 * big + 0.03,
        1.15,
        0.42,
        0.1,
        0.5,
        { add: 1 },
      );
      for (let i = 0, n = g.supp ? 1 : 2; i < n; i++)
        ps.add(
          4,
          m[0] + d[0] * 0.24 * big,
          m[1] + d[1] * 0.24 * big,
          m[2] + d[2] * 0.24 * big,
          d[0],
          d[1],
          d[2],
          0.032,
          0.045 * big + 0.012,
          0.035 * big,
          2,
          0.95,
          0.28,
          0.95,
          { add: 1, len: 1000 + 0.26 * big * R(0.7, 1.2) },
        );
      if (!g.supp)
        for (let i = 0; i < N(4 * big); i++) {
          cone(a, d, 0.28);
          const s = R(6, 22);
          ps.add(5, m[0], m[1], m[2], a.x * s, a.y * s, a.z * s, R(0.04, 0.13), 0.0035, 0.001, 3, 1.6, 0.6, 1, {
            add: 1,
            len: 0.014,
            drag: 6,
            grav: 6,
          });
        }
      for (let i = 0; i < N(3 + 2 * big); i++) {
        cone(a, d, 0.3);
        const s = R(0.4, 2.6) * (1 + big * 0.5);
        ps.add(
          0,
          m[0] + d[0] * 0.06,
          m[1] + d[1] * 0.06,
          m[2] + d[2] * 0.06,
          a.x * s,
          a.y * s + 0.12,
          a.z * s,
          R(0.35, 0.95),
          0.025,
          R(0.1, 0.22) * (0.7 + big * 0.4),
          0.5,
          0.5,
          0.49,
          0.3,
          { drag: 4.5, grav: -0.12 },
        );
      }
    }
    if (!g.supp || g.rec > 6) {
      light.position.set(m[0] + d[0] * 0.25, m[1] + d[1] * 0.25 + 0.05, m[2] + d[2] * 0.25);
      lit = 0.034;
      light.intensity = 2.6 * big + 1.2;
    }
    const show = e.char === G.player || (e.char?.hold?.shots ?? 0) % 2 === 0;
    if (show && e.ends)
      for (let i = 0; i < Math.min(e.ends.length, 5); i++) {
        const t = e.ends[i],
          dx = t[0] - m[0],
          dy = t[1] - m[1],
          dz = t[2] - m[2],
          L = Math.hypot(dx, dy, dz);
        if (L < 2.5) continue;
        const sp = 210,
          k = Math.min(0.9, 1.2 / L);
        ps.add(
          5,
          m[0] + dx * k,
          m[1] + dy * k,
          m[2] + dz * k,
          (dx / L) * sp,
          (dy / L) * sp,
          (dz / L) * sp,
          Math.max(0.012, (L * (1 - k)) / sp),
          0.006,
          0.006,
          2.2,
          1.35,
          0.6,
          g.pellets > 1 ? 0.3 : 0.6,
          { add: 1, len: 1000 + Math.min(4.5, L * 0.4) },
        );
      }
    if (e.ends && e.ends[0] && f && G.q.particles > 0.5) {
      const t = e.ends[0];
      /* faint vapour trail for heavy rounds */ if (g.impulse > 10)
        for (let i = 1; i < 7; i++)
          ps.add(
            0,
            m[0] + d[0] * i * 1.4,
            m[1] + d[1] * i * 1.4,
            m[2] + d[2] * i * 1.4,
            R(-0.05, 0.05),
            R(-0.02, 0.05),
            R(-0.05, 0.05),
            0.5,
            0.02,
            0.06,
            0.8,
            0.8,
            0.8,
            0.07,
          );
    }
  });
  // ── brass ──
  const eject = (e, i = 0) => {
    const g = e.gun,
      m = g.m,
      big = g.pellets > 1;
    q.fromArray(e.q);
    const rev = g.act === 'revolver' || g.act === 'break';
    const z = rev
      ? g.act === 'break'
        ? 0.02
        : (m.parts.cyl?.[2] ?? 0)
      : m.port
        ? (m.port[0][2] + m.port[1][2]) / 2
        : g.act === 'slide'
          ? 0.07
          : g.family === 'Bullpup'
            ? 0.23
            : g.family === 'LMG'
              ? 0.25
              : m.mag[2];
    a.set(rev ? R(-0.015, 0.02) : -0.024, rev ? -0.01 : 0.012, z).applyQuaternion(q);
    a.x += e.p[0];
    a.y += e.p[1];
    a.z += e.p[2];
    rev ? b.set(R(-0.3, 0.5), g.act === 'break' ? R(0.6, 1.2) : -0.4, R(-1.4, -0.7)) : b.set(-R(1.7, 3), R(0.9, 1.9), R(-0.7, 0.3));
    b.applyQuaternion(q);
    if (e.v) {
      b.x += e.v.vx || 0;
      b.z += e.v.vz || 0;
    }
    cs.put(a, b, q.clone().multiply(X90), g.case[0], g.case[1], big ? 0xa3231c : 0xb9924c);
    if (!rev) {
      ps.add(0, a.x, a.y, a.z, b.x * 0.2, 0.25, b.z * 0.2, 0.35, 0.012, 0.06, 0.7, 0.7, 0.68, 0.14, { drag: 3 });
    }
  };
  const X90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  on('casing', e => {
    if (near(...e.p, 28)) eject(e);
  });
  on('eject', e => {
    if (near(...e.p, 28)) for (let i = 0; i < Math.min(7, e.n); i++) eject(e, i);
  });
  on('mech', e => {
    if (e.kind === 'magout' && e.char?.hold?.rl && e.char.hold.rl.kind !== 'mag' && near(...e.point, 20)) dropMag(e.char.hold);
  });
  // ── impacts ──
  on('impact', e => {
    const p = e.point,
      n = e.normal,
      d = e.dir;
    if (!near(...p, 60)) return;
    const s = e.surface,
      pw = clamp((e.impulse || e.gun?.impulse || 6) / 6, 0.4, 2.4),
      sm = e.gun?.pellets > 1 ? 0.5 : 1;
    const rx = d[0] - 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) * n[0],
      ry = d[1] - 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) * n[1],
      rz = d[2] - 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) * n[2];
    const out = [rx * 0.35 + n[0], ry * 0.35 + n[1], rz * 0.35 + n[2]];
    if (e.char) {
      if (s === 'flesh') return blood(e, pw, sm);
      e.char.view?.wound?.(e.joint, p, d, { hole: s === 'helmet' ? 0.009 : 0.011, blood: 0, size: 0.03, run: 0 });
      /* armour */ for (let i = 0; i < N(s === 'helmet' ? 9 : 4); i++) {
        cone(a, out, 0.7);
        const v = R(3, 11);
        ps.add(5, p[0], p[1], p[2], a.x * v, a.y * v, a.z * v, R(0.05, 0.2), 0.0035, 0.001, 3, 1.7, 0.7, 1, { add: 1, len: 0.016, grav: 9, drag: 3 });
      }
      for (let i = 0; i < N(5); i++) {
        cone(a, out, 0.6);
        const v = R(0.4, 1.7);
        ps.add(0, p[0], p[1], p[2], a.x * v, a.y * v, a.z * v, R(0.3, 0.7), 0.02, R(0.07, 0.15), 0.42, 0.4, 0.34, 0.4, { drag: 4 });
      }
      for (let i = 0; i < N(5); i++) {
        cone(a, out, 0.8);
        const v = R(1, 3.5);
        ps.add(6, p[0], p[1], p[2], a.x * v, a.y * v + 0.4, a.z * v, R(0.35, 0.7), 0.004, 0.003, 0.16, 0.16, 0.12, 1, {
          grav: 9,
          drag: 1.5,
          vr: R(-20, 20),
        });
      }
      return;
    }
    if (s === 'wood') {
      for (let i = 0; i < N(8 * sm); i++) {
        cone(a, out, 0.6);
        const v = R(1.2, 4.5);
        ps.add(6, p[0], p[1], p[2], a.x * v, a.y * v + 0.5, a.z * v, R(0.4, 0.9), R(0.004, 0.011), 0.004, 0.5, 0.33, 0.16, 1, {
          grav: 9.8,
          drag: 1.2,
          vr: R(-24, 24),
        });
      }
      for (let i = 0; i < N(3); i++) {
        cone(a, out, 0.4);
        ps.add(0, p[0], p[1], p[2], a.x * 0.8, a.y * 0.8, a.z * 0.8, R(0.4, 0.8), 0.02, 0.13, 0.52, 0.42, 0.3, 0.32, { drag: 3 });
      }
      dc.put(10, ...p, ...n, 0.075 * (0.7 + pw * 0.3), 0.95, 1, [0, 1, 0], 1, e.handle);
      return;
    }
    if (s === 'metal') {
      for (let i = 0; i < N(14 * sm); i++) {
        cone(a, out, 0.75);
        const v = R(3, 14);
        ps.add(5, p[0], p[1], p[2], a.x * v, a.y * v, a.z * v, R(0.08, 0.35), 0.004, 0.001, 3.4, 1.9, 0.7, 1, {
          add: 1,
          len: 0.016,
          grav: 9,
          drag: 2,
        });
      }
      ps.add(7, p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02, 0, 0, 0, 0.05, 0.07, 0.1, 2.4, 1.5, 0.6, 0.7, { add: 1 });
      ps.add(0, ...p, n[0] * 0.5, n[1] * 0.5 + 0.1, n[2] * 0.5, 0.5, 0.02, 0.1, 0.5, 0.5, 0.5, 0.25, { drag: 3 });
      dc.put(11, ...p, ...n, 0.05 * (0.7 + pw * 0.3), 0.5, 1, null, 1, e.handle);
      return;
    }
    for (let i = 0; i < N(6 * sm * pw); i++) {
      cone(a, out, 0.42);
      const v = R(0.5, 3.4) * pw;
      ps.add(0, p[0], p[1], p[2], a.x * v, a.y * v + 0.2, a.z * v, R(0.45, 1.3), 0.025, R(0.12, 0.32) * (0.6 + pw * 0.4), 0.6, 0.585, 0.55, 0.42, {
        drag: 4.2,
        grav: 0.25,
      });
    }
    for (let i = 0; i < N(9 * sm); i++) {
      cone(a, out, 0.75);
      const v = R(1.2, 6);
      ps.add(6, p[0], p[1], p[2], a.x * v, a.y * v + 0.6, a.z * v, R(0.35, 0.85), R(0.003, 0.009), 0.003, 0.42, 0.41, 0.38, 1, {
        grav: 9.8,
        drag: 1,
        vr: R(-26, 26),
      });
    }
    if (Math.random() < 0.35)
      for (let i = 0; i < N(4); i++) {
        cone(a, out, 0.6);
        const v = R(5, 13);
        ps.add(5, p[0], p[1], p[2], a.x * v, a.y * v, a.z * v, R(0.05, 0.16), 0.003, 0.001, 3, 1.8, 0.8, 0.9, { add: 1, len: 0.014, grav: 8 });
      }
    dc.put(8 + ((Math.random() * 2) | 0), ...p, ...n, R(0.07, 0.11) * (0.65 + pw * 0.35) * (sm < 1 ? 0.7 : 1), 1, 1, null, 1, e.handle);
  });
  const RED = [0.15, 0.003, 0.0025],
    DROP = (p, vx, vy, vz, s, f = 1, life = 1.7) =>
      ps.add(2, p[0], p[1], p[2], vx, vy, vz, life, s, s * 0.8, 0.12, 0.0025, 0.002, 1, { grav: 9.8, drag: 0.5, len: 0.014, flag: f });
  const DEEP = { torso: 0.23, pelvis: 0.23, head: 0.19, leg: 0.13, foot: 0.08, arm: 0.09, hand: 0.05 },
    qi = new THREE.Quaternion();
  /** splatter on whatever stands behind him: a wall, a crate, the next man, or the floor */
  function spray(o, d, ign, big, th) {
    const h = G.world.raycast(o, d, 3.4, { ignore: ign, guns: false });
    if (h?.char) {
      const v = h.char.view;
      if (v?.wound && h.dist < 2.6) {
        v.wound(h.joint, h.point, d, { hole: 0, blood: 0.9, size: R(0.055, 0.09) * (0.7 + big * 0.3), run: 0 });
      }
      return;
    }
    if (h && h.normal[1] < 0.7) {
      const k = (1.25 - h.dist * 0.28) * (0.65 + big * 0.35);
      dc.put((Math.random() * 4) | 0, ...h.point, ...h.normal, R(0.42, 0.62) * k, 0.4, 0.95, null, 1, h.handle);
      dc.put(12, h.point[0], h.point[1] - 0.2 * k, h.point[2], ...h.normal, R(0.4, 0.6) * k, 0.4, 0.9, [0, -1, 0], 1.3, h.handle);
      return;
    }
    const l = Math.hypot(d[0], d[2]);
    if (l < 0.2) return;
    const x = d[0] / l,
      z = d[2] / l,
      g = R(0.45, 0.85) + o[1] * 0.35,
      s = R(0.75, 1.05) * (0.6 + big * 0.35);
    if (h && h.dist < g + s) return;
    dc.put(
      Math.random() < 0.5 ? 12 : 4 + ((Math.random() * 2) | 0),
      o[0] + x * (g + s * 0.5),
      0,
      o[2] + z * (g + s * 0.5),
      0,
      1,
      0,
      s * 0.8,
      0.4,
      0.95,
      [x, 0, z],
      R(1.3, 1.7),
    );
  }
  function blood(e, pw, sm) {
    const p = e.point,
      d = e.dir,
      n = e.normal,
      head = e.region === 'head',
      th = DEEP[e.region] ?? 0.15,
      ex = [p[0] + d[0] * th, p[1] + d[1] * th, p[2] + d[2] * th],
      big = Math.min(2.6, pw * (head ? 1.7 : 1)) * sm,
      limb = th < 0.15,
      through = pw > 0.55 || limb || head,
      o = through ? ex : p,
      w = through ? d : n;
    for (let i = 0; i < N(4 * sm); i++) {
      cone(a, n, 0.5);
      const v = R(0.6, 2.2);
      ps.add(1, p[0], p[1], p[2], a.x * v, a.y * v, a.z * v, R(0.14, 0.26), 0.02, R(0.07, 0.12), ...RED, 0.8, { drag: 7, grav: 1 });
    } // back spatter at the entry
    for (let i = 0; i < N(5 * big); i++) {
      cone(a, w, 0.22);
      const v = R(1.2, 4.2);
      ps.add(1, o[0], o[1], o[2], a.x * v, a.y * v, a.z * v, R(0.22, 0.46), R(0.03, 0.05), R(0.15, 0.3) * (0.7 + big * 0.3), ...RED, 0.62, {
        drag: 6,
        grav: 1.6,
      });
    } // mist that hangs for a moment
    for (let i = 0; i < N(13 * big); i++) {
      cone(a, w, 0.2);
      const v = R(2, 9);
      ps.add(1, o[0], o[1], o[2], a.x * v, a.y * v, a.z * v, R(0.15, 0.3), R(0.022, 0.038), R(0.07, 0.14) * (0.7 + big * 0.3), ...RED, 0.9, {
        drag: 8,
        grav: 2,
        len: 0.06,
      });
    } // streaks along the way out
    for (let i = 0; i < N(18 * big); i++) {
      cone(a, w, 0.26);
      const v = R(3, 11);
      ps.add(2, o[0], o[1], o[2], a.x * v, a.y * v, a.z * v, R(0.16, 0.4), R(0.004, 0.008), 0.003, 0.12, 0.0025, 0.002, 1, {
        grav: 9.8,
        drag: 3.5,
        len: 0.014,
      });
    }
    for (let i = 0; i < N(13 * big); i++) {
      const back = Math.random() < 0.22;
      cone(a, back ? n : w, back ? 0.7 : 0.38);
      const v = back ? R(0.6, 2.4) : R(1.4, 6.5);
      DROP(back ? p : o, a.x * v, a.y * v + R(0, 1.3), a.z * v, R(0.005, 0.013));
    }
    if (Math.random() < (sm < 1 ? 0.35 : 1)) spray(o, [w[0], w[1] - 0.06, w[2]], e.char, big, th);
    const v = e.char.view;
    if (v?.wound) {
      const s = clamp(0.6 + pw * 0.35, 0.7, 1.25) * (sm < 1 ? 0.62 : 1),
        base = head ? 0.075 : limb ? 0.08 : 0.108;
      v.wound(e.joint, p, d, { hole: R(0.0105, 0.013) * Math.min(1.1, s), size: base * s, run: (limb ? 0.32 : 0.4) * s * R(0.7, 1.2) });
      if (through && sm === 1 && (limb || head || e.region === 'pelvis' || pw > 0.8))
        v.wound(e.joint, ex, [-d[0], -d[1], -d[2]], {
          hole: R(0.016, 0.024) * Math.min(1.15, s),
          size: base * 1.35 * s,
          run: (limb ? 0.36 : 0.45) * s * R(0.8, 1.2),
        });
    }
    // remember where on the body it is, for everything that follows
    let B = wet.get(e.char);
    if (!B) wet.set(e.char, (B = { L: [], pool: null, still: 0, x: 0, z: 0, sx: 0, sz: 0, lost: 0 }));
    const j = S.J[e.joint] ?? S.J.chest,
      P = e.char.out.wp,
      W = e.char.out.wq;
    qi.set(-W[j * 4], -W[j * 4 + 1], -W[j * 4 + 2], W[j * 4 + 3]);
    const q0 = p,
      loc = a
        .set(q0[0] - P[j * 3], q0[1] - P[j * 3 + 1], q0[2] - P[j * 3 + 2])
        .applyQuaternion(qi)
        .toArray(),
      nl = a.set(n[0], n[1], n[2]).applyQuaternion(qi).toArray();
    B.L.push({
      j,
      p: loc,
      n: nl,
      r: clamp(0.55 * big, 0.25, 1.4),
      t: 0,
      d: 0,
      spurt: (head ? 1.6 : e.region === 'hand' || e.region === 'foot' ? 0.8 : R(2.2, 4.5)) * (sm < 1 ? 0.3 : 1),
      ph: R(0, 1),
    });
    if (B.L.length > 6) B.L.shift();
  }
  const at = (c, o, out, nn) => {
      const k = o.j;
      q.fromArray(c.out.wq, k * 4);
      a.set(o.p[0], o.p[1], o.p[2]).applyQuaternion(q);
      out[0] = a.x + c.out.wp[k * 3];
      out[1] = a.y + c.out.wp[k * 3 + 1];
      out[2] = a.z + c.out.wp[k * 3 + 2];
      if (nn) {
        a.set(o.n[0], o.n[1], o.n[2]).applyQuaternion(q);
        nn[0] = a.x;
        nn[1] = a.y;
        nn[2] = a.z;
      }
      return out;
    },
    wp = [0, 0, 0],
    wn = [0, 0, 0];
  /** every wounded man, every tick: spurts while the pressure is up, drips as he walks, a trail when he drags himself, a pool where he stops */
  function bleed(dt) {
    for (const [c, B] of wet) {
      if (!G.chars.includes(c)) {
        wet.delete(c);
        continue;
      }
      const dead = c.state === 'dead',
        rate = dead
          ? Math.max(0, 0.05 * (1 - (B.dead = (B.dead || 0) + dt) / 22))
          : Math.max(c.body?.bleed ?? 0, B.L.length && B.L[B.L.length - 1].t < 6 ? 0.006 : 0);
      if (rate <= 0.0008) {
        if (dead && B.dead > 30) wet.delete(c);
        continue;
      }
      const hx = c.out.wp[0],
        hz = c.out.wp[2],
        low = c.out.wp[1] < 0.55,
        vis = near(hx, 1, hz, 32);
      let cx = 0,
        cz = 0,
        cn = 0;
      const flow = clamp(rate / 0.03, 0.15, 1.6);
      for (const o of B.L) {
        o.t += dt;
        at(c, o, wp, wn);
        cx += wp[0] * o.r;
        cz += wp[2] * o.r;
        cn += o.r;
        if (!vis || (dead && B.dead > 2.5)) continue;
        if (o.t < o.spurt && !(dead && B.dead > 1.2)) {
          o.ph += dt * 1.9;
          const beat = o.ph % 1;
          if (beat < 0.3) {
            const k = (1 - o.t / o.spurt) * Math.sin((beat / 0.3) * 3.14) * o.r,
              m = N(2.4 * k + 0.4);
            if (Math.random() < 0.75)
              for (let i = 0; i < m; i++) {
                const v = R(0.7, 1.9) * Math.min(1.2, 0.5 + k);
                DROP(wp, wn[0] * v + R(-0.18, 0.18) + c.root.vx, wn[1] * v + R(0.1, 0.7), wn[2] * v + R(-0.18, 0.18) + c.root.vz, R(0.005, 0.01), 2);
              }
          }
        }
        o.d -= dt * flow * (0.5 + o.r);
        if (o.d <= 0 && wp[1] > 0.12) {
          o.d = R(0.12, 0.5);
          DROP(
            [wp[0] + wn[0] * 0.02 + R(-0.03, 0.03), wp[1] - 0.03, wp[2] + wn[2] * 0.02 + R(-0.03, 0.03)],
            c.root.vx * 0.5 + R(-0.12, 0.12),
            R(-0.3, 0),
            c.root.vz * 0.5 + R(-0.12, 0.12),
            R(0.0045, 0.008),
            2,
            1.3,
          );
        }
      }
      if (!cn) continue;
      cx /= cn;
      cz /= cn;
      const mv = Math.hypot(cx - B.x, cz - B.z);
      if ((low && !dead) || (dead && B.dead < 4)) {
        const L = Math.hypot(cx - B.sx, cz - B.sz);
        if (L > 0.24 && low) {
          if (L < 0.7)
            dc.put(
              13,
              (cx + B.sx) / 2,
              0,
              (cz + B.sz) / 2,
              0,
              1,
              0,
              R(0.2, 0.3) * (0.6 + flow * 0.3),
              0.5,
              0.85,
              [(cx - B.sx) / L, 0, (cz - B.sz) / L],
              (L * 1.12) / (0.25 * (0.6 + flow * 0.3)),
              null,
              1,
            );
          B.sx = cx;
          B.sz = cz;
        }
      } else {
        B.sx = cx;
        B.sz = cz;
      }
      if (mv > 0.3) {
        B.x = cx;
        B.z = cz;
        B.still = 0;
        B.pool = null;
        B.lost = 0;
      } else B.still += dt;
      B.lost += rate * dt;
      if (B.still > (dead || low ? 0.5 : 1.1) && B.lost > 0.006) {
        const s = Math.min(1.45, (low ? 2.15 : 1.4) * Math.sqrt(B.lost));
        if (!B.pool || !B.pool.on) {
          const h = G.world.raycast([cx, 0.9, cz], [0, -1, 0], 1.2, { humans: false, guns: false }),
            y = h && h.normal[1] > 0.9 && !(h.handle?.mass > 0) ? h.point[1] : 0;
          B.pool = dc.pool(cx + R(-0.05, 0.05), Math.max(0, y), cz + R(-0.05, 0.05), s, 0.7);
        } else if (s > B.pool.size) B.pool.size = s;
      }
    }
  }
  on('thud', e => {
    if (e.speed > 1.6 && e.point && near(...e.point, 25))
      for (let i = 0; i < N(clamp(e.speed * 1.3, 2, 7)); i++) {
        const t = R(0, TAU),
          v = R(0.3, 1.1) * Math.min(2, e.speed * 0.4);
        ps.add(
          0,
          e.point[0] + Math.cos(t) * 0.1,
          0.03,
          e.point[2] + Math.sin(t) * 0.1,
          Math.cos(t) * v,
          R(0.05, 0.35),
          Math.sin(t) * v,
          R(0.5, 1.1),
          0.04,
          R(0.14, 0.3),
          0.56,
          0.54,
          0.5,
          0.2,
          { drag: 3.5 },
        );
      }
  });
  // ── magazines fall for real ──
  const mags = [];
  function dropMag(h) {
    const g = h.gun,
      M = G.arsenal.model,
      data = M.ready(g.id);
    if (!data || !G.world.addBox || G.q.name === 'low') return;
    const o = M.magProp(data);
    if (!o) return;
    const mb = g.m.magBox,
      sz = [0, 1, 2].map(i => Math.max(0.02, mb[1][i] - mb[0][i])),
      c = [0, 1, 2].map(i => (mb[0][i] + mb[1][i]) / 2),
      pv = g.m.parts.mag;
    o.children[0].position.set(pv[0] - c[0], pv[1] - c[1], pv[2] - c[2]);
    q.fromArray(h.oq);
    a.set(...c).applyQuaternion(q);
    a.x += h.op[0];
    a.y += h.op[1] - 0.03;
    a.z += h.op[2];
    if (mags.length >= 6) {
      const m = mags.shift();
      G.world.removeHandle(m.h);
      m.o.removeFromParent();
    }
    G.scene.add(o);
    const k = G.world.addBox({ pos: [a.x, a.y, a.z], quat: [...h.oq], size: sz, mass: 0.35, friction: 0.7, surface: 'metal', mesh: o });
    b.set(R(-0.3, 0.3), -1.2, R(-0.3, 0.1)).applyQuaternion(q);
    try {
      k.rec.gun = false;
      G.world.setVel(k, [b.x + h.c.root.vx, b.y, b.z + h.c.root.vz], [R(-3, 3), R(-3, 3), R(-3, 3)]);
    } catch {}
    mags.push({ h: k, o });
  }
  const smokeT = new Map();
  const mz = [0, 0, 0];
  return {
    particles: ps,
    decals: dc,
    casings: cs,
    clear() {
      ps.live.fill(0);
      dc.mesh.instanceMatrix.array.fill(0);
      dc.mesh.instanceMatrix.needsUpdate = true;
      for (const k of dc.ring) k[2] = k[0];
      for (const g of dc.grow) g.on = false;
      dc.grow.length = dc.stuck.length = 0;
      wet.clear();
    },
    update(dt) {
      if (lit > 0) {
        lit -= dt || 0.016;
        if (lit <= 0) light.intensity = 0;
        else light.intensity *= 0.72;
      }
      if (dt > 0) {
        for (const c of G.chars) {
          const h = c.hold;
          if (!h || !h.heat) continue;
          h.heat = Math.max(0, h.heat - dt * 0.55);
          if (h.heat > 0.5 && h.gun && h.since > 0.12 && near(h.op[0], h.op[1], h.op[2], 14)) {
            h.wisp = (h.wisp || 0) - dt;
            if (h.wisp <= 0) {
              h.wisp = 0.05 / (0.4 + 0.6 * Q);
              h.muzzle(mz);
              ps.add(
                0,
                mz[0],
                mz[1],
                mz[2],
                R(-0.03, 0.03),
                R(0.18, 0.34),
                R(-0.03, 0.03),
                R(0.7, 1.5),
                0.008,
                R(0.04, 0.09),
                0.72,
                0.72,
                0.72,
                0.07 * Math.min(2, h.heat),
                { drag: 0.6, grav: -0.15 },
              );
            }
          }
        }
        bleed(dt);
      }
      ps.update(dt, land);
      dc.update(dt);
      cs.update(dt);
    },
  };
}
