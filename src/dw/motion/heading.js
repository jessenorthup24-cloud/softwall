import { S } from '../core/pose.js';
/** horizontal direction hips → chest of a pose */
export const heading = p => {
  const w = p.wp,
    c = S.J.chest * 3;
  return Math.atan2(w[c] - w[0], w[c + 2] - w[2]);
};
