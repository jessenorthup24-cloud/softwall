// Everything around the gun that is not the gun: optics overlay, muzzle flash, smoke, brass, dropped magazines, laser, weapon light.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { glowMaterial, litMaterial } from '../core/materials.js';
import { assets, geo } from './assets.js';
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion,
  M4 = THREE.Matrix4,
  v1 = new V3(),
  v2 = new V3(),
  q1 = new Q4(),
  m1 = new M4(),
  ZF = new V3(0, 0, -1);
// ------------------------------------------------------------------ reticles. One quad: collimated reticle + lens shading + scope blackout
const OV = `uniform vec4 uL; uniform vec2 uOff; uniform vec3 uRet; uniform vec4 uM; uniform vec2 uSh; varying vec3 vC; varying vec2 vP;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float ln(float d, float w){ float a=fwidth(d)+1e-5; return 1.-smoothstep(w-a*.5, w+a, d); }`;
const OVF = `{
  float kind = uM.x, ads = uM.y, th = uM.z, wide = uM.w; vec2 e = vP/uL.xy; float o = uL.z>.5 ? max(abs(e.x),abs(e.y)) : length(e);
  vec2 r = vC.xy/-vC.z/th - uOff; float d = length(r), A = 0.; vec3 C = vec3(0.); float inL = 1.-smoothstep(.985,1.0,o);
  if(kind<.5) discard;
  if(wide>.5){ // magnified tube: soft eyebox shadow that swims with sway, black surround
    float s = length(e+uSh*1.6); float sh = smoothstep(.70,1.02,s)*.96; float rim = smoothstep(.93,1.,o)*.9; A = max(sh,rim)*inL; C = vec3(.10,.16,.20)*.05*smoothstep(.4,1.,o)*inL;
    float k = ads*ads; float ring = 1.-smoothstep(1.075,1.085,o); A = mix(A, mix(.74*k, k*.985, ring), 1.-inL); C += vec3(.055,.06,.066)*(1.-inL)*k*(1.-smoothstep(.0,.022,abs(o-1.05)))*(.5+.5*e.y/o); }
  else { // clear glass: a trace of coating colour, a thin bright rim and one soft reflection band near the top edge
    float rim = smoothstep(.86,.985,o); A = (.02+.20*rim)*inL; C = mix(vec3(.0004,.0009,.0011),vec3(.004,.010,.013),rim)*inL; float g = smoothstep(.055,.0,abs(e.x*.55+e.y-.98))*smoothstep(-.2,.6,e.y); C += vec3(.008,.013,.016)*g*inL; }
  float R = 0., GL = 0., B = 0.;
  if(kind<1.5){ R = ln(d,.0130); GL = exp(-d*85.)*.10; }
  else if(kind<2.5){ R = max(ln(d,.0110), ln(abs(d-.088),.0060)); vec2 a = abs(r); R = max(R, ln(max(min(a.x,a.y)-.0045, abs(max(a.x,a.y)-.102)-.014),.0002)); GL = exp(-d*95.)*.06+exp(-abs(d-.088)*130.)*.03; }
  else if(kind<3.5){ float c = min(seg(r,vec2(0.,0.),vec2(.042,-.058)),seg(r,vec2(0.,0.),vec2(-.042,-.058))); R = ln(c,.0065); GL = exp(-c*70.)*.35; vec2 q = vec2(abs(r.x),r.y); B = max(ln(seg(q,vec2(0.,-.115),vec2(.036,-.115)),.0035), max(ln(seg(q,vec2(0.,-.175),vec2(.025,-.175)),.0035), ln(seg(q,vec2(0.,-.24),vec2(.016,-.24)),.0035))); B = max(B, ln(seg(q,vec2(.20,0.),vec2(.9,0.)),.0045)); B = max(B, ln(seg(q,vec2(0.,-.085),vec2(0.,-.9)),.0032)); }
  else { vec2 q = abs(r); float n = min(q.x,q.y), m = max(q.x,q.y); B = ln(max(n, .035-m),.0022); B = max(B, ln(max(n-.011, .46-m),.0004)); R = ln(d,.0085); GL = exp(-d*80.)*.4; if(kind>4.5){ float t = abs(fract(m/.075+.5)-.5)*.075; B = max(B, ln(max(max(t,n-.016),max(.05-m,m-.44)),.0022)); } }
  float on = inL*smoothstep(.25,.8,ads); B *= on; R *= on; GL *= on; A = max(A, B*.95); C *= 1.-B; C = mix(C, uRet*1.7+vec3(.12,.03,.02), R) + uRet*GL*(1.-R); A = max(A,R);
  gl_FragColor = vec4(pow(clamp(C,0.,4.),vec3(.4545)), clamp(A,0.,1.)); return; }`;
