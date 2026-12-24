// How a replay's picture is made: the scene goes into a buffer first, then through a lens onto the canvas (or the part of it the editor leaves
// free). Clean is a plain copy. Bodycam is a wide barrel lens with a small sensor behind it: slow exposure, smear and skew when it turns, noise in
// the dark, blocky compression, and the camera's own stamp burned in. The same pass draws the preview, the still picture and every exported frame.
import * as THREE from 'three';
import { G, clamp } from '../../core/ctx.js';
const HALF = 0.97, // half the angle the bodycam sees along the longer side, in radians: 111 degrees in all
  RIM = 1.13; // where the barrel of the lens closes, 1 = middle of the longer side's edge
const VS = `varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const COPY = `uniform sampler2D map; varying vec2 q; void main(){ gl_FragColor=vec4(texture2D(map,q).rgb,1.); }`;
// what the sensor's automatics settle on: brightness and color of the middle of the picture, followed slowly
const METER = `uniform sampler2D map, was; uniform float lod, k; varying vec2 q;
  void main(){
    vec3 s=vec3(0.); float n=0.;
    for(int y=0;y<5;y++) for(int x=0;x<5;x++){ vec2 u=vec2(float(x),float(y))/4.; float w=1.4-length(u-.5); s+=w*textureLod(map,mix(vec2(.2),vec2(.8),u),lod).rgb; n+=w; }
    s/=n; vec4 o=texture2D(was,vec2(.5)); float up=dot(s-o.rgb,vec3(1.)); // it shuts down fast and opens up slowly
    gl_FragColor=vec4(mix(o.rgb,s,k<0.?1.:1.-exp(-k*(up>0.?9.:2.2))),1.); }`;
const BODY = `uniform sampler2D map, meter, stamp; uniform vec2 out_, ext, turn; uniform float amt, time, half_, rim, stampOn, lost; varying vec2 q;
  float h(vec2 p){ vec3 a=fract(vec3(p.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
  // a place on the glass -> a place in the flat picture behind it
  vec2 lens(vec2 c,float z){ float r=length(c)*z, t=tan(min(r,1.35)*half_); return c/max(length(c),1e-4)*mix(r*tan(half_),t,amt)/ext*.5+.5; }
  vec3 tap(vec2 u,float l){ return textureLod(map,clamp(u,.001,.999),l).rgb; }
  void main(){
    float big=max(out_.x,out_.y), px=out_.y/1080.;
    vec2 c=(q*2.-1.)*out_/big; float r=length(c);
    // rows are read one after the other: a quick turn leans every upright line
    c+=turn*(q.y-.5)*-.55*amt;
    vec2 u=lens(c,1.), side=(lens(c,1.006)-u);
    // smear of the shutter, along the turn
    vec2 v=turn*.42*amt; vec3 k=vec3(0.);
    for(int i=0;i<7;i++){ float t=float(i)/6.-.5; vec2 p=lens(c+v*t,1.); k+=vec3(tap(p+side*amt*r*1.6,0.).r,tap(p,0.).g,tap(p-side*amt*r*1.6,0.).b); }
    k/=7.;
    // compression: flat areas lose their texture block by block, color is stored coarsely, and it all comes back a little with every key picture
    float B=max(6.,floor(16.*px+.5)); vec2 cell=floor(q*out_/B), cq=(cell+.5)*B/out_; vec2 cc=(cq*2.-1.)*out_/big;
    vec2 ub=lens(cc,1.); vec3 soft=tap(mix(u,ub,.55),2.6), blk=tap(ub,3.6);
    const vec3 Y=vec3(.3,.59,.11);
    float ly=dot(k,Y), ls=dot(soft,Y), d=ly-ls, gop=fract(time*.5), th=(.018+.03*h(cell+floor(time*7.5)))*(.7+.5*gop)*(1.+1.2*r);
    float y=mix(ly,ls+d*smoothstep(th*.35,th*1.5,abs(d)),amt);
    vec3 col=mix(k-ly,mix(soft-ls,blk-dot(blk,Y),.4),amt); k=y+col;
    // automatics
    vec3 m=texture2D(meter,vec2(.5)).rgb; float ml=max(dot(m,Y),.03), gain=clamp(.40/ml,.62,2.3); gain=mix(1.,gain,.72*amt);
    vec3 wb=mix(vec3(1.),clamp(vec3(ml)/max(m,.03),.72,1.35),.5*amt);
    k*=wb*gain; k=mix(k,1.-exp(-k*1.35),.35*amt); k=mix(k,(k-.5)*1.12+.485,amt); y=dot(k,Y);
    k=mix(k,mix(vec3(y),k,.8)*vec3(.985,1.01,1.0),amt);
    // small sensor: grain in the dark, more when the gain is up
    float f=floor(time*30.); vec2 g=floor(q*out_/max(1.,1.5*px)); float n=h(g+f*vec2(17.,59.))-.5, n2=h(floor(g*.5)+f*vec2(31.,7.))-.5;
    k+=(n*vec3(1.,.9,1.1)+n2*vec3(.7,.2,.9))*(.05+.055*max(gain-1.,0.))*(1.-.62*clamp(y,0.,1.))*amt;
    k+=smoothstep(.86,1.05,y)*.05*amt; // clipped lights
    // the barrel: less light towards the rim, none past it
    k*=mix(1.,1.-.62*smoothstep(.45,rim,r),amt); k*=mix(1.,1.-smoothstep(rim-.045,rim+.012,r+.0025*h(vec2(f))),smoothstep(.12,.4,amt));
    if(lost>0.){ float b=h(vec2(floor(q.y*24.),f)); k=mix(k,vec3(h(g+f)*.5+.05),lost*step(.55,b)); }
    vec4 s=texture2D(stamp,q); k=mix(k,s.rgb,s.a*stampOn);
    gl_FragColor=vec4(clamp(k,0.,1.),1.); }`;
const two = n => String(n).padStart(2, '0');
export class Lens {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const M = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
    this.copy = M(COPY, { map: { value: null } });
    this.meter = M(METER, { map: { value: null }, was: { value: null }, lod: { value: 5 }, k: { value: -1 } });
    this.body = M(BODY, {
      map: { value: null },
      meter: { value: null },
      stamp: { value: null },
      out_: { value: new THREE.Vector2() },
      ext: { value: new THREE.Vector2() },
      turn: { value: new THREE.Vector2() },
      amt: { value: 1 },
      time: { value: 0 },
      half_: { value: HALF },
      rim: { value: RIM },
      stampOn: { value: 0 },
      lost: { value: 0 },
    });
    this.q0 = new THREE.Quaternion();
    this.q1 = new THREE.Quaternion();
    this.turn = new THREE.Vector2();
    this.fresh = true;
    this.view = new THREE.Vector4();
    // one pixel, remembered from frame to frame. Half floats where the device can draw into them, else it stays with ordinary bytes
    const r = G.renderer,
      half = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.cells = [0, 1].map(
      () =>
        new THREE.WebGLRenderTarget(1, 1, {
          type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
          depthBuffer: false,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
        }),
    );
  }
  /** the picture jumped: automatics and smear start over */
  cut() {
    this.fresh = true;
  }
  buffer(w, h, mips) {
    const s = G.q.tier === 'high' ? 4 : 0;
    w = Math.max(2, Math.round(w));
    h = Math.max(2, Math.round(h));
    if (this.rt && this.rt.width === w && this.rt.height === h && this.mips === mips) return this.rt;
    this.rt?.dispose();
    this.mips = mips;
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      samples: s,
      generateMipmaps: mips,
      minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.rt.texture.colorSpace = THREE.NoColorSpace;
    return this.rt;
  }
  /** how much of the flat picture the glass needs along each axis, for an output of this shape */
  reach(w, h, amt) {
    const big = Math.max(w, h),
      a = w / big,
      b = h / big,
      f = r => {
        const x = Math.min(r, RIM);
        return Math.tan(HALF) * x * (1 - amt) + Math.tan(x * HALF) * amt;
      },
      c = Math.min(RIM, Math.hypot(a, b)),
      l = Math.hypot(a, b);
    return [Math.max(f(a), (f(c) * a) / l), Math.max(f(b), (f(c) * b) / l)];
  }
  /** shape the game's camera for this look and this part of the canvas. Before the people are placed, so that nobody at the edge goes missing.
      look: {body, amt, stamp}, rect: where on the canvas (CSS pixels from the top left), null for all of it */
  fit(look, rect) {
    const r = G.renderer,
      c = G.camera,
      d = r.getPixelRatio(),
      size = r.getSize(this.size || (this.size = new THREE.Vector2())),
      R = rect || { x: 0, y: 0, w: size.x, h: size.y },
      W = Math.max(2, Math.round(R.w * d)),
      H = Math.max(2, Math.round(R.h * d)),
      on = !!look?.body,
      amt = on ? clamp(look.amt ?? 1, 0.05, 1) : 0;
    let w = W,
      h = H;
    if (on) {
      const [x, y] = this.reach(W, H, amt),
        k = G.q.tier === 'low' ? 0.8 : 1.15;
      c.aspect = x / y;
      c.fov = (Math.atan(y) * 360) / Math.PI;
      this.body.uniforms.ext.value.set(x, y);
      h = Math.sqrt((W * H * k * k) / (x / y));
      w = (h * x) / y;
    } else {
      // tall and square pictures see more up and down, or they would look through a keyhole
      const a = W / H;
      c.aspect = a;
      if (a < 1.6) c.fov = (Math.atan(Math.tan((c.fov * Math.PI) / 360) * Math.min(1.55, Math.sqrt(1.6 / a))) * 360) / Math.PI;
    }
    c.updateProjectionMatrix();
    this.f = { look, rect, R, W, H, w, h, on, amt };
  }
  /** draw the scene through what fit() decided. dt: seconds since the last picture, info: what the stamp says */
  draw(dt, info) {
    const r = G.renderer,
      c = G.camera,
      { look, rect, R, W, H, w, h, on, amt } = this.f,
      size = this.size,
      rt = this.buffer(w, h, on);
    r.setRenderTarget(rt);
    G.render();
    const pass = (m, to) => {
      this.quad.material = m;
      r.setRenderTarget(to);
      r.render(this.scene, this.cam);
    };
    if (on) {
      const U = this.body.uniforms,
        T = this.meter.uniforms,
        [a, b] = this.cells;
      T.map.value = rt.texture;
      T.was.value = a.texture;
      T.lod.value = Math.max(0, Math.log2(rt.height) - 2.6);
      T.k.value = this.fresh ? -1 : Math.max(0, dt);
      pass(this.meter, b);
      this.cells.reverse();
      // how far the camera turned since the last picture, as a share of the longer side
      this.q1.copy(c.quaternion);
      if (this.fresh || !(dt > 0)) this.turn.multiplyScalar(this.fresh ? 0 : 1);
      else {
        const e = this.q0.invert().multiply(this.q1),
          s = e.w < 0 ? -2 : 2,
          k = 1 / 30 / Math.max(dt, 1 / 120);
        this.turn.set(clamp((-e.y * s * k) / HALF, -0.12, 0.12), clamp((e.x * s * k) / HALF, -0.12, 0.12));
      }
      if (this.fresh || dt > 0) this.q0.copy(this.q1);
      this.fresh = false;
      U.map.value = rt.texture;
      U.meter.value = b.texture;
      U.out_.value.set(W, H);
      U.turn.value.copy(this.turn);
      U.amt.value = amt;
      U.time.value = (info?.t ?? G.time) % 600;
      U.stampOn.value = look.stamp && info ? 1 : 0;
      if (look.stamp && info) U.stamp.value = this.stamp(W, H, info);
      U.lost.value = info?.lost || 0;
    } else {
      this.copy.uniforms.map.value = rt.texture;
      this.fresh = true;
    }
    r.setRenderTarget(null);
    r.setScissorTest(false);
    if (rect) {
      r.setViewport(0, 0, size.x, size.y);
      r.setClearColor(0x0e0b08, 1);
      r.clear(true, true, false);
      r.setClearColor(0x2b1d18, 1);
      r.setViewport(R.x, size.y - R.y - R.h, R.w, R.h);
    }
    pass(on ? this.body : this.copy, null);
    if (rect) r.setViewport(0, 0, size.x, size.y);
  }
  /** date, time and whose camera it is, in the corner as the camera burns it in. Redrawn when the text changes */
  stamp(W, H, i) {
    const k = [W, H, i.who, Math.floor(i.at / 1000)].join();
    if (k === this.sk) return this.st;
    this.sk = k;
    const c = (this.sc ||= document.createElement('canvas'));
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
      this.st?.dispose();
      this.st = null;
    }
    const g = c.getContext('2d'),
      s = Math.max(9, Math.min(W, H) * 0.026),
      D = new Date(i.at),
      z = -D.getTimezoneOffset(),
      L = [
        `${D.getFullYear()}-${two(D.getMonth() + 1)}-${two(D.getDate())}  ${two(D.getHours())}:${two(D.getMinutes())}:${two(D.getSeconds())}  ${z < 0 ? '-' : '+'}${two(Math.abs(z / 60) | 0)}${two(Math.abs(z) % 60)}`,
        i.who,
      ];
    g.clearRect(0, 0, W, H);
    g.font = `700 ${s}px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace`;
    g.textAlign = 'right';
    g.textBaseline = 'top';
    g.lineJoin = 'round';
    const x = W - s * (W >= H ? 2.6 : 1.4),
      y = s * (W >= H ? 1.7 : 3.2);
    L.forEach((t, n) => {
      g.strokeStyle = 'rgba(8,8,8,.75)';
      g.lineWidth = s * 0.2;
      g.strokeText(t, x, y + n * s * 1.35);
      g.fillStyle = '#eef0ea';
      g.fillText(t, x, y + n * s * 1.35);
    });
    if (D.getSeconds() % 2 === 0) {
      g.fillStyle = '#e8281c';
      g.beginPath();
      g.arc(x - g.measureText(L[1]).width - s, y + s * 1.85, s * 0.34, 0, 7);
      g.fill();
    }
    if (!this.st) {
      this.st = new THREE.CanvasTexture(c);
      this.st.colorSpace = THREE.NoColorSpace;
      this.st.generateMipmaps = false;
      this.st.minFilter = THREE.LinearFilter;
    }
    this.st.needsUpdate = true;
    return this.st;
  }
  dispose() {
    this.rt?.dispose();
    this.st?.dispose();
    for (const c of this.cells) c.dispose();
    for (const m of [this.copy, this.meter, this.body]) m.dispose();
    this.quad.geometry.dispose();
  }
}
