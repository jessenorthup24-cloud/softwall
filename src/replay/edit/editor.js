// The replay editor: a round as a strip of clips. Cut, trim, reorder, give each clip its own camera, look and speed, then save it as a video.
import { G, clamp } from '../../core/ctx.js';
import { el, M, px, py } from '../../ui/settings.js';
import { icon, setIcon } from '../../ui/icons.js';
import { btn, seg } from '../../ui/menu.js';
import { Edit, MIN, RATES } from './model.js';
import { MODES, shot } from './shots.js';
import { Film } from './film.js';
import { ExportBox } from './export.js';
export const SHAPES = { wide: [16, 9], tall: [9, 16], square: [1, 1] };
const mm = (t, d = 1) => {
    t = Math.max(0, t) + 1e-6;
    const s = t % 60;
    return `${(t / 60) | 0}:${s < 10 ? '0' : ''}${d ? (Math.floor(s * 10) / 10).toFixed(1) : s | 0}`;
  },
  click = n => G.audio.play?.(n || 'click'),
  PACE = { 0.25: 'Quarter', 0.5: 'Half' }, // slow motion, as it is written
  STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60];
export class Editor {
  /** at: {t, who, mode} where the viewer was */
  constructor(root, stage, lens, onExit, at = {}) {
    const rec = stage.r;
    this.root = root;
    this.s = stage;
    this.rec = rec;
    this.onExit = onExit;
    const me = Math.max(
        0,
        rec.ops.findIndex(o => o.me),
      ),
      first = !rec.edit;
    this.e = rec.edit ||= new Edit(stage.start, stage.end, clamp((rec.actionT || 0) - 1, stage.start, stage.end - 1), stage.end, at.who ?? me);
    this.e.end = stage.end; // the round may have gone on since
    if (first && at.mode && at.mode !== 'free') this.e.clips[0].cam.mode = at.mode;
    if (first && at.body) this.e.clips[0].look.body = true;
    if (first) this.e.saved = JSON.stringify(this.e.d);
    this.lens = lens;
    this.f = new Film(stage, this.e, lens);
    this.playing = false;
    this.fly = null; // the free camera while it is moved by hand
    this.vel = [0, 0, 0];
    this.keys = new Set();
    this.ptr = new Map();
    this.stick = [0, 0];
    this.want = null;
    this.pace = 0.5; // the slow motion picked last
    this.z = 0; // pixels per second of film
    this.scroll = 0;
    this.build();
    // start where the viewer was, if that moment is in the film
    const c = this.e.clips.find(q => at.t >= q.a && at.t < q.b);
    this.go(c ? this.e.at(c) + (at.t - c.a) / c.rate : 0);
    this.pick((c || this.e.cur || this.e.clips[0]).id);
    this.fit();
    if (c) this.bring(c, at, first);
  }
  /** what was switched on while watching goes on here: the bodycam look, and slow motion for the moment that was up */
  bring(c, at, first) {
    const e = this.e,
      L = [];
    if (first) at.body && L.push('Bodycam');
    else if (at.body && !c.look.body && !e.out) {
      for (const q of e.clips.some(q => q.look.body) ? [c] : e.clips) q.look.body = true;
      this.changed();
      L.push('Bodycam');
    }
    if (at.speed < 1) {
      this.pace = at.speed;
      if (c.rate === 1 && this.moment(at.t)) L.push('Slow motion');
    }
    if (L.length) this.note(`${L.join(' and ')} kept from the replay`);
  }
  // ------------------------------------------------------------------ interface
  build() {
    const r = this.root,
      R = this.rec;
    r.className = 'rv ed';
    r.innerHTML = '';
    el('div', 'rpwait', r).textContent = 'One moment';
    const top = el('header', 'eh', r),
      tool = (p, ic, label, fn, text, c = '') => {
        const b = el('button', 'ri ' + c, p);
        b.append(icon(ic, 18));
        if (text) el('span', 'lb', b).textContent = text;
        b.setAttribute('aria-label', label);
        b.title = label;
        b.addEventListener('click', () => {
          click();
          fn(b);
        });
        return b;
      };
    btn(top, 'Back', () => this.exit(), 'sm', 'back').setAttribute('aria-label', 'Back to the replay');
    const h = el('div', 'rpname', top);
    el('b', '', h).textContent = 'Edit round ' + R.round;
    this.sum = el('span', '', h);
    el('span', 'grow', top);
    this.bu = tool(top, 'undo', 'Undo (Ctrl+Z)', () => this.undo(), 'Undo');
    this.br = tool(top, 'redo', 'Redo (Ctrl+Y)', () => this.undo(true), 'Redo');
    tool(top, 'camera', 'Save this picture', () => this.box.picture(), 'Picture');
    btn(top, 'Export video', () => this.export(), 'sm hot');
    this.top = top;
    this.pic = el('div', 'edpic', r);
    this.say = el('div', 'edsay', this.pic);
    this.effects(el('div', 'edfx', r));
    this.stickEl = el('div', 'rpstick', r, '<i></i>');
    this.panel(el('aside', 'edp', r));
    // ---- transport and tools
    const bt = el('footer', 'edf', r),
      row = (this.row = el('div', 'edrow', bt));
    tool(row, 'arrow', 'Last kill', () => this.jump(-1), '', 'flip less');
    tool(row, 'chev', 'One frame back', () => this.nudge(-1), '', 'turnl');
    this.pp = tool(row, 'play', 'Play', () => this.toggle(), '', 'big');
    tool(row, 'chev', 'One frame on', () => this.nudge(1), '', 'turnr');
    tool(row, 'arrow', 'Next kill', () => this.jump(1), '', 'less');
    this.time = el('b', 'rptime', row);
    el('span', 'grow', row);
    this.bc = tool(row, 'cut', 'Cut here (C)', () => this.cut(), 'Cut');
    this.bi = tool(row, 'trima', 'Start the clip here (I)', () => this.edge('a'), 'Start here');
    this.bo = tool(row, 'trimb', 'End the clip here (O)', () => this.edge('b'), 'End here');
    this.bd = tool(row, 'dead', 'Remove the clip (Delete)', () => this.remove(), 'Remove');
    this.b2 = tool(row, 'plus', 'Add a clip', () => this.adder(), 'Add');
    this.bl = tool(row, 'arrow', 'Move the clip forward', () => this.shift(-1), '', 'flip');
    this.bm = tool(row, 'arrow', 'Move the clip back', () => this.shift(1));
    tool(row, 'chev', 'See more of the film', () => this.zoom(1 / 1.6), '', 'turnd');
    tool(row, 'chev', 'See it closer', () => this.zoom(1.6));
    this.tl = el('div', 'edtl', bt);
    this.inn = el('div', 'edin', this.tl);
    this.ruler = el('div', 'edr', this.inn);
    this.lane = el('div', 'edl', this.inn);
    this.head = el('i', 'edh', this.inn);
    G.keys?.viewer(bt, 'editor');
    this.box = new ExportBox(this);
    this.pointers();
  }
  // the two everybody looks for stay in sight above the panel. Under each: what it is set to and for how much of the film
  effects(p) {
    const big = (label, title, fn) => {
      const b = el('button', '', p);
      el('b', '', b).textContent = label;
      b._s = el('small', '', b);
      b.title = title;
      b.addEventListener('click', () => {
        click();
        fn();
      });
      return b;
    };
    this.fxs = big('Slow motion', 'Slow motion (M)', () => this.slowMenu());
    this.fxb = big('Bodycam', 'Bodycam look (B)', () => this.bodyMenu());
  }
  slowMenu() {
    const c = this.e.cur;
    if (!c) return;
    this.pop('slow', (m, add) => {
      const slow = c.rate < 1,
        k = slow ? null : this.killAt(c, this.want ? this.e.find(this.want.x).t : this.s.t),
        d = el('div', 'edmh', m);
      el('b', '', d).textContent = 'Slow motion';
      seg(
        d,
        [0.5, 0.25].map(x => [x, PACE[x]]),
        slow ? c.rate : this.pace,
        v => {
          this.pace = v;
          if (slow) this.speed(c, v);
        },
      );
      if (slow) return void add('Back to normal speed', () => this.e.normal(c) && this.after('Normal speed again'));
      add(k ? `Just this ${k.k === 'kill' ? 'kill' : 'hit'}: ${this.rec.ops[k.i].name}` : 'Just this moment', () =>
        this.note(this.moment(this.s.t) ? 'Slow motion. Drag its ends to make it longer' : 'Nothing to slow down here'),
      );
      add(this.e.clips.length > 1 ? 'This whole clip' : 'The whole film', () => this.speed(c, this.pace));
    });
  }
  bodyMenu() {
    const e = this.e,
      c = e.cur,
      n = e.clips.filter(q => q.look.body).length,
      all = e.clips.length;
    if (!c) return;
    const put = (L, v) => {
      for (const q of L) q.look.body = v;
      this.f.jump();
      this.changed();
    };
    if (all === 1) return put(e.clips, !n);
    this.pop('body', (m, add) => {
      el('b', '', el('div', 'edmh', m)).textContent = 'Bodycam';
      if (n < all) add('On for the whole film', () => put(e.clips, true));
      if (!c.look.body) add('On for this clip', () => put([c], true));
      if (c.look.body) add('Off for this clip', () => put([c], false));
      if (n) add('Off for the whole film', () => put(e.clips, false));
    });
  }
  /** the kill that is on the screen around moment t, if there is one */
  killAt(c, t) {
    let k = null;
    for (const q of this.rec.ev)
      if (
        (q.k === 'kill' || q.k === 'down') &&
        q.t > c.a &&
        q.t < c.b &&
        q.t > t - 1.2 &&
        q.t < t + 2.5 &&
        (!k || Math.abs(q.t - t) < Math.abs(k.t - t))
      )
        k = q;
    return k;
  }
  /** slow down a second and a half: the kill around moment t of the round, or else what happens there */
  moment(t) {
    const e = this.e,
      c = e.cur,
      k = c && this.killAt(c, t),
      a = k ? k.t - 0.6 : t - 0.4,
      n = c && e.slow(c, Math.max(c.a, a), Math.min(c.b, a + 1.5), this.pace);
    if (!n) return false;
    this.after();
    this.go(e.at(n));
    // wide enough on the strip to take hold of its ends
    const l = e.len(n),
      w = this.tw * 0.32;
    if (l * this.z < w) {
      this.z = clamp(w / l, this.zMin, 400);
      this.scroll = (e.at(n) + l / 2) * this.z - this.tw / 2;
      this.strip();
    }
    return true;
  }
  speed(c, v) {
    if (v < 1) this.pace = v;
    if (v === 1) this.e.normal(c);
    else c.rate = v;
    this.after();
  }
  // clips came, went or changed their length: the same moment stays up
  after(text) {
    const f = this.f,
      t = this.s.t,
      c = this.e.cur;
    this.changed();
    if (t >= c.a && t <= c.b) {
      f.id = c.id;
      f.x = this.e.at(c) + (t - c.a) / c.rate;
      this.s.speed = c.rate;
    } else f.id = -1;
    this.go(f.x);
    this.fit(true);
    if (text) this.note(text);
  }
  panel(p) {
    const R = this.rec,
      part = t => {
        const d = el('div', 'edg', p),
          b = el('b', '', d);
        b._t = b.textContent = t;
        this.parts.push(b);
        return d;
      },
      set = (f, snap) => v => {
        const c = this.e.cur;
        if (!c) return;
        f(c, v);
        if (snap) this.f.jump();
        this.changed();
      },
      flag = (d, label, get, f) => {
        const b = el('button', 'edt', d);
        el('i', '', b);
        el('span', '', b).textContent = label;
        b._get = get;
        b.addEventListener('click', () => {
          click();
          set(f)(!get(this.e.cur));
        });
        this.flags.push(b);
        return b;
      };
    this.flags = [];
    this.parts = [];
    let d = part('Camera');
    this.cam = seg(d, MODES, 'follow', m => this.setMode(m));
    this.men = [];
    const w = el('div', 'edm', d);
    for (const side of [0, 1]) {
      const c = el('div', side ? 'foe' : 'own', w);
      R.ops.forEach((o, i) => {
        if ((o.team === R.side) === !!side) return;
        const b = el('button', '', c);
        el('span', '', b).textContent = o.name;
        b.append((b._d = icon('skull', 14)));
        b.addEventListener('click', () => {
          click();
          this.who(i);
        });
        this.men[i] = b;
      });
    }
    this.pts = el('div', 'edk', d);
    this.ka = btn(this.pts, 'Add a camera point', () => this.point(), 'sm', 'plus');
    this.kd = btn(this.pts, 'Clear', () => this.points(), 'sm');
    this.kt = el('p', '', this.pts);
    d = part('Look');
    this.amt = el('label', 'eds', d);
    el('span', '', this.amt).textContent = 'Bodycam strength';
    const i = (this.ai = el('input', '', this.amt));
    i.type = 'range';
    i.min = 10;
    i.max = 100;
    i.addEventListener('input', () => {
      const c = this.e.cur;
      if (c) c.look.amt = i.value / 100;
      i.style.setProperty('--p', ((i.value - 10) / 90) * 100 + '%');
    });
    i.addEventListener('change', () => this.changed());
    this.fs = flag(
      d,
      'Date and time stamp',
      c => c.look.stamp,
      (c, v) => (c.look.stamp = v),
    );
    flag(
      d,
      'Outlines',
      c => c.rims,
      (c, v) => {
        c.rims = v;
        this.s.cast.rims = v;
      },
    );
    btn(
      d,
      'Same look for all clips',
      () => {
        const c = this.e.cur;
        for (const q of this.e.clips) {
          q.look = { ...c.look };
          q.rims = c.rims;
        }
        this.changed();
        this.note('All clips look like this one now');
      },
      'sm',
    );
    d = part('Speed');
    this.rate = seg(
      d,
      RATES.map(x => [x, { 0.25: '¼', 0.5: '½' }[x] || x + 'x']),
      1,
      v => this.speed(this.e.cur, v),
    );
    flag(
      d,
      'Sound',
      c => !c.mute,
      (c, v) => {
        c.mute = !v;
        this.s.sound = v;
      },
    );
  }
  // what the panel shows belongs to the chosen clip
  sync() {
    const e = this.e,
      c = e.cur,
      free = c?.cam.mode === 'free';
    this.root.classList.toggle('free', free);
    if (c) {
      this.cam.set(c.cam.mode);
      this.rate.set(c.rate);
      this.ai.value = c.look.amt * 100;
      this.ai.style.setProperty('--p', ((c.look.amt * 100 - 10) / 90) * 100 + '%');
      this.amt.style.display = this.fs.style.display = c.look.body ? '' : 'none';
      this.men.forEach((b, i) => b?.classList.toggle('on', !free && i === c.cam.who));
      for (const b of this.flags) b.classList.toggle('on', !!b._get(c));
      const n = c.cam.keys.length;
      this.kd.style.display = n ? '' : 'none';
      this.kt.textContent = !n
        ? 'Fly to a spot and it stays there. Add points at different moments and the camera flies from one to the next.'
        : n === 1
          ? '1 point. Go to another moment, fly somewhere else and add the next one.'
          : `${n} points. The camera flies through them.`;
    }
    const n = e.clips.length,
      no = e.clips.indexOf(c) + 1,
      worn = e.clips.filter(q => q.look.body).length;
    for (const b of this.parts) b.textContent = n > 1 ? `${b._t} of clip ${no}` : b._t;
    this.fxs._s.textContent = c?.rate < 1 ? PACE[c.rate] + ' speed' : e.clips.some(q => q.rate < 1) ? 'Not this clip' : 'Off';
    this.fxs.classList.toggle('on', c?.rate < 1);
    this.fxb._s.textContent = !worn ? 'Off' : n === 1 ? 'On' : worn === n ? 'Whole film' : c?.look.body ? 'This clip' : 'Not this clip';
    this.fxb.classList.toggle('on', !!c?.look.body);
    this.sum.textContent = `${n} ${n === 1 ? 'clip' : 'clips'}, ${mm(e.length)}`;
    const off = (b, v) => {
      b.disabled = v;
      b.classList.toggle('off', v);
    };
    off(this.bu, !e.undos.length);
    off(this.br, !e.redos.length);
    off(this.bd, n < 2);
    const i = e.clips.indexOf(c);
    off(this.bl, i < 1);
    off(this.bm, i < 0 || i > n - 2);
  }
  /** after any change to the edit */
  changed() {
    this.e.done();
    this.f.x = Math.min(this.f.x, this.e.length);
    this.sync();
    this.strip();
  }
  note(t) {
    this.say.textContent = t;
    this.sayT = performance.now() + 2600;
  }
  // ------------------------------------------------------------------ the strip
  fit(keep) {
    const w = (this.tw = this.tl.offsetWidth || 600),
      all = Math.max(8, (w - 24) / Math.max(0.5, this.e.length));
    this.zMin = Math.min(all, 60);
    this.z = keep ? clamp(this.z, this.zMin, 400) : clamp(all, this.zMin, 400);
    this.strip();
  }
  zoom(k, at) {
    const x = at ?? this.f.x,
      sx = x * this.z - this.scroll;
    this.z = clamp(this.z * k, this.zMin, 400);
    this.scroll = x * this.z - sx;
    this.strip();
  }
  slide() {
    this.scroll = clamp(this.scroll, 0, Math.max(0, this.e.length * this.z - this.tw + 24));
    this.inn.style.transform = `translateX(${(12 - this.scroll).toFixed(1)}px)`;
  }
  strip() {
    const e = this.e,
      z = this.z,
      R = this.rec;
    this.lane.textContent = '';
    let x = 0;
    this.els = new Map();
    for (const c of e.clips) {
      const l = e.len(c),
        d = el('div', 'edc' + (c.id === e.sel ? ' on' : '') + (c.look.body ? ' bc' : '') + (c.rate < 1 ? ' slo' : ''), this.lane);
      d.style.left = (x * z).toFixed(1) + 'px';
      d.style.width = Math.max(3, l * z - 2).toFixed(1) + 'px';
      d._c = c;
      const o = R.ops[c.cam.who],
        n = el('span', '', d),
        m = MODES.find(q => q[0] === c.cam.mode)[1];
      n.textContent =
        (c.rate < 1 ? `${PACE[c.rate]} speed  ` : '') +
        (c.cam.mode === 'free' ? 'Free camera' : `${m}: ${o?.name || ''}`) +
        (c.look.body ? ', bodycam' : '') +
        (c.rate > 1 ? `, ${c.rate}x` : '') +
        (c.mute ? ', no sound' : '');
      for (const q of R.ev) {
        if (q.t < c.a || q.t > c.b || (q.k !== 'kill' && q.k !== 'plant' && q.k !== 'defuse' && q.k !== 'boom' && q.k !== 'freed')) continue;
        const k = el('i', 'edx ' + q.k + ' ' + (R.ops[q.i]?.team === R.side ? 'own' : 'foe'), d);
        k.style.left = (((q.t - c.a) / c.rate) * z).toFixed(1) + 'px';
        if (q.k !== 'boom') k.append(icon(q.k === 'kill' ? 'skull' : q.k === 'plant' ? 'bomb' : q.k === 'freed' ? 'follow' : 'defuse', 13));
      }
      if (c.cam.mode === 'free')
        for (const k of c.cam.keys) if (k.t >= c.a && k.t <= c.b) el('i', 'edq', d).style.left = (((k.t - c.a) / c.rate) * z).toFixed(1) + 'px';
      if (c.id === e.sel) for (const s of ['a', 'b']) el('u', s, d).dataset.side = s;
      x += l;
    }
    // ruler
    this.ruler.textContent = '';
    const st = STEPS.find(s => s * z > 56) || 60,
      len = Math.min(e.length, 3600);
    this.inn.style.width = (len * z).toFixed(0) + 'px';
    for (let i = 0; i * st <= len + 1e-6 && i < 900; i++) {
      const b = el('b', '', this.ruler);
      b.style.left = (i * st * z).toFixed(1) + 'px';
      b.textContent = mm(i * st, st < 1 ? 1 : 0);
    }
    this.slide();
  }
  // UI pixels from the left edge of the strip -> film time
  filmAt(e) {
    let x = px(e),
      o = this.tl;
    while (o && o !== this.root) {
      x -= o.offsetLeft;
      o = o.offsetParent;
    }
    return (x - 12 + this.scroll) / this.z;
  }
  pointers() {
    const tl = this.tl;
    tl.addEventListener('pointerdown', e => {
      e.preventDefault();
      this.pop();
      tl.setPointerCapture?.(e.pointerId);
      const side = e.target.dataset?.side,
        d = e.target.closest?.('.edc');
      this.toggle(false);
      if (side && d) {
        const c = this.e.cur;
        this.drag = { kind: 'trim', side, c, x: this.filmAt(e), v: c[side], x0: this.e.at(c), scroll: this.scroll, n: this.e.next(c, side) };
        this.root.classList.add('trimming');
      } else {
        if (d) this.pick(d._c.id);
        this.drag = { kind: 'scrub' };
        this.go(this.filmAt(e), false);
      }
    });
    tl.addEventListener('pointermove', e => {
      const d = this.drag;
      if (!d) return;
      if (d.kind === 'scrub') return this.go(this.filmAt(e), false);
      const c = d.c;
      this.e.trim(c, d.side, d.v + (this.filmAt(e) - d.x) * c.rate, d.n);
      // show the frame at the edge being moved
      this.go(this.e.at(c) + (d.side === 'a' ? 0 : this.e.len(c) - 0.001), false);
      this.strip();
      this.sync();
      this.note(`${mm(c.a, 1)} to ${mm(c.b, 1)} of the round, ${mm(this.e.len(c))} long`);
    });
    const up = () => {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      this.root.classList.remove('trimming');
      if (d.kind === 'trim') this.changed();
      if (this.want) this.want.settle = true;
      else this.go(this.f.x);
    };
    tl.addEventListener('pointerup', up);
    tl.addEventListener('pointercancel', up);
    tl.addEventListener(
      'wheel',
      e => {
        const h = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        if (h) {
          this.scroll += h;
          this.slide();
        } else this.zoom(e.deltaY > 0 ? 1 / 1.2 : 1.2, this.filmAt(e));
      },
      { passive: true },
    );
    // the picture: drag turns the camera, the wheel moves it nearer
    const p = this.pic;
    p.addEventListener('pointerdown', e => {
      if (e.target.closest?.('button')) return;
      e.preventDefault();
      this.pop();
      p.setPointerCapture?.(e.pointerId);
      const x = px(e),
        y = py(e),
        left = this.mode === 'free' && e.pointerType !== 'mouse' && x < p.offsetLeft + p.offsetWidth * 0.42;
      this.ptr.set(e.pointerId, { x, y, x0: x, y0: y, left });
      if (left) {
        this.stickEl.style.left = x + 'px';
        this.stickEl.style.top = y + 'px';
        this.stickEl.classList.add('on');
      }
    });
    p.addEventListener('pointermove', e => {
      const q = this.ptr.get(e.pointerId);
      if (!q) return;
      const x = px(e),
        y = py(e),
        dx = x - q.x,
        dy = y - q.y;
      q.x = x;
      q.y = y;
      if (q.left) {
        const l = Math.hypot(x - q.x0, y - q.y0) || 1,
          k = Math.min(1, l / (46 * M.s));
        this.stick = [((x - q.x0) / l) * k, ((y - q.y0) / l) * k];
        this.stickEl.firstChild.style.transform = `translate(${this.stick[0] * 46 * M.s}px,${this.stick[1] * 46 * M.s}px)`;
      } else if (this.ptr.size > 1 && this.mode !== 'free') this.near(1 - dy * 0.004);
      else this.turn(dx, dy);
    });
    const end = e => {
      const q = this.ptr.get(e.pointerId);
      if (!q) return;
      this.ptr.delete(e.pointerId);
      if (q.left) {
        this.stick = [0, 0];
        this.stickEl.classList.remove('on');
      }
      if (this.touched) this.settleCam();
    };
    p.addEventListener('pointerup', end);
    p.addEventListener('pointercancel', end);
    p.addEventListener('wheel', e => this.near(e.deltaY > 0 ? 1.1 : 0.91), { passive: true });
  }
  // ------------------------------------------------------------------ camera
  get mode() {
    return this.e.cur?.cam.mode;
  }
  turn(dx, dy) {
    const c = this.e.cur?.cam;
    if (!c) return;
    if (c.mode === 'free') {
      const f = this.hand();
      f.yaw -= dx * 0.0046;
      f.pitch = clamp(f.pitch - dy * 0.0042, -1.5, 1.5);
    } else if (c.mode === 'follow') {
      c.ofs -= dx * 0.0052;
      c.pitch = clamp(c.pitch - dy * 0.0046, -1.35, 0.9);
      if (this.f.st.yaw !== undefined) this.f.st.yaw -= dx * 0.0052;
    } else return;
    this.touched = true;
  }
  near(k) {
    const c = this.e.cur?.cam;
    if (!c) return;
    if (c.mode === 'follow') c.dist = clamp(c.dist * k, 1.2, 9);
    else if (c.mode === 'free') this.hand().fov = clamp((this.hand().fov || 70) * k, 18, 100);
    else return;
    this.touched = true;
    clearTimeout(this.nt);
    this.nt = setTimeout(() => this.settleCam(), 400);
  }
  /** take the free camera in hand, from where it is now */
  hand() {
    if (!this.fly) this.fly = this.here();
    return this.fly;
  }
  here() {
    const c = G.camera,
      k = this.e.cur?.cam;
    return { p: c.position.toArray(), yaw: c.rotation.y, pitch: c.rotation.x, fov: (k?.mode === 'free' && (this.fly?.fov || k.at?.fov)) || 70 };
  }
  // a hand let go of the camera: without points that is where it stays, with points it waits for "Add"
  settleCam() {
    this.touched = false;
    const c = this.e.cur;
    if (!c) return;
    if (c.cam.mode === 'free' && !c.cam.keys.length && this.fly) c.cam.at = { ...this.fly, p: [...this.fly.p] };
    this.changed();
  }
  setMode(m) {
    const c = this.e.cur;
    if (!c) return;
    if (m === 'free' && !c.cam.at) {
      G.camera.rotation.reorder('YXZ');
      c.cam.at = this.here();
      c.cam.at.pitch = clamp(c.cam.at.pitch, -1.4, 1.4);
    }
    c.cam.mode = m;
    this.fly = null;
    this.f.jump();
    this.changed();
  }
  who(i) {
    const c = this.e.cur;
    if (!c) return;
    c.cam.who = i;
    c.cam.ofs = 0;
    if (c.cam.mode === 'free') c.cam.mode = 'follow';
    this.fly = null;
    this.f.jump();
    this.changed();
  }
  point() {
    const c = this.e.cur,
      t = this.s.t;
    if (!c) return;
    const k = { t, ...this.here() };
    if (this.fly) Object.assign(k, { yaw: this.fly.yaw, pitch: this.fly.pitch, p: [...this.fly.p], fov: this.fly.fov });
    c.cam.keys = c.cam.keys.filter(q => Math.abs(q.t - t) > 0.05);
    c.cam.keys.push(k);
    c.cam.keys.sort((a, b) => a.t - b.t);
    this.fly = null;
    this.changed();
    this.note('Camera point added');
  }
  points() {
    const c = this.e.cur;
    c.cam.at = this.here();
    c.cam.keys = [];
    this.fly = null;
    this.changed();
  }
  move(dt) {
    if (this.mode !== 'free') return;
    const K = this.keys,
      on = n => (K.has(n) ? 1 : 0),
      kx = on('KeyD') - on('KeyA') + this.stick[0],
      kz = on('KeyS') - on('KeyW') + this.stick[1],
      ky = on('KeyE') - on('KeyQ'),
      V = this.vel,
      sp = K.has('ShiftLeft') || this.fast ? 9 : 3.6,
      go = kx || ky || kz;
    if (!go && Math.hypot(...V) < 0.02) {
      if (this.moving) {
        this.moving = false;
        this.settleCam();
      }
      return;
    }
    this.moving = true;
    const f = this.hand(),
      cp = Math.cos(f.pitch),
      c = Math.cos(f.yaw),
      n = Math.sin(f.yaw),
      w = [c * kx + n * cp * kz, -Math.sin(f.pitch) * kz + ky, -n * kx + c * cp * kz],
      e = 1 - Math.exp(-9 * dt);
    for (let i = 0; i < 3; i++) {
      V[i] += (w[i] * sp - V[i]) * e;
      f.p[i] = clamp(f.p[i] + V[i] * dt, i === 1 ? -2.9 : -30, i === 1 ? 16 : 30);
    }
  }
  // ------------------------------------------------------------------ playing and editing
  go(x, settle = true) {
    this.want = { x: clamp(x, 0, this.e.length), settle };
    this.fly = null;
  }
  toggle(on = !this.playing) {
    if (on && this.f.x >= this.e.length - 0.03) this.go(0);
    if (on) this.fly = null;
    this.playing = on;
    setIcon(this.pp.firstChild, on ? 'pause' : 'play');
    this.pp.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }
  nudge(d) {
    this.toggle(false);
    this.go((this.want?.x ?? this.f.x) + d / 30);
  }
  pick(id) {
    if (this.e.sel !== id) this.fly = null;
    this.e.sel = id;
    this.sync();
    this.strip();
  }
  cut() {
    const x = this.want?.x ?? this.f.x;
    if (this.e.cut(x)) {
      click('equip');
      this.sync();
      this.strip();
      this.f.id = this.e.sel; // same moment, same picture, now the later half
      this.note('Cut');
    } else this.note('Too close to the edge of the clip to cut');
  }
  edge(side) {
    const e = this.e,
      f = e.find(this.want?.x ?? this.f.x),
      c = f?.c;
    if (!c) return;
    if (side === 'a' ? c.b - f.t < MIN : f.t - c.a < MIN) return this.note('That would leave nothing of the clip');
    e.trim(c, side, f.t, e.next(c, side));
    e.sel = c.id;
    this.changed();
    this.go(side === 'a' ? e.at(c) : e.at(c) + e.len(c) - 0.001);
  }
  remove() {
    const c = this.e.cur;
    if (!c) return;
    if (!this.e.remove(c)) return this.note('This is the only clip');
    this.fly = null;
    this.go(this.e.at(this.e.cur));
    this.changed();
    this.fit(true);
  }
  shift(d) {
    const c = this.e.cur;
    if (c && this.e.shift(c, d)) {
      this.go(this.e.at(c));
      this.sync();
      this.strip();
    }
  }
  /** the clip before or after, from its start */
  clip(d) {
    const L = this.e.clips,
      c = L[clamp(L.indexOf(this.e.cur) + d, 0, L.length - 1)];
    if (!c) return;
    click();
    this.pick(c.id);
    this.go(this.e.at(c));
  }
  undo(redo) {
    if (!(redo ? this.e.redo() : this.e.undo())) return;
    this.f.id = -1;
    this.sync();
    this.fit(true);
    this.go(this.f.x);
  }
  // kills to pick from, the whole round, or the chosen clip once more
  adder() {
    this.pop('add', (m, put) =>
      this.adds((label, f) =>
        put(label, () => {
          f();
          this.go(this.e.at(this.e.cur));
          this.sync();
          this.fit(true);
        }),
      ),
    );
  }
  /** a small list to choose from. The same button closes it again, and pop() alone closes any */
  pop(kind, fill) {
    const o = this.menu;
    o?.remove();
    this.menu = null;
    if (!kind || o?._k === kind) return;
    const m = (this.menu = el('div', 'edmenu ' + kind, this.root));
    m._k = kind;
    fill(m, (label, f) => {
      const q = el('button', '', m);
      el('span', '', q).textContent = label;
      q.addEventListener('click', () => {
        click();
        this.pop();
        f();
      });
    });
  }
  adds(add) {
    const R = this.rec,
      c = this.e.cur;
    add('This clip again', () => this.e.double(c));
    add('The whole round', () => this.e.add(this.s.start, this.s.end, c));
    for (const k of R.ev)
      if (k.k === 'kill') {
        const by = k.by >= 0 && k.by !== k.i ? R.ops[k.by] : null,
          v = R.ops[k.i];
        add(`${mm(k.t, 0)}  ${by ? by.name + ' takes out ' + v.name : v.name + ' dies'}`, () =>
          this.e.add(k.t - 4, k.t + 2, c, { cam: { ...shot(by ? k.by : k.i), mode: c?.cam.mode === 'free' || !c ? 'follow' : c.cam.mode } }),
        );
      }
  }
  jump(d) {
    const e = this.e,
      x = this.want?.x ?? this.f.x,
      J = [];
    for (const c of e.clips)
      for (const k of this.rec.ev)
        if ((k.k === 'kill' || k.k === 'down') && k.t > c.a && k.t < c.b) J.push(e.at(c) + Math.max(0, k.t - 1.5 - c.a) / c.rate);
    J.sort((a, b) => a - b);
    const to = d > 0 ? J.find(q => q > x + 0.05) : J.findLast(q => q < x - 0.5);
    this.go(to ?? (d > 0 ? e.length : 0));
  }
  next(d) {
    const R = this.rec,
      c = this.e.cur,
      own = i => (R.ops[i].team === R.side ? 0 : 1),
      L = R.ops.map((o, i) => i).sort((a, b) => own(a) - own(b));
    click();
    this.who(L[(L.indexOf(c.cam.who) + d + L.length) % L.length]);
  }
  key(e, down) {
    if (this.box.open) return down && this.box.key(e);
    const c = e.code;
    if (!down) return void this.keys.delete(c);
    if (/^(Delete|Backspace|Slash|Quote)$/.test(c) || e.ctrlKey) e.preventDefault();
    if (e.ctrlKey) {
      if (c === 'KeyZ') this.undo(e.shiftKey);
      else if (c === 'KeyY') this.undo(true);
      else if (c === 'KeyD' && !e.repeat) this.e.cur && this.e.double(this.e.cur) && (this.sync(), this.fit(true));
      return;
    }
    this.keys.add(c);
    if (e.repeat && !/Arrow|Comma|Period/.test(c)) return;
    if (c === 'Escape') {
      if (this.menu) this.pop();
      else this.exit();
    } else if (c === 'Space') this.toggle();
    else if (c === 'Tab') this.next(e.shiftKey ? -1 : 1);
    else if (c === 'KeyC') this.cut();
    else if (c === 'KeyI') this.edge('a');
    else if (c === 'KeyO') this.edge('b');
    else if (c === 'KeyM') this.slowMenu();
    else if (c === 'KeyB') this.bodyMenu();
    else if (c === 'Delete' || c === 'Backspace') this.remove();
    else if (c === 'ArrowLeft' || c === 'ArrowRight') this.go((this.want?.x ?? this.f.x) + (c === 'ArrowLeft' ? -1 : 1));
    else if (c === 'Comma') this.nudge(-1);
    else if (c === 'Period') this.nudge(1);
    else if (c === 'ArrowUp') this.zoom(1.4);
    else if (c === 'ArrowDown') this.zoom(1 / 1.4);
    else if (/Digit[1-4]/.test(c)) {
      const m = MODES[+c[5] - 1][0];
      this.setMode(m);
    }
  }
  export() {
    this.toggle(false);
    this.pop();
    this.box.show();
  }
  exit() {
    click('back');
    const c = this.f.clip || this.e.cur;
    this.e.out = c.look.body; // so the viewer's bodycam is not mistaken for a new wish
    this.onExit({ t: this.s.t, who: c.cam.who, mode: c.cam.mode === 'free' ? 'follow' : c.cam.mode, body: c.look.body, paused: true });
  }
  // ------------------------------------------------------------------ every frame
  /** the part of the free space the picture takes, in its own shape */
  rect() {
    const p = this.pic,
      k = [p.offsetLeft, p.offsetTop, p.offsetWidth, p.offsetHeight, this.e.d.shape].join();
    if (k === this.rk) return this.rr;
    this.rk = k;
    const [a, b] = SHAPES[this.e.d.shape] || SHAPES.wide,
      W = p.offsetWidth,
      H = p.offsetHeight,
      w = Math.max(16, Math.min(W, (H * a) / b)),
      h = (w * b) / a;
    // a narrow window: pictures alone say it, then the least needed buttons go
    const r = this.root.classList,
      tight = () => this.row.scrollWidth > this.row.clientWidth + 1 || this.top.scrollWidth > this.top.clientWidth + 1;
    r.remove('slim', 'slimmer');
    if (tight()) r.add('slim');
    if (tight()) r.add('slimmer');
    if (this.tl.offsetWidth !== this.tw) this.fit(true);
    return (this.rr = { x: p.offsetLeft + (W - w) / 2, y: p.offsetTop + (H - h) / 2, w, h });
  }
  frame(real) {
    if (this.box.busy) return true; // the export has the stage
    const f = this.f,
      s = this.s;
    let dt = 0;
    if (this.want) {
      const w = this.want,
        t = this.e.find(w.x)?.t ?? s.t;
      if (!this.waited && s.guess(t, w.settle) > 150) {
        this.root.classList.add('slow'); // say so first, on a frame that still shows the old moment
        this.waited = 2;
      }
      if (this.waited > 0 && --this.waited > 0) return true;
      this.waited = 0;
      this.want = null;
      f.seek(w.x, w.settle);
      this.root.classList.remove('slow');
      if (!this.drag && !this.playing && f.id !== this.e.sel && f.clip) this.pick(f.id);
    } else if (this.playing && !this.drag) {
      dt = real;
      const id = f.id;
      if (!f.advance(real)) this.toggle(false);
      if (f.id !== id) this.pick(f.id);
    } else s.advance(0);
    this.move(real);
    const fly = this.fly && this.mode === 'free' && f.id === this.e.sel ? this.fly : null;
    f.draw(dt || (this.ptr.size || this.touched ? real : 0), this.rect(), fly);
    this.show();
    return true;
  }
  /** frame() draws the picture itself */
  get drawn() {
    return true;
  }
  show() {
    const f = this.f,
      x = this.want?.x ?? f.x,
      T = mm(x) + ' / ' + mm(this.e.length);
    if (this.time._t !== T) this.time.textContent = this.time._t = T;
    const hx = x * this.z;
    // keep the moment in sight
    if ((this.playing || this.keys.size || this.drag?.kind === 'scrub' || this.scrubbing) && (hx - this.scroll > this.tw - 40 || hx < this.scroll)) {
      this.scroll = this.drag || this.scrubbing ? this.scroll + (hx < this.scroll ? -8 : 8) : hx - this.tw * 0.15;
      this.slide();
    }
    this.head.style.transform = `translateX(${hx.toFixed(1)}px)`;
    if (this.sayT && performance.now() > this.sayT) {
      this.sayT = 0;
      this.say.textContent = '';
    }
    const c = this.e.cur;
    if (c?.cam.mode === 'free') this.ka.classList.toggle('hot', !!this.fly && c.cam.keys.length > 0);
    this.men.forEach((b, i) => {
      const a = this.s.who(i),
        st = !a ? 'out' : a.alive ? (a.downed ? 'down' : '') : 'dead';
      if (b && b._s !== st) b.dataset.s = b._s = st;
    });
  }
  /** keep: the viewer goes on with the same stage */
  close(keep) {
    this.box.stop();
    clearTimeout(this.nt);
    if (!keep) this.s.close();
    this.root.innerHTML = '';
    this.root.className = '';
  }
}
