#!/usr/bin/env python3
"""The CP-9 as the pistol of the game.   python3 tools/guns/real/cp9.py <folder with cp9.glb, cp9-lite.glb, cp9-attachments.glb, cp9-attachments-lite.glb>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from convert import convert
D = sys.argv[1]
f = lambda n: os.path.join(D, n)
convert(dict(
    family='pistol', src='cp9', files=dict(lite=[f('cp9-lite.glb'), f('cp9-attachments-lite.glb')], full=[f('cp9.glb'), f('cp9-attachments.glb')]),
    # the bore on y = 0, and the grip where the hands of the game are used to it (over the grip of the pistol before it)
    shift=(0, -0.0112, 0.012),
    # one layer of the texture array each. What a finish from the shop paints: True
    layers=[('polymer_frame', True), ('slide_steel', True), ('parts', False), ('attachments', False), ('slide_vented', True)],
    # part id -> cat, socket it goes into, nodes [(node, group)], where its own origin is (a node, or nothing: the origin of the gun), triangles seen from afar.
    # The ids are those of the old pistol where something does the same job, so saved loadouts, prices and effects go on
    parts={
        'Pistol_Base_Standard': dict(cat='Base', nodes=[('frame', 'main'), ('trigger', 'trigger'), ('trigger_safety', 'safety'), ('slide_stop', 'stop'), ('mag_release', 'release')], far=1050, skip=('trigger_safety',)),
        'Pistol_Barrel_Standard': dict(name='Standard barrel', cat='Barrels', m='barrel', origin='barrel', nodes=[('barrel', 'main'), ('cartridge', 'chamber')], far=130, skip=('cartridge',)),
        'Pistol_Slide_Standard': dict(name='Standard', cat='Slides', m='slide', nodes=[('slide_body', 'main')], far=760, irons=True),
        'Pistol_Slide_Window': dict(name='Vented', cat='Slides', m='slide', at='slide', nodes=[('slide_vented', 'main')], far=900, irons=True),
        'Pistol_Mag_17': dict(name='Flush 17', cat='Mags', m='mag', origin='magazine', nodes=[('magazine_body', 'main'), ('mag_follower', 'main'), ('mag_round_1', 'rounds'), ('mag_round_2', 'rounds')], far=220, skip=('mag_follower', 'mag_round_1', 'mag_round_2')),
        'Pistol_Mag_33': dict(name='Extended 33', cat='Mags', m='mag', origin='magazine', at='magazine', nodes=[('magazine_extended', 'main'), ('mag_follower', 'main'), ('mag_round_1', 'rounds'), ('mag_round_2', 'rounds')], far=260, skip=('mag_follower', 'mag_round_1', 'mag_round_2')),
        'Pistol_Muzzle_Pistol_Comp': dict(name='Compensator', cat='Muzzles', m='muzzle', origin='mount_muzzle', at='mount_muzzle', nodes=[('compensator', 'main')], far=220),
        'Pistol_Muzzle_Pistol_Suppressor': dict(name='Suppressor', cat='Muzzles', m='muzzle', origin='mount_muzzle', at='mount_muzzle', nodes=[('suppressor', 'main')], far=220),
        'Pistol_Optic_Mini_Dot': dict(name='Red dot', cat='Optics', m='optic', origin='mount_optic', at='mount_optic', nodes=[('red_dot', 'main')], far=260,
                                      lens=[('md_lens_rear', (0, 0.0151, -0.0149), (0.0214, 0.0160)), ('md_lens_front', (0, 0.0151, -0.0165), (0.0214, 0.0160))]),
        'Pistol_Light_Weapon': dict(name='Weapon light', cat='Lights', m='rail', origin='mount_light', at='mount_light', nodes=[('tac_light', 'main'), ('tac_light_glass', 'main')], far=300),
        'RailAccessory_Laser_Box': dict(name='Side laser', cat='RailAccessories', m='rail_side', origin='mount_laser', at='mount_laser', nodes=[('laser', 'main'), ('laser_glass', 'main')], far=160),
    },
    glass={'glass_light': 3, 'glass_laser': 4},  # class of what glows; other glass is left to the game
    # part -> group -> node it turns about, parent group
    groups={'trigger': ('trigger', 'main'), 'safety': ('trigger_safety', 'trigger'), 'stop': ('slide_stop', 'main'), 'release': ('mag_release', 'main'), 'chamber': ('cartridge', 'main'), 'rounds': ('mag_round_1', 'main')},
    sockets={
        'Pistol_Base_Standard': dict(slide=None, barrel='barrel', mag='magazine', rail='mount_light', rail_side='mount_laser'),
        'Pistol_Barrel_Standard': dict(muzzle='mount_muzzle'),
        'Pistol_Slide_Standard': dict(optic='mount_optic'), 'Pistol_Slide_Window': dict(optic='mount_optic'),
    },
    irons=('sight_rear', 'sight_front'),
    eject='ejection_port',
    hands=[dict(r='primary', s='pistol_grip', g=0, p=[0, -0.0762, -0.01575], q=[-0.13507, 0.69409, -0.13507, 0.69409]),
           dict(r='support', s='pistol_support', g=0, p=[0, -0.08128, -0.01372], q=[-0.13507, -0.69409, 0.13507, 0.69409])],
    presets=[
        dict(n='Pistol_Duty', parts=dict(rail='Pistol_Light_Weapon')),
        dict(n='Pistol_Tactical', parts=dict(muzzle='Pistol_Muzzle_Pistol_Suppressor', optic='Pistol_Optic_Mini_Dot', rail='Pistol_Light_Weapon', rail_side='RailAccessory_Laser_Box')),
        dict(n='Pistol_Race', parts=dict(slide='Pistol_Slide_Window', muzzle='Pistol_Muzzle_Pistol_Comp', optic='Pistol_Optic_Mini_Dot', mag='Pistol_Mag_33')),
    ],
    std=dict(barrel='Pistol_Barrel_Standard', slide='Pistol_Slide_Standard', mag='Pistol_Mag_17'),
))
