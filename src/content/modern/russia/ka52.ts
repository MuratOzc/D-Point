import type { AirDef } from '../../../core/types/vehicles.ts';
import { boxPlates, plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body } from '../../air/lines.ts';
import { armour, armourGlass, crew, mod, mods } from '../../air/parts.ts';
import { OFZ30_2, S8KO, VIKHR, drop, guns, lr } from '../../air/stores.ts';

export const KA52_LINES: AirLines & { nacelle: Body; tip: Body } = {
  fuselage: body([
    [5.0, -0.5, 0.08, 0.05, 0.05, 2], [4.95, -0.5, 0.34, 0.2, 0.2, 2.4], [4.82, -0.5, 0.53, 0.32, 0.32, 2.7], [4.5, -0.49, 0.65, 0.4, 0.4, 2.8, 3], [4.1, -0.45, 0.71, 0.47, 0.46, 2.8, 3.4], [3.72, -0.35, 0.78, 0.48, 0.6, 2.8, 4],
    [3.35, -0.2, 0.83, 0.6, 0.77, 2.6, 4], [3.0, -0.1, 0.87, 0.76, 0.88, 2.4, 4.4], [2.5, -0.08, 0.9, 0.83, 0.91, 2.4, 4.4], [1.95, -0.08, 0.91, 0.92, 0.92, 2.4, 4.4], [1.5, -0.08, 0.92, 1.01, 0.86, 2.7, 4.4], [0.9, -0.08, 0.92, 1.08, 0.86, 3, 4.4], [-0.7, -0.05, 0.9, 1.07, 0.9, 3.2, 4.4],
    [-1.9, -0.03, 0.8, 0.98, 0.83, 3, 4], [-2.9, 0, 0.71, 0.85, 0.69, 2.8, 3.8], [-4.6, 0.1, 0.51, 0.57, 0.49, 2.6, 3.2], [-6, 0.2, 0.35, 0.36, 0.34, 2.4, 3], [-6.8, 0.22, 0.24, 0.24, 0.22, 2.2, 2.6], [-7.6, 0.13, 0.08, 0.09, 0.09, 2], [-7.75, 0.12, 0.03, 0.04, 0.04, 2],
  ]),
  nacelle: body([
    [1.02, 0.56, 0.37, 0.41, 0.41, 2.3], [0.8, 0.54, 0.4, 0.45, 0.48, 2.6], [0.35, 0.52, 0.42, 0.5, 0.55, 3.4, 3], [-0.75, 0.5, 0.42, 0.51, 0.56, 3.4, 3], [-1.25, 0.48, 0.37, 0.48, 0.5, 3, 2.8], [-1.75, 0.46, 0.24, 0.38, 0.38, 2.6], [-2.15, 0.45, 0.08, 0.2, 0.2, 2],
  ], 0.88),
  tip: body([[0.4, 0.1, 0.03, 0.03, 0.03, 2.4], [0.32, 0.1, 0.1, 0.12, 0.12, 2.8], [0.08, 0.1, 0.145, 0.175, 0.175, 3.4], [-0.45, 0.1, 0.145, 0.175, 0.175, 3.4], [-0.8, 0.1, 0.09, 0.11, 0.11, 2.6], [-1.08, 0.1, 0.02, 0.02, 0.02, 2]], 3.46),
  wing: wing([[0.75, 0.06, 0.55, 2.05, 0.13, 1, 0.01], [1.28, 0.09, 0.24, 1.5, 0.15, 1, 0.01], [1.55, 0.1, 0.13, 1.28, 0.16, 0, 0.01], [3.36, 0.12, 0.02, 0.7, 0.18, 0, 0.01]]),
  tailplane: wing([[0.3, 0.43, -4.73, 1.35, 0.1, 0, 0], [1.54, 0.43, -4.76, 0.98, 0.11, 0, 0]]),
  fin: fin([[0, 0.2, -6.1, 2.32, 0.07], [0, 0.55, -6.15, 2.26, 0.075], [0, 0.95, -7.22, 1.16, 0.13], [0, 2.32, -7.77, 0.54, 0.13], [0, 2.43, -7.82, 0.48, 0.09]]),
};
const SPACED = { ke: 1.5, ce: 3.4 };

