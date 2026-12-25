// The lights and lasers on people's guns, for the player, for everybody else, for guns that lie on the floor, and in replays. Where a lamp is and where it
// points comes from the gun as it was last drawn (src/body/room.js has had its say by then), never from the eyes. What shines is told to core/spots.js,
// which lights the house with it; drawn here is what hangs in the air: the haze in the beam, the laser and its dot, the glare for whoever looks in.
//   op.lamp   what is switched on: 1 the light, 2 the laser. G.gun sets it for the player, src/lamps/bots.js for the others, the recorder stores it
import * as THREE from 'three';
import { G, clamp, damp } from '../core/ctx.js';
import { U, LIT_GLSL } from '../core/materials.js';
import { spots, MAX_SPOT } from '../core/spots.js';
import { G as D } from '../dw/core/ctx.js';
export const LIGHT = 1,
  LASER = 2;
const V = THREE.Vector3,
  Q = THREE.Quaternion;
// numbers to tune
const WHITE = [34, 32, 28.5], // a gun light, linear
  DIM = 0.72, // the small ones
  RANGE = 24,
  FAR = 60, // of a laser
  RED = [1, 0.05, 0.03],
  LASERS = 24;
const a = new V(),
  b = new V(),
  c = new V(),
  d = new V(),
  q = new Q(),
  q2 = new Q();
const states = new Map(); // key -> what is remembered about one gun from frame to frame
let beams,
  dots,
  flares,
  cones = [],
  bounce = null,
  steady = 0,
  blind = 0,
  veil = 0,
  tick = 0;
const smokeU = { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 0)) },
  dustU = { value: 0.1 },
  pxU = { value: 0.002 };
// how thick the air is at a place: dust everywhere, more in smoke
const AIR = `uniform vec4 uSmoke[4]; uniform float uDust;
float aH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float aN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(aH(i),aH(i+vec3(1,0,0)),f.x),mix(aH(i+vec3(0,1,0)),aH(i+vec3(1,1,0)),f.x),f.y),mix(mix(aH(i+vec3(0,0,1)),aH(i+vec3(1,0,1)),f.x),mix(aH(i+vec3(0,1,1)),aH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float smokeAt(vec3 p){ float s=0.; for(int i=0;i<4;i++){ if(uSmoke[i].w<=0.) continue; vec3 d=(p-uSmoke[i].xyz)*vec3(1.,1.25,1.); s+=1.-smoothstep(.35,1.,length(d)/uSmoke[i].w); } return min(s,1.); }`;
const quad = (n, attrs) => {
  const g = new THREE.InstancedBufferGeometry(),
    p = new THREE.PlaneGeometry(2, 2);
  g.index = p.index;
  g.attributes.position = p.attributes.position;
  for (const k of attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new V(), 1e4);
  return g;
};
const airMat = (vertexShader, fragmentShader, uniforms, o = {}) =>
  new THREE.ShaderMaterial({
    uniforms: { ...U, uSmoke: smokeU, uDust: dustU, uPx: pxU, ...uniforms },
    defines: { DYN: 1, PCF: 0 },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader,
    fragmentShader,
    ...o,
  });
