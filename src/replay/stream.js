// Compact, reversible change log. Every tick stores what changed as XOR against the tick before, so the same bytes step forwards and backwards.
export class Log {
  constructor(bytes = 1 << 18) {
    this.d = new Uint8Array(bytes);
    this.n = 0;
    this.at = new Uint32Array(2048); // start of each tick
    this.ticks = 0;
  }
  room(k) {
    if (this.n + k <= this.d.length) return;
    const d = new Uint8Array(Math.max(this.n + k, Math.ceil(this.d.length * 1.6)));
    d.set(this.d);
    this.d = d;
  }
  begin() {
    if (this.ticks + 2 > this.at.length) {
      const a = new Uint32Array(this.at.length * 2);
      a.set(this.at);
      this.at = a;
    }
    this.at[this.ticks++] = this.n;
  }
  end() {
    this.room(1);
    this.d[this.n++] = 0;
    this.at[this.ticks] = this.n;
  }
  byte(v) {
    this.d[this.n++] = v;
  }
  num(v) {
    while (v > 127) {
      this.d[this.n++] = (v & 127) | 128;
      v >>>= 7;
    }
    this.d[this.n++] = v;
  }
  trim() {
    this.d = this.d.slice(0, this.n);
    this.at = this.at.slice(0, this.ticks + 1);
  }
  get bytes() {
    return this.d.length + this.at.byteLength;
  }
}
// changed 32-bit words of live (L) against the last known state (S). S catches up. Returns true when something was written
export function diffWords(log, code, L, S, from = 0, to = L.length) {
  let open = false,
    prev = from;
  const LB = new Uint8Array(L.buffer, L.byteOffset),
    SB = new Uint8Array(S.buffer, S.byteOffset);
  for (let i = from; i < to; i++) {
    if (L[i] === S[i]) continue;
    let e = i + 1;
    while (e < to && (L[e] !== S[e] || (e + 1 < to && L[e + 1] !== S[e + 1]))) e++;
    log.room((e - i) * 4 + 20);
    if (!open) {
      open = true;
      log.byte(code);
      log.num(from);
    }
    log.num(e - i);
    log.num(i - prev);
    const D = log.d;
    let n = log.n;
    for (let b = i * 4, z = e * 4; b < z; b++) {
      D[n++] = LB[b] ^ SB[b];
      SB[b] = LB[b];
    }
    log.n = n;
    prev = i = e;
  }
  if (open) {
    log.room(1);
    log.byte(0);
  }
  return open;
}
const rd = { o: 0 };
export const reader = rd;
export function readNum(D) {
  let v = 0,
    s = 0,
    b;
  do {
    b = D[rd.o++];
    v |= (b & 127) << s;
    s += 7;
  } while (b > 127);
  return v >>> 0;
}
export function applyWords(D, SB) {
  let p = readNum(D);
  for (;;) {
    const len = readNum(D);
    if (!len) return;
    p += readNum(D);
    let o = rd.o;
    for (let b = p * 4, z = b + len * 4; b < z; b++) SB[b] ^= D[o++];
    rd.o = o;
    p += len;
  }
}
/* two-channel texel rectangle of the damage atlas, one channel after the other, run-length coded: 00 zeros, 01 one value repeated, 10 literal bytes.
   Returns false (and writes nothing) when the rectangle did not change. */
const line = new Uint8Array(1 << 17);
export function diffRect(log, code, id, x0, y0, L, S, off, stride, w, h) {
  let any = false;
  for (let y = 0; y < h && !any; y++)
    for (let i = off + y * stride, e = i + w * 2; i < e; i++)
      if (L[i] !== S[i]) {
        any = true;
        break;
      }
  if (!any) return false;
  log.room(w * h * 2 + 64 + ((w * h) >> 4));
  log.byte(code);
  log.num(id);
  log.num(x0);
  log.num(y0);
  log.num(w);
  log.num(h);
  const N = w * h;
  for (let c = 0; c < 2; c++) {
    let k = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0, i = off + y * stride + c; x < w; x++, i += 2) {
        line[k++] = L[i] ^ S[i];
        S[i] = L[i];
      }
    for (let i = 0; i < N;) {
      const v = line[i];
      let e = i + 1;
      while (e < N && line[e] === v) e++;
      if (v === 0 || e - i > 3) {
        log.room(e - i + 16);
        token(log, v === 0 ? 0 : 1, e - i);
        if (v) log.byte(v);
        i = e;
        continue;
      }
      // literal until the next worthwhile run
      let q = e;
      while (q < N) {
        let r = q + 1;
        while (r < N && line[r] === line[q] && r - q < 4) r++;
        if (r - q > 3 || (line[q] === 0 && r - q > 2)) break;
        q = r;
      }
      log.room(q - i + 16);
      token(log, 2, q - i);
      log.d.set(line.subarray(i, q), log.n);
      log.n += q - i;
      i = q;
    }
  }
  return true;
}
function token(log, t, len) {
  if (len < 63) log.byte((t << 6) | len);
  else {
    log.byte((t << 6) | 63);
    log.num(len);
  }
}
export function applyRect(D, S, off, stride, w, h) {
  const N = w * h;
  for (let c = 0; c < 2; c++) {
    let i = 0,
      x = 0,
      p = off + c,
      row = off + c;
    while (i < N) {
      const b = D[rd.o++],
        t = b >> 6;
      let len = b & 63;
      if (len === 63) len = readNum(D);
      i += len;
      if (t === 0) {
        x += len;
        if (x >= w) {
          const r = (x / w) | 0;
          row += r * stride;
          x -= r * w;
        }
        p = row + x * 2;
      } else {
        const v = t === 1 ? D[rd.o++] : 0;
        for (let k = 0; k < len; k++) {
          S[p] ^= t === 1 ? v : D[rd.o++];
          p += 2;
          if (++x === w) {
            x = 0;
            row += stride;
            p = row;
          }
        }
      }
    }
  }
}
// unit quaternion in three int16 (largest component dropped, its index in the two low bits)
const K = 23168;
export function packQ(o, i, q) {
  const a = Math.abs(q.x),
    b = Math.abs(q.y),
    c = Math.abs(q.z),
    d = Math.abs(q.w);
  let m = 0,
    u = q.y,
    v = q.z,
    w = q.w,
    s = q.x;
  if (!(a >= b && a >= c && a >= d)) {
    u = q.x;
    if (b >= c && b >= d) {
      m = 1;
      s = q.y;
    } else {
      v = q.y;
      if (c >= d) {
        m = 2;
        s = q.z;
      } else {
        m = 3;
        w = q.z;
        s = q.w;
      }
    }
  }
  const k = s < 0 ? -K * 2 : K * 2;
  o[i] = (clamp15(u * k) & ~1) | (m & 1);
  o[i + 1] = (clamp15(v * k) & ~1) | (m >> 1);
  o[i + 2] = clamp15(w * k);
}
const clamp15 = x => (x > 32766 ? 32766 : x < -32766 ? -32766 : Math.round(x));
export function unpackQ(o, i, q) {
  const m = (o[i] & 1) | ((o[i + 1] & 1) << 1),
    u = (o[i] & ~1) / (K * 2),
    v = (o[i + 1] & ~1) / (K * 2),
    w = o[i + 2] / (K * 2),
    s = Math.sqrt(Math.max(0, 1 - u * u - v * v - w * w));
  if (m === 0) q.set(s, u, v, w);
  else if (m === 1) q.set(u, s, v, w);
  else if (m === 2) q.set(u, v, s, w);
  else q.set(u, v, w, s);
  return q;
}
