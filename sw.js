// Softwall offline. The two lines between the marks are written by tools/build-sw.mjs; everything else is by hand.
// One cache per version, filled completely and checked by content hash before it is ever used. A page therefore gets all files of one version or
// none, whatever happens on the way. Files that did not change are taken over from the previous version instead of being loaded again.
//<list>
const VERSION = 'ff263942b8';
const FILES = [["assets/dw/guns/guns.json","88d2f09533569066",23593],["assets/dw/motion.bin.json","9984e5e75007c777",528244],["assets/dw/motion.json","3bfafe9b2591f529",3705],["assets/dw/skeleton.json","d79f7a1af563cf9c",6271],["assets/dw/soldier.bin.json","47a3e27d33c83cc1",714588],["assets/dw/soldier_a.jpg","fabdfd4e8bc52dcf",569087],["assets/dw/soldier_b.jpg","fe3e0627136d5a72",466335],["assets/dw/soldier_n.jpg","ff308046dc9361eb",829126],["assets/dw/soldier_orm.jpg","1c0c742835eef3f3",133112],["assets/estate/bump_0.webp","f0f3b5d11152e12e",200908],["assets/estate/bump_1.webp","9955f85e331236a7",259656],["assets/estate/bump_2.webp","1247e95def5f161a",119822],["assets/estate/bump_3.webp","0d1e731e0e14d913",348570],["assets/estate/bump_4.webp","0cc8d1d1a2781f99",372586],["assets/estate/light.bin.json","c5a863bacba33c83",2058932],["assets/estate/sky.jpg","5107fcd9b3741c44",131832],["assets/estate/surf.json","7c18be79819f52d4",1514],["assets/estate/surf_0.webp","7a1fd65759e1e2b2",138994],["assets/estate/surf_1.webp","de8e4b591bec8995",146908],["assets/estate/surf_2.webp","89f04aac0c0171d2",157490],["assets/estate/surf_3.webp","973273825afb38b3",264394],["assets/estate/surf_4.webp","dd24bc377de13134",258732],["assets/guns/ak.bin.json","f734e72a4c15ea16",579844],["assets/guns/ak.png","91acd36a9a86c4c4",89103],["assets/guns/ak_icons.png","2d6a85baebd13a8c",37718],["assets/guns/amr.bin.json","927ec39d5e596415",527484],["assets/guns/amr.png","21cb855e9380e245",76517],["assets/guns/amr_icons.png","e0a3ae7416317487",45576],["assets/guns/ar.bin.json","85fc0027e70ca232",510064],["assets/guns/ar.png","b28ca0c5915afd79",78061],["assets/guns/ar_icons.png","5baad2d793bc494b",36505],["assets/guns/br.bin.json","fc7b94363e2a7cd6",728636],["assets/guns/br.png","4f09c67811512814",68671],["assets/guns/br_icons.png","3afbaca87cc3babb",43985],["assets/guns/breakaction.bin.json","b30100fd05640856",243300],["assets/guns/breakaction.png","e372432551d743b6",87864],["assets/guns/breakaction_icons.png","f5f663bd509a80f7",22390],["assets/guns/bullpup.bin.json","30139eb3fc436c2f",542148],["assets/guns/bullpup.png","2455b779852921e1",87462],["assets/guns/bullpup_icons.png","e16f92576a50be6f",36748],["assets/guns/bulwark.bin.json","c1d239724f7028da",590080],["assets/guns/bulwark.png","887050aba7a06b32",75707],["assets/guns/bulwark_icons.png","c753b5a645e3561b",71565],["assets/guns/common.bin.json","057d7ba0a8faca1c",742784],["assets/guns/condor.bin.json","f8d19e4bfd80c614",861292],["assets/guns/condor.png","f27851d903c33d9d",121334],["assets/guns/condor_icons.png","1d584d31c48cb84a",91015],["assets/guns/cp57.bin.json","e483cf9373ce329a",1177124],["assets/guns/cp57_0.webp","245d43b50e346b71",22750],["assets/guns/cp57_0d.webp","f29dc93e0b35ba6f",403784],["assets/guns/cp57_1.webp","690e29fa7b21db86",34650],["assets/guns/cp57_1d.webp","2b5e2edd54efb244",458884],["assets/guns/cp57_2.webp","c49e7bfbac996132",50038],["assets/guns/cp57_2d.webp","0d6a42131c9570c3",344010],["assets/guns/cp57_4.webp","00fb5000877243d0",41930],["assets/guns/cp57_4d.webp","c41a8c2c23f30cf9",465600],["assets/guns/cp57_icons.webp","777c0e8dfb62f3c4",73004],["assets/guns/cp9.bin.json","b303d100daec6044",1109280],["assets/guns/cp9_0.webp","c289f0025fc73458",14712],["assets/guns/cp9_0d.webp","ed32d7eaca1628ab",354478],["assets/guns/cp9_1.webp","a2d6f5d692fb3a66",49304],["assets/guns/cp9_1d.webp","2c215a848e97ca42",312402],["assets/guns/cp9_2.webp","b0b6815a8267dc30",58712],["assets/guns/cp9_2d.webp","2f17be3660ad8cdb",364496],["assets/guns/cp9_3.webp","d09d9710e22181dc",56312],["assets/guns/cp9_3d.webp","90aceefb0e8e578e",469826],["assets/guns/cp9_4.webp","f593f9e40eeed35b",46324],["assets/guns/cp9_4d.webp","e942794193746b38",318362],["assets/guns/cp9_icons.webp","691c26ed045e2c41",66644],["assets/guns/hush.bin.json","b58b9ae5a885ad4a",862592],["assets/guns/hush.png","272350dd3d176896",126838],["assets/guns/hush_icons.png","db9740fcb9d46c45",85934],["assets/guns/lever.bin.json","44e564adbd40fc2f",385356],["assets/guns/lever.png","4296441c5d49ed95",70546],["assets/guns/lever_icons.png","a5acf6e322e83862",28641],["assets/guns/lmg.bin.json","7d55de14b63aea3f",621340],["assets/guns/lmg.png","fd15a0a1fdb098f8",71459],["assets/guns/lmg_icons.png","f7122b37153321b6",40908],["assets/guns/manifest.json","2a2aac4c52462ca9",273953],["assets/guns/pdw.bin.json","f1b4e7d1134993fb",304684],["assets/guns/pdw.png","e1caf7e1c8277c1c",64237],["assets/guns/pdw_icons.png","e6cf84d6536d1dca",29290],["assets/guns/pump.bin.json","f66b3267db0630ba",521524],["assets/guns/pump.png","b22fbb2b5073fc99",72086],["assets/guns/pump_icons.png","274fad80d7f30493",23211],["assets/guns/revolver.bin.json","3213ba8e46120ad9",412740],["assets/guns/revolver.png","d1b1ff47fea7dd6b",49560],["assets/guns/revolver_icons.png","92d4e1399774f83c",8428],["assets/guns/shared_icons.png","5be2a428074b1d15",714],["assets/guns/smg.bin.json","da331e3885da22c8",579328],["assets/guns/smg.png","219cc6eeb8bbf28c",80965],["assets/guns/smg_icons.png","f87b698a26d6d498",29285],["assets/guns/sniper.bin.json","0f0869161e678821",549692],["assets/guns/sniper.png","c7192abf57d124d9",106467],["assets/guns/sniper_icons.png","897c29a797c563b6",36099],["assets/house/bump_0.webp","d14f0dc8e91c3a34",21868],["assets/house/bump_1.webp","4e158f26ee83ea97",410586],["assets/house/bump_2.webp","3156d1d28aa6c744",203048],["assets/house/bump_3.webp","d4cbe416759c074b",507546],["assets/house/bump_4.webp","fc72ebed5826c7a3",51458],["assets/house/bump_5.webp","9de6555dace8f039",1019264],["assets/house/bump_6.webp","86ccaa5a3a1d5cfc",222358],["assets/house/bump_7.webp","47c839e06e8153a5",491066],["assets/house/bump_8.webp","957915c15f681ab3",154044],["assets/house/light.bin.json","06e8f5fb01354a21",229644],["assets/house/sky.jpg","d2970aa186b6f204",106633],["assets/house/surf.json","7b96267da14fc464",1938],["assets/house/surf_0.webp","4350af82dbc1b513",83876],["assets/house/surf_1.webp","b4e7907b8f9099bc",202282],["assets/house/surf_2.webp","5a9ed9005f31a3ee",131954],["assets/house/surf_3.webp","fd7f09a2f4a0ac87",275128],["assets/house/surf_4.webp","7cac7fee2a67c0e2",118840],["assets/house/surf_5.webp","40a6806e7fa144f4",261398],["assets/house/surf_6.webp","9289dc53c4d53920",248086],["assets/house/surf_7.webp","b25d5438e3e66acb",182504],["assets/house/surf_8.webp","a986352512081240",219444],["assets/house/surf_9.webp","794f11fcfa292b0c",26514],["assets/maps/estate.webp","56ccb52b0f923509",16924],["assets/maps/house.webp","7823fe84dcecf11f",18352],["assets/maps/works.webp","aeae35e765a946c9",14618],["assets/music/hold.mp3","329ac5b072b4e281",509805],["assets/music/house.mp3","82eaa8cacbe134d3",675405],["assets/music/index.json","a8cf66e87a79f5c1",92],["assets/music/prep.mp3","5e57fc7cbed6a645",661005],["assets/music/works.mp3","0cfd6a7b1b1bd2cc",661005],["assets/pickups/pickups.json","1fd275ee27b9df9c",183409],["assets/pickups/pickups.png","19b93ad3a9d649ad",26971],["assets/sound/foley.mp3","02c817c2550a861a",1290528],["assets/sound/guns.mp3","c79613c84f42b4da",392832],["assets/sound/index.json","cd323651a626b144",7060],["assets/sound/place.mp3","fdfbb7d896932d88",162720],["assets/voice/few.mp3","671032402cc08216",94149],["assets/voice/foes.mp3","7f3626f3d5683ec2",232413],["assets/voice/index.json","c4eb0dcbc1505bd6",2422],["assets/voice/mates.mp3","8dddc57c62e07d0a",452997],["assets/works/bump_0.webp","15a1cb2dcf754522",519564],["assets/works/bump_1.webp","5665e840f661ef85",258808],["assets/works/bump_2.webp","d338d1ee43bfc4c4",274032],["assets/works/bump_3.webp","01e62d2d45612916",425896],["assets/works/bump_4.webp","6c4926c5c803dea8",101860],["assets/works/light.bin.json","84a030b11b203218",1437708],["assets/works/sky.jpg","e3e2ec2df00e7b16",110248],["assets/works/surf.json","48112c4b35c8d4ab",1207],["assets/works/surf_0.webp","a970ca028f2d96cd",181018],["assets/works/surf_1.webp","de498287082821d1",114482],["assets/works/surf_2.webp","f66dccca6f4b2fa9",204764],["assets/works/surf_3.webp","ec901c785b2e4df4",194872],["assets/works/surf_4.webp","f9d612c8fb47b307",58894],["icons/apple-touch-icon.png","33dd00ce8da9b401",12498],["icons/favicon-32.png","55fa0926cb37ab09",2492],["icons/favicon-48.png","ca15ef0b05afa067",4853],["icons/icon-192.png","ad1c465e6b9a25e0",13766],["icons/icon-512.png","bdf5e1fc16ad2b31",21862],["icons/maskable-192.png","c47b703b983f26d8",14053],["icons/maskable-512.png","4da80046b91e2ccd",22345],["icons/mono-512.png","69bfb8248de6047f",7719],["index.html","a052b0819ca769ca",9963],["manifest.webmanifest","7dcec241e88a20fc",1695],["src/arsenal/assets.js","cda0949fcd251853",5014],["src/arsenal/build.js","f79da5c2f1a10b56",22488],["src/arsenal/data.js","cc867433c99b0c8d",23667],["src/arsenal/families/bulwark.js","6e3ae32aaa0b63b8",3188],["src/arsenal/families/condor.js","2f7cd6f82c4b026a",2211],["src/arsenal/families/cp57.js","38d6c8a4f192b23e",1186],["src/arsenal/families/hush.js","c0f110c583f83203",1841],["src/arsenal/families/index.js","9ce75c7e5d87cae3",1377],["src/arsenal/glass.js","02d67dc2251b86e7",1188],["src/arsenal/index.js","f846c2ce34f167dd",1013],["src/arsenal/pbr.js","e4d5ad9002048d98",6289],["src/arsenal/preview.js","85aa6bffb35814e2",9377],["src/arsenal/rules.js","9a18c5c962e3692c",25398],["src/audio/index.js","29eef1b041063a1c",48104],["src/audio/kinds.js","914ae9d28072f4c6",2231],["src/audio/music.js","a8a3a95178493a22",1457],["src/audio/pack.js","8bc0bd149924c31b",1834],["src/audio/place.js","267bf1904c12cf62",2779],["src/audio/say.js","f0a366c0a433a726",2036],["src/audio/synth.js","0b862126e4cfa868",56729],["src/audio/talk.js","f4c2b197285dc3d3",7958],["src/body/bare.js","12c793c821adac98",9892],["src/body/crouch.js","6514ea452a989b5c",11067],["src/body/dress.js","747c9f8131ceaca7",3166],["src/body/hits.js","4e88c129f04d6e28",6053],["src/body/house.js","9549eec2d836f67c",12753],["src/body/index.js","4e403247a33ab463",28921],["src/body/preview.js","73f4c8a93580ad65",2694],["src/body/rig.js","c8ef043938f22b8b",2819],["src/body/room.js","bcc592825ceb9ad9",30284],["src/body/shirt.js","4f5426225976eff5",453297],["src/body/skin.js","722a4d9ec2758449",9932],["src/body/states.js","3745abdf260f9db3",12907],["src/brief/brief.css","5194e33273af3e9b",7125],["src/brief/edge.js","4d95a1bb56f1b383",3173],["src/brief/field.js","9b1e2ebab7408ae2",9907],["src/brief/index.js","6759500ec4ef2c23",9019],["src/brief/num.js","6e7aff762a504841",200],["src/brief/report.js","87ca6d6a81e5b543",20235],["src/core/ballistics.js","ee3897525cc024f5",2765],["src/core/bin.js","31232ccd90e21503",829],["src/core/ctx.js","eb53e6d96d5f33bc",2704],["src/core/engine.js","d0d47940d84a9bc4",5403],["src/core/keys.glsl.js","67ae70101d496d13",2347],["src/core/keys.js","cc389251a79be7ba",8944],["src/core/lights.js","8a9cd0a9b2ccec92",1506],["src/core/main.js","9518c3657fd13058",5366],["src/core/materials.js","29fdd93c72e9342a",17068],["src/core/mirror.js","19847789186edb66",4294],["src/core/quality.js","3691cd57d49c7cf1",2661],["src/core/shadow.js","616d60c7473112e9",3091],["src/core/spots.js","bf69ed06ae6ad114",6596],["src/core/stubs.js","455521496efcc566",2309],["src/core/weight.js","86777337059e327a",3984],["src/destruct/casters.js","c927886a3fbe7af4",4472],["src/destruct/index.js","20d970b2d4589bcd",131656],["src/destruct/mask.js","e449346ae3b05c78",11090],["src/destruct/near.js","98a96abac63de58f",11410],["src/destruct/panels.js","045d013e3f68514a",24806],["src/destruct/parts.js","77b9196234308469",32191],["src/destruct/query.js","f5151e6b3b820c14",39056],["src/destruct/rubble.js","a0e33dbeab4996f0",7868],["src/destruct/skins.js","fb76d3d03812865e",11913],["src/destruct/structure.js","941771ff40bfa668",29766],["src/dw/body/index.js","a2411c7183ac283f",16410],["src/dw/body/material.js","ac3776e26dcfd05c",5753],["src/dw/core/character.js","c5ae7900722ba2ef",2396],["src/dw/core/ctx.js","e03d2e428a05c89c",1912],["src/dw/core/pose.js","02ea22b6e7a1d4df",10672],["src/dw/core/quality.js","69efcc79ca772969",1305],["src/dw/core/setup.js","99b4b8914bd6bf63",1000],["src/dw/motion/clips.js","23935264397b47c5",5165],["src/dw/motion/crawl.js","4a3411538dd0b415",20714],["src/dw/motion/ground.js","3ad3071a23be5efd",3279],["src/dw/motion/heading.js","9be6ffd89cab3fa0",215],["src/dw/motion/index.js","809bf7ddef762d1e",3875],["src/dw/motion/loco.js","669cef8328d612ec",42251],["src/dw/physics/human.js","3c909354e7d101d4",29398],["src/dw/physics/ragdoll.js","29d95a180b6c14cf",103189],["src/dw/physics/reflex.js","d61c6e938ee35c85",6755],["src/dw/physics/world.js","9f20956126766dc6",23081],["src/dw/weapons/anim.js","1212f9a5a8512a16",15300],["src/dw/weapons/arms.js","d1bfb6d813fea61c",10522],["src/dw/weapons/ballistics.js","7a7d20395cec2623",5167],["src/dw/weapons/drops.js","de510dc582322dce",2022],["src/dw/weapons/hand.js","439d7dbab357ad8b",3124],["src/dw/weapons/hold.js","5d5b378b08bc9065",50008],["src/dw/weapons/index.js","89f6547073b6f0f5",842],["src/dw/weapons/stats.js","d3750ed6137a8e1f",7890],["src/dw/weapons/vq.js","98a715f5a149d4ff",6126],["src/fx/beams.js","ed1cf37e14aa8ec6",7549],["src/fx/blood.js","32a33481797c7e19",22875],["src/fx/bodies.js","39d06ac059e82611",12936],["src/fx/boxes.js","1bf862861c0b1669",3843],["src/fx/fx.js","c8f371e05e156fd0",42369],["src/fx/screen.js","dc22e66cf78a094e",4981],["src/fx/sprites.js","26ca8a0a6561d9a8",17175],["src/game/boxkit.js","709404674de1a867",6854],["src/game/downed-hud.js","9e245033faf30d5e",4160],["src/game/downed.css","b53672959803d7e9",3334],["src/game/downed.js","30491132ab59e93b",24903],["src/game/gadgets.js","f64535e896e7bf9e",38556],["src/game/match.js","26d7cb5075e4ce00",17668],["src/game/pickups.js","8e25d6d91ec6e917",8882],["src/game/player.js","1af5d9fcf9b338b2",24387],["src/house/exterior.js","19473d0f50d7dc34",46599],["src/house/layers.js","df8e7a27a7caec80",13634],["src/house/layout.js","a2dbe5bd70c91d9a",14932],["src/house/light.js","20113d1ba3c9e643",26968],["src/house/mood.js","9cd7e6081d2458b5",492],["src/house/overlay.js","31cde410cceef87f",12981],["src/house/props.js","2c5d8de4f48fe58e",114974],["src/house/textures.js","59b5a1e8307ff63d",6842],["src/house/yard.js","c77539deb01e84c9",24835],["src/hunt/foes.js","08735728ce144c47",7099],["src/hunt/index.js","6789fe3eeb69ec45",12467],["src/lamps/bots.js","03f905dcfe8d4350",6188],["src/lamps/index.js","b8bf9d88f1dcdfb8",25626],["src/maps/build.js","98b4c04b62917d06",7052],["src/maps/estate/cars.js","b8d8633ca151b1a9",35490],["src/maps/estate/designs.js","4bfae8c050e227c2",84933],["src/maps/estate/index.js","329af875da173e0f",2483],["src/maps/estate/layout.js","c70088a5ef64aa53",20609],["src/maps/estate/look.js","330c34e227f891f0",2658],["src/maps/estate/props.js","52fcfc0d6c99f3b8",31753],["src/maps/estate/words.js","f034971ce91fd951",10538],["src/maps/estate/yard.js","ffbc6b293f68c158",25620],["src/maps/house/index.js","a2004a09bcae3d63",2082],["src/maps/house/words.js","037f3fb4eaa59acd",10294],["src/maps/index.js","3a0b60593e068bf9",5458],["src/maps/works/designs.js","597a2dc1959a488e",49392],["src/maps/works/index.js","62a44297289da283",3029],["src/maps/works/layout.js","aea586b5330c5935",18205],["src/maps/works/look.js","d650c10aa41e9be3",2088],["src/maps/works/props.js","f97ace46d6a90ff4",27124],["src/maps/works/words.js","ab9e6cb613f50c9e",10232],["src/maps/works/yard.js","2f8f4d0fae3e7de4",17697],["src/ops/ai.js","909852dfe966cc15",121580],["src/ops/dig.js","87a874831d75b11d",15698],["src/ops/habits.js","b7cf77abfaa59374",7815],["src/ops/index.js","c4db0b7889ec5fdc",383],["src/ops/know.js","f2e8d103268ff004",7601],["src/ops/looks.js","c750c09959d1788e",6048],["src/ops/march.js","5a9999dce081105b",9893],["src/ops/nav.js","0a536468bcdc2a4d",39070],["src/ops/ops.js","b13eab25f810ad59",24942],["src/ops/posts.js","70cc915a69bf14ee",13664],["src/ops/skeleton.js","0b149b59cdb52451",855],["src/ops/stand.js","9ca7532ba8fede5a",25147],["src/ops/tactics.js","75113d93b23a8426",10016],["src/ops/vest.js","40e58bb9fe8668dc",1157],["src/pwa/index.js","a618a79f2f493fdb",9208],["src/pwa/pwa.css","6b0572a79182d2b1",1102],["src/raid/goods.js","99f3bc6bf0f6d60b",3938],["src/raid/index.js","5d2bde51a5810db1",13416],["src/replay/actors.js","375591318910cbad",13724],["src/replay/edit/editor.js","b7273ca989d90b4f",34988],["src/replay/edit/export.js","4f2b3b0408211be4",26568],["src/replay/edit/film.js","c7affdc7a5039f0b",2855],["src/replay/edit/lens.js","acdde1ad7d69995c",12812],["src/replay/edit/mix.js","6a690796c940b964",3717],["src/replay/edit/model.js","fbc84f1ac65bfa15",5873],["src/replay/edit/mp4.js","06694c4f9782fde3",9093],["src/replay/edit/record.js","75a0e71eeccc3882",2985],["src/replay/edit/shots.js","0a0333b38d0deb5a",2321],["src/replay/index.js","99da0d4378cae8ae",9342],["src/replay/killcam.js","12fc19a6fdb7754a",5179],["src/replay/recorder.js","d9660b87270fe188",15771],["src/replay/replay.css","c6a9c7c4ccf2c091",17003],["src/replay/stage.js","1a677de1e6fe986a",15844],["src/replay/stream.js","faf0d68579751bab",6291],["src/replay/viewer.js","1b2d5489fe76154b",21516],["src/replay/world.js","e2f1da7ceec012e6",29451],["src/rescue/captive.js","c983e28e63e894ab",5879],["src/rescue/exit.js","5d3e7ba229d6fb44",3378],["src/rescue/guards.js","f858e2ae6390342e",13607],["src/rescue/index.js","043677412f8b32a6",13464],["src/sandbox/bang.js","06516122dfb3fc5c",13923],["src/sandbox/catalog.js","952cf2eff145e1fe",13851],["src/sandbox/index.js","079ec955a7f9e396",9537],["src/sandbox/panel.js","b6e9ed17b124fc7d",8905],["src/sandbox/people.js","49edf73a3b8ee9a9",8447],["src/sandbox/sandbox.css","df4100311bd471f9",4296],["src/sandbox/things.js","60f2d4e469cf50c7",29990],["src/sandbox/thumbs.js","ebb2bbedf497bf7c",4492],["src/sandbox/tool.js","2822a1114be1ed5c",25128],["src/sandbox/world.js","25dbc7b95930d653",3636],["src/squad/context.js","a181f359bc9b0acf",10263],["src/squad/follow.js","24e17a2030057385",9731],["src/squad/geo.js","2713d313c73d43ed",12392],["src/squad/index.js","d99aa2953faf34a4",17905],["src/squad/orders.js","3e549a64fc6d43e2",60343],["src/squad/wheel.css","44fe67ae084973ce",3366],["src/squad/wheel.js","81645e4393c6bb4c",29935],["src/tablet/index.js","f83268616d9bff72",9161],["src/tps/acts.js","29786de4063e379b",15816],["src/tps/aim.js","cb6497cb19842dde",3391],["src/tps/arc.js","8e32399508a3efc8",2616],["src/tps/camera.js","d5cbd85f419064f0",16863],["src/tps/eyes.js","9d0b4b4eff5de818",37419],["src/tps/feel.js","b51c4e3e5606cf0e",3816],["src/tps/fx.js","f6f18c6e3ff4fc0c",11660],["src/tps/glass.js","c8962b749e09d08d",1945],["src/tps/gun.js","aeecda27edb91cfd",26251],["src/tps/guns.js","e05cef35d45bdd19",18590],["src/tps/hands.js","cec55701d96b6f6f",5748],["src/tps/hud.js","bd234a04c055a903",2934],["src/tps/index.js","cda918f24535a984",3908],["src/tps/keys.js","7cff97e50e4ab993",9914],["src/tps/sight.js","d81f8297cacdc55a",8103],["src/tps/tps.css","89b7c1836e8382c9",3422],["src/ui/art.js","7824a21b11f44653",11233],["src/ui/brains.js","2620b14c963e096f",5209],["src/ui/career.js","21d02eaead0610e0",2143],["src/ui/coach.js","fddc24689fc214f9",8410],["src/ui/feel.css","96e521bebfd5b83d",2057],["src/ui/fonts.css","8575c89fb6157274",48250],["src/ui/gunsmith.js","48fb325d26d7726d",24206],["src/ui/gyro.js","88305edba078cbdd",13057],["src/ui/gyropanel.js","64b09247bcfee5f6",2082],["src/ui/hud.js","ab6357d67102b967",48240],["src/ui/icons.js","d9c83b377099e962",20681],["src/ui/index.js","2ebc43aea58e353e",2684],["src/ui/input.js","5379221b5b5a47b9",47547],["src/ui/loadouts.js","973012a82af71cbf",3398],["src/ui/logo.js","8f016499cd0a2ca4",3602],["src/ui/menu.js","184dc3a1d3484946",54289],["src/ui/mouse.js","70ab3533cf97daf8",2259],["src/ui/pad.css","f91d7c5e4647a6a5",2057],["src/ui/pad.js","6795eb6b287176d0",8118],["src/ui/padui.js","105b06624d554643",17599],["src/ui/plan.js","91e9f047f01a468c",8156],["src/ui/settings.js","bf648d0450bb39f9",4984],["src/ui/stage.js","8e9accc09b9aefd4",4799],["src/ui/ui.css","ee05421d8b4195b5",51113],["vendor/jolt.js","c2555fa7fdc09ab0",3235858],["vendor/three.js","0fe69060c138cd97",766669]];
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
