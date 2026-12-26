// Watch a whole round again from anywhere: over a shoulder, through someone's eyes, or flying free. Timeline, speeds, jumps between kills.
import * as THREE from 'three';
import { G, clamp, wrapAngle } from '../core/ctx.js';
import { el, M, px, py } from '../ui/settings.js';
import { icon, setIcon } from '../ui/icons.js';
import { btn, seg } from '../ui/menu.js';
const V = THREE.Vector3,
  v = new V(),
  SPEEDS = [0.25, 0.5, 1, 2, 4],
  clock = t => `${(t / 60) | 0}:${String((t % 60) | 0).padStart(2, '0')}`;
// what the player told his squad, as the caption says it
const DID = {
    follow: 'follow me',
    stack: 'stack up',
    breach: 'breach',
    frag: 'frag',
    smoke: 'smoke',
    flash: 'flash',
    hold: 'hold',
    clear: 'clear the room',
    move: 'move there',
    cover: 'cover that',
    regroup: 'regroup',
    plant: 'plant',
    disarm: 'disarm',
    free: 'free the hostage',
    stay: 'hostage, wait',
    come: 'hostage, come',
    revive: 'pick him up',
    fortify: 'fortify',
    trap: 'set a trap',
  },
  ORDER = e => `Order, ${{ all: 'everyone', red: 'Red', blue: 'Blue' }[e.g] || e.who || 'one man'}: ${DID[e.id] || e.id}`;