export const ka52: AirDef = {
  kind: 'air', id: 'ka52', era: 'modern', cls: 'helicopter', name: 'Ka-52 Alligator', short: 'Ka-52', nation: 'Russia', cost: 600, storesCost: 180,
  blurb: 'Two rotors, one above the other, and no tail rotor to lose. It slides sideways and turns on the spot faster than any other helicopter, and its cannon shoots straight ahead.',
  tips: [
    'The cannon swings only a few degrees. Turn the whole machine onto the target; it does that quickly.',
    'Slide out sideways from behind a house, fire, and slide back.',
    'It has no tail rotor. Hits in the tail that bring others down only make this one fly worse.',
  ],
  dims: [7.34, 4.95, 13.53], paint: { base: 0x3a3f3b, camo: [0x3a3f3b, 0x3a3f3b] },
  crew: [crew('pilot', 'Pilot', [0.43, 0.02, 2.24], [0.5, 1, 0.7]), crew('pilot', 'Weapons officer', [-0.43, 0.02, 2.24], [0.5, 1, 0.7])],
  modules: [
    mod('rotor', 'rotor', 'Lower rotor', [0, 1.64, 0], [1.1, 0.3, 1.1], 130, { shape: 'cylY' }),
    mod('rotor_top', 'rotor', 'Upper rotor', [0, 3.05, 0], [1.1, 0.3, 1.1], 130, { shape: 'cylY' }),
    ...mods('engine', 'engine', 'VK-2500 engine', [0.88, 0.5, -0.05], [0.6, 0.62, 1.8], 85),
    mod('gearbox', 'transmission', 'Main gearbox', [0, 0.55, 0], [0.8, 0.8, 0.9], 120),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, -0.35, 0.95], [1.1, 0.85, 0.9], 70), mod('fuel_aft', 'fuel', 'Aft tank', [0, -0.3, -1.6], [1, 0.9, 1], 70),
    mod('breech', 'breech', '2A42', [-1.08, -0.62, 0.45], [0.26, 0.3, 1.2], 45),
    mod('optics', 'optics', 'Target sight', [0, -1.02, 4.35], [0.55, 0.5, 0.5], 40),
    mod('radar', 'radar', 'Arbalet radar', [0, -0.5, 4.55], [0.8, 0.55, 0.6], 50),
    mod('tail', 'tail', 'Tail boom', [0, 0.1, -4.6], [0.95, 0.9, 4.2], 190),
    mod('controls', 'controls', 'Control rods', [0, 0.72, -1.05], [0.3, 0.3, 1], 60),
    ...mods('gear', 'gear', 'main gear', [1.18, -1.0, -0.95], [0.3, 0.9, 0.6], 36),
  ],
  plates: [
    ...bodyShell('fus', KA52_LINES.fuselage, [4.95, 4.5, 3.72, 3.0, 1.95, 0.9, -0.7, -1.9, -4.6, -6.8, -7.6], { mm: 2, name: 'Fuselage skin' }, 8, { front: { mm: 2, name: 'Nose' }, rear: { mm: 2, name: 'Tail boom' } }),
    ...pair(bodyShell('nac', KA52_LINES.nacelle, [1.02, 0.35, -0.75, -1.75], { mm: 2.5, name: 'Left engine cowl' }, 8, { front: { mm: 2, name: 'Left intake' }, rear: { mm: 2, name: 'Left exhaust' } })),
    ...pair(wingShell('wing', [KA52_LINES.wing[1], KA52_LINES.wing[2], KA52_LINES.wing[3]], { mm: 2.5, name: 'Left stub wing' })),
    ...pair(wingShell('stab', [KA52_LINES.tailplane[0], KA52_LINES.tailplane[1]], { mm: 2, name: 'Left stabiliser' })),
    ...wingShell('fin', [KA52_LINES.fin[1], KA52_LINES.fin[2], KA52_LINES.fin[3]], { mm: 2, name: 'Fin' }),
    ...boxPlates('tub', 'hull', [0, -0.1, 2.3], [1.56, 0.9, 1.9], [
      armour('Cockpit armour, front', 14, SPACED), armour('Cockpit armour, rear', 12, SPACED), armour('Cockpit armour, left', 16, SPACED), armour('Cockpit armour, right', 16, SPACED), null, armour('Cockpit armour, floor', 14, SPACED),
    ]),
    plate('windscreen', 'hull', [[0.62, 0.16, 3.66], [-0.62, 0.16, 3.66], [-0.5, 0.58, 3.06], [0.5, 0.58, 3.06]], armourGlass('Armoured windscreen', 38), [0, 0.2, 2.4]),
    ...pair([plate('pane', 'hull', [[0.78, 0.35, 3.2], [0.78, 0.35, 1.4], [0.45, 0.7, 1.4], [0.45, 0.58, 2.9]], armourGlass('Left armoured window', 38), [0, 0.2, 2.3])]),
    plate('roof', 'hull', [[0.45, 0.58, 2.9], [-0.45, 0.58, 2.9], [-0.45, 0.7, 1.4], [0.45, 0.7, 1.4]], armourGlass('Armoured roof panel', 38), [0, 0.1, 2.3]),
  ],
  weapons: [
    guns('2a42', '30 mm 2A42', 'autocannon', [[-1.1, -0.66, 3.0]], OFZ30_2, 460, 550, 2),
    drop('vikhr', '9K121 Vikhr missiles', 'atgm', lr([2.98, -0.42, 0.55], [2.98, -0.66, 0.55], [2.76, -0.42, 0.55], [2.76, -0.66, 0.55]), VIKHR, 8, { reloadS: 2 }),
    drop('s8', 'S-8KO rockets', 'rockets', lr([2.02, -0.46, 0.7]), S8KO, 40, { reloadS: 0.4, salvo: 2, salvos: [2, 4, 10, 40], salvoGapS: 0.07, mrad: 8 }),
  ],
  massKg: 9800, wingArea: 7.6, wingSpan: 7.34,
  aero: { clAlpha: 4, clMax: 1.3, cd0: 0.31, k: 0.1, machCrit: 0.8 },
  thrust: { dry: 60000, wet: 60000, prop: true }, rates: { rollDegS: 80, pitchDegS: 50, yawDegS: 80 },
  gLimit: [-0.5, 3.5], vne: 101, stallMs: 20, cornerMs: 60, engines: [[1.28, 0.55, -1.1], [-1.28, 0.55, -1.1]], cockpit: [0.43, 0.43, 2.3], gearHeight: 1.67, flares: 64,
  rotor: {
    radius: 7.25, blades: 3, chord: 0.53, rpm: 290, hub: [0, 1.64, 0], coaxial: 1.41, inertia: 8200, powerW: 2750e3, plate: 4.1, yawInertia: 38000,
    wheels: [[1.31, -1.67, -1.18], [0, -1.67, 3.76]],
    chin: { weapon: 0, foot: [-1.1, -0.66, 0.35], yaw: [9, 2.5], up: 3.5, down: 37, slewDegS: 40 },
    hull: [[0, -1.25, 4.35], [3.4, -0.08, -0.3], [0, 0, -7.6]],
  },
};
