import { G, clamp } from '../core/ctx.js';
import { settings, M } from './settings.js';
/* Gyro aim. Three possible sources, best first: devicemotion, the Generic Sensor Gyroscope, and differences between deviceorientation readings.
   All of them end in feed() as turn rates about the phone's own X (right), Y (top) and Z (out of the glass) axes, which feed() maps to the picture. */
const D = Math.PI / 180,
  WAIT = 1500; // no usable reading after this long: say why
export const gyro = {
  state: 'off', // off, wait, live, fail
  why: '', // plain reason and remedy while state is fail
  code: '',
  canOpen: false, // the game sits in a frame that blocks the sensor and has an address of its own to open
  src: '',
  hz: 0,
  yaw: 0, // current turn rate in rad/s, left and up positive. The settings readout follows these.
  pitch: 0,
  x: 0, // turn waiting for the next frame, radians
  y: 0,
};
let last = 0,
  timers = [],
  sensor = null,
  sawEmpty = false,
  denied = false,
  permDenied = false,
  unanswered = false,
  run = 0,
  done = null;
const up = { y: 1, z: 0 };

// ---- readings to view turn
function screenAngle() {
  const a = screen.orientation?.angle ?? window.orientation ?? 0;
  return (((a + (M.sideways ? 90 : 0)) % 360) + 360) % 360; // the sideways layout draws the picture a quarter turn on
}
let want = () => true;
export const gateGyro = f => (want = f);
function feed(src, wx, wy, wz, t, grav) {
  if (!(Number.isFinite(wx) && Number.isFinite(wy))) return false;
  if (gyro.src !== src) {
    if (gyro.state === 'live' && RANK[src] > RANK[gyro.src] && t - last < 500) return true; // a better source is already running
    gyro.src = src;
    last = 0;
  }
  const gap = last ? (t - last) / 1000 : 0,
    dt = gap > 0 && gap < 0.25 ? Math.min(gap, 0.1) : 0; // first reading, or the first one after a pause: nothing to integrate
  last = t;
  if (gyro.state !== 'live') live();
  if (dt) gyro.hz += (1 / dt - gyro.hz) * 0.05;
  const a = screenAngle() * D,
    c = Math.round(Math.cos(a)),
    s = Math.round(Math.sin(a));
  let pitch = wx * c - wy * s,
    yaw = wx * s + wy * c;
  if (grav) {
    // Phone tilted back in the hands: turning your body is part yaw, part roll for the phone. Count both, so a real 90 degrees stays 90.
    let gy = grav[0] * s + grav[1] * c,
      gz = grav[2];
    const l = Math.hypot(gy, gz);
    if (l > 0.2) {
      if (gy < -0.2 * l) {
        gy = -gy;
        gz = -gz;
      } // iOS reports gravity with the other sign
      up.y += (gy / l - up.y) * 0.1;
      up.z += (gz / l - up.z) * 0.1;
    }
    if (yaw * wz * up.z > 0)
      yaw = Math.sign(yaw) * Math.hypot(yaw, Math.min(Math.abs(wz), (Math.abs(yaw) * Math.abs(up.z) * 1.15) / Math.max(up.y, 0.4)));
  }
  // soft dead zone: hand tremor and sensor drift fade out under 1.5 degrees a second, nothing snaps
  const m = Math.hypot(yaw, pitch) / (1.5 * D),
    k = m < 1 ? m * m * (3 - 2 * m) : 1;
  yaw *= k;
  pitch *= k;
  gyro.yaw = yaw;
  gyro.pitch = pitch;
  if (dt && want()) {
    gyro.x += yaw * dt * settings.gyroSens;
    gyro.y += pitch * dt * settings.gyroSens;
  }
  return true;
}
const RANK = { motion: 0, sensor: 1, orient: 2 };
function onMotion(e) {
  const r = e.rotationRate,
    g = e.accelerationIncludingGravity;
  if (!r || r.alpha == null || r.beta == null) {
    sawEmpty = true;
    return;
  }
  grav[0] = g?.x || 0;
  grav[1] = g?.y || 0;
  grav[2] = g?.z || 0;
  feed('motion', r.alpha * D, r.beta * D, (r.gamma || 0) * D, e.timeStamp || performance.now(), g && g.z != null ? grav : null);
}
const grav = [0, 0, 0],
  q0 = [0, 0, 0, 1];
