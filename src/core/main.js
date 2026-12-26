import * as THREE from 'three';
import { G, clamp } from './ctx.js';
import { createEngine } from './engine.js';
import { ballistics } from './ballistics.js';
import { player } from '../game/player.js';
import { gadgets } from '../game/gadgets.js';
import { match } from '../game/match.js';
import { pickups, loadPickups } from '../game/pickups.js';
const bar = document.querySelector('#boot s'),
  msg = document.getElementById('bootmsg'),
  boot = document.getElementById('boot');
const tick = () => new Promise(r => setTimeout(r, 0));
const step = async (p, t) => {
  bar.style.width = p + '%';
  msg.textContent = t;
  await tick();
};
async function opt(path, fn) {
  try {
    const m = await import(path);
    await fn(m);
    return true;
  } catch (e) {
    console.error('[boot] ' + path, e);
    return false;
  }
}
async function main() {
  await step(6, 'Pouring the slab');
  createEngine(document.getElementById('view'));
  G.ballistics = ballistics;
  G.player = player;
  G.gadgets = gadgets;
  G.match = match;
  let map = null;
  await step(14, 'Framing the house');
  await opt('../maps/index.js', async m => {
    map = await m.maps.first();
  });
  await step(40, 'Hanging drywall');
  await opt('../destruct/index.js', async m => {
    await m.initDestruct(map);
  });
  await step(58, 'Loading the armory');
  await opt('../arsenal/index.js', async m => {
    await m.initArsenal();
  });
  await step(66, 'Waking the crews');
  await opt('../body/index.js', async m => {
    await m.initHumans();
  });
  await opt('../tps/index.js', async m => {
    await m.initTps();
  });
  await step(72, 'Briefing the teams');
  await opt('../ops/index.js', async m => {
    await m.initOps(map?.layout);
    match.wrapDamage();
  });
  await loadPickups().catch(e => console.error('[boot] pickups', e));
  G.pickups = pickups;
  await step(84, 'Wiring the sound');
  await opt('../audio/index.js', async m => {
    await m.initAudio();
  });
  await step(92, 'Last checks');
  await opt('../ui/index.js', async m => {
    await m.initUI();
  });
  // feature modules: each exports init() and installs its own G.<name> with update(dt)
  await opt('../game/downed.js', async m => {
    await m.init();
  });
  await opt('../rescue/index.js', async m => {
    await m.init();
  });
  await opt('../hunt/index.js', async m => {
    await m.init();
  });
  await opt('../raid/index.js', async m => {
    await m.init();
  });
  await opt('../sandbox/index.js', async m => {
    await m.init();
  });
  await opt('../tablet/index.js', async m => {
    await m.init();
  });
  await opt('../squad/index.js', async m => {
    await m.init();
  });
  await opt('../squad/wheel.js', async m => {
    await m.init();
  });
  await opt('../brief/index.js', async m => {
    await m.init();
  });
  await opt('../lamps/index.js', async m => {
    await m.init();
  });
  await opt('../pwa/index.js', async m => {
    await m.init();
  });
  await opt('../replay/index.js', async m => {
    await m.init();
  });
  const { brains } = await import('../ui/brains.js');
  const S = (name, get) => G.systems.push({ name, update: dt => get()?.update?.(dt) });
  S('input', () => G.input);
  S('match', () => G.match);
  S('player', () => (G.match.phase === 'menu' ? titleCam : G.player));
  S('gun', () => (G.match.phase === 'menu' ? null : G.gun));
  S('gadgets', () => (G.match.phase === 'menu' ? null : G.gadgets));
  S('pickups', () => (G.match.phase === 'menu' ? null : pickups));
  S('tablet', () => (G.match.phase === 'menu' ? null : G.tablet));
  S('ops', () => G.ops);
  S('humans', () => (G.match.phase === 'menu' ? null : G.humans));
  S('nav', () => G.nav);
  S('world', () => G.world);
  S('view', () => (G.match.phase === 'menu' ? null : G.tps)); // the camera hangs on the finished body
  S('lamps', () => G.lamps); // where the guns ended up this frame
  S('sandbox', () => (G.match.phase === 'menu' ? null : G.sandbox));
  S('fx', () => G.fx);
  S('light', () => G.light);
  S('audio', () => G.audio);
  S('hud', () => G.hud);
  S('brains', () => brains);
  S('downed', () => (G.match.phase === 'menu' ? null : G.downed));
  S('rescue', () => (G.match.phase === 'menu' ? null : G.rescue));
  S('squad', () => (G.match.phase === 'menu' ? null : G.squad));
  S('wheel', () => G.wheel);
  S('brief', () => G.brief);
  S('replay', () => G.replay); // recorder: runs last, so it sees the finished frame
  match.setPhase('menu');
  G.menu?.show?.('title');
  for (let i = 0; i < 3; i++) G.step(1 / 30);
  G.render();
  await step(100, 'Ready');
  boot.classList.add('off');
  setTimeout(() => boot.remove(), 600);
  if (!/[?&#]nostart/.test(location.href)) G.start();
  window.READY = true;
}
// slow dolly around the building behind the title screen
const c = new THREE.Vector3();
const titleCam = {
  a: 2.2,
  update(dt) {
    this.a += dt * 0.035;
    const L = G.world.layout?.footprint,
      { r, y, at } = G.map.view;
    const cx = L ? (L.min[0] + L.max[0]) / 2 : 0,
      cz = L ? (L.min[1] + L.max[1]) / 2 : 0;
    c.set(cx + Math.cos(this.a) * r, y + Math.sin(this.a * 1.7) * 0.8, cz + Math.sin(this.a) * r * 0.92);
    G.camera.position.copy(c);
    G.camera.lookAt(cx, at, cz);
    G.camera.fov = 58;
    G.camera.updateProjectionMatrix();
  },
};
main().catch(e => {
  console.error(e);
  msg.textContent = 'Could not start: ' + e.message;
});