export class Overlay {
  constructor() {
    this.u = {
      uL: { value: new THREE.Vector4(0.02, 0.02, 0, 0) },
      uOff: { value: new THREE.Vector2() },
      uRet: { value: new V3(1, 0.07, 0.03) },
      uM: { value: new THREE.Vector4() },
      uSh: { value: new THREE.Vector2() },
    };
    this.mat = glowMaterial({
      blending: THREE.CustomBlending,
      uniforms: this.u,
      vertHead: 'varying vec3 vC; varying vec2 vP;',
      vertBody: 'vP = position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); vC = (viewMatrix*modelMatrix*vec4(position,1.)).xyz;',
      fragHead: OV,
      fragAlbedo: OVF,
    });
    this.mat.blendSrc = THREE.OneFactor;
    this.mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.mat.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
  }
}
// ------------------------------------------------------------------ muzzle flash: small, pixelated, different every shot
const FLF = `{ vec2 p = (floor(vUv*uGrid)+.5)/uGrid*2.-1.; float a = atan(p.y,p.x)+uSeed*6.28, d = length(p); float n = 4.+floor(uSeed*3.); float sp = pow(abs(cos(a*n*.5)),5.)*(.55+.45*sin(uSeed*91.+floor(a*n/6.28)*2.4)); float edge = .30+sp*.62; float c = 1.-smoothstep(edge*.55,edge,d); if(c<.12) discard; vec3 col = mix(vec3(1.5,.38,.06),vec3(3.2,2.3,1.1),smoothstep(.35,.95,1.-d/edge)); alb = vec4(col*uAmt, c); alb.rgb *= c; }`;
export class Flash {
  constructor(parent) {
    this.u = { uSeed: { value: 0 }, uAmt: { value: 1 }, uGrid: { value: 17 } };
    const m = glowMaterial({ uniforms: this.u, fragHead: 'uniform float uSeed, uAmt, uGrid;', fragAlbedo: FLF });
    const pl = new THREE.PlaneGeometry(1, 1),
      s1 = new THREE.PlaneGeometry(1.7, 0.6).rotateY(Math.PI / 2).translate(0, 0, -0.62),
      s2 = s1.clone().rotateZ(Math.PI / 2);
    this.mesh = new THREE.Mesh(THREE.mergeGeometries([pl, s1, s2]), m);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    parent.add(this.mesh);
    this.t = 0;
  }
  fire(pos, size) {
    this.mesh.position.copy(pos);
    this.mesh.scale.setScalar(size);
    this.mesh.rotation.z = Math.random() * 6.28;
    this.u.uSeed.value = Math.random();
    this.u.uAmt.value = 0.8 + Math.random() * 0.35;
    this.t = 0.034;
    this.mesh.visible = true;
  }
  update(dt) {
    if (!this.mesh.visible) return;
    if (this.fresh) {
      this.t -= dt;
    }
    this.fresh = true;
    if (this.t <= 0) {
      this.mesh.visible = false;
      this.fresh = false;
    }
  }
}
// ------------------------------------------------------------------ barrel smoke
export class Smoke {
  constructor(parent) {
    this.n = 10;
    this.p = [];
    const m = glowMaterial({
      blending: THREE.NormalBlending,
      vertHead: 'attribute float aA; varying float vAl;',
      vertBody: 'vAl = aA;',
      fragHead: 'varying float vAl; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}',
      fragAlbedo:
        'vec2 p=(floor(vUv*12.)+.5)/12.*2.-1.; float d=1.-dot(p,p); d*=.65+.5*h(floor(vUv*12.)+floor(uTime*9.)); if(d<.1) discard; alb=vec4(vec3(.42,.41,.40)*(gridLight(vW,vec3(0.,1.,0.))*1.3+.08), d*vAl);',
    });
    const g = new THREE.PlaneGeometry(1, 1);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.n), 1);
    g.setAttribute('aA', this.a);
    this.mesh = new THREE.InstancedMesh(g, m, this.n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 11;
    parent.add(this.mesh);
  }
  add(pos, k = 1) {
    if (this.p.length >= this.n) this.p.shift();
    this.p.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: (Math.random() - 0.5) * 0.05,
      vy: 0.1 + Math.random() * 0.08,
      vz: -0.05 - Math.random() * 0.1,
      t: 0,
      L: 0.55 + Math.random() * 0.4,
      s: 0.016 + Math.random() * 0.012,
      k,
    });
  }
  update(dt) {
    const P = this.p;
    if (!P.length) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.t += dt / p.L;
      if (p.t >= 1) {
        P.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
    this.mesh.count = P.length;
    for (let i = 0; i < P.length; i++) {
      const p = P[i],
        s = p.s + p.t * 0.075;
      m1.makeScale(s, s, s).setPosition(p.x, p.y, p.z);
      this.mesh.setMatrixAt(i, m1);
      this.a.array[i] = (1 - p.t) * 0.3 * p.k * Math.min(1, p.t * 8);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.a.needsUpdate = true;
  }
}
// ------------------------------------------------------------------ brass
export function partGeometry(f, id) {
  const h = assets.fam[f],
    a = geo(f, id),
    g = new THREE.BufferGeometry(),
    uv = new Float32Array(a.uv.length);
  for (let i = 0; i < a.n; i++) {
    uv[i * 2] = a.uv[i * 2] / h.aw;
    uv[i * 2 + 1] = a.uv[i * 2 + 1] / h.ah;
  }
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(v1);
  g.translate(-c.x, -c.y, -c.z);
  return g;
}
export class Casings {
  constructor() {
    this.sets = new Map();
  }
  set(f, id) {
    const k = f + id;
    let s = this.sets.get(k);
    if (!s) {
      const n = 48,
        m = new THREE.InstancedMesh(partGeometry(f, id), litMaterial({ map: assets.fam[f].tex, alphaTest: 0.5, gloss: 0.75 }), n);
      m.frustumCulled = false;
      m.count = 0;
      m.name = 'casings';
      G.scene.add(m);
      s = { m, p: [], n: 0, big: /12ga|50Cal/.test(id) };
      this.sets.set(k, s);
    }
    return (this.cur = s);
  }
  eject(pos, vel, quat, set = this.cur) {
    if (!set) return;
    const max = Math.min(48, G.q.casings || 10);
    if (set.p.length >= max) set.p.shift();
    const c = {
      p: pos.clone(),
      v: vel.clone(),
      q: quat.clone(),
      w: new V3((Math.random() - 0.5) * 30, 14 + Math.random() * 22, (Math.random() - 0.5) * 20),
      t: 0,
      fl: null,
      b: 0,
      wall: null,
      rest: false,
    };
    const f = G.world.floorAt?.(pos.x + vel.x * 0.3, pos.z + vel.z * 0.3, pos.y);
    c.fl = isFinite(f) ? f : pos.y - 1.6;
    const sp = Math.hypot(vel.x, vel.z) || 1;
    v1.set(vel.x / sp, 0, vel.z / sp);
    const h = G.world.raycast(pos, v1, 1.4, {});
    if (h) c.wall = { n: h.normal.clone(), d: h.normal.dot(h.point) };
    set.p.push(c);
  }
  update(dt) {
    for (const s of this.sets.values()) {
      const P = s.p;
      if (!P.length) {
        s.m.count = 0;
        s.m.visible = false;
        continue;
      }
      s.m.visible = true;
      let live = false;
      for (const c of P) {
        if (c.rest) continue;
        live = true;
        c.t += dt;
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        const a = c.w.length() * dt;
        q1.setFromAxisAngle(v1.copy(c.w).normalize(), a);
        c.q.premultiply(q1);
        if (c.wall) {
          const e = c.wall.n.dot(c.p) - c.wall.d;
          if (e < 0.012) {
            c.p.addScaledVector(c.wall.n, 0.012 - e);
            const vn = c.v.dot(c.wall.n);
            if (vn < 0) c.v.addScaledVector(c.wall.n, -1.45 * vn);
            c.w.multiplyScalar(0.7);
          }
        }
        const r = s.big ? 0.01 : 0.006;
        if (c.p.y < c.fl + r) {
          c.p.y = c.fl + r;
          if (c.v.y < -0.25) {
            if (c.b === 0) G.audio.play(s.big ? 'shell' : 'casing', { pos: c.p, vol: 0.5, own: true });
            c.b++;
            c.v.y *= -0.34;
            c.v.x *= 0.55;
            c.v.z *= 0.55;
            c.w.multiplyScalar(0.5);
          } else {
            c.rest = true;
            const y = Math.random() * 6.28;
            c.q.setFromEuler(new THREE.Euler(0, y, 0));
          }
        }
        if (c.t > 6) c.rest = true;
      }
      s.m.count = P.length;
      if (live || s.n !== P.length) {
        for (let i = 0; i < P.length; i++) {
          m1.compose(P[i].p, P[i].q, v2.set(1, 1, 1));
          s.m.setMatrixAt(i, m1);
        }
        s.m.instanceMatrix.needsUpdate = true;
      }
      s.n = P.length;
    }
  }
  clear() {
    for (const s of this.sets.values()) {
      s.p.length = 0;
      s.m.count = 0;
      s.m.visible = false;
    }
  }
}
// ------------------------------------------------------------------ magazines and gear that fall to the floor
export class Drops {
  constructor() {
    this.p = [];
  }
  add(mesh, pos, quat, vel, life = 14) {
    if (this.p.length > 3) this.kill(this.p.shift());
    mesh.position.copy(pos);
    mesh.quaternion.copy(quat);
    G.scene.add(mesh);
    const f = G.world.floorAt?.(pos.x, pos.z, pos.y);
    this.p.push({
      m: mesh,
      v: vel.clone(),
      w: new V3(3 + Math.random() * 2, Math.random() * 2 - 1, Math.random() * 3 - 1.5),
      fl: isFinite(f) ? f : pos.y - 1.6,
      t: 0,
      life,
      rest: false,
    });
  }
  kill(o) {
    o.m.removeFromParent();
  }
  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const o = this.p[i];
      o.t += dt;
      if (o.t > o.life) {
        this.kill(o);
        this.p.splice(i, 1);
        continue;
      }
      if (o.rest) continue;
      o.v.y -= 9.8 * dt;
      o.m.position.addScaledVector(o.v, dt);
      q1.setFromAxisAngle(v1.copy(o.w).normalize(), o.w.length() * dt);
      o.m.quaternion.premultiply(q1);
      if (o.m.position.y < o.fl + 0.02) {
        o.m.position.y = o.fl + 0.02;
        if (o.v.y < -0.6) {
          G.audio.play('magdrop', { pos: o.m.position, vol: 0.6, own: true });
          o.v.y *= -0.22;
          o.v.x *= 0.5;
          o.v.z *= 0.5;
          o.w.multiplyScalar(0.35);
        } else {
          o.rest = true;
          const e = new THREE.Euler().setFromQuaternion(o.m.quaternion, 'YXZ');
          o.m.rotation.set(0, e.y, Math.PI / 2, 'YXZ');
        }
      }
    }
  }
  clear() {
    for (const o of this.p) this.kill(o);
    this.p.length = 0;
  }
}
// ------------------------------------------------------------------ laser + light
export class Beam {
  constructor() {
    const lm = glowMaterial({
      uniforms: { uK: { value: 1 } },
      fragHead: 'uniform float uK;',
      fragAlbedo:
        'float w = 1.-abs(vUv.x*2.-1.); float dust=.55+.45*sin(vW.x*37.+vW.z*29.+vW.y*41.+uTime*2.); alb=vec4(uColor*(w*w*1.6*dust*mix(.9,.25,vUv.y))*uK,1.);',
    });
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.line = new THREE.Mesh(THREE.mergeGeometries([g, g.clone().rotateZ(Math.PI / 2)]), lm);
    lm.uniforms.uColor.value.set(0.95, 0.05, 0.03);
    this.line.frustumCulled = false;
    const dm = glowMaterial({
      fragAlbedo: 'vec2 p=vUv*2.-1.; float d=length(p); alb=vec4(uColor*(smoothstep(.34,.2,d)*5.+exp(-d*5.)*.9*(1.-smoothstep(.7,1.,d))),1.);',
    });
    dm.uniforms.uColor.value.set(1, 0.06, 0.03);
    this.dot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), dm);
    const sm = glowMaterial({
      uniforms: { uK: { value: 0.2 } },
      fragHead: 'uniform float uK;',
      fragAlbedo:
        'vec2 p=vUv*2.-1.; float d=length(p); float hot=exp(-d*d*14.), pool=(1.-smoothstep(.55,1.,d))*.30, ring=exp(-pow((d-.62)*9.,2.))*.10; alb=vec4(vec3(1.,.96,.84)*(hot+pool+ring)*uK,1.);',
    });
    this.spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm);
    this.spot.visible = false;
    this.line.visible = this.dot.visible = false;
    this.light = null;
    this.d = 6;
    this.n = new V3(0, 1, 0);
    this.pt = new V3();
    this.k = 0;
  }
  attach() {
    if (!this.line.parent) G.scene.add(this.line, this.dot, this.spot);
  }
  update(dt, on, light, from, dir) {
    // from: lamp position in the world
    this.attach();
    const c = G.camera.position;
    if (on || light) {
      if ((this.k++ & 1) === 0 || !this.has) {
        const h = G.world.raycast(c, dir, 40, {}),
          o = G.ops.raycast(c, dir, h ? h.dist : 40, G.player.op);
        this.d = o ? o.dist : h ? h.dist : 40;
        if (h && !o) this.n.copy(h.normal);
        else this.n.copy(dir).negate();
        this.has = true;
      }
      this.pt.copy(c).addScaledVector(dir, this.d);
    } else this.has = false;
    this.line.visible = this.dot.visible = !!on;
    if (on) {
      v1.copy(this.pt).sub(from);
      const L = v1.length();
      this.line.position.copy(from);
      this.line.quaternion.setFromUnitVectors(ZF, v1.divideScalar(L || 1));
      this.line.scale.set(0.0055, 0.0055, L);
      this.dot.position.copy(this.pt).addScaledVector(this.n, 0.006);
      const s = clamp(0.018 + this.d * 0.0035, 0.018, 0.075);
      this.dot.scale.setScalar(s);
      this.dot.lookAt(v2.copy(this.dot.position).add(this.n));
      this.dot.visible = this.d < 39;
    }
    if (light) {
      if (!this.light) this.light = G.lights.flash(from, [0, 0, 0], 6, Infinity, 0.5);
      const l = this.light,
        k = clamp(this.d - 0.55, 0.15, 8);
      l.x = c.x + dir.x * k;
      l.y = c.y + dir.y * k;
      l.z = c.z + dir.z * k;
      const s = light * clamp(1.05 - this.d * 0.055, 0.35, 0.9);
      l.c[0] = 0.72 * s;
      l.c[1] = 0.7 * s;
      l.c[2] = 0.62 * s;
      l.r = clamp(0.9 + this.d * 0.3, 1.1, 3.4);
      const h = this.spot;
      h.visible = this.d < 24;
      h.position.copy(this.pt).addScaledVector(this.n, 0.012);
      h.lookAt(v2.copy(h.position).add(this.n));
      h.scale.setScalar(clamp(this.d * 0.62, 0.35, 5));
      h.material.uniforms.uK.value = 0.16 * light * clamp(1.15 - this.d * 0.05, 0.25, 1);
    } else {
      this.spot.visible = false;
      if (this.light) {
        G.lights.remove(this.light);
        this.light = null;
      }
    }
  }
}