let qt = 0;
function onOrient(e) {
  if (e.alpha == null || e.beta == null || e.gamma == null) {
    sawEmpty = true;
    return;
  }
  // angles wrap and flip, so compare whole attitudes: the turn from the last one to this one, seen from the phone
  const t = e.timeStamp || performance.now(),
    a = (e.alpha * D) / 2,
    b = (e.beta * D) / 2,
    c = (e.gamma * D) / 2,
    ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cc = Math.cos(c),
    sc = Math.sin(c),
    x = sb * cc * ca - cb * sc * sa,
    y = cb * sc * ca + sb * cc * sa,
    z = cb * cc * sa + sb * sc * ca,
    w = cb * cc * ca - sb * sc * sa,
    [X, Y, Z, W] = q0;
  let dx = W * x - X * w - Y * z + Z * y,
    dy = W * y - Y * w - Z * x + X * z,
    dz = W * z - Z * w - X * y + Y * x;
  const dw = W * w + X * x + Y * y + Z * z,
    dt = (t - qt) / 1000,
    l = Math.hypot(dx, dy, dz),
    k = l > 1e-7 && dt > 0 && dt < 0.25 ? (2 * Math.atan2(l, Math.abs(dw)) * (dw < 0 ? -1 : 1)) / (l * dt) : 0;
  q0[0] = x;
  q0[1] = y;
  q0[2] = z;
  q0[3] = w;
  qt = t;
  // which way is up, in phone axes: bottom row of the rotation matrix
  grav[0] = 2 * (x * z - w * y);
  grav[1] = 2 * (y * z + w * x);
  grav[2] = 1 - 2 * (x * x + y * y);
  feed('orient', dx * k, dy * k, dz * k, t, grav);
}
function startSensor() {
  if (sensor || typeof window.Gyroscope !== 'function') return;
  try {
    const s = (sensor = new window.Gyroscope({ frequency: 60 }));
    s.addEventListener('reading', () => feed('sensor', s.x, s.y, s.z, s.timestamp ?? performance.now(), null));
    s.addEventListener('error', e => {
      if (e.error?.name === 'NotAllowedError') denied = true;
      if (e.error?.name === 'NotReadableError') sawEmpty = true;
    });
    s.start();
  } catch (e) {
    if (e?.name === 'SecurityError' || e?.name === 'NotAllowedError') denied = true;
    sensor = null;
  }
}

