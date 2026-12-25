// The glass of a sight: one quad over it. While he aims, the magnified view (glass.js), the lit dot, ring or arrow and a trace of the coatings. At rest, a real tube:
// the room reflected in coated glass, the inside of the tube past the rim, and what is behind it through the front lens.
import * as THREE from 'three';
import { glowMaterial } from '../core/materials.js';
import { G } from '../core/ctx.js';
import { GLASS_GLSL } from '../arsenal/glass.js';
// ------------------------------------------------------------------ reticles. One quad: collimated reticle + lens shading + scope blackout
const OV = `${GLASS_GLSL} uniform sampler2D uPic; uniform vec4 uPicK; uniform vec2 uSh; uniform vec4 uTube; uniform vec3 uAx, uAy; uniform vec4 uL; uniform vec2 uOff; uniform vec3 uRet; uniform vec4 uM; uniform float uDark; varying vec3 vC; varying vec2 vP;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float ln(float d, float w){ float a=fwidth(d)+1e-5; return 1.-smoothstep(w-a*.5, w+a, d); }`;
const OVF = `{
  float kind = uM.x, ads = uM.y, th = uM.z; vec2 e = vP/uL.xy; float o = uL.z>.5 ? max(abs(e.x),abs(e.y)) : length(e);
  vec2 r = vC.xy/-vC.z/th - uOff; float d = length(r), A = 0.; vec3 C = vec3(0.); float inL = 1.-smoothstep(.985,1.0,o);
  if(kind<.5) discard;
  { // clear glass: a trace of coating colour and a thin bright rim
    float rim = smoothstep(.80,.985,o); A = (.02+.24*rim)*inL; C = mix(vec3(.0004,.0009,.0011),vec3(.004,.010,.013),rim)*inL; }
  // the tube behind the glass. This ray meets the front lens (hole 1) or the wall on its way there (dp: how far down)
  vec3 vd = normalize(vW-cameraPosition), ax = normalize(uAx), ay = normalize(uAy), fw = cross(ay,ax); float dn = max(dot(vd,fw),.05), mg = uTube.w;
  vec2 sl = vec2(dot(vd,ax),dot(vd,ay))/dn, pf = (vP+sl*uTube.z)/uTube.xy; float fo = uL.z>.5 ? max(abs(pf.x),abs(pf.y)) : length(pf);
  float hole = 1.-smoothstep(mg>.5 ? .55 : .95, 1., fo), dp = clamp((1.-o)/max(fo-o,1e-3),0.,1.);
  vec3 cn = normalize(-fw+(ax*e.x+ay*e.y)*.46), cm = normalize(-fw-(ax*e.x+ay*e.y)*.34), shine = coating(vW, vd, cn, cm, o);
  C += pow(tone(min(shine,vec3(.35))*.22*smoothstep(.45,1.,o)),vec3(2.2))*inL*(1.-uDark);
  if(uPicK.y > 0.){ // the magnified view, as glass gives it: bent a little and with a hair of colour at the rim, the shadow of the tube when the eye is not quite behind it
    vec2 q = vC.xy/-vC.z/th; float o2 = o*o, bend = 1.+.045*o2*o2*mg; vec2 uv = q*bend*uPicK.x; vec3 p;
    #if FINE
    float fr = .0035*o2*o2*(.4+mg); p = vec3(texture2D(uPic,.5+uv*(1.-fr)).r, texture2D(uPic,.5+uv).g, texture2D(uPic,.5+uv*(1.+fr)).b);
    #else
    p = texture2D(uPic,.5+uv).rgb;
    #endif
    p = pow(p,vec3(2.2)); if(uPicK.w > .5) { float l = dot(p,vec3(.3,.6,.1)); p = vec3(.13,.80,.24)*(l*1.15/(l+.62)+.003); } /* its own gain: lifts the dark, holds the bright */
    float eb = length(e+uSh); p *= mix(vec3(.965,.99,.985), vec3(.95,.985,.97), mg)*(1.-mix(.22,.78,mg)*smoothstep(mix(.90,.80,mg),mix(1.04,1.02,mg),eb));
    C += p*inL*uPicK.y; A = mix(A, 1., inL*uPicK.y);
    if(mg>.5){ float rb = smoothstep(.940,.952,o)*inL*uPicK.y; C = mix(C, vec3(.0035,.0038,.0045)+vec3(.030,.034,.042)*smoothstep(.986,.972,o)*smoothstep(.952,.966,o)*smoothstep(-.6,1.,e.y), rb); } }
  // marks. sizes are parts of half the height of the screen. px: one pixel
  float R = 0., GL = 0., B = 0., HOT = 0., px = fwidth(r.y)+1e-5; vec2 ar = abs(r);
  if(kind<1.5){ float w = max(.0052, px*1.1); R = 1.-smoothstep(w-px*.6, w+px*.6, d); GL = exp(-max(d-w,0.)*150.)*.70+exp(-max(d-w,0.)*42.)*.14; HOT = .55*(1.-smoothstep(0.,w*.75,d)); }
  else if(kind<2.5){ float w = max(.0034, px*.8), g = abs(d-.105); R = max(1.-smoothstep(w,w+px,d), 1.-smoothstep(.0014,.0014+px,g)); float t = max(min(ar.x,ar.y)-.0016, abs(max(ar.x,ar.y)-.118)-.011); R = max(R, 1.-smoothstep(0.,px,t));
    GL = exp(-max(d-w,0.)*170.)*.45+exp(-g*150.)*.22+exp(-g*40.)*.05; }
  else if(kind<3.5){ // a small lit arrow, its tip is where the round goes; under it a stem with drop marks, etched black
    vec2 q = vec2(ar.x,r.y); float hh = .050; float sl = (q.x-(-q.y)*.62)*.85; float arrow = max(max(sl, -(sl+.0125)), max(q.y, -q.y-hh)); R = 1.-smoothstep(-px*.4, px*.6, arrow);
    GL = exp(-max(arrow,0.)*120.)*.42+exp(-max(arrow,0.)*34.)*.08;
    float st = max(q.x-.0011, max(q.y+.062, -q.y-.34)); B = 1.-smoothstep(-px*.3,px*.8,st);
    float m = 9.; m = min(m, max(q.x-.052,abs(q.y+.105)-.0011)); m = min(m, max(q.x-.040,abs(q.y+.165)-.0011)); m = min(m, max(q.x-.030,abs(q.y+.235)-.0011)); m = min(m, max(q.x-.022,abs(q.y+.32)-.0011)); B = max(B, 1.-smoothstep(-px*.3,px*.8,m)); }
  else { float n = min(ar.x,ar.y), m = max(ar.x,ar.y); float thin = max(n-.0009, max(.014-m, m-.40)), post = max(n-.0065, .40-m); if(kind<4.5 && r.y>0. && ar.x<ar.y) post = 1.; B = max(1.-smoothstep(-px*.3,px*.8,thin), 1.-smoothstep(-px*.3,px*.8,post));
    float stp = kind>4.5 ? .040 : .075, t = abs(fract(m/stp+.5)-.5)*stp, big = kind>4.5 ? mod(floor(m/stp+.5),5.) : 1.; float len = big<.5 ? .016 : .008; B = max(B, 1.-smoothstep(-px*.3,px*.8, max(max(t-.0008,n-len),max(.03-m,m-.385))));
    float w = max(.0034, px*.9); R = 1.-smoothstep(w-px*.5,w+px*.5,d); GL = exp(-max(d-w,0.)*150.)*.45+exp(-d*45.)*.07;
    if(kind>4.5){ float c = max(n-.0009, max(m-.060,.014-m)); R = max(R, .85*(1.-smoothstep(-px*.3,px*.8,c))); } }
  float dk = uDark*inL, on = inL*smoothstep(.25,.8,ads)*(1.-uDark); B *= on; R *= on; GL *= on; A = max(A, B*.95); C *= 1.-B*.93; float lum = dot(C,vec3(.3,.6,.1)); C = mix(C, uRet*(.55+.45*clamp(lum*2.,0.,1.)), clamp(GL*(.35+1.1*lum),0.,.8)*(1.-R)) + uRet*GL*(1.-R)*.85*(1.-clamp(lum*1.6,0.,.8)); /* light on the dark adds up, on a bright wall it tints */
  C = mix(C, uRet*1.25+vec3(.10,.004,.002)+vec3(.9,.42,.34)*HOT, R); A = max(A,R);
  if(dk>0.){ // nobody looks through it
    vec3 am = gridAll(vW,-fw), wall = am*.022*(1.-dp*.75)*(.55+.45*step(.5,fract(dp*6.))) + am*.10*smoothstep(.2,.0,dp);
    // through a tube without power the world behind it, a little tinted. Through a scope only the small bright disc that swims in the dark
    float see = hole*(mg>.5 ? .62 : .90); vec3 g = pow(tone(wall),vec3(2.2))*(1.-see) + pow(tone(shine),vec3(2.2)) + vec3(.0006,.0022,.0020)*see;
    C = mix(C, g, dk); A = mix(A, clamp(1.-see+.10*smoothstep(.7,1.,o),0.,1.), dk); C *= 1.-.55*dk*smoothstep(.90,1.,o); }
  gl_FragColor = vec4(pow(clamp(C,0.,4.),vec3(.4545)), clamp(A,0.,1.)); return; }`;