const mesh = (g, m, order) => {
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.matrixAutoUpdate = false;
  o.renderOrder = order;
  o.visible = false;
  G.scene.add(o);
  return o;
};
function build() {
  // ---- the thread of light: from the gun to where it ends, never thinner than a pixel, only fainter
  beams = mesh(
    quad(LASERS, ['iA', 'iB']),
    airMat(
      `attribute vec4 iA,iB; varying vec3 vW; varying float vS, vK; flat varying vec3 vD; uniform float uPx;
      void main(){ vec3 d=iB.xyz-iA.xyz; vD=normalize(d); vec3 p=iA.xyz+d*(position.x*.5+.5); vec3 e=p-cameraPosition; float L=length(e), w=max(.0016, L*uPx*.75); vK=iB.w*min(1.,.0016/w+.22);
        vS=position.y; vW=p; p+=normalize(cross(vD,e)+1e-6)*position.y*w*1.35; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      `varying vec3 vW; varying float vS, vK; flat varying vec3 vD; ${LIT_GLSL} ${AIR}
      void main(){ vec3 v=normalize(cameraPosition-vW); float ph=.35+1.65*pow(.5+.5*dot(v,vD),5.); float s=smokeAt(vW);
        float mo=aN(vW*2.3+vec3(0.,uTime*.13,uTime*.05)), sp=smoothstep(.80,.97,aN(vW*61.+vec3(uTime*.7,-uTime*.4,0.)));
        float k=(uDust*(.05+.62*mo*mo+2.0*sp)*ph + s*(.6+.9*mo))*vK*exp(-vS*vS*2.6); gl_FragColor=vec4(tone(vec3(${RED})*k*1.25),1.); }`,
    ),
    31,
  );
  // ---- the dot: lies on what it hits, a hot grain with the red it scatters round it
  dots = mesh(
    quad(LASERS, ['iA', 'iB']),
    airMat(
      `attribute vec4 iA,iB; varying vec2 vP; varying float vK, vR; uniform float uPx;
      void main(){ vec3 e=iA.xyz-cameraPosition; float L=length(e), core=max(.0035+iB.w*.00045, L*uPx*.9), s=core*7.; vR=1./7.; vP=position.xy; vK=iA.w;
        vec3 n=iB.xyz, f=-e/L; float g=abs(dot(n,f)); vec3 X=normalize(cross(abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.),n)), Y=cross(n,X);
        vec3 X2=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y2=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        float m=smoothstep(.06,.4,g)*.75; vec3 p=iA.xyz+(mix(X2,X,m)*position.x+mix(Y2,Y,m)*position.y)*s+f*(.008+L*.0012); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      `varying vec2 vP; varying float vK, vR; ${LIT_GLSL}
      void main(){ float r=length(vP)/vR; if(r>7.) discard; float a=atan(vP.y,vP.x), gr=.75+.5*fract(sin(floor(a*7.)*17.3+floor(r*2.)*5.1)*43758.5);
        vec3 c=vec3(5.,1.15,.85)*exp(-r*r*1.6)+vec3(${RED})*(.62*exp(-r*1.15)*gr+.05*exp(-r*.45)*(1.-r/7.)); gl_FragColor=vec4(tone(c*vK*1.5),vK*.9*exp(-r*r*.28)); }`,
      {},
      // it covers what it lies on: red on a wall that a lamp makes white would not be seen otherwise
      { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
    ),
    32,
  );
  // ---- looking into a lamp: the lens itself, the star round it and the veil it lays over everything
  flares = mesh(
    quad(16, ['iA', 'iB', 'iC']),
    airMat(
      `attribute vec4 iA,iB,iC; varying vec2 vP; flat varying vec4 vB; flat varying vec3 vC; void main(){ vP=position.xy; vB=iB; vC=iC.rgb; vec4 p=viewMatrix*vec4(iA.xyz,1.); p.xy+=position.xy*iA.w; gl_Position=projectionMatrix*p; }`,
      `varying vec2 vP; flat varying vec4 vB; flat varying vec3 vC; ${LIT_GLSL}
      void main(){ float r=length(vP); if(r>1.) discard; float a=atan(vP.y,vP.x), e=1.-r; e*=e;
        float ray=pow(abs(sin(a*3.+vB.w)),14.)+.6*pow(abs(sin(a*7.+vB.w*2.)),20.);
        vec3 c=vC*(vB.x*exp(-r*r*vB.z)*9. + vB.y*(exp(-r*9.)*1.6+exp(-r*3.)*.22)*e*(1.+.8*ray*exp(-r*3.5))); gl_FragColor=vec4(tone(c),1.); }`,
      {},
      { depthTest: false },
    ),
    40,
  );
  // ---- the haze in a beam. Sheets one behind the other, each a step deeper into it. Every pixel of a sheet asks the lamp's own picture whether light gets
  // to its place in the air, and lies at the depth of that place: a wall in front of it hides it, wherever the camera stands
  const sheets = new THREE.PlaneGeometry(2, 2),
    cos = Math.cos(0.3);
  for (let i = 0; i < MAX_SPOT; i++) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = sheets.index;
    g.attributes.position = sheets.attributes.position;
    g.boundingSphere = new THREE.Sphere(new V(), 1e4);
    const m = airMat(
      `uniform vec4 uBox; flat varying float vI; varying vec3 vR; uniform mat4 uUnP;
      void main(){ vI=float(gl_InstanceID); vec2 p=mix(uBox.xy,uBox.zw,position.xy*.5+.5); vec4 e=uUnP*vec4(p,.5,1.); vR=(e.xyz/e.w)/-(e.z/e.w); gl_Position=vec4(p,0.,1.); }`,
      `flat varying float vI; varying vec3 vR; uniform float uK, uLen, uFrom; uniform vec2 uZ; uniform mat4 uCam, uEye, uProj; ${LIT_GLSL} ${AIR}
      void main(){
      #ifdef TORCH
        // equal angles as the lamp sees them: the sheets are close together where the light is. x: a place in depth, 0..1
        vec3 A=uTorP[SLOT].xyz, D=uTorD[SLOT]; float n=float(STEPS), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec3 ca=(uEye*vec4(A,1.)).xyz; float R=length(vR), zc=dot(ca,vR)/(R*R), H=length(ca-vR*zc)/R+.12/R;
        float ta=atan((uZ.x-zc)/H), tb=atan((uZ.y-zc)/H), st=(tb-ta)/n, u=H*tan(ta+st*(vI+j)), z=zc+u; if(z<.02) discard;
        vec3 v=vR*z; if(z*R<uFrom) discard; vec3 p=(uCam*vec4(v,1.)).xyz, l=p-A; float al=dot(l,D); if(al<=0.||al>uLen||al*al<dot(l,l)*${(cos ** 2).toFixed(5)}) discard;
        vec3 d; float k=torAt(SLOT,p,d); if(k<.0004) discard; vec4 sh=uTorM[SLOT]*vec4(p,1.); vec3 q=sh.xyz/sh.w; k*=texture(uTorMap,q)*smoothstep(${cos.toFixed(5)},${Math.cos(0.13).toFixed(5)},dot(-d,D)); if(k<.0002) discard;
        vec3 rd=normalize(p-cameraPosition); float ph=.30+1.9*pow(max(0.,.5-.5*dot(d,-rd)),6.), sm=smokeAt(p);
        k*=ph*(uDust*(.45+.9*aN(p*1.7+vec3(uTime*.11,uTime*.07,0.)))+sm*1.3*(.5+aN(p*2.6-uTime*.2)))*(H*H+u*u)/H*R*smoothstep(uLen,uLen*.75,al);
        vec4 c=uProj*vec4(v,1.); gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,1.);
        vec3 L=uTorC[SLOT]*k*st*uK; float m=max(2.,n*.36); gl_FragColor=vec4(tone(L*m)/m,1.); // sheets add up on the screen, where light is no longer linear: as if a third of them carried it all
      #else
        discard;
      #endif
      }`,
      { uK: { value: 1 }, uLen: { value: 12 }, uFrom: { value: 0 }, uBox: { value: new THREE.Vector4(-1, -1, 1, 1) }, uZ: { value: new THREE.Vector2(0.05, 12) }, uCam: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uUnP: { value: new THREE.Matrix4() } },
    );
    m.defines.SLOT = i;
    m.defines.PCF = 0;
    const o = mesh(g, m, 29);
    // the glass of a sight looks at it through another camera
    o.onBeforeRender = (r, sc, cam) => sheet(o, cam);
    cones.push(o);
  }
  quality();
}
function quality() {
  for (const o of cones) {
    const e = o.material.defines;
    if (G.q.torches && o.material.defines.SLOT < G.q.torches) e.TORCH = G.q.torches;
    else delete e.TORCH;
    e.STEPS = G.q.haze || 6;
    o.geometry.instanceCount = e.STEPS;
    o.material.needsUpdate = true;
  }
}
// how much of the picture and which depths a beam takes up for this camera
const CV = new THREE.Vector4();
function sheet(o, cam) {
  const l = o.userData.l,
    u = o.material.uniforms;
  if (!l) return;
  u.uCam.value.copy(cam.matrixWorld);
  u.uEye.value.copy(cam.matrixWorldInverse);
  u.uProj.value.copy(cam.projectionMatrix);
  u.uUnP.value.copy(cam.projectionMatrixInverse);
  const len = u.uLen.value,
    R = len * 0.31;
  let x0 = 1,
    x1 = -1,
    y0 = 1,
    y1 = -1,
    z0 = 1e9,
    z1 = 0,
    behind = false;
  a.set(Math.abs(l.dir.y) < 0.9 ? 0 : 1, Math.abs(l.dir.y) < 0.9 ? 1 : 0, 0).cross(l.dir).normalize();
  b.crossVectors(l.dir, a);
  for (let i = 0; i < 9; i++) {
    c.copy(l.pos);
    if (i) c.addScaledVector(l.dir, len).addScaledVector(a, Math.sin(i * 0.7854) * R * 1.09).addScaledVector(b, Math.cos(i * 0.7854) * R * 1.09);
    CV.set(c.x, c.y, c.z, 1).applyMatrix4(cam.matrixWorldInverse);
    const z = -CV.z;
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
    if (z < 0.05) behind = true;
    else {
      CV.applyMatrix4(cam.projectionMatrix);
      x0 = Math.min(x0, CV.x / CV.w);
      x1 = Math.max(x1, CV.x / CV.w);
      y0 = Math.min(y0, CV.y / CV.w);
      y1 = Math.max(y1, CV.y / CV.w);
    }
  }
  if (behind) u.uBox.value.set(-1, -1, 1, 1);
  else u.uBox.value.set(Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1));
  u.uZ.value.set(Math.max(0.03, z0), Math.max(0.06, z1));
  o.material.uniformsNeedUpdate = true;
}
// the same shape of beam as in the shader, for the glare
const shape = x => {
  const k = 1 - x,
    e = clamp((x - 0.8021) / (0.8473 - 0.8021), 0, 1);
  return x < 0.8 ? 0 : Math.exp(-k * 330) + 0.3 * Math.exp(-k * 48) + e * e * (3 - 2 * e) * 0.07;
};
const lum = p => (G.light?.at ? G.light.at(p.x, p.y, p.z) : 0.3);
const list = [], // spots' list, objects reused
  item = (key, i) => {
    let s = states.get(key);
    if (!s)
      states.set(
        key,
        (s = { key, pos: new V(), dir: new V(0, 0, 1), eye: new V(), end: new V(), n: new V(0, 1, 0), k: 0, lk: 0, see: 0, seeT: 0, range: RANGE, col: WHITE, own: false, bodies: null, skip: null, hit: 0, seed: (states.size * 1.7) % 6.3 }),
      );
    s.used = tick;
    return s;
  };
