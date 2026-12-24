// The whiteboard: drawing with one finger, two fingers to zoom, magnets for the men, a small picker for what each does at a stop.
import { G, clamp } from '../core/ctx.js';
import { M, el, px, py, buzz, store } from '../ui/settings.js';
import { icon, setIcon, iconURL } from '../ui/icons.js';
import { nav } from '../ops/nav.js';
import { layers, paint, clearCache, bx, bz, INK, levelAt, levelY, levelName, stairs, onStair, stairEnd, hatches, roomAt } from './draw.js';
import { text, ring, smooth, seed, width } from './pen.js';
import { solve, crossings, nearest, forget } from './route.js';
import { ACTS, choices, target, throws, attach, plantSpot } from './acts.js';
import { auto } from './auto.js';
const EXT = { x0: -12, x1: 12.8, z0: -9, z1: 9 };
const hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  CORE = { x0: -10.3, x1: 11.1, z0: -8.4, z1: 7.8 },
  RED = '#d02a1c';
let root,
  bg,
  ink,
  ctl = {},
  S = null, // everything about the board that is up now
  dirty = 0;
const img = {},
  pic = (n, c = '#1b1712') => {
    const k = n + c;
    if (!img[k]) {
      img[k] = new Image();
      img[k].onload = () => (dirty |= 2);
      img[k].src = iconURL(n, c, { mono: true });
    }
    return img[k];
  };
// the closest doorway worth watching from a spot
export function nearDoor(p) {
  const r = roomAt(p.x, p.z, p.l),
    y = levelY(p.l);
  let b = null,
    bd = 1e9;
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall' || Math.abs(o.panel.O[1] - y) > 0.3 || (r ? !o.rooms.includes(r.id) : !o.outside)) continue;
    const d = Math.hypot(o.center.x - p.x, o.center.z - p.z),
      s = (d < 1.6 ? 9 : d) + (o.kind === 'window' ? 3 : 0);
    if (s < bd) {
      bd = s;
      b = o;
    }
  }
  return b ? { x: b.center.x, z: b.center.z } : { x: p.x, z: p.z - 3 };
}
// ---------------------------------------------------------------- view
const K = () => S.k * S.zoom,
  SX = x => S.tx + x * K(),
  SY = z => S.ty + z * K(),
  UX = x => (x - S.tx) / K(),
  UY = y => (y - S.ty) / K(),
  PX = p => SX(bx(p.x)),
  PY = p => SY(bz(p.z)),
  toWorld = (x, y) => ({ x: clamp(UX(x), CORE.x0, CORE.x1), z: clamp(UY(y), CORE.z0, CORE.z1), l: S.level });
const chief = () => !!G.brief?.open; // he stands at the top of the board while he reports
function fit(keep) {
  const s = M.s,
    r = (S.rect = { x0: M.sl + 142 * s, x1: M.w - M.sr - 104 * s, y0: (chief() ? 76 : 27) * s + M.st, y1: M.h - 58 * s - M.sb * 0.5 });
  // leave room in the yard only on the side the magnets start from
  const p = S.you.pos,
    ns = Math.abs(p.z) >= Math.abs(p.x),
    at = S.side === 'attack';
  EXT.z0 = at && ns && p.z < 0 ? -9.7 : -8.75;
  EXT.z1 = at && ns && p.z > 0 ? 9.45 : 8.1;
  S.k = Math.min((r.x1 - r.x0) / (EXT.x1 - EXT.x0), (r.y1 - r.y0) / (EXT.z1 - EXT.z0));
  if (!keep) S.zoom = 1;
  const k = K();
  if (S.zoom <= 1.001) {
    S.tx = (r.x0 + r.x1) / 2 - ((EXT.x0 + EXT.x1) / 2) * k;
    S.ty = (r.y0 + r.y1) / 2 - ((EXT.z0 + EXT.z1) / 2) * k;
  }
  hold();
  dirty = 3;
}
function hold() {
  // the plan never slides out of reach
  const r = S.rect,
    k = K();
  if (S.zoom > 1.001) {
    S.tx = clamp(S.tx, r.x1 - EXT.x1 * k, r.x0 - EXT.x0 * k);
    S.ty = clamp(S.ty, r.y1 - EXT.z1 * k, r.y0 - EXT.z0 * k);
  }
}
function zoomAt(x, y, z) {
  const u = UX(x),
    v = UY(y);
  S.zoom = clamp(z, 1, 3.2);
  if (S.zoom < 1.02) return fit();
  S.tx = x - u * K();
  S.ty = y - v * K();
  hold();
  dirty = 3;
}
const dpr = () => Math.min(G.q?.tier === 'low' ? 1.5 : 2.5, devicePixelRatio || 1);
function size() {
  const d = dpr();
  for (const c of [bg, ink]) {
    const w = Math.round(M.w * d),
      h = Math.round(M.h * d);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    c.style.width = M.w + 'px';
    c.style.height = M.h + 'px';
  }
}
// ---------------------------------------------------------------- painting
function paintBg() {
  const g = bg.getContext('2d'),
    d = dpr(),
    s = M.s;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.fillStyle = '#f1efe8';
  g.fillRect(0, 0, M.w, M.h);
  // gloss, and what the last briefing left behind
  const l = g.createLinearGradient(0, 0, M.w * 0.9, M.h);
  l.addColorStop(0, 'rgba(255,255,255,.75)');
  l.addColorStop(0.45, 'rgba(255,255,255,0)');
  l.addColorStop(1, 'rgba(120,112,96,.16)');
  g.fillStyle = l;
  g.fillRect(0, 0, M.w, M.h);
  g.lineCap = 'round';
  for (const [x, y, w, r, c] of [
    [0.24, 0.72, 110, -0.2, 'rgba(60,80,120,.05)'],
    [0.62, 0.2, 150, 0.12, 'rgba(120,60,50,.045)'],
    [0.8, 0.62, 90, -0.4, 'rgba(60,70,60,.05)'],
  ]) {
    g.save();
    g.translate(M.w * x, M.h * y);
    g.rotate(r);
    g.strokeStyle = c;
    g.lineWidth = 15 * s;
    g.beginPath();
    for (let i = 0; i < 5; i++) g.lineTo((i % 2 ? 1 : -1) * w * 0.5 * s, (i - 2) * 11 * s);
    g.stroke();
    g.restore();
  }
  const k = K(),
    r = S.rect;
  g.save();
  g.beginPath();
  g.rect(r.x0 - 8 * s, r.y0 - 4 * s, r.x1 - r.x0 + 16 * s, r.y1 - r.y0 + 8 * s);
  if (S.zoom > 1.001) g.clip();
  g.setTransform(d * k, 0, 0, d * k, d * S.tx, d * S.ty);
  paint(g, layers(S.level, S.site), (k / S.zoom ** 0.45) * (1 / s));
  g.restore();
  // heading, by hand
  g.setTransform(d, 0, 0, d, 0, 0);
  g.lineJoin = 'round';
  seed(5);
  const t = new Path2D(),
    t2 = new Path2D(),
    x = M.sl + 16 * s,
    y = M.st + 20 * s;
  text(t, S.side === 'attack' ? 'Attack' : 'Defend', x, y, 15 * s, 'left');
  const nm = S.site?.name || '',
    w = Math.min(9.5 * s, ((118 * s) / width(nm, 1)) * 1);
  text(t2, nm, x, y + 21 * s, w, 'left');
  g.strokeStyle = INK;
  g.lineWidth = 2.6 * s;
  g.stroke(t);
  g.strokeStyle = '#c9490a';
  g.lineWidth = 1.7 * s;
  g.stroke(t2);
}
const onLevel = (n, y) => Math.abs(n.y - y) < 1.45;
function trace(g, m) {
  // the part of a man's route that is on this floor, as screen polylines
  const N = m.sol?.nodes,
    y = levelY(S.level),
    out = [];
  let c = null;
  if (!N) return out;
  for (let i = 0; i < N.length; i++) {
    const n = N[i],
      q = N[i + 1];
    if (!onLevel(n, y)) {
      c = null;
      continue;
    }
    if (!c) out.push((c = []));
    c.push(i === 0 ? [SX(m.at.x), SY(m.at.z)] : [PX(n), PY(n)]);
    if (q && !onLevel(q, y)) {
      // run it to the middle of the stairs
      const t = clamp((Math.abs(y - n.y) + 1.45) / Math.max(0.1, Math.abs(q.y - n.y)), 0, 1);
      if (Math.abs(q.y - n.y) > 0.5) c.push([PX(n) + (PX(q) - PX(n)) * t, PY(n) + (PY(q) - PY(n)) * t]);
    }
  }
  return out.filter(p => p.length > 1);
}
const poly = (g, p) => {
  g.beginPath();
  p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
};
function arrows(g, p, s, gap) {
  let d = gap * 0.55;
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1],
      [x1, y1] = p[i],
      L = Math.hypot(x1 - x0, y1 - y0);
    while (d < L) {
      const x = x0 + ((x1 - x0) * d) / L,
        y = y0 + ((y1 - y0) * d) / L,
        a = Math.atan2(y1 - y0, x1 - x0);
      g.beginPath();
      g.moveTo(x - Math.cos(a - 0.6) * 8 * s, y - Math.sin(a - 0.6) * 8 * s);
      g.lineTo(x, y);
      g.lineTo(x - Math.cos(a + 0.6) * 8 * s, y - Math.sin(a + 0.6) * 8 * s);
      g.stroke();
      d += gap;
    }
    d -= L;
  }
}
function pill(g, x, y, t, bgc, fg) {
  const s = M.s;
  g.font = `800 ${11.5 * s}px SWText,sans-serif`;
  const w = g.measureText(t).width + 12 * s,
    r = S.rect;
  x = clamp(x - w / 2, r.x0 - 4, r.x1 - w + 4);
  y = clamp(y, r.y0 + 9 * s, r.y1 - 9 * s);
  g.fillStyle = bgc;
  g.fillRect(x, y - 9 * s, w, 18 * s);
  g.fillStyle = fg;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(t, x + 6 * s, y + 0.5);
}
export const knob = s => {
  // where the aim handle of a stop sits, in board units
  const x = bx(s.x),
    z = bz(s.z),
    ax = bx(s.aim.x),
    az = bz(s.aim.z),
    d = Math.hypot(ax - x, az - z) || 1;
  if (throws(s.k)) return [ax, az];
  const T = s.k !== 'hold' && target(s);
  if (T) return [T.at.x, T.at.z];
  return [x + ((ax - x) / d) * 2.5, z + ((az - z) / d) * 2.5];
};
// does the throw hit a wall before it gets there?
const walled = s =>
  crossings(
    [
      { x: s.x, z: s.z, l: s.l },
      { x: s.aim.x, z: s.aim.z, l: s.l },
    ],
    {},
  ).some(c => c.text);
