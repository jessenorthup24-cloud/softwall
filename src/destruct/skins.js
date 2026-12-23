// Materials + vertex format for every "skin" (wall faces, falling chunks, barricades, steel, glass). See mask.js for the damage encoding.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { U, litMaterial } from '../core/materials.js';
import { atlas, TX } from './mask.js';
export const STRIDE = 27;
// 0 pos3 | 3 normal3 | 6 uv2 | 8 layer | 9 eao4 (metres to left,right,bottom,top edge; +9 when no corner there) | 13 muv2 (atlas texels) | 15 aux4 (channel, core layer, thickness m, back layer) | 19 tan4 (dir of +mask-x, sign of +mask-y) | 23 rect4 (atlas texel bounds)
export class SkinBuffer {
  constructor(quads, dynamic) {
    this.cap = quads;
    this.n = 0;
    this.a = new Float32Array(quads * 4 * STRIDE);
    this.ib = new THREE.InterleavedBuffer(this.a, STRIDE);
    if (dynamic) this.ib.setUsage(THREE.DynamicDrawUsage);
    this.free = [];
  }
  geometry(index) {
    const g = new THREE.BufferGeometry(),
      A = (n, s, o) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ib, s, o));
    A('position', 3, 0);
    A('normal', 3, 3);
    A('uv', 2, 6);
    A('layer', 1, 8);
    A('eao', 4, 9);
    A('muv', 2, 13);
    A('aux', 4, 15);
    A('tanu', 4, 19);
    A('mrect', 4, 23);
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    return g;
  }
  alloc() {
    return this.free.length ? this.free.pop() : this.n < this.cap ? this.n++ : -1;
  }
  release(q) {
    if (q < 0) return;
    const o = q * 4 * STRIDE;
    for (let k = 0; k < 4; k++) {
      this.a[o + k * STRIDE] = 0;
      this.a[o + k * STRIDE + 1] = -500;
      this.a[o + k * STRIDE + 2] = 0;
    }
    this.free.push(q);
    this.touch(q);
  }
  touch(q) {
    this.ib.addUpdateRange(q * 4 * STRIDE, 4 * STRIDE);
    this.ib.needsUpdate = true;
  }
}
/* write one quad. O = corner of the surface plane (vector array), U,V,N basis arrays, w = offset along N. side +1 (faces +N) or -1.
   m: {s: mask surface, ch, layer, core, back, thick, uvx, uvy (tile uv of the surface origin), uvsx (sign), eao:[l,r,b,t] offsets, du, dv: metres from mask surface origin to panel (0,0)} */
