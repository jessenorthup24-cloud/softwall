// Golden-hour constants shared by the runtime and the sky baker (pure data). `sun` points TOWARD the sun.
const n = v => {
  const l = Math.hypot(...v);
  return v.map(x => x / l);
};
export const MOOD = {
  sun: n([-0.74, 0.37, 0.56]),
  sunCol: [3.1, 1.78, 0.8],
  fogCol: [0.62, 0.4, 0.3],
  fogDen: 0.0065,
  exposure: 1.02,
  tint: [1.02, 1.0, 0.98],
};
export const SKY = { w: 1024, h: 256, el0: -0.12, el1: 1.5 }; // equirect: u = azimuth/2pi (atan2(x,z)), v = elevation el0..el1
