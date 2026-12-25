// The picture in a sight: one quad over the glass. While he aims, the collimated dot, ring or chevron and a trace of the coatings. At rest, a real tube:
// the room reflected in coated glass, the inside of the tube past the rim, and what is behind it through the front lens.
import * as THREE from 'three';
import { glowMaterial } from '../core/materials.js';
import { GLASS_GLSL } from '../arsenal/glass.js';
// ------------------------------------------------------------------ reticles. One quad: collimated reticle + lens shading + scope blackout
const OV = `${GLASS_GLSL} uniform vec4 uTube; uniform vec3 uAx, uAy; uniform vec4 uL; uniform vec2 uOff; uniform vec3 uRet; uniform vec4 uM; uniform float uDark; varying vec3 vC; varying vec2 vP;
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
  C += pow(tone(shine*.30*smoothstep(.35,1.,o)),vec3(2.2))*inL*(1.-uDark);
  float R = 0., GL = 0., B = 0.;
  if(kind<1.5){ R = ln(d,.0130); GL = exp(-d*85.)*.10; }
  else if(kind<2.5){ R = max(ln(d,.0110), ln(abs(d-.088),.0060)); vec2 a = abs(r); R = max(R, ln(max(min(a.x,a.y)-.0045, abs(max(a.x,a.y)-.102)-.014),.0002)); GL = exp(-d*95.)*.06+exp(-abs(d-.088)*130.)*.03; }
  else if(kind<3.5){ float c = min(seg(r,vec2(0.,0.),vec2(.042,-.058)),seg(r,vec2(0.,0.),vec2(-.042,-.058))); R = ln(c,.0065); GL = exp(-c*70.)*.35; vec2 q = vec2(abs(r.x),r.y); B = max(ln(seg(q,vec2(0.,-.115),vec2(.036,-.115)),.0035), max(ln(seg(q,vec2(0.,-.175),vec2(.025,-.175)),.0035), ln(seg(q,vec2(0.,-.24),vec2(.016,-.24)),.0035))); B = max(B, ln(seg(q,vec2(.20,0.),vec2(.9,0.)),.0045)); B = max(B, ln(seg(q,vec2(0.,-.085),vec2(0.,-.9)),.0032)); }
  else { vec2 q = abs(r); float n = min(q.x,q.y), m = max(q.x,q.y); B = ln(max(n, .035-m),.0022); B = max(B, ln(max(n-.011, .46-m),.0004)); R = ln(d,.0085); GL = exp(-d*80.)*.4; if(kind>4.5){ float t = abs(fract(m/.075+.5)-.5)*.075; B = max(B, ln(max(max(t,n-.016),max(.05-m,m-.44)),.0022)); } }
  float dk = uDark*inL, on = inL*smoothstep(.25,.8,ads)*(1.-uDark); B *= on; R *= on; GL *= on; A = max(A, B*.95); C *= 1.-B; C = mix(C, uRet*1.7+vec3(.12,.03,.02), R) + uRet*GL*(1.-R); A = max(A,R);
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
