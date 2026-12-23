// 17-bone rig. Every bone's rest rotation is identity (arms hang straight down, character faces -Z, right hand is +X).
export const B = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  uaR: 5,
  laR: 6,
  haR: 7,
  uaL: 8,
  laL: 9,
  haL: 10,
  ulR: 11,
  llR: 12,
  ftR: 13,
  ulL: 14,
  llL: 15,
  ftL: 16,
};
export const NB = 17;
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
export const REST = [
  [0, 0.89, 0],
  [0, 1.03, 0],
  [0, 1.24, 0],
  [0, 1.49, 0.01],
  [0, 1.55, 0],
  [0.205, 1.435, 0],
  [0.205, 1.155, 0],
  [0.205, 0.905, 0],
  [-0.205, 1.435, 0],
  [-0.205, 1.155, 0],
  [-0.205, 0.905, 0],
  [0.106, 0.86, 0],
  [0.106, 0.475, 0],
  [0.106, 0.09, 0],
  [-0.106, 0.86, 0],
  [-0.106, 0.475, 0],
  [-0.106, 0.09, 0],
];
export const LEN = { ua: 0.28, la: 0.25, ul: 0.385, ll: 0.385 };
