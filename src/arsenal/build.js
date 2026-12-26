// Turns a spec into geometry. The whole gun is ONE draw call: moving parts are bones addressed by a per-vertex index.
import * as THREE from 'three';
import { litMaterial } from '../core/materials.js';
import { geo, loadFamily } from './assets.js';
import { place, stats, key } from './rules.js';
import { FINISHES, FAMILIES } from './data.js';
import { GLASS_GLSL } from './glass.js';
import { EXTRA } from './families/index.js';
import { FAR, LITE, FULL, PBR_VH, PBR_VB, PBR_VB1, PBR_FH, PBR_FA, PBR_FB, PBR_FL } from './pbr.js';
import { loadFull } from './assets.js';
export const MAXB = 14;
const V3 = THREE.Vector3,
  M4 = THREE.Matrix4,
  FURN = /Grip|Stock|Handguard|Forend|Foregrip|Pump|Buttpad|Mag_|CheekPad|_Ammo_|Chassis/,
  ACC = /Optic|Magnif|Piggy|RailAcc|Light|Rangefinder|Sight|Laser|MRDS/;
// ---- shader pieces: bones, finish painting, see-through optics, switchable emitters
const VH = `attribute vec4 aux; uniform mat4 uB[${MAXB}]; varying vec3 vR; varying vec4 vA;`;
const VB = `vA = aux; vR = position; mat4 bm = uB[int(aux.x+.5)]; transformed = (bm*vec4(position,1.)).xyz; objNormal = mat3(bm)*normal;`,
  VB1 = `vA = aux; vR = position;`;
export const LENS_HEAD = `uniform vec3 uLensC,uLensN,uLensU; uniform vec4 uLensR; uniform float uLensD;`,
  LENS_CLIP = `if(uLensR.w > .5){ vec3 rd = vW-cameraPosition; float dn = dot(rd,uLensN); if(dn>0.){ float dc = dot(uLensC-cameraPosition,uLensN), tl = dc/dn; if(tl>0. && tl<1.003 && dn-dc<uLensD){ vec3 q = cameraPosition+rd*tl-uLensC; vec3 lv = cross(uLensN,uLensU); vec2 e = vec2(dot(q,lv),dot(q,uLensU))/uLensR.xy; float o = uLensR.z>.5 ? max(abs(e.x),abs(e.y)) : length(e); if(o<1.) discard; } } }`;
