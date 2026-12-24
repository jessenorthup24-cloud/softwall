// The way of last resort to a video: the film plays once on the canvas and the browser records it with its sound. Takes as long as the film, and a slow
// device drops pictures, but nearly every browser can do it.
import { G } from '../../core/ctx.js';
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
/** the first kind of file the recorder says it can write, or null */
export const recordable = () => {
  if (typeof MediaRecorder === 'undefined' || !G.renderer?.domElement.captureStream) return null;
  return TYPES.find(t => MediaRecorder.isTypeSupported(t)) || null;
};
/** film, p, job, tell: see render() in export.js. -> the same kind of answer, or null when it was stopped */
export async function record(film, p, job, tell) {
  const r = G.renderer,
    cv = r.domElement,
    type = recordable(),
    old = r.getPixelRatio(),
    len = film.e.length,
    parts = [];
  let snd = null,
    rec = null,
    bad = null,
    n = 0;
  const lost = e => {
    e.preventDefault();
    bad = new Error('graphics-lost');
  };
  try {
    cv.addEventListener('webglcontextlost', lost);
    r.setPixelRatio(1);
    r.setSize(p.w, p.h, false);
    cv.style.objectFit = 'contain';
    film.id = -1;
    film.seek(0, true);
    film.s.advance(0);
    film.draw(0, null);
    const stream = cv.captureStream(p.fps);
    snd = p.sound ? G.audio.live?.() : null;
    if (snd?.track) stream.addTrack(snd.track);
    rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: p.bitrate, audioBitsPerSecond: 160000 });
    rec.ondataavailable = e => e.data?.size && parts.push(e.data);
    rec.onerror = e => (bad = e.error || new Error('recorder'));
    const over = new Promise(ok => (rec.onstop = ok));
    rec.start(1000);
    let t0 = performance.now();
    for (let on = true; on;) {
      await new Promise(q => requestAnimationFrame(q));
      if (job.stop || bad) break;
      const t = performance.now(),
        dt = Math.min(0.1, (t - t0) / 1000);
      t0 = t;
      on = film.advance(dt);
      film.draw(dt, null);
      n++;
      job.at = `live ${film.x.toFixed(1)} of ${len.toFixed(1)} s`;
      tell(Math.min(0.99, film.x / len), `Recording, ${Math.ceil(len - film.x)} seconds to go`);
    }
    if (rec.state !== 'inactive') rec.stop();
    await Promise.race([over, new Promise(q => setTimeout(q, 5000))]);
    if (job.stop) return null;
    if (bad) throw bad;
    if (!parts.length) throw new Error('recorder gave nothing back');
    const kind = type.split(';')[0];
    return {
      blob: new Blob(parts, { type: kind }),
      ext: kind === 'video/mp4' ? 'mp4' : 'webm',
      sound: !!snd?.track,
      codec: type,
      frames: n,
      seconds: len,
    };
  } finally {
    cv.removeEventListener('webglcontextlost', lost);
    if (rec && rec.state !== 'inactive') rec.stop();
    snd?.end();
    r.setPixelRatio(old);
    cv.style.objectFit = '';
  }
}
