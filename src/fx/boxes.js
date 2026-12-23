// Instanced boxes with free size, rotation, texture layer and optional corner jitter (rubble). Used for timber framing, steel frames, planks and debris.
import * as THREE from 'three';
import { litMaterial } from '../core/materials.js';
import { shadowMat } from '../destruct/skins.js';
export const BS = 19; // pos3 size3 quat4 layer tint jitter seed emis rect4 (rect: u0,v0,du,dv ; du=0 -> tile at 64 texel/m)
const HEAD = `attribute vec3 iPos,iSize; attribute vec4 iQuat,iMisc,iRect; varying vec2 vTe;
vec3 qr(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }`;
const CORE = `vec3 p0=position; float sd=iMisc.z; if(iMisc.y>0.){ vec3 s0=sign(p0); float k=dot(s0,vec3(1.,2.7,5.3))+sd*17.; p0+=(fract(sin(vec3(k,k*1.7+1.,k*2.3+2.))*437.58)-.5)*iMisc.y; } vec3 lp=p0*iSize;`;
let mat = null,
  smat = null;
export const setGrainV = (a, b) => mat.uniforms.uGrainV.value.set(a, b);
export function boxMats(texArray) {
  if (mat) {
    mat.uniforms.mapArr.value = texArray;
    return;
  }
  mat = litMaterial({
    mapArray: texArray,
    gloss: 0.08,
    uniforms: { uGrainV: { value: new THREE.Vector2(-1, -1) } },
    vertHead: HEAD + 'uniform vec2 uGrainV;',
    vertBody:
      CORE +
      `
    vec3 as=abs(position*2.*iSize); vec2 q=abs(normal.x)>.5?lp.zy:abs(normal.y)>.5?lp.xz:lp.xy; vec2 f01=(abs(normal.x)>.5?position.zy:abs(normal.y)>.5?position.xz:position.xy)+.5;
    vec2 ext=abs(normal.x)>.5?iSize.zy:abs(normal.y)>.5?iSize.xz:iSize.xy; bool gv=layer==uGrainV.x||layer==uGrainV.y; if(gv?ext.x>ext.y*1.3:(iMisc.y<=0.&&ext.y>ext.x*1.5)) q=q.yx;
    vUv=iRect.z>0.?iRect.xy+f01*iRect.zw:q*.5+fract(sd*vec2(.371,.739)); transformed=iPos+qr(iQuat,lp); objNormal=qr(iQuat,normal); vTe=vec2(iMisc.x,iMisc.w);`,
    fragHead: 'varying vec2 vTe;',
    fragAlbedo: 'alb.rgb*=vTe.x; emis+=vTe.y; if(vTe.y>0.) alb.rgb*=mix(vec3(1.),vec3(1.6,.7,.3),min(1.,vTe.y));',
  });
  smat = shadowMat(HEAD, CORE + 'transformed=iPos+qr(iQuat,lp);');
}
export class BoxBatch {
  constructor(cap, cast) {
    this.cap = cap;
    this.n = 0;
    this.a = new Float32Array(cap * BS);
    const b = new THREE.BoxGeometry(1, 1, 1),
      g = (this.g = new THREE.InstancedBufferGeometry());
    g.index = b.index;
    g.attributes.position = b.attributes.position;
    g.attributes.normal = b.attributes.normal;
    g.attributes.uv = b.attributes.uv;
    this.ib = new THREE.InstancedInterleavedBuffer(this.a, BS);
    this.ib.setUsage(THREE.DynamicDrawUsage);
    const A = (n, s, o) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ib, s, o));
    A('iPos', 3, 0);
    A('iSize', 3, 3);
    A('iQuat', 4, 6);
    A('layer', 1, 10);
    A('iMisc', 4, 11);
    A('iRect', 4, 15);
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    if (cast) {
      this.mesh.layers.enable(2);
      this.mesh.userData.shadowMat = smat;
    }
  }
  set(i, x, y, z, sx, sy, sz, qx, qy, qz, qw, layer, tint, jit, seed, emis, r) {
    const a = this.a;
    let o = i * BS;
    a[o++] = x;
    a[o++] = y;
    a[o++] = z;
    a[o++] = sx;
    a[o++] = sy;
    a[o++] = sz;
    a[o++] = qx;
    a[o++] = qy;
    a[o++] = qz;
    a[o++] = qw;
    a[o++] = layer;
    a[o++] = tint;
    a[o++] = jit;
    a[o++] = seed;
    a[o++] = emis;
    if (r) {
      a[o++] = r[0];
      a[o++] = r[1];
      a[o++] = r[2];
      a[o] = r[3];
    } else a[o] = a[o + 1] = a[o + 2] = a[o + 3] = 0;
  }
  push(...v) {
    if (this.n >= this.cap) return false;
    this.set(this.n++, ...v);
    return true;
  }
  commit(n = this.n) {
    this.n = n;
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
    if (!n) return;
    this.ib.clearUpdateRanges();
    this.ib.addUpdateRange(0, n * BS);
    this.ib.needsUpdate = true;
  }
}
