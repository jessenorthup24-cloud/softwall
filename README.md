# Softwall

A tactical shooter that runs in the browser: siege rounds, attacking or defending, hostage rescue (`src/rescue/`), Huntdown (`src/hunt/`), the Estate raid (`src/raid/`) and a sandbox (`src/sandbox/`). Every round starts with the house boarded up (`nav.seal`) and 20 seconds of prep: attackers wait outside and look for heat through a tablet (`src/tablet/`), defenders set traps. Plain ES modules, no build step, nothing loaded from other hosts. What a wall, a board or a pane does to a held gun, and what keeps arms, heads and feet on their own side of it, is in `src/body/room.js`: the player's view, the shot, what others see and the replay all go by it. The rule: hands and arms stay on his own side of anything solid, so only what is in front of the forward hand goes through a hole (from about 60 cm across, and at an open window or doorway, the arms fit too). Aiming with no room for that he takes a step back or aside; with nowhere to go the gun comes across his chest. His body stands so that its eyes are where he looks from (`stand()` in `src/body/index.js`), and `reachable()` in `src/dw/weapons/arms.js` holds every living soldier's elbows, wrists and shoulders to what a person can do.

How a man crouches is in `src/body/crouch.js`: still, on his right knee with his back up; walking, on both feet and low. There his trunk has one angle of its own. Don't add another forward bend anywhere else: several of them together used to fold him in half. His hips are as low as the eyes of the game (`op.eye`) take, so the picture from outside and the player's own view agree. The hostage has his old crouch.

## Run it
Any web server on this folder will do, for example:

    python3 -m http.server 8000

Then open http://localhost:8000. Opening index.html straight from disk does not work, browsers block modules there.

Useful additions to the address: `?q=low`, `?q=med`, `?q=high` choose the graphics tier. `?nosw` forgets the stored offline copy and loads
every file from the server; use it while changing the game.

## After every change
    node tools/build-sw.mjs

This writes the list of files, their content hashes and the version into `sw.js`. Without it, players keep the old version or lose offline play,
because the service worker refuses files that do not match the list. `node tools/build-sw.mjs --check` only tests that the list is current.

When you add something to the house, let no two faces lie in the same plane or within a few millimetres of it: a phone shows that as flicker. Sink one of them, or end one where the other begins (see `emitEdges` in `src/destruct/panels.js`).

**What holds it up** (`src/destruct/structure.js`): two questions after every breach. Is a piece still joined to the ground, going from neighbour to neighbour? If not it falls, down to
the last teeth of a window pane (`flood`, `dropAloft`). And is enough wall and column left to carry it? Every floor, roof and upper wall knows what stood near it when the house was whole;
below a third of that (`RULE.low`) it creaks and comes down, and what it lands on carries more. A dozen breaches of a normal round stay well above it. What falls becomes slabs in `rubble.js`, which stay lying there, hurt whoever is under them and are in the replay. All of it is worked out from the panels, so a new map needs nothing. Only what is drawn as fixed scenery (the brick triangles of the works, `gables` in `yard.js`) has to say when it goes.

A shaft of sunlight belongs to the hole it comes through: `fitShaft` in `src/destruct/index.js` drops or resizes it whenever the wall or the boards around it change. Give every new one its wall (and opening, for boards) through `beams.addHole`.

## Host it
Every push to `main` goes online by itself at https://jessenorthup24-cloud.github.io/softwall/ (`.github/workflows/pages.yml`, which also writes
`sw.js` again). It needs Settings > Pages > Source set to GitHub Actions, once.
When a deploy fails with "try again later", running it again fails too: it goes online with the next push.

Anywhere else: upload the whole folder to any https host. It works in a subfolder, so GitHub Pages at user.github.io/softwall/ is fine. Upload `sw.js`
together with everything else. The host must not rewrite the files (no minifying, no line ending changes; `.gitattributes` takes care of git).

