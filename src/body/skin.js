// The soldiers' skin under Softwall's light: the same baked grid, sun, muzzle flashes, fog and tone curve as the house, with the cloth's folds,
// roughness and the soaking wounds of the original material on top.
import * as THREE from 'three';
import { litMaterial } from '../core/materials.js';
import { MAXW, FRAG } from '../dw/body/material.js';
export function litSkin(map, tex) {
  const u = {
    uW: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },
    uD: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },
    uG: { value: Array.from({ length: MAXW }, () => new THREE.Vector4(0, -1, 0, 0)) },
    uN: { value: 0 },
    tDetail: { value: tex.detail },
    tOrm: { value: tex.orm },
    tNorm: { value: tex.normal },
    uTeam: { value: new THREE.Color(0, 0, 0) },
    uCamo: { value: new THREE.Color(1, 1, 1) },
    uDress: { value: new THREE.Vector4(1, 1, 1, 0) },
    uPlain: { value: 0 }, // 1 = no uniform: shirt, trousers, skin and shoes in the colours of uWear
    uWear: { value: Array.from({ length: 4 }, () => new THREE.Color(1, 1, 1)) },
    uGone: { value: 0 }, // 1 = dissolved, for a camera that is too close (src/tps/camera.js)
  };
  const det = !!tex.detail,
    nm = !!tex.normal;
  const m = litMaterial({
    map,
    gloss: 0.1,
    side: THREE.DoubleSide,
    uniforms: u,
    defines: nm ? { NMAP: '' } : {},
    vertHead: 'attribute float aMat; varying vec3 vBind; varying float vMat; uniform float uPlain;',
    // without armour the plates only close the shirt where the vest used to sit
    vertBody: 'vBind = position; vMat = aMat; if (uPlain > .5 && aMat > .5 && aMat < 1.5 && position.y > 1.1) transformed.z = position.z > 0. ? .128 + (position.z - .13)*.2 : -.092 + (position.z + .09)*.3;',
    fragHead: `${FRAG}
      uniform sampler2D tOrm, tNorm; uniform vec3 uTeam, uCamo; uniform vec4 uDress; uniform float uGone, uPlain; uniform vec3 uWear[4];
      float bay4(vec2 p){ p=mod(floor(p),4.); vec2 q=mod(p,2.), r=floor(p*.5); return (mod(q.x+q.y,2.)*2.+q.y+.25*(mod(r.x+r.y,2.)*2.+r.y)+.125)/4.; }
      vec3 bump(vec3 n, vec3 q0, vec3 q1, vec2 s0, vec2 s1, vec3 mp){
        vec3 a=cross(q1,n), b=cross(n,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float d=max(dot(T,T),dot(B,B)), k=d==0.?0.:inversesqrt(d);
        return normalize(T*k*mp.x+B*k*mp.y+n*mp.z); }`,
    fragAlbedo: `
      if (uGone > 0. && bay4(gl_FragCoord.xy) < uGone) discard;
      vec3 dpx=dFdx(vW), dpy=dFdy(vW); vec2 dux=dFdx(vUv), duy=dFdy(vUv);
      gBlood = blood();
      ${det ? 'gDet = texture2D(tDetail, vUv * (vMat < .5 ? 420. : 260.)).xyz; float dk = vMat < 3.5 ? 1. : 0.; alb.rgb *= mix(1., vMat < .5 ? .84 + .27*gDet.z : .74 + .44*gDet.z, dk);' : ''}
      if (vMat < .5) alb.rgb *= uDress.xyz;
      if (uPlain > .5 && vMat < 3.5) { float lm = clamp(.62 + dot(alb.rgb, vec3(.6)), .6, 1.25);
        vec3 w = vMat > 2.5 ? uWear[2] : vMat > .5 && vBind.y < 1.1 ? vec3(.12, .07, .04) : vBind.y < 1.03 && abs(vBind.x) < .4 ? uWear[1] : uWear[0]; alb.rgb = w*lm*.8; }
      else if (uPlain > .5 && vMat < 5.5) alb.rgb = uWear[3]*(.5 + dot(alb.rgb, vec3(.8)));
      vec3 orm = texture2D(tOrm, vUv).rgb; ao = mix(1., orm.r, .85);
      float rough = orm.g, met = orm.b;
      { vec3 dry = alb.rgb*vec3(.34,.045,.035) + vec3(.050,.0022,.0018), wet = vec3(.128,.0040,.0032) + alb.rgb*vec3(.14,.0,.0); alb.rgb = mix(alb.rgb, mix(dry, wet, gBlood.z), min(1., gBlood.x)*.95);
        alb.rgb = mix(alb.rgb, vec3(.19,.011,.009), max(0., gBlood.w)*.85); alb.rgb = mix(alb.rgb, alb.rgb*1.5 + vec3(.05,.047,.04), clamp(-gBlood.w, 0., 1.)*.6); alb.rgb = mix(alb.rgb, vec3(.007,.0008,.0008), gBlood.y); }
      rough = mix(rough, mix(.6, .2, gBlood.z), min(1., gBlood.x)); rough = mix(rough, .75, gBlood.y);
      #ifdef NMAP
      { vec3 mp = texture2D(tNorm, vUv).xyz*2.-1.; mp.xy *= 1.25; ${det ? 'mp.xy += (gDet.xy*2.-1.) * dk * (vMat < .5 ? .30 : .5); mp.xy *= 1. - .5*min(1., gBlood.x);' : ''}
        n = bump(n, dpx, dpy, dux, duy, mp); }
      #endif
      gloss = clamp(1. - rough, 0., 1.); gloss = gloss*gloss*1.1 + met*.12;
      alb.rgb *= 1.12; // jackets are darker than plaster: a touch of lift keeps the folds readable in shade
      { vec3 vv = normalize(cameraPosition - vW); float rim = 1. - max(dot(n, vv), 0.); rim *= rim*rim; alb.rgb = alb.rgb*(vMat < .5 || vMat > 1.5 ? uCamo : vec3(1.)) + uTeam*rim*.28; emis += rim*.22; }
      if (vMat > 5.5 && vMat < 6.5) { vec3 rr = reflect(-normalize(cameraPosition - vW), n); emis += .0; alb.rgb += (vec3(.10,.13,.17)*smoothstep(-.02,.75,rr.y) + vec3(.16,.14,.11)*exp(-pow(rr.y*5.,2.))*.5)*(1.-min(1.,gBlood.x)); gloss = .9; }`,
  });
  m.userData.u = u;
  m.color = { setRGB: (r, g, b) => u.uDress.value.set(r, g, b, 0) };
  return m;
}
