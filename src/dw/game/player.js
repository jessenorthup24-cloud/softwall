// Turns input into intent for the player's body. The body decides what it can actually do with it.
import { G, on, emit } from '../core/ctx.js';
import { clamp, wrap } from '../core/pose.js';
import { I, buzz } from './input.js';
import { set } from './settings.js';
import { kind } from './guns.js';
export const WALK = 1.45,
  JOG = 3.1,
  SPRINT = 5.2;
export const DOWN = { falling: 1, down: 1, crawl: 1, getup: 1, dead: 1 };
export function makePlayerController() {
  let fired = 9,
    hurt = 9,
    deadT = 0,
    shoveT = 0,
    shoveCd = 0,
    reloadT = 0,
    pc = null;
  const pick = { gun: null, name: '', id: '' };
  const ctl = {
    pick,
    down: 0,
    respawnIn: 0,
    /** ease vitals back up after a few seconds without a hit. Physics owns the numbers' meaning; we only nudge them */
    heal(k) {
      const b = G.player?.body,
        v = b?.vitals;
      if (!v) return;
      if (b.heal) {
        b.heal(k);
        return;
      }
      for (const n of ['hp', 'blood', 'torso', 'head']) if (v[n] < 1) v[n] = Math.min(1, v[n] + k);
      for (const n of ['arm', 'leg']) for (const s of ['L', 'R']) if (v[n][s] < 1) v[n][s] = Math.min(1, v[n][s] + k);
    },
    shove() {
      const p = G.player;
      if (!p || DOWN[p.state] || shoveCd > 0) return;
      shoveCd = 0.55;
      shoveT = 0.16;
      p.intent.shove = true;
      const y = G.camRig.yaw;
      let best = null,
        bd = 1.55;
      for (const c of G.chars) {
        if (c === p) continue;
        const w = c.pose.wp,
          dx = w[0] - p.pose.wp[0],
          dz = w[2] - p.pose.wp[2],
          d = Math.hypot(dx, dz),
          a = Math.abs(wrap(Math.atan2(dx, dz) - y));
        if (d < bd && a < 0.95 && c.state !== 'dead') {
          bd = d;
          best = c;
        }
      }
      p.intent.yaw = y;
      ctl.shoving = { c: best, t: 0.13 };
      buzz(best ? 26 : 10);
      G.camRig.kick(-0.012, 0.008);
    },
  };
  on('shot', e => {
    if (e.char === G.player) {
      fired = 0;
      buzz(/shotgun|sniper|dmr/.test(kind(e.gun)) ? 34 : 12);
    }
  });
  on('hit', e => {
    if (e.char === G.player) {
      hurt = 0;
      buzz([40, 30, 60]);
    }
  });
  on('act', n => {
    const p = G.player;
    if (!p) return;
    const h = p.hold;
    if (n === 'reload') {
      reloadT = 0.12;
      buzz(10);
    } else if (n === 'shove') ctl.shove();
    else if (n === 'swap' && !DOWN[p.state]) {
      ctl.slot = ctl.slot === 'primary' ? 'secondary' : 'primary';
      const id = set[ctl.slot];
      if (id) h?.equip?.(id);
      buzz(12);
      emit('loadout');
    } else if (n === 'use') {
      if (ctl.down > 0.5) ctl.heal(0.09);
      else if (pick.gun && G.arsenal.pickup) {
        const id = pick.id;
        G.arsenal.pickup(p, pick.gun);
        if (id) {
          set[ctl.slot] = id;
          emit('loadout');
        }
        buzz(16);
      }
    }
  });
  ctl.slot = 'primary';
  ctl.update = dt => {
    const p = G.player;
    if (!p || p.manual) return;
    if (p !== pc) {
      pc = p;
      fired = hurt = 9;
      deadT = 0;
      ctl.down = 0;
    }
    const i = p.intent,
      cy = G.camRig?.yaw || 0;
    fired += dt;
    hurt += dt;
    shoveCd -= dt;
    reloadT -= dt;
    if ((shoveT -= dt) <= 0) i.shove = false;
    const sh = ctl.shoving;
    if (sh && (sh.t -= dt) <= 0) {
      ctl.shoving = null;
      if (sh.c && sh.c.body?.shove) {
        const dx = sh.c.pose.wp[0] - p.pose.wp[0],
          dz = sh.c.pose.wp[2] - p.pose.wp[2],
          l = Math.hypot(dx, dz) || 1;
        if (l < 1.8) {
          sh.c.body.shove([dx / l, 0.12, dz / l], 135);
          emit('shove', { char: sh.c, by: p });
          G.camRig.trauma(0.22);
        }
      }
    }
    if (p.state === 'dead') {
      deadT += dt / Math.max(0.25, G.timeScale);
      i.mx = i.mz = 0;
      i.fire = i.aiming = false;
      ctl.respawnIn = Math.max(0, 2.5 - deadT);
      ctl.down = 0;
      if (deadT > 2.5) {
        deadT = 0;
        emit('respawn');
      }
      return;
    }
    const lying = DOWN[p.state];
    ctl.down = lying ? ctl.down + dt : 0;
    if (hurt > 3.5) ctl.heal(dt * (lying ? 0.16 : 0.1));
    // stick → speed: first half of the travel is a walk you can hold at any pace, the rest rises to a jog
    const m = Math.hypot(I.sx, I.sy);
    let v = 0;
    const armed = i.ready || i.aiming;
    const run = I.sprint && !I.aim && !I.fire && !I.crouch;
    if (m > 0.12) {
      v = m < 0.62 ? 0.45 + ((WALK - 0.45) * (m - 0.12)) / 0.5 : WALK + ((JOG - WALK) * (m - 0.62)) / 0.38;
      if (run) v = SPRINT;
      if (I.aim) v = Math.min(v, 1.5);
      if (I.crouch) v = Math.min(v, 1.25);
    }
    const fx = Math.sin(cy),
      fz = Math.cos(cy),
      k = m > 0.01 ? v / m : 0;
    let mx = (fx * I.sy - fz * I.sx) * k,
      mz = (fz * I.sy + fx * I.sx) * k;
    if (armed && I.sy < 0) {
      mx *= 0.8;
      mz *= 0.8;
    }
    i.mx = mx;
    i.mz = mz;
    i.sprint = run && v > 3;
    i.crouch = I.crouch;
    i.aiming = I.aim && !lying;
    i.fire = I.fire && !G.ui?.panel;
    i.reload = reloadT > 0;
    i.ready = i.aiming || I.fire || fired < 1.7;
    const a = G.camRig?.aimPoint;
    if (a) {
      i.aim[0] = a[0];
      i.aim[1] = a[1];
      i.aim[2] = a[2];
      const x = G.camRig.aimExact || a,
        e = (i.exact ||= [0, 0, 0]);
      e[0] = x[0];
      e[1] = x[1];
      e[2] = x[2];
    }
    if (p.manual) i.exact = null;
    if (G.ui?.panel === 'rack') {
      i.ready = true;
      i.yaw = p.root.yaw;
      i.aim[0] = p.root.x + Math.sin(p.root.yaw) * 12;
      i.aim[1] = 1.05;
      i.aim[2] = p.root.z + Math.cos(p.root.yaw) * 12;
      i.mx = i.mz = 0;
      return;
    }
    if (i.ready) i.yaw = cy;
    else if (v > 0.1) i.yaw = Math.atan2(mx, mz);
    // guns on the floor within reach
    if (G.tick % 12 === 0) {
      let b = null,
        bd = 1.35;
      const L = G.arsenal?.dropped;
      if (L && !lying)
        for (const g of L) {
          const q = g.pos || g.handle?.pos;
          if (!q) continue;
          const x = q[0] ?? q.x,
            z = q[2] ?? q.z,
            dd = Math.hypot(x - p.root.x, z - p.root.z);
          if (dd < bd) {
            bd = dd;
            b = g;
          }
        }
      pick.gun = b;
      const d = b?.def || b?.gun || b;
      pick.name = b ? d.name || '' : '';
      pick.id = b ? d.id || '' : '';
    }
  };
  return ctl;
}
