// Binary assets ship as base64 inside .json (tools/pack.py), because .json loads for every viewer and .bin does not.
const T = new Uint8Array(128);
'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => {
  T[c.charCodeAt(0)] = i;
});
export async function loadPacked(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('asset ' + url + ' ' + r.status);
  const s = (await r.json())[0],
    n = s.length,
    pad = s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0,
    out = new Uint8Array((n / 4) * 3 - pad);
  for (let i = 0, j = 0; i < n; i += 4) {
    const v = (T[s.charCodeAt(i)] << 18) | (T[s.charCodeAt(i + 1)] << 12) | (T[s.charCodeAt(i + 2)] << 6) | T[s.charCodeAt(i + 3)];
    out[j++] = v >> 16;
    out[j++] = v >> 8;
    out[j++] = v;
  }
  return out.buffer;
}
