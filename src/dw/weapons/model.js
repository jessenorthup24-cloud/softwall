// Browser-only: gun visuals. One draw call per gun (+1 for optic glass): every vertex carries its part index, moving parts are matrices in a uniform array.
import * as THREE from 'three';
import { G, bytes } from '../core/ctx.js';
export const MAXP = 7;
const cache = {},
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _v = new THREE.Vector3(),
  one = new THREE.Vector3(1, 1, 1);
export function loadModel(id) {
  return (cache[id] ||= build(id).catch(e => {
    delete cache[id];
    throw e;
  }));
}
export const ready = id => cache[id]?.data || null;
async function build(id) {
  const b = await bytes(`assets/guns/${id}.bin`),
    dv = new DataView(b),
    n = dv.getUint32(0, true),
    h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  let o = 4 + n;
  const i16 = new Int16Array(b.slice(o, o + h.nv * 16)),
    u8 = new Uint8Array(i16.buffer),
    i8 = new Int8Array(i16.buffer),
    u16 = new Uint16Array(i16.buffer),
    idx = new Uint16Array(b.slice(o + h.nv * 16, o + h.nv * 16 + h.ni * 2));
  o += h.nv * 16 + h.ni * 2;
  o += (4 - (o % 4)) % 4;
  const png = await createImageBitmap(new Blob([new Uint8Array(b, o)], { type: 'image/png' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    imageOrientation: 'none',
  });
  const tex = new THREE.Texture(png);
  tex.flipY = false;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const names = [...new Set(h.parts.map(p => p.name))],
    pos = new Float32Array(h.nv * 3),
    nrm = new Float32Array(h.nv * 3),
    uv = new Float32Array(h.nv * 2),
    aux = new Float32Array(h.nv * 3);
  const low = G.q?.name === 'low';
  const out = [[], []];
  for (const p of h.parts) {
    const k = names.indexOf(p.name);
    for (let i = p.v0; i < p.v0 + p.nv; i++) {
      for (let a = 0; a < 3; a++) {
        pos[i * 3 + a] = i16[i * 8 + a] / 20000;
        nrm[i * 3 + a] = i8[i * 16 + 8 + a] / 127;
      }
      aux[i * 3] = u8[i * 16 + 11] / 255;
      aux[i * 3 + 1] = i16[i * 8 + 3] / 255;
      aux[i * 3 + 2] = k;
      uv[i * 2] = u16[i * 8 + 6] / 65535;
      uv[i * 2 + 1] = u16[i * 8 + 7] / 65535;
    }
    const L = out[p.glass ? 1 : 0],
      c = low ? p.lo : p.ni;
    for (let i = 0; i < c; i++) L.push(idx[p.i0 + i] + p.v0);
  }
  const A = {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(nrm, 3),
    uv: new THREE.BufferAttribute(uv, 2),
    aux: new THREE.BufferAttribute(aux, 3),
  };
  const geo = out.map(L => {
    if (!L.length) return null;
    const g = new THREE.BufferGeometry();
    for (const k in A) g.setAttribute(k, A[k]);
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(L), 1));
    const m = G.arsenal.sockets[id].bbox;
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...m[0]), new THREE.Vector3(...m[1])).expandByScalar(0.12);
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    return g;
  });
  return (cache[id].data = { id, names, pivots: names.map(n => h.parts.find(p => p.name === n).pivot), geo, tex });
}
const HEAD = `attribute vec3 aux; uniform mat4 parts[${MAXP}]; varying vec2 vAux;\n`;
function patch(mat, U, depth) {
  mat.onBeforeCompile = s => {
    s.uniforms.parts = U;
    s.vertexShader =
      HEAD +
      s.vertexShader
        .replace('#include <begin_vertex>', 'mat4 pm = parts[int(aux.z + .5)]; vAux = aux.xy; vec3 transformed = (pm * vec4(position, 1.)).xyz;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = mat3(parts[int(aux.z + .5)]) * objectNormal;');
    if (!depth)
      s.fragmentShader =
        'varying vec2 vAux;\n' +
        s.fragmentShader
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vAux.x;')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vAux.y * 1.6;');
  };
  mat.customProgramCacheKey = () => 'gun' + (depth ? 'd' : '');
  return mat;
}
export class GunModel {
  constructor(data) {
    this.data = data;
    this.object = new THREE.Group();
    const U = (this.U = { value: Array.from({ length: MAXP }, () => new THREE.Matrix4()) });
    data.pivots.forEach((p, i) => U.value[i].makeTranslation(...p));
    const mat = (this.mat = patch(new THREE.MeshStandardMaterial({ map: data.tex, roughness: 1, metalness: 0.08, envMapIntensity: 1.1 }), U));
    const m = (this.mesh = new THREE.Mesh(data.geo[0], mat));
    m.castShadow = true;
    m.receiveShadow = true;
    m.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, true);
    this.object.add(m);
    if (data.geo[1]) {
      const g = (this.glass = new THREE.Mesh(
        data.geo[1],
        patch(new THREE.MeshStandardMaterial({ map: data.tex, transparent: true, depthWrite: false, roughness: 0.2, side: THREE.DoubleSide }), U),
      ));
      this.object.add(g);
    }
  }
  /** offset (gun space) and rotation (axis-angle about the pivot) of a named part; scale 0 hides it */
  part(name, x = 0, y = 0, z = 0, ax = 0, ay = 0, az = 0, s = 1) {
    const i = this.data.names.indexOf(name);
    if (i < 0) return;
    const p = this.data.pivots[i],
      a = Math.hypot(ax, ay, az);
    if (a > 1e-5) _q.setFromAxisAngle(_v.set(ax / a, ay / a, az / a), a);
    else _q.identity();
    _m.compose(_v.set(p[0] + x, p[1] + y, p[2] + z), _q, one);
    if (s !== 1) _m.scale(_v.set(s, s, s));
    this.U.value[i].copy(_m);
  }
  /** put a part at an arbitrary gun-space rigid pose (hand carried magazine) */
  partAt(name, pos, quat) {
    const i = this.data.names.indexOf(name);
    if (i >= 0) this.U.value[i].compose(_v.fromArray(pos), _q.fromArray(quat), one);
  }
  /** loose round between the fingers while loading */
  round(on, d, pos, quat) {
    let r = this.rd;
    if (!r) {
      if (!on) return;
      const [ra, l] = d.case;
      const g = new THREE.CylinderGeometry(ra, ra, l, 8);
      g.rotateX(Math.PI / 2);
      const g2 = new THREE.CylinderGeometry(ra * 1.06, ra * 1.06, l * 0.28, 8);
      g2.rotateX(Math.PI / 2);
      r = this.rd = new THREE.Group();
      const brass = new THREE.MeshStandardMaterial({ color: 0xd2a04a, metalness: 0.8, roughness: 0.35 }),
        hull = d.pellets > 1 ? new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.6 }) : brass;
      const n = d.act === 'revolver' ? 6 : d.act === 'break' ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283,
          k = n > 2 ? 0.013 : n > 1 ? 0.011 : 0;
        const m = new THREE.Mesh(g, hull),
          c = new THREE.Mesh(g2, brass);
        m.position.set(Math.cos(a) * k, Math.sin(a) * k, 0);
        c.position.set(Math.cos(a) * k, Math.sin(a) * k, -l * 0.37);
        r.add(m, c);
      }
      this.object.add(r);
    }
    r.visible = on;
    if (on) {
      r.position.fromArray(pos);
      r.quaternion.fromArray(quat);
    }
  }
  has(name) {
    return this.data.names.includes(name);
  }
  dispose() {
    this.object.removeFromParent();
    this.mat.dispose();
    this.mesh.customDepthMaterial.dispose();
    this.glass?.material.dispose();
  }
}
/** loose magazine: same vertices, only the triangles of the mag part */
export function magProp(d) {
  const k = d.names.indexOf('mag');
  if (k < 0) return null;
  if (!d.magGeo) {
    const g = d.geo[0],
      L = [],
      ix = g.index.array,
      ax = g.attributes.aux;
    for (let i = 0; i < ix.length; i += 3) if (Math.round(ax.getZ(ix[i])) === k) L.push(ix[i], ix[i + 1], ix[i + 2]);
    if (!L.length) return null;
    const m = (d.magGeo = new THREE.BufferGeometry());
    for (const n of ['position', 'normal', 'uv']) m.setAttribute(n, g.attributes[n]);
    m.setIndex(L);
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.3);
    d.magMat = new THREE.MeshStandardMaterial({ map: d.tex, roughness: 0.6 });
  }
  const o = new THREE.Group(),
    m = new THREE.Mesh(d.magGeo, d.magMat);
  m.castShadow = true;
  o.add(m);
  return o;
}
