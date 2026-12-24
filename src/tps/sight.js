// The picture in a sight: one quad over the glass with the collimated dot, ring or chevron, the shine of the lens and its rim. Dark until he aims.
import * as THREE from 'three';
import { glowMaterial } from '../core/materials.js';
// ------------------------------------------------------------------ reticles. One quad: collimated reticle + lens shading + scope blackout
const OV = `uniform vec4 uL; uniform vec2 uOff; uniform vec3 uRet; uniform vec4 uM; uniform vec2 uSh; uniform float uDark; varying vec3 vC; varying vec2 vP;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float ln(float d, float w){ float a=fwidth(d)+1e-5; return 1.-smoothstep(w-a*.5, w+a, d); }`;
const OVF = `{
  float kind = uM.x, ads = uM.y, th = uM.z, wide = uM.w; vec2 e = vP/uL.xy; float o = uL.z>.5 ? max(abs(e.x),abs(e.y)) : length(e);
  vec2 r = vC.xy/-vC.z/th - uOff; float d = length(r), A = 0.; vec3 C = vec3(0.); float inL = 1.-smoothstep(.985,1.0,o);
  if(kind<.5) discard;
  if(wide>.5){ // magnified tube: soft eyebox shadow that swims with sway, black surround
    float s = length(e+uSh*1.6); float sh = smoothstep(.70,1.02,s)*.96; float rim = smoothstep(.93,1.,o)*.9; A = max(sh,rim)*inL; C = vec3(.10,.16,.20)*.05*smoothstep(.4,1.,o)*inL;
    float k = ads*ads; float ring = 1.-smoothstep(1.075,1.085,o); A = mix(A, mix(.74*k, k*.985, ring), 1.-inL); C += vec3(.055,.06,.066)*(1.-inL)*k*(1.-smoothstep(.0,.022,abs(o-1.05)))*(.5+.5*e.y/o); }
  else { // clear glass: a trace of coating colour, a thin bright rim and one soft reflection band near the top edge
    float rim = smoothstep(.86,.985,o); A = (.02+.20*rim)*inL; C = mix(vec3(.0004,.0009,.0011),vec3(.004,.010,.013),rim)*inL; float g = smoothstep(.055,.0,abs(e.x*.55+e.y-.98))*smoothstep(-.2,.6,e.y); C += vec3(.008,.013,.016)*g*inL; }
  float R = 0., GL = 0., B = 0.;
  if(kind<1.5){ R = ln(d,.0130); GL = exp(-d*85.)*.10; }
  else if(kind<2.5){ R = max(ln(d,.0110), ln(abs(d-.088),.0060)); vec2 a = abs(r); R = max(R, ln(max(min(a.x,a.y)-.0045, abs(max(a.x,a.y)-.102)-.014),.0002)); GL = exp(-d*95.)*.06+exp(-abs(d-.088)*130.)*.03; }
  else if(kind<3.5){ float c = min(seg(r,vec2(0.,0.),vec2(.042,-.058)),seg(r,vec2(0.,0.),vec2(-.042,-.058))); R = ln(c,.0065); GL = exp(-c*70.)*.35; vec2 q = vec2(abs(r.x),r.y); B = max(ln(seg(q,vec2(0.,-.115),vec2(.036,-.115)),.0035), max(ln(seg(q,vec2(0.,-.175),vec2(.025,-.175)),.0035), ln(seg(q,vec2(0.,-.24),vec2(.016,-.24)),.0035))); B = max(B, ln(seg(q,vec2(.20,0.),vec2(.9,0.)),.0045)); B = max(B, ln(seg(q,vec2(0.,-.085),vec2(0.,-.9)),.0032)); }
  else { vec2 q = abs(r); float n = min(q.x,q.y), m = max(q.x,q.y); B = ln(max(n, .035-m),.0022); B = max(B, ln(max(n-.011, .46-m),.0004)); R = ln(d,.0085); GL = exp(-d*80.)*.4; if(kind>4.5){ float t = abs(fract(m/.075+.5)-.5)*.075; B = max(B, ln(max(max(t,n-.016),max(.05-m,m-.44)),.0022)); } }
  float dk = uDark*inL, on = inL*smoothstep(.25,.8,ads)*(1.-uDark); B *= on; R *= on; GL *= on; A = max(A, B*.95); C *= 1.-B; C = mix(C, uRet*1.7+vec3(.12,.03,.02), R) + uRet*GL*(1.-R); A = max(A,R);
  if(dk>0.){ // nobody looks through it: dark coated glass, the sky in its upper half and a streak across it
    float st = smoothstep(.16,.0,abs(e.x*.6+e.y*.8-.34))*.6+smoothstep(.05,.0,abs(e.x*.6+e.y*.8-.02))*.35; vec3 g = vec3(.0018,.0021,.0026)+vec3(.0040,.0048,.0066)*smoothstep(-.5,1.,e.y)+vec3(.010,.012,.017)*st+vec3(.010,.006,.012)*smoothstep(.76,1.,o); C = mix(C,g,dk); A = mix(A,1.,dk); }
  gl_FragColor = vec4(pow(clamp(C,0.,4.),vec3(.4545)), clamp(A,0.,1.)); return; }`;
export class Reticle {
  constructor() {
    this.u = {
      uL: { value: new THREE.Vector4(0.02, 0.02, 0, 0) },
      uOff: { value: new THREE.Vector2() },
      uRet: { value: new THREE.Vector3(1, 0.07, 0.03) },
      uM: { value: new THREE.Vector4() },
      uSh: { value: new THREE.Vector2() },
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
