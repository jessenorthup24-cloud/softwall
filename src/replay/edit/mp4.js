// Writes an MP4 file from encoded pictures and sound. One moov in front, so that a player can start before it has all of it.
const enc = new TextEncoder(),
  u16 = x => [(x >> 8) & 255, x & 255],
  u32 = x => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255],
  u64 = x => [...u32(Math.floor(x / 4294967296)), ...u32(x >>> 0)],
  str = s => [...enc.encode(s)],
  zero = n => new Array(n).fill(0);
function box(type, ...parts) {
  let n = 8;
  for (const p of parts) n += p.length;
  const o = new Uint8Array(n);
  o.set(u32(n), 0);
  o.set(str(type), 4);
  let at = 8;
  for (const p of parts) {
    o.set(p, at);
    at += p.length;
  }
  return o;
}
const full = (type, v, flags, ...parts) => box(type, [v, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255], ...parts);
// tables with many rows, without building one array per row
function table(rows, width, f) {
  const o = new Uint8Array(rows * width * 4),
    d = new DataView(o.buffer);
  for (let i = 0; i < rows; i++) f(i).forEach((v, j) => d.setUint32((i * width + j) * 4, v >>> 0));
  return o;
}
// equal neighbours -> [count, value]
function runs(L) {
  const r = [];
  for (const v of L) r.length && r[r.length - 1][1] === v ? r[r.length - 1][0]++ : r.push([1, v]);
  return r;
}
const MATRIX = [65536, 0, 0, 0, 65536, 0, 0, 0, 1073741824].flatMap(u32),
  desc = (tag, ...b) => {
    const p = b.flat();
    return [tag, 0x80 | ((p.length >> 21) & 127), 0x80 | ((p.length >> 14) & 127), 0x80 | ((p.length >> 7) & 127), p.length & 127, ...p];
  };
function entry(t) {
  const conf = t.config ? new Uint8Array(t.config) : null;
  if (t.kind === 'video') {
    const head = [
        ...zero(6),
        ...u16(1),
        ...zero(16),
        ...u16(t.width),
        ...u16(t.height),
        ...u32(0x480000),
        ...u32(0x480000),
        ...zero(4),
        ...u16(1),
        ...zero(32),
        ...u16(24),
        255,
        255,
      ],
      q = t.color || {},
      P = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 }[q.primaries] || 1,
      T = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13 }[q.transfer] || 1,
      C = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 }[q.matrix] ?? 1,
      colr = box('colr', str('nclx'), u16(P), u16(T), u16(C), [q.fullRange ? 128 : 0]);
    if (/^avc/.test(t.codec)) return box('avc1', head, box('avcC', conf), colr);
    if (/^vp09/.test(t.codec)) {
      const [, p, l, d] = t.codec.split('.').map(Number);
      return box('vp09', head, full('vpcC', 1, 0, [p, l, (d << 4) | (1 << 1) | (q.fullRange ? 1 : 0), P, T, C, 0, 0]), colr);
    }
    if (/^av01/.test(t.codec)) return box('av01', head, box('av1C', conf), colr);
    throw new Error('no box for ' + t.codec);
  }
  const head = [...zero(6), ...u16(1), ...zero(8), ...u16(t.channels), ...u16(16), ...zero(4), ...u16(t.rate), 0, 0];
  if (/opus/i.test(t.codec)) {
    // OpusHead is little endian, dOps is not
    let skip = 312,
      rate = t.rate;
    if (conf && conf.length >= 19) {
      const d = new DataView(conf.buffer, conf.byteOffset);
      skip = d.getUint16(10, true);
      rate = d.getUint32(12, true);
    }
    return box('Opus', head, box('dOps', [0, t.channels], u16(skip), u32(rate), u16(0), [0]));
  }
  const asc = conf ? [...conf] : [0x11, 0x90]; // AAC-LC, 48 kHz, stereo
  return box(
    'mp4a',
    head,
    full(
      'esds',
      0,
      0,
      desc(3, u16(2), [0], desc(4, [0x40, 0x15, 0, 0, 0], u32(t.bitrate || 192000), u32(t.bitrate || 192000), desc(5, asc)), desc(6, [2])),
    ),
  );
}
/** tracks: [{kind:'video', codec, config, width, height, rate (ticks per second), chunks:[{data, key, t, d}]}, {kind:'audio', codec, config, channels,
    rate, chunks}] with t and d in ticks. skip: ticks of an audio track to leave out in front (what the encoder needs to get going). -> Blob */