export const lensUniforms = () => ({
  uLensC: { value: new V3() },
  uLensN: { value: new V3(0, 0, -1) },
  uLensU: { value: new V3(0, 1, 0) },
  uLensR: { value: new THREE.Vector4(0.01, 0.01, 0, 0) },
  uLensD: { value: 9 },
});
const FH = `${LENS_HEAD} ${GLASS_GLSL} varying vec3 vR; varying vec4 vA; uniform vec4 uFin; uniform vec3 uC0,uC1,uC2,uC3; uniform vec2 uGlow; uniform float uLum, uVm; uniform vec3 uFade;
float bay(vec2 p){ p=mod(floor(p),4.); vec2 q=mod(p,2.), r=floor(p*.5); return (mod(q.x+q.y,2.)*2.+q.y+.25*(mod(r.x+r.y,2.)*2.+r.y)+.125)/4.; }
float h3(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const FA = pbr => `{
  int cl = int(vA.y+.5); int fl = int(vA.w+.5); gloss = vA.z*.0021;
  ${LENS_CLIP}
  if(uFade.z>0.){ float df=length(vW-cameraPosition), a=1.-uFade.z*(1.-smoothstep(uFade.x,uFade.y,df)); if(a<.999 && bay(gl_FragCoord.xy)>=a) discard; }
  ${pbr ? PBR_FA : 'alb.rgb = max(alb.rgb, vec3(.011,.0115,.013)); // no part is a hole in the picture'}
  if(cl==1) alb.rgb = mix(vec3(dot(alb.rgb,vec3(.3,.6,.1))), alb.rgb, .80)*.70;
  if(cl==2){ if(alb.a<.5) alb = vec4(.006,.0075,.010,1.); /* a pane without paint is dark inside, not a hole */ else alb.rgb = mix(alb.rgb, vec3(.02,.05,.07), .6); gloss = .9; }
  else if(cl==3){ emis = uGlow.x*4.+.12; } else if(cl==4){ emis = uGlow.y*5.+.05; } else if(cl==5) emis = .7;
  else if(cl==0 && uFin.x>.5 && ${pbr ? 'uLums[int(vLy+.5)] > 0. && fl<3' : 'fl<2'}){
    float L = dot(alb.rgb, vec3(.2126,.7152,.0722)), warm = ${pbr ? '0.' : 'step(alb.b*2.1+.004, max(alb.r,alb.g))'}; vec3 T;
    if(uFin.y<.5) T = fl==1 ? uC1 : uC0;
    else { vec3 g = ${pbr ? 'vR' : 'floor(vR/.00508)*.00508'}; float s = uFin.y; g.x = abs(g.x)*.6; 
      if(s<1.5){ float a=vn(g*vec3(28.,34.,19.)+7.), b=vn(g*vec3(30.,36.,22.)+31.), c=vn(g*vec3(40.,60.,26.)+61.); T = a>.58?uC1:uC0; if(b>.62) T=uC2; if(c>.72) T=uC3; }
      else if(s<2.5){ vec3 k = floor(vR/.0102); vec3 k2 = floor(vR/.0204); float a=h3(k2+3.)*.55+h3(k+9.)*.45, b=h3(k2+17.)*.6+h3(k+5.)*.4; T = a>.56?uC1:uC0; if(b>.63) T=uC2; if(b<.27) T=uC3; }
      else if(s<3.5){ float w = vn(g*vec3(8.,14.,12.))*7.; float a = sin(g.z*95.+g.y*60.+w*1.6)+.35*vn(g*90.); T = a>.62?uC1:(a>.38?uC2:uC0); if(a<-.93) T=uC3; }
      else if(s<4.5){ vec2 p = g.zy*vec2(16.,20.); vec2 c = floor(p), f = fract(p); float t = f.x+f.y>1.?1.:0.; float a = h3(vec3(c,t)); T = a<.34?uC0:a<.6?uC1:a<.82?uC2:uC3; }
      else if(s<5.5){ float a=vn(g*vec3(20.,24.,16.)+3.), c=vn(g*70.+9.); T = a>.6?uC2:uC0; if(a>.36&&a<.42&&c>.3) T=uC3; if(a<.33) T=uC1; }
      else { float a = vn(g*vec3(9.,12.,9.)+2.)*9.; float f = fract(a); T = mix(uC0,uC3,step(.5,fract(a*.5))); if(f<.16) T=uC1; if(a<2.6) T=uC2; } }
    ${pbr ? 'float k = L/uLums[int(vLy+.5)]; paint = 1.-.85*smoothstep(2.6,5.,k)*gMetal; alb.rgb = mix(alb.rgb, T*.72*clamp(.45+.55*k,.3,1.5), paint);' : `float k = L/uLum; vec3 r = T*.70*(k<1.? .22+.78*k : min(1.+(k-1.)*.30, 1.65)); alb.rgb = mix(r, alb.rgb, warm); if(uFin.w>.5 && fl==0){ gloss = max(gloss,uFin.z); } else gloss = max(gloss, uFin.z*.6);`}
  }
  ${pbr ? PBR_FB : ''}
  if(${pbr ? 'false' : 'gloss>.6 && uFin.w>.5 && fl==0 && cl==0 && uFin.x>.5'}){ alb.rgb *= .75+.7*pow(.5+.5*n.y,2.); }
  ${pbr ? '' : `if(cl!=2 && cl!=3 && cl!=4){ float fr = 1.-max(dot(n,normalize(cameraPosition-vW)),0.); alb.rgb = alb.rgb*(1.+.75*uVm) + vec3(.80,.90,1.)*uVm*(.010 + .055*fr*fr + .030*max(n.y,0.)); }`}
}`;
const BC = new THREE.Color();
export function gunMaterial(f, fam, finish, bones, world = false, fine = LITE) {
  const F = FINISHES.find(x => x.id === finish) || FINISHES[0],
    c = i => {
      const h = F.c ? F.c[i] : i === 1 ? F.b : F.a;
      BC.set(h || '#444');
      return new V3(BC.r, BC.g, BC.b);
    };
  const u = {
    uFin: { value: new THREE.Vector4(F.a || F.c ? 1 : 0, F.pat || 0, F.gloss ?? 0.15, F.metal ? 1 : 0) },
    uC0: { value: c(0) },
    uC1: { value: c(1) },
    uC2: { value: c(2) },
    uC3: { value: c(3) },
    uGlow: { value: new THREE.Vector2(0, 0) },
    ...lensUniforms(),
    uVm: { value: bones && !world ? 1 : 0.35 },
    uFade: { value: new V3(0, 0, 0) },
    uLum: { value: Math.max(0.012, fam.lum) },
  };
  if (bones) u.uB = { value: bones };
  const pbr = !!fam.pbr;
  if (pbr) {
    const s = fine === FULL && fam.full ? fam.full : fam;
    u.uGA = { value: s.a };
    u.uGB = { value: s.b };
    u.uEnv = { value: 0.5 };
    u.uLums = { value: Float32Array.from({ length: 8 }, (_, i) => (fam.paint[i] ? fam.lums[i] : -1)) };
  }
  return litMaterial({
    map: pbr ? undefined : fam.tex,
    alphaTest: pbr ? undefined : 0.5,
    gloss: 0.3,
    uniforms: u,
    vertHead: (bones ? VH : `attribute vec4 aux; varying vec3 vR; varying vec4 vA;`) + (pbr ? PBR_VH : ''),
    vertBody: (bones ? VB : VB1) + (pbr ? (bones ? PBR_VB : PBR_VB1) : ''),
    fragHead: FH + (pbr ? PBR_FH : ''),
    fragAlbedo: FA(pbr),
    // the shine of a lens. It bulges: across the bore by where the point is, and a little up and down
    fragLight: `if(int(vA.y+.5)==2){ vec3 sd = normalize(cross(n, vec3(0.,1.,.001))), q = sd*clamp(vR.x*38.,-1.,1.); c += coating(vW, -V, normalize(n+q*.42), normalize(n-q*.3), abs(vR.x)*45.); }` + (pbr ? PBR_FL : ''),
  });
}
const tv = new V3(),
  nm = new THREE.Matrix3(),
  m1 = new M4(),
  m2 = new M4();
const PARTBONE = { mag: 'mag', slide: 'slide', lever: 'lever', cylinder: 'cylinder' };
/* Assemble placed parts. Returns {pos,nor,uv,aux,idx, bones:[{n,p,o}], hands, marks} in source gun space. */
function assemble(spec, lod, cut = lod, fine = LITE) {
  // cut: only the big triangles of every part (they come first in the index)
  const f = spec.family,
    P = place(spec),
    D = FAMILIES[f],
    bones = [{ n: 'root', p: -1, o: new V3() }],
    map = [];
  let nv = 0,
    ni = 0;
  const bone = (n, p, o) => {
    let k = n,
      i = 2;
    while (bones.some(b => b.n === k)) k = n + i++;
    bones.push({ n: k, p, o });
    return bones.length - 1;
  };
  for (const p of P.list) {
    const G = p.r.g,
      par = p.par < 0 ? 0 : (map[p.par][p.pg] ?? map[p.par][0]);
    let base = par;
    const o = new V3().setFromMatrixPosition(p.M);
    if (lod === 0) {
      const pb =
        p.slot === 'handguard' && D.action === 'pump'
          ? 'pump'
          : p.slot === 'bolt'
            ? 'bolt'
            : p.slot === 'mag' && (f === 'pump' || D.tube)
              ? null
              : p.slot === 'barrel' && f === 'breakaction'
                ? 'barrels'
                : p.slot === 'barrel' && D.action === 'slide'
                  ? 'barrel'
                  : PARTBONE[p.slot];
      if (pb && bones.length < MAXB) base = bone(pb, par, o.clone());
    }
    const L = [base];
    if (G && lod === 0)
      for (let i = 1; i < G.length; i++)
        L[i] =
          bones.length < MAXB
            ? bone(G[i].n === 'lever' && p.slot === 'lever' ? 'leverpivot' : G[i].n, L[Math.max(0, G[i].p)], new V3(...G[i].o).applyMatrix4(p.M))
            : base;
    else if (G) for (let i = 1; i < G.length; i++) L[i] = base;
    map.push(L);
    p.bones = L;
    p.g = geo(f, p.id, fine);
    if (!cut) nv += p.g.n;
  }
  if (cut) {
    for (const p of P.list) {
      const g = p.g,
        m = (p.map1 = new Int32Array(g.n).fill(-1));
      let c = 0;
      for (let i = 0; i < g.big; i++) {
        const v = g.idx[i];
        if (m[v] < 0) m[v] = c++;
      }
      p.n1 = c;
      nv += c;
      ni += g.big;
    }
  } else for (const p of P.list) ni += p.g.idx.length;
  const pos = new Float32Array(nv * 3),
    pbr = fam(f).pbr,
    nor = pbr ? new Int16Array(nv * 3) : new Int8Array(nv * 3),
    tan = pbr ? new Int8Array(nv * 4) : null,
    uv = new Float32Array(nv * 2),
    aux = new Uint8Array(nv * 4),
    idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v0 = 0,
    i0 = 0;
  const h = fam(f);
  for (const p of P.list) {
    const g = p.g,
      e = p.M.elements,
      fl = p.r.bare ? 3 : ACC.test(p.id) ? 2 : FURN.test(p.id) ? 1 : 0;
    nm.setFromMatrix4(p.M);
    for (let i = 0; i < g.n; i++) {
      const j = cut ? p.map1[i] : i;
      if (j < 0) continue;
      const w = v0 + j,
        x = g.pos[i * 3],
        y = g.pos[i * 3 + 1],
        z = g.pos[i * 3 + 2];
      pos[w * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      pos[w * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[w * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = g.nor[i * 3],
        b = g.nor[i * 3 + 1],
        c = g.nor[i * 3 + 2];
      nor[w * 3] = e[0] * a + e[4] * b + e[8] * c;
      nor[w * 3 + 1] = e[1] * a + e[5] * b + e[9] * c;
      nor[w * 3 + 2] = e[2] * a + e[6] * b + e[10] * c;
      if (tan) {
        const a = g.tan[i * 4],
          b = g.tan[i * 4 + 1],
          c = g.tan[i * 4 + 2];
        tan[w * 4] = e[0] * a + e[4] * b + e[8] * c;
        tan[w * 4 + 1] = e[1] * a + e[5] * b + e[9] * c;
        tan[w * 4 + 2] = e[2] * a + e[6] * b + e[10] * c;
        tan[w * 4 + 3] = g.tan[i * 4 + 3];
      }
      uv[w * 2] = g.uv[i * 2] / h.aw;
      uv[w * 2 + 1] = g.uv[i * 2 + 1] / h.ah;
      aux[w * 4] = lod ? 0 : (p.bones[g.grp[i]] ?? p.bones[0]);
      aux[w * 4 + 1] = g.cls[i];
      aux[w * 4 + 2] = g.gl[i];
      aux[w * 4 + 3] = fl;
    }
    const n = cut ? g.big : g.idx.length;
    for (let i = 0; i < n; i++) idx[i0 + i] = v0 + (cut ? p.map1[g.idx[i]] : g.idx[i]);
    p.v0 = v0;
    v0 += cut ? p.n1 : g.n;
    i0 += n;
  }
  return { f, P, bones, pos, nor, tan, uv, aux, idx, fine };
}
let FAMS = {};
const fam = f => FAMS[f];
function hands(A) {
  // last provider wins: foregrip > handguard > receiver
  const R = { r: null, l: null };
  for (const p of A.P.list)
    for (const h of p.r.h || []) {
      const k = h.r === 'primary' ? 'r' : 'l';
      const e = {
        s: h.s,
        M: p.M.clone().multiply(m1.compose(tv.set(...h.p), new THREE.Quaternion(...h.q), new V3(1, 1, 1))),
        bone: p.bones[h.g] ?? 0,
        part: p.id,
      };
      const pr = x =>
        /Foregrip|Launcher|Underbarrel/.test(x)
          ? 5
          : /Chassis/.test(x)
            ? 4
            : /Handguard|Pump|Forend|Barrel/.test(x)
              ? 3
              : /Grip|Stock/.test(x)
                ? 4
                : /Base/.test(x)
                  ? 1
                  : 2;
      if (!R[k] || pr(e.part) >= pr(R[k].part)) R[k] = e;
    }
  return R;
}
// eye line of whatever this build aims with
const spec_ = A => A.f;
const ap = (p, v) => new V3(...v).applyMatrix4(p.M);
function sightOf(A, st) {
  const L = A.P.list,
    S = { zoom: st.zoom, kind: st.sight };
  let o = L.find(p => p.slot === 'optic'),
    mg = L.find(p => p.slot === 'magnifier');
  if (o?.r.l) {
    const all = o.r.l.filter(l => !/ps_md_|pd_|nv_ir|lrf/.test(l[0])),
      rear = all.filter(l => /rear/.test(l[0]))[0] || all[0],
      front = all.filter(l => !/rear/.test(l[0]))[0] || rear;
    S.pos = ap(o, rear[1]);
    S.front = ap(o, front[1]);
    S.r = [rear[2][0] / 2, rear[2][1] / 2];
    S.fr = [front[2][0] / 2, front[2][1] / 2];
    S.rect = /hs_glass|md_lens|ed_lens/.test(rear[0]);
    S.slot = 'optic';
    S.bone = o.bones[0];
    if (/Holo/.test(o.id)) {
      S.r = [0.0155, 0.0118];
    }
    if (/Mini_Dot/.test(o.id)) S.pos.z = Math.max(S.pos.z, S.front.z);
    if (!S.rect) S.pos.z += /Red_Dot|Dovetail/.test(o.id) ? 0.0062 : 0.0012;
    if (mg && /dot|holo/.test(st.sight)) {
      const m = mg.r.l.find(l => /rear/.test(l[0])),
        c = ap(mg, m[1]);
      S.pos.set(S.pos.x, S.pos.y, c.z);
      S.r = [m[2][0] / 2, m[2][1] / 2];
      S.rect = false;
      S.mag = true;
    }
    S.dir = new V3(0, 0, -1);
    S.len = S.pos.distanceTo(S.front);
    return S;
  }
  let fr = null,
    re = null,
    k = 'open',
    rb = 0;
  const top = (() => {
    let y = -1;
    for (const p of L) if (p.slot === 'base') y = Math.max(y, p.r.b[4]);
    return y;
  })();
  for (const p of L) {
    if (p.r.ir?.f && (!fr || p.slot === 'front')) fr = ap(p, p.r.ir.f);
    if (p.r.ir?.r) {
      const q = ap(p, p.r.ir.r);
      if (!re || p.slot === 'irons' || q.z > re.z) {
        re = q;
        k = p.r.ir.k;
        rb = p.bones[0];
      }
    }
  }
  if (!fr) fr = new V3(0, top + 0.02, -0.4);
  if (!re) {
    const y = Math.max(top + 0.004, fr.y + 0.0015);
    re = new V3(fr.x, y, -0.02);
    k = 'bead';
  }
  S.pos = re;
  S.front = fr;
  S.kind = 'irons';
  S.iron = k;
  S.dir = new V3().subVectors(fr, re).normalize();
  if (k === 'bead') S.dir.y -= 0;
  S.r = null;
  S.long = spec_(A) === 'breakaction';
  S.far = { lever: 0.4, ak: 0.57 }[spec_(A)] || 0;
  if (S.long) S.pos.y += 0.006;
  S.back = 0;
  for (const p of L) if (p.slot === 'base') S.back = p.r.b[5];
  S.bone = rb;
  S.len = re.distanceTo(fr);
  return S;
}
const muzzleOf = A => {
  let q = null;
  for (const p of A.P.list)
    if (p.slot === 'barrel' || p.slot === 'base' || p.slot === 'muzzle' || p.slot === 'choke' || (p.slot === 'handguard' && /Integral/.test(p.id))) {
      const z = p.r.b[2] + p.M.elements[14];
      if (!q || z < q.z) q = new V3(p.M.elements[12] * (p.slot === 'choke' ? 1 : 0), p.M.elements[13], z);
    }
  return q || new V3(0, 0, -0.5);
};
const EJ = {
  ar: [0.017, 0.008, -0.1],
  ak: [0.018, 0.012, -0.21],
  br: [0.022, 0.01, -0.17],
  bullpup: [0.028, 0.006, -0.228],
  smg: [0.017, 0.004, -0.17],
  pdw: [0.024, 0.005, -0.24],
  lmg: [0.03, 0.01, -0.25],
  pump: [0.017, -0.005, -0.15],
  breakaction: [0, 0.02, -0.02],
  lever: [0, 0.016, -0.09],
  sniper: [0.019, 0.006, -0.112],
  amr: [0.034, 0.02, -0.246],
  pistol: [0.012, 0.012, -0.075],
  revolver: [0.02, 0.01, -0.03],
};
for (const id in EXTRA) EJ[id] = EXTRA[id].eject;
export const geometryBudget = { lod0: {}, lod1: {}, drawCalls: { lod0: 1, lod1: 1, fpArms: 1, fpOverlay: 2 } };
const heldC = new Map(), // geometry of guns in somebody's hands, shared by everybody who carries the same build
  lod1 = new Map(),
  mats = new Map();
/** the two hand sockets of a build without its geometry. M in source gun space */
export const handSockets = spec => {
  const P = place(spec);
  for (const p of P.list) p.bones = [0];
  return hands({ P });
};
// held: moving parts, but the geometry is shared and stays cached. low: with held, only the big triangles. fine: how much of a realistic gun (pbr.js)
export async function buildGun(spec, { lod = 0, held = false, low = false, fine = held || lod ? FAR : LITE } = {}) {
  const F = await loadFamily(spec.family),
    M = (await import('./assets.js')).assets.man.families[spec.family];
  F.lum = M.lum;
  FAMS[spec.family] = F;
  if (F.pbr) low = false;
  if (F.pbr && fine === FULL && !(await loadFull(spec.family))) fine = LITE;
  const st = stats(spec),
    k = key(spec);
  if (lod && lod1.has(k)) return instance1(lod1.get(k));
  const hk = held ? k + (F.pbr ? '|' + fine : low ? '|l' : '') : null,
    hc = hk && heldC.get(hk);
  if (hc) {
    heldC.delete(hk);
    heldC.set(hk, hc);
    return instance0(hc, F);
  }
  const A = assemble(spec, lod, F.pbr ? fine === FAR : lod || low, fine),
    H = hands(A),
    g = new THREE.BufferGeometry();
  const O = H.r ? new V3().setFromMatrixPosition(H.r.M) : new V3(0, -0.08, 0);
  for (let i = 0; i < A.pos.length; i += 3) {
    A.pos[i] -= O.x;
    A.pos[i + 1] -= O.y;
    A.pos[i + 2] -= O.z;
  }
  g.setAttribute('position', new THREE.BufferAttribute(A.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(A.nor, 3, true));
  if (A.tan) g.setAttribute('tng', new THREE.BufferAttribute(A.tan, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(A.uv, 2));
  g.setAttribute('aux', new THREE.BufferAttribute(A.aux, 4));
  g.setIndex(new THREE.BufferAttribute(A.idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  geometryBudget['lod' + (lod ? 1 : 0)][k] = A.idx.length / 3;
  const muz = muzzleOf(A).sub(O),
    S = sightOf(A, st);
  S.pos.sub(O);
  S.front.sub(O);
  if (S.back !== undefined) S.back -= O.z;
  const ej = new V3(...(F.eject || EJ[spec.family])).sub(O);
  const lamp = A.P.list.find(p => /Light|Lamp|Pump_Light|Cap_Clamp|Laser|Grip_Laser/.test(p.id));
  const lampPos = lamp ? new V3((lamp.r.b[0] + lamp.r.b[3]) / 2, (lamp.r.b[1] + lamp.r.b[4]) / 2, lamp.r.b[2]).applyMatrix4(lamp.M).sub(O) : null;
  for (const h of [H.r, H.l])
    if (h) {
      h.M.elements[12] -= O.x;
      h.M.elements[13] -= O.y;
      h.M.elements[14] -= O.z;
    }
  if (lod) {
    const mk = spec.family + '|' + spec.finish;
    let m = mats.get(mk);
    if (!m) mats.set(mk, (m = gunMaterial(spec.family, F, spec.finish, null)));
    if (st.light) {
      m.uniforms.uGlow.value.x = 1;
    }
    const e = { g, m, muz, ej, S, H, st, lampPos, tris: A.idx.length / 3, spec };
    lod1.set(k, e);
    if (lod1.size > 40) {
      const [a, b] = lod1.entries().next().value;
      b.g.dispose();
      lod1.delete(a);
    }
    return instance1(e);
  }
  const core = { A, H, O, g, muz, S, ej, st, lampPos, spec, held };
  if (held) {
    heldC.set(hk, core);
    if (heldC.size > 26) {
      const [a, b] = heldC.entries().next().value;
      b.g.dispose();
      heldC.delete(a);
    }
  }
  return instance0(core, F);
}
function instance0(core, F) {
  const { A, H, O, g, muz, S, ej, st, lampPos, spec, held } = core;
  // bones as Object3D so anything can be parented to them; matrices go to the shader
  const root = new THREE.Group();
  root.name = 'gun:' + spec.family;
  const mb = Array.from({ length: MAXB }, () => new M4()),
    nodes = [],
    inv = [];
  A.bones.forEach((b, i) => {
    const n = i ? new THREE.Object3D() : root,
      o = i ? b.o.clone().sub(O) : new V3();
    if (i) {
      const po = b.p > 0 ? A.bones[b.p].o.clone().sub(O) : new V3();
      n.name = b.n;
      n.position.copy(o).sub(po);
      n.userData.rest = n.position.clone();
      nodes[b.p].add(n);
    }
    nodes[i] = n;
    inv[i] = new M4().makeTranslation(-o.x, -o.y, -o.z);
  });
  const mat = gunMaterial(spec.family, F, spec.finish, mb, held, A.fine),
    mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.name = 'gunmesh';
  root.add(mesh);
  const byName = {};
  A.bones.forEach((b, i) => {
    byName[b.n] = nodes[i];
  });
  const loc = nodes.map(() => new M4()),
    zero = new M4().makeScale(0, 0, 0);
  root.userData.pose = () => {
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i],
        p = A.bones[i].p;
      n.updateMatrix();
      loc[i].multiplyMatrices(p > 0 ? loc[p] : m2.identity(), n.matrix);
      if (n.visible && (p <= 0 || loc[p].elements[0] || loc[p].elements[5] || loc[p].elements[10])) mb[i].multiplyMatrices(loc[i], inv[i]);
      else {
        mb[i].copy(zero);
        if (!n.visible) loc[i].copy(zero);
      }
    }
  };
  root.userData.boneMat = i => loc[i];
  root.userData.pose();
  const mk = (p, parent = root) => {
    const n = new THREE.Object3D();
    n.position.copy(p);
    parent.add(n);
    return n;
  };
  const parts = A.P.list.map(p => ({
    id: p.id,
    slot: p.slot,
    bone: p.bones[0],
    min: new V3(...p.r.b.slice(0, 3)),
    max: new V3(...p.r.b.slice(3)),
    M: p.M.clone().premultiply(m1.makeTranslation(-O.x, -O.y, -O.z)),
    v0: p.v0,
    n: p.g.n,
  }));
  Object.assign(root.userData, {
    spec,
    stats: st,
    muzzle: mk(muz),
    eject: mk(ej),
    handR: mk(new V3()),
    handL: mk(H.l ? new V3().setFromMatrixPosition(H.l.M) : new V3(0, 0, -0.2)),
    hands: H,
    mag: byName.mag || null,
    bolt: byName.bolt || byName.slide || null,
    bones: byName,
    nodes,
    boneIndex: Object.fromEntries(A.bones.map((b, i) => [b.n, i])),
    sight: S,
    lampPos,
    mesh,
    mat,
    parts,
    tris: A.idx.length / 3,
    family: spec.family,
    grip: O,
    rig: F.rig || null,
    again: () => instance0(core, F), // one more of the same, geometry shared
    dispose() {
      if (!held) g.dispose();
      mat.dispose();
      root.removeFromParent();
    },
  });
  return root;
}
function instance1(e) {
  const G = new THREE.Group(),
    m = new THREE.Mesh(e.g, e.m);
  m.name = 'gunmesh';
  G.add(m);
  const mk = p => {
    const n = new THREE.Object3D();
    n.position.copy(p);
    G.add(n);
    return n;
  };
  Object.assign(G.userData, {
    spec: e.spec,
    stats: e.st,
    muzzle: mk(e.muz),
    eject: mk(e.ej),
    handR: mk(new V3()),
    handL: mk(e.H.l ? new V3().setFromMatrixPosition(e.H.l.M) : new V3(0, 0, -0.2)),
    hands: e.H,
    mag: null,
    bolt: null,
    sight: e.S,
    mesh: m,
    tris: e.tris,
    lampPos: e.lampPos,
  });
  return G;
}
