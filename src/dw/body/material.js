// MeshStandardMaterial + thread-level detail + procedural blood. Every human gets its own instance (own wound uniforms) but they all share one GPU program.
import * as THREE from 'three';
export const MAXW = 12;
const VERT = /* glsl */ `attribute float aMat; varying vec3 vBind; varying float vMat;`;
export const FRAG = /* glsl */ `
varying vec3 vBind; varying float vMat; uniform vec4 uW[${MAXW}]; uniform vec4 uD[${MAXW}]; uniform vec4 uG[${MAXW}]; uniform int uN; uniform sampler2D tDetail;
float bh(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float bn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z); }
/* uW: centre, soak radius. uD: hole radius (0 = only spatter), blood (0 = a hole in armour), wetness, run length. uG: which way is down for this wound
   x = soaked amount, y = hole, z = fresh and wet, w = torn rim */
vec4 blood(){ vec4 r = vec4(0.); if (uN == 0) return r; float n = 0., k = 0.; bool got = false;
  for (int i = 0; i < ${MAXW}; i++) { if (i >= uN) break; vec3 d = vBind - uW[i].xyz; float R = uW[i].w, L = uD[i].w, l = length(d); if (l > max(R*2.7, L + R)) continue;
    if (!got) { n = bn(vBind*70.)*.6 + bn(vBind*190.)*.4; k = bn(vBind*115. + 7.); got = true; }
    float B = uD[i].y, H = uD[i].x, e = l + (n-.5)*R*1.1;
    if (B > 0.) { float soak = H > 0. ? smoothstep(R, R*.7, e) : 0.; r.x = max(r.x, soak*B); r.z = max(r.z, soak*smoothstep(R*.95, R*.25, e)*uD[i].z);
      float speck = smoothstep(.0, .05, k - .60 - .34*smoothstep(R*.5, R*2.6, l)); r.x = max(r.x, speck*B); r.z = max(r.z, speck*uD[i].z*.7);
      if (L > .01) { float t = dot(d, uG[i].xyz); vec3 q = d - uG[i].xyz*t; float s = bn(q*140. + uG[i].xyz*t*7.), u = clamp(t/L, 0., 1.), h = length(q) + (s-.5)*R*.55, wd = R*mix(.62, .2, u);
        float run = smoothstep(wd, wd*.7, h) * step(0., t) * smoothstep(L*(.4+.9*s), L*(.4+.9*s) - .02, t); r.x = max(r.x, run*B); r.z = max(r.z, run*uD[i].z*.9); } }
    if (H > 0.) { float g = l + (n-.5)*H*1.0; r.y = max(r.y, smoothstep(H, H*.72, g)); float rim = smoothstep(H*2.3, H*1.15, g); r.w = B > 0. ? max(r.w, rim) : min(r.w, -rim); } }
  return r; }
vec4 gBlood; vec3 gDet;`;
export function skinMaterial(map, tex) {
  const u = {
    uW: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },
    uD: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },
    uG: { value: Array.from({ length: MAXW }, () => new THREE.Vector4(0, -1, 0, 0)) },
    uN: { value: 0 },
    tDetail: { value: tex.detail },
  };
  const m = new THREE.MeshStandardMaterial({
    map,
    normalMap: tex.normal,
    roughnessMap: tex.orm,
    metalnessMap: tex.orm,
    aoMap: tex.orm,
    roughness: 1,
    metalness: 1,
    side: THREE.DoubleSide,
    envMapIntensity: 1,
  });
  m.shadowSide = THREE.DoubleSide;
  if (tex.normal) m.normalScale.set(1.2, 1.2);
  m.userData.u = u;
  const det = !!tex.detail;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position; vMat = aMat;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>\ngBlood = blood();\n${det ? 'gDet = texture2D(tDetail, vMapUv * (vMat < .5 ? 420. : 260.)).xyz; float dk = vMat < 3.5 ? 1. : 0.; diffuseColor.rgb *= mix(1., vMat < .5 ? .84 + .27*gDet.z : .74 + .44*gDet.z, dk);' : ''}
        { vec3 dry = diffuseColor.rgb*vec3(.34,.045,.035) + vec3(.050,.0022,.0018), wet = vec3(.128,.0040,.0032) + diffuseColor.rgb*vec3(.14,.0,.0); diffuseColor.rgb = mix(diffuseColor.rgb, mix(dry, wet, gBlood.z), min(1., gBlood.x)*.95);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19,.011,.009), max(0., gBlood.w)*.85); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5 + vec3(.05,.047,.04), clamp(-gBlood.w, 0., 1.)*.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.007,.0008,.0008), gBlood.y); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(.6, .2, gBlood.z), min(1., gBlood.x)); roughnessFactor = mix(roughnessFactor, .75, gBlood.y);',
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - min(1., gBlood.x + gBlood.y);');
    // glass always finds some sky, whatever the environment map holds
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>\nif (vMat > 5.5 && vMat < 6.5) { vec3 rr = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix); float sk = smoothstep(-.02, .75, rr.y), hz = exp(-pow(rr.y * 5., 2.)); reflectedLight.indirectSpecular += (vec3(.30,.36,.42) * sk + vec3(.34,.32,.28) * hz * .5) * (1. - min(1., gBlood.x)) * mix(.35, 1., pow(1. - saturate(dot(normal, geometryViewDir)), 2.)); }`,
    );
    if (det)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        THREE.ShaderChunk.normal_fragment_maps.replace(
          'mapN.xy *= normalScale;',
          'mapN.xy *= normalScale; mapN.xy += (gDet.xy*2.-1.) * dk * (vMat < .5 ? .30 : .5); mapN.xy *= 1. - .5*min(1., gBlood.x);',
        ),
      );
  };
  m.customProgramCacheKey = () => 'human' + det;
  return m;
}
