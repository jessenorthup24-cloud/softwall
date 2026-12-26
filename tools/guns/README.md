# Making a gun

**Realistic guns** (the CP-9 pistol, and in time all the others) are modelled elsewhere and brought in with `real/`, see its README. What follows is the older, blocky kind.

A gun is a model script here (`tools/guns/<id>.py`), a fact sheet (`src/arsenal/families/<id>.js`, fields explained in `index.js` beside it) and nothing else.

    python3 tools/guns/<id>.py                     # writes assets/guns/<id>.bin.json, .png, _icons.png and its entry in manifest.json
    python3 -m http.server 8123                    # once, in the repo
    python3 tools/guns/look.py <id> shop out.png   # then look at it. Also: slot:<slot>, hand, moves, body, check

`kit.py` has the shapes and the paint; read its docstrings. Never edit the generated files.

## The look
Low-poly solids with flat faces, one pixel per 2.54 mm (0.1 inch), nearest-neighbour. Every existing gun does the following, and a new one next to them must too:
- Everything has thickness and steps: bevelled long edges (2 to 5 mm), collars, pins that stand out, a real rail with teeth, a trigger guard one can look through.
  A flat box with a picture on it is not enough. Silhouette first: it must be recognisable as a black shape at 200 pixels.
- Five tones per material (`MAT`): base, lit upper and front edges, dark lower edges, a few specks. No gradients, no blur, no colours outside the palette
  except brass, red dots for a selector, warm shell red. Base tones are dark (about 45 of 255); finishes from the shop recolour everything that is not warm.
- Detail comes in clusters: ejection port with bolt inside and a dust cover, selector with its marks, magazine catch, screws near joints, short engravings
  (calibre, a number). Leave calm areas between them.
- Both sides differ: ejection port right, selector and catches left. Seen from above and behind (that is what the player looks at all day) it needs as much care
  as from the side: receiver back plate, charging handle, rear of the rail, stock tube.
- 3000 to 5000 triangles for a finished gun with sight and accessories, a base below 1600, never more than 14 bones in any build.
- Names, marks and logos are our own. Inspired by a real gun means its proportions and ideas, not its name, maker or lettering.

## Measures (metres, muzzle at -z, bore at x=0 y=0 of the base)
Rifle rail top y=0.029 to 0.038, receiver 0.023 to 0.027 wide, magazine 0.023 wide, barrel radius 0.007 to 0.011, suppressor radius 0.017 to 0.022,
pistol grip about 0.09 long leaning back 18 to 24 degrees, stock butt 0.12 to 0.14 high, 0.20 to 0.27 behind the grip.
Sockets are where the other part's own origin lands. Give them the same names and the same relation to the surface as the existing guns, then every shared part fits:
optic: on the rail, y = foot of the teeth (rail top minus 0.0066 is close; compare `AR_Base_NoFSB`: rail foot 0.0229, socket 0.0292). underbarrel: on the lower rail.
rail_side: q=(0,0,0.70711,0.70711) on the right side. grip: q=(-0.19081,0,0,0.98163) tilts it. mag: top of the magazine well opening. muzzle: end of the bare barrel.
Shared slots by socket: optic (gives magnifier, optic_offset, optic_top itself), underbarrel, rail_side. Others: muzzle, barrel, handguard, mag, grip, stock,
rear_sight, front_sight, heatshield, light, side_saddle, bipod. A slot name decides its name in the shop (SLOTS, SOCKET_SLOT in `src/arsenal/data.js`).
A part's id decides its effect: first match in the family's `rules`, then in `R` in data.js. So `Hush_Muzzle_Compensator` recoils less by its name alone.
Hands: a pistol grip part carries hand('primary','pistol_grip',(0,-.0508,.0038),(0,.70711,0,.70711)) in its own space; the base or handguard carries
hand('support','underhand',(0,0,z),(0,-.70711,.70711,0)). Foregrips bring their own.
Moving pieces: group('trigger'), group('charge') (slides 62 mm back on reloads and with every shot of a gas gun), and by slot: mag; handguard of a pump.
Folding sights: X and X_Folded, both made; the folded one shows when an optic is on. Same for `_Folded` stocks (a choice of its own in the shop).

## Before it is done
`look.py <id> check` says OK. Every picture of shop, every slot, hand and body has been looked at, large, and nothing floats, clips badly, shows a hole, has its text mirrored
or z-fights. The sight picture is free with irons and with each optic. Case ejection, muzzle flash and magazine are where they should be.

## After every build

Run `python3 tools/guns/share.py` last: it puts the mini dot and the enclosed dot on every gun again (their pixels are a strip at the foot of every atlas), then
`node tools/build-sw.mjs`.