// ---- on, off, and saying what is wrong
const framed = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};
const policyBlocks = () => {
  try {
    const p = document.permissionsPolicy || document.featurePolicy;
    return !!p?.allowsFeature && !(p.allowsFeature('gyroscope') && p.allowsFeature('accelerometer'));
  } catch {
    return false;
  }
};
function live() {
  gyro.state = 'live';
  gyro.why = gyro.code = '';
  gyro.canOpen = false;
  for (const t of timers) clearTimeout(t);
  timers = [];
  if (gyro.src !== 'orient') removeEventListener('deviceorientation', onOrient);
  if (gyro.src === 'motion' && sensor) {
    try {
      sensor.stop();
    } catch {}
    sensor = null;
  }
  done?.(true);
  done = null;
  G.emit('gyro', gyro);
}
function fail(code) {
  gyro.state = 'fail';
  gyro.code = code;
  const f = framed();
  gyro.canOpen = false;
  gyro.why = {
    insecure:
      'This page is not on a secure address (https), and browsers only share the motion sensor with secure pages. Open the https link instead.',
    blocked:
      'The game is running inside another page, and that page does not pass the motion sensor on. The game cannot change that. Gyro needs the game open as its own page in a browser.',
    denied: f
      ? 'The browser or app refuses to share motion data here. If it has a site setting for motion sensors, allow it and try again.'
      : 'Motion sensors are turned off for this site. Allow them in the browser’s site settings, then try again.',
    app: 'Motion is not available here. The Claude app does not pass it on to games. Open this game’s link in Chrome to use gyro.',
    asked: 'The browser needs your OK first. Try again and choose Allow when it asks about motion sensors.',
    none: 'The browser reports no gyroscope on this device.',
    unsupported: 'This browser does not offer the motion sensor. Try Chrome.',
    quiet: f
      ? 'No motion data reaches the game here. It is running inside another page, which may be why. Gyro is most likely to work with the game open as its own page in a browser.'
      : 'No motion data is arriving. Check that motion sensors are allowed for this site, then try again.',
  }[code];
  if (f && (code === 'blocked' || code === 'quiet' || code === 'denied')) offerTab();
  done?.(false);
  done = null;
  G.emit('gyro', gyro);
}
// The button only appears when this address, fetched on its own, really is the game. An embedded copy often has no address that works alone.
async function offerTab() {
  const me = run;
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const t = await (await fetch(location.href, { cache: 'force-cache' })).text();
    if (me !== run || gyro.state !== 'fail' || !/id=["']?view\b/.test(t) || !/id=["']?bootmsg\b/.test(t)) return;
    gyro.canOpen = true;
    G.emit('gyro', gyro);
  } catch {}
}
function verdict() {
  if (gyro.state === 'live') return;
  if (!window.isSecureContext) return fail('insecure');
  if (framed() && policyBlocks()) return fail('blocked');
  if (permDenied) return fail('denied');
  if (unanswered) return fail('asked');
  if (denied || policyBlocks()) return fail('denied');
  if (sawEmpty) return fail('none');
  if (!window.DeviceMotionEvent && !window.DeviceOrientationEvent && !window.Gyroscope) return fail('unsupported');
  fail('quiet');
}
function stop() {
  for (const t of timers) clearTimeout(t);
  timers = [];
  removeEventListener('devicemotion', onMotion);
  removeEventListener('deviceorientation', onOrient);
  try {
    sensor?.stop();
  } catch {}
  sensor = null;
  done?.(false);
  done = null;
  last = qt = 0;
  sawEmpty = denied = permDenied = unanswered = false;
  run++;
  Object.assign(gyro, { state: 'off', why: '', code: '', canOpen: false, src: '', hz: 0, yaw: 0, pitch: 0, x: 0, y: 0 });
}
// Safari, and Chrome since version 151, have a permission call for motion data. Where the setting is Ask, a page gets no readings at all until it
// has made that call, and the question can only be shown after a tap.
const asks = () => typeof window.DeviceMotionEvent?.requestPermission === 'function';
const permission = async () => {
  try {
    return (await navigator.permissions.query({ name: 'gyroscope' })).state;
  } catch {
    return '';
  }
};
// Inside a claude.ai page the viewer is asked through that page's own permission call, and saying yes reloads the game (the setting is saved, so
// gyro then starts by itself). The namespace is fetched early: asking has to happen right after a tap.
let host = null;
const hostReady = (async () => {
  try {
    host = (await window.claude?.use?.('permissions')) || null;
  } catch {}
  return host;
})();
const hostState = async () => {
  try {
    return host ? String((await host.state('motion')) ?? '') : '';
  } catch {
    return '';
  }
};
const soon = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
// Gyro was left on last time: start it, or wait for the first tap where the browser has to ask.
export async function resumeGyro() {
  if (window.claude?.use) await soon(hostReady, 8000);
  const hs = await hostState();
  if (hs === 'unavailable' || hs === 'denied' || ((!hs || hs === 'granted') && (!asks() || (await permission()) === 'granted'))) return startGyro();
  const go = () => {
    removeEventListener('click', go, true);
    if (settings.gyro && gyro.state === 'off') startGyro();
  };
  addEventListener('click', go, true);
}
// Resolves true once readings arrive, false when they do not. gyro.why then says what is in the way.
export async function startGyro() {
  stop();
  const me = run;
  gyro.state = 'wait';
  G.emit('gyro', gyro);
  if (window.claude?.use && !host) await soon(hostReady, 1500);
  if (me !== run) return false;
  if (host) {
    let st = await hostState();
    if (st !== 'granted' && st !== 'unavailable') {
      try {
        await host.request(['motion']);
      } catch {}
      st = await hostState();
    }
    if (me !== run) return false;
    if (st === 'unavailable') {
      fail('app');
      return false;
    }
    if (st === 'denied') permDenied = true;
  }
  if (asks()) {
    let a = '';
    try {
      a = await window.DeviceMotionEvent.requestPermission();
    } catch {}
    if (me !== run) return false;
    if (a === 'denied') permDenied = true;
    else if (a !== 'granted') unanswered = true;
  }
  const p = new Promise(r => (done = r));
  addEventListener('devicemotion', onMotion);
  timers.push(
    setTimeout(startSensor, 450),
    setTimeout(() => addEventListener('deviceorientation', onOrient), 800),
    setTimeout(verdict, WAIT),
  );
  permission().then(a => {
    if (me === run && a === 'denied') permDenied = true;
  });
  if (!window.isSecureContext || policyBlocks()) verdict(); // known at once. The listeners stay, so data that turns up anyway still wins
  return p;
}
export function stopGyro() {
  stop();
  G.emit('gyro', gyro);
}
// false when the surrounding page refuses to open tabs
export function openOwnTab() {
  let w = null;
  try {
    w = window.open(location.href, '_blank');
  } catch {}
  if (w) return true;
  gyro.canOpen = false;
  gyro.why = 'The page around the game will not let it open a tab. Open the game’s link in a browser instead.';
  G.emit('gyro', gyro);
  return false;
}
// hands this frame's turn to the player code. Anything nobody picked up is dropped, so the view never jumps later
export function takeGyro(out) {
  out.x = clamp(gyro.x, -1.5, 1.5);
  out.y = clamp(gyro.y, -1.5, 1.5);
  gyro.x = gyro.y = 0;
}
