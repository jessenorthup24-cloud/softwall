// Softwall offline. The two lines between the marks are written by tools/build-sw.mjs; everything else is by hand.
// One cache per version, filled completely and checked by content hash before it is ever used. A page therefore gets all files of one version or
// none, whatever happens on the way. Files that did not change are taken over from the previous version instead of being loaded again.
//<list>
const VERSION = '64fd14c7be';
const FILES = [["assets/dw/guns/guns.json","a1dd70eb64f65d7e",23492],["assets/dw/motion.bin.json","9984e5e75007c777",528244],["assets/dw/motion.json","3bfafe9b2591f529",3705],["assets/dw/skeleton.json","d79f7a1af563cf9c",6271],["assets/dw/soldier.bin.json","47a3e27d33c83cc1",714588],["assets/dw/soldier_a.jpg","fabdfd4e8bc52dcf",569087],["assets/dw/soldier_b.jpg","fe3e0627136d5a72",466335],["assets/dw/soldier_n.jpg","ff308046dc9361eb",829126],["assets/dw/soldier_orm.jpg","1c0c742835eef3f3",133112],["assets/guns/ak.bin.json","f734e72a4c15ea16",579844],["assets/guns/ak.png","474d6556cab42c09",76833],["assets/guns/ak_icons.png","12dead264d950b2f",31779],["assets/guns/amr.bin.json","927ec39d5e596415",527484],["assets/guns/amr.png","edb733c94fff7ca2",64947],["assets/guns/amr_icons.png","e0a3ae7416317487",45576],["assets/guns/ar.bin.json","85fc0027e70ca232",510064],["assets/guns/ar.png","8bea711ca7c8c900",67249],["assets/guns/ar_icons.png","8891ac929661e965",31590],["assets/guns/br.bin.json","fc7b94363e2a7cd6",728636],["assets/guns/br.png","214f9ea4c41e440b",58701],["assets/guns/br_icons.png","ba7b7a209d3766fd",37023],["assets/guns/breakaction.bin.json","b30100fd05640856",243300],["assets/guns/breakaction.png","0f980f4b8ecc493b",72925],["assets/guns/breakaction_icons.png","cd5b8772907416b1",19172],["assets/guns/bullpup.bin.json","30139eb3fc436c2f",542148],["assets/guns/bullpup.png","8e118216e6de21f0",75094],["assets/guns/bullpup_icons.png","39579b76a9a4d75e",31585],["assets/guns/common.bin.json","85cd253d7e41d8b4",694592],["assets/guns/lever.bin.json","44e564adbd40fc2f",385356],["assets/guns/lever.png","e1325c23a8fc1109",60022],["assets/guns/lever_icons.png","ad23e348f1d6642d",24465],["assets/guns/lmg.bin.json","7d55de14b63aea3f",621340],["assets/guns/lmg.png","f0ec8bc7cd7a7597",60280],["assets/guns/lmg_icons.png","2cb89ba6794bc8af",34679],["assets/guns/manifest.json","24f943c931ee322c",212207],["assets/guns/pdw.bin.json","f1b4e7d1134993fb",304684],["assets/guns/pdw.png","81c5ae169f75bab4",54476],["assets/guns/pdw_icons.png","1606f36a391bb8ad",24986],["assets/guns/pistol.bin.json","6cd1fd0f031a5b87",345900],["assets/guns/pistol.png","4cef75b97a9990e1",44337],["assets/guns/pistol_icons.png","cbf278d1cd407b10",14316],["assets/guns/pump.bin.json","f66b3267db0630ba",521524],["assets/guns/pump.png","0729f900e3d35a25",61307],["assets/guns/pump_icons.png","274fad80d7f30493",23211],["assets/guns/revolver.bin.json","3213ba8e46120ad9",412740],["assets/guns/revolver.png","d5e5a0161dd852fb",42779],["assets/guns/revolver_icons.png","92d4e1399774f83c",8428],["assets/guns/smg.bin.json","da331e3885da22c8",579328],["assets/guns/smg.png","f48233dcda569c29",68925],["assets/guns/smg_icons.png","f7e030e1d8a83ac3",24940],["assets/guns/sniper.bin.json","0f0869161e678821",549692],["assets/guns/sniper.png","9eceaa1aa87d21db",89397],["assets/guns/sniper_icons.png","897c29a797c563b6",36099],["assets/house/bump_0.webp","d14f0dc8e91c3a34",21868],["assets/house/bump_1.webp","4e158f26ee83ea97",410586],["assets/house/bump_2.webp","3156d1d28aa6c744",203048],["assets/house/bump_3.webp","d4cbe416759c074b",507546],["assets/house/bump_4.webp","fc72ebed5826c7a3",51458],["assets/house/bump_5.webp","9de6555dace8f039",1019264],["assets/house/bump_6.webp","86ccaa5a3a1d5cfc",222358],["assets/house/bump_7.webp","47c839e06e8153a5",491066],["assets/house/bump_8.webp","957915c15f681ab3",154044],["assets/house/light.bin.json","7dfaec4c964f0384",229644],["assets/house/sky.jpg","d2970aa186b6f204",106633],["assets/house/surf.json","7b96267da14fc464",1938],["assets/house/surf_0.webp","4350af82dbc1b513",83876],["assets/house/surf_1.webp","b4e7907b8f9099bc",202282],["assets/house/surf_2.webp","5a9ed9005f31a3ee",131954],["assets/house/surf_3.webp","fd7f09a2f4a0ac87",275128],["assets/house/surf_4.webp","7cac7fee2a67c0e2",118840],["assets/house/surf_5.webp","40a6806e7fa144f4",261398],["assets/house/surf_6.webp","9289dc53c4d53920",248086],["assets/house/surf_7.webp","b25d5438e3e66acb",182504],["assets/house/surf_8.webp","a986352512081240",219444],["assets/house/surf_9.webp","794f11fcfa292b0c",26514],["assets/pickups/pickups.json","1fd275ee27b9df9c",183409],["assets/pickups/pickups.png","19b93ad3a9d649ad",26971],["assets/sound/foley.mp3","02c817c2550a861a",1290528],["assets/sound/guns.mp3","c79613c84f42b4da",392832],["assets/sound/index.json","cd323651a626b144",7060],["assets/sound/place.mp3","fdfbb7d896932d88",162720],["icons/apple-touch-icon.png","33dd00ce8da9b401",12498],["icons/favicon-32.png","55fa0926cb37ab09",2492],["icons/favicon-48.png","ca15ef0b05afa067",4853],["icons/icon-192.png","ad1c465e6b9a25e0",13766],["icons/icon-512.png","bdf5e1fc16ad2b31",21862],["icons/maskable-192.png","c47b703b983f26d8",14053],["icons/maskable-512.png","4da80046b91e2ccd",22345],["icons/mono-512.png","69bfb8248de6047f",7719],["index.html","c9b7f1dc3823ce3d",9425],["manifest.webmanifest","7dcec241e88a20fc",1695],["src/arsenal/assets.js","1e4881d1325b45f7",3217],["src/arsenal/build.js","6917f1ff2df14e44",20035],["src/arsenal/data.js","4d8e5bf91f119f5d",23020],["src/arsenal/index.js","e04caee43f7f8d05",961],["src/arsenal/preview.js","fb55c51ae0da91d8",9330],["src/arsenal/rules.js","90d36db02b7e5646",20847],["src/audio/index.js","ab65d2ecde54ca2d",42774],["src/audio/kinds.js","116e93b32c4f139b",2073],["src/audio/pack.js","8bc0bd149924c31b",1834],["src/audio/place.js","7208233001a293c6",2988],["src/audio/synth.js","c4cb9ae1a3c5f810",55506],["src/body/dress.js","53c5c42d7f03f56a",2441],["src/body/hits.js","4e88c129f04d6e28",6053],["src/body/house.js","6195f2fd093b3ac2",12391],["src/body/index.js","eb61079004856a3a",24124],["src/body/preview.js","73f4c8a93580ad65",2694],["src/body/rig.js","c8ef043938f22b8b",2819],["src/body/skin.js","88805074f86eb2d9",3911],["src/body/states.js","a30551b1cf76f0c0",9819],["src/brief/brief.css","7642e054c5c0fa0e",7137],["src/brief/edge.js","4d95a1bb56f1b383",3173],["src/brief/field.js","e0dc29937c5ca342",9880],["src/brief/index.js","dac1c927002adc3a",8749],["src/brief/report.js","3372e5f3565d8c24",22335],["src/brief/voice.js","0d76febf06614b38",1566],["src/cams/cams.css","2fec4ad4429de479",1527],["src/cams/index.js","c12e779e5317c5cc",16247],["src/core/ballistics.js","ee3897525cc024f5",2765],["src/core/bin.js","31232ccd90e21503",829],["src/core/ctx.js","a4f40d8a9da79ab2",1889],["src/core/engine.js","0b5ddb9136f7a05c",4380],["src/core/lights.js","8a9cd0a9b2ccec92",1506],["src/core/main.js","22795e92a6cdc762",4764],["src/core/materials.js","1bbd53400ee6efd3",12731],["src/core/quality.js","d6cba257d169fa52",2032],["src/core/shadow.js","88c2b09eda620066",2862],["src/core/stubs.js","455521496efcc566",2309],["src/destruct/index.js","625a6cf1ef1bba6b",119785],["src/destruct/mask.js","e449346ae3b05c78",11090],["src/destruct/panels.js","8bfc82df22b027c3",18244],["src/destruct/parts.js","e939e3df5e687e3b",21239],["src/destruct/query.js","7ffd65e3696c0b76",38806],["src/destruct/skins.js","e17f29ba781bb181",11857],["src/dw/body/index.js","61e68969db89c44b",12293],["src/dw/body/material.js","ac3776e26dcfd05c",5753],["src/dw/core/character.js","c5ae7900722ba2ef",2396],["src/dw/core/ctx.js","e03d2e428a05c89c",1912],["src/dw/core/pose.js","02ea22b6e7a1d4df",10672],["src/dw/core/quality.js","69efcc79ca772969",1305],["src/dw/core/setup.js","99b4b8914bd6bf63",1000],["src/dw/motion/clips.js","23935264397b47c5",5165],["src/dw/motion/ground.js","d22dac8126568e05",6366],["src/dw/motion/index.js","809bf7ddef762d1e",3875],["src/dw/motion/loco.js","877ef84ff4830d22",42230],["src/dw/physics/human.js","d3b817571b085268",29398],["src/dw/physics/ragdoll.js","c6a6549fa085af4d",95176],["src/dw/physics/reflex.js","d61c6e938ee35c85",6755],["src/dw/physics/world.js","9f20956126766dc6",23081],["src/dw/weapons/anim.js","93190428efca090d",13025],["src/dw/weapons/arms.js","4b80848688676855",5353],["src/dw/weapons/ballistics.js","7a7d20395cec2623",5167],["src/dw/weapons/drops.js","5ca80ec974e64833",1956],["src/dw/weapons/hand.js","439d7dbab357ad8b",3124],["src/dw/weapons/hold.js","81bf44d39fc9a71a",46911],["src/dw/weapons/index.js","89f6547073b6f0f5",842],["src/dw/weapons/stats.js","d3750ed6137a8e1f",7890],["src/dw/weapons/vq.js","98a715f5a149d4ff",6126],["src/fx/beams.js","6cf5f29f41002892",7141],["src/fx/blood.js","1ea7d8eca0e075bf",22866],["src/fx/bodies.js","3f22cbe723d3ac97",12863],["src/fx/boxes.js","1bf862861c0b1669",3843],["src/fx/fx.js","a4ef6cb866548843",41799],["src/fx/screen.js","dc22e66cf78a094e",4981],["src/fx/sprites.js","26ca8a0a6561d9a8",17175],["src/game/boxkit.js","709404674de1a867",6854],["src/game/downed-hud.js","92040e1e74020371",4866],["src/game/downed.css","b53672959803d7e9",3334],["src/game/downed.js","4232c2868cde71c2",20328],["src/game/gadgets.js","01bb6fbbed772489",35446],["src/game/match.js","8194b4c199b6029b",15529],["src/game/pickups.js","599c9f91d6fc2684",8879],["src/game/player.js","f6835c88659a4459",16166],["src/house/exterior.js","defcc7fcb96e43d1",43969],["src/house/index.js","32853d4c867f9e89",1721],["src/house/layers.js","888a0fc8f4e88a47",9639],["src/house/layout.js","6cd27d238911b710",20970],["src/house/light.js","89278b29972d27d2",22457],["src/house/mood.js","9cd7e6081d2458b5",492],["src/house/overlay.js","80c9cf6cb254d997",11477],["src/house/props.js","cef341aede91e81a",113636],["src/house/textures.js","f835cd2515e19052",5385],["src/house/yard.js","3343cfd9e571e3b0",24832],["src/ops/ai.js","26083e23794d398a",128603],["src/ops/drone.js","2fd2518429a0d870",5071],["src/ops/index.js","c4db0b7889ec5fdc",383],["src/ops/know.js","055e9e83dad800ef",8675],["src/ops/looks.js","e012a55bc4791a5c",5974],["src/ops/nav.js","6b3b09e42a912ee1",38403],["src/ops/ops.js","bcf656eacd5487b9",23335],["src/ops/posts.js","480a85cb96117683",12605],["src/ops/skeleton.js","0b149b59cdb52451",855],["src/ops/tactics.js","4fe558afc4e0b253",6705],["src/plan/acts.js","05562df0b884eb37",10151],["src/plan/auto.js","9a1d6b01e06e583c",6883],["src/plan/board.js","68b134c1d8937384",47618],["src/plan/draw.js","37f11f73b7b1282c",11613],["src/plan/index.js","ee7f992521ea40c0",3601],["src/plan/pen.js","b5be44093ee5c47a",6387],["src/plan/plan.css","88888e38860b3458",8368],["src/plan/route.js","5b9ab318098ea539",12919],["src/pwa/index.js","a618a79f2f493fdb",9208],["src/pwa/pwa.css","6b0572a79182d2b1",1102],["src/replay/actors.js","acbe97debe093c67",13554],["src/replay/edit/editor.js","1c21d71cd202baf5",29858],["src/replay/edit/export.js","114d1e5610483192",17138],["src/replay/edit/film.js","c7affdc7a5039f0b",2855],["src/replay/edit/lens.js","acdde1ad7d69995c",12812],["src/replay/edit/mix.js","6a690796c940b964",3717],["src/replay/edit/model.js","08d218536d844eeb",4128],["src/replay/edit/mp4.js","06694c4f9782fde3",9093],["src/replay/edit/shots.js","0a0333b38d0deb5a",2321],["src/replay/index.js","550ed876edf5fec6",8325],["src/replay/killcam.js","5e7a964641e71cdb",5113],["src/replay/recorder.js","bae9f5d953904eed",14124],["src/replay/replay.css","8b98c33b47c6636f",15578],["src/replay/stage.js","fd09392cab4387b9",15551],["src/replay/stream.js","faf0d68579751bab",6291],["src/replay/viewer.js","589bd9ab9a01bae1",20136],["src/replay/world.js","3d9d57821b3e956c",29043],["src/squad/context.js","d61e428ae7097fe4",10114],["src/squad/follow.js","becfc4d9bf79bb3e",9176],["src/squad/geo.js","2713d313c73d43ed",12392],["src/squad/index.js","5d81882622cb71bb",17668],["src/squad/orders.js","98b5c7b3e3bacbb1",61348],["src/squad/queue.js","38306f9384188f90",7117],["src/squad/wheel.css","c7f5874d9e0f362a",3799],["src/squad/wheel.js","dd132c7d9979e4e9",29857],["src/tps/acts.js","137369bf686499a5",15131],["src/tps/aim.js","0014882682ac5b91",3345],["src/tps/arc.js","8e32399508a3efc8",2616],["src/tps/camera.js","d88132d017bced09",13685],["src/tps/fx.js","399d615c9722914e",11011],["src/tps/gun.js","213d1d2f363c4a09",18439],["src/tps/guns.js","a9b0a6ea5798071d",14573],["src/tps/hands.js","8ec5d50b9df4cf2b",6520],["src/tps/hud.js","0b3591fddfe15655",3385],["src/tps/index.js","979bb5605b677077",2414],["src/tps/keys.js","daa2f6add08feb6c",7948],["src/tps/tps.css","a7e589c9f041d505",4743],["src/ui/art.js","9e599953e1d0bdb6",9557],["src/ui/career.js","13c39dfef4ebc770",2096],["src/ui/coach.js","a4531d28a1ef9604",6424],["src/ui/feel.css","bd50a48f308e4dd1",2237],["src/ui/fonts.css","8575c89fb6157274",48250],["src/ui/gunsmith.js","d1ecbb1091c1f955",24090],["src/ui/gyro.js","88305edba078cbdd",13057],["src/ui/gyropanel.js","64b09247bcfee5f6",2082],["src/ui/hud.js","d7736f1f0c4dbcee",41455],["src/ui/icons.js","62e04d29fc198f21",20180],["src/ui/index.js","e553578124dd0ca7",2555],["src/ui/input.js","811cd1a591915439",42555],["src/ui/loadouts.js","47165ef7a1eb996b",2779],["src/ui/logo.js","8f016499cd0a2ca4",3602],["src/ui/menu.js","2c64ca3cdf1a30d6",44567],["src/ui/plan.js","91e9f047f01a468c",8156],["src/ui/settings.js","83ef56b95f051ffb",4560],["src/ui/stage.js","8e9accc09b9aefd4",4799],["src/ui/ui.css","766c83c77d3aff90",48421],["vendor/jolt.js","c2555fa7fdc09ab0",3235858],["vendor/three.js","0fe69060c138cd97",766669]];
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
