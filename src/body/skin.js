// The soldiers' skin under Softwall's light: the same baked grid, sun, muzzle flashes, fog and tone curve as the house, with the cloth's folds,
// roughness and the soaking wounds of the original material on top.
import * as THREE from 'three';
import { litMaterial } from '../core/materials.js';
import { LINE_GLSL } from './bare.js';
import { MAXW, FRAG } from '../dw/body/material.js';
// a bare head (bare.js), painted where it is: skin, eyes, brows, lips, stubble, hair. vUv.y: inside a hollow
const HEAD = `
  float hairH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
  float hairN(vec2 p){ vec2 i=floor(p), f=p-i; f*=f*(3.-2.*f); return mix(mix(hairH(i),hairH(i+vec2(1.,0.)),f.x), mix(hairH(i+vec2(0.,1.)),hairH(i+vec2(1.,1.)),f.x), f.y); }
  float bell(vec2 p, vec2 c, vec2 r){ p=(p-c)/r; return exp(-dot(p,p)); }
  vec3 paint(vec3 skin, out float shine, out float shut){
    vec3 p=vBind; float ax=abs(p.x); vec2 q=vec2(ax,p.y); shine=.32; shut=0.;
    if (vMat > 7.5) { // the eye: white, iris, pupil
      vec2 e=(vUv-.5)*2.*.0124; float r=length(e), px=max(fwidth(r),.0002);
      vec3 w=mix(vec3(.60,.55,.50), vec3(.42,.24,.20), smoothstep(.0055,.0115,r));
      vec3 ir=mix(vec3(.13,.075,.035), vec3(.045,.025,.014), smoothstep(.0038,.0058,r));
      w=mix(w, ir, 1.-smoothstep(.0058-px,.0058+px,r)); w=mix(w, vec3(.006), 1.-smoothstep(.0024-px,.0024+px,r));
      shine=.92; return w*(.42+.58*smoothstep(1.7098,1.7055,p.y)); }
    float turn=atan(p.x,p.z-.05), fine=hairN(vec2(turn*95.,p.y*950.)), wide=hairN(vec2(turn*8.,p.y*75.));
    vec3 c=skin*(.93+.10*fine+.06*wide);
    c*=mix(vec3(1.), vec3(1.10,.86,.82), .45*bell(q,vec2(.048,1.668),vec2(.022,.02))+.7*bell(q,vec2(0.,1.664),vec2(.014,.012))*step(.15,p.z)+.8*smoothstep(.086,.095,ax)*step(1.65,p.y));
    c*=1.-.22*bell(q,vec2(.031,1.6935),vec2(.017,.006))*step(.1,p.z); // under the eyes
    // stubble
    float jaw=smoothstep(1.672,1.648,p.y-smoothstep(.03,.075,ax)*.035)*smoothstep(1.565,1.60,p.y+max(0.,.1-p.z)*.25)*smoothstep(.02,.055,p.z);
    // what daylight does not reach
    float dim=.30*bell(q,vec2(.0245,1.7125),vec2(.016,.010))*step(.12,p.z)+.12*bell(q,vec2(.0165,1.692),vec2(.006,.016))*step(.14,p.z)+.34*bell(q,vec2(.0,1.6135),vec2(.022,.0045))*step(.14,p.z)+.24*bell(q,vec2(.0185,1.6555),vec2(.005,.007))*step(.14,p.z)+.35*bell(q,vec2(0.,1.6535),vec2(.014,.0035))*step(.15,p.z)+.42*smoothstep(1.602,1.575,p.y-smoothstep(.02,.08,ax)*.02)*smoothstep(.04,.10,p.z);
    c*=1.-dim*vec3(.75,.95,1.);
    jaw=max(jaw, bell(q,vec2(.0,1.6455),vec2(.026,.006))*step(.14,p.z));
    c*=mix(vec3(1.), vec3(.56,.52,.53)*(.7+.6*fine), jaw*.66);
    // lips
    float mw=max(0.,1.-ax*ax/(.0262*.0262)), mo=1.6312-.0012*smoothstep(.0,.026,ax), up1=mo+.0078*pow(mw,.6)-.0014*smoothstep(.0035,0.,ax), lo1=mo-.0108*pow(mw,.75);
    float lm=step(.145,p.z)*step(.001,mw)*smoothstep(up1+.0006,up1-.0010,p.y)*smoothstep(lo1-.0010,lo1+.0012,p.y);
    c*=1.-.75*step(.145,p.z)*smoothstep(.0016,.0002,abs(p.y-mo))*smoothstep(.0275,.025,ax);
    c=mix(c, skin*vec3(.72,.47,.44)*(.9+.2*fine), lm*.62);
    // brows: an arch, thin at its outer end
    float t=clamp((ax-.013)/.040,0.,1.), by=1.7215+.0075*sin(t*2.35)-.0035*t, bw=mix(.0036,.0015,t*t), strand=hairN(vec2(ax*1500.-p.y*900.,p.y*260.));
    float br=smoothstep(bw+.0012,bw-.0010,abs(p.y-by)+(strand-.5)*.0022)*smoothstep(.0105,.0145,ax)*smoothstep(.0545,.050,ax)*step(.11,p.z);
    c=mix(c, vec3(.022,.012,.007), br*.93);
    // lids and lashes
    vec2 l=(q-vec2(.0332,1.7042))/vec2(.0150,.0058); float ld=length(l); c*=1.-.55*smoothstep(1.32,.92,ld)*step(.12,p.z)*(p.y>1.7042?1.:.55);
    shut=vUv.y; c=mix(c, vec3(.045,.014,.011), shut);
    // hair
    float a=degrees(abs(turn)), d=p.y-(${LINE_GLSL}), up=smoothstep(1.768,1.80,p.y), u=mix(turn*.085, p.x+.25*(p.z-.05)*p.x*8., up);
    float w1=u*1150., w2=u*330., k1=1.-smoothstep(.35,1.2,fwidth(w1)), st=mix(.5,hairN(vec2(w1,(p.z-p.y)*95.)),k1), lk=hairN(vec2(w2,(p.z-p.y)*38.));
    float h=smoothstep(-.0015,.0045,d+(st-.5)*.007+(lk-.5)*.005);
    vec3 hc=vec3(.034,.019,.011)*(.45+.75*st)*(.62+.76*lk);
    hc=mix(hc, mix(skin,hc,.72), (1.-smoothstep(1.665,1.735,p.y))*.55); // shorter towards the neck
    c=mix(c, hc, h); shine=mix(shine,.26,h); return c; }`;
