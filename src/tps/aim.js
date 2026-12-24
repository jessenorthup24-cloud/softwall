// What the dot in the middle of the screen is on, and whether the muzzle can see it too.
import * as THREE from 'three';
import { G, clamp, damp } from '../core/ctx.js';
import { room } from '../body/room.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V();
let inv = 0.1,
  first = true,
  blockT = 0;
export const aim = {
  dir: new V(0, 0, -1), // the line of the dot
  from: new V(), // where it starts counting: level with the player, so nothing behind him gets in the way
  exact: new V(0, 1.4, -10), // what it is on
  point: new V(0, 1.4, -10), // the same line at a distance that eases in and out: the barrel follows this, so somebody crossing the dot does not yank the gun
  dist: 10,
  op: null, // who it is on
  hit: null,
  blocked: false, // the muzzle has something else in front of it
  block: new V(), // that something
  muzzle: new V(),
  /** trace the dot against the house and people */
  cast(max = 80) {
    const C = G.camera,
      P = G.player;
    this.dir.set(0, 0, -1).applyQuaternion(C.quaternion);
    const own = P.view === 'player' && P.alive, // through his own eyes: the line starts there
      skip = own ? 0.04 : Math.max(0, a.copy(P.eye).sub(C.position).dot(this.dir)) + (P.downed ? 0.5 : 0.3);
    this.from.copy(C.position).addScaledVector(this.dir, skip);
    const w = G.world.raycast(this.from, this.dir, max, { bullet: true }),
      h = G.ops.raycast(this.from, this.dir, w ? w.dist : max, P.op);
    this.op = h ? h.op : null;
    this.hit = h || w;
    const L = h ? h.dist : w ? w.dist : 60;
    this.dist = L;
    this.exact.copy(this.from).addScaledVector(this.dir, Math.max(L, 0.35));
    return skip;
  },
  update(dt) {
    const P = G.player;
    if (!P.alive) return;
    const skip = this.cast(),
      v = 1 / Math.max(this.dist, 4);
    inv = first ? v : damp(inv, v, 5, dt);
    first = false;
    this.point.copy(G.camera.position).addScaledVector(this.dir, 1 / inv + skip);
    // ---- the muzzle's own line
    const H = P.op?.human?.hold,
      up = H?.gun && H.up > 0.5 && !P.busy && G.gun.ready;
    let blk = false;
    if (up) {
      muzzleOf(P.op, this.muzzle);
      if (H.shut) {
        blk = true; // a wall keeps the barrel off his line altogether
        this.block.copy(this.exact);
      } else if (!room.line(H, P.eye, this.exact, this.muzzle, dt)) {
        b.copy(this.exact).sub(this.muzzle);
        const l = b.length(),
          w = l > 0.4 && G.world.raycast(this.muzzle, b.divideScalar(l), l - 0.22, { bullet: true });
        if (w) {
          blk = true;
          this.block.copy(w.point);
        }
      }
    }
    blockT = clamp(blockT + (blk ? dt : -dt * 2), 0, 0.12);
    this.blocked = blk && blockT > 0.05;
  },
  reset() {
    first = true;
    blockT = 0;
    this.blocked = false;
  },
};
/** the muzzle of the gun somebody holds, in the world */
export function muzzleOf(op, out) {
  const H = op.human?.hold;
  if (!H?.gun || !H.op[1]) return out.copy(op.gunW || op.eye);
  // as it was last drawn: what a wall keeps back is back for the bullet too
  if (H.rp && H.drawn === H.gun) {
    const m = H.gun.m.muzzle;
    q.set(H.rq[0], H.rq[1], H.rq[2], H.rq[3]);
    return out.set(m[0], m[1], m[2]).applyQuaternion(q).add(a.set(H.rp[0], H.rp[1], H.rp[2]));
  }
  const m = H.muzzle(tmp);
  return out.set(m[0], m[1], m[2]);
}
const tmp = [0, 0, 0],
  q = new THREE.Quaternion();
