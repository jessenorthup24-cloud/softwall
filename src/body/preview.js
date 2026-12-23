// The man in the menu: the same human as in the round, standing at ease on his own patch of floor, no physics.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { Character } from '../dw/core/character.js';
import { attachAnim } from '../dw/motion/index.js';
import { attachBody } from '../dw/physics/ragdoll.js';
import { attachHold } from '../dw/weapons/index.js';
import { makeView } from '../dw/body/index.js';
import { dress } from './dress.js';
import { defOf } from '../tps/guns.js';
const PI = Math.PI,
  H = 1 / 60;
/** a group with userData.update(dt), userData.dispose(); the gun comes as soon as it is built */
export function preview(team, look, spec) {
  const g = new THREE.Group(),
    c = new Character({ x: 0, y: 0, z: 0, yaw: PI, seed: 11 });
  c.op = { id: 0, team, look, pos: g.position, yaw: 0 };
  c.dress = dress(c.op);
  c.parent = g;
  c.drive = { x: 0, y: 0, z: 0, dx: 0, dz: 0, vx: 0, vz: 0, px: 0, pz: 0, limpL: 0, limpR: 0, push() {} };
  const quiet = f => {
    const fl = D.floor;
    D.floor = () => 0;
    try {
      f();
    } finally {
      D.floor = fl;
    }
  };
  let acc = 0,
    t = Math.random() * 9;
  const tick = () => {
    const I = c.intent;
    t += H;
    I.yaw = PI;
    I.aim[0] = 0;
    I.aim[1] = 0.9;
    I.aim[2] = -6;
    (I.look ||= [0, 0, 0])[0] = Math.sin(t * 0.5) * 2.2;
    I.look[1] = 1.55 + Math.sin(t * 0.31) * 0.4;
    I.look[2] = -5;
    c.prev.copy(c.pose);
    c.anim.update(H);
    c.body.shape(H);
    c.hold.ext = true;
    c.hold.pre(H);
    c.body.lightPre(H);
    c.body.lightPost(H);
    c.hold.post(H);
  };
  quiet(() => {
    attachAnim(c);
    attachBody(c);
    attachHold(c, null);
    c.body.setLight(true);
    makeView(c);
    // the stand turns: bones are told in the man's own space
    c.view.object.bindMode = THREE.DetachedBindMode;
    for (let i = 0; i < 40; i++) tick();
  });
  let gone = false;
  if (spec)
    defOf(spec)
      .then(d => !gone && c.hold.equip(d.id, true))
      .catch(() => {});
  g.userData = {
    human: c,
    update(dt) {
      if (!G.ops.list.length) {
        D.time += dt;
        D.tick++;
      }
      acc = Math.min(acc + dt, 0.1);
      quiet(() => {
        for (; acc >= H; acc -= H) tick();
        const o = c.out;
        o.copy(c.prev);
        o.blend(c.pose, acc / H);
        o.fk();
        c.hold.render(acc / H, dt, o);
        c.view.update(o, dt);
        const m = c.hold.model?.object;
        if (m && m.parent !== g) g.add(m);
        if (m) m.visible = true;
      });
    },
    setGun() {},
    dispose() {
      gone = true;
      c.dispose();
    },
  };
  return g;
}
