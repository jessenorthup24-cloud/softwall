// Softwall offline. The two lines between the marks are written by tools/build-sw.mjs; everything else is by hand.
// One cache per version, filled completely and checked by content hash before it is ever used. A page therefore gets all files of one version or
// none, whatever happens on the way. Files that did not change are taken over from the previous version instead of being loaded again.
//<list>
const VERSION = '853c8e3fbc';
const FILES = [["assets/guns/ak.bin.json","f734e72a4c15ea16",579844],["assets/guns/ak.png","474d6556cab42c09",76833],["assets/guns/ak_icons.png","12dead264d950b2f",31779],["assets/guns/amr.bin.json","927ec39d5e596415",527484],["assets/guns/amr.png","edb733c94fff7ca2",64947],["assets/guns/amr_icons.png","e0a3ae7416317487",45576],["assets/guns/ar.bin.json","85fc0027e70ca232",510064],["assets/guns/ar.png","8bea711ca7c8c900",67249],["assets/guns/ar_icons.png","8891ac929661e965",31590],["assets/guns/br.bin.json","fc7b94363e2a7cd6",728636],["assets/guns/br.png","214f9ea4c41e440b",58701],["assets/guns/br_icons.png","ba7b7a209d3766fd",37023],["assets/guns/breakaction.bin.json","b30100fd05640856",243300],["assets/guns/breakaction.png","0f980f4b8ecc493b",72925],["assets/guns/breakaction_icons.png","cd5b8772907416b1",19172],["assets/guns/bullpup.bin.json","30139eb3fc436c2f",542148],["assets/guns/bullpup.png","8e118216e6de21f0",75094],["assets/guns/bullpup_icons.png","39579b76a9a4d75e",31585],["assets/guns/common.bin.json","85cd253d7e41d8b4",694592],["assets/guns/lever.bin.json","44e564adbd40fc2f",385356],["assets/guns/lever.png","e1325c23a8fc1109",60022],["assets/guns/lever_icons.png","ad23e348f1d6642d",24465],["assets/guns/lmg.bin.json","7d55de14b63aea3f",621340],["assets/guns/lmg.png","f0ec8bc7cd7a7597",60280],["assets/guns/lmg_icons.png","2cb89ba6794bc8af",34679],["assets/guns/manifest.json","24f943c931ee322c",212207],["assets/guns/pdw.bin.json","f1b4e7d1134993fb",304684],["assets/guns/pdw.png","81c5ae169f75bab4",54476],["assets/guns/pdw_icons.png","1606f36a391bb8ad",24986],["assets/guns/pistol.bin.json","6cd1fd0f031a5b87",345900],["assets/guns/pistol.png","4cef75b97a9990e1",44337],["assets/guns/pistol_icons.png","cbf278d1cd407b10",14316],["assets/guns/pump.bin.json","f66b3267db0630ba",521524],["assets/guns/pump.png","0729f900e3d35a25",61307],["assets/guns/pump_icons.png","274fad80d7f30493",23211],["assets/guns/revolver.bin.json","3213ba8e46120ad9",412740],["assets/guns/revolver.png","d5e5a0161dd852fb",42779],["assets/guns/revolver_icons.png","92d4e1399774f83c",8428],["assets/guns/smg.bin.json","da331e3885da22c8",579328],["assets/guns/smg.png","f48233dcda569c29",68925],["assets/guns/smg_icons.png","f7e030e1d8a83ac3",24940],["assets/guns/sniper.bin.json","0f0869161e678821",549692],["assets/guns/sniper.png","9eceaa1aa87d21db",89397],["assets/guns/sniper_icons.png","897c29a797c563b6",36099],["assets/house/light.bin.json","7dfaec4c964f0384",229644],["assets/house/sky.png","01fcc429ce4f5b4e",36885],["assets/house/tex.png","6718032a2c5bf39c",292517],["assets/pickups/pickups.json","1fd275ee27b9df9c",183409],["assets/pickups/pickups.png","19b93ad3a9d649ad",26971],["icons/apple-touch-icon.png","33dd00ce8da9b401",12498],["icons/favicon-32.png","55fa0926cb37ab09",2492],["icons/favicon-48.png","ca15ef0b05afa067",4853],["icons/icon-192.png","ad1c465e6b9a25e0",13766],["icons/icon-512.png","bdf5e1fc16ad2b31",21862],["icons/maskable-192.png","c47b703b983f26d8",14053],["icons/maskable-512.png","4da80046b91e2ccd",22345],["icons/mono-512.png","69bfb8248de6047f",7719],["index.html","40f0c68a320d5b86",7836],["manifest.webmanifest","7dcec241e88a20fc",1695],["src/arsenal/assets.js","1e4881d1325b45f7",3217],["src/arsenal/build.js","0f8e36e93810613c",18821],["src/arsenal/clips.js","cee6164a76167551",22251],["src/arsenal/data.js","4d8e5bf91f119f5d",23020],["src/arsenal/gun.js","6cf40098172fbaf6",67040],["src/arsenal/hands.js","aad5e3883bffd18d",32209],["src/arsenal/index.js","6cf2c34ac8339fcb",953],["src/arsenal/preview.js","fb55c51ae0da91d8",9330],["src/arsenal/rules.js","90d36db02b7e5646",20847],["src/arsenal/tools2h.js","2278f1d6c42aca76",15739],["src/arsenal/vfx.js","5d5243884aaded04",17420],["src/audio/index.js","03fc84c4cb40f6bb",30120],["src/audio/synth.js","c4cb9ae1a3c5f810",55506],["src/brief/brief.css","7642e054c5c0fa0e",7137],["src/brief/edge.js","4d95a1bb56f1b383",3173],["src/brief/field.js","e0dc29937c5ca342",9880],["src/brief/index.js","8a9244ff9e6e6e84",8728],["src/brief/report.js","ce4734d1ba5a49ba",21991],["src/brief/voice.js","0d76febf06614b38",1566],["src/cams/cams.css","2fec4ad4429de479",1527],["src/cams/index.js","e4e79921492c1189",16543],["src/core/ballistics.js","fe0de6ada132457b",2609],["src/core/bin.js","31232ccd90e21503",829],["src/core/ctx.js","a4f40d8a9da79ab2",1889],["src/core/engine.js","709187485ffe7235",4212],["src/core/lights.js","8a9cd0a9b2ccec92",1506],["src/core/main.js","046eabb5bc327cb0",4308],["src/core/materials.js","bda34c25223ae815",9603],["src/core/quality.js","d6cba257d169fa52",2032],["src/core/shadow.js","88c2b09eda620066",2862],["src/core/stubs.js","455521496efcc566",2309],["src/destruct/index.js","625a6cf1ef1bba6b",119785],["src/destruct/mask.js","e449346ae3b05c78",11090],["src/destruct/panels.js","8bfc82df22b027c3",18244],["src/destruct/parts.js","09d2e7fb29dfb0d6",20427],["src/destruct/query.js","7ffd65e3696c0b76",38806],["src/destruct/skins.js","5cab5f996b7f4cd4",10462],["src/fx/beams.js","6cf5f29f41002892",7141],["src/fx/blood.js","eb6240d0568d85c5",23602],["src/fx/bodies.js","3f22cbe723d3ac97",12863],["src/fx/boxes.js","1bf862861c0b1669",3843],["src/fx/fx.js","7ab902620aa1f4d8",41802],["src/fx/screen.js","1c4078560ff8038b",4772],["src/fx/sprites.js","4667f47655f05235",15011],["src/game/boxkit.js","709404674de1a867",6854],["src/game/downed-hud.js","92040e1e74020371",4866],["src/game/downed.css","b53672959803d7e9",3334],["src/game/downed.js","63f9ae0784d8431f",20328],["src/game/gadgets.js","d648eb6d3892c90e",34730],["src/game/match.js","9d4f362d5d4d222a",15287],["src/game/pickups.js","599c9f91d6fc2684",8879],["src/game/player.js","c6a71e004788725a",17127],["src/house/exterior.js","cf179de8ef2a35c8",40733],["src/house/index.js","32853d4c867f9e89",1721],["src/house/layers.js","0e9b019231a47b0e",9479],["src/house/layout.js","6cd27d238911b710",20970],["src/house/light.js","89278b29972d27d2",22457],["src/house/mood.js","4acb16a119896b97",488],["src/house/overlay.js","80c9cf6cb254d997",11477],["src/house/props.js","cef341aede91e81a",113636],["src/house/textures.js","f7cefeda40a81547",2790],["src/house/yard.js","3343cfd9e571e3b0",24832],["src/ops/ai.js","be56a909ecfc6514",118561],["src/ops/build.js","e604e3b724dc6c1c",10423],["src/ops/drone.js","2fd2518429a0d870",5071],["src/ops/index.js","c4db0b7889ec5fdc",383],["src/ops/know.js","055e9e83dad800ef",8675],["src/ops/looks.js","e012a55bc4791a5c",5974],["src/ops/lowpose.js","1837c032e14f4250",7389],["src/ops/model.js","754a77307482f818",48192],["src/ops/nav.js","6b3b09e42a912ee1",38403],["src/ops/ops.js","1a60b1f89226110b",36315],["src/ops/paint.js","693cb1cf4f47048d",8170],["src/ops/posts.js","480a85cb96117683",12605],["src/ops/rig.js","73e2e5339481befd",37633],["src/ops/skeleton.js","0b149b59cdb52451",855],["src/pwa/index.js","a618a79f2f493fdb",9208],["src/pwa/pwa.css","6b0572a79182d2b1",1102],["src/replay/actors.js","69aa54a7d776ebbe",13589],["src/replay/index.js","08f23d5c1ac59cb1",7183],["src/replay/killcam.js","398ea1a27e5e1308",5107],["src/replay/recorder.js","0adcd1d0f6daa07f",13570],["src/replay/replay.css","2fb6fe05723ebd77",7967],["src/replay/stage.js","782c36da16d4cb97",13147],["src/replay/stream.js","faf0d68579751bab",6291],["src/replay/viewer.js","add68270a1a1cf86",18289],["src/replay/world.js","3d9d57821b3e956c",29043],["src/squad/context.js","2bfd556c7deec524",9137],["src/squad/follow.js","ede2bbf079b9359f",9124],["src/squad/geo.js","18cbca4038ad0853",9044],["src/squad/index.js","051744a12ee68fad",16626],["src/squad/orders.js","78c6234bdcddf4f0",59018],["src/squad/wheel.css","f47fe2bca8b6337f",3604],["src/squad/wheel.js","a1b796c303bb17ff",29836],["src/ui/art.js","9e599953e1d0bdb6",9557],["src/ui/career.js","13c39dfef4ebc770",2096],["src/ui/coach.js","c1f72a571729df87",5633],["src/ui/feel.css","bd50a48f308e4dd1",2237],["src/ui/fonts.css","8575c89fb6157274",48250],["src/ui/gunsmith.js","d1ecbb1091c1f955",24090],["src/ui/gyro.js","88305edba078cbdd",13057],["src/ui/gyropanel.js","64b09247bcfee5f6",2082],["src/ui/hud.js","a3b86b37ad680593",41340],["src/ui/icons.js","72cbcda38ddba90b",18481],["src/ui/index.js","e553578124dd0ca7",2555],["src/ui/input.js","9dde1b692aa077ba",38864],["src/ui/loadouts.js","47165ef7a1eb996b",2779],["src/ui/logo.js","8f016499cd0a2ca4",3602],["src/ui/menu.js","2fc349f6398b49eb",43787],["src/ui/plan.js","91e9f047f01a468c",8156],["src/ui/settings.js","53ef35e312895256",3969],["src/ui/stage.js","4f360f4966337ea5",5081],["src/ui/ui.css","3bb29780399c9e1d",48428],["vendor/three.js","0fe69060c138cd97",766669]];
//</list>
const SCOPE = new URL('./', self.location).href, // works in any folder
  MINE = 'softwall|' + new URL(SCOPE).pathname + '|',
  CACHE = MINE + VERSION,
  LANES = 4,
  known = new Map(FILES.map(([path, hash, size]) => [new URL(path, SCOPE).pathname, { path, hash, size }])),
  ROOT = new URL(SCOPE).pathname,
  TOTAL = FILES.reduce((n, f) => n + f[2], 0);
