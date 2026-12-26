#!/usr/bin/env python3
"""The CP-57, second pistol of the game.   python3 tools/guns/real/cp57.py <folder with cp57.glb, cp57-lite.glb, cp57-attachments.glb, cp57-attachments-lite.glb> <folder of the CP-9's>
Red dot, compensator, suppressor, light and laser are the CP-9's own. What the game wants to know besides: src/arsenal/families/cp57.js"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from convert import convert
D, D9 = sys.argv[1:3]
f, g = lambda n: os.path.join(D, n), lambda n: os.path.join(D9, n)
rounds = [('mag_follower', 'main'), ('mag_round_1', 'rounds'), ('mag_round_2', 'rounds')]
hid = ('mag_follower', 'mag_round_1', 'mag_round_2')
convert(dict(
    family='cp57', src='cp57', files=dict(lite=[f('cp57-lite.glb'), f('cp57-attachments-lite.glb'), g('cp9-attachments-lite.glb')], full=[f('cp57.glb'), f('cp57-attachments.glb'), g('cp9-attachments.glb')]),
    shift=(0, -0.0112, 0.018),
    layers=[('polymer_frame', True), ('slide_shell', True), ('parts', False), ('attachments', False), ('cp57_swaps', True)],
    borrow={'attachments': ('cp9', 3)},  # pictures that are there already: of whom, which layer
    parts={
        'CP57_Base_Standard': dict(cat='Base', nodes=[('frame', 'main'), ('trigger', 'trigger'), ('slide_stop', 'stop'), ('mag_release', 'release')], far=1100),
        'CP57_Barrel_Standard': dict(name='Standard barrel', cat='Barrels', m='barrel', origin='barrel', nodes=[('barrel', 'main'), ('cartridge', 'chamber')], far=150, skip=('cartridge',)),
        'CP57_Slide_Standard': dict(name='Standard', cat='Slides', m='slide', nodes=[('slide_body', 'main')], far=780, irons=True),
        'CP57_Slide_Window': dict(name='Vented', cat='Slides', m='slide', at='slide', nodes=[('slide_vented', 'main')], far=900, irons=True),
        'CP57_Mag_20': dict(name='Flush 20', cat='Mags', m='mag', origin='magazine', nodes=[('magazine_body', 'main'), *rounds], far=220, skip=hid),
        'CP57_Mag_30': dict(name='Extended 30', cat='Mags', m='mag', origin='magazine', at='magazine', nodes=[('magazine_extended', 'main'), *rounds], far=260, skip=hid, bare=True),
        'Pistol_Muzzle_Pistol_Comp': dict(name='Compensator', cat='Muzzles', m='muzzle', origin='mount_muzzle', at='mount_muzzle', nodes=[('compensator', 'main')], far=220),
        'Pistol_Muzzle_Pistol_Suppressor': dict(name='Suppressor', cat='Muzzles', m='muzzle', origin='mount_muzzle', at='mount_muzzle', nodes=[('suppressor', 'main')], far=220),
        'Pistol_Optic_Mini_Dot': dict(name='Red dot', cat='Optics', m='optic', origin='mount_optic', at='mount_optic', nodes=[('red_dot', 'main')], far=260,
                                      lens=[('md_lens_rear', (0, 0.0151, -0.0149), (0.0214, 0.0160)), ('md_lens_front', (0, 0.0151, -0.0165), (0.0214, 0.0160))]),
        'Pistol_Light_Weapon': dict(name='Weapon light', cat='Lights', m='rail', origin='mount_light', at='mount_light', nodes=[('tac_light', 'main'), ('tac_light_glass', 'main')], far=300),
        'RailAccessory_Laser_Box': dict(name='Side laser', cat='RailAccessories', m='rail_side', origin='mount_laser', at='mount_laser', nodes=[('laser', 'main'), ('laser_glass', 'main')], far=160),
    },
    glass={'glass_light': 3, 'glass_laser': 4},
    groups={'trigger': ('trigger', 'main'), 'stop': ('slide_stop', 'main'), 'release': ('mag_release', 'main'), 'chamber': ('cartridge', 'main'), 'rounds': ('mag_round_1', 'main')},
    sockets={
        'CP57_Base_Standard': dict(slide=None, barrel='barrel', mag='magazine', rail='mount_light', rail_side='mount_laser'),
        'CP57_Barrel_Standard': dict(muzzle='mount_muzzle'),
        'CP57_Slide_Standard': dict(optic='mount_optic'), 'CP57_Slide_Window': dict(optic='mount_optic'),
    },
    irons=('sight_rear', 'sight_front'),
    eject='ejection_port',
    # a deeper frame than the CP-9's: the web of the hand sits 7 mm further below the bore
    hands=[dict(r='primary', s='pistol_grip', g=0, p=[0, -0.0832, -0.0175], q=[-0.13507, 0.69409, -0.13507, 0.69409]),
           dict(r='support', s='pistol_support', g=0, p=[0, -0.0883, -0.0155], q=[-0.13507, -0.69409, 0.13507, 0.69409])],
    presets=[
        dict(n='CP57_Duty', parts=dict(rail='Pistol_Light_Weapon')),
        dict(n='CP57_Tactical', parts=dict(muzzle='Pistol_Muzzle_Pistol_Suppressor', optic='Pistol_Optic_Mini_Dot', rail='Pistol_Light_Weapon', rail_side='RailAccessory_Laser_Box')),
        dict(n='CP57_Race', parts=dict(slide='CP57_Slide_Window', muzzle='Pistol_Muzzle_Pistol_Comp', optic='Pistol_Optic_Mini_Dot', mag='CP57_Mag_30')),
    ],
    std=dict(barrel='CP57_Barrel_Standard', slide='CP57_Slide_Standard', mag='CP57_Mag_20'),
))
