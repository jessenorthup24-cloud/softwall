// "Export video": what the browser can write, the film drawn picture by picture at full size however slow the device is, its sound, and the file
// handed over. Inside a claude.ai page a file can only leave through that page's own save question; elsewhere it is an ordinary download.
import { G } from '../../core/ctx.js';
import { el } from '../../ui/settings.js';
import { btn, seg } from '../../ui/menu.js';
import { Film } from './film.js';
import { mp4 } from './mp4.js';
import { mix, hush, RATE } from './mix.js';
const SIZE = { wide: h => [(h * 16) / 9, h], tall: h => [h, (h * 16) / 9], square: h => [h, h] },
  BITS = { small: 0.07, good: 0.15, best: 0.28 },
  mb = n => (n < 1e6 ? '1 MB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB'),
  long = t => (t < 60 ? `${t.toFixed(1)} seconds` : `${(t / 60) | 0}:${String(Math.floor(t % 60)).padStart(2, '0')} minutes`),
  even = x => Math.round(x / 2) * 2,
  choice = { size: 1080, fps: 30, quality: 'good', sound: true }; // stays for the next film
export const plan = (shape, o) => {
  const [w, h] = SIZE[shape](o.size).map(even);
  return { ...o, w, h, bitrate: Math.round(w * h * 30 * Math.pow(o.fps / 30, 0.6) * BITS[o.quality]) };
};
// ------------------------------------------------------------------ what this browser can do
/** the first video format it says it can write at this size, as an encoder configuration, or null */
export async function videoCodec(p) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const blocks = Math.ceil(p.w / 16) * Math.ceil(p.h / 16),
    k = blocks > 8192 || blocks * p.fps > 522240 ? 2 : blocks * p.fps > 245760 ? 1 : 0, // up to 1080p30, 1080p60, larger
    lvl = ['28', '2a', '33'][k],
    vl = ['40', '41', '51'][k],
    L = [`avc1.6400${lvl}`, `avc1.4d00${lvl}`, `avc1.4200${lvl}`, `avc1.42e0${lvl}`, `vp09.00.${vl}.08`, `av01.0.${['08', '09', '13'][k]}M.08`];
  for (const codec of L)
    for (const hw of ['no-preference', 'prefer-software']) {
      const c = { codec, width: p.w, height: p.h, bitrate: p.bitrate, framerate: p.fps, hardwareAcceleration: hw, latencyMode: 'quality' };
      if (/^avc/.test(codec)) c.avc = { format: 'avc' };
      try {
        const s = await VideoEncoder.isConfigSupported(c);
        if (s?.supported) return c;
      } catch {}
    }
  return null;
}
export async function audioCodec() {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined' || !G.audio?.tape) return null;
  for (const [codec, bitrate] of [
    ['mp4a.40.2', 192000],
    ['opus', 160000],
  ]) {
    const c = { codec, bitrate, sampleRate: RATE, numberOfChannels: 2 };
    if (codec !== 'opus') c.aac = { format: 'aac' };
    try {
      if ((await AudioEncoder.isConfigSupported(c))?.supported) return c;
    } catch {}
  }
  return null;
}
// ------------------------------------------------------------------ files out of here
let host; // undefined: not asked yet
const inClaude = () => !!window.claude?.use;
export function askHost() {
  if (host === undefined && inClaude())
    host = window.claude
      .use('downloads')
      .catch(() => null)
      .then(h => (host = h || null));
  return host;
}
const WHY = {
  declined: 'Not saved. Press Save again when you want it.',
  rate_limited: 'Too many save questions at once. Wait a moment, then press Save again.',
  too_large: 'This app can not save a file this big. Export it again smaller or shorter.',
  host_unavailable: 'This app can not save files. Open the game in a browser on a computer to save it.',
};
const NOSAVE = 'This view can not save files. Open the game on claude.ai in a browser and export it there.';
/** -> what to tell the player. ok: it was handed over */
export async function save(blob, filename) {
  if (inClaude()) {
    const h = await askHost();
    if (!h) return { ok: false, text: NOSAVE };
    try {
      await h.save({ filename, data: blob });
      return { ok: true, text: 'Saved as ' + filename };
    } catch (e) {
      return { ok: false, text: WHY[e?.code] || (e?.code ? NOSAVE : 'Saving did not work: ' + (e?.message || e)) };
    }
  }
  const a = document.createElement('a'),
    u = URL.createObjectURL(blob);
  a.href = u;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  return { ok: true, text: 'Saved as ' + filename + ' in your downloads' };
}
// ------------------------------------------------------------------ the work
// a turn of the event loop that is not slowed down when the tab is in the background
const chan = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
const breathe = () =>
  new Promise(r => {
    if (!chan) return setTimeout(r, 0);
    chan.port1.onmessage = r;
    chan.port2.postMessage(0);
  });
