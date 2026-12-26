// The realistic guns (tools/guns/real): their geometry in three sizes, their pictures as two texture arrays, and what they look like under the light of the
// house. Everything else about a gun (parts, sockets, bones, hands, stats) is the same as for the others.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { loadPacked } from '../core/bin.js';
/** how much of it: 0 in somebody's hands across the room, 1 close, 2 every triangle there is and the large pictures */
export const FAR = 0,
  LITE = 1,
  FULL = 2;
/** what the player's own eyes, and the workshop, get on this machine */
export const mine = () => (G.q?.tier === 'high' ? FULL : LITE);
const arr = (data, n, layers, srgb) => {
  const t = new THREE.DataArrayTexture(data, n, n, layers);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = G.q?.tier === 'low' ? 2 : 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
async function pixels(url, w, h) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('gun picture ' + url + ' ' + r.status);
  const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
    c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }),
    g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(b, 0, 0, w, h);
  b.close?.();
  return new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
}
/** {bin, a: colour + occlusion, b: normal x y, roughness, metal} */
export async function loadSet(root, F, full) {
  const n = full ? F.fullSize : G.q?.tier === 'low' ? F.size / 2 : F.size,
    L = F.layers,
    A = new Uint8Array(n * n * L * 4),
    B = new Uint8Array(n * n * L * 4),
    A4 = new Uint32Array(A.buffer),
    bin = loadPacked(root + (full ? F.full : F.bin) + '.json');
  for (let l = 0; l < L; l++) {
    // one after the other: a decoded picture is up to 56 MB
    const at = root + (F.pics?.[l] || `${F.src}|_${l}`).replace('|', full ? '_full' : ''), // some are another gun's
      [c, d] = [await pixels(`${at}.webp`, n, n), await pixels(`${at}d.webp`, n * 3, n * 2)];
    let o = l * n * n;
    for (let y = 0; y < n; y++)
      for (let x = 0, p = y * n, q = y * n * 3, r = q + n * n * 3; x < n; x++, o++, p++, q++, r++) {
        A4[o] = (c[p] & 0xffffff) | ((d[r + n] & 255) << 24);
        const k = o * 4;
        B[k] = d[q];
        B[k + 1] = d[q + n];
        B[k + 2] = d[q + 2 * n];
        B[k + 3] = d[r];
      }
    await new Promise(r => setTimeout(r));
  }
  return { bin: await bin, a: arr(A, n, L, true), b: arr(B, n, L, false) };
}
/** e: a part's entry in the manifest */
export function decode(bin, e, far) {
  const n = e.n,
    [x, y, z, s] = e.q,
    q = new Int16Array(bin, e.o[0], n * 3),
    pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) {
    pos[i] = q[i] * s + x;
    pos[i + 1] = q[i + 1] * s + y;
    pos[i + 2] = q[i + 2] * s + z;
  }
  const u = new Uint16Array(bin, e.o[3], n * 2),
    uv = Float32Array.from(u, v => v / 65535),
    ix = far ? e.far : e.i;
  return {
    n,
    pos,
    nor: new Int16Array(bin, e.o[1], n * 3),
    tan: new Int8Array(bin, e.o[2], n * 4),
    uv,
    grp: new Uint8Array(bin, e.o[4], n),
    cls: new Uint8Array(bin, e.o[5], n),
    gl: new Uint8Array(bin, e.o[6], n), // the layer
    idx: new Uint16Array(bin, ix[0], ix[1]),
    big: ix[1],
  };
}
// ---- shader. The normal is baked against these tangents. gloss: the exponent of the house's highlights, from the roughness of the picture
export const PBR_VH = `attribute vec4 tng; varying vec4 vT; flat varying float vLy;`,
  PBR_VB = `vLy = aux.z; vT = vec4(mat3(modelMatrix)*(mat3(bm)*tng.xyz), tng.w);`,
  PBR_VB1 = `vLy = aux.z; vT = vec4(mat3(modelMatrix)*tng.xyz, tng.w);`,
  PBR_FH = `varying vec4 vT; flat varying float vLy; uniform highp sampler2DArray uGA, uGB; uniform float uLums[8], uEnv; float paint = 0.; float gRough = .5; vec3 gF0 = vec3(.04);`,
  // cl: what kind of thing, as in build.js. PAINT: the colours of the workshop go over steel and polymer, worn edges stay bare
  PBR_FA = `if(cl==0){ vec4 A = texture(uGA, vec3(vUv, vLy)), B = texture(uGB, vec3(vUv, vLy)); alb = vec4(A.rgb, 1.); ao = A.a; gRough = clamp(B.b, .08, 1.); gMetal = B.a;
      // the pictures are made for a studio. In a lived-in room dark steel is near black with light running along it; bright steel and brass stay as they are
      alb.rgb *= mix(.80, pow(max(dot(alb.rgb,vec3(.3,.6,.1)),.004), .45), gMetal);
      vec3 T = normalize(vT.xyz - n*dot(n, vT.xyz)); vec2 t = B.rg*2.007874-1.007874; gNg = n; n = normalize(T*t.x + cross(n, T)*vT.w*t.y + n*sqrt(max(.03, 1.-dot(t,t)))); }
    else { alb = vec4(.02,.021,.024,1.); gRough = .1; gMetal = 0.; }`,
  PBR_FB = `if(cl==0){ if(paint > 0.){ gMetal = mix(gMetal, uFin.w > .5 ? 1. : 0., paint); gRough = mix(gRough, clamp(gRough*.55 + (.95-uFin.z)*.42, .16, .8), paint); }
      gF0 = mix(vec3(.04), alb.rgb, gMetal); float r2 = gRough*gRough; gloss = pow(clamp((2./(r2*r2)-6.)/520., 0., 1.), .3333); }`,
  /* What the steel mirrors. There is no picture of the room to look up, so it is made from what is known: the light where the look goes, brighter above, a dark band at
     the horizon, a lamp or a window somewhere. The rougher the surface, the softer all of it */
  PBR_FL = `if(int(vA.y+.5)==0){ vec3 rf = reflect(-V,n); float nv = clamp(dot(n,V),.001,1.), up = rf.y, w = atan(rf.x,rf.z), s = gRough;
      vec3 e = gridAll(vW + rf*.9, rf); float sky = mix(smoothstep(-.35,.75,up), .5+.35*up, s), hz = 1.-.55*(1.-s)*exp(-pow((up+.08)*mix(7.,2.4,s),2.));
      float a = .5+.5*sin(w*2.+.7), pane = smoothstep(mix(.10,.55,s), 0., abs(up-.46))*smoothstep(mix(.55,.1,s), mix(.75,1.,s), a), strip = smoothstep(mix(.05,.4,s),0.,abs(up-.86));
      vec3 en = e*(.05+1.25*sky*mix(sky,1.,.25)*hz + (pane*1.7+strip*1.2)*mix(1.,.28,s));
      vec4 k = s*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float q = min(k.x*k.x, exp2(-9.28*nv))*k.x+k.y; vec2 br = vec2(-1.04,1.04)*q+k.zw;
      c += en*(gF0*br.x+br.y)*mix(1.,ao,.8)*uEnv; }`;
