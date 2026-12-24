#!/usr/bin/env node
// Works out the light of the maps before anybody plays, so that a map starts faster: writes assets/<map>/light.bin.json.
//
//   node tools/bake.mjs [house|works]   after a change to walls, lamps, sky or surfaces of a map. Without a name: all of them
//   node tools/bake.mjs --check         changes nothing; fails when a file is out of date
//
// An out of date file does no harm, the game then works the light out itself while it loads. Needs Node 20 or newer, no dependencies.
import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'),
  url = p => pathToFileURL(join(ROOT, p)).href,
  src = p => import(url('src/' + p)),
  json = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `const R=${JSON.stringify(url('') + '/')};export async function resolve(s,c,n){return s==='three'?{url:R+'vendor/three.js',format:'module',shortCircuit:true}:n(s,c)}
export async function load(u,c,n){return n(u,u.startsWith(R)?{...c,format:'module'}:c)}`,
    ),
);
globalThis.location = { href: 'http://x/', search: '', hash: '' };
globalThis.addEventListener ||= () => {};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { light } = await src('house/light.js'),
  { averages } = await src('house/textures.js'),
  { setLayers } = await src('house/layers.js'),
  { applyMood } = await src('house/exterior.js'),
  { MAPS } = await src('maps/index.js'),
  args = process.argv.slice(2),
  check = args.includes('--check'),
  only = args.filter(a => !a.startsWith('--'));
let old = 0;
for (const m of MAPS) {
  if (only.length && !only.includes(m.id)) continue;
  const pack = (await m.load()).default,
    out = `assets/${m.id}/light.bin.json`;
  if (!pack.light.baked) {
    console.log(`${m.id}: is not baked`);
    continue;
  }
  setLayers(pack.look);
  averages(pack.look, { house: json('assets/house/surf.json'), ...(pack.look && { [pack.look.dir]: json(`assets/${pack.look.dir}/surf.json`) }) });
  applyMood(pack.mood);
  let was = null;
  try {
    was = Buffer.from(json(out)[0], 'base64');
  } catch {}
  light.init(pack.layout, pack.light, was);
  if (light.baked) {
    console.log(`${m.id}: up to date`);
    continue;
  }
  old++;
  if (check) {
    console.log(`${m.id}: out of date`);
    continue;
  }
  const b = Buffer.from(light.bake());
  writeFileSync(join(ROOT, out), JSON.stringify([b.toString('base64')]));
  console.log(`${m.id}: ${light.cells.join(' x ')} cells worked out in ${(light.ms / 1000).toFixed(1)} s, ${(b.length / 1e3).toFixed(0)} KB`);
}
if (check && old) process.exit(1);
