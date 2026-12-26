#!/usr/bin/env node
// Writes the list of files that sw.js keeps for offline play, and the version, into sw.js.
//
//   node tools/build-sw.mjs           after every change to the game, before it is uploaded
//   node tools/build-sw.mjs --check   changes nothing; fails when the list is out of date or a file is missing
//
// The version is a hash over all files, so it changes exactly when the game does. No dependencies, needs Node 18 or newer.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'),
  SW = join(ROOT, 'sw.js'),
  check = process.argv.includes('--check'),
  hash = (b, n) => createHash('sha256').update(b).digest('hex').slice(0, n);
// everything the game loads lives in these places. Store pictures are only for the install prompt, which is never offline
const SKIP = /(^|\/)(\.|shot-)|_full[._]|\.(md|map|psd|txt)$/i, // _full: large pictures of guns, fetched when they can be, the lite ones do without
  found = ['index.html', 'manifest.webmanifest'];
for (const d of ['src', 'assets', 'vendor', 'icons'])
  (function walk(p) {
    for (const e of readdirSync(join(ROOT, p), { withFileTypes: true })) {
      const q = posix.join(p, e.name);
      if (SKIP.test(q)) continue;
      e.isDirectory() ? walk(q) : found.push(q);
    }
  })(d);
found.sort();
const files = found.map(p => {
    const b = readFileSync(join(ROOT, p));
    return [p, hash(b, 16), b.length];
  }),
  have = new Set(found),
  problems = [];
// every file named in the code has to be on the list: imports, new URL(..., import.meta.url), CSS urls, page and manifest links
const need = (from, ref) => {
  if (/^([a-z]+:|#|\/\/|data:)/i.test(ref) || ref.includes('${')) return;
  const p = relative(ROOT, join(ROOT, dirname(from), ref.split(/[?#]/)[0]))
    .split(sep)
    .join('/');
  if (!p || p === 'sw.js' || p.endsWith('/') || SKIP.test(p)) {
    if (/shot-/.test(p) && !existsSync(join(ROOT, p))) problems.push(`${from} names ${p}, which does not exist`);
    return;
  }
  if (!have.has(p) && !(existsSync(join(ROOT, p)) && !/\.\w+$/.test(p))) problems.push(`${from} names ${p}, which is not on the list`);
};
for (const p of found) {
  if (!/\.(js|css|html|webmanifest)$/.test(p) || p.startsWith('vendor/')) continue;
  const t = readFileSync(join(ROOT, p), 'utf8');
  if (p.endsWith('.js')) {
    for (const m of t.matchAll(/(?:from|import|import\()\s*['"](\.[^'"]+)['"]/g)) need(p, m[1]);
    for (const m of t.matchAll(/new URL\(\s*['"]([^'"]+\.\w+)['"]\s*,\s*import\.meta\.url/g)) need(p, m[1]);
  } else if (p.endsWith('.css')) for (const m of t.matchAll(/(?:@import\s+)?url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) need(p, m[1]);
  else if (p.endsWith('.html')) for (const m of t.matchAll(/(?:href|src)="([^"]+)"/g)) need(p, m[1]);
  else for (const m of t.matchAll(/"src":\s*"([^"]+)"/g)) need(p, m[1]);
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
const src = readFileSync(SW, 'utf8'),
  a = src.indexOf('//<list>\n'),
  b = src.indexOf('//</list>');
if (a < 0 || b < a) throw new Error('sw.js has lost its <list> marks');
const rest = src.slice(0, a) + src.slice(b),
  version = hash(files.map(f => f[0] + f[1]).join('\n') + rest, 10),
  out = src.slice(0, a) + `//<list>\nconst VERSION = '${version}';\nconst FILES = ${JSON.stringify(files)};\n` + src.slice(b),
  mb = (files.reduce((n, f) => n + f[2], 0) / 1e6).toFixed(1);
if (check) {
  if (out !== src) {
    console.error('sw.js is out of date. Run: node tools/build-sw.mjs');
    process.exit(1);
  }
  console.log(`sw.js is up to date: ${files.length} files, ${mb} MB, version ${version}`);
} else {
  if (out !== src) writeFileSync(SW, out);
  console.log(`${out === src ? 'No change' : 'Wrote sw.js'}: ${files.length} files, ${mb} MB, version ${version}`);
}
