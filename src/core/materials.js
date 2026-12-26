import * as THREE from 'three';
import { G } from './ctx.js';
import { KEY_GLSL, KEY_LOOP } from './keys.glsl.js';
import { MIRROR_GLSL, mirrorUniforms } from './mirror.js';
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
  uWall: { value: new THREE.Vector4(-1, -1, 0, 0) }, // a wall in two paints: the lower layer, the one above it, the height between them; and how dirty walls are near floor and ceiling
  uWallLine: { value: new THREE.Vector3(0.022, 0.018, 0.015) }, // the line between the two
  uWallFeel: { value: new THREE.Vector4(-1, 0.12, 0, 1) }, // feel of the upper one
};
export const LIGHT_SCALE = 4; // light grid texel v (0..1) means radiance v*v*LIGHT_SCALE
// ---- gun lamps, see core/spots.js. The light of a lamp with a small reflector: a hot middle, a corona round it, a wide weak spill with a rim
export const TORCH_GLSL = /* glsl */ `
#ifdef TORCH
uniform vec4 uTorP[TORCH]; uniform vec3 uTorD[TORCH], uTorC[TORCH]; uniform mat4 uTorM[TORCH]; uniform highp sampler2DShadow uTorMap; uniform float uTorTexel;
float torBeam(float c){ float a = 1.-c; float e = smoothstep(${Math.cos(0.64).toFixed(4)}, ${Math.cos(0.56).toFixed(4)}, c);
  return exp(-a*330.) + .30*exp(-a*48.) + e*(.060 + .016*smoothstep(${Math.cos(0.5).toFixed(4)}, ${Math.cos(0.56).toFixed(4)}, c)); }
float torShadow(int i, vec3 p, float soft){ vec4 s = uTorM[i]*vec4(p, 1.); vec3 q = s.xyz/s.w; q.z -= .00006;
  #if PCF == 0
  return texture(uTorMap, q);
  #else
  float t = uTorTexel*soft; vec2 k = vec2(t, t*.4)*.5;
  float r = texture(uTorMap, q+vec3(k.x,k.y,0.)) + texture(uTorMap, q+vec3(-k.y,k.x,0.)) + texture(uTorMap, q+vec3(-k.x,-k.y,0.)) + texture(uTorMap, q+vec3(k.y,-k.x,0.));
  return r*.25;
  #endif
}
// how much light of lamp i there is at p, before any wall. d: towards the lamp
float torAt(int i, vec3 p, out vec3 d){ d = uTorP[i].xyz - p; float r2 = dot(d,d), R = uTorP[i].w; if(r2 >= R*R) return 0.; d *= inversesqrt(r2+1e-5);
  float c = dot(-d, uTorD[i]); if(c < ${Math.cos(0.64).toFixed(4)}) return 0.; float f = 1.-r2/(R*R); return torBeam(c)*f*f/(1.5+r2*.6); }
#endif
`;
export const LIT_GLSL = /* glsl */ `
${TORCH_GLSL}
${KEY_GLSL}
uniform vec3 uSunDir, uSunCol, uLightMin, uLightInv, uFogCol, uTint; uniform float uTime, uFogDen, uExposure, uFlash, uShadowOn, uShadowTexel, uLightBias;
uniform highp sampler3D uLightTex; uniform mat4 uShadowMat;
#ifdef SHADOWS
uniform highp sampler2DShadow uShadowMap;
#endif
uniform vec4 uDynPos[${MAX_DYN}]; uniform vec3 uDynCol[${MAX_DYN}];
vec3 gridLight(vec3 p, vec3 n){ vec3 c = texture(uLightTex, (p + n*uLightBias - uLightMin)*uLightInv).rgb; c*=c; c = mix(vec3(dot(c,vec3(.33,.5,.17))), c, .72); return c*${LIGHT_SCALE.toFixed(1)}; }
// the grid and, by their brightness, the lamps that are not in it (core/keys.js): for what does not go through litColor()
vec3 gridAll(vec3 p, vec3 n){ vec4 c = texture(uLightTex, (p + n*uLightBias - uLightMin)*uLightInv); c *= c; return (mix(vec3(dot(c.rgb,vec3(.33,.5,.17))), c.rgb, .72) + c.a*vec3(1.1,.98,.8))*${LIGHT_SCALE.toFixed(1)}; }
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
// full lighting. gloss 0..1. gNg = the flat normal and gMetal, when a material knows better than the normal it passes
vec3 gNg = vec3(0.); float gMetal = 0.;
vec3 litColor(vec3 alb, vec3 p, vec3 n, vec3 v, float gloss, float ao){
  vec3 ng = dot(gNg,gNg) > .5 ? gNg : n; vec3 amb = gridLight(p, ng);
  #ifdef BUMP
  // relief under lamps and windows: look where the light grows along the tilt
  if(dot(p-cameraPosition,p-cameraPosition) < 100.){ vec3 a2 = gridLight(p + (n-ng)*1.3, ng); amb = max(amb*.25, amb + (a2-amb)*1.5); amb *= 1. + .55*(dot(n,v)-dot(ng,v)) + .30*(n.y-ng.y); }
  #endif
  float hemi = .84 + .16*n.y; vec3 L = amb*hemi*ao;
  float nl = max(dot(n,uSunDir),0.), nv = max(dot(n,v),.02); vec3 sp = vec3(0.);
  #ifdef SPEC
  float pw = 4. + gloss*gloss*gloss*520.; float nrm = (pw+4.)*.055; vec3 f0 = mix(vec3(.04), alb*1.4, gMetal); vec3 fr = f0 + (max(vec3(gloss),f0)-f0)*pow(1.-nv,5.);
  #endif
  if(nl>0. && dot(ng,uSunDir)>0.){ float sh = sunShadow(p,ng); L += uSunCol*nl*sh;
  #ifdef SPEC
    sp += uSunCol*(sh*nl*nrm*pow(max(dot(n,normalize(uSunDir+v)),0.), pw))*f0*2.;
  #endif
  }
  for(int i=0;i<DYN;i++){ vec3 d = uDynPos[i].xyz-p; float r2 = dot(d,d), R = uDynPos[i].w; float a = clamp(1.-r2/(R*R),0.,1.); if(a>0.){ float id = inversesqrt(r2+.02); vec3 dn=d*id; a*=a; float w = max(dot(n,dn),0.)*.8+.2; L += uDynCol[i]*(a*w/(1.+r2*.35));
  #ifdef SPEC
    sp += uDynCol[i]*(a*nrm*.35*pow(max(dot(n,normalize(dn+v)),0.),max(8.,pw*.5)))*f0;
  #endif
  } }
  #ifdef TORCH
  for(int i=0;i<TORCH;i++){ if(uTorP[i].w <= 0.) continue; vec3 d; float b = torAt(i, p, d); if(b < .0004) continue; float g = dot(ng,d); if(g <= 0.) continue;
    b *= torShadow(i, p + ng*(.006+.02*(1.-g)), 2.2); if(b <= 0.) continue; float w = max(dot(n,d), 0.); L += uTorC[i]*(b*w);
  #ifdef SPEC
    sp += uTorC[i]*(b*w*nrm*pow(max(dot(n,normalize(d+v)),0.), pw))*f0*2.;
  #endif
  }
  #endif
${KEY_LOOP}
  #ifdef SPEC
  if(gloss > .16){ // what the surface mirrors: the light of the place it looks towards, brighter above than below
    vec3 rf = reflect(-v,n); vec3 e = gridLight(p + rf*mix(.35,1.6,gloss), ng); float up = smoothstep(-.5,.9,rf.y); e *= mix(.55,1.5,up);
    sp += e*fr*mix(.35,1.,gloss)*ao; }
  alb *= 1. - .85*gMetal;
  #endif
  return alb*L + sp;
}
vec3 fogged(vec3 c, float dist){ return mix(uFogCol, c, exp(-dist*uFogDen)); }
// film: highlights lose their colour before they clip, shadows keep some
vec3 tone(vec3 x){ x = max(x*uExposure*uTint, 0.);
  x = mat3(.842479,.042328,.042376,.078434,.878469,.078434,.079224,.079166,.879143)*x;
  x = clamp((log2(max(x,1e-7))+12.47393)/16.500069, 0., 1.);
  vec3 x2 = x*x, x4 = x2*x2; x = 15.5*x4*x2 - 40.14*x4*x + 31.96*x4 - 6.868*x2*x + .4298*x2 + .1191*x - .00232;
  float l = dot(x, vec3(.2126,.7152,.0722)); x = max(l + (pow(max(x,0.),vec3(1.24))*1.02 - l)*1.14, 0.);
  x = mat3(1.196879,-.052897,-.052972,-.098021,1.151903,-.098043,-.099030,-.098961,1.151073)*x;
  return mix(clamp(x,0.,1.), vec3(1.), uFlash); }
`;
// relief from the normal array, and the slow unevenness that hides the repeat
export const SURF_GLSL = /* glsl */ `
#ifdef FEEL
#ifdef BUMP
vec3 relief(vec3 n, vec2 uv, vec4 f){ if(f.x < -.5) return n; vec3 q0=dFdx(vW), q1=dFdy(vW); vec2 s0=dFdx(uv), s1=dFdy(uv);
  vec2 b = texture(uBump, vec3(uv, f.x)).rg*2.007874 - 1.007874; b *= f.w;
  vec3 a=cross(q1,n), c=cross(n,q0), T=a*s0.x+c*s1.x, B=a*s0.y+c*s1.y; float d=max(dot(T,T),dot(B,B)), k=d==0.?0.:inversesqrt(d);
  return normalize((T*b.x + B*b.y)*k + n*sqrt(max(.05,1.-dot(b,b)))); }
#else
vec3 relief(vec3 n, vec2 uv, vec4 f){ return n; }
#endif
vec3 broad(vec3 p){ float a = .5+.25*(sin(p.x*1.31+1.7*sin(p.z*.83+p.y*1.1))+sin(p.z*1.13+p.y*1.7+1.9*sin(p.x*.71+2.))); return vec3(.89+.22*a, .895+.21*a, .905+.19*a); }
#endif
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
  if (q.torches && !m.userData.noTorch) d.TORCH = q.torches;
  else delete d.TORCH;
  if (q.keys && G.keysOn && !m.userData.noTorch) d.KEYS = q.keys;
  else delete d.KEYS;
  d.DYN = Math.max(1, Math.min(MAX_DYN, q.dynLights));
  if (q.spec && !m.userData.noSpec) d.SPEC = '';
  else delete d.SPEC;
  if (q.mirror) d.MIRROR = '';
  else delete d.MIRROR;
  if (m.uniforms.uBump && q.tier !== 'low') d.BUMP = '';
  else if (m.uniforms.uBump) delete d.BUMP;
}
G.on('quality', refreshMaterials);
/* The one surface material used by the whole game.
 opts: map (sRGB Texture) | mapArray (DataArrayTexture; geometry needs float attribute `layer`) | color (THREE.Color/hex) | vertexColors (attribute `color`, multiplies; linear)
   gloss 0..1 | emissive (float; adds albedo*emissive, or attribute-driven through fragAlbedo) | alphaTest | side | transparent | depthWrite | skinning (auto by SkinnedMesh)
   uniforms, defines
   vertHead, vertBody   (vertBody runs after `vec3 transformed`,`vec3 objNormal` are set, before world transform; you may edit both)
   fragHead, fragLight (after lighting, may edit vec3 c), fragAlbedo (may edit: vec4 alb, vec3 n (world), float gloss, float ao, float emis ; may `discard`)
   noSpec */
export function litMaterial(o = {}) {
  const uniforms = {
    ...U,
    uColor: { value: new THREE.Color(o.color ?? 0xffffff) },
    uGloss: { value: o.gloss ?? 0.1 },
    uEmis: { value: o.emissive ?? 0 },
    ...mirrorUniforms,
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
    if (o.mapArray.feel) {
      uniforms.uFeel = { value: o.mapArray.feel };
      defines.FEEL = o.mapArray.feel.length;
      if (o.mapArray.bump) {
        uniforms.uBump = { value: o.mapArray.bump };
        defines.BUMP = '';
      }
    }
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
      #ifdef FEEL
      uniform vec4 uFeel[FEEL]; flat varying vec4 vFeel;
      #endif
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
        #ifdef FEEL
        vFeel = uFeel[int(layer+.5)];
        #endif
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
      #ifdef FEEL
      flat varying vec4 vFeel; uniform vec4 uWall, uWallFeel; uniform vec3 uWallLine;
      #endif
      #ifdef BUMP
      uniform highp sampler2DArray uBump;
      #endif
      #endif
      #ifdef VCOL
      varying vec3 vCol;
      #endif
      #ifdef USE_COLOR
      varying vec3 vICol;
      #endif
      ${LIT_GLSL}
      ${SURF_GLSL}
      #if defined(MIRROR) && defined(FEEL)
      ${MIRROR_GLSL}
      #endif
      ${o.fragHead || ''}
      void main(){
        vec4 alb = vec4(uColor,1.); vec3 n = normalize(vN); if(!gl_FrontFacing) n=-n; float gloss=uGloss, ao=1., emis=uEmis;
        #ifdef MAP2D
        alb *= texture2D(map, vUv);
        #endif
        #ifdef MAPARR
        #ifdef FEEL
        float lay = vLayer; vec4 fe = vFeel; float wy = mod(vW.y+3.02, 3.);
        if(uWall.z > 0. && abs(lay-uWall.x) < .5 && wy > uWall.z){ lay = uWall.y; fe = uWallFeel; }
        alb *= texture(mapArr, vec3(vUv, lay));
        gloss = fe.y*${(o.glossK ?? 1).toFixed(2)}; gMetal = fe.z; gNg = n; n = relief(n, vUv, fe);
        alb.rgb *= broad(vW);
        if(uWall.z > 0. && abs(vLayer-uWall.x) < .5){ float e = abs(wy-uWall.z); if(e < .022){ alb.rgb = uWallLine; } }
        ${o.grime ? `if(uWall.w > 0. && abs(gNg.y) < .5){ float g = smoothstep(.42, .0, wy-.02+.10*sin(vW.x*3.1+vW.z*2.7)+.05*sin(vW.x*9.7-vW.z*8.3)) + .55*smoothstep(2.1, 2.85, wy+.12*sin(vW.x*1.7+vW.z*2.3)); alb.rgb *= 1.-uWall.w*g; gloss *= 1.-.6*uWall.w*g; }` : ''}
        #else
        alb *= texture(mapArr, vec3(vUv, vLayer));
        #endif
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
        ${o.fragLight || ''}
        c = fogged(c, dist);
        c = tone(c);
        #if defined(MIRROR) && defined(FEEL)
        // polished and flat on the floor: what stands above it, the more the flatter one looks (core/mirror.js)
        if(uMirSet.w > .5 && gloss > .68 && gNg.y > .9 && abs(vW.y-uMirSet.x) < .06){
          float k = max(dot(n, V), 0.), fr = (.045 + .955*pow(1.-k, 4.5))*smoothstep(.68, .92, gloss);
          vec2 off = vec2(dot(n-gNg, vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x)), dot(n-gNg, vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y)))*.10;
          c = mix(c, mirrorLod(gl_FragCoord.xy, off, .6 + 16.*max(.95-gloss, 0.)), min(fr*1.15, .82));
        }
        #endif
        gl_FragColor = vec4(c, alb.a);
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