let nb = 0,
  nd = 0,
  nf = 0;
/** one gun. e: { key, m: its definition's sockets, st: its numbers, p, q: where it is, bits, own, op, dark } */
function gun(e, dt) {
  const s = item(e.key),
    st = e.st,
    lit = e.bits & LIGHT && st.light ? 1 : 0,
    las = e.bits & LASER && st.laser ? 1 : 0;
  s.k = e.now ? lit : damp(s.k, lit, lit ? 26 : 34, dt);
  s.lk = las;
  s.own = !!e.own;
  if (s.k < 0.01 && !las) return;
  const L = e.m.lamp || e.m.muzzle;
  s.pos.fromArray(L).applyQuaternion(e.q).add(e.p);
  s.dir.set(0, 0, 1).applyQuaternion(e.q);
  if (e.own) mine(s, e, dt);
  // the beam must not begin on the far side of what the gun leans on
  else back(e.p, s.pos);
  s.skip = e.skip || null;
  s.col = st.light >= 1.2 ? WHITE : (s.col2 ||= WHITE.map(v => v * DIM));
  if (s.k >= 0.01) {
    list.push(s);
    glare(s, dt);
  }
  if (las) laser(s, e, dt);
}
// a lamp that has got through a wall comes back to this side of it
function back(from, p) {
  const L = b.copy(p).sub(from).length();
  if (L < 0.03) return;
  const w = G.world.raycast(from, b.divideScalar(L), L + 0.03, RAY);
  if (w) p.copy(from).addScaledVector(b, Math.max(0, w.dist - 0.03));
}
// the player's own: his gun is steadied by his aim, and the thread starts where he sees his gun
function mine(s, e, dt) {
  const P = G.player,
    h = P.op.human.hold,
    X = G.aim?.exact,
    ok = X && h.up > 0.5 && !h.shut && !h.rl && !h.sw && !P.busy && !P.safe && !P.sprint && P.view === 'player';
  steady = damp(steady, ok ? 1 : 0, ok ? 9 : 14, dt);
  // what he sees is a gun held up in front of his eyes: his light starts at the glass he sees there and goes where that gun points
  const L0 = e.m.lamp || e.m.muzzle;
  if (G.eyes?.on && G.eyes.point(L0, c)) {
    s.pos.copy(c);
    if (G.eyes.point([L0[0], L0[1], L0[2] + 0.5], d)) s.dir.copy(d).sub(c).normalize();
    back(G.camera.position, s.pos);
  }
  s.reach = 15;
  if (X && steady > 0.001) {
    a.copy(X).sub(s.pos);
    const L = (s.reach = Math.max(1, a.length()));
    if (L > 0.4 && a.dot(s.dir) > 0) {
      a.divideScalar(L);
      // a hand is never quite still, less so on the move
      const w = 0.0016 + 0.006 * clamp(P.speed / 3, 0, 1) * (1 - 0.6 * (P.ads || 0)),
        t = G.time;
      b.set(Math.sin(t * 7.3) + 0.6 * Math.sin(t * 13.1 + 1), Math.sin(t * 6.1 + 2) + 0.7 * Math.sin(t * 11.7), Math.sin(t * 8.9 + 4)).multiplyScalar(w);
      a.add(b).normalize();
      s.dir.lerp(a, steady).normalize();
    }
  }
  s.seen = !!G.eyes?.on && !!G.eyes.point(e.m.laser || e.m.lamp || e.m.muzzle, s.eye);
}
const RAY = { bullet: true, ignoreGlass: true };
const beam = new V();
function laser(s, e, dt) {
  const from = c.fromArray(e.m.laser || e.m.lamp || e.m.muzzle).applyQuaternion(e.q).add(e.p),
    dir = beam.copy(s.dir);
  if (s.own && s.seen) {
    // it starts beside the light and meets the beam where he aims
    from.copy(s.eye);
    back(G.camera.position, from);
    dir.multiplyScalar(s.reach).add(s.pos).sub(from).normalize();
  } else if (!s.own) back(e.p, from);
  const w = G.world.raycast(from, dir, FAR, RAY),
    // what stands in front of the wall
    h = G.ops.raycast && e.live !== false ? G.ops.raycast(from, dir, w ? w.dist : FAR, e.op) : e.people?.(from, dir, w ? w.dist : FAR);
  let L = w ? w.dist : FAR;
  if (h) {
    L = h.dist;
    s.n.copy(h.normal);
  } else if (w) s.n.copy(w.normal);
  s.end.copy(from).addScaledVector(dir, L);
  // smoke swallows it
  let thick = 0;
  for (const u of smokeU.value)
    if (u.w > 0) {
      a.set(u.x, u.y, u.z).sub(from);
      const t = clamp(a.dot(dir), 0, L);
      thick += Math.sqrt(Math.max(0, (u.w * 0.75) ** 2 - a.addScaledVector(dir, -t).lengthSq())) * 2;
    }
  const k = Math.exp(-thick * 0.8);
  if (nb < LASERS) {
    const A = beams.geometry.attributes.iA.array,
      B = beams.geometry.attributes.iB.array,
      o = nb++ * 4,
      f = from;
    A[o] = f.x;
    A[o + 1] = f.y;
    A[o + 2] = f.z;
    B[o] = s.end.x;
    B[o + 1] = s.end.y;
    B[o + 2] = s.end.z;
    B[o + 3] = 1;
  }
  if ((w || h) && nd < LASERS && k > 0.03) {
    const A = dots.geometry.attributes.iA.array,
      B = dots.geometry.attributes.iB.array,
      o = nd++ * 4;
    A[o] = s.end.x;
    A[o + 1] = s.end.y;
    A[o + 2] = s.end.z;
    A[o + 3] = k * (0.92 + 0.08 * Math.sin(G.time * 31 + s.seed));
    B[o] = s.n.x;
    B[o + 1] = s.n.y;
    B[o + 2] = s.n.z;
    B[o + 3] = L;
  }
  if (!s.own) {
    // right in the eye
    a.copy(G.camera.position).sub(from);
    const D2 = a.length(),
      x = a.divideScalar(D2).dot(dir);
    if (x > 0.985 && sight(s, from, dt) > 0.1) flare(from, 0.02 + D2 * 0.05, 0.25, s.see * clamp((x - 0.985) / 0.0148, 0, 1) ** 3 * 1.4, 60, s.seed, [2.2, 0.12, 0.08]);
  }
}
const SPOTS = [
  [0, 0],
  [0.09, 0.05],
  [-0.09, 0.05],
  [0.05, -0.09],
  [-0.05, -0.09],
];
/** can the camera see the lamp? Looked up a few times a second, faded in between */
function sight(s, p, dt) {
  if (s.sT !== tick) {
    s.sT = tick;
    if ((s.seeT -= dt) <= 0) {
      s.seeT = 0.07;
      const C = G.camera.position;
      // through a slit between two boards only a little of it gets here
      a.copy(p).addScaledVector(b.copy(C).sub(p).normalize(), 0.05);
      s.seeOn = 0;
      for (const [x, y] of SPOTS) if (G.world.los(C, d.set(a.x + b.z * x, a.y + y, a.z - b.x * x))) s.seeOn += 1 / SPOTS.length;
      s.seeOn *= s.seeOn;
      s.inSmoke = G.gadgets.smokeBlocks?.(C, p) ? 0.25 : 1;
    }
    s.see = damp(s.see, s.seeOn * s.inSmoke, 22, dt);
  }
  return s.see;
}
function flare(p, size, lens, k, sharp, seed, col) {
  if (nf >= 16 || k <= 0.002) return;
  const g = flares.geometry.attributes,
    o = nf++ * 4;
  g.iA.array.set([p.x, p.y, p.z, size], o);
  g.iB.array.set([lens, k, sharp, seed], o);
  g.iC.array.set([...col, 0], o);
}
function glare(s, dt) {
  if (s.own) return;
  b.copy(G.camera.position).sub(s.pos);
  const L = b.length(),
    x = b.divideScalar(L).dot(s.dir);
  if (x < 0.05) return;
  const see = sight(s, s.pos, dt) * s.k;
  if (see < 0.01) return;
  const I = shape(x),
    dark = 1 / (1 + 2.2 * steadyLum),
    hot = I * (10 / (3 + L * L * 0.35)),
    size = 0.05 + L * (0.035 + 0.34 * Math.sqrt(Math.min(1, I * 1.4 + 0.02)) * (0.35 + 0.65 * dark));
  // the lens stays a few centimetres wide, whatever the star does
  flare(s.pos, size, see * clamp(x * 1.6, 0, 1), see * (0.05 + I * 1.7) * (0.3 + 0.7 * dark), (size / 0.03) ** 2, s.seed, [1, 0.97, 0.9]);
  const v = see * clamp(hot * 1.5, 0, 1) * (0.25 + 0.75 * dark);
  if (v > veil) veil = v;
}
let steadyLum = 0.3;
/** before anybody is added */
function begin(dt) {
  tick++;
  list.length = 0;
  nb = nd = nf = 0;
  veil = 0;
  const C = G.camera;
  if (tick % 8 === 1) steadyLum = lum(C.position);
  pxU.value = (2 * Math.tan((C.fov * Math.PI) / 360)) / Math.max(200, G.renderer?.domElement.height || G.h);
  dustU.value = G.map?.dust ?? 0.1;
  let i = 0;
  for (const h of G.fx?.rec?.smokes || []) {
    if (i > 3) break;
    const k = clamp(h.t / 1.4, 0, 1) * clamp((h.dur + 1.5 - h.t) / 2.5, 0, 1);
    if (k > 0.02) smokeU.value[i++].set(h.pos.x, h.pos.y + 0.9, h.pos.z, h.radius * (0.55 + 0.45 * k));
  }
  for (; i < 4; i++) smokeU.value[i].w = 0;
}
function end(dt) {
  for (const [k, s] of states) if (s.used < tick - 200) states.delete(k);
  spots.list = list;
  spots.update(dt);
  const up = (m, n) => {
    m.visible = n > 0;
    m.geometry.instanceCount = n;
    if (n)
      for (const k in m.geometry.attributes)
        if (k[0] === 'i') {
          const A = m.geometry.attributes[k];
          A.clearUpdateRanges();
          A.addUpdateRange(0, n * 4);
          A.needsUpdate = true;
        }
  };
  up(beams, nb);
  up(dots, nd);
  up(flares, nf);
  // ---- haze
  for (const s of spots.slots) {
    const o = cones[s.i],
      l = s.src,
      M = o.material;
    o.visible = !!l && !!M.defines.TORCH && s.last > -9 + 0 && !(l.own && G.q.tier === 'low' && !smokeU.value[0].w);
    if (!l) continue;
    if (s.last <= -9) o.visible = false;
    const len = Math.min(l.range, 15);
    o.userData.l = l;
    M.uniforms.uLen.value = len;
    M.uniforms.uFrom.value = l.own ? 0.25 : 0.05;
    M.uniforms.uK.value = l.own ? 0.3 : 0.6;
  }
  // ---- light that comes back from what the player's own lamp hits: without it the rest of a dark room stays black
  const me = list.find(l => l.own);
  if (me) {
    const w = G.world.raycast(me.pos, me.dir, 14, RAY),
      L = w ? w.dist : 14;
    bounce ||= { x: 0, y: 0, z: 0, c: [0, 0, 0], r: 4.5, ttl: Infinity, age: 0, prio: 0.5 };
    a.copy(me.pos).addScaledVector(me.dir, Math.max(0.1, L - 0.35));
    const e = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
    bounce.x += (a.x - bounce.x) * e;
    bounce.y += (a.y - bounce.y) * e;
    bounce.z += (a.z - bounce.z) * e;
    const f = (me.k * 0.55) / (1 + L * 0.1);
    bounce.c[0] = f * 0.95;
    bounce.c[1] = f * 0.86;
    bounce.c[2] = f * 0.74;
    if (!G.lights.pool.includes(bounce)) G.lights.pool.push(bounce);
  } else if (bounce && G.lights.pool.includes(bounce)) G.lights.remove(bounce);
  // ---- blinded: at once, and back to normal within a second or so
  blind = veil > blind ? damp(blind, veil, 18, dt) : damp(blind, veil, 2.2, dt);
  if (blind < 0.004) blind = 0;
  U.uExposure.value = (G.map?.mood?.exposure ?? 1) * (1 - 0.55 * blind);
}
const LIT_NEAR = 26;
const bodiesOf = () => {
  // everybody who could walk through a beam
  const L = [];
  for (const o of G.ops.list) {
    const m = o.human?.view?.object;
    if (!m || !m.visible) continue;
    L.push(m);
    m.userData.who = o;
    const g = o.human.hold?.model?.mesh;
    if (g) {
      L.push(g);
      g.userData.who = o;
    }
  }
  return L;
};
export const lamps = {
  get blind() {
    return blind;
  },
  /** who shines, for those who look for him: src/lamps/bots.js */
  states,
  init() {
    build();
    G.lamps = this;
    G.on('quality', quality);
    G.on('phase', e => {
      if (e.phase === 'prep' || e.phase === 'menu') {
        states.clear();
        blind = 0;
      }
    });
  },
  update(dt) {
    begin(dt);
    const live = G.match.phase !== 'menu';
    if (live) {
      const B = bodiesOf(),
        C = G.camera.position;
      for (const op of G.ops.list) {
        const h = op.human?.hold,
          g = h?.gun;
        if (h?.model?.glow && !op.isPlayer && h.glowing !== op.lamp) {
          h.glowing = op.lamp;
          h.model.glow(op.lamp & 1, op.lamp & 2);
        }
        if (!g || !(op.lamp & 3) || !op.alive || h.slung || h.drawn !== g || !h.rp) continue;
        const own = op.isPlayer && G.player.view === 'player';
        if (!own && C.distanceTo(op.pos) > LIT_NEAR * 1.8) continue;
        a.set(h.rp[0], h.rp[1], h.rp[2]);
        const e = { key: op, m: g.m, st: g.st, p: a.clone(), q: q.set(h.rq[0], h.rq[1], h.rq[2], h.rq[3]), bits: op.lamp, own, op };
        e.skip = op.skipMe ||= m => m.userData.who === op;
        gun(e, dt);
      }
      // guns on the floor go on shining
      for (const x of D.arsenal?.dropped || []) {
        const o = x.model?.object;
        if (!o || !x.lamp) continue;
        const e = { key: x, m: x.def.m, st: x.def.st, p: o.position, q: o.quaternion, bits: x.lamp, own: false, op: null, skip: null };
        gun(e, dt);
      }
      for (const l of list) l.bodies = B;
      this.bodies = B; // the lamps of the building want them too
    }
    end(dt);
  },
  /** in a replay: people as they were. A: actors of src/replay/actors.js */
  replay(dt, A, first, items = []) {
    begin(dt);
    const B = [];
    for (const x of A) {
      if (!x.on || !x.body.visible) continue;
      x.body.userData.who = x;
      B.push(x.body);
      x.guns[x.gi]?.object.traverse(o => {
        if (o.isMesh) {
          o.userData.who = x;
          B.push(o);
        }
      });
    }
    A.forEach((x, i) => {
      const g = x.guns[x.gi],
        bits = (x.fl >> 8) & 3;
      g?.glow?.(bits & 1, bits & 2);
      if (!x.on || !g || !bits || !x.alive) return;
      gun({ key: x, m: g.def.m, st: g.def.st, p: x.gunP, q: x.gunQ, bits, own: false, op: null, live: false, now: true, people: (o, dir, max) => near(A, x, o, dir, max), skip: (x.skipMe ||= m => m.userData.who === x), first: i === first }, dt);
    });
    for (const w of items) {
      const L = w.i.lamp;
      if (L && w.o?.visible) gun({ key: w, m: L.m, st: L.st, p: w.o.position, q: w.o.quaternion, bits: L.bits, own: false, op: null, live: false, now: true }, dt);
    }
    for (const l of list) l.bodies = B;
    this.bodies = B;
    end(dt);
  },
  off() {
    this.bodies = [];
    list.length = 0;
    begin(0);
    end(0);
  },
};
// roughly whom a laser touches in a replay: a round post for each man
const H = { dist: 0, normal: new V() };
function near(A, me, o, dir, max) {
  let best = max,
    hit = null;
  for (const x of A) {
    if (x === me || !x.on) continue;
    const p = x.P[1] || x.pos;
    d.copy(p).sub(o);
    const t = d.dot(dir);
    if (t < 0.3 || t > best) continue;
    const r = 0.17;
    d.addScaledVector(dir, -t);
    const h = d.y;
    d.y = 0;
    const r2 = d.lengthSq();
    if (r2 > r * r || Math.abs(h) > 0.6) continue;
    best = t - Math.sqrt(r * r - r2);
    hit = H;
    H.dist = best;
    H.normal.copy(dir).negate();
  }
  return hit;
}
export const init = () => lamps.init();