export class Reticle {
  constructor() {
    this.u = {
      uL: { value: new THREE.Vector4(0.02, 0.02, 0, 0) },
      uOff: { value: new THREE.Vector2() },
      uRet: { value: new THREE.Vector3(1, 0.07, 0.03) },
      uM: { value: new THREE.Vector4() },
      uPic: { value: null }, // the magnified view (src/tps/glass.js)
      uPicK: { value: new THREE.Vector4(1, 0, 0, 0) }, // its scale, how much of it shows, -, 1 = night vision
      uSh: { value: new THREE.Vector2() }, // how far his eye is off the middle of the glass
      uTube: { value: new THREE.Vector4(0.02, 0.02, 0.05, 0) }, // the front lens: half its size, how far in front, 1 = it magnifies
      uAx: { value: new THREE.Vector3(1, 0, 0) }, // right and up of the glass in the world
      uAy: { value: new THREE.Vector3(0, 1, 0) },
      uDark: { value: 1 }, // 1 = dark glass, 0 = clear, he looks through it
    };
    this.mat = glowMaterial({
      blending: THREE.CustomBlending,
      uniforms: this.u,
      vertHead: 'varying vec3 vC; varying vec2 vP;',
      vertBody: 'vP = position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); vC = (viewMatrix*modelMatrix*vec4(position,1.)).xyz;',
      fragHead: OV,
      fragAlbedo: OVF,
      defines: { FINE: G.q?.tier === 'low' ? 0 : 1 },
    });
    this.mat.blendSrc = THREE.OneFactor;
    this.mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.mat.depthTest = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
  }
}
