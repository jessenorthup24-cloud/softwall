import * as THREE from 'three';
import { G, clamp, standing } from '../core/ctx.js';
import { player as P } from './player.js';
import { gadgets } from './gadgets.js';
import { MODELS } from './boxkit.js';
import { pickups } from './pickups.js';
import { siteMarks } from '../house/overlay.js';
const V = THREE.Vector3,
  NAMES = { attack: ['Ridge', 'Mercer', 'Kova', 'Juno', 'Halden', 'Pike'], defend: ['Brick', 'Tully', 'Sable', 'Otto', 'Wren', 'Dutch'] };
export const T = { prep: 20, action: 185, fuse: 40, plant: 5, defuse: 6, end: 9 };
let endT = 0,
  device = null,
  beepT = 0,
  act = new Map(),
  first = true,
  token = 0;
const other = s => (s === 'attack' ? 'defend' : 'attack');
export const match = {
  phase: 'menu',
  mode: 'siege', // or 'rescue', 'hunt' or 'raid': one mission, see src/rescue, src/hunt and src/raid. Or 'sandbox', which has no end: src/sandbox
  side: 'attack',
  round: 0,
  score: [0, 0],
  time: 0,
  site: null,
  cfg: null,
  maxRounds: 5,
  winsNeeded: 3,
  staged: { us: -1, them: [] }, // spawn numbers: where the attackers wait this round
  reinforcements: 2,
  reinforceLeft: { defend: 10 },
  plant: { state: 'none', pos: new V(), timer: 0, progress: 0, by: null },
  stats: null,
  result: null,
  canFight(op) {
    return !(this.phase === 'prep' && op && op.team === 'attack') && this.phase !== 'menu';
  },
  setPhase(p) {
    this.phase = p; // 'prep' is the first 20 seconds of a round
    P.safe = p === 'prep' && this.side === 'attack';
    G.emit('phase', { phase: p, side: this.side, round: this.round });
  },
  defaults(cfg = {}) {
    const A = G.arsenal,
      d = (f, i = 0) => {
        try {
          return A.defaultSpec?.(f, i);
        } catch {
          return null;
        }
      };
    const ids = Object.keys(A.families || {}),
      has = f => (ids.includes(f) ? f : ids[0]);
    const L = (s, p, q, g) => ({
      primary: s?.primary || d(has(p)),
      secondary: s?.secondary || d(has(q)),
      gadgets: s?.gadgets?.length ? s.gadgets : g,
      look: s?.look,
    });
    return {
      mode: 'siege',
      quiet: true, // rescue: everybody of ours with a suppressor on
      difficulty: 'veteran',
      startSide: 'attack',
      site: null,
      spawn: 0,
      teamSize: G.q.team,
      ...cfg,
      attack: L(cfg.attack, 'ar', 'pistol', ['breach', 'frag']),
      defend: L(cfg.defend, 'smg', 'pistol', ['c4', 'impact']),
    };
  },
  async start(cfg) {
    const tk = ++token;
    this.cfg = this.defaults(cfg);
    this.round = 0;
    this.score = [0, 0];
    this.stats = { kills: 0, deaths: 0, headshots: 0, damage: 0, score: 0, plants: 0, defuses: 0, breaches: 0, downs: 0, revives: 0 };
    this.mode = this.cfg.mode === 'rescue' && G.rescue ? 'rescue' : this.cfg.mode === 'hunt' && G.hunt ? 'hunt' : this.cfg.mode === 'raid' && G.raid?.here ? 'raid' : this.cfg.mode === 'sandbox' && G.sandbox ? 'sandbox' : 'siege';
    const one = this.mode !== 'siege';
    if (((this.mode === 'hunt' || this.mode === 'raid') && this.cfg.solo) || this.mode === 'sandbox') this.cfg.teamSize = 1;
    this.side = one ? 'attack' : this.cfg.startSide;
    this.maxRounds = one ? 1 : 5;
    this.winsNeeded = one ? 1 : 3;
    this.result = null;
    first = true;
    const need = new Set([this.cfg.attack, this.cfg.defend].flatMap(l => [l.primary?.family, l.secondary?.family]).filter(Boolean));
    this.loading = true;
    try {
      await G.arsenal.load?.([...need]);
      await G.ops.loadSide?.();
    } catch (e) {
      console.error(e);
    }
    this.loading = false;
    if (tk !== token) return;
    await this.startRound();
  },
  // what goes along on a quiet job
  hush(spec) {
    return this.mode === 'rescue' && this.cfg.quiet ? G.arsenal.silenced?.(spec) || spec : spec;
  },
  async startRound() {
    const tk = token;
    this.round++;
    if (!first) this.side = other(this.side);
    first = false;
    this.plant.state = 'none';
    this.plant.progress = 0;
    this.plant.by = null;
    act.clear();
    device?.removeFromParent();
    device = null;
    this.reinforcements = 2;
    this.reinforceLeft.defend = 10;
    endT = 1e9;
    gadgets.reset();
    G.rescue?.reset();
    G.hunt?.reset();
    G.raid?.reset();
    G.sandbox?.reset();
    G.ops.clear();
    G.world.reset();
    G.fx.reset?.();
    G.light.reset?.();
    G.nav?.reset?.(this.mode !== 'sandbox'); // the house is boarded up when the clock starts, in every mode but the sandbox
    G.shadow.dirty = true;
    G.timeScale = 1;
    const L = G.world.layout,
      sites = L.sites;
    this.site = (this.cfg.site && sites.find(s => s.id === this.cfg.site)) || sites[Math.floor(Math.random() * sites.length)];
    const Z = this.mode === 'rescue' ? G.rescue : this.mode === 'hunt' ? G.hunt : this.mode === 'raid' ? G.raid : this.mode === 'sandbox' ? G.sandbox : null;
    Z?.prepare(this.cfg, this.site);
    siteMarks.value = Z ? 0 : 1;
    const n = this.cfg.teamSize,
      nf = Z ? Z.crew(n) : n,
      me = this.side,
      foe = other(me),
      hush = s => this.hush(s),
      load = { ...this.cfg[me], primary: hush(this.cfg[me].primary), secondary: hush(this.cfg[me].secondary) },
      skill = this.cfg.difficulty;
    const spots = team => {
      if (Z && team === foe) return Z.places(nf);
      if (team === 'defend') return this.site.defend.map(p => ({ pos: p, yaw: Math.random() * 6.28 }));
      const S = L.spawns.attack,
        i0 = (team === me ? this.cfg.spawn || 0 : Math.floor(Math.random() * S.length)) % S.length,
        i1 = (i0 + 1 + Math.floor(Math.random() * (S.length - 1))) % S.length,
        base = S[i0],
        alt = S[i1];
      this.staged = team === me ? { us: i0, them: [] } : { us: -1, them: n > 3 ? [i0, i1] : [i0] };
      const out = [];
      for (let i = 0; i < 6; i++) {
        const s = team === me ? base : i < 3 ? base : alt;
        const [kx, kb] =
          team === me
            ? [
                [0, 0],
                [-1.9, 0.5],
                [1.9, 0.7],
                [-1.2, 1.7],
                [1.3, 1.8],
                [0, 2.4],
              ][i]
            : [
                [-1.3, 0],
                [0, 0],
                [1.3, 0],
                [-1.3, 1.5],
                [0, 1.5],
                [1.3, 1.5],
              ][i];
        const cy = Math.cos(s.yaw),
          sy = Math.sin(s.yaw);
        const fit = b => {
          const p = new V(s.pos[0] + cy * kx * b + sy * kb * b, s.pos[1], s.pos[2] - sy * kx * b + cy * kb * b);
          return p;
        };
        let p = fit(1);
        for (const b of [0.6, 0.3]) if (G.world.blocked?.(p, 0.35, 1.7)) p = fit(b);
        out.push({ pos: [p.x, p.y, p.z], yaw: s.yaw });
      }
      return out;
    };
    const mine = spots(me),
      theirs = spots(foe);
    // player
    P.place(mine[0].pos, mine[0].yaw);
    P.op = G.ops.spawn({ team: me, pos: P.pos, yaw: P.yaw, name: 'You', spec: load.primary, isPlayer: true, look: load.look });
    if (P.op) P.op.isPlayer = true;
    gadgets.setSlots(load.gadgets, me);
    G.gun.hide?.(false);
    await G.gun.setLoadout?.(load.primary, load.secondary);
    if (tk !== token) return;
    const mk = (team, i, s) => {
      const o = G.ops.spawn({
        team,
        pos: new V(...s.pos),
        yaw: s.yaw,
        name: NAMES[team][i % 6],
        spec: (team === me ? hush(G.arsenal.randomSpec?.(team, i)) : G.arsenal.randomSpec?.(team, i)) || load.primary,
        isPlayer: false,
        skill: team === me ? 'veteran' : skill,
        index: i,
      });
      if (o) gadgets.giveBot(o);
      return o;
    };
    for (let i = 1; i < n; i++) mk(me, i, mine[i % mine.length]);
    for (let i = 0; i < nf; i++) mk(foe, i, theirs[i % theirs.length]);
    // a man who comes later in the round
    let more = nf;
    this.recruitGuard = (p, yaw) => mk(foe, more++, { pos: [p.x, p.y, p.z], yaw });
    Z?.begin();
    this.time = Z?.now ? 0.01 : T.prep;
    endT = 0;
    if (!Z?.now) pickups.scatter();
    P.control = true;
    this.setPhase('prep');
    G.nav?.seal?.();
  },
  beginAction() {
    P.control = true;
    this.time = G.job ? G.job.TIME.in : T.action;
    P.edge = 0;
    if (!G.job) this.aiMines();
    this.setPhase('action');
  },
  // trip mines nobody got round to before the start still go up in the site's open doorways
  aiMines() {
    const L = G.world.layout,
      rooms = L.rooms.filter(r => this.site.rooms.includes(r.id)),
      D = [];
    for (const p of L.panels)
      if (p.kind === 'wall')
        for (const o of p.openings) {
          if ((o.kind !== 'door' && o.kind !== 'arch') || o.w > 2 || G.world.isBarricaded?.(o.id)) continue;
          const x = p.origin[0] + p.u[0] * (o.x + o.w / 2),
            z = p.origin[2] + p.u[2] * (o.x + o.w / 2),
            y = p.origin[1];
          if (gadgets.list.some(e => e.kind === 'mine' && Math.abs(e.mesh.position.y - y) < 1.2 && Math.hypot(e.mesh.position.x - x, e.mesh.position.z - z) < 1.2)) continue; // one is there already
          if (rooms.some(r => Math.abs(r.min[1] - y) < 0.3 && x > r.min[0] - 0.2 && x < r.max[0] + 0.2 && z > r.min[2] - 0.2 && z < r.max[2] + 0.2))
            D.push([p, o]);
        }
    D.sort(() => Math.random() - 0.5);
    for (const op of G.ops.list)
      if (op.team === 'defend' && op.alive && op.gear?.mine > 0 && D.length) {
        const [p, o] = D.pop(),
          k = o.x + 0.06;
        gadgets.rigMine(op, new V(p.origin[0] + p.u[0] * k, p.origin[1] + 0.32, p.origin[2] + p.u[2] * k), new V(...p.u));
      }
  },
  setPlant(op, q) {
    this.plant.state = 'planted';
    this.plant.pos.set(q[0], q[1], q[2]);
    this.plant.timer = T.fuse;
    this.plant.by = op;
    device = MODELS.device();
    device.position.copy(this.plant.pos);
    device.rotation.y = Math.random() * 6;
    G.scene.add(device);
    beepT = 0;
    if (op?.isPlayer) {
      this.stats.plants++;
      this.stats.score += 150;
    }
    G.emit('planted', { op, pos: this.plant.pos });
    G.emit('noise', { pos: this.plant.pos, loud: 1.2, team: 'attack' });
  },
  defuse(op) {
    if (this.plant.state !== 'planted') return;
    this.plant.state = 'done';
    if (op?.isPlayer) {
      this.stats.defuses++;
      this.stats.score += 200;
    }
    G.emit('defused', { op });
    this.end('defend', 'defused');
  },
  aiInteract(op, kind, dt) {
    const pl = this.plant;
    if (this.phase !== 'action') return { ok: false, progress: 0 };
    if (kind === 'plant' && pl.state !== 'none') return { ok: false, progress: 0 };
    if (kind === 'defuse' && pl.state !== 'planted') return { ok: false, progress: 0 };
    let a = act.get(op);
    if (!a || a.kind !== kind || G.time - a.last > 0.4) {
      a = { kind, t: 0, last: G.time };
      act.set(op, a);
      G.emit(kind === 'plant' ? 'planting' : 'defusing', { op });
    }
    a.t += dt;
    a.last = G.time;
    const D = kind === 'plant' ? T.plant : T.defuse,
      p = clamp(a.t / D, 0, 1);
    pl.progress = p;
    a.p = p;
    if (p >= 1) {
      act.delete(op);
      if (kind === 'plant') {
        let b = null,
          bd = 9;
        for (const q of this.site.plant) {
          const d = Math.hypot(q[0] - op.pos.x, q[2] - op.pos.z);
          if (d < bd) {
            bd = d;
            b = q;
          }
        }
        this.setPlant(op, b);
      } else this.defuse(op);
      return { ok: true, progress: 1, done: true };
    }
    return { ok: true, progress: p };
  },
  aiReinforce(op, id) {
    if (this.reinforceLeft.defend <= 0) return false;
    const r = G.world.reinforce(id);
    if (r) this.reinforceLeft.defend--;
    return r;
  },
  busyPlanting() {
    for (const a of act.values()) if (a.kind === 'plant' && G.time - a.last < 0.4) return true;
    return P.busy === 'plant';
  },
  end(winSide, reason) {
    if (this.phase === 'end' || this.phase === 'over' || this.phase === 'menu') return;
    const us = winSide === this.side;
    this.score[us ? 0 : 1]++;
    endT = T.end;
    this.result = { winner: us ? 'us' : 'them', reason, side: winSide };
    gadgets.cancel();
    if (us) this.stats.score += 250;
    G.timeScale = 0.35;
    this.slow = 0.9;
    this.setPhase('end');
    G.emit('roundEnd', this.result);
  },
  quit() {
    token++;
    G.timeScale = 1;
    gadgets.reset();
    G.rescue?.reset();
    G.hunt?.reset();
    G.raid?.reset();
    G.sandbox?.reset();
    pickups.clear();
    P.safe = false;
    G.ops.clear();
    G.world.reset();
    G.fx.reset?.();
    G.light.reset?.();
    device?.removeFromParent();
    device = null;
    P.op = null;
    P.alive = true;
    P.view = 'player';
    this.plant.state = 'none';
    this.phase = 'menu';
    G.gun.hide?.(true);
    this.setPhase('menu');
  },
  // everything that hurts an operator passes through here
  wrapDamage() {
    const o = G.ops,
      d = o.damage.bind(o);
    o.damage = (op, h) => {
      if (!op || !this.canFight(op) || (this.phase === 'end' && (op.isPlayer || op.civ))) return { killed: false };
      if (G.sandbox?.on) {
        h = G.sandbox.hurt(op, h);
        if (!h) return { killed: false };
      } else if (op.civ) h = G.rescue.hurt(op, h);
      if (op.isPlayer && P.plate > 0 && h.zone !== 'head' && h.shooter) {
        const take = Math.min(P.plate, h.amount * 0.7);
        P.plate -= take;
        h = { ...h, amount: h.amount - take };
        G.audio.play('plateHit', { own: true });
        if (P.plate <= 0.5) {
          P.plate = 0;
          G.hud.toast('Armor plate broke', 'bad');
        }
      }
      return d(op, h);
    };
  },
  update(dt) {
    if (this.phase === 'menu' || this.phase === 'over') return;
    const up = t => {
      let n = 0;
      for (const o of G.ops.list) if (o.team === t && standing(o)) n++; // people who are down no longer hold the round open
      return n;
    };
    if (this.phase === 'prep') {
      this.time -= dt;
      if (this.time <= 0) this.beginAction();
      return;
    }
    if (this.phase === 'action' && G.job) return G.job.tick(dt);
    if (this.phase === 'action') {
      const pl = this.plant,
        A = up('attack'),
        D = up('defend');
      if (pl.state === 'planted') {
        pl.timer -= dt;
        this.time = pl.timer;
        beepT -= dt;
        if (beepT <= 0) {
          beepT = clamp(pl.timer / 14, 0.13, 1.4);
          G.audio.play('beep', { pos: pl.pos, rate: pl.timer < 8 ? 1.25 : 1 });
          G.lights.flash(new V(pl.pos.x, pl.pos.y + 0.4, pl.pos.z), [2.5, 0.4, 0.2], 2.5, 0.08);
        }
        if (pl.timer <= 0) {
          pl.state = 'done';
          const p = pl.pos.clone();
          p.y += 0.5;
          device?.removeFromParent();
          G.world.explode(p, { radius: 4.2, power: 2.4, shape: 'sphere' });
          G.audio.play('bigExplosion', { pos: p });
          P.shake(1);
          for (const o of G.ops.list)
            if (o.alive && o.pos.distanceTo(p) < 7)
              G.ops.damage(o, {
                amount: 400,
                zone: 'torso',
                dir: o.pos.clone().sub(p).normalize(),
                point: o.pos.clone(),
                shooter: null,
                stats: { name: 'Bomb' },
                blast: true,
                finish: true,
              });
          this.end('attack', 'detonated');
          return;
        }
        if (D === 0) return this.end('attack', 'eliminated');
      } else {
        this.time -= dt;
        if (A === 0) return this.end('defend', 'eliminated');
        if (D === 0) return this.end('attack', 'eliminated');
        if (this.time <= 0) {
          this.time = 0;
          if (!this.busyPlanting()) return this.end('defend', 'time');
        }
      }
      let any = false;
      for (const [o, a] of act) {
        if (G.time - a.last > 0.4) act.delete(o);
        else any = true;
      }
      if (!any && P.busy !== 'plant' && P.busy !== 'defuse') pl.progress = 0;
      return;
    }
    if (this.phase === 'end') {
      this.slow -= dt;
      if (this.slow < 0) G.timeScale = Math.min(1, G.timeScale + dt * 3);
      endT -= dt;
      if (endT <= 0) {
        if (this.score[0] >= this.winsNeeded || this.score[1] >= this.winsNeeded || this.round >= this.maxRounds) {
          this.setPhase('over');
          G.emit('matchEnd', { won: this.score[0] > this.score[1], score: this.score, stats: this.stats });
        } else {
          endT = 1e9;
          this.startRound();
        }
      }
    }
  },
};
G.on('opKilled', e => {
  const s = match.stats;
  if (!s || !e) return;
  const by = e.credit || e.shooter; // whoever put him down owns the kill, even if someone else finished it
  if (by && by !== e.op) by.kills = (by.kills || 0) + 1;
  if (e.op.team !== match.side) {
    if (by?.isPlayer) {
      s.kills++;
      s.score += killPoints(e);
      if (e.zone === 'head' && !e.finish) s.headshots++;
    } else if (e.finish && !e.bled && e.shooter?.isPlayer) s.score += POINTS.finish;
  }
  if (e.op?.isPlayer) s.deaths++;
});
// a man is worth 100 in all: 60 for putting him down, 40 when he dies of it
export const POINTS = { down: 60, bled: 40, finish: 25, revive: 75 };
export const killPoints = e => (e.finish ? POINTS.bled : 100 + (e.zone === 'head' ? 50 : 0) + (e.wallbang ? 50 : 0));
G.on('opDowned', e => {
  const s = match.stats;
  if (!s || !e.shooter?.isPlayer || e.op.team === match.side) return;
  s.downs++;
  s.score += POINTS.down + (e.wallbang ? 50 : 0);
});
G.on('opRevived', e => {
  if (!match.stats || !e.by?.isPlayer) return;
  match.stats.revives++;
  match.stats.score += POINTS.revive;
});
G.on('opHit', e => {
  if (e.own && match.stats && e.op.team !== match.side) match.stats.damage += Math.min(e.amount, 100);
});