/** draws the whole film into a file. p: a plan(), job: {stop: true once the player gives up}, tell(share, words) */
export async function render(film, p, job, tell) {
  const r = G.renderer,
    cv = r.domElement,
    len = film.e.length,
    N = Math.max(1, Math.round(len * p.fps)),
    vc = await videoCodec(p),
    ac = p.sound ? await audioCodec() : null;
  if (!vc) throw new Error('no-video');
  const chunks = [],
    meta = {};
  let bad = null;
  const ve = new VideoEncoder({
    output(c, m) {
      if (m?.decoderConfig) meta.v = m.decoderConfig;
      const data = new Uint8Array(c.byteLength);
      c.copyTo(data);
      chunks.push({ data, key: c.type === 'key', t: c.timestamp, d: c.duration || 0 });
    },
    error: e => (bad = e),
  });
  ve.configure(vc);
  const tape = ac ? G.audio.tape(true) : null,
    old = r.getPixelRatio();
  let size,
    still = false;
  try {
    r.setPixelRatio(1);
    r.setSize(p.w, p.h, false);
    cv.style.objectFit = 'contain'; // the window has another shape than the film
    film.onCut = () => tape && hush(tape, film.x);
    film.id = -1;
    film.seek(0, true);
    let t0 = performance.now();
    for (let f = 0; f < N; f++) {
      if (job.stop) return null;
      if (bad) throw bad;
      if (tape) tape.t = f / p.fps;
      // the first picture is the first moment; from there one step of the clock each
      if (f) film.advance(1 / p.fps);
      else film.s.advance(0);
      if (G.q.shadowDynamic) {
        G.shadow.dirty = true;
        G.shadow.last = -9;
      }
      film.draw(f ? 1 / p.fps : 0, null);
      if (tape && !!film.clip?.mute !== still) {
        still = !still; // a clip without sound has no wind either
        if (still) tape.moves.push({ n: 'amb', v: 0, t: tape.t, k: 0.02 }, { n: 'room', v: 0, t: tape.t, k: 0.02 });
        else tape.inside = null;
      }
      const us = Math.round((f * 1e6) / p.fps),
        v = new VideoFrame(cv, { timestamp: us, duration: Math.round(((f + 1) * 1e6) / p.fps) - us, alpha: 'discard' });
      ve.encode(v, { keyFrame: f % (p.fps * 2) === 0 });
      v.close();
      while (ve.encodeQueueSize > 6 && !bad && !job.stop) await new Promise(q => setTimeout(q, 3));
      if (performance.now() - t0 > 24) {
        tell(((f + 1) / N) * 0.94, `Picture ${f + 1} of ${N}`);
        await breathe();
        t0 = performance.now();
      }
    }
    await ve.flush();
    if (bad) throw bad;
    size = [p.w, p.h];
  } finally {
    film.onCut = null;
    if (tape) G.audio.tape(false);
    try {
      ve.close();
    } catch {}
    r.setPixelRatio(old);
    cv.style.objectFit = '';
  }
  if (job.stop) return null;
  const T = 90000,
    tick = us => Math.round((us * T) / 1e6),
    tracks = [
      {
        kind: 'video',
        codec: meta.v?.codec || vc.codec,
        config: bytes(meta.v?.description),
        color: meta.v?.colorSpace,
        width: size[0],
        height: size[1],
        rate: T,
        chunks: chunks.map(c => ({ data: c.data, key: c.key, t: tick(c.t), d: tick(c.t + (c.d || 1e6 / p.fps)) - tick(c.t) })),
      },
    ];
  let sound = !!tape;
  if (tape) {
    tell(0.95, 'Mixing the sound');
    await breathe();
    try {
      const a = await track(ac, await mix(tape, N / p.fps), job);
      if (a) tracks.push(a);
      else sound = false;
    } catch (e) {
      console.error('[export] sound', e);
      sound = false;
    }
  }
  if (job.stop) return null;
  tell(0.99, 'Writing the file');
  await breathe();
  return { blob: mp4(tracks), sound, codec: vc.codec, frames: N, seconds: N / p.fps };
}
const bytes = d =>
  !d ? null : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
