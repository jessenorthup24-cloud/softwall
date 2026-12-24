// A human. The player and the soldiers are the SAME class: same rig, same muscles, same physics.
import { G, emit } from './ctx.js';
import { Pose, S } from './pose.js';
let nid = 1;
export class Character {
  constructor(o = {}) {
    this.id = nid++;
    this.isPlayer = !!o.player;
    this.team = this.isPlayer ? 'player' : 'soldier';
    this.variant = o.variant ?? (this.isPlayer ? 'player' : 'soldier');
    this.seed = o.seed ?? this.id;
    /** where the feet are supposed to be. yaw 0 faces +Z; forward = (sin yaw, 0, cos yaw) */
    this.root = { x: o.x || 0, y: o.y || 0, z: o.z || 0, yaw: o.yaw || 0, vx: 0, vy: 0, vz: 0 };
    /** written by player controller / brain every tick; read by motion, hold, physics */
    this.intent = {
      mx: 0,
      mz: 0, // desired world velocity m/s (motion clamps to what the gait/injury allows)
      yaw: this.root.yaw, // desired facing
      aim: [0, 1.4, 10], // world point the gun should point at
      aiming: false,
      ready: false, // aiming: sights up. ready: gun shouldered-ish. neither: low ready / relaxed carry
      sprint: false,
      crouch: false,
      fire: false,
      reload: false,
      jump: false,
      shove: false,
      look: null,
    };
    this.target = new Pose();
    this.pose = new Pose();
    this.prev = new Pose(); // animation goal; simulated result; last tick result
    this.state = 'up'; // up | kneel | stumble | falling | down | crawl | getup | dead  (owned by physics)
    this.anim = null;
    this.body = null;
    this.hold = null;
    this.view = null;
    this.brain = null;
    this.out = new Pose(); // render-interpolated pose
  }
  get alive() {
    return this.state !== 'dead';
  }
  /** one fixed tick BEFORE the world steps */
  pre(dt) {
    this.brain?.update(dt);
    this.anim?.update(dt);
    this.extra?.(dt);
    this.body?.shape?.(dt);
    this.hold?.pre(dt);
    this.hands?.();
    this.hold?.ease?.(dt);
    this.body?.pre(dt);
  }
  /** AFTER the world stepped */
  post(dt) {
    this.prev.copy(this.pose);
    this.body?.post(dt);
    this.hold?.post(dt);
  }
  render(a, dt) {
    const o = this.out;
    o.copy(this.prev);
    o.blend(this.pose, a);
    o.fk();
    this.hold?.render?.(a, dt, o);
    this.view?.update(o, dt);
  }
  dispose() {
    this.hold?.dispose?.();
    this.body?.dispose?.();
    this.view?.dispose?.();
    emit('gone', this);
  }
}
