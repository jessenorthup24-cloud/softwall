// Helmet cams: what the player's four teammates see, live, beside the pause button.
// The pictures live in one small render target. Each drawn frame refreshes at most one of them; a single quad pass puts all of them on screen.
// The names, health bars and frames are ordinary HUD elements on top.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { el, M, settings } from '../ui/settings.js';
import { input } from '../ui/input.js';
const V = THREE.Vector3,
  N = 4,
  COLORS = ['#6fd3ff', '#ffb347', '#a5e86a', '#e59bff'],
  // picture size per tier. The big picture (a tapped tile) is twice that each way and sits under the four small ones
  RES = { low: [96, 60], med: [128, 80], high: [160, 100] },
  FAR = { low: 16, med: 24, high: 34 },
  OCC = [4, 2, 0, 13];
const cam = new THREE.PerspectiveCamera(80, 1.6, 0.045, 24),
  fr = new THREE.Frustum(),
  pm = new THREE.Matrix4(),
  sph = new THREE.Sphere(new V(), 1.2),
  a = new V(),
  q = new THREE.Quaternion(),
  e = new THREE.Euler(0, 0, 0, 'YXZ'),
  size = new THREE.Vector2(),
  mates = [],
  undo = [];
const tiles = Array.from({ length: N }, (_, i) => ({
  i,
  op: null,
  last: -9,
  fresh: false,
  dead: 0,
  big: 0,
  el: null,
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  fire: 0,
}));
let box = null,
  rt = null,
  quad = null,
  qcam = null,
  qscene = null,
  aRect = null,
  aUv = null,
  aState = null,
  aCol = null,
  on = false,
  open = -1, // enlarged tile
  turn = 0,
  layoutKey = '',
  tufts = null;
export const cams = {
  on: false,
  cost: { ms: 0, calls: 0, tris: 0, n: 0 }, // last picture, for measuring
  tiles,
  update(dt) {
    if (!box) return;
    const m = G.match,
      show = wanted();
    mates.length = 0;
    if (show) for (const o of G.ops.list) if (o.team === m.side && !o.isPlayer && mates.length < N) mates.push(o);
    const v = show && mates.length > 0;
    if (v !== on) {
      on = this.on = v;
      box.classList.toggle('on', v);
      document.getElementById('hud')?.classList.toggle('hcon', v);
      layoutKey = '';
      if (!v) open = -1;
      input.place?.();
    }
    if (!v) return;
    if (hold && performance.now() - hold.at > 380) {
      const t = hold.t;
      hold = null;
      if (t.op) enlarge(t);
    }
    layout();
    for (let i = 0; i < N; i++) sync(tiles[i], mates[i] || null, dt);
  },
  reset() {
    for (const t of tiles) {
      t.op = null;
      t.fresh = false;
    }
    open = -1;
  },
  // the part of the screen the pictures cover, so that world markers keep out of it
  zone: null,
};
const wanted = () =>
  settings.helmetCams &&
  G.match.phase === 'action' &&
  G.player.view !== 'drone' &&
  !G.replay?.active &&
  !G.paused &&
  !G.menu?.blocking;
