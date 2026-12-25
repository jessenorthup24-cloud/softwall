// How a gun feels in the player's hands: what a shot does to his aim, to the picture, and to where the next one goes. Everything to tune is in this
// file. The guns' own numbers (src/arsenal/data.js) say how strong each is, attachments bend those; bots do not come through here.
import { clamp, lerp } from '../core/ctx.js';
/* cone  degrees the aimed cone opens to when the trigger stays down (the first round always goes where the sights are)
   heat  how much of that one shot adds, 1 = all of it
   side  how far it wanders sideways, times the gun's own h
   up    how much of the climb there is, if not all of it
   snap  the jolt of the picture, degrees at its peak: up. push: the view is shoved closer for a moment. rattle: how rough holding it down is
   gun   what the gun does in the picture: z back, r muzzle up, s roll and yaw */
const FEEL = {
  smg: { cone: 0.55, heat: 0.07, side: 1.25, snap: 0.3, push: 0.5, rattle: 0.24, z: 1.9, r: 3, s: 1.7 },
  rifle: { cone: 0.6, heat: 0.09, side: 1.2, snap: 0.42, push: 0.8, rattle: 0.29, z: 1.55, r: 2, s: 1.6 },
  dmr: { cone: 0.75, heat: 0.26, side: 1.3, snap: 0.75, push: 1.2, rattle: 0.33, z: 1.35, r: 1.7, s: 1.4 },
  lmg: { up: 0.75, cone: 0.6, heat: 0.05, side: 1.3, snap: 0.4, push: 0.9, rattle: 0.34, z: 1.4, r: 2.9, s: 1.6 },
  shotgun: { cone: 0, heat: 0.5, side: 1.2, snap: 1.5, push: 2.4, rattle: 0.45, z: 1.15, r: 1.25, s: 1.2 },
  sniper: { cone: 0.4, heat: 0.6, side: 1.2, snap: 1.5, push: 2.4, rattle: 0.42, z: 1.1, r: 1.3, s: 1.2 },
  pistol: { cone: 0.8, heat: 0.2, side: 1.3, snap: 0.45, push: 0.6, rattle: 0.22, z: 1.7, r: 1.35, s: 1.4 },
};
export const feelOf = st => FEEL[st.cls] || FEEL.rifle;
/** light guns had by far too little of it, the heavy ones enough */
export const climb = v => v * (1.1 + 0.75 * Math.exp(-v));
/** seconds without a shot after which his arms bring the gun down again. Never between two rounds of the same burst */
export const rest = rpm => clamp((60 / rpm) * 1.35, 0.1, 0.2);
/** how much of the climb his arms take back by themselves. A single shot nearly all, a long burst leaves him looking where it took him */
export const back = (n, touch) => lerp(0.95, touch ? 0.7 : 0.55, clamp((n - 1) / 9, 0, 1));
/** what holding the trigger adds to the aimed cone, in radians. Slow at first: two or three rounds stay together */
export function open(st, base, heat) {
  const F = feelOf(st),
    grip = clamp(st.recoilV / (base || st.recoilV || 1), 0.6, 1.4); // a gun that is built to be held still opens less
  return ((F.cone * Math.PI) / 180) * Math.pow(heat, 1.4) * grip;
}
