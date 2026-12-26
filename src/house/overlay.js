// Soft contact shadows under furniture, bomb-site floor markings, lamp halos and living fire: three small merged meshes.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { litMaterial, glowMaterial, U } from '../core/materials.js';
const quadGeo = n => {
  const g = new THREE.BufferGeometry(),
    a = (k, s) => {
      g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 4 * s), s));
      return g.attributes[k];
    },
    r = { g, p: a('position', 3), n: a('normal', 3), uv: a('uv', 2), d: a('dat', 4) },
    ix = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++)
    ix.set(
      [0, 1, 2, 0, 2, 3].map(v => v + i * 4),
      i * 6,
    );
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return r;
};
const CC = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
export const siteMarks = { value: 1 }; // the painted squares where a charge goes: not in a rescue
/** halos: lamps that are not in the layout (street lamps) */
export function buildOverlays(layout, { halos = [], crisp = false } = {}) {
  // ── decals on the floor
  const D = [],
    skip =
      /rug|art|sign|skirt|door|curtains|lamp|chandelier|strip|bulb|cage|sconce|hood|wallcab|pegboard|mirror|wallclock|coats|towels|railing|trimrun|gable|barge|pipe|shutters|flowerbox|lights|hedge|fence|utensils|potrack|opener|mobile|plane|screen/;
  layout.props.forEach(p => {
    if (skip.test(p.type)) return;
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    let x0 = 9,
      x1 = -9,
      z0 = 9,
      z1 = -9,
      low = false,
      tall = 0;
    for (const q of p.parts) {
      const b = q.p[1] - q.s[1] / 2;
      if (b > 0.55) continue;
      if (b < 0.06) low = true;
      x0 = Math.min(x0, q.p[0] - q.s[0] / 2);
      x1 = Math.max(x1, q.p[0] + q.s[0] / 2);
      z0 = Math.min(z0, q.p[2] - q.s[2] / 2);
      z1 = Math.max(z1, q.p[2] + q.s[2] / 2);
      tall = Math.max(tall, q.p[1] + q.s[1] / 2);
    }
    if (!low || x1 - x0 < 0.12) return;
    const m = 0.13,
      mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2,
      hx = (x1 - x0) / 2 + m,
      hz = (z1 - z0) / 2 + m;
    D.push({
      x: p.pos[0] + c * mx + s * mz,
      y: p.pos[1] + 0.021,
      z: p.pos[2] - s * mx + c * mz,
      hx,
      hz,
      yaw: p.yaw,
      kind: 0,
      a: Math.min(0.62, 0.3 + tall * 0.35),
      prop: p.id,
    });
  });
  for (const st of layout.sites)
    st.plant.forEach((q, i) => D.push({ x: q[0], y: q[1] + 0.024, z: q[2], hx: 0.85, hz: 0.85, yaw: 0, kind: 1 + i, a: 1 }));
  const d = quadGeo(D.length);
  D.forEach((q, i) => {
    const c = Math.cos(q.yaw),
      s = Math.sin(q.yaw);
    CC.forEach(([a, b], k) => {
      const v = i * 4 + k,
        x = a * q.hx,
        z = -b * q.hz;
      d.p.setXYZ(v, q.x + c * x + s * z, q.y, q.z - s * x + c * z);
      d.n.setXYZ(v, 0, 1, 0);
      d.uv.setXY(v, a * q.hx, b * q.hz);
      d.d.setXYZW(v, q.hx, q.hz, q.kind, q.a);
    });
  });
  const dm = litMaterial({
    transparent: true,
    depthWrite: false,
    noSpec: true,
    gloss: 0,
    vertHead: 'attribute vec4 dat; flat varying vec4 vD;',
    vertBody: 'vD=dat;',
    uniforms: { uMarks: siteMarks },
    fragHead: 'flat varying vec4 vD; uniform float uMarks; float seg(vec2 p, vec2 a, vec2 b){ vec2 q=abs(p-(a+b)*.5)-abs(a-b)*.5; return max(q.x,q.y); }',
    fragAlbedo: `{ vec2 p=vUv; if(vD.z<.5){ vec2 q=(vD.xy-abs(p))/.2; float s=clamp(q.x,0.,1.)*clamp(q.y,0.,1.); s=s*s*(3.-2.*s); alb=vec4(0.,0.,0.,s*vD.w); } else { if(uMarks<.5) discard; ${crisp ? '' : 'p=floor(p*32.)/32.+.0156;'} vec2 a=abs(p); float m=max(a.x,a.y), n=min(a.x,a.y); float t=(m>.76&&m<.83&&n>.38)?1.:0.; float L=1.; if(vD.z<1.5){ L=min(L,seg(p,vec2(-.17,-.22),vec2(-.17,.16))); L=min(L,seg(p,vec2(.17,-.22),vec2(.17,.16))); L=min(L,seg(p,vec2(-.1,.22),vec2(.1,.22))); L=min(L,seg(p,vec2(-.17,.0),vec2(.17,.0))); } else { L=min(L,seg(p,vec2(-.17,-.22),vec2(-.17,.22))); L=min(L,seg(p,vec2(-.17,.22),vec2(.1,.22))); L=min(L,seg(p,vec2(-.17,.0),vec2(.1,.0))); L=min(L,seg(p,vec2(-.17,-.22),vec2(.1,-.22))); L=min(L,seg(p,vec2(.17,.07),vec2(.17,.15))); L=min(L,seg(p,vec2(.17,-.15),vec2(.17,-.07))); }
      if(L<.04) t=1.; float w=${crisp ? '.5+.5*sin(p.x*31.+3.*sin(p.y*23.))*sin(p.y*37.+2.*sin(p.x*19.)); w=smoothstep(.0,.3,w)*.93+.07' : 'fract(sin(dot(floor(p*32.),vec2(12.9,78.2)))*43758.5)'}; alb=vec4(mod(floor((p.x+p.y)*7.),2.)<1.&&m>.7?vec3(.045,.043,.05):vec3(.86,.56,.09),t*(w<.07?.35:.92)); emis+=.12*t; } if(alb.a<.01) discard; }`,
  });
  dm.polygonOffset = true;
  dm.polygonOffsetFactor = -2;
  dm.polygonOffsetUnits = -2;
  const dMesh = new THREE.Mesh(d.g, dm);
  dMesh.renderOrder = 20;
  const setA = (i, a) => {
    for (let k = 0; k < 4; k++) d.d.array[(i * 4 + k) * 4 + 3] = a;
    if (D[i].kind && a === 0) for (let k = 0; k < 4; k++) d.p.array[(i * 4 + k) * 3 + 1] = -60;
    d.d.needsUpdate = d.p.needsUpdate = true;
  };
  // ── halos around lamps, flames in the hearth, the TV
  const H = [];
  for (const l of layout.lamps) {
    if (/l_fire|l_arcade|l_tv|l_boiler$/.test(l.id)) continue;
    const pr = layout.props.find(p => p.id === l.prop),
      part = pr?.parts.find(q => q.lamp === l.id);
    let pos = l.pos;
    if (part) {
      const c = Math.cos(pr.yaw),
        s = Math.sin(pr.yaw);
      pos = [pr.pos[0] + c * part.p[0] + s * part.p[2], pr.pos[1] + part.p[1], pr.pos[2] - s * part.p[0] + c * part.p[2]];
    }
    const strip = pr?.type === 'strip';
    H.push({ id: l.id, pos, r: strip ? 0.85 : 0.5 + l.power * 0.16, c: l.color, k: strip ? 0.09 : 0.15, lid: pr && pos[1] > pr.pos[1] - 0.06 && pr.type === 'spot' ? 1 : 0 });
  }
  H.push(...halos);
  const F = [];
  {
    const f = layout.props.find(p => p.type === 'fireplace');
    if (f)
      for (let i = 0; i < 5; i++) {
        const lx = -0.2 + i * 0.1,
          lz = 0.2 + (i & 1) * 0.06;
        F.push({ pos: [f.pos[0] + lz, f.pos[1] + 0.14, f.pos[2] - lx], w: 0.17, h: 0.36 + (i % 3) * 0.08, s: i * 1.7 });
      }
  }
  for (const f of layout.props.filter(p => p.type === 'firepit'))
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        q = 0.105 * Math.sqrt(i);
      F.push({ pos: [f.pos[0] + Math.cos(a) * q, f.pos[1] + 0.44, f.pos[2] + Math.sin(a) * q], w: 0.17, h: 0.86 - q * 1.1 + (i % 3) * 0.08, s: i * 1.7, k: 2 });
    }
  const n = H.length + F.length,
    h = quadGeo(n);
  H.forEach((q, i) =>
    CC.forEach(([a, b], k) => {
      const v = i * 4 + k;
      h.p.setXYZ(v, ...q.pos);
      h.n.setXYZ(v, q.r, q.k, q.lid ? 0.25 : 0); // 0.25: let into a ceiling, the glow must not be cut off by it
      h.uv.setXY(v, a, b);
      h.d.setXYZW(v, ...q.c, 1);
    }),
  );
  F.forEach((q, j) =>
    CC.forEach(([a, b], k) => {
      const v = (H.length + j) * 4 + k;
      h.p.setXYZ(v, ...q.pos);
      h.n.setXYZ(v, q.w, q.h, q.k || 1); // 2: a fire in the open, soft
      h.uv.setXY(v, a, b);
      h.d.setXYZW(v, q.s, 0, 0, 1);
    }),
  );
  const hm = glowMaterial({
    vertexShader: `attribute vec4 dat; varying vec2 vUv; varying vec4 vD; varying vec3 vI; varying vec3 vW; varying float vL; void main(){ vUv=uv; vD=dat; vI=normal; vL=position.y+.03; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), p=position; if(normal.z<.5){ vec3 F=normalize(cameraPosition-position); p+=(R*uv.x+Up*uv.y)*normal.x+F*.12; } else p+=R*uv.x*normal.x+vec3(0.,1.,0.)*(uv.y*.5+.5)*normal.y; if(dat.w<.5) p=vec3(0.,-80.,0.); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vD; varying vec3 vI; varying vec3 vW; varying float vL; uniform float uTime; float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){ if(vI.z<.5){ float r=1.-min(1.,length(vUv)); if(vI.z>.1) r*=smoothstep(.015,.34,vL-vW.y); gl_FragColor=vec4(vD.rgb*r*r*vI.y*(1.+r),1.); } else if(vI.z>1.5){ vec2 p=vec2(vUv.x,vUv.y*.5+.5); float t=uTime*1.5, sw=(ns(vec2(p.y*1.8-t*1.7,vD.x*3.1))-.5)*.8*p.y; float n=ns(vec2(p.x*2.2+vD.x*7.,p.y*3.-t*2.4))*.62+ns(vec2(p.x*5.+vD.x,p.y*7.-t*4.6))*.38;
          float w=(1.-abs(p.x-sw)*mix(1.15,2.6,p.y)); float b=w*1.05-p.y*(.55+.75*n)-.12*(1.-smoothstep(0.,.12,p.y))+(n-.5)*.75; float a=smoothstep(.02,.42,b)*smoothstep(1.,.78,p.y); vec3 c=mix(vec3(.85,.10,.012),vec3(1.,.36,.05),smoothstep(.1,.45,b)); c=mix(c,vec3(1.,.74,.30),smoothstep(.4,.95,b)); gl_FragColor=vec4(c*a*.42,1.); }
        else { vec2 p=vec2(vUv.x*.5+.5,vUv.y*.5+.5); p=floor(p*vec2(11.,24.))/vec2(11.,24.); float t=floor(uTime*12.)/12.; float n=ns(vec2(p.x*4.+vD.x*7.,p.y*5.-t*3.2+vD.x)); float b=(1.-abs(p.x-.5)*2.)*1.25-p.y*1.1+(n-.5)*1.1; if(b<.12) discard; vec3 c=b<.35?vec3(.62,.13,.03):b<.6?vec3(.95,.38,.07):b<.85?vec3(1.,.66,.2):vec3(1.,.9,.55); gl_FragColor=vec4(c*.9,1.); } }`,
  });
  const hMesh = new THREE.Mesh(h.g, hm);
  hMesh.renderOrder = 60;
  const state = new Map();
  const setH = (i, on) => {
    for (let k = 0; k < 4; k++) h.d.array[(i * 4 + k) * 4 + 3] = on ? 1 : 0;
    h.d.needsUpdate = true;
  };
  for (const m of [dMesh, hMesh]) m.frustumCulled = false;
  // hearth and TV cast a moving light nearby; both use the short-light pool at low priority so gun flashes always win
  const L = id => G.light?.lamps?.find?.(l => l.id === id),
    src = [
      { id: 'l_fire', c: [1.15, 0.42, 0.12], r: 4.2, f: t => 0.75 + 0.2 * Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.12 * Math.sin(t * 23) },
      { id: 'l_tv', c: [0.28, 0.42, 0.62], r: 3.4, f: t => 0.55 + 0.45 * Math.abs(Math.sin(Math.floor(t * 1.6) * 12.99)) },
    ]
      .map(s => ({ ...s, l: null, p: layout.lamps.find(l => l.id === s.id)?.pos }))
      .filter(s => s.p);
  const recheck = [];
  const o = new THREE.Vector3(),
    dn = new THREE.Vector3(0, -1, 0);
  return {
    meshes: [dMesh, hMesh],
    decals: D.length,
    halos: H.length,
    changed(e) {
      D.forEach((q, i) => {
        if (q.off || q.queued) return;
        if (
          q.x > e.min[0] - q.hx - 0.3 &&
          q.x < e.max[0] + q.hx + 0.3 &&
          q.z > e.min[2] - q.hz - 0.3 &&
          q.z < e.max[2] + q.hz + 0.3 &&
          q.y > e.min[1] - 0.6 &&
          q.y < e.max[1] + 0.6
        ) {
          q.queued = true;
          recheck.push(i);
        }
      });
    },
    update() {
      for (let n2 = 0; recheck.length && n2 < 3; n2++) {
        const i = recheck.pop(),
          q = D[i],
          W = G.world?.parts;
        q.queued = false;
        let dead = false;
        if (q.prop && W?.props) {
          const p = (q.pp ||= W.props.find(p => p.id === q.prop));
          if (p && p.alive < p.count * 0.5) dead = true;
        }
        if (!dead) {
          let ok = 0;
          for (const [a, b] of [
            [0, 0],
            [0.6, 0.6],
            [-0.6, 0.6],
            [0.6, -0.6],
            [-0.6, -0.6],
          ]) {
            o.set(q.x + a * q.hx, q.y + 0.25, q.z + b * q.hz);
            const hit = G.world.raycast(o, dn, 0.4, { ignoreProps: true });
            if (hit) ok++;
          }
          if (ok < 4) dead = true;
        }
        if (dead) {
          q.off = true;
          setA(i, 0);
        }
      }
      if (G.frame % 6 === 0)
        for (let i = 0; i < H.length; i++)
          if (H[i].id) {
            const on = L(H[i].id)?.on !== false;
            if (state.get(i) !== on) {
              state.set(i, on);
              setH(i, on);
            }
          }
      const c = G.camera.position;
      for (const s of src) {
        const near = (c.x - s.p[0]) ** 2 + (c.y - s.p[1]) ** 2 + (c.z - s.p[2]) ** 2 < 49 && L(s.id)?.on !== false;
        if (near && !s.l) s.l = G.lights.flash({ x: s.p[0] + (s.id === 'l_fire' ? 0.25 : 0), y: s.p[1], z: s.p[2] }, [0, 0, 0], s.r, Infinity, 0.02);
        else if (!near && s.l) {
          G.lights.remove(s.l);
          s.l = null;
        }
        if (s.l) {
          const f = s.f(G.time);
          s.l.c[0] = s.c[0] * f;
          s.l.c[1] = s.c[1] * f;
          s.l.c[2] = s.c[2] * f;
        }
      }
      if (state.fire !== (L('l_fire')?.on !== false)) {
        state.fire = !state.fire;
        if (state.fire === undefined) state.fire = true;
        for (let i = 0; i < F.length; i++) setH(H.length + i, L('l_fire')?.on !== false);
        state.fire = L('l_fire')?.on !== false;
      }
    },
    reset() {
      D.forEach((q, i) => {
        if (q.off) {
          q.off = false;
          setA(i, q.a);
          if (q.kind) for (let k = 0; k < 4; k++) d.p.array[(i * 4 + k) * 3 + 1] = q.y;
        }
        q.queued = false;
      });
      recheck.length = 0;
      state.clear();
      state.fire = undefined;
      for (const s of src)
        if (s.l) {
          G.lights.remove(s.l);
          s.l = null;
        }
    },
  };
}