/** AudioBuffer -> a track of encoded sound */
async function track(ac, buf, job) {
  if (!buf) return null;
  const out = [];
  let conf = null,
    bad = null;
  const e = new AudioEncoder({
    output(c, m) {
      if (m?.decoderConfig) conf = m.decoderConfig;
      const data = new Uint8Array(c.byteLength);
      c.copyTo(data);
      out.push({ data, key: true, t: c.timestamp, d: c.duration || 0 });
    },
    error: x => (bad = x),
  });
  e.configure(ac);
  const L = buf.getChannelData(0),
    R = buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0),
    S = 4800;
  for (let i = 0; i < buf.length && !bad && !job.stop; i += S) {
    const n = Math.min(S, buf.length - i),
      d = new Float32Array(n * 2);
    d.set(L.subarray(i, i + n), 0);
    d.set(R.subarray(i, i + n), n);
    const a = new AudioData({
      format: 'f32-planar',
      sampleRate: RATE,
      numberOfFrames: n,
      numberOfChannels: 2,
      timestamp: Math.round((i * 1e6) / RATE),
      data: d,
    });
    e.encode(a);
    a.close();
    if (e.encodeQueueSize > 40) await new Promise(q => setTimeout(q, 4));
  }
  await e.flush();
  e.close();
  if (bad) throw bad;
  if (!out.length) return null;
  const opus = ac.codec === 'opus',
    step = opus ? 960 : 1024,
    t0 = out[0].t;
  return {
    kind: 'audio',
    codec: ac.codec,
    config: bytes(conf?.description),
    channels: 2,
    rate: RATE,
    bitrate: ac.bitrate,
    skip: t0 < 0 ? Math.round((-t0 * RATE) / 1e6) : 0, // what the encoder put in front to get going
    // packets follow each other without a gap, whatever the rounded times say
    chunks: out.map((c, i) => ({ data: c.data, key: true, t: i * step + Math.max(0, Math.round((t0 * RATE) / 1e6)), d: step })),
  };
}
// ------------------------------------------------------------------ the box on the screen
export class ExportBox {
  constructor(ed) {
    this.ed = ed;
    this.open = false;
    this.busy = false;
    this.job = null;
    this.el = el('div', 'edx-box', ed.root);
    askHost();
  }
  key(e) {
    if (e.code === 'Escape') this.job ? this.cancel() : this.hide();
  }
  hide() {
    this.open = false;
    this.el.classList.remove('on');
    this.drop();
  }
  drop() {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
  }
  page(title) {
    this.el.textContent = '';
    this.el.classList.add('on');
    this.open = true;
    const b = el('div', 'edx-in', this.el);
    el('h2', '', b).textContent = title;
    return b;
  }
  show() {
    this.drop();
    const e = this.ed.e,
      b = this.page('Export video'),
      row = (t, opts, val, f) => {
        const d = el('div', 'edx-r', b);
        el('span', '', d).textContent = t;
        seg(d, opts, val, v => {
          f(v);
          tell();
        });
      };
    row(
      'Shape',
      [
        ['wide', 'Wide 16:9'],
        ['tall', 'Tall 9:16'],
        ['square', 'Square'],
      ],
      e.d.shape,
      v => {
        e.d.shape = v;
        e.done();
        this.ed.sync();
      },
    );
    row(
      'Size',
      [
        [720, '720p'],
        [1080, '1080p'],
        [1440, '1440p'],
      ],
      choice.size,
      v => (choice.size = v),
    );
    row(
      'Pictures a second',
      [
        [24, '24'],
        [30, '30'],
        [60, '60'],
      ],
      choice.fps,
      v => (choice.fps = v),
    );
    row(
      'Quality',
      [
        ['small', 'Small file'],
        ['good', 'Good'],
        ['best', 'Best'],
      ],
      choice.quality,
      v => (choice.quality = v),
    );
    row(
      'Sound',
      [
        [true, 'On'],
        [false, 'Off'],
      ],
      choice.sound,
      v => (choice.sound = v),
    );
    const f = el('div', 'edx-f', b),
      info = el('p', 'edx-i', f);
    btn(f, 'Close', () => this.hide(), 'sm');
    const go = btn(f, 'Export', () => this.start(), 'sm hot');
    let turn = 0;
    const tell = async () => {
      const p = plan(e.d.shape, choice),
        k = ++turn,
        v = await videoCodec(p),
        a = await audioCodec();
      if (k !== turn || !this.open || this.busy) return;
      go.disabled = !v;
      go.classList.toggle('off', !v);
      const L = [],
        n = e.clips.length,
        w = e.clips.filter(q => q.look.body).length,
        sl = e.clips.filter(q => q.rate < 1).length,
        some = k => (n === 1 ? '' : k === n ? ' in every clip' : k === 1 ? ' in 1 clip' : ` in ${k} clips`);
      if (w || sl) L.push('With ' + [w && 'bodycam' + some(w), sl && 'slow motion' + some(sl)].filter(Boolean).join(' and ') + '.');
      if (!v)
        L.push(
          typeof VideoEncoder === 'undefined'
            ? 'This browser can not make video files. Chrome or Edge on a computer can. Picture still works here.'
            : 'This browser can not write a video of this size. Try a smaller one.',
        );
      else {
        L.push(`${long(e.length)}, ${p.w} by ${p.h}, about ${mb((e.length * (p.bitrate + (choice.sound && a ? a.bitrate : 0))) / 8)}, MP4.`);
        if (!/^avc/.test(v.codec)) L.push('This browser writes it in a newer format: it plays in browsers and VLC, not in every phone app.');
        if (choice.sound && !a) L.push('This browser can not put sound into a video, so it will be silent.');
      }
      if (inClaude() && host === null) L.push(NOSAVE);
      info.textContent = L.join(' ');
    };
    tell();
  }
  name(ext, extra = '') {
    const ed = this.ed,
      c = ed.e.clips.length === 1 ? ed.e.clips[0] : null,
      who = c && c.cam.mode !== 'free' ? '-' + (ed.rec.ops[c.cam.who]?.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '') : '';
    return `softwall-round-${ed.rec.round}${who}${extra}.${ext}`;
  }
  async start() {
    const ed = this.ed,
      p = plan(ed.e.d.shape, choice),
      back = ed.f.x,
      b = this.page('Making the video'),
      bar = el('div', 'edx-b', b, '<i></i>').firstChild,
      txt = el('p', 'edx-i', b);
    txt.textContent = 'Starting';
    el('p', 'edx-n', b).textContent =
      'Every picture is drawn at full size, so this can take longer than the clip. You can leave this tab in the background.';
    btn(el('div', 'edx-f', b), 'Stop', () => this.cancel(), 'sm');
    const job = (this.job = { stop: false });
    this.busy = true; // engine.js leaves the loop alone, editor.frame too
    ed.root.classList.add('making');
    let out = null,
      err = null;
    try {
      const film = new Film(ed.s, ed.e, ed.lens);
      out = await render(film, p, job, (k, t) => {
        bar.style.transform = `scaleX(${k.toFixed(4)})`;
        txt.textContent = t;
      });
    } catch (e) {
      console.error('[export]', e);
      err = e;
    }
    ed.root.classList.remove('making');
    this.busy = false;
    this.job = null;
    if (this.gone) return;
    G.resize();
    ed.f.id = -1;
    ed.go(back);
    if (err)
      return this.oops(
        err.message === 'no-video'
          ? 'This browser can not write a video of this size. Try a smaller one.'
          : 'The video could not be finished: ' + (err.message || err),
      );
    if (!out) return this.show();
    this.finished(out, p);
  }
  oops(t) {
    const b = this.page('No video');
    el('p', 'edx-i', b).textContent = t;
    const f = el('div', 'edx-f', b);
    btn(f, 'Close', () => this.hide(), 'sm');
    btn(f, 'Try again', () => this.show(), 'sm hot');
  }
  finished(o, p) {
    const b = this.page('Your video is ready'),
      v = el('video', '', b);
    v.controls = true;
    v.loop = true;
    v.playsInline = true;
    v.src = this.url = URL.createObjectURL(o.blob);
    const t = el('p', 'edx-i', b),
      name = this.name('mp4'),
      f = el('div', 'edx-f', b);
    t.textContent = `${long(o.seconds)}, ${p.w} by ${p.h}, ${mb(o.blob.size)}${choice.sound && !o.sound ? ', without sound: this browser could not write it' : ''}.`;
    btn(f, 'Back to the editor', () => this.hide(), 'sm');
    const s = btn(
      f,
      'Save',
      async () => {
        s.disabled = true;
        const r = await save(o.blob, name);
        s.disabled = false;
        t.textContent = r.text;
      },
      'sm hot',
    );
  }
  /** the picture on the screen, at full size */
  async picture() {
    const ed = this.ed,
      r = G.renderer,
      old = r.getPixelRatio(),
      { w, h } = plan(ed.e.d.shape, { ...choice, size: Math.max(1080, choice.size) }),
      fly = ed.fly;
    if (this.busy) return;
    let blob = null;
    try {
      r.setPixelRatio(1);
      r.setSize(w, h, false);
      ed.f.draw(0, null, fly);
      blob = await new Promise(ok => r.domElement.toBlob(ok, 'image/png'));
    } finally {
      r.setPixelRatio(old);
      G.resize();
    }
    if (!blob) return ed.note('The picture could not be made');
    ed.note((await save(blob, this.name('png', '-' + Math.round(ed.s.t)))).text);
  }
  cancel() {
    if (this.job) this.job.stop = true;
  }
  stop() {
    this.gone = true;
    this.cancel();
    this.drop();
  }
}
