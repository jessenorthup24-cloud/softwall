import * as THREE from 'three';
import { G } from './ctx.js';
export const MAX_DYN = 4;
const grey = new THREE.Data3DTexture(new Uint8Array([110, 110, 118, 255]), 1, 1, 1);
grey.needsUpdate = true;
const v4s = n => Array.from({ length: n }, () => new THREE.Vector4(0, -999, 0, 1)),
  v3s = n => Array.from({ length: n }, () => new THREE.Vector3());
// Uniform objects shared BY REFERENCE by every lit material. Change .value once and everything follows.
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.72, 0.42, 0.55).normalize() }, // points TOWARD the sun
  uSunCol: { value: new THREE.Color(2.3, 1.45, 0.82) },
  uShadowMap: { value: null },
  uShadowMat: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
  uShadowTexel: { value: 1 / 1024 },
  uLightTex: { value: grey },
  uLightMin: { value: new THREE.Vector3(-50, -50, -50) },
  uLightInv: { value: new THREE.Vector3(0.01, 0.01, 0.01) },
  uLightBias: { value: 0.3 },
  uDynPos: { value: v4s(MAX_DYN) },
  uDynCol: { value: v3s(MAX_DYN) }, // xyz + radius ; linear rgb
  uFogCol: { value: new THREE.Color(0.62, 0.42, 0.3) },
  uFogDen: { value: 0.008 },
  uExposure: { value: 1.0 },
  uFlash: { value: 0 },
  uTint: { value: new THREE.Vector3(1, 1, 1) },
};
export const LIGHT_SCALE = 4; // light grid texel v (0..1) means radiance v*v*LIGHT_SCALE
export const LIT_GLSL = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uLightMin, uLightInv, uFogCol, uTint; uniform float uTime, uFogDen, uExposure, uFlash, uShadowOn, uShadowTexel, uLightBias;
uniform highp sampler3D uLightTex; uniform mat4 uShadowMat;
#ifdef SHADOWS
uniform highp sampler2DShadow uShadowMap;
#endif
uniform vec4 uDynPos[${MAX_DYN}]; uniform vec3 uDynCol[${MAX_DYN}];
vec3 gridLight(vec3 p, vec3 n){ vec3 c = texture(uLightTex, (p + n*uLightBias - uLightMin)*uLightInv).rgb; return c*c*${LIGHT_SCALE.toFixed(1)}; }
float sunShadow(vec3 p, vec3 n){
#ifdef SHADOWS
  if(uShadowOn < .5) return 1.;
  vec4 s = uShadowMat*vec4(p + n*.035, 1.); vec3 q = s.xyz*.5+.5; if(q.z>1.||q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 1.; q.z -= .0012;
  #if PCF == 0
  return texture(uShadowMap, q);
  #elif PCF == 1
  vec2 t = vec2(uShadowTexel*.7); return .25*(texture(uShadowMap,q+vec3(t.x,t.y,0.))+texture(uShadowMap,q+vec3(-t.x,t.y,0.))+texture(uShadowMap,q+vec3(t.x,-t.y,0.))+texture(uShadowMap,q+vec3(-t.x,-t.y,0.)));
  #else
  float r=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) r+=texture(uShadowMap,q+vec3(vec2(float(i),float(j))*uShadowTexel*1.1,0.)); return r/9.;
  #endif
#else
  return 1.;
#endif
}
// full lighting. gloss 0..1
vec3 litColor(vec3 alb, vec3 p, vec3 n, vec3 v, float gloss, float ao){
  vec3 amb = gridLight(p, n); float hemi = .86 + .14*n.y; vec3 L = amb*hemi*ao;
  float nl = max(dot(n,uSunDir),0.); vec3 sp = vec3(0.);
  if(nl>0.){ float sh = sunShadow(p,n); L += uSunCol*nl*sh;
  #ifdef SPEC
    vec3 h = normalize(uSunDir+v); sp += uSunCol*sh*pow(max(dot(n,h),0.), 8.+gloss*70.)*gloss*.5;
  #endif
  }
  for(int i=0;i<DYN;i++){ vec3 d = uDynPos[i].xyz-p; float r2 = dot(d,d), R = uDynPos[i].w; float a = clamp(1.-r2/(R*R),0.,1.); if(a>0.){ float id = inversesqrt(r2+.02); vec3 dn=d*id; a*=a; float w = max(dot(n,dn),0.)*.8+.2; L += uDynCol[i]*(a*w/(1.+r2*.35));
  #ifdef SPEC
    sp += uDynCol[i]*a*pow(max(dot(n,normalize(dn+v)),0.),24.)*gloss*.6;
  #endif
  } }
  #ifdef SPEC
  { float f = pow(1.-max(dot(n,v),0.),3.); sp += amb*(f*.55+.10*pow(max(reflect(-v,n).y,0.),2.))*gloss; }
  #endif
  return alb*L + sp;
}
vec3 fogged(vec3 c, float dist){ return mix(uFogCol, c, exp(-dist*uFogDen)); }
vec3 tone(vec3 x){ x*=uExposure*uTint; x = clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); x = mix(pow(x, vec3(1./2.2)), vec3(1.), uFlash); return x; }
`;
const all = new Set();
export function refreshMaterials() {
  for (const m of all) {
    applyQ(m);
    m.needsUpdate = true;
  }
}
function applyQ(m) {
  const q = G.q || { shadow: 1024, shadowPCF: 1, dynLights: 3, spec: true },
    d = m.defines;
  if (q.shadow) d.SHADOWS = '';
  else delete d.SHADOWS;
  d.PCF = q.shadowPCF;
  d.DYN = Math.max(1, Math.min(MAX_DYN, q.dynLights));
  if (q.spec && !m.userData.noSpec) d.SPEC = '';
  else delete d.SPEC;
}
G.on('quality', refreshMaterials);
/* The one surface material used by the whole game.
 opts: map (sRGB Texture) | mapArray (DataArrayTexture; geometry needs float attribute `layer`) | color (THREE.Color/hex) | vertexColors (attribute `color`, multiplies; linear)
   gloss 0..1 | emissive (float; adds albedo*emissive, or attribute-driven through fragAlbedo) | alphaTest | side | transparent | depthWrite | skinning (auto by SkinnedMesh)
   uniforms, defines
   vertHead, vertBody   (vertBody runs after `vec3 transformed`,`vec3 objNormal` are set, before world transform; you may edit both)
   fragHead, fragAlbedo (fragAlbedo may edit: vec4 alb, vec3 n (world), float gloss, float ao, float emis ; may `discard`)
   noSpec */
export function litMaterial(o = {}) {
  const uniforms = {
    ...U,
    uColor: { value: new THREE.Color(o.color ?? 0xffffff) },
    uGloss: { value: o.gloss ?? 0.1 },
    uEmis: { value: o.emissive ?? 0 },
    ...(o.uniforms || {}),
  };
  const defines = { ...(o.defines || {}) };
  if (o.map) {
    uniforms.map = { value: o.map };
    defines.MAP2D = '';
  }
  if (o.mapArray) {
    uniforms.mapArr = { value: o.mapArray };
    defines.MAPARR = '';
  }
  if (o.vertexColors) defines.VCOL = '';
  if (o.alphaTest) defines.ATEST = o.alphaTest.toFixed(3);
  const m = new THREE.ShaderMaterial({
    uniforms,
    defines,
    side: o.side ?? THREE.FrontSide,
    transparent: !!o.transparent,
    depthWrite: o.depthWrite ?? true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vW, vN; varying vec2 vUv;
      #ifdef MAPARR
      attribute float layer; flat varying float vLayer;
      #endif
      #ifdef VCOL
      attribute vec3 color; varying vec3 vCol;
      #endif
      #ifdef USE_INSTANCING_COLOR
      varying vec3 vICol;
      #endif
      uniform float uTime;
      ${o.vertHead || ''}
      void main(){
        vUv = uv; vec3 transformed = position; vec3 objNormal = normal; vec3 objectNormal = normal;
        #ifdef MAPARR
        vLayer = layer;
        #endif
        #ifdef VCOL
        vCol = color;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vICol = instanceColor;
        #endif
        ${o.vertBody || ''}
        objectNormal = objNormal;
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <skinning_vertex>
        mat4 M = modelMatrix;
        #ifdef USE_INSTANCING
        M = modelMatrix*instanceMatrix;
        #endif
        vec4 w = M*vec4(transformed,1.); vW = w.xyz; vN = mat3(M)*objectNormal; gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vUv; uniform vec3 uColor; uniform float uGloss, uEmis;
      #ifdef MAP2D
      uniform sampler2D map;
      #endif
      #ifdef MAPARR
      uniform highp sampler2DArray mapArr; flat varying float vLayer;
      #endif
      #ifdef VCOL
      varying vec3 vCol;
      #endif
      #ifdef USE_COLOR
      varying vec3 vICol;
      #endif
      ${LIT_GLSL}
      ${o.fragHead || ''}
      void main(){
        vec4 alb = vec4(uColor,1.); vec3 n = normalize(vN); if(!gl_FrontFacing) n=-n; float gloss=uGloss, ao=1., emis=uEmis;
        #ifdef MAP2D
        alb *= texture2D(map, vUv);
        #endif
        #ifdef MAPARR
        alb *= texture(mapArr, vec3(vUv, vLayer));
        #endif
        #ifdef VCOL
        alb.rgb *= vCol;
        #endif
        #ifdef USE_COLOR
        alb.rgb *= vICol;
        #endif
        ${o.fragAlbedo || ''}
        #ifdef ATEST
        if(alb.a < ATEST) discard;
        #endif
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
        vec3 c = litColor(alb.rgb, vW, n, V, gloss, ao) + alb.rgb*emis;
        c = fogged(c, dist);
        gl_FragColor = vec4(tone(c), alb.a);
      }`,
  });
  m.userData.noSpec = !!o.noSpec;
  applyQ(m);
  all.add(m);
  m.addEventListener('dispose', () => all.delete(m));
  return m;
}
/* Unlit material that still goes through fog + tone mapping so it sits in the picture. Values >1 glow. blending additive by default. */
export function glowMaterial(o = {}) {
  const uniforms = { ...U, uColor: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 1 }, ...(o.uniforms || {}) };
  if (o.color) uniforms.uColor.value.set(o.color);
  if (o.map) uniforms.map = { value: o.map };
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: o.blending ?? THREE.AdditiveBlending,
    defines: { DYN: 1, PCF: 0, ...(o.map ? { MAP2D: '' } : {}), ...(o.defines || {}) },
    vertexShader:
      o.vertexShader ||
      `varying vec2 vUv; varying vec3 vW; ${o.vertHead || ''} void main(){ vUv=uv; vec3 transformed=position; ${o.vertBody || ''} mat4 M=modelMatrix;
      #ifdef USE_INSTANCING
      M=M*instanceMatrix;
      #endif
      vec4 w=M*vec4(transformed,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:
      o.fragmentShader ||
      `varying vec2 vUv; varying vec3 vW; uniform vec3 uColor; uniform float uOpacity;
      #ifdef MAP2D
      uniform sampler2D map;
      #endif
      ${LIT_GLSL} ${o.fragHead || ''} void main(){ vec4 alb=vec4(uColor,uOpacity);
      #ifdef MAP2D
      alb*=texture2D(map,vUv);
      #endif
      ${o.fragAlbedo || ''} gl_FragColor=vec4(tone(alb.rgb),alb.a); }`,
  });
}