export function mp4(tracks) {
  const MS = 1000;
  tracks = tracks.filter(t => t.chunks.length);
  for (const t of tracks) {
    // decode order is the order they came in; the times on the decode side only ever go up
    const L = t.chunks,
      pts = L.map(c => c.t),
      dts = [...pts].sort((a, b) => a - b);
    t.dts = dts;
    t.off = pts.map((p, i) => p - dts[i]);
    t.deltas = dts.map((d, i) => (i + 1 < dts.length ? dts[i + 1] - d : Math.max(1, L[i].d || 1)));
    t.total = t.deltas.reduce((a, b) => a + b, 0);
    // one second of each track at a time in the file
    t.groups = [];
    let g = null;
    L.forEach((c, i) => {
      const s = Math.floor(dts[i] / t.rate);
      if (!g || g.s !== s) t.groups.push((g = { s, i, n: 0, bytes: 0, at: 0 }));
      g.n++;
      g.bytes += c.data.byteLength;
    });
  }
  const order = tracks.flatMap(t => t.groups.map(g => ({ t, g }))).sort((a, b) => a.g.s - b.g.s || (a.t.kind === 'video' ? -1 : 1)),
    size = order.reduce((n, o) => n + o.g.bytes, 0),
    ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41')),
    now = Math.floor(Date.now() / 1000) + 2082844800,
    big = size > 0xfffffff0;
  const moov = base => {
    let at = base;
    for (const { g } of order) {
      g.at = at;
      at += g.bytes;
    }
    const far = at > 0xffffffff,
      length = t => Math.round(((t.total - (t.skip || 0)) / t.rate) * MS),
      dur = Math.max(...tracks.map(length));
    return box(
      'moov',
      full('mvhd', 0, 0, u32(now), u32(now), u32(MS), u32(dur), u32(65536), u16(256), zero(10), MATRIX, zero(24), u32(tracks.length + 1)),
      ...tracks.map((t, n) => {
        const v = t.kind === 'video',
          L = t.chunks,
          st = runs(t.deltas),
          co = t.off.some(x => x) ? runs(t.off) : null,
          keys = v ? L.map((c, i) => (c.key ? i + 1 : 0)).filter(Boolean) : [],
          ch = runs(t.groups.map(g => g.n)),
          sc = [];
        let k = 1;
        for (const [c, x] of ch) {
          sc.push([k, x, 1]);
          k += c;
        }
        const stbl = box(
          'stbl',
          full('stsd', 0, 0, u32(1), entry(t)),
          full(
            'stts',
            0,
            0,
            u32(st.length),
            table(st.length, 2, i => st[i]),
          ),
          ...(co
            ? [
                full(
                  'ctts',
                  1,
                  0,
                  u32(co.length),
                  table(co.length, 2, i => co[i]),
                ),
              ]
            : []),
          ...(v && keys.length < L.length
            ? [
                full(
                  'stss',
                  0,
                  0,
                  u32(keys.length),
                  table(keys.length, 1, i => [keys[i]]),
                ),
              ]
            : []),
          full(
            'stsc',
            0,
            0,
            u32(sc.length),
            table(sc.length, 3, i => sc[i]),
          ),
          full(
            'stsz',
            0,
            0,
            u32(0),
            u32(L.length),
            table(L.length, 1, i => [L[i].data.byteLength]),
          ),
          far
            ? full(
                'co64',
                0,
                0,
                u32(t.groups.length),
                table(t.groups.length, 2, i => [Math.floor(t.groups[i].at / 4294967296), t.groups[i].at >>> 0]),
              )
            : full(
                'stco',
                0,
                0,
                u32(t.groups.length),
                table(t.groups.length, 1, i => [t.groups[i].at]),
              ),
        );
        return box(
          'trak',
          full(
            'tkhd',
            0,
            3,
            u32(now),
            u32(now),
            u32(n + 1),
            u32(0),
            u32(length(t)),
            zero(8),
            u16(0),
            u16(0),
            u16(v ? 0 : 256),
            u16(0),
            MATRIX,
            u32(v ? t.width * 65536 : 0),
            u32(v ? t.height * 65536 : 0),
          ),
          ...(t.skip ? [box('edts', full('elst', 0, 0, u32(1), u32(length(t)), u32(t.skip), u16(1), u16(0)))] : []),
          box(
            'mdia',
            full('mdhd', 0, 0, u32(now), u32(now), u32(t.rate), u32(t.total), u16(0x55c4), u16(0)),
            full('hdlr', 0, 0, u32(0), str(v ? 'vide' : 'soun'), zero(12), str(v ? 'Video' : 'Sound'), [0]),
            box(
              'minf',
              v ? full('vmhd', 0, 1, zero(8)) : full('smhd', 0, 0, zero(4)),
              box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
              stbl,
            ),
          ),
        );
      }),
    );
  };
  const head = big ? 16 : 8,
    m = moov(0).length, // sizes do not depend on the offsets, unless the file is past 4 GB
    M = moov(ftyp.length + m + head),
    parts = [ftyp, M, big ? new Uint8Array([...u32(1), ...str('mdat'), ...u64(size + 16)]) : new Uint8Array([...u32(size + 8), ...str('mdat')])];
  for (const { t, g } of order) for (let i = g.i; i < g.i + g.n; i++) parts.push(t.chunks[i].data);
  return new Blob(parts, { type: 'video/mp4' });
}
