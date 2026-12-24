// The thermal tablet. In the first 20 seconds the house is boarded up and nobody goes in, so every attacker holds one of these up and looks at the
// house through it: walls stay grey, whoever is inside is a faint red smudge that comes and goes. It shows about where they are, never exactly.
// The picture is the house itself, drawn small through a lens of its own a few times a second; the smudges are put on top by the glass.
import * as THREE from 'three';
import { G, clamp, damp } from '../core/ctx.js';
const V = THREE.Vector3,
  N = 9, // most people it can show: a full team and the hostage
  RES = { low: [160, 104], med: [216, 140], high: [264, 172] },
  EVERY = { low: 5, med: 4, high: 3 }, // frames between two pictures: these things are slow
  STOW = 1.3; // seconds before the start the guns are back in everybody's hands
export const LENS = 38, // degrees up and down: what the glass covers, as if it were a window
  ROUGH = 0.7; // metres it is off by, at most
const cam = new THREE.PerspectiveCamera(LENS, 1.54, 0.3, 46), // short enough that the sky is not in it
  a = new V(),
  b = new V(),
  heat = Array.from({ length: N }, () => new THREE.Vector4()), // where on the glass, how strong, how high he is there
  sigs = new Map();
let rt = null,
  mat = null,
  dull = null,
  geo = null,
  tufts = null,
  frame = 0,
  shownR = -1, // the round it came up by itself
  waitT = 0;
const uniforms = {
  map: { value: null },
  uHeat: { value: heat },
  uN: { value: 0 },
  uPix: { value: new THREE.Vector2(1, 1) },
  uTime: { value: 0 },
  uOn: { value: 0 },
};
const VERT = 'varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
function material() {
  return (mat ||= new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: `uniform sampler2D map; uniform vec4 uHeat[${N}]; uniform int uN; uniform vec2 uPix; uniform float uTime,uOn; varying vec2 q;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float lum(vec2 p){ return dot(texture2D(map,p).rgb,vec3(.3,.55,.15)); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
      void main(){
        vec2 cell=floor(q*uPix), u=(cell+.5)/uPix, d=1./uPix; float f=floor(uTime*9.);
        float g=lum(u), ex=lum(u+vec2(d.x,0.))-lum(u-vec2(d.x,0.)), ey=lum(u+vec2(0.,d.y))-lum(u-vec2(0.,d.y));
        float e=smoothstep(.05,.4,length(vec2(ex,ey))), n=h(cell+f*vec2(7.3,3.1));
        vec3 k=mix(vec3(.028,.04,.055),vec3(.30,.37,.42),smoothstep(.02,.95,g)*.72)+vec3(.13,.19,.22)*e;
        float t=0.;
        for(int i=0;i<${N};i++){ if(i>=uN) break; vec4 s=uHeat[i]; vec2 p=(u-s.xy)/vec2(s.w*.62*uPix.y/uPix.x,s.w);
          p+=(vec2(n2(u*9.+f*.31+s.w*50.),n2(u*9.-f*.27+s.w*90.))-.5)*.9; t=max(t,s.z*exp(-dot(p,p)*1.7)); }
        t*=.86+.28*n;
        k=mix(k,vec3(.62,.055,.035)*(.75+.8*g),clamp(t*1.15,0.,.8)); k+=vec3(.20,.012,0.)*t*t;
        k*=.93+.13*n; k*=1.-.10*mod(cell.y,2.);
        vec2 c=q*2.-1.; k*=1.-.38*smoothstep(.55,1.5,dot(c,c));
        // corners of the picture and a small cross in the middle
        vec2 w=abs(c); float x=step(.86,w.x)*step(.80,w.y)*(1.-step(.90,w.x)*step(.86,w.y))*step(w.x,.93)*step(w.y,.90);
        float z=(step(abs(c.x),.006)*step(abs(c.y),.05)+step(abs(c.y),.009)*step(abs(c.x),.035));
        k=mix(k,vec3(.72,.76,.74),.5*min(1.,x+z*.7));
        k*=uOn; k+=(1.-uOn)*vec3(.008,.011,.014); gl_FragColor=vec4(k,1.); }`,
  }));
}
/** the glass on a teammate's tablet: a cold picture nobody can read from there */
const cheap = () =>
  (dull ||= new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: `varying vec2 q; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec2 c=floor(q*vec2(26.,17.)); float g=.35+.4*step(.42,q.y)*step(q.y,.8)*step(.12,q.x)*step(q.x,.88)+.18*h(c);
        vec2 d=(q-vec2(.62,.55))*vec2(9.,5.); gl_FragColor=vec4(mix(vec3(.05,.075,.095)+vec3(.12,.17,.2)*g*g,vec3(.5,.05,.03),.7*exp(-dot(d,d))),1.); }`,
  }));
