import { clamp } from '../core/ctx.js';
import { el, settings } from './settings.js';
import { gyro, startGyro, openOwnTab } from './gyro.js';
// The strip under the gyro setting: a dot that follows the phone, or the reason why there is nothing to follow.
export function gyroPanel(parent) {
  const box = el('div', 'gyp', parent),
    pad = el('div', 'gyd', box, '<s></s><u></u><i></i>'),
    dot = pad.lastChild,
    side = el('div', 'gyt', box),
    text = el('span', '', side),
    acts = el('div', 'gya', side);
  let x = 0,
    y = 0,
    key = '',
    t0 = 0;
  const button = (label, fn) => {
    const b = el('button', 'btn sm', acts);
    el('span', '', b).textContent = label;
    b.onclick = fn;
  };
  const tick = t => {
    if (!box.isConnected) return;
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (t - t0) / 1000 || 0);
    t0 = t;
    const on = !!settings.gyro,
      live = on && gyro.state === 'live',
      moving = live && Math.hypot(gyro.yaw, gyro.pitch) > 0.02,
      k = !on ? 'off' : live ? 'live' + moving : gyro.state + gyro.why + gyro.canOpen;
    if (k !== key) {
      key = k;
      box.className = 'gyp ' + (!on ? 'off' : gyro.state);
      acts.textContent = '';
      if (live) text.textContent = moving ? 'Working. The dot follows the phone' : 'Working. Tilt the phone and watch the dot';
      else if (gyro.state === 'fail') {
        text.textContent = gyro.why;
        if (gyro.canOpen) button('Open in its own tab', openOwnTab);
        button('Try again', () => startGyro());
      } else text.textContent = 'Looking for the motion sensor';
    }
    // the dot moves with the view turn and drifts back to the middle when the phone is still
    const back = Math.exp(-dt * 1.6);
    x = clamp((x - (live ? gyro.yaw * settings.gyroSens * dt : 0)) * back, -0.6, 0.6);
    y = clamp((y - (live ? gyro.pitch * settings.gyroSens * dt : 0)) * back, -0.35, 0.35);
    dot.style.transform = `translate(${((x / 0.6) * 5.2).toFixed(2)}rem,${((y / 0.35) * 1.7).toFixed(2)}rem)`;
  };
  requestAnimationFrame(tick);
  return box;
}