const tell = async m => {
  for (const c of await self.clients.matchAll({ includeUncontrolled: true, type: 'window' }))
    if (c.url.startsWith(SCOPE)) c.postMessage({ softwall: 1, version: VERSION, ...m });
};
const sha = async buf =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))]
    .slice(0, 8)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
const wait = ms => new Promise(r => setTimeout(r, ms));
// a clean copy: no redirect flag, no transfer encoding, our hash as proof
const pack = (buf, type, hash) =>
  new Response(buf, { headers: { 'Content-Type': type, 'Content-Length': String(buf.byteLength), 'X-Hash': hash, 'Accept-Ranges': 'bytes' } });
async function load(f) {
  for (let n = 0; ; n++) {
    try {
      // the second time around past every cache in between, in case one still holds the old file
      const r = await fetch(new URL(f.path, SCOPE), { cache: n ? 'reload' : 'no-cache', credentials: 'same-origin' });
      if (!r.ok) throw new Error(r.status + ' ' + f.path);
      const buf = await r.arrayBuffer(),
        h = await sha(buf);
      if (h !== f.hash) throw new Error('other version of ' + f.path);
      return pack(buf, r.headers.get('Content-Type') || 'application/octet-stream', h);
    } catch (e) {
      if (n >= 3) throw e;
      await wait(400 * 3 ** n);
    }
  }
}
async function fill() {
  const c = await caches.open(CACHE),
    old = [];
  for (const k of await caches.keys()) if (k.startsWith(MINE) && k !== CACHE) old.push(await caches.open(k));
  const todo = [...known.values()];
  let done = 0,
    last = 0,
    err = null;
  const step = f => {
    done += f.size;
    const t = Date.now();
    if (t - last > 120 || done >= TOTAL) {
      last = t;
      tell({ t: 'progress', done, total: TOTAL });
    }
  };
  const lane = async () => {
    for (let f; !err && (f = todo.shift());) {
      const url = new URL(f.path, SCOPE).href;
      try {
        // already here from an attempt that was cut short, or unchanged since the last version?
        const have = await c.match(url);
        if (have?.headers.get('X-Hash') !== f.hash) {
          let r = null;
          for (const o of old) {
            const q = await o.match(url);
            if (q?.headers.get('X-Hash') === f.hash) r = q;
          }
          await c.put(url, r || (await load(f)));
        }
        step(f);
      } catch (e) {
        err = e; // what is stored so far stays, the next attempt goes on from there
      }
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  if (err) {
    await tell({ t: 'failed', done, total: TOTAL });
    throw err;
  }
}
self.addEventListener('install', e => e.waitUntil(fill()));
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(MINE) && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
      await tell({ t: 'ready' });
    })(),
  ),
);
self.addEventListener('message', e => {
  if (e.data?.softwall !== 1) return;
  if (e.data.t === 'apply') self.skipWaiting();
  if (e.data.t === 'version') e.source?.postMessage({ softwall: 1, t: 'version', version: VERSION });
});
async function part(r, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range),
    b = await r.arrayBuffer(),
    n = b.byteLength;
  if (!m || (!m[1] && !m[2])) return new Response(b, { headers: r.headers });
  const from = m[1] ? +m[1] : Math.max(0, n - +m[2]),
    to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  const h = new Headers(r.headers);
  h.set('Content-Range', `bytes ${from}-${to}/${n}`);
  h.set('Content-Length', String(to - from + 1));
  return new Response(b.slice(from, to + 1), { status: 206, statusText: 'Partial Content', headers: h });
}
self.addEventListener('fetch', e => {
  const q = e.request,
    u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== self.location.origin) return;
  // the query (?q=low) is for the game, not for the file
  const f = known.get(u.pathname === ROOT ? ROOT + 'index.html' : u.pathname);
  if (!f) return;
  e.respondWith(
    (async () => {
      const r = await (await caches.open(CACHE)).match(new URL(f.path, SCOPE).href);
      if (!r) return fetch(q); // the browser threw the store away
      const range = q.headers.get('Range');
      return range ? part(r, range) : r;
    })(),
  );
});
