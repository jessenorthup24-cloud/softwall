// Being hit, on the glass: a stain and a dark edge on the side the shot came from. Pixel splats are drawn once into small canvases.
import { G, clamp, rng } from '../core/ctx.js';
import { settings, M } from '../ui/settings.js';
let box = null,
  edge = null,
  pics = null;
const pool = [];
function splats() {
  const R = rng(77),
    out = [];
  for (let k = 0; k < 4; k++) {
    // thrown from the left edge towards the middle: fat at the rim, single drops further in
    const c = document.createElement('canvas'),
      N = 56,
      g = c.getContext('2d'),
      L = [];
    c.width = c.height = N;
    for (let i = 0; i < 9; i++) L.push([R() * 9 - 3, N / 2 + (R() - 0.5) * 30, 5 + R() * 8, 1]);
    for (let i = 0; i < 38; i++) {
      const t = R(),
        a = (R() - 0.5) * 1.5;
      L.push([6 + Math.cos(a) * t * 46, N / 2 + Math.sin(a) * t * 34, 0.6 + (1 - t) * (1 - t) * 5 * R() + R() * 0.6, 1.1 + t * 1.2]);
    }
    const d = g.createImageData(N, N);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let h = 0,
          up = 0;
        for (const [a, b, r, s] of L) {
          const q = 1 - Math.hypot((x - a) / (r * s), (y - b) / r);
          if (q > h) {
            h = q;
            up = r > 3 ? (b - y - (x - a) * 0.4) / r : 0; // wet sheen on the upper side of the big ones
          }
        }
        if (h <= 0) continue;
        const c3 = h < 0.18 ? [74, 6, 6] : up > 0.3 && h > 0.3 && h < 0.5 ? [214, 48, 38] : [138, 12, 10];
        d.data.set([...c3, h < 0.18 ? 215 : 240], (y * N + x) * 4);
      }
    g.putImageData(d, 0, 0);
    out.push(`url(${c.toDataURL()})`);
  }
  return out;
}
function build() {
  const hud = document.getElementById('hud');
  if (!hud) return false;
  box = document.createElement('div');
  box.className = 'bsc';
  hud.prepend(box);
  edge = box.appendChild(document.createElement('div'));
  edge.className = 'edge';
  for (let i = 0; i < 6; i++) pool.push(box.appendChild(document.createElement('i')));
  pics = splats();
  return true;
}
let next = 0;
const show = (e, frames, ms, ease = 'ease-in') => {
  try {
    e.getAnimations().forEach(a => a.cancel());
    e.animate(frames, { duration: ms, easing: ease, fill: 'both' });
  } catch {}
};
// drawing the splats takes a tenth of a second: do it while the round is being prepared, not at the first hit
G.on('phase', e => {
  if (e.phase === 'prep' && !box) setTimeout(() => box || build(), 700);
});
G.on('playerHurt', e => {
  if (!box && !build()) return;
  const P = G.player,
    amt = e.amount || 10,
    k = clamp(amt / 45, 0.35, 1.5),
    mode = settings.blood,
    still = settings.reduceMotion;
  // bearing of the shooter in the view: x right, y towards the top of the screen
  let x = 0,
    y = -1;
  if (e.dir && Math.hypot(e.dir.x, e.dir.z) > 0.05) {
    const a = P.viewYaw ?? P.yaw,
      c = Math.cos(a),
      s = Math.sin(a),
      l = Math.hypot(e.dir.x, e.dir.z);
    x = -(e.dir.x * c - e.dir.z * s) / l;
    y = (e.dir.x * s + e.dir.z * c) / l;
  }
  const m = Math.max(Math.abs(x), Math.abs(y)),
    ex = x / m,
    ey = y / m; // on the screen's rim
  const red = mode === 'off' ? '58,40,28' : '120,8,4';
  edge.style.background = `radial-gradient(ellipse ${46 + 8 * k}% ${62 + 10 * k}% at ${50 + ex * 52}% ${50 - ey * 54}%,rgba(${red},.92),rgba(${red},.45) 48%,transparent 74%)`;
  show(edge, [{ opacity: clamp(0.45 + k * 0.45, 0, still ? 0.6 : 1) }, { opacity: 0 }], 520 + 420 * k);
  if (mode === 'off' || still) return;
  const n = mode === 'reduced' ? 1 : amt > 38 ? 3 : amt > 14 ? 2 : 1,
    ang = Math.atan2(ey * M.h, -ex * M.w); // splats are drawn flying right, so turn them to fly inward
  for (let i = 0; i < n; i++) {
    const s = pool[(next = (next + 1) % pool.length)],
      j = i ? (Math.random() - 0.5) * 0.7 : (Math.random() - 0.5) * 0.2,
      size = Math.min(
        (mode === 'reduced' ? 11 : 14.5) * (0.75 + k * 0.45) * (i ? 0.55 + Math.random() * 0.3 : 1) * M.s * 10,
        M.h * (0.36 + 0.14 * Math.abs(ex)),
      ),
      px = 0.5 + ex * 0.5 + (Math.abs(ex) < 1 ? j : 0),
      py = 0.5 - ey * 0.5 + (Math.abs(ey) < 1 ? j : 0);
    s.style.cssText = `left:${px * 100}%;top:${py * 100}%;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 0;background-image:${pics[(Math.random() * 4) | 0]};transform-origin:0 50%`;
    const r = `rotate(${(ang + j * 0.6).toFixed(2)}rad)`;
    show(
      s,
      [
        { opacity: 0.95, transform: r + ' scale(.7)' },
        { opacity: 0.95, transform: r + ' scale(1)', offset: 0.1 },
        { opacity: 0.8, transform: r + ' scale(1.02)', offset: 0.45 },
        { opacity: 0, transform: r + ' scale(1.04)' },
      ],
      560 + 480 * k,
      'linear',
    );
  }
});
// a person going down is its own answer from the hit marker, between a hit and a kill
G.on('opDowned', e => {
  if (e.op && !e.op.isPlayer && (e.own || e.shooter?.isPlayer) && e.op.team !== G.match.side) G.hud.hitmark?.('down', e.zone === 'head', 60);
});