const colorOf = (o, i) => {
  const c = G.squad?.colorOf?.(o) || o?.orders?.color; // his squad colour
  return typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || COLORS[i];
};
let hold = null; // finger resting on a tile
function enlarge(t) {
  open = open >= 0 ? -1 : t.i;
  layoutKey = '';
  G.audio.play?.('static', { vol: 0.35 });
}
function build() {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./cams.css', import.meta.url).href;
  document.head.append(css);
  const hud = document.getElementById('hud');
  if (!hud) return;
  box = el('div', 'hcams', hud);
  for (const t of tiles) {
    const d = (t.el = el('div', 'hc', box));
    t.name = el('b', '', d);
    t.tag = el('em', '', d);
    t.doing = el('s', '', d);
    t.bar = el('i', '', el('u', '', d));
    d.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      if (!t.op) return;
      if (open >= 0 || !G.wheel?.can?.()) return enlarge(t);
      hold = { t, id: ev.pointerId, at: performance.now() };
    });
  }
  // tap: the next order is for him (again: for everyone). Hold: a closer look, a tap puts it back
  const lift = ev => {
    if (!hold || ev.pointerId !== hold.id) return;
    const o = hold.t.op;
    hold = null;
    if (ev.type === 'pointerup' && o) G.wheel.pick(G.squad.sel === o.id ? 'all' : o.id);
  };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  G.on('settings', () => (layoutKey = ''));
  G.on('shot', s => {
    if (!on || s.own) return;
    for (const t of tiles) if (t.op === s.op) t.fire = 1;
  });
}
// two by two, from the pause button to the squad strip. A tapped tile takes the whole block and a bit more
function layout() {
  const k = [M.w, M.h, M.s, M.sl, M.st, settings.camSize, open, input.touch, mates.length].join();
  if (k === layoutKey) return;
  layoutKey = k;
  const s = M.s,
    gap = Math.max(2, 2 * s),
    pause = input.touch ? Math.max(44, 44 * s) + 6 * s : 0,
    top = document.querySelector('#hud .top')?.getBoundingClientRect(),
    lim = (top?.width ? M.w / 2 - Math.max(top.width, top.height) / 2 : M.w * 0.28) - 8 * s,
    left = M.sl + 9 * s,
    want = 86 * s * settings.camSize,
    room = (lim - left - pause - gap) / 2, // widest pair that fits in the corner beside the pause button
    below = settings.camSize > 1.01 && want > room, // asked for more: move under the button, down to the left thumb at most
    x0 = below ? left : left + pause,
    y0 = M.st + 6 * s + (below ? Math.max(44, 44 * s) + 4 * s : 0),
    w = Math.round(below ? Math.min(want, ((M.h - M.sb * 0.6 - 160 * s - y0 - gap) / 2) * 1.6) : Math.min(want, room)),
    h = Math.round(w / 1.6);
  let right = 0,
    bottom = 0;
  for (const t of tiles) {
    const big = open === t.i;
    t.w = w;
    t.h = h;
    t.x = x0 + (t.i & 1) * (w + gap);
    t.y = y0 + (t.i >> 1) * (h + gap);
    t.hide = open >= 0 && !big;
    if (big) {
      t.x = left;
      t.y = M.st + Math.max(50, 50 * s) + 4 * s;
      t.w = Math.round(Math.max(236 * s, w * 2 + gap));
      t.h = Math.round(t.w / 1.6);
    }
    const y = t.el.style;
    y.left = t.x + 'px';
    y.top = t.y + 'px';
    y.width = t.w + 'px';
    y.height = t.h + 'px';
    t.el.classList.toggle('big', big);
    if (!t.hide) {
      right = Math.max(right, t.x + t.w);
      bottom = Math.max(bottom, t.y + t.h);
    }
  }
  box.parentNode.style.setProperty('--hcb', bottom + 'px');
  cams.zone = { x0: 0, x1: right + 4, y0: -99, y1: bottom + 4 };
  input.place?.();
}
const txt = (n, v) => n._t !== v && ((n._t = v), (n.textContent = v));
function sync(t, o, dt) {
  if (t.op !== o) {
    t.op = o;
    t.fresh = false;
    t.last = -9;
    t.dead = 0;
    t._hp = -1;
  }
  t.fire = Math.max(0, t.fire - dt * 7);
  const vis = !!o && !t.hide;
  if (t._v !== vis) {
    t._v = vis;
    t.el.style.display = vis ? '' : 'none';
  }
  if (!o) return;
  t.dead = o.alive ? 0 : t.dead + dt;
  t.col = colorOf(o, t.i);
  if (t._c !== t.col) {
    t._c = t.col;
    t.el.style.setProperty('--c', t.col);
  }
  txt(t.name, o.name || 'Operator');
  const st = !o.alive ? 'dead' : o.downed ? 'down' : o.hp < 35 ? 'low' : '';
  if (t._s !== st) {
    t.el.classList.remove('dead', 'down', 'low');
    if (st) t.el.classList.add(st);
    t._s = st;
  }
  txt(t.tag, st === 'dead' ? 'Signal lost' : st === 'down' ? 'Down' : '');
  const S = G.squad,
    sel = S?.sel;
  txt(t.doing, S?.statusOf?.(o) || '');
  const pick = !!sel && sel !== 'all' && G.wheel?.can?.() && (sel === o.id || sel === (t.i < 2 ? 'red' : 'blue'));
  if (t._p !== pick) t.el.classList.toggle('pick', (t._p = pick));
  const hp = Math.round(clamp(o.alive ? o.hp / (o.maxHp || 100) : 0, 0, 1) * 50) / 50;
  if (t._hp !== hp) {
    t._hp = hp;
    t.bar.style.transform = `scaleX(${hp})`;
  }
}
// ------------------------------------------------------------------ pictures
function target() {
  const [w, h] = RES[G.q.tier] || RES.med;
  if (rt && rt.width === w * 2 && rt.height === h * 4) return;
  rt?.dispose();
  rt = new THREE.WebGLRenderTarget(w * 2, h * 4, {
    depthBuffer: true,
    generateMipmaps: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.NearestFilter,
  });
  rt.texture.colorSpace = THREE.NoColorSpace;
  for (const t of tiles) t.fresh = false;
  if (quad) quad.material.uniforms.map.value = rt.texture;
}
// where the lens sits: on the brow of the helmet, looking with the head
function aim(o) {
  const R = o.rig,
    P = R.P[4],
    Q = R.Q[4];
  if (o.downed || !o.alive) {
    // on the floor the head can point anywhere; keep the lens looking where he looks, tipped over
    e.set(clamp((o.pitch || 0) + 0.12, -0.5, 0.6), o.yaw, 0.5 + Math.sin(G.time * 1.1) * 0.04, 'YXZ');
    cam.quaternion.setFromEuler(e);
    a.set(0, 0.1, -0.2).applyQuaternion(cam.quaternion);
  } else {
    // mostly the line of sight, with enough of the head's own motion to feel worn
    e.set(o.pitch || 0, o.yaw + (o.lookY || 0) * 0.6, -(o.lean || 0) * 0.15, 'YXZ');
    q.setFromEuler(e);
    cam.quaternion.copy(q).slerp(Q, 0.35);
    a.set(0, 0.17, -0.1).applyQuaternion(cam.quaternion);
  }
  cam.position.copy(P).add(a);
}
// ops.update shows, hides and poses bodies for the main camera. For one picture: decide again for this lens, then put everything back.
function dress(self) {
  undo.length = 0;
  for (const o of G.ops.list) {
    if (!o.body) continue;
    undo.push(o, o.body.visible, o.gun ? o.gun.visible : false);
    let v = o === self;
    if (!v) {
      sph.center.copy(o.ragdoll ? o.rig.P[0] : o.pos);
      if (!o.ragdoll) sph.center.y += 0.9;
      v = fr.intersectsSphere(sph);
      if (v && a.copy(sph.center).sub(cam.position).lengthSq() > 9) {
        v = false;
        for (let k = 0; k < 3 && !v; k++) v = G.world.los(cam.position, o.rig.P[OCC[k]]);
      }
    }
    o.body.visible = v;
    if (o.gun) {
      o.gun.visible = v;
      if (v && !o.ragdoll) {
        o.gun.position.copy(o.rig.gunPos);
        o.gun.quaternion.copy(o.rig.gunQ);
      }
    }
    if (!v) continue;
    if (!o.visible || o === self) o.rig.write(); // bodies out of the player's view keep no current pose on the graphics card
    if (o === self && !o.ragdoll) {
      // his own head folds away into the neck, or the lens would look at the inside of the helmet
      const m = o.rig.skel.boneMatrices,
        p = o.rig.P[3];
      for (const b of [3, 4]) {
        for (let j = 0; j < 12; j++) m[b * 16 + j] = 0;
        m[b * 16 + 12] = p.x;
        m[b * 16 + 13] = p.y - 0.1;
        m[b * 16 + 14] = p.z;
      }
      o.rig.skel.dirty = true;
    }
  }
}
function undress(self) {
  for (let i = 0; i < undo.length; i += 3) {
    const o = undo[i];
    o.body.visible = undo[i + 1];
    if (o.gun) o.gun.visible = undo[i + 2];
  }
  self.rig.write();
}
function shoot(t, r) {
  const o = t.op,
    [w, h] = RES[G.q.tier] || RES.med,
    big = open === t.i,
    t0 = performance.now(),
    c0 = r.info.render.calls,
    n0 = r.info.render.triangles;
  aim(o);
  cam.far = FAR[G.q.tier] || 24;
  cam.fov = 78;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  dress(o);
  tufts ??= G.yard?.group?.children.find(m => m.renderOrder === 7) || null;
  const tv = tufts?.visible,
    auto = G.scene.matrixWorldAutoUpdate,
    old = r.getRenderTarget();
  if (tufts) tufts.visible = false;
  for (let i = 0; i < undo.length; i += 3) if (undo[i].body.visible) undo[i].root.updateMatrixWorld(true);
  G.scene.matrixWorldAutoUpdate = false;
  const X = big ? 0 : (t.i & 1) * w,
    Y = big ? 0 : h * 2 + (t.i >> 1) * h,
    S = big ? 2 : 1;
  rt.viewport.set(X, Y, w * S, h * S);
  rt.scissor.set(X, Y, w * S, h * S);
  rt.scissorTest = true;
  r.setRenderTarget(rt);
  r.clear(true, true, false);
  r.render(G.scene, cam);
  r.setRenderTarget(old);
  G.scene.matrixWorldAutoUpdate = auto;
  if (tufts) tufts.visible = tv;
  undress(o);
  t.fresh = big ? 2 : 1;
  t.last = G.frame;
  const C = cams.cost;
  C.ms = performance.now() - t0;
  C.calls = r.info.render.calls - c0;
  C.tris = r.info.render.triangles - n0;
  C.n++;
}
// ------------------------------------------------------------------ on screen
function makeQuad() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = n => {
    const b = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n);
    b.setUsage(THREE.DynamicDrawUsage);
    return b;
  };
  g.setAttribute('aRect', (aRect = at(4)));
  g.setAttribute('aUv', (aUv = at(4)));
  g.setAttribute('aState', (aState = at(4))); // lost, down, fire, seed
  g.setAttribute('aCol', (aCol = at(3)));
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: rt.texture }, uSize: { value: new THREE.Vector2(1, 1) }, uTime: G.U.uTime, uPix: { value: new THREE.Vector2(1, 1) } },
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: `attribute vec4 aRect,aUv,aState; attribute vec3 aCol; uniform vec2 uSize; varying vec2 q; varying vec3 vC; flat varying vec4 vU,vS;
      void main(){ q=position.xy; vU=aUv; vS=aState; vC=aCol; vec2 p=(aRect.xy+position.xy*aRect.zw)/uSize; gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.); }`,
    fragmentShader: `uniform sampler2D map; uniform float uTime; uniform vec2 uPix; varying vec2 q; varying vec3 vC; flat varying vec4 vU,vS;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec2 c=q*2.-1.; float r2=dot(c*vec2(1.,.72),c*vec2(1.,.72)); vec2 cell=floor(q*uPix); float f=floor(uTime*14.);
        vec2 p=c*(.86+.13*r2); // a little barrel, like a cheap wide lens
        float lost=vS.x, n=h(cell+f*vec2(7.3,3.1)+vS.w);
        float roll=step(.985,h(vec2(floor(q.y*18.),f+vS.w)))*(.02+.05*vS.y); p.x+=roll;
        vec2 u=clamp(p*.5+.5,.004,.996); vec3 k=texture2D(map,vec2(vU.x+u.x*vU.z,vU.y+(1.-u.y)*vU.w)).rgb;
        float g=dot(k,vec3(.3,.55,.15)); k=mix(vec3(g),k,.88); k=mix(k,k*k*1.2,.42)+.022; k*=.95+.1*n; k*=1.-.09*mod(cell.y,2.);
        k*=1.-.42*smoothstep(.62,1.45,r2);
        float rim=q.y-.075-.05*c.x*c.x; k=mix(vec3(.035,.032,.03)+.03*step(-.022,rim)*vC,k,step(0.,rim)); // brow of the helmet
        k+=vec3(1.,.62,.25)*vS.z*.35*smoothstep(1.3,.2,length(c-vec2(.05,.75)));
        float pu=.5+.5*sin(uTime*5.); k=mix(k,k*vec3(1.25,.42,.36),vS.y*.7); k+=vec3(.55,.03,.02)*vS.y*(.25+.75*pu)*smoothstep(.45,1.5,r2);
        float s=n*n*.42+.06*step(.93,h(vec2(cell.y,f))); s*=.55+.45*sin(q.y*9.+uTime*6.); vec3 st=vec3(.075,.08,.082)+s*vec3(.92,1.,.98)*(lost>1.?1.:.38);
        k=mix(k,st,step(.5,lost)); gl_FragColor=vec4(k,1.); }`,
  });
  quad = new THREE.Mesh(g, m);
  quad.frustumCulled = false;
  qscene = new THREE.Scene();
  qscene.add(quad);
  qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
}
const col = new THREE.Color();
function draw(r) {
  if (on && !wanted()) cams.update(0); // paused and during playback nothing steps, but frames are still drawn
  if (!on || !box) return;
  target();
  // one picture per frame at most, every other frame on low. A tapped tile gets every second turn
  if (G.q.tier !== 'low' || G.frame & 1) {
    let t = null;
    if (open >= 0) t = tiles[open];
    else
      for (let i = 0; i < N && !t; i++) {
        const c = tiles[turn++ % N];
        if (c.op?.alive && c.op.body) t = c;
      }
    if (t?.op?.alive && t.op.body && t.last !== G.frame) shoot(t, r);
  }
  if (!quad) makeQuad();
  const [w, h] = RES[G.q.tier] || RES.med;
  let n = 0;
  for (const t of tiles) {
    if (!t.op || t.hide) continue;
    const big = open === t.i && t.fresh === 2;
    aRect.setXYZW(n, t.x, t.y, t.w, t.h);
    if (big) aUv.setXYZW(n, 0, 0, 1, 0.5);
    else aUv.setXYZW(n, (t.i & 1) * 0.5, 0.5 + (t.i >> 1) * 0.25, 0.5, 0.25);
    // no signal: loud static at first, then a quiet dark screen. Also before the first picture
    aState.setXYZW(n, !t.op.alive ? (t.dead < 1.6 ? 2 : 1) : t.fresh ? 0 : 1, t.op.downed && t.op.alive ? 1 : 0, t.fire, t.i * 17);
    col.set(t.col);
    aCol.setXYZ(n, col.r, col.g, col.b);
    n++;
  }
  quad.geometry.instanceCount = n;
  if (!n) return;
  aRect.needsUpdate = aUv.needsUpdate = aState.needsUpdate = aCol.needsUpdate = true;
  const U = quad.material.uniforms;
  U.uSize.value.set(G.w, G.h);
  U.uPix.value.set(open >= 0 ? w * 2 : w, open >= 0 ? h * 2 : h);
  r.getSize(size);
  r.render(qscene, qcam);
}
export function init() {
  G.cams = cams;
  build();
  cams.draw = draw;
  G.postRender?.push(draw);
  G.on('phase', x => {
    if (x.phase !== 'action') cams.reset();
  });
}