On an https page the game can be installed: Chrome and Edge show an Install app button on the title screen, Safari on iPhone and iPad shows the
steps. After the first visit it plays offline. A new version loads in the background and waits; "Update ready" on the title screen switches to it,
and so does closing and reopening the game. Settings, loadouts and career stay.

## Maps

Each map is a pack in `src/maps/<id>/index.js`, listed in `src/maps/index.js`, which also explains the parts of a pack. Only the map being played is in memory. A map with `soon: true` is not in the menu; it can still be opened with `?map=<id>` in the address. The picture in the menu is `assets/maps/<id>.webp`.

After a change to the walls, lamps, sky or surfaces of a map, run `node tools/bake.mjs`: it works out the light beforehand, so the map starts faster. Nothing breaks when it is forgotten, the game then does it while loading.

**Surfaces.** A map may bring its own (`look` in the pack, see `src/maps/works/look.js`): they take the places of the house's in the texture arrays, so a map costs no extra memory. Those of the Calloway Works are drawn from nothing by `tools/look/works.py`, `works_sheets.py` (signs, panels, doors) and `works_sky.py`; `python3 tools/look/build.py works` writes them to `assets/works`. Those of Villa Dorada come from `estate.py`, `estate_sheets.py` and `estate_sky.py` in the same way (`build.py estate`). No photograph, model or font of anybody else is in there.

**Polished floors.** With `mirror: true` in the pack, marble, resin and the pool show what stands above them: the scene is drawn a second time from under the floor at half size (`src/core/mirror.js`). `plane(x, y, z)` in the pack says how high that floor is from here, or null where nothing shines. Only on the high tier (`mirror` in `src/core/quality.js`); on the others they shine from the light grid as everything does.

**The cars of the estate** (`src/maps/estate/cars.js`) are skins over ribs with their lamps, gaps and grilles worked out per pixel. They cannot be broken; the boxes that stop people and bullets are in `layout.js`.

**Lamps.** A lamp with `key` (see `K(...)` in `src/maps/works/props.js`) lights every pixel by itself and throws hard shadows from a picture of what it sees (`src/core/keys.js`). The picture is made once and again when something in its light breaks or walks by; the light grid then only holds what that lamp sends round the corner. On the low tier there are none, and the grid shows all of the light. Shot lamps go out in both.

**Round things.** A part with `round: 'x' | 'y' | 'z'` is a cylinder along that axis, `taper` makes it a cone, `turn` rotates it about its axis. It breaks and stops bullets like the box round it.

**What still runs.** `machines` in a pack: hums, a fire, drops of water, each at its place (`src/audio/index.js`).

## How soldiers think
Both squads run on the same brain (`src/ops/ai.js`): it sees, hears and remembers, and picks one goal. Three rules keep them from running about.

- In a fight a man has one place and works from it (`src/ops/dig.js`): hidden, one step from a look past the edge. He leaves it only when rounds find him
  there, somebody gets round his cover, for a grenade, an order or the clock, or to go one place closer while one of his own covers him. When you want him to
  react to something new, change what he does from his place. Do not add a goal that sends him somewhere else.
- One moves, the others cover (`mayMove` in `src/ops/tactics.js`), and men in one room share out the ways into it (`sector`).
- Whoever holds something stays put (`src/ops/stand.js`): the defuser at work, the wait for the pick-up, a planted charge, the site round the player. The ways in are
  weighed by the roads the others would really take, then shared out, and each man gets one covered place with a look at his own. Two on one door look from two sides
  and take turns. He leaves it to stop somebody at the defuser, to switch it back on, for a man on the floor or a grenade. "Follow me" given during it takes him off it.
- Attack teams of two or three take a building a room at a time (`src/ops/march.js`): both sides of the door, a look, in one after the other, a corner each.
  Defenders hold in pairs that see each other (`src/ops/posts.js`).