const click = n => G.audio.play?.(n || 'click');
export class Viewer {
  /** at: {t, who, mode, body} to start from. onEdit gets the same back */
  constructor(root, stage, lens, onExit, at = {}, onEdit = null) {
    const rec = stage.r;
    this.root = root;
    this.rec = rec;
    this.s = stage;
    this.lens = lens;
    this.onEdit = onEdit;
    stage.sound = true;
    stage.speed = 1;
    stage.cast.rims = !at.body;
    this.body = !!at.body; // the bodycam look
    this.playing = !at.paused;
    this.mode = at.mode || 'follow';
    this.ofs = 0;
    this.yaw = 0;
    this.pitch = -0.2;
    this.dist = 2.6;
    this.free = new V();
    this.fy = this.fp = 0;
    this.vel = new V();
    this.stick = { x: 0, y: 0 };
    this.lift = 0;
    this.keys = new Set();
    this.ptr = new Map();
    this.scrub = null;
    this.onExit = onExit;
    const me = rec.ops.findIndex(o => o.me);
    this.i = at.who ?? Math.max(0, me);
    this.jumps = rec.ev.filter(e => e.k === 'kill' || e.k === 'down').map(e => e.t);
    this.build();
    this.s.seek(clamp(at.t ?? (rec.actionT || 0) - 1, this.s.start, this.s.end));
    this.snap = true;
    if (!this.playing) this.toggle(false);
    this.frame(0);
  }
  // ------------------------------------------------------------------ interface
  build() {
    const r = this.root,
      R = this.rec,
      s = this.s;
    r.className = 'rv';
    r.innerHTML = '';
    this.tags = el('div', 'rptags', r);
    this.tag = R.ops.map(o => {
      const t = el('div', o.team === R.side ? 'own' : 'foe', this.tags);
      el('b', '', t).textContent = o.name;
      t._s = '';
      return t;
    });
    this.say = el('div', 'rpsay', r);
    el('div', 'rpwait', r).textContent = 'One moment';
    const top = el('header', 'rh', r),
      ex = btn(top, 'Exit', () => this.exit(), 'sm', 'back');
    ex.setAttribute('aria-label', 'Exit replay');
    const h = el('div', 'rpname', top),
      w = R.result?.winner;
    el('b', '', h).textContent = R.mode === 'rescue' ? 'Rescue' : R.mode === 'hunt' ? 'Huntdown' : R.mode === 'raid' ? 'Estate raid' : 'Round ' + R.round;
    el('span', '', h).textContent = R.mode === 'rescue' || R.mode === 'hunt' || R.mode === 'raid' ? (w ? (w !== 'us' ? 'Mission failed' : R.mode === 'hunt' ? 'Bomb defused' : R.mode === 'raid' ? 'Estate secured' : 'Hostage rescued') : '') : (R.side === 'attack' ? 'Attack' : 'Defend') + (w ? (w === 'us' ? ', won' : ', lost') : '');
    el('span', 'grow', top);
    this.cams = seg(
      top,
      [
        ['follow', 'Follow'],
        ['helmet', 'Helmet'],
        ['eyes', 'Eyes'],
        ['free', 'Free'],
      ],
      this.mode,
      m => this.setMode(m),
    );
    const ib = (p, n, label, fn, c = '') => {
      const b = el('button', 'ri ' + c, p);
      b.append(icon(n, 18));
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => {
        click();
        fn(b);
      });
      return b;
    };
    const bc = ib(
      top,
      'helmet',
      'Bodycam look',
      b => {
        this.body = !this.body;
        this.lens.cut();
        G.resize();
        b.classList.toggle('on', this.body);
        // drawn-on outlines would give the camera away
        s.cast.rims = !this.body;
        rims.classList.toggle('on', s.cast.rims);
      },
      this.body ? 'on' : '',
    );
    el('span', 'lb', bc).textContent = 'Bodycam';
    this.bodycam = bc;
    const rims = (this.outlines = ib(
      top,
      'op',
      'Outlines and names',
      b => {
        s.cast.rims = !s.cast.rims;
        b.classList.toggle('on', s.cast.rims);
      },
      s.cast.rims ? 'on' : '',
    ));
    if (this.onEdit) {
      const b = btn(top, 'Edit', () => this.edit(), 'sm hot');
      b.setAttribute('aria-label', 'Edit this replay and save it as a video');
    }
    ib(top, 'camera', 'Hide the controls', () => r.classList.add('bare'));
    // people
    this.chips = [];
    for (const side of [0, 1]) {
      const c = el('div', 'rpcrew ' + (side ? 'foe' : 'own'), r);
      R.ops.forEach((o, i) => {
        if ((o.team === R.side) === !!side) return;
        const b = el('button', '', c);
        el('i', 'rphp', b);
        el('span', '', b).textContent = o.name;
        b.append((b._d = icon('skull', 14)));
        b._hp = b.firstChild;
        b._s = '';
        b.addEventListener('click', () => {
          click();
          this.pick(i);
          if (this.mode === 'free') (this.cams.set('follow'), this.setMode('follow'));
        });
        this.chips[i] = b;
      });
    }
    // transport
    const bt = el('footer', 'rf', r),
      tl = (this.tl = el('div', 'rptl', bt)),
      tr = el('div', 'rptrack', tl),
      span = s.end - s.start,
      at = t => clamp(((t - s.start) / span) * 100, 0, 100) + '%';
    if (R.actionT > 1) {
      const p = el('i', 'rpprep', tr);
      p.style.width = at(R.actionT);
    }
    this.fill = el('i', 'rpfill', tr);
    let last = -9;
    for (const e of R.ev) {
      if (e.k === 'boom') {
        if (e.t - last < span / 160) continue;
        last = e.t;
        el('i', 'rpboom', tr).style.left = at(e.t);
      } else if (e.k === 'order') {
        el('i', 'rpord', tr).style.left = at(e.t);
      } else if (e.k === 'freed' || e.k === 'goods' || e.k === 'alarm') {
        const m = el('i', 'rpm plant ' + (e.k !== 'alarm' ? 'own' : 'foe'), tr);
        m.style.left = at(e.t);
        m.append(icon(e.k === 'freed' ? 'follow' : e.k === 'goods' ? 'evidence' : 'orders', 14));
      } else if (e.k === 'kill' || e.k === 'down' || e.k === 'plant' || e.k === 'defuse') {
        const m = el('i', 'rpm ' + e.k, tr),
          who = R.ops[e.k === 'plant' || e.k === 'defuse' ? e.i : e.i];
        m.style.left = at(e.t);
        const own = who?.team === R.side;
        m.classList.add(own ? 'own' : 'foe');
        if (e.k !== 'down') m.append(icon(e.k === 'kill' ? 'skull' : e.k === 'plant' ? 'bomb' : 'defuse', 14));
      }
    }
    this.knob = el('i', 'rpknob', tr);
    const row = el('div', 'rprow', bt);
    ib(row, 'arrow', 'Previous kill', () => this.jump(-1), 'flip').append('Kill');
    this.pp = ib(row, 'pause', 'Pause', () => this.toggle(), 'big');
    ib(row, 'arrow', 'Next kill', () => this.jump(1), 'nx').prepend('Kill');
    this.time = el('b', 'rptime', row);
    el('span', 'grow', row);
    this.spd = seg(
      row,
      SPEEDS.map(x => [x, x + 'x']),
      1,
      x => (s.speed = x),
    );
    // free camera thumb controls
    G.keys?.viewer(bt);
    this.pad = el('div', 'rpstick', r, '<i></i>');
    const ud = el('div', 'rplift', r);
    for (const [d, n, t] of [
      [1, 'Up', ''],
      [-1, 'Down', 'dn'],
    ]) {
      const b = el('button', t, ud);
      b.append(icon('chev', 16));
      b.setAttribute('aria-label', n);
      const go = x => e => {
        e.preventDefault();
        this.lift = x ? d : 0;
      };
      b.addEventListener('pointerdown', go(1));
      for (const k of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(k, go(0));
    }
    // ---- pointers
    const pos = e => {
      const q = tr.getBoundingClientRect();
      return clamp(M.sideways ? (e.clientY - q.top) / q.height : (e.clientX - q.left) / q.width, 0, 1) * span + s.start;
    };
    tl.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      tl.setPointerCapture?.(e.pointerId);
      this.dragging = true;
      tl.classList.add('dr');
      this.scrub = pos(e);
    });
    tl.addEventListener('pointermove', e => {
      if (this.dragging) this.scrub = pos(e);
    });
    const rel = () => {
      if (!this.dragging) return;
      this.dragging = false;
      tl.classList.remove('dr');
      this.settle = true;
    };
    tl.addEventListener('pointerup', rel);
    tl.addEventListener('pointercancel', rel);
    this.down = e => {
      if (e.target.closest?.('button,.rptl,.rh,.rf')) return;
      if (r.classList.contains('bare')) {
        r.classList.remove('bare');
        this.ptr.set(e.pointerId, { dead: true });
        return;
      }
      const x = px(e),
        y = py(e),
        left = this.mode === 'free' && e.pointerType !== 'mouse' && x < M.w * 0.42;
      this.ptr.set(e.pointerId, { x, y, x0: x, y0: y, t: performance.now(), left, moved: 0 });
      if (left) {
        this.pad.style.left = x + 'px';
        this.pad.style.top = y + 'px';
        this.pad.classList.add('on');
      }
    };
    this.move = e => {
      const p = this.ptr.get(e.pointerId);
      if (!p || p.dead) return;
      const x = px(e),
        y = py(e),
        dx = x - p.x,
        dy = y - p.y;
      p.moved += Math.abs(dx) + Math.abs(dy);
      p.x = x;
      p.y = y;
      if (p.left) {
        const R0 = 46 * M.s,
          a = x - p.x0,
          b = y - p.y0,
          l = Math.hypot(a, b) || 1,
          k = Math.min(1, l / R0);
        this.stick.x = (a / l) * k;
        this.stick.y = (b / l) * k;
        this.pad.firstChild.style.transform = `translate(${this.stick.x * R0}px,${this.stick.y * R0}px)`;
      } else if (this.ptr.size > 1 && this.mode === 'follow') {
        this.dist = clamp(this.dist * (1 - dy * 0.004), 1.2, 9);
      } else this.turn(dx * 0.0052, dy * 0.0046);
    };
    this.up = e => {
      const p = this.ptr.get(e.pointerId);
      if (!p) return;
      this.ptr.delete(e.pointerId);
      if (p.left) {
        this.stick.x = this.stick.y = 0;
        this.pad.classList.remove('on');
        this.pad.firstChild.style.transform = '';
      } else if (!p.dead && p.moved < 10 && performance.now() - p.t < 350 && this.mode !== 'free') this.next(1);
    };
    this.wheel = e => {
      this.dist = clamp(this.dist * (e.deltaY > 0 ? 1.12 : 0.89), 1.2, 9);
    };
    r.addEventListener('pointerdown', this.down);
    r.addEventListener('pointermove', this.move);
    r.addEventListener('pointerup', this.up);
    r.addEventListener('pointercancel', this.up);
    r.addEventListener('wheel', this.wheel, { passive: true });
    this.setMode(this.mode);
  }
  key(e, down) {
    const c = e.code;
    if (!down) return void this.keys.delete(c);
    this.keys.add(c);
    if (e.repeat && !/Arrow/.test(c)) return;
    if (c === 'Escape') this.exit();
    else if (c === 'Space') this.toggle();
    else if (c === 'Tab') this.next(e.shiftKey ? -1 : 1);
    else if (c === 'ArrowLeft') this.go(this.s.t - 3);
    else if (c === 'ArrowRight') this.go(this.s.t + 3);
    else if (c === 'Comma') this.jump(-1);
    else if (c === 'Period') this.jump(1);
    else if (c === 'ArrowUp' || c === 'ArrowDown') {
      const n = clamp(SPEEDS.indexOf(this.s.speed) + (c === 'ArrowUp' ? 1 : -1), 0, 4);
      this.s.speed = SPEEDS[n];
      this.spd.set(SPEEDS[n]);
    } else if (c === 'KeyR' && this.onEdit) this.edit();
    else if (/Digit[1-4]/.test(c)) {
      const m = ['follow', 'helmet', 'eyes', 'free'][+c[5] - 1];
      this.cams.set(m);
      this.setMode(m);
    }
  }
  turn(dx, dy) {
    if (this.mode === 'free') {
      this.fy -= dx;
      this.fp = clamp(this.fp - dy, -1.5, 1.5);
    } else if (this.mode === 'follow') {
      this.ofs = wrapAngle(this.ofs - dx);
      this.pitch = clamp(this.pitch - dy, -1.35, 0.9);
    }
  }
  setMode(m) {
    if (m === 'free' && this.mode !== 'free') {
      const c = G.camera;
      this.free.copy(c.position);
      this.fy = c.rotation.y;
      this.fp = clamp(c.rotation.x, -1.4, 1.4);
      this.vel.set(0, 0, 0);
    }
    this.mode = m;
    this.root.dataset.cam = m;
    this.snap = true;
    this.mark();
  }
  pick(i) {
    this.i = i;
    this.ofs = 0;
    this.snap = true;
    this.mark();
  }
  mark() {
    this.chips.forEach((b, i) => b.classList.toggle('on', i === this.i && this.mode !== 'free'));
  }
  next(d) {
    // ours first, then theirs, skipping whoever is not in the round any more
    const R = this.rec,
      order = R.ops.map((o, i) => i).sort((a, b) => (R.ops[a].team === R.side ? 0 : 1) - (R.ops[b].team === R.side ? 0 : 1));
    let k = order.indexOf(this.i);
    for (let n = 0; n < order.length; n++) {
      k = (k + d + order.length) % order.length;
      if (this.s.who(order[k])?.alive) break;
    }
    click();
    this.pick(order[k]);
  }
  toggle(on = !this.playing, here) {
    if (on && !here && this.s.t >= this.s.end - 0.05) this.go(this.s.start + Math.max(0, (this.rec.actionT || 0) - 1));
    this.playing = on;
    setIcon(this.pp.firstChild, on ? 'pause' : 'play');
    this.pp.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }
  go(t) {
    this.scrub = clamp(t, this.s.start, this.s.end);
    this.settle = true;
  }
  // land a moment before the kill, so it is seen
  jump(d) {
    const t = this.s.t,
      J = this.jumps;
    const lead = 1.8;
    let to = null;
    if (d > 0) to = J.find(x => x - lead > t + 0.05);
    else for (const x of J) if (x - lead < t - 0.6) to = x;
    if (to != null) {
      const e = this.rec.ev.find(q => q.t === to && (q.k === 'kill' || q.k === 'down'));
      if (e && this.mode !== 'free') this.pick(e.by >= 0 ? e.by : e.i);
      this.go(to - lead);
      this.toggle(true, true);
    } else if (d > 0) this.go(this.s.end);
    else this.go(this.s.start);
  }
  edit() {
    this.onEdit({ t: this.s.t, who: this.i, mode: this.mode, body: this.body, speed: this.s.speed });
  }
  exit() {
    click('back');
    this.onExit();
  }
  // ------------------------------------------------------------------ every frame
  frame(real) {
    const s = this.s;
    if (this.scrub != null || this.settle) {
      const t = this.scrub ?? s.t;
      if (!this.waited && s.guess(clamp(t, s.start, s.end), !!this.settle) > 150) {
        // say so first, on a frame that still shows the old moment, then do it
        this.root.classList.add('slow');
        this.waited = 2;
      }
      if (this.waited > 0 && --this.waited > 0) return true;
      this.waited = 0;
      this.scrub = null;
      s.seek(t, !!this.settle);
      this.lens.cut();
      if (this.settle) this.settle = false;
      this.root.classList.remove('slow');
    } else s.advance(this.playing && !this.dragging ? real : 0);
    s.real = real;
    if (this.playing && s.t >= s.end - 0.001 && !this.dragging) this.toggle(false);
    this.camera(real);
    this.drawn = this.body;
    if (this.body) {
      const o = this.rec.ops[this.i],
        worn = this.mode === 'helmet' || this.mode === 'eyes';
      if (this.snap) this.lens.cut();
      this.lens.fit({ body: true, amt: 1, stamp: true }, null);
      s.draw(real);
      this.lens.draw(s.moved ? real : 0, {
        t: s.t,
        at: (this.rec.at || 0) + s.t * 1000,
        who: worn && o ? `UNIT ${String(this.i + 1).padStart(2, '0')}  ${o.me ? 'TEAM LEAD' : o.name.toUpperCase()}` : 'SCENE CAMERA',
      });
    } else s.draw(real);
    this.snap = false;
    this.show();
    return true;
  }
  camera(dt) {
    const s = this.s,
      K = this.keys;
    if (this.mode === 'free') {
      const kx = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0) + this.stick.x,
        kz = (K.has('KeyS') ? 1 : 0) - (K.has('KeyW') ? 1 : 0) + this.stick.y,
        ky = (K.has('KeyE') ? 1 : 0) - (K.has('KeyQ') ? 1 : 0) + this.lift,
        sp = K.has('ShiftLeft') || this.fast ? 9 : 4.6,
        cp = Math.cos(this.fp),
        c = Math.cos(this.fy),
        n = Math.sin(this.fy);
      v.set(c * kx + n * cp * kz, -Math.sin(this.fp) * kz + ky, -n * kx + c * cp * kz).multiplyScalar(sp);
      this.vel.lerp(v, 1 - Math.exp(-10 * dt));
      this.free.addScaledVector(this.vel, dt);
      this.free.set(clamp(this.free.x, -30, 30), clamp(this.free.y, -2.9, 16), clamp(this.free.z, -30, 30));
      s.first = -1;
      G.camera.position.copy(this.free);
      G.camera.rotation.set(this.fp, this.fy, 0, 'YXZ');
      s.fov(70);
      return;
    }
    const a = s.place(this.i);
    if (!a) return void this.next(1);
    if (this.mode === 'helmet') return void s.helmet(this.i);
    if (this.mode === 'eyes') return void s.eyes(this.i, G.player.baseFov);
    const want = a.yaw + this.ofs;
    this.yaw = this.snap ? want : this.yaw + wrapAngle(want - this.yaw) * (this.ptr.size || this.hand ? 1 : 1 - Math.exp(-7 * dt));
    s.orbit(this.i, this.yaw, this.pitch, this.dist, this.snap);
  }
  show() {
    const s = this.s,
      R = this.rec,
      cam = G.camera,
      k = (s.t - s.start) / (s.end - s.start),
      w = this.tl._w || (this.tl._w = this.tl.firstChild.offsetWidth);
    this.fill.style.transform = `scaleX(${k.toFixed(4)})`;
    this.knob.style.transform = `translateX(${(k * w).toFixed(1)}px)`;
    const T = clock(s.t) + ' / ' + clock(s.end);
    if (this.time._t !== T) this.time.textContent = this.time._t = T;
    // name tags
    R.ops.forEach((o, i) => {
      const a = s.who(i),
        t = this.tag[i],
        b = this.chips[i];
      const st = !a ? 'out' : a.alive ? (a.downed ? 'down' : '') : 'dead';
      if (b && b._s !== st) {
        b._s = st;
        b.dataset.s = st;
      }
      if (b && a) {
        const hp = a.alive ? clamp(a.hp, 0, 100) : 0;
        if (b._h !== hp) b._hp.style.transform = `scaleX(${(b._h = hp) / 100})`;
      }
      let vis = s.cast.rims && a && a.alive && i !== s.first;
      if (vis) {
        v.copy(a.P[4]);
        v.y += 0.36;
        v.applyMatrix4(cam.matrixWorldInverse);
        const z = -v.z;
        if (z < 0.4) vis = false;
        else {
          v.applyMatrix4(cam.projectionMatrix);
          if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) vis = false;
          else {
            const sc = clamp(9 / z, 0.72, 1);
            t.style.transform = `translate(${((v.x * 0.5 + 0.5) * M.w).toFixed(1)}px,${((0.5 - v.y * 0.5) * M.h).toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(2)})`;
          }
        }
      }
      if (t._v !== vis) {
        t._v = vis;
        t.style.display = vis ? '' : 'none';
      }
      if (t._s !== st) t.dataset.s = t._s = st;
    });
    // who just got whom
    let e = null;
    for (const q of R.ev) {
      if (q.t > s.t) break;
      if (q.k === 'kill' || q.k === 'down' || q.k === 'rev' || q.k === 'plant' || q.k === 'defuse' || q.k === 'freed' || q.k === 'goods' || q.k === 'alarm' || q.k === 'ride' || q.k === 'order' || q.k === 'end')
        if (s.t - q.t < 2.8) e = q;
    }
    if (this.said !== e) {
      this.said = e;
      this.say.innerHTML = '';
      if (e) this.sayIt(e);
    }
  }
  sayIt(e) {
    const R = this.rec,
      nm = i => {
        const b = el('b', R.ops[i]?.team === R.side ? 'own' : 'foe', this.say);
        b.textContent = R.ops[i]?.name || '';
      },
      tx = t => (el('span', '', this.say).textContent = t);
    if (e.k === 'end') return void tx(R.mode === 'rescue' || R.mode === 'hunt' || R.mode === 'raid' ? (R.result?.winner !== 'us' ? 'Mission failed' : R.mode === 'hunt' ? 'Bomb defused' : R.mode === 'raid' ? 'Estate secured' : 'Hostage rescued') : R.result?.winner === 'us' ? 'Round won' : 'Round lost');
    if (e.k === 'alarm') return void (e.i >= 0 && nm(e.i), tx(e.i >= 0 ? 'raised the alarm' : 'The alarm is up'));
    if (e.k === 'ride') return void tx('The way out opened');
    if (e.k === 'freed') return void (nm(e.by), tx('freed the hostage'));
    if (e.k === 'goods') return void (nm(e.by), tx('secured drugs, ' + e.name));
    if (e.k === 'order') return void tx(ORDER(e));
    if (e.k === 'plant') return void (nm(e.i), tx('planted the charge'));
    if (e.k === 'defuse') return void (nm(e.i), tx('defused the charge'));
    if (e.k === 'rev') return void (nm(e.by), tx('picked up'), nm(e.i));
    if (e.bled) return void (nm(e.i), tx('bled out'));
    if (e.by >= 0 && e.by !== e.i) nm(e.by);
    tx(e.gun || (e.k === 'down' ? 'downed' : 'killed'));
    if (e.zone === 'head' && !e.blast) this.say.append(icon('skull', 14));
    if (e.wall) this.say.append(icon('wall', 14));
    nm(e.i);
    if (e.k === 'down') tx('down');
    else if (e.finish) tx('finished');
  }
  /** keep: the editor goes on with the same stage */
  close(keep) {
    const r = this.root;
    r.removeEventListener('pointerdown', this.down);
    r.removeEventListener('pointermove', this.move);
    r.removeEventListener('pointerup', this.up);
    r.removeEventListener('pointercancel', this.up);
    r.removeEventListener('wheel', this.wheel);
    if (!keep) this.s.close();
    r.innerHTML = '';
    r.className = '';
    delete r.dataset.cam;
  }
}
