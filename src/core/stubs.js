// Safe no-op versions of every system, so each module can be developed alone. Real systems overwrite these.
import * as THREE from 'three';
export function installStubs(G) {
  const no = () => {},
    nul = () => null,
    V = THREE.Vector3;
  G.world ||= {
    stub: true,
    version: 0,
    layout: null,
    raycast(o, d, max = 100) {
      if (d.y >= -1e-4) return null;
      const t = -o.y / d.y;
      return t > 0 && t < max ? { dist: t, point: o.clone().addScaledVector(d, t), normal: new V(0, 1, 0), surface: 'grass', kind: 'ground' } : null;
    },
    impact: () => ({ stop: true }),
    explode: no,
    moveCapsule(pos, r, h, vel, dt) {
      pos.addScaledVector(vel, dt);
      if (pos.y < 0) {
        pos.y = 0;
        vel.y = 0;
      }
      return { grounded: pos.y <= 0.001, wall: null, ceiling: false };
    },
    vault: nul,
    los: () => true,
    floorAt: () => 0,
    openness: () => 1,
    aimTarget: nul,
    reinforce: () => false,
    barricade: () => false,
    roomAt: nul,
    reset: no,
    update: no,
  };
  G.fx ||= { stub: true, tracer: no, burst: no, decal: no, blood: no, explosion: no, smoke: nul, debris: no, beam: nul, update: no, reset: no };
  G.light ||= { stub: true, update: no };
  G.audio ||= { stub: true, play: nul, gunshot: no, unlock: no, loop: nul, update: no, listener: no };
  G.arsenal ||= {
    stub: true,
    families: {},
    buildGun: () => {
      const g = new THREE.Group();
      g.userData = { sockets: {} };
      return g;
    },
    stats: () => ({}),
    load: async () => {},
  };
  G.gun ||= { stub: true, update: no, equip: no, spec: null };
  G.ops ||= { stub: true, list: [], raycast: nul, damage: () => ({}), spawn: nul, clear: no, update: no };
  G.hud ||= { stub: true, update: no, toast: no, prompt: no };
  G.input ||= { stub: true, move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, held: {}, pressed: () => false, update: no };
  G.player ||= {
    stub: true,
    pos: new V(0, 0, 6),
    eye: new V(0, 1.62, 6),
    vel: new V(),
    yaw: 0,
    pitch: 0,
    ads: 0,
    speed: 0,
    crouch: 0,
    sprint: false,
    grounded: true,
    lean: 0,
    alive: true,
  };
  G.match ||= { stub: true, phase: 'menu', side: 'attack', time: 0, site: null };
  G.gadgets ||= { stub: true, update: no, smokeBlocks: () => false };
}