None of this knows the house: it reads rooms, doors and cover from the map.

What he decides he sees through for a moment (`HOLD` and `Brain.choose` in `src/ops/ai.js`), unless he is hit, sees somebody, a grenade lands or an order comes
(`shaken`, `URGENT`). Habits both sides have, in `src/ops/habits.js`: keeping off open windows while somebody may be outside, one board out to look through, a warning
before a flashbang. `G.gadgets.plan` flies a throw in advance and refuses one that would come back at him or his own. How a team opens a way in (board by board, charge,
boots, or round another way) is `wayIn` and `squadUpdate`, from the clock and from who they believe is behind it.

**On the floor** (`src/dw/motion/crawl.js`, arms in `crawlArms` and `steady` in `src/dw/physics/ragdoll.js`): the blow and his own way decide how he falls (`goDown`, `tipping`): hit from the front he lands on his back, legs out before him, hit from behind or running on his stomach. He draws his pistol the way he lies. Looking further round than `FLIP` he lies flat, rolls over along his length and comes up on the other side. Every posture is a frame of a real take (`SHOT`) and what lies between two is mixed joint by joint, so no joint ends up where a man's cannot; then `settle` lets trunk and legs down onto the floor that is really under each of them (kerbs, stairs, doorsteps). To change how he lies, pick another frame, do not place feet. His speed (`act.go`, `act.pull`) comes from arms and legs. `REACH` is what back, neck and arm can do, `LOOK` how far his eyes get before the body has to follow: view (`lying` in `src/game/player.js`), trigger (`P.beyond`) and what everybody else sees all go by the same body.

**Somebody is down** (`src/game/downed.js`): whoever did it is still there. `threat` says who has to be dealt with first, `clear` sends a man to a place with a line on where he was,
then up to it, and only then to the body. He skips that when one of ours has the shooter in hand, or when there are only seconds left and he sees nobody.

**To see all that:** F3, or Settings, "Show what bots think" (`src/ui/brains.js`): action, how long he is bound to it, the three best scores, what each side believes.

### What takes their senses
- **A light in the eyes** (`src/lamps/bots.js`, `Brain.dazzled`): he flinches, turns his face away or ducks, fires late and wide at where it comes from. By day too.
- **A flashbang** (`flashAt` in `src/game/gadgets.js`): blind and deaf for up to four seconds, then a blur for two more. With his back to it, or round a corner, less.
- **A noise** turns his head and his gun, not his feet. Only what somebody has seen brings others (`snd` in `src/ops/know.js` marks what was only heard).

## Huntdown
`src/hunt`: the building is full of men, spread over all of its rooms (`places` in `foes.js`). Clear them, set the defuser, hold for a minute. Alone (`solo`) or with
the squad. How many, how sharp and how many come afterwards is in `TUNE` in `src/hunt/index.js`. They are the guards of the rescue until they notice something;
word goes from room to room, not through the whole house. `G.job` is whichever mission is on (`G.rescue`, `G.hunt` or `G.raid`) and null in a siege: ask that when a rule is
only for sieges.

## Estate raid
`src/raid`: a mission for one map only. It needs places for the goods (`stashes` in the layout), and so far only Villa Dorada has some; the menu offers it
there and nowhere else. Men are spread over house, cellar and grounds, the drugs lie in 5 to 8 of 19 places, picked anew every time and never close together.
Everybody down and everything secured, in any order; a stash is marked once somebody of ours has seen it, and all of them when the last man is down. The men
want what those of the Huntdown want (`G.purge` is whichever of the two is on). How many there are, and how many stashes, is in `TUNE` in `src/raid/index.js`.

## Sandbox

`src/sandbox/`. No clock and nothing to lose: a spawn gun, a hand that reaches across the room, slow time and light gravity, on every map. `G.sandbox` answers to the same names as `G.hunt`, so `match.js`, the brains and the action button need to know nothing more.