export function litSkin(map, tex, bare) {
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
    uPart: { value: 0 }, // the player's own body: 1 = from the waist down (what he sees of himself below), 1.4 = from the collar down (sitting on the floor), 2 = only the arms (src/tps/eyes.js)
    uGone: { value: 0 }, // 1 = dissolved, for a camera that is too close (src/tps/camera.js)
  };
  const det = !!tex.detail,
    nm = !!tex.normal;
  const m = litMaterial({
    map,
    gloss: 0.1,
    side: THREE.DoubleSide,
    uniforms: u,
    defines: { ...(nm ? { NMAP: '' } : {}), ...(bare ? { BARE: '' } : {}) },
    vertHead: 'attribute float aMat; varying vec3 vBind; varying float vMat;',
    vertBody: 'vBind = position; vMat = aMat;',
    fragHead: `${FRAG}
      uniform sampler2D tOrm, tNorm; uniform vec3 uTeam, uCamo; uniform vec4 uDress; uniform float uGone, uPlain, uPart; uniform vec3 uWear[4];
      float bay4(vec2 p){ p=mod(floor(p),4.); vec2 q=mod(p,2.), r=floor(p*.5); return (mod(q.x+q.y,2.)*2.+q.y+.25*(mod(r.x+r.y,2.)*2.+r.y)+.125)/4.; }
      vec3 bump(vec3 n, vec3 q0, vec3 q1, vec2 s0, vec2 s1, vec3 mp){
        vec3 a=cross(q1,n), b=cross(n,q0), T=a*s0.x+b*s1.x, B=a*s0.y+b*s1.y; float d=max(dot(T,T),dot(B,B)), k=d==0.?0.:inversesqrt(d);
        return normalize(T*k*mp.x+B*k*mp.y+n*mp.z); }${bare ? HEAD : ''}`,
    fragAlbedo: `
      if (uPart > .5) { bool sl = abs(vBind.x) > .205 && vBind.y > .95; if (uPart > 1.5 ? !sl : sl || vBind.y > 1.07 + (uPart - 1.)*1.12 + .02*step(1.5, vMat)) discard; }
      if (uGone > 0. && bay4(gl_FragCoord.xy) < uGone) discard;
      vec3 dpx=dFdx(vW), dpy=dFdy(vW); vec2 dux=dFdx(vUv), duy=dFdy(vUv);
      gBlood = blood();
      ${det ? 'gDet = texture2D(tDetail, vUv * (vMat < .5 ? 420. : 260.)).xyz; float dk = vMat < 3.5 ? 1. : 0.; alb.rgb *= mix(1., vMat < .5 ? .84 + .27*gDet.z : .74 + .44*gDet.z, dk);' : ''}
      if (vMat < .5) alb.rgb *= uDress.xyz;
      if (uPlain > .5 && vMat < 3.5) { float lm = clamp(.62 + dot(alb.rgb, vec3(.6)), .6, 1.25);
        vec3 w = vMat > 2.5 ? uWear[2] : vMat > .5 && vBind.y < 1.1 ? vec3(.12, .07, .04) : vBind.y < 1.03 && abs(vBind.x) < .4 ? uWear[1] : uWear[0]; alb.rgb = w*lm*.8; }
      else if (uPlain > .5 && vMat < 5.5) alb.rgb = uWear[3]*(.5 + dot(alb.rgb, vec3(.8)));
      vec3 orm = texture2D(tOrm, vUv).rgb;
      #ifdef BARE
      if ((vMat < .5 || vMat > 8.5) && vBind.y > 1.03) { // one shirt, whatever pattern the jacket under it had
        float wr = hairN(vec2(vBind.x*38. + vBind.z*30., vBind.y*30.)), th = hairN(vec2(vBind.x*900. + vBind.z*700., vBind.y*900.));
        float rib = .5 + .5*sin(abs(vBind.x) > .3 ? atan(vBind.y - 1.135, vBind.z - .19)*90. : atan(vBind.x, vBind.z - .03)*150.), seam = (vUv.y - .5)*7.;
        alb.rgb = uWear[0]*(.62 + .10*wr + .06*th)*mix(.86, 1.05, smoothstep(.12, .72, vUv.x))*(1. - .20*rib*smoothstep(.52, .60, vUv.y))*(1. - .32*exp(-seam*seam));
        orm = vec3(mix(.8, 1., smoothstep(.1, .5, vUv.x)), .9, 0.); }
      float shine, shut; if (vMat > 6.5 && vMat < 8.5) { alb.rgb = paint(uWear[2]*.8, shine, shut); orm = vec3(1.-.8*shut, 1.-shine, 0.); }
      #endif
      ao = mix(1., orm.r, .85);
      float rough = orm.g, met = orm.b;
      { vec3 dry = alb.rgb*vec3(.34,.045,.035) + vec3(.050,.0022,.0018), wet = vec3(.128,.0040,.0032) + alb.rgb*vec3(.14,.0,.0); alb.rgb = mix(alb.rgb, mix(dry, wet, gBlood.z), min(1., gBlood.x)*.95);
        alb.rgb = mix(alb.rgb, vec3(.19,.011,.009), max(0., gBlood.w)*.85); alb.rgb = mix(alb.rgb, alb.rgb*1.5 + vec3(.05,.047,.04), clamp(-gBlood.w, 0., 1.)*.6); alb.rgb = mix(alb.rgb, vec3(.007,.0008,.0008), gBlood.y); }
      rough = mix(rough, mix(.6, .2, gBlood.z), min(1., gBlood.x)); rough = mix(rough, .75, gBlood.y);
      #ifdef NMAP
      if (uPlain < .5 || vMat < 6.5) { vec3 mp = texture2D(tNorm, vUv).xyz*2.-1.; mp.xy *= 1.25; ${det ? 'mp.xy += (gDet.xy*2.-1.) * dk * (vMat < .5 ? .30 : .5); mp.xy *= 1. - .5*min(1., gBlood.x);' : ''}
        n = bump(n, dpx, dpy, dux, duy, mp); }
      #endif
      gloss = clamp(1. - rough, 0., 1.); gloss = gloss*gloss*1.1 + met*.12;
      alb.rgb *= 1.12; // jackets are darker than plaster: a touch of lift keeps the folds readable in shade
      { vec3 vv = normalize(cameraPosition - vW); float rim = 1. - max(dot(n, vv), 0.); rim *= rim*rim; if (uPlain > .5 && vMat > 2.5 && vMat < 8.5) rim *= .3; alb.rgb = alb.rgb*(vMat < .5 || vMat > 1.5 ? uCamo : vec3(1.)) + (uPlain > .5 && vMat > 2.5 && vMat < 8.5 ? vec3(.3) : uTeam)*rim*(uPart > .5 ? .05 : .28); emis += rim*.22; if (uPart > 1.5) alb.rgb = alb.rgb*1.6 + .011 + .02*rim; } // right before his eyes: gloves and folds have to read
      if (vMat > 5.5 && vMat < 6.5) { vec3 rr = reflect(-normalize(cameraPosition - vW), n); emis += .0; alb.rgb += (vec3(.10,.13,.17)*smoothstep(-.02,.75,rr.y) + vec3(.16,.14,.11)*exp(-pow(rr.y*5.,2.))*.5)*(1.-min(1.,gBlood.x)); gloss = .9; }`,
  });
  m.userData.u = u;
  m.color = { setRGB: (r, g, b) => u.uDress.value.set(r, g, b, 0) };
  return m;
}