/** for src/tps/acts.js: the picture that goes on the tablet in this man's hands */
export function glass(op) {
  geo ||= new THREE.PlaneGeometry(0.262, 0.17).translate(0, 0, 0.0135);
  const m = new THREE.Mesh(geo, op?.isPlayer ? material() : cheap());
  if (op?.isPlayer) m.userData.far = cheap(); // in a replay nobody holds the picture up any more
  m.frustumCulled = false;
  return m;
}
const early = () => G.match.phase === 'prep' && G.match.side === 'attack';
export const tablet = {
  up: false,
  left: null, // he put it down himself this round
  STOW,
  sigs,
  /** may he take it out now */
  get can() {
    const P = G.player;
    return early() && G.match.time > STOW && P.alive && !P.downed && P.view === 'player' && !G.plan?.open && !G.replay?.active;
  },
  toggle() {
    if (!this.up && !this.can) return;
    this.set(!this.up);
    this.left = this.up ? null : G.match.round;
  },
  set(on) {
    if (this.up === on) return;
    this.up = on;
    if (on) uniforms.uOn.value = 0;
    G.audio.play?.(on ? 'static' : 'click', { own: true, vol: on ? 0.25 : 0.5 });
    G.emit('tablet', { on });
  },
  /** what is inside, as the thing sees it: late, a little beside the truth, now stronger and now weaker */
  sense(dt) {
    const E = G.camera.position;
    for (const o of sigs.keys()) if (!o.alive || !G.ops.list.includes(o)) sigs.delete(o);
    for (const o of G.ops.list) {
      if (!o.alive || !(o.team !== G.match.side || o.civ)) continue;
      let s = sigs.get(o);
      if (!s) sigs.set(o, (s = { p: o.pos.clone(), to: o.pos.clone(), t: 0, w: Math.random() * 9, k: 0 }));
      if ((s.t -= dt) < 0) {
        s.t = 0.3 + Math.random() * 0.45;
        const r = Math.random() * 6.28,
          e = Math.random() * ROUGH;
        s.to.set(o.pos.x + Math.cos(r) * e, o.pos.y + (o.crouch > 0.5 ? 0.6 : 0.95) + (Math.random() - 0.5) * 0.3, o.pos.z + Math.sin(r) * e);
      }
      s.p.x = damp(s.p.x, s.to.x, 3.2, dt);
      s.p.y = damp(s.p.y, s.to.y, 3.2, dt);
      s.p.z = damp(s.p.z, s.to.z, 3.2, dt);
      const D = s.p.distanceTo(E),
        T = G.time + s.w * 7;
      s.k = clamp(0.98 - D / 46, 0.28, 0.78) * (0.62 + 0.38 * Math.sin(T * 0.9) * Math.sin(T * 0.53 + 1)) * (s.p.y < 0 ? 0.62 : 1); // earth in between
    }
  },
  update(dt) {
    const P = G.player;
    if (!early()) {
      if (this.up) this.set(false);
      waitT = 0;
      return;
    }
    if (this.up && !this.can) this.set(false);
    // it is the first thing he sees when the board is gone: up by itself, once a round
    if (!this.up && this.can && shownR !== G.match.round + G.match.mode && (waitT += dt) > 0.5) {
      shownR = G.match.round + G.match.mode;
      if (this.left !== G.match.round) this.set(true);
    }
    const shown = this.up && P.op?.human?.hold?.over?.name === 'scan' ? 1 : 0;
    uniforms.uOn.value = damp(uniforms.uOn.value, shown, shown ? 5 : 20, dt);
    if (this.up) this.sense(dt);
  },
  /** draws the picture for the glass. Before the frame, so that the hands show this one */
  draw(r) {
    if (!this.up || !(uniforms.uOn.value > 0.01) || G.plan?.open || G.replay?.active) return;
    const tier = G.q.tier,
      [w, h] = RES[tier] || RES.med;
    if (rt && rt.width === w && frame++ % (EVERY[tier] || 4)) return;
    if (!rt || rt.width !== w) {
      rt?.dispose();
      rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rt.texture.colorSpace = THREE.NoColorSpace;
      uniforms.map.value = rt.texture;
      uniforms.uPix.value.set(w, h);
    }
    cam.position.copy(G.camera.position);
    cam.quaternion.copy(G.camera.quaternion);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    let n = 0;
    for (const s of sigs.values()) {
      if (n >= N) break;
      a.copy(s.p).applyMatrix4(cam.matrixWorldInverse);
      if (a.z > -0.6) continue;
      const size = 0.98 / (-a.z * Math.tan((LENS * Math.PI) / 360) * 2); // half a man, as part of the picture's height
      b.copy(a).applyMatrix4(cam.projectionMatrix);
      if (Math.abs(b.x) > 1.3 || Math.abs(b.y) > 1.5) continue;
      heat[n++].set(b.x * 0.5 + 0.5, b.y * 0.5 + 0.5, s.k, size);
    }
    uniforms.uN.value = n;
    uniforms.uTime.value = G.time;
    tufts ??= G.yard?.group?.children.find(m => m.renderOrder === 7) || null;
    const tv = tufts?.visible,
      auto = G.scene.matrixWorldAutoUpdate,
      old = r.getRenderTarget();
    if (tufts) tufts.visible = false;
    r.setRenderTarget(rt);
    r.clear(true, true, false);
    r.render(G.scene, cam);
    r.setRenderTarget(old);
    G.scene.matrixWorldAutoUpdate = auto;
    if (tufts) tufts.visible = tv;
  },
  reset() {
    this.set(false);
    this.left = null;
    shownR = -1;
    sigs.clear();
    waitT = 0;
  },
};
export function init() {
  G.tablet = tablet;
  G.preRender?.push(r => tablet.draw(r));
  G.on('phase', e => {
    if (e.phase === 'prep') {
      tablet.set(false);
      sigs.clear();
      waitT = 0;
    } else if (e.phase === 'menu') tablet.reset();
    else tablet.set(false);
  });
}