- `things.js`: loose objects. Each is one Jolt body made of the parts that `src/house/props.js` and `src/maps/works/designs.js` describe. A part that is shot off is gone, what hung on it falls off as a thing of its own, the rest finds a new balance. How many may exist: `CAP`, by quality tier.
- `world.js`: while the sandbox is on, the answers of `G.world` (ray, sight, boots, floor, explosions, the blow with a gun) take the loose things into account. `off()` puts the originals back.
- `catalog.js`: everything the picker offers. A new object is one line: a design by name, or a `draw(B)` with boxes and cylinders. Optional: `mass`, `bounce`, `grip`, `many` (several at once), `boom` (see `bang.js`), `tick`.
- `bang.js`: drums, gas bottles, the black hole, launch pads, balloons, rockets. `people.js`: soldiers, bystanders and dummies, and what makes a body go limp in the hand. `tool.js`: the trigger, grabbing and throwing. `panel.js`, `thumbs.js`: the picker, with pictures taken of the real models.

Keys: TAB what to spawn, 3 the spawn gun, right button grab, left button spawn or throw, wheel nearer and further (or the next item), B place or shoot out, R turn, X undo, T slow time, N fly. On a phone the die, the clock and the hand do the same.

## How the guns feel
`src/tps/feel.js`: climb, sideways pull, how far the aimed cone opens while the trigger is held, how much of the climb his arms take back, the jolt of the picture and of
the gun, per class. The guns' own strength is in `src/arsenal/data.js`. Bots do not use it, so tuning it leaves the difficulty of their shooting alone.
A gun keeps its general pattern, but every round lands somewhere off that line (`hop()`): that part cannot be learned, only built away. In the Gunsmith it is
"Recoil jump" (`j` in `src/arsenal/data.js`): grips, handstops, brakes, stocks and bipods take from it, short barrels and folding stocks add to it.

Lenses are one material (`src/arsenal/glass.js`): the room reflected in coated glass. At rest a sight is a tube one looks into. While he aims, the room keeps its size and
only the glass magnifies: `src/tps/glass.js` draws the scene once more through a narrow camera into a small picture, `src/tps/sight.js` puts it on the lens and draws the lit
dot, ring or arrow. How much a sight magnifies is `zoom` in `src/arsenal/data.js`.

How heavy people are is in `src/core/weight.js`: how they push off, brake, crouch, lean and turn, for the player and every soldier, and how much a gun trails behind the
hands. How fast everybody is altogether is `PACE` in `src/core/ctx.js`. What the gun does in a reload, a look over it (X, or reload with a full magazine) and a blow are
rows of keys at the top of `src/tps/eyes.js`. What a round is worth once it is through a vest: `src/ops/vest.js`.

A gun light starts at the lens one sees and shines at what one aims at (`src/lamps/index.js`). The haze in a beam is drawn as sheets one behind the other that write their own
depth, so a wall hides it from every side, in the round and in replays. The three later guns, and how to make more: `tools/guns/README.md`. The CP-9 and CP-57 pistols are the first of the realistic guns: `src/arsenal/pbr.js`, and `tools/guns/real/README.md` for bringing in the next.

## Voices and music
All of it was recorded or composed by people who gave it away under CC0: `CREDITS.md` says who. No synthetic speech. `tools/voice/build.py` cuts the
lines into `assets/voice`, `src/audio/talk.js` says who shouts what and when. The radio text on the screen is exact ("Two in the kitchen"), what is heard is the short
shout that goes with it; where there is no recording nobody speaks. To add a line: put it in `BANK` in `build.py` and in one of the tables in `talk.js`.

`tools/music/build.py` cuts the endless loops in `assets/music`. `score()` in `src/audio/index.js` decides what is played when: nothing during a siege round until
its last 30 seconds, because there the ears are needed.

## Icons
Drawn by `tools/icon-art.js` from the wordmark; how to make them again is written at its top.
