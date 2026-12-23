// Golden-hour constants shared by the runtime and the sky baker (pure data). `sun` points TOWARD the sun.
const n = v => {
  const l = Math.hypot(...v);
  return v.map(x => x / l);
};
export const MOOD = {
  sun: n([-0.74, 0.37, 0.56]),
  sunCol: [3.3, 2.25, 1.38],
  fogCol: [0.40, 0.335, 0.29],
  fogDen: 0.0055,
  exposure: 1.02,
  tint: [1.02, 1.0, 0.98],
};
export const SKY = { w: 2048, h: 512, el0: -0.12, el1: 1.5 }; // equirect: u = azimuth/2pi (atan2(x,z)), v = elevation el0..el1
