// Light shafts. Each beam is a sheared box (hole rectangle swept along the sun). The fragment shader intersects the view ray with it, so thickness, inside views and overlaps are right.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { U, LIT_GLSL } from '../core/materials.js';
const V = THREE.Vector3,
  MAX = 128;
let ib, arr, mesh;
const list = [];
let dirty = false;
export const beams = {
  list,
  init(scene) {
    const b = new THREE.BoxGeometry(2, 2, 1).translate(0, 0, 0.5),
      g = new THREE.InstancedBufferGeometry();
    g.index = b.index;
    g.attributes.position = b.attributes.position;
    arr = new Float32Array(MAX * 16);
    ib = new THREE.InstancedInterleavedBuffer(arr, 16);
    const A = (n, s, o) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o));
    A('bO', 4, 0);
    A('bU', 4, 4);
    A('bV', 4, 8);
    A('bL', 4, 12);
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new V(), 1e4);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U },
      defines: { DYN: 1, PCF: 0 },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 bO,bU,bV,bL; varying vec3 vP; varying vec3 vW; flat varying vec3 vC; flat varying vec4 vQ; flat varying float vLen;
        void main(){ vec3 p=position; vec3 w=bO.xyz+bU.xyz*p.x+bV.xyz*p.y+bL.xyz*p.z; vW=w; vP=p;
          // camera in beam space (columns U,V,L are not orthogonal: solve with cross products)
          vec3 r=cameraPosition-bO.xyz, cx=cross(bV.xyz,bL.xyz), cy=cross(bL.xyz,bU.xyz), cz=cross(bU.xyz,bV.xyz); float D=1./dot(bU.xyz,cx); vC=vec3(dot(r,cx),dot(r,cy),dot(r,cz))*D; vQ=vec4(bO.w,bU.w,bV.w,bL.w); vLen=length(bL.xyz);
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 vP; varying vec3 vW; flat varying vec3 vC; flat varying vec4 vQ; flat varying float vLen; ${LIT_GLSL}
        void main(){ bool ins=abs(vC.x)<1.&&abs(vC.y)<1.&&vC.z>0.&&vC.z<1.; if(gl_FrontFacing==ins) discard;
          vec3 d=vP-vC; float wl=length(vW-cameraPosition); float t0,t1;
          vec2 zt=(vec2(0.,1.)-vC.z)/(abs(d.z)<1e-5?1e-5:d.z); t0=min(zt.x,zt.y); t1=max(zt.x,zt.y);
          if(vQ.y>.5){ float a=dot(d.xy,d.xy)+1e-9,b=dot(vC.xy,d.xy),c=dot(vC.xy,vC.xy)-1.,q=b*b-a*c; if(q<=0.) discard; q=sqrt(q); t0=max(t0,(-b-q)/a); t1=min(t1,(-b+q)/a); }
          else { vec2 i=1./(abs(d.xy)+1e-6)*(step(0.,d.xy)*2.-1.), a=(-1.-vC.xy)*i, b=(1.-vC.xy)*i; vec2 mn=min(a,b), mx=max(a,b); t0=max(t0,max(mn.x,mn.y)); t1=min(t1,min(mx.x,mx.y)); }
          t0=max(t0,0.); if(t1<=t0) discard; float len=(t1-t0)*wl; vec3 m=vC+d*(t0+t1)*.5; float s=vQ.z;
          float k=1.-exp(-len*s); float e=1.-max(abs(m.x),abs(m.y)); k*=vQ.y>.5?1.:smoothstep(0.,.35,e); k*=smoothstep(0.,.03,m.z)*mix(1.,.3,m.z)*(1.-smoothstep(.86,1.,m.z)*.55);
          vec3 wp=mix(cameraPosition,vW,(t0+t1)*.5); float n=sin(wp.x*3.1+uTime*.21+sin(wp.y*2.3-uTime*.13)*1.7)*sin(wp.z*2.7-uTime*.17+wp.y*1.9); float n2=sin(wp.x*9.7-uTime*.5+wp.y*7.1)*sin(wp.z*8.3+uTime*.37-wp.y*5.); k*=.84+.2*n+.16*n2;
          gl_FragColor=vec4(uSunCol*vQ.x*k,1.); }`,
    });
    mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 20;
    mesh.visible = false;
    scene.add(mesh);
    this.mesh = mesh;
  },
  // sources. half axes hu,hv world vectors
  addRect(id, c, hu, hv, gain = 1) {
    const b = { id, x: c.x, y: c.y, z: c.z, hu: hu.clone(), hv: hv.clone(), round: 0, on: true, stat: true, gain, len: 0, born: 0 };
    list.push(b);
    this.solve(b);
    return b;
  },
  // p, q: the wall and, for a hole in the boards of an opening, that opening. solve() asks there whether the hole still exists
  addHole(c, au, av, r, gain = 1, rv = 0, p = null, q = null) {
    if (rv)
      this.drop(
        b =>
          !b.stat &&
          Math.abs((b.x - c.x) * au.x + (b.y - c.y) * au.y + (b.z - c.z) * au.z) < r &&
          Math.abs((b.x - c.x) * av.x + (b.y - c.y) * av.y + (b.z - c.z) * av.z) < rv &&
          Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) < r + rv,
      ); // merges with a close neighbour
    let dyn = 0,
      old = null;
    for (const b of list) {
      if (b.stat || b.gone) continue;
      dyn++;
      if (!old || b.born < old.born) old = b;
      if (b.p !== p || b.q !== q) continue;
      const d = Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z);
      if (d < Math.max(b.r, r) * 0.9 + 0.03 && Math.abs(b.hu.dot(au)) > b.r * 0.9) {
        const R = Math.min(1.2, Math.max(b.r, r, Math.sqrt(b.r * b.r + r * r)));
        if (r > b.r) {
          b.x = c.x;
          b.y = c.y;
          b.z = c.z;
        }
        b.r = R;
        b.hu.copy(au).multiplyScalar(R);
        b.hv.copy(av).multiplyScalar(R);
        b.gain = gain;
        this.solve(b);
        return b;
      }
    }
    let b;
    if (dyn >= Math.min(MAX - 40, G.q.beams + 10)) b = old;
    else {
      b = { hu: new V(), hv: new V() };
      list.push(b);
    }
    b.id = null;
    b.stat = b.gone = false;
    b.p = p;
    b.q = q;
    b.x = c.x;
    b.y = c.y;
    b.z = c.z;
    b.r = r;
    b.hu.copy(au).multiplyScalar(r);
    b.hv.copy(av).multiplyScalar(rv || r);
    b.round = rv ? 0 : 1;
    b.on = true;
    b.gain = gain;
    b.born = G.time;
    this.solve(b);
    return b;
  },
  // trace() may move or resize a shaft with its hole, or set gone when nothing is left of the hole
  solve(b) {
    if (b.gone) return;
    dirty = true;
    b.len = this.trace ? this.trace(b) : 0;
  }, // world supplies trace(): 0 = no sun here
  setOn(id, on) {
    for (const b of list)
      if (b.id === id && b.on !== on) {
        b.on = on;
        dirty = true;
      }
  },
  touch(min, max) {
    const s = U.uSunDir.value;
    for (const b of list) {
      const m = b.len || 14,
        x1 = b.x - s.x * m,
        y1 = b.y - s.y * m,
        z1 = b.z - s.z * m,
        x2 = b.x + s.x * 6,
        y2 = b.y + s.y * 6,
        z2 = b.z + s.z * 6;
      if (
        Math.min(x1, x2) - 0.6 > max[0] ||
        Math.max(x1, x2) + 0.6 < min[0] ||
        Math.min(y1, y2) - 0.6 > max[1] ||
        Math.max(y1, y2) + 0.6 < min[1] ||
        Math.min(z1, z2) - 0.6 > max[2] ||
        Math.max(z1, z2) + 0.6 < min[2]
      )
        continue;
      this.solve(b);
    }
  },
  drop(pred) {
    for (let i = list.length - 1; i >= 0; i--)
      if (pred(list[i])) {
        list.splice(i, 1);
        dirty = true;
      }
  },
  update() {
    if (!dirty) return;
    dirty = false;
    this.drop(b => b.gone);
    dirty = false;
    const s = U.uSunDir.value;
    let n = 0;
    for (const b of list) {
      if (!b.on || b.len < 0.15 || n >= MAX) continue;
      const o = n * 16,
        big = b.round ? b.r : Math.min(b.hu.length(), b.hv.length());
      arr[o] = b.x;
      arr[o + 1] = b.y;
      arr[o + 2] = b.z;
      const thin = 0.05 / (big + 0.05);
      arr[o + 3] = (0.19 + 1.7 * thin) * b.gain;
      arr[o + 4] = b.hu.x;
      arr[o + 5] = b.hu.y;
      arr[o + 6] = b.hu.z;
      arr[o + 7] = b.round;
      arr[o + 8] = b.hv.x;
      arr[o + 9] = b.hv.y;
      arr[o + 10] = b.hv.z;
      arr[o + 11] = (0.55 / (big + 0.02)) * (0.6 + big * 0.5);
      arr[o + 12] = -s.x * b.len;
      arr[o + 13] = -s.y * b.len;
      arr[o + 14] = -s.z * b.len;
      arr[o + 15] = 0;
      n++;
    }
    mesh.geometry.instanceCount = n;
    mesh.visible = n > 0;
    ib.clearUpdateRanges();
    ib.addUpdateRange(0, n * 16);
    ib.needsUpdate = true;
  },
};
