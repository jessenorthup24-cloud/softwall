import * as THREE from 'three';
import { G } from './ctx.js';
import { U } from './materials.js';
import { lights } from './lights.js';
import { shadow } from './shadow.js';
import { spots } from './spots.js';
import { keys } from './keys.js';
import { mirror } from './mirror.js';
import { detectTier, setTier } from './quality.js';
import { installStubs } from './stubs.js';
// createEngine(): renderer, scene, cameras, loop. Systems register with G.systems.push({name, update(dt)}).
export function createEngine(canvas) {
  setTier(detectTier());
  const r = (G.renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: G.q.tier === 'high',
    powerPreference: 'high-performance',
    stencil: false,
    alpha: false,
  }));
  r.outputColorSpace = THREE.LinearSRGBColorSpace; // shaders do their own tone mapping + gamma
  r.autoClear = false;
  r.setClearColor(0x2b1d18, 1);
  r.info.autoReset = false;
  G.scene = new THREE.Scene();
  G.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 160);
  G.camera.rotation.order = 'YXZ';
  G.scene.add(G.camera);
  G.vmScene = new THREE.Scene();
  G.vmCamera = new THREE.PerspectiveCamera(54, 1, 0.01, 6);
  G.vmCamera.rotation.order = 'YXZ';
  G.vmScene.add(G.vmCamera); // first-person weapon: parent it to G.vmCamera
  G.scene.matrixWorldAutoUpdate = true;
  G.lights = lights;
  G.shadow = shadow;
  G.spots = spots;
  G.keys = keys;
  G.systems = [];
  G.U = U;
  G.THREE = THREE;
  installStubs(G);
  shadow.setup();
  spots.setup();
  G.on('quality', () => {
    shadow.setup();
    resize();
  });
  let scale = 1;
  function resize() {
    if (G.replay?.busy) return; // an export has the canvas at its own size
    const w = canvas.clientWidth || innerWidth,
      h = canvas.clientHeight || innerHeight;
    let d = Math.min(devicePixelRatio || 1, 3) >= 1 ? G.q.dpr : 1;
    d = Math.min(d, devicePixelRatio || 1);
    const px = w * h * d * d;
    if (px > G.q.maxPx) d *= Math.sqrt(G.q.maxPx / px);
    r.setPixelRatio(d * scale);
    r.setSize(w, h, false);
    G.camera.aspect = G.vmCamera.aspect = w / h;
    G.camera.updateProjectionMatrix();
    G.vmCamera.updateProjectionMatrix();
    G.w = w;
    G.h = h;
  }
  addEventListener('resize', resize);
  resize();
  G.resize = resize;
  // dynamic resolution: keeps frame time under budget on weak devices
  // Every change makes the browser build the picture anew, which is seen as a hitch. So it goes down as soon as it has to, but up again only after a
  // while, and each time it had to come back down it waits twice as long before the next try
  let acc = 0,
    cnt = 0,
    calm = 0, // s with time to spare
    wait = 8,
    rose = false;
  function dynRes(dt) {
    acc += dt;
    if (++cnt < 45) return;
    const ms = (acc / cnt) * 1000,
      span = acc;
    acc = cnt = 0;
    G.fps = 1000 / ms;
    const t = G.q.tier === 'low' ? 30 : 19;
    const old = scale;
    if (ms > t * 1.12) {
      scale = Math.max(0.6, scale - 0.1);
      if (rose) wait = Math.min(240, wait * 2);
      calm = 0;
      rose = false;
    } else if (ms < t * 0.92 && scale < 1) {
      calm += span;
      if (calm > wait) {
        scale = Math.min(1, scale + 0.1);
        calm = 0;
        rose = true;
      }
    } else calm = 0;
    if (scale !== old) resize();
  }
  G.postRender = [];
  G.preRender = []; // pictures the frame itself needs (the glass of the thermal tablet)
  G.render = () => {
    r.info.reset();
    G.camera.updateMatrixWorld();
    shadow.update();
    spots.draw();
    keys.draw();
    for (const f of G.preRender) f(r);
    mirror.draw(r);
    r.clear(true, true, false);
    r.render(G.scene, G.camera);
    mirror.off();
    if (G.vmVisible !== false) {
      r.clearDepth();
      G.vmCamera.position.copy(G.camera.position);
      G.vmCamera.quaternion.copy(G.camera.quaternion);
      G.vmCamera.updateMatrixWorld();
      r.render(G.vmScene, G.vmCamera);
    }
    for (const f of G.postRender) f(r); // extra views drawn over the frame
  };
  G.step = dt => {
    if (G.replay?.active) return G.replay.frame(dt); // whoever drives the loop, a replay freezes the match
    G.dt = dt;
    G.time += dt;
    G.frame++;
    U.uTime.value = G.time;
    for (const s of G.systems) {
      try {
        s.update(dt);
      } catch (e) {
        if (!s.err) {
          s.err = 1;
          console.error('[' + s.name + ']', e);
        }
      }
    }
    lights.update(dt);
  };
  let last = 0,
    run = false;
  G.start = () => {
    if (run) return;
    run = true;
    last = performance.now();
    const loop = t => {
      if (!run) return;
      requestAnimationFrame(loop);
      const real = (t - last) / 1000;
      last = t;
      if (document.hidden) return;
      G.pad?.frame?.(Math.min(real, 0.2)); // the controller: also while paused, in menus and during an export
      if (G.replay?.busy) return; // a replay being exported runs on its own clock
      dynRes(Math.min(real, 0.2));
      let dt = Math.min(real, 0.05) * (G.timeScale ?? 1) * (G.slow ?? 1); // slow: the orders wheel is open
      if (G.paused) dt = 0;
      if (G.replay?.active)
        G.replay.frame(G.paused ? 0 : Math.min(real, 0.05)); // playback owns the world, the live match is frozen
      else if (dt > 0) G.step(dt);
      if (!G.replay?.render()) G.render();
    };
    requestAnimationFrame(loop);
  };
  G.stop = () => {
    run = false;
  };
  return G;
}