export function writeQuad(b, q, O, U_, V_, N, w, side, u0, v0, u1, v1, m, W, H) {
  const a = b.a;
  let o = q * 4 * STRIDE;
  const us = side > 0 ? [u0, u1, u1, u0] : [u1, u0, u0, u1],
    vs = [v0, v0, v1, v1],
    s = m.s,
    e = m.eao;
  for (let k = 0; k < 4; k++, o += STRIDE) {
    const u = us[k],
      v = vs[k];
    for (let i = 0; i < 3; i++) {
      a[o + i] = O[i] + U_[i] * u + V_[i] * v + N[i] * w;
      a[o + 3 + i] = N[i] * side;
      a[o + 19 + i] = U_[i];
    }
    a[o + 6] = (m.uvx + u * 0.5) * side;
    a[o + 7] = m.uvy + v * 0.5;
    a[o + 8] = m.layer;
    if (e) {
      a[o + 9] = u + e[0];
      a[o + 10] = W - u + e[1];
      a[o + 11] = v + e[2];
      a[o + 12] = H - v + e[3];
    } else a[o + 9] = a[o + 10] = a[o + 11] = a[o + 12] = 9;
    a[o + 13] = s ? s.ax + (u + (m.du || 0)) * TX : 0;
    a[o + 14] = s ? s.ay + (v + (m.dv || 0)) * TX : 0;
    a[o + 15] = m.ch || 0;
    a[o + 16] = m.core ?? m.layer;
    a[o + 17] = m.thick ?? 0.02;
    a[o + 18] = m.back ?? m.layer;
    a[o + 22] = side;
    if (s) {
      a[o + 23] = s.ax + 0.02;
      a[o + 24] = s.ay + 0.02;
      a[o + 25] = s.ax + s.cols - 0.02;
      a[o + 26] = s.ay + s.rows - 0.02;
    }
  }
  b.touch(q);
}
export function quadIndex(quads) {
  const I = new Uint32Array(quads * 6);
  for (let i = 0, v = 0, k = 0; i < quads; i++, v += 4) {
    I[k++] = v;
    I[k++] = v + 1;
    I[k++] = v + 2;
    I[k++] = v;
    I[k++] = v + 2;
    I[k++] = v + 3;
  }
  return new THREE.BufferAttribute(I, 1);
}
const AO = /* glsl */ `{ vec4 e = exp(-vEao*vec4(5.,5.,5.,5.)); ao *= 1. - .42*max(max(e.x,e.y),max(e.z,e.w)) - .12*min(1.,e.x*e.z+e.y*e.z+e.x*e.w+e.y*e.w); }`;
export const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`;
const MASKV = `attribute vec4 eao; attribute vec2 muv; attribute vec4 aux, tanu, mrect; varying vec4 vEao; varying vec2 vM; varying vec3 vRay; flat varying vec4 vAux, vTan, vRect;`;
const MASKB = `vEao=eao; vM=muv; vAux=aux; vTan=tanu; vRect=mrect; { vec3 V_=cross(normal,tanu.xyz)*tanu.w, r_=position-cameraPosition; vRay=vec3(dot(r_,tanu.xyz),dot(r_,V_),dot(r_,normal)); }`;
const MASKF = `uniform highp sampler2D uMask; uniform vec2 uMaskInv; varying vec4 vEao; varying vec2 vM; varying vec3 vRay; flat varying vec4 vAux, vTan, vRect;
float dm(vec2 m){ vec2 r=texture(uMask,clamp(m,vRect.xy,vRect.zw)*uMaskInv).rg; return vAux.x<.5?r.r:r.g; }
vec2 sn(vec2 m){ return (floor(m*2.)+.5)*.5; }`;
export let mats = null;
const maskU = { uMask: { value: null }, uMaskInv: { value: atlas.inv } };
export function shadowMat(vertHead, vertBody, frag, defs) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...maskU },
    defines: defs || {},
    vertexShader: `${vertHead || ''} void main(){ vec3 transformed=position; vec3 objNormal=normal; ${vertBody || ''} gl_Position=projectionMatrix*viewMatrix*vec4(transformed,1.); }`,
    fragmentShader: frag || 'void main(){ gl_FragColor=vec4(1.); }',
  });
}
export function makeMaterials(texArray) {
  maskU.uMask.value = atlas.tex;
  if (mats) {
    mats.solid.uniforms.mapArr.value = mats.holed.uniforms.mapArr.value = mats.glass.uniforms.mapArr.value = texArray;
    return mats;
  }
  const solid = litMaterial({
    mapArray: texArray,
    gloss: 0.12,
    vertHead: 'attribute vec4 eao; varying vec4 vEao;',
    vertBody: 'vEao=eao;',
    fragHead: 'varying vec4 vEao;',
    fragAlbedo: AO,
  });
  // ---- the damaged wall shader. Hole pixels march through the board thickness against the mask, so every edge has real depth.
  const holed = litMaterial({
    mapArray: texArray,
    gloss: 0.1,
    side: THREE.DoubleSide,
    uniforms: maskU,
    vertHead: MASKV,
    vertBody: MASKB,
    fragHead: MASKF + NOISE,
    fragAlbedo: /* glsl */ `
    vec2 gx=dFdx(vUv), gy=dFdy(vUv), pm=sn(vM), px=floor(vM*2.); bool front=gl_FrontFacing; vec3 Tu=vTan.xyz, Tv=cross(front?n:-n,vTan.xyz)*vTan.w;
    float d=dm(pm), th=vAux.z, rn=max(abs(vRay.z),.05); vec2 off=vRay.xy/rn*th*${TX.toFixed(1)}; float md=max(abs(off.x),abs(off.y)); bool rim=false; float dep=0.;
    vec2 hitp=pm;
    if(front){
      if(d>=.5){ // hole: look for the board's cut edge on the way in
        int N=int(clamp(ceil(md*1.3),1.,7.)); bool ok=false;
        for(int i=1;i<=N;i++){ dep=float(i)/float(N); hitp=sn(vM+off*dep); if(dm(hitp)<.5){ ok=true; break; } }
        if(!ok) discard; rim=true;
      }
    } else { // seen from inside the cavity
      vec2 s0=vM-off; hitp=sn(s0); d=dm(hitp); dep=1.;
      if(d>=.5){ int N=int(clamp(ceil(md*1.3),1.,7.)); bool ok=false; for(int i=1;i<=N;i++){ dep=1.-float(i)/float(N); hitp=sn(s0+off*(1.-dep)); if(dm(hitp)<.5){ ok=true; break; } } if(!ok) discard; rim=true; }
    }
    float hp=h21(px*.37+vRect.xy); 
    if(rim){
      vec2 g=vec2(dm(hitp+vec2(1.,0.))-dm(hitp-vec2(1.,0.)), dm(hitp+vec2(0.,1.))-dm(hitp-vec2(0.,1.)))+1e-4; g=normalize(g);
      vec2 cuv=vUv+(front?1.:-1.)*g*dep*th*.5+vec2(dep*th*.5); alb=textureGrad(mapArr,vec3(cuv,vAux.y),gx,gy); n=normalize(Tu*g.x+Tv*g.y+(front?n*.25:n*.25));
      ao*=mix(1.,.5,front?dep:1.-dep); alb.rgb*=.82+.3*h21(floor(hitp*2.)*.71+floor(dep*th*64.)*.13); gloss=.02;
    } else if(!front){ alb=textureGrad(mapArr,vec3(vUv,vAux.w),gx,gy); alb.rgb*=.72+.1*hp; gloss=.02; ao*=.75; }
    else {
      ${AO}
      if(vEao.x<3.&&abs(vEao.y-9.)<.002&&abs(vEao.z-9.)<.002) alb.rgb*=clamp(1.-.5*exp(-5.*vEao.x),.2,1.); // soot in a buckled plate
      if(d>.012){
        vec2 g=vec2(dm(pm+vec2(1.,0.))-dm(pm-vec2(1.,0.)), dm(pm+vec2(0.,1.))-dm(pm-vec2(0.,1.)));
        float edge=(th>.08?.19:.27)+(hp-.5)*.1+(vn(pm*.45)-.5)*.16;
        if(d>edge){ // paper torn off: raw core
          alb=textureGrad(mapArr,vec3(vUv,vAux.y),gx,gy); float k=smoothstep(edge,.5,d); alb.rgb*=1.08-.38*k-.12*step(.6,hp)*k; n=normalize(n+(Tu*g.x+Tv*g.y)*2.4); gloss=.02; if(d<edge+.035) alb.rgb*=.62;
        } else {
          vec2 q=pm*.16; float c1=abs(vn(q*1.9+3.)-.5), c2=abs(vn(q*4.7+9.)-.5); float w=.012+.10*d; float cr=step(c1,w)*step(.05,d)+step(c2,w*.8)*step(.13,d);
          alb.rgb*=1.-.55*min(1.,cr)*smoothstep(.02,.12,d); alb.rgb*=1.-.35*smoothstep(.0,.3,d); n=normalize(n+(Tu*g.x+Tv*g.y)*.9); if(th<.03&&d>edge-.055) { alb.rgb=mix(alb.rgb,vec3(.80,.77,.70),.72); n=normalize(n-(Tu*g.x+Tv*g.y)*1.6); } // torn paper lifts white
        }
      }
    }
    if(vAux.z<-.5) emis+=0.;`,
  });
  const glass = litMaterial({
    mapArray: texArray,
    gloss: 1,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: maskU,
    vertHead: MASKV,
    vertBody: MASKB,
    fragHead: MASKF + NOISE,
    fragAlbedo: /* glsl */ `
    float d=dm(vM); if(d>=.5) discard; vec3 vd=normalize(cameraPosition-vW); float fr=pow(1.-abs(dot(n,vd)),3.);
    float cr=0.; if(d>.03){ float c1=abs(vn(vM*.22+3.)-.5), c2=abs(vn(vM*.55)-.5); cr=step(c1,.018+d*.05)+step(c2,d*.05); }
    float rim=smoothstep(.36,.5,d); float st=step(.86,fract((vW.x+vW.z)*.9+vW.y*.7))*.5+step(.95,fract((vW.x+vW.z)*.9+vW.y*.7+.2))*.5; // painted glints
    alb=vec4(mix(vec3(.55,.68,.7),vec3(.95),min(1.,cr*.8+rim)), .10+fr*.42+st*.07+min(1.,cr)*.45+rim*.6+step(.27,d)*.22); ao=.9;`,
  });
  const holedShadow = shadowMat(
    'attribute vec2 muv; attribute vec4 aux,mrect; varying vec2 vM; flat varying vec4 vR; flat varying float vC;',
    'vM=muv; vC=aux.x; vR=mrect;',
    `uniform highp sampler2D uMask; uniform vec2 uMaskInv; varying vec2 vM; flat varying vec4 vR; flat varying float vC; void main(){ vec2 r=texture2D(uMask,clamp(vM,vR.xy,vR.zw)*uMaskInv).rg; if((vC<.5?r.r:r.g)>.36) discard; gl_FragColor=vec4(1.); }`,
  );
  const bothShadow = shadowMat(
    'attribute vec2 muv; attribute vec4 mrect; varying vec2 vM; flat varying vec4 vR;',
    'vM=muv; vR=mrect;',
    `uniform highp sampler2D uMask; uniform vec2 uMaskInv; varying vec2 vM; flat varying vec4 vR; void main(){ vec2 r=texture2D(uMask,clamp(vM,vR.xy,vR.zw)*uMaskInv).rg; if(min(r.r,r.g)>.3) discard; gl_FragColor=vec4(1.); }`,
  );
  return (mats = { solid, holed, glass, holedShadow, bothShadow, plainShadow: shadowMat() });
}
export { maskU };