const AIMED = { hold: 1, stack: 1, breach: 1, flash: 1, smoke: 1, frag: 1, reinforce: 1, barricade: 1, mine: 1 };
function badge(g, x, y, ic, col, on, wait) {
  const s = M.s,
    r = (on ? 14.5 : 11.5) * s;
  g.beginPath();
  g.arc(x + 1.5 * s, y + 2 * s, r, 0, 7);
  g.fillStyle = 'rgba(40,34,24,.28)';
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = '#fffdf7';
  g.fill();
  g.lineWidth = 3 * s;
  g.strokeStyle = col;
  g.stroke();
  g.imageSmoothingEnabled = false;
  const q = (on ? 17 : 13) * s,
    I = pic(ic);
  if (I.complete && I.width) g.drawImage(I, x - q / 2, y - q / 2, q, q);
  if (wait) {
    g.fillStyle = '#ff7a14';
    g.fillRect(x + r * 0.35, y - r - 5 * s, 24 * s, 12 * s);
    g.fillStyle = '#15130f';
    g.font = `800 ${9.5 * s}px SWText,sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Wait', x + r * 0.35 + 12 * s, y - r + 1.5 * s);
  }
}
function aimMark(g, m, st, on) {
  const s = M.s,
    k = K(),
    x = PX(st),
    y = PY(st),
    [ax, az] = knob(st),
    X = SX(ax),
    Y = SY(az),
    a = Math.atan2(Y - y, X - x);
  g.globalAlpha = on ? 1 : 0.6;
  if (st.k === 'hold') {
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, 2.9 * k, a - 0.42, a + 0.42);
    g.closePath();
    g.save();
    g.globalAlpha *= 0.17;
    g.fillStyle = m.c.ink;
    g.fill();
    g.restore();
    g.setLineDash([5 * s, 4 * s]);
    g.lineWidth = 1.3 * s;
    g.strokeStyle = m.c.ink;
    g.stroke();
    g.setLineDash([]);
  } else {
    const T = target(st);
    g.strokeStyle = throws(st.k) && walled(st) ? RED : m.c.ink;
    if (T?.wall || T?.o) {
      // the wall or doorway he works on
      const w = T.wall || T.o.panel,
        h = T.wall ? (st.k === 'reinforce' ? w.w / 2 : 0.6) : T.o.w / 2,
        c = T.wall && st.k === 'reinforce' ? w.center : T.at;
      g.lineWidth = 7 * s;
      g.globalAlpha *= 0.55;
      g.beginPath();
      g.moveTo(SX(c.x - w.u[0] * h), SY(c.z - w.u[2] * h));
      g.lineTo(SX(c.x + w.u[0] * h), SY(c.z + w.u[2] * h));
      g.stroke();
      g.globalAlpha = on ? 1 : 0.6;
    }
    g.lineWidth = 1.8 * s;
    g.setLineDash([5 * s, 4 * s]);
    g.beginPath();
    g.moveTo(x, y);
    if (throws(st.k)) g.quadraticCurveTo((x + X) / 2 - (Y - y) * 0.18, (y + Y) / 2 + (X - x) * 0.18 - 12 * s, X, Y);
    else g.lineTo(X, Y);
    g.stroke();
    g.setLineDash([]);
    if (throws(st.k)) {
      g.beginPath();
      g.arc(X, Y, 1.05 * k, 0, 7);
      g.globalAlpha *= 0.2;
      g.fillStyle = m.c.ink;
      g.fill();
      g.globalAlpha = on ? 1 : 0.6;
      g.stroke();
    }
  }
  if (on) {
    g.beginPath();
    g.arc(X, Y, 8 * s, 0, 7);
    g.fillStyle = m.c.ink;
    g.fill();
    g.lineWidth = 2 * s;
    g.strokeStyle = '#fffdf7';
    g.stroke();
    g.beginPath();
    g.arc(X, Y, 13 * s, 0, 7);
    g.lineWidth = 1.2 * s;
    g.strokeStyle = m.c.ink;
    g.stroke();
  }
  g.globalAlpha = 1;
}
function star(g, x, y, col) {
  const s = M.s;
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = (i % 2 ? 6.5 : 13) * s,
      a = (i / 16) * 6.283 + 0.2;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = '#fffdf7';
  g.fill();
  g.lineWidth = 2.4 * s;
  g.strokeStyle = col;
  g.stroke();
  g.beginPath();
  g.arc(x, y, 2.6 * s, 0, 7);
  g.fillStyle = col;
  g.fill();
}
function cross(g, x, y) {
  const s = M.s;
  g.strokeStyle = RED;
  g.lineWidth = 3.2 * s;
  g.beginPath();
  for (const k of [1, -1]) {
    g.moveTo(x - 7 * s, y - 7 * k * s);
    g.lineTo(x + 7 * s, y + 7 * k * s);
  }
  g.stroke();
}
function crossMarks(g, list, col, live) {
  for (const c of list) {
    if (c.l !== S.level) continue;
    const x = SX(c.x),
      y = SY(c.z),
      s = M.s;
    if (c.kind === 'breach' || c.kind === 'hatch') {
      star(g, x, y, col);
      if (S.sel.plan.stops.some(q => q.cross && q.wait && hyp(q, c) < 1.2) && S.sel.c.ink === col) {
        g.fillStyle = '#ff7a14';
        g.fillRect(x + 5 * s, y - 20 * s, 24 * s, 12 * s);
        g.fillStyle = '#15130f';
        g.font = `800 ${9.5 * s}px SWText,sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('Wait', x + 17 * s, y - 13.5 * s);
      }
    } else if (c.kind === 'window' && (live || c.ok)) {
      g.strokeStyle = col;
      g.lineWidth = 2.4 * s;
      g.beginPath();
      g.arc(x, y, 8 * s, 0, 7);
      g.fillStyle = '#fffdf7';
      g.fill();
      g.stroke();
      g.imageSmoothingEnabled = false;
      const I = pic('vault');
      if (I.complete && I.width) g.drawImage(I, x - 5.5 * s, y - 5.5 * s, 11 * s, 11 * s);
    } else if (c.kind === 'no' || c.text) cross(g, x, y);
  }
}
function route(g, m, on) {
  const s = M.s,
    o = (m.i - 1.5) * 1.6 * s,
    T = trace(g, m);
  g.save();
  g.translate(o, o);
  g.lineCap = g.lineJoin = 'round';
  if (on && m.plan.raw.length > 1 && !m.plan.auto) {
    // the ink as drawn stays faintly under what he will really walk
    g.globalAlpha = 0.16;
    g.strokeStyle = m.c.ink;
    g.lineWidth = 9 * s;
    let p = [];
    const go = () => {
      if (p.length > 1) {
        const P = new Path2D();
        smooth(P, p);
        g.stroke(P);
      }
      p = [];
    };
    for (const q of m.plan.raw) q.l === S.level && !q.via ? p.push([PX(q), PY(q)]) : (go(), q.l === S.level && p.push([PX(q), PY(q)]));
    go();
    g.globalAlpha = 1;
  }
  for (const p of T) {
    poly(g, p);
    g.lineWidth = (on ? 8 : 6) * s;
    g.strokeStyle = 'rgba(241,239,232,.85)';
    g.stroke();
    g.globalAlpha = on ? 1 : 0.72;
    g.lineWidth = (on ? 3.8 : 2.6) * s;
    g.strokeStyle = m.c.ink;
    poly(g, p);
    g.stroke();
    g.lineWidth = (on ? 2.8 : 2.2) * s;
    arrows(g, p, s, 58 * s);
    g.globalAlpha = 1;
  }
  if (m.sol) crossMarks(g, m.sol.cross, m.c.ink);
  g.restore();
}
function magnet(g, m, on) {
  const s = M.s,
    x = SX(m.at.x),
    y = SY(m.at.z),
    r = (on ? 15 : 13) * s;
  g.beginPath();
  g.arc(x + 1.5 * s, y + 2.5 * s, r, 0, 7);
  g.fillStyle = 'rgba(40,34,24,.35)';
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = m.c.ink;
  g.fill();
  g.beginPath();
  g.arc(x, y, r - 3 * s, 3.6, 5.2);
  g.lineWidth = 1.6 * s;
  g.strokeStyle = 'rgba(255,255,255,.6)';
  g.stroke();
  g.fillStyle = '#fffdf7';
  g.font = `400 ${(m.you ? 11 : 15) * s}px SWDisplay,Impact,sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(m.you ? 'You' : m.name[0], x, y + 1 * s);
  if (on) {
    g.beginPath();
    g.arc(x, y, r + 4 * s, 0, 7);
    g.lineWidth = 2 * s;
    g.setLineDash([5 * s, 4 * s]);
    g.strokeStyle = m.c.ink;
    g.stroke();
    g.setLineDash([]);
  }
}
function paintInk() {
  const g = ink.getContext('2d'),
    d = dpr(),
    s = M.s,
    r = S.rect,
    D = S.draw;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, M.w, M.h);
  g.save();
  if (S.zoom > 1.001) {
    g.beginPath();
    g.rect(r.x0 - 8 * s, r.y0 - 4 * s, r.x1 - r.x0 + 16 * s, r.y1 - r.y0 + 8 * s);
    g.clip();
  }
  const all = [...S.men.filter(m => m !== S.sel), S.sel];
  for (const m of all) if (!(D?.m === m)) route(g, m, m === S.sel);
  if (S.level === S.home) for (const m of all) magnet(g, m, m === S.sel);
  for (const m of all) {
    if (D?.m === m || m.you) {
      if (m.you && m !== D?.m) {
        const e = m.sol?.nodes[m.sol.nodes.length - 1];
        if (e && levelAt(e.y) === S.level) badge(g, PX(e), PY(e), 'pin', m.c.ink, m === S.sel);
      }
      continue;
    }
    const on = m === S.sel;
    for (const st of m.plan.stops) {
      if (st.l !== S.level || st.cross) continue;
      if (AIMED[st.k] && st.aim) aimMark(g, m, st, on);
    }
    for (const st of m.plan.stops) if (st.l === S.level && !st.cross) badge(g, PX(st), PY(st), ACTS[st.k][1], m.c.ink, on, st.wait);
    if (on && m.sol)
      for (const n of m.sol.notes)
        if (n.l === S.level) {
          cross(g, PX(n), PY(n));
          pill(g, PX(n), PY(n) - 20 * s, n.text, RED, '#fff');
        }
  }
  if (D) {
    // wet ink
    const m = D.m;
    let p = [];
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = m.c.ink;
    g.lineWidth = 4.6 * s;
    const go = () => {
      if (p.length > 1) {
        const P = new Path2D();
        smooth(P, p);
        g.stroke(P);
      }
      p = [];
    };
    if (S.level === S.home && !D.keep) p.push([SX(m.at.x), SY(m.at.z)]);
    for (const q of m.plan.raw) {
      if (q.l !== S.level) go();
      else {
        if (q.via) p = [];
        p.push([PX(q), PY(q)]);
      }
    }
    if (D.x !== undefined && !D.lock) p.push([D.x, D.y]);
    go();
    crossMarks(g, D.cross || [], m.c.ink, true);
    if (D.hatch) {
      const X = SX(D.hatch.x),
        Y = SY(D.hatch.z);
      g.strokeStyle = '#ff7a14';
      g.lineWidth = 5 * s;
      g.beginPath();
      g.arc(X, Y, 25 * s, -1.57, -1.57 + 6.283 * clamp((performance.now() - D.hatch.t) / 600, 0, 1));
      g.stroke();
    }
  }
  g.restore();
  if (D && D.type !== 'mouse' && D.x !== undefined) loupe(g, D);
}
function loupe(g, D) {
  // what the thumb covers, above it
  const s = M.s,
    R = 43 * s,
    d = dpr(),
    z = 1.7;
  let x = D.x,
    y = D.y - 96 * s;
  if (y < R + 4) {
    y = D.y + 4 * s;
    x = D.x + (D.x > M.w / 2 ? -104 : 104) * s;
  }
  x = clamp(x, R + 4, M.w - R - 4);
  y = clamp(y, R + 4, M.h - R - 4);
  const w = (R * 2) / z;
  (S.lens ||= document.createElement('canvas')).width = S.lens.height = Math.round(R * 2 * d);
  const q = S.lens.getContext('2d');
  q.imageSmoothingEnabled = true;
  for (const c of [bg, ink]) q.drawImage(c, (D.x - w / 2) * d, (D.y - w / 2) * d, w * d, w * d, 0, 0, S.lens.width, S.lens.height);
  g.save();
  g.beginPath();
  g.arc(x, y, R, 0, 7);
  g.fillStyle = '#f1efe8';
  g.fill();
  g.clip();
  g.drawImage(S.lens, x - R, y - R, R * 2, R * 2);
  g.restore();
  g.beginPath();
  g.arc(x, y, R, 0, 7);
  g.lineWidth = 3.5 * s;
  g.strokeStyle = '#2a251d';
  g.stroke();
  g.beginPath();
  g.arc(x, y, 3 * s, 0, 7);
  g.fillStyle = D.m.c.ink;
  g.fill();
}
// ---------------------------------------------------------------- plans
const blank = () => ({ raw: [], stops: [] });
const snap = () => {
  S.hist.push(JSON.stringify({ sel: S.sel.i, p: S.men.map(m => m.plan) }));
  if (S.hist.length > 40) S.hist.shift();
};
function resolve(m) {
  const p = m.plan;
  if (!p.raw.length) {
    m.sol = null;
    p.stops = [];
    return;
  }
  const r = (m.sol = solve(m.op.pos, p.raw, m.you ? {} : m.op.gear)),
    N = r.nodes;
  if (!N.length || m.you) {
    p.stops = [];
    return;
  }
  const last = N[N.length - 1];
  let e = p.stops.find(s => s.end);
  if (!e) p.stops.push((e = { end: true, k: '', wait: false }));
  e.x = last.x;
  e.z = last.z;
  e.l = levelAt(last.y);
  const cr = p.stops.filter(s => s.cross);
  p.stops = p.stops.filter(s => {
    if (s.cross) return false;
    if (s.end) return true;
    const h = nearest(N, s.x, s.z, s.l);
    if (!h || h[2] > 2.5) return false;
    const a = N[h[0]],
      b = N[h[0] + 1] || a;
    s.x = a.x + (b.x - a.x) * h[1];
    s.z = a.z + (b.z - a.z) * h[1];
    return true;
  });
  for (const c of r.cross)
    if ((c.kind === 'breach' || c.kind === 'hatch') && c.ok !== false) {
      const o = cr.find(q => hyp(q, c) < 1.6 && q.l === c.l);
      p.stops.push({ x: c.x, z: c.z, l: c.l, cross: true, k: 'wall', wait: !!o?.wait });
    }
  const used = spent(m, null);
  for (const s of p.stops) {
    if (s.cross) continue;
    const C = choices(m.op, s, spent(m, s));
    if (!s.k || !C.includes(s.k)) {
      const site = S.site.rooms.includes(roomAt(s.x, s.z, s.l)?.id);
      s.k = s.end ? (S.side === 'attack' && site && C.includes('clear') ? 'clear' : 'hold') : 'go';
    }
    s.aim ||= nearDoor(s);
  }
  void used;
}
// charges and grenades the rest of his plan already uses up
function spent(m, but) {
  const u = {};
  for (const c of m.sol?.cross || []) if (c.kind === 'breach' || c.kind === 'hatch') u.breach = (u.breach || 0) + 1;
  for (const s of m.plan.stops) if (s !== but && !s.cross) u[s.k] = (u[s.k] || 0) + 1;
  return u;
}
function setLevel(l, flip) {
  if (S.level === l) return;
  const up = l > S.level;
  S.level = l;
  dirty = 3;
  tabs();
  if (flip) {
    bg.animate(
      [
        { transform: `translateY(${up ? 5 : -5}%)`, opacity: 0.2 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 170, easing: 'ease-out' },
    );
    ctl.big.textContent = levelName(l);
    ctl.big.animate(
      [
        { opacity: 0, transform: 'translate(-50%,-50%) scale(1.3)' },
        { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.18 },
        { opacity: 1, transform: 'translate(-50%,-50%)', offset: 0.65 },
        { opacity: 0, transform: 'translate(-50%,-50%)' },
      ],
      { duration: 1000 },
    );
  }
}
function hint(t, bad) {
  if (G.input?.device === 'pad') t = t.replace(/^Drag/, `Hold ${G.pad.label('A')} and drag`).replace('Tap the line', `Press ${G.pad.label('A')} on the line`);
  if (S.hintT !== t) {
    S.hintT = t;
    ctl.hint.textContent = t;
  }
  ctl.hint.classList.toggle('bad', !!bad);
}
function idleHint() {
  const m = S.sel,
    p = m.plan;
  if (m.you) return hint(p.raw.length ? 'Your own mark. It shows in the round until you reach it' : 'Draw your own way in as a reminder');
  if (m.sol?.notes.length) return hint(m.sol.notes[0].text, true);
  if (!p.raw.length) return hint(`Drag from ${m.name}'s magnet to draw his route`);
  const a = p.stops.find(s => s.end);
  if (a && throws(a.k) && walled(a)) return hint('A wall is in the way of that throw', true);
  if (a && AIMED[a.k])
    return hint(
      throws(a.k)
        ? 'Drag the dot to where it should land'
        : a.k === 'hold'
          ? 'Drag the dot to point him, or the end to go on'
          : 'Drag the dot to pick the wall or door',
    );
  hint('Drag the end to go on. Tap the line to add a stop');
}
// ---------------------------------------------------------------- drawing
function begin(m, keep, e) {
  snap();
  picker(null);
  if (!keep) m.plan = blank();
  else
    m.plan.stops = m.plan.stops
      .map(s =>
        s.end
          ? {
              ...s,
              end: false,
              k: s.k === 'clear' || throws(s.k) || s.wait || ['stack', 'reinforce', 'barricade', 'mine', 'wire', 'breach'].includes(s.k) ? s.k : 'go',
            }
          : s,
      )
      .filter(s => s.k !== 'go' || s.wait);
  m.plan.auto = false;
  S.draw = { m, keep, id: e.pointerId, type: e.pointerType, lock: null, entry: null, hatch: null, len: 0, cross: [], lvl: S.level };
}
function addPoint(x, y) {
  const D = S.draw,
    m = D.m,
    raw = m.plan.raw,
    p = toWorld(x, y),
    last = raw[raw.length - 1];
  D.x = x;
  D.y = y;
  dirty |= 2;
  let inside = false;
  for (const s of stairs()) {
    if (s.lo !== S.level && s.hi !== S.level) continue;
    const [u, v] = onStair(s, p.x, p.z),
      up = s.lo === S.level,
      dep = up ? u : s.len - u,
      in0 = u > 0 && u < s.len && v < s.w / 2 + 0.12,
      key = s.id + up;
    if (!in0) continue;
    inside = true;
    if (D.lock) continue;
    if (D.entry?.in !== true || D.entry.at === undefined) D.entry = { in: true, at: {} };
    D.entry.at[key] ??= dep;
    if (D.entry.at[key] < s.len * 0.42 && dep > 0.8) {
      while (raw.length && raw[raw.length - 1].l === S.level && !raw[raw.length - 1].via) {
        const q = raw[raw.length - 1],
          [a, b] = onStair(s, q.x, q.z);
        if (a > -0.3 && a < s.len + 0.3 && b < s.w / 2 + 0.2) raw.pop();
        else break;
      }
      raw.push(stairEnd(s, !up), { ...stairEnd(s, up), via: 'stair', id: s.id });
      D.lock = s.id;
      D.entry = null;
      setLevel(up ? s.hi : s.lo, true);
      buzz(16);
      G.audio.play?.('click', { own: true });
      hint(`${levelName(S.level)} now. Keep drawing`);
      D.cross = crossings([start(m), ...raw], m.you ? {} : m.op.gear);
      return;
    }
  }
  if (D.lock) {
    if (inside) return;
    D.lock = null;
  }
  if (!inside) D.entry = null;
  // resting on a hatch goes through the floor
  const h =
    !m.you && m.op.gear?.breach > (D.cross || []).filter(c => c.kind === 'breach' || c.kind === 'hatch').length
      ? hatches(S.level).find(q => Math.abs(p.x - q.x) < q.w / 2 && Math.abs(p.z - q.z) < q.h / 2)
      : null;
  if (!h) D.hatch = null;
  else if (D.hatch?.id !== h.id || Math.hypot(x - D.hatch.px, y - D.hatch.py) > 9 * M.s) D.hatch = { ...h, t: performance.now(), px: x, py: y };
  if (last && last.l === p.l && hyp(last, p) < 0.16) return;
  if (last && last.l === p.l) D.len += hyp(last, p);
  raw.push(p);
  const n = D.cross.length;
  D.cross = crossings([start(m), ...raw], m.you ? {} : m.op.gear);
  const c = D.cross[D.cross.length - 1];
  if (D.cross.length > n) {
    buzz(c.text ? [8, 30, 8] : 9);
    if (c.text) hint(c.text, true);
    else hint({ breach: 'Charge on this wall', window: 'In through the window', door: 'Through the door', hatch: 'Down through the hatch' }[c.kind]);
  }
}
const start = m => {
  const w = toWorld(SX(m.at.x), SY(m.at.z));
  return { x: S.side === 'attack' ? w.x : m.op.pos.x, z: S.side === 'attack' ? w.z : m.op.pos.z, l: levelAt(m.op.pos.y) };
};
function finish(cancel) {
  const D = S.draw;
  S.draw = null;
  dirty |= 2;
  if (!D) return;
  const m = D.m;
  if (cancel || (D.len < 0.5 && m.plan.raw.length < 3)) {
    undo(true);
    return;
  }
  resolve(m);
  if (m.sol && !m.sol.nodes.length) {
    undo(true);
    hint('He cannot get there', true);
    return;
  }
  // the ink may end on another floor than the one shown
  const e = m.plan.stops.find(s => s.end);
  if (e && e.l !== S.level) setLevel(e.l, true);
  G.audio.play?.('click', { own: true });
  list();
  idleHint();
  if (e) picker(e);
}
function undo(quiet) {
  const h = S.hist.pop();
  if (!h) return;
  const o = JSON.parse(h);
  S.men.forEach((m, i) => {
    m.plan = o.p[i];
    resolve(m);
  });
  if (!quiet) S.sel = S.men[o.sel] || S.sel;
  picker(null);
  list();
  idleHint();
  dirty |= 2;
}
// ---------------------------------------------------------------- picker
function picker(st) {
  const P = ctl.pick,
    m = S.sel;
  S.pick = st;
  P.classList.toggle('on', !!st);
  if (!st) return;
  P.innerHTML = '';
  P.style.setProperty('--mk', m.c.ink);
  const h = el('header', '', P);
  el('b', '', h).textContent = st.cross ? `${m.name} breaches here` : st.end ? `${m.name}, when he gets there` : `${m.name}, on the way`;
  const x = el('button', 'px', h);
  x.append(icon('check', 18, '#15130f', { mono: true }));
  x.setAttribute('aria-label', 'Done');
  tap(x, () => picker(null));
  if (!st.cross) {
    const t = el('div', 'tiles', P);
    for (const k of choices(m.op, st, spent(m, st))) {
      const b = el('button', st.k === k ? 'on' : '', t),
        n = m.op.gear?.[k];
      b.append(icon(ACTS[k][1], 20, '#15130f', { mono: true }));
      el('span', '', b).textContent = ACTS[k][0];
      if (n > 0) el('em', '', b).textContent = n;
      tap(b, () => {
        snap();
        st.k = k;
        if (throws(k) || k === 'hold') st.aim = aimFor(m, st);
        else st.aim = nearDoor(st);
        if (k === 'breach' || k === 'reinforce') st.aim = wallAim(st) || st.aim;
        if (k === 'plant') {
          const q = plantSpot(st);
          if (q) st.aim = { x: q.x, z: q.z };
        }
        G.audio.play?.('click', { own: true });
        resolve(m);
        list();
        idleHint();
        picker(st);
        dirty |= 2;
      });
    }
  }
  const f = el('footer', '', P);
  if (S.side === 'attack' && st.k !== 'follow') {
    const w = el('button', 'wt' + (st.wait ? ' on' : ''), f);
    el('i', '', w);
    el('span', '', w).textContent = st.cross ? 'Set it, wait for go' : 'Wait for go';
    tap(w, () => {
      snap();
      st.wait = !st.wait;
      G.audio.play?.('click', { own: true });
      list();
      picker(st);
      dirty |= 2;
    });
  }
  if (!st.end && !st.cross) {
    const r = el('button', 'rm', f);
    el('span', '', r).textContent = 'Remove stop';
    tap(r, () => {
      snap();
      m.plan.stops = m.plan.stops.filter(q => q !== st);
      picker(null);
      list();
      dirty |= 2;
    });
  }
  // keep clear of the spot being discussed and of its aim handle
  const s = M.s,
    r = S.rect,
    w = P.offsetWidth,
    hgt = P.offsetHeight,
    X = PX(st),
    Y = PY(st),
    aim = st.aim && !st.cross && st.k ? knob({ ...st, k: st.k === 'clear' || !AIMED[st.k] ? 'hold' : st.k }) : null,
    ax = aim ? SX(aim[0]) : X,
    spots = [
      [Math.max(X, ax) + 34 * s, Y - hgt / 2],
      [Math.min(X, ax) - 34 * s - w, Y - hgt / 2],
      [X - w / 2, Y + 36 * s],
      [X - w / 2, Y - hgt - 36 * s],
    ];
  let best = null,
    bs = 1e9;
  for (const [x0, y0] of spots) {
    const cx = clamp(x0, r.x0 - 4 * s, r.x1 - w + 8 * s),
      cy = clamp(y0, (chief() ? 74 : 27) * s, r.y1 - hgt + 4 * s),
      hit = (a, b, q) => (a > cx - q && a < cx + w + q && b > cy - q && b < cy + hgt + q ? 1 : 0),
      sc = Math.abs(cx - x0) + Math.abs(cy - y0) + hit(X, Y, 16 * s) * 900 + (aim ? hit(ax, SY(aim[1]), 14 * s) * 500 : 0);
    if (sc < bs) {
      bs = sc;
      best = [cx, cy];
    }
  }
  P.style.transform = `translate(${best[0]}px,${best[1]}px)`;
}
function aimFor(m, st) {
  // first guess: on along the way he was going, or at the nearest door
  if (!throws(st.k)) return nearDoor(st);
  const N = m.sol.nodes,
    h = nearest(N, st.x, st.z, st.l);
  let dx = 0,
    dz = 0;
  if (h) {
    const a = N[h[0]],
      b = N[Math.min(N.length - 1, h[0] + 1)],
      q = a === b ? N[Math.max(0, h[0] - 1)] : a;
    dx = b.x - q.x;
    dz = b.z - q.z;
  }
  const d = st.end || Math.hypot(dx, dz) < 0.1 ? nearDoor(st) : { x: st.x + dx, z: st.z + dz };
  const L = Math.hypot(d.x - st.x, d.z - st.z) || 1;
  return { x: clamp(st.x + ((d.x - st.x) / L) * 4.2, CORE.x0, CORE.x1), z: clamp(st.z + ((d.z - st.z) / L) * 4.2, CORE.z0, CORE.z1) };
}
function wallAim(st) {
  const T = target({ ...st, aim: null });
  return T && { x: T.at.x, z: T.at.z };
}
const tap = (b, f) =>
  b.addEventListener('click', e => {
    e.stopPropagation();
    if (S) f(e);
  });
