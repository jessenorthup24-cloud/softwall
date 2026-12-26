# Bringing in a realistic gun

A gun modelled elsewhere (.glb with parts, markers and PBR pictures) becomes a gun of the game here. The first is the CP-9, `cp9.py`. The .glb files themselves are not in the repo.

    python3 tools/guns/real/<gun>.py <folder with the .glb files>   # writes assets/guns/<src>*.bin.json, *.webp and the entry in manifest.json. Needs gcc
    python3 -m http.server 8123                                     # once, in the repo
    python3 tools/guns/real/icons.py <family>                       # the shop's small pictures
    python3 tools/guns/look.py <family> check                       # every combination of parts; also shop, hand, body, moves

## Three levels
| | from | used for |
|---|---|---|
| full | the regular .glb, pictures at `FULL` px | my own hands and the workshop, on high quality |
| lite | the lite .glb | the same on phones and medium quality, and until the full one has loaded; offline |
| far | the lite one thinned by `thin.c` to `far` triangles a part | everybody else's gun, dropped guns and magazines |

All three are one mesh and one draw call per gun. `src/arsenal/pbr.js` has the shader, `HeldGun.works()` in `src/tps/guns.js` moves slide, barrel, trigger, slide stop and rounds.

## What the .glb must bring
- Metres, muzzle at -z, up +y, right +x, everything at rest with the action closed and the magazine in.
- A node for each thing that moves or can be swapped, with its origin where it turns or slides, and the same names in both files.
- Empty nodes: `muzzle`, `ejection_port`, `sight_rear`, `sight_front`, and a `mount_*` for each place something goes on. Attachments sit in a second file, origin at their mount.
- One material per picture set, metal/roughness style: base colour, normal, roughness+metal, occlusion. At most five or six sets for gun and attachments together. No emissive needed:
  lamp and laser glass are named under `glass`.
- Clips are read for how far and when things move (`rig`: slide travel, barrel tilt, trigger, slide stop). Recoil, hands and reload are the game's.
- Lite about 15,000 triangles and 1024 px, full about 60,000 and 2048 px. For a rifle the same: it covers no more of the screen.

## Describing it
Copy `cp9.py`. Part ids that keep the name of the part they replace keep saved loadouts, prices and effects; what has gone is mapped to its nearest kin in `OLD` of `src/arsenal/rules.js`.
`shift` puts the bore on y = 0 and the grip where the hands expect it. `paint` in `layers` says what a finish from the shop recolours.