// ---------------------------------------------------------------- side lists
function list() {
  ctl.men.innerHTML = '';
  for (const m of S.men) {
    const b = el('button', (m === S.sel ? 'on' : '') + (m.you ? ' you' : ''), ctl.men);
    b.style.setProperty('--mk', m.c.ink);
    el('i', 'dot', b).textContent = m.you ? '' : m.name[0];
    const t = el('div', '', b);
    el('b', '', t).textContent = m.name;
    const k = el('span', 'kits', t);
    if (m.you) k.textContent = m.plan.raw.length ? 'Route marked' : 'Your own mark';
    else {
      const e = m.plan.stops.find(s => s.end);
      if (e) {
        k.append(icon(ACTS[e.k][1], 12, '#15130f', { mono: true }));
        el('u', '', k).textContent = ACTS[e.k][2] || ACTS[e.k][0];
        if (m.plan.stops.some(s => s.wait)) el('s', '', k).textContent = 'Wait';
      } else {
        const g = Object.entries(m.op.gear || {}).filter(q => q[1] > 0);
        for (const [n, c] of g) {
          k.append(icon({ mine: 'trap', impact: 'frag' }[n] || n, 12, '#3a342a', { mono: true }));
          if (c > 1) el('u', '', k).textContent = c;
        }
        if (!g.length) k.textContent = 'Gun only';
      }
    }
    tap(b, () => {
      S.sel = m;
      picker(null);
      const e = m.plan.stops.find(s => s.end);
      setLevel(e ? e.l : S.home, true);
      G.audio.play?.('click', { own: true });
      list();
      idleHint();
      dirty |= 2;
    });
  }
  caps(ctl.men, 'LB', 'RB');
  const any = S.men.some(m => m.plan.raw.length);
  ctl.undo.disabled = !S.hist.length;
  ctl.clr.disabled = !S.sel.plan.raw.length;
  ctl.all.disabled = !any;
  ctl.last.style.display = S.saved ? '' : 'none';
  const free = S.men.filter(m => !m.you && !m.plan.raw.length).length;
  ctl.free.textContent = free
    ? free === S.men.length - 1
      ? S.side === 'attack'
        ? 'No lines yet: they follow you'
        : 'No lines yet: they take posts'
      : `${free} without a line ${S.side === 'attack' ? `follow${free > 1 ? '' : 's'} you` : `take${free > 1 ? '' : 's'} a post`}`
    : 'Everyone has a line';
}
function tabs() {
  for (const b of ctl.tabs.children) {
    b.classList.toggle('on', b._l === S.level);
    b.classList.toggle('site', b._l === S.site?.level);
  }
}
// ---------------------------------------------------------------- pointers
const ptr = new Map(),
  KEYS = {};
let space = false;
// Q and E: a floor down, up. Everything else is the button that carries the letter
function does(k) {
  if (k === 'Q' || k === 'E') {
    const L = [...ctl.tabs.children],
      b = L[L.findIndex(q => q._l === S.level) + (k === 'Q' ? 1 : -1)];
    b?.click();
  } else if (KEYS[k] && !KEYS[k].disabled && KEYS[k].style.display !== 'none') KEYS[k].click();
  else return false;
  return true;
}
// the letters on the buttons, or what the controller has for them
const PADS = { Z: 'X', Enter: 'Y', K: 'VIEW' };
function names() {
  const p = G.input?.device === 'pad';
  for (const k in KEYS) {
    const e = KEYS[k].querySelector('kbd');
    if (!e) continue;
    e.textContent = p ? (PADS[k] ? G.pad.label(PADS[k]) : '') : k;
    e.style.display = e.textContent ? '' : 'none';
  }
  if (S) {
    caps(ctl.men, 'LB', 'RB');
    caps(ctl.tabs, 'LT', 'RT');
  }
}
// under a list: the two buttons of the controller that go through it
function caps(at, a, b) {
  at.querySelector('.pdc')?.remove();
  if (G.input?.device === 'pad') el('div', 'pdc', at, `<kbd>${G.pad.label(a)}</kbd><kbd>${G.pad.label(b)}</kbd>`);
}
function keys(e) {
  if (!S || G.paused || G.menu?.blocking || G.brief?.loadoutOpen || e.ctrlKey !== (e.ctrlKey && e.code === 'KeyZ') || e.metaKey || e.altKey) return;
  const k = e.code === 'NumpadEnter' ? 'Enter' : e.code.replace(/^(Key|Digit)/, ''),
    m = /^[1-5]$/.test(k) && ctl.men.children[k - 1];
  if (e.code === 'Escape' && S.pick) picker(null);
  else if (e.code === 'Escape' || k === 'P')
    return; // the menu's
  else if (e.code === 'Space') space = true;
  else if (e.repeat) return;
  else if (m) m.click();
  else if (!does(k)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}
function down(e) {
  if (!S) return;
  e.preventDefault();
  const x = px(e),
    y = py(e),
    s = M.s;
  // mouse: right or middle button, or Space, moves the board
  if (e.pointerType === 'mouse' && (e.button || space)) {
    S.pan = { id: e.pointerId, x, y };
    try {
      ink.setPointerCapture(e.pointerId);
    } catch {}
    return;
  }
  ptr.set(e.pointerId, { x, y, sx: x, sy: y });
  try {
    ink.setPointerCapture(e.pointerId);
  } catch {}
  if (ptr.size === 2) {
    // second finger: this is a pinch, not a line. A line already well under way wins.
    if (S.draw && S.draw.len > 3) return;
    if (S.draw) finish(true);
    S.press = S.aim = null;
    const [a, b] = [...ptr.values()];
    S.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: S.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    picker(null);
    return;
  }
  if (ptr.size > 1) return;
  const near = (X, Y, r) => Math.hypot(X - x, Y - y) < r * s,
    sel = S.sel,
    st = sel.plan.stops;
  // 1 the aim dot, 2 a stop, 3 a magnet, else empty board
  for (const q of st)
    if (q.l === S.level && !q.cross && AIMED[q.k] && q.aim) {
      const k = knob(q);
      if (near(SX(k[0]), SY(k[1]), 21) && !near(PX(q), PY(q), 13)) {
        snap();
        S.aim = q;
        picker(null);
        return;
      }
    }
  const P = (S.press = { id: e.pointerId, x, y, type: e.pointerType, e });
  const ss = st.filter(q => q.l === S.level).sort((a, b) => Math.hypot(PX(a) - x, PY(a) - y) - Math.hypot(PX(b) - x, PY(b) - y))[0];
  if (ss && near(PX(ss), PY(ss), 23)) P.stop = ss;
  if (S.level === S.home) {
    const m = S.men.slice().sort((a, b) => Math.hypot(SX(a.at.x) - x, SY(a.at.z) - y) - Math.hypot(SX(b.at.x) - x, SY(b.at.z) - y))[0];
    if (near(SX(m.at.x), SY(m.at.z), 24) && !(P.stop && near(PX(P.stop), PY(P.stop), 13))) {
      P.man = m;
      P.stop = null;
      if (m !== S.sel) {
        S.sel = m;
        list();
        dirty |= 2;
      }
    }
  }
}
function move(e) {
  if (S?.pan?.id === e.pointerId) {
    const x = px(e),
      y = py(e);
    S.tx += x - S.pan.x;
    S.ty += y - S.pan.y;
    S.pan.x = x;
    S.pan.y = y;
    if (S.zoom <= 1.001) fit();
    hold();
    dirty = 3;
    return;
  }
  const p = ptr.get(e.pointerId);
  if (!p || !S) return;
  e.preventDefault();
  p.x = px(e);
  p.y = py(e);
  if (S.pinch && ptr.size >= 2) {
    const [a, b] = [...ptr.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y),
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    S.tx += mx - S.pinch.mx;
    S.ty += my - S.pinch.my;
    S.pinch.mx = mx;
    S.pinch.my = my;
    zoomAt(mx, my, (S.pinch.z * d) / S.pinch.d);
    return;
  }
  if (S.aim) {
    const q = S.aim,
      X = PX(q),
      Y = PY(q),
      dx = p.x - X,
      dy = p.y - Y,
      L = Math.hypot(dx, dy) || 1,
      lim = throws(q.k) ? 9 * K() : 1e9,
      k = Math.min(1, lim / L);
    if (throws(q.k) || q.k === 'hold') q.aim = toWorld(X + dx * k, Y + dy * k);
    else {
      const a = toWorld(p.x, p.y);
      if (target({ ...q, aim: a })) q.aim = a;
    }
    dirty |= 2;
    return;
  }
  if (S.draw?.id === e.pointerId) {
    // fast strokes arrive with gaps, the browser keeps the points in between
    const L = e.getCoalescedEvents?.() || [];
    for (const c of L.length ? L : [e]) if (S.draw) addPoint(px(c), py(c));
    return;
  }
  const P = S.press;
  if (!P || P.id !== e.pointerId || Math.hypot(p.x - P.x, p.y - P.y) < 9 * M.s) return;
  S.press = null;
  const m = P.man || S.sel,
    raw = m.plan.raw,
    end = raw.length && m.plan.stops.find(q => q.end),
    last = m.sol?.nodes[m.sol.nodes.length - 1],
    el0 = last && levelAt(last.y);
  const keep =
    !P.man &&
    raw.length > 0 &&
    last &&
    ((P.stop && P.stop === end) || (m.you && Math.hypot(PX(last) - P.x, PY(last) - P.y) < 30 * M.s) || el0 !== S.level);
  begin(m, keep, P.e);
  addPoint(P.x, P.y);
  addPoint(p.x, p.y);
}
function up(e) {
  if (S?.pan?.id === e.pointerId) return void (S.pan = null);
  const p = ptr.get(e.pointerId);
  if (!p) return;
  ptr.delete(e.pointerId);
  if (!S) return;
  if (S.pinch) {
    if (ptr.size < 2) S.pinch = null;
    return;
  }
  if (S.aim) {
    S.aim = null;
    idleHint();
    dirty |= 2;
    return;
  }
  if (S.draw?.id === e.pointerId) return finish(e.type === 'pointercancel');
  const P = S.press;
  S.press = null;
  if (!P || P.id !== e.pointerId || e.type === 'pointercancel') return;
  if (P.stop) {
    G.audio.play?.('click', { own: true });
    return picker(S.pick === P.stop ? null : P.stop);
  }
  if (P.man) {
    G.audio.play?.('click', { own: true });
    picker(null);
    return idleHint();
  }
  if (S.pick) return picker(null);
  // a tap on a line: his own gets a stop, someone else's selects him
  let b = null,
    bd = 20 * M.s;
  const w = toWorld(p.x, p.y);
  for (const m of [S.sel, ...S.men.filter(q => q !== S.sel)]) {
    const h = m.sol && nearest(m.sol.nodes, w.x, w.z, S.level);
    if (h && h[2] * K() < bd - (m === S.sel ? 6 : 0)) {
      bd = h[2] * K();
      b = [m, h];
    }
  }
  if (!b) return;
  const [m, h] = b;
  if (m !== S.sel) {
    S.sel = m;
    list();
    idleHint();
    dirty |= 2;
    return;
  }
  if (m.you) return;
  const N = m.sol.nodes,
    q0 = N[h[0]],
    q1 = N[h[0] + 1] || q0;
  if (h[0] === 0 && h[1] < 0.05) return;
  snap();
  const st = { x: q0.x + (q1.x - q0.x) * h[1], z: q0.z + (q1.z - q0.z) * h[1], l: S.level, k: 'go', wait: S.side === 'attack' };
  st.aim = nearDoor(st);
  m.plan.stops.push(st);
  G.audio.play?.('click', { own: true });
  buzz(9);
  list();
  dirty |= 2;
  picker(st);
}
// ---------------------------------------------------------------- the board itself
function slots() {
  // where the magnets sit. Attackers all start on one spot in the yard, so theirs are lined up along the edge.
  if (S.side === 'defend') {
    const A = S.men.map(m => ({ x: m.op.pos.x, z: m.op.pos.z })),
      gap = (31 * M.s) / S.k;
    for (let k = 0; k < 12; k++)
      for (const a of A)
        for (const b of A) {
          const d = hyp(a, b);
          if (a === b || d > gap) continue;
          const q = (gap - d) / 2 / (d || 1);
          a.x += (a.x - b.x) * q || 0.05;
          a.z += (a.z - b.z) * q;
        }
    S.men.forEach((m, i) => (m.at = A[i]));
    return;
  }
  const p = S.you.pos,
    side = Math.abs(p.x) > Math.abs(p.z),
    gap = (42 * M.s) / S.k,
    X = clamp(bx(p.x), EXT.x0 + 1, EXT.x1 - 1),
    Z = clamp(bz(p.z), EXT.z0 + 0.95, EXT.z1 - 0.95);
  S.men.forEach((m, i) => {
    const k = m.you ? 0 : (m.i % 2 ? 1 : -1) * (1 + (m.i >> 1));
    m.at = side ? { x: X, z: clamp(Z, EXT.z0 + gap * 2.4, EXT.z1 - gap * 2.4) + k * gap } : { x: X + k * gap, z: Z };
    void i;
  });
}
const key = () => `plan.${S.side}.${S.site.id}`;
function saveLast() {
  const P = S.men.map(m => ({
    you: !!m.you,
    raw: m.plan.raw.map(p => ({ ...p, x: +p.x.toFixed(2), z: +p.z.toFixed(2) })),
    stops: m.plan.stops,
    auto: m.plan.auto,
  }));
  if (P.some(p => p.raw.length)) store.set(key(), P);
}
function useLast() {
  snap();
  const P = store.get(key(), null) || [];
  let i = 0;
  for (const m of S.men) {
    const q = m.you ? P.find(p => p.you) : P.filter(p => !p.you)[i++];
    m.plan = q ? JSON.parse(JSON.stringify({ raw: q.raw, stops: q.stops, auto: q.auto })) : blank();
    resolve(m);
  }
  picker(null);
  list();
  idleHint();
  dirty |= 2;
}
export const board = {
  get state() {
    return S;
  },
  build(ui) {
    root = el('div', '', ui);
    root.id = 'plan';
    bg = el('canvas', '', root);
    ink = el('canvas', 'ink', root);
    ctl.big = el('div', 'bigl', root);
    ctl.hint = el('div', 'tip', root);
    ctl.men = el('div', 'men', root);
    ctl.tabs = el('div', 'tabs', root);
    const t = el('div', 'pltray', root),
      B = (label, ic, f, c = '', key = '', at = t, col) => {
        const b = el('button', 'tb2 ' + c, at);
        if (ic) b.append(icon(ic, 16, col, col ? { mono: true } : undefined));
        el('span', '', b).textContent = label;
        if (key) {
          el('kbd', '', b).textContent = key;
          KEYS[key] = b;
        }
        tap(b, () => {
          G.audio.play?.('click', { own: true });
          f();
        });
        return b;
      };
    const pz = B('', 'pause', () => G.menu.pause(), 'sq');
    pz.setAttribute('aria-label', 'Pause');
    ctl.undo = B('Undo', 'reload', () => undo(), '', 'Z');
    ctl.clr = B(
      'Clear',
      '',
      () => {
        snap();
        S.sel.plan = blank();
        resolve(S.sel);
        picker(null);
        list();
        idleHint();
        dirty |= 2;
      },
      '',
      'X',
    );
    ctl.all = B('Clear all', '', () => {
      snap();
      for (const m of S.men) {
        m.plan = blank();
        resolve(m);
      }
      picker(null);
      list();
      idleHint();
      dirty |= 2;
    });
    ctl.auto = B(
      'Auto plan',
      'dice',
      () => {
        snap();
        const L = S.men.filter(m => !m.you);
        auto(S.side, L, S.site);
        for (const m of L) {
          m.plan.auto = true;
          resolve(m);
        }
        picker(null);
        list();
        idleHint();
        dirty |= 2;
      },
      '',
      'A',
    );
    ctl.last = B('Last plan', 'save', useLast, '', 'L');
    ctl.free = el('em', '', t);
    ctl.kit = B('Loadout', 'swap', () => G.brief?.openLoadout?.(), 'side kit', 'K', root);
    ctl.none = B('Skip, follow me', '', () => leave([]), 'side none', 'F', root);
    const leave = P => {
      if (S.gone) return;
      S.gone = true;
      ctl.go.disabled = true;
      requestAnimationFrame(() => setTimeout(() => S && S.done(P), 0));
    };
    ctl.go = el('button', 'btn hot big plango', root);
    ctl.go.append(icon('play', 18, '#15130f', { mono: true }));
    ctl.gt = el('span', '', ctl.go);
    el('kbd', '', ctl.go).textContent = 'Enter';
    KEYS.Enter = ctl.go;
    ctl.clock = el('small', '', ctl.go);
    tap(ctl.go, () => {
      if (S.gone) return;
      if (S.draw) finish();
      G.audio.play?.('confirm', { own: true });
      saveLast();
      const P = S.men.map(m => ({ op: m.op, raw: m.plan.raw, stops: m.plan.stops, color: m.c }));
      leave(P); // one frame for the button to show it, then the work
    });
    ctl.pick = el('div', 'pick', root);
    ctl.pick.addEventListener('pointerdown', e => e.stopPropagation());
    ink.addEventListener('pointerdown', down);
    ink.addEventListener('pointermove', move);
    ink.addEventListener('pointerup', up);
    ink.addEventListener('pointercancel', up);
    root.addEventListener('contextmenu', e => e.preventDefault());
    G.on('device', () => {
      names();
      if (S) idleHint();
    });
    addEventListener('keydown', keys, true);
    addEventListener('keyup', e => e.code === 'Space' && (space = false), true);
    root.addEventListener('touchstart', e => e.target === ink && e.preventDefault(), { passive: false });
    root.addEventListener(
      'wheel',
      e => {
        if (S) zoomAt(px(e), py(e), S.zoom * (e.deltaY < 0 ? 1.18 : 0.85));
      },
      { passive: true },
    );
    addEventListener('blur', () => {
      ptr.clear();
      if (S?.draw) finish();
      if (S) S.pinch = S.press = S.aim = S.pan = null;
      space = false;
    });
  },
  show({ side, site, mates, you, markers, youInk, done }) {
    clearCache();
    forget();
    ptr.clear();
    for (const k in ACTS) pic(ACTS[k][1]);
    pic('pin');
    pic('vault');
    S = { side, site, you, done, zoom: 1, hist: [], level: 0, men: [], draw: null, pick: null };
    mates.slice(0, 4).forEach((op, i) => S.men.push({ op, i, name: op.name, c: markers[i], plan: blank(), sol: null }));
    S.men.push({ op: you, i: 4, name: 'You', you: true, c: youInk, plan: blank(), sol: null });
    S.sel = S.men[0];
    S.home = S.level = levelAt(you.pos.y);
    S.saved = !!store.get(key(), null);
    S.mw = 0;
    names();
    root.classList.add('on');
    root.parentNode.classList.add('planning');
    root.className = 'on ' + side;
    ctl.tabs.innerHTML = '';
    for (const l of [...G.world.layout.levels].sort((a, b) => b.y - a.y)) {
      const b = el('button', '', ctl.tabs);
      b._l = l.id;
      b.textContent = levelName(l.id);
      tap(b, () => {
        G.audio.play?.('click', { own: true });
        picker(null);
        setLevel(l.id, true);
      });
    }
    caps(ctl.tabs, 'LT', 'RT');
    ctl.gt.textContent = side === 'attack' ? 'Go' : 'Ready';
    ctl.go.disabled = false;
    ctl.none.firstChild.textContent = side === 'attack' ? 'Skip, follow me' : 'Skip the plan';
    G.input.releaseAll?.();
    this.layout();
    tabs();
    list();
    idleHint();
    picker(null);
    document.fonts?.ready.then(() => (dirty = 3));
  },
  layout() {
    size();
    fit(true);
    slots();
    S.mw = M.w + '|' + M.h + '|' + M.s + M.sideways + M.sl;
  },
  hide() {
    root.classList.remove('on');
    root.parentNode.classList.remove('planning');
    S = null;
    clearCache();
  },
  // the game loop calls this while the board is open. Only what changed is painted.
  update() {
    if (!S) return;
    if (S.chf !== chief() && !ptr.size) {
      S.chf = chief();
      this.layout();
      if (S.pick) picker(S.pick);
    }
    if (S.mw !== M.w + '|' + M.h + '|' + M.s + M.sideways + M.sl) this.layout();
    const D = S.draw;
    if (D?.hatch) {
      dirty |= 2;
      if (performance.now() - D.hatch.t > 600) {
        const h = D.hatch,
          raw = D.m.plan.raw;
        raw.push({ x: h.x, z: h.z, l: S.level }, { x: h.x, z: h.z, l: S.level - 1, via: 'hatch', id: h.id, hx: h.x, hz: h.z });
        D.hatch = null;
        D.len += 2;
        setLevel(S.level - 1, true);
        buzz([12, 30, 20]);
        D.cross = crossings([start(D.m), ...raw], D.m.op.gear);
        hint(`Down through the hatch. ${levelName(S.level)} now`);
      }
    }
    const n = Math.ceil(G.match.time),
      t = S.side === 'defend' ? 'Then 20 s to fortify' : n > 1 ? `They fortify, ${n} s` : 'They are ready';
    if (t !== S.clk) ctl.clock.textContent = S.clk = t;
    if (dirty & 1) paintBg();
    if (dirty & 2) paintInk();
    dirty = 0;
  },
  // ---- for the controller's cursor
  key: k => !!S && does(k),
  man(d) {
    const L = ctl.men.children;
    L[(S.men.indexOf(S.sel) + d + S.men.length) % S.men.length]?.click();
  },
  zoom: (x, y, k) => S && zoomAt(x, y, S.zoom * k),
  // the cursor pushes against the edge of a zoomed plan
  push(x, y, dx, dy) {
    if (!S || S.zoom <= 1.001) return;
    const r = S.rect,
      m = 30 * M.s,
      px = (x < r.x0 + m && dx < 0) || (x > r.x1 - m && dx > 0) ? dx : 0,
      py = (y < r.y0 + m && dy < 0) || (y > r.y1 - m && dy > 0) ? dy : 0;
    if (!px && !py) return;
    S.tx -= px;
    S.ty -= py;
    hold();
    dirty = 3;
  },
  // everything on the board that can be taken hold of, the chosen man first
  spots() {
    const L = [];
    if (!S) return L;
    if (S.level === S.home) for (const m of [S.sel, ...S.men.filter(q => q !== S.sel)]) L.push([SX(m.at.x), SY(m.at.z)]);
    for (const q of S.sel.plan.stops) {
      if (q.l !== S.level) continue;
      L.push([PX(q), PY(q)]);
      if (!q.cross && AIMED[q.k] && q.aim) {
        const k = knob(q);
        L.push([SX(k[0]), SY(k[1])]);
      }
    }
    return L;
  },
  // for tests: UI coordinates of a world point on the floor shown
  at: p => [PX(p), PY(p)],
  resolve,
};
void setIcon;
void ring;
void attach;
